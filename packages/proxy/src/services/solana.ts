import type { AuthorityStatus, TokenSecurity } from "@app/shared";
import { Cache } from "../cache.js";

export const SOL = "So11111111111111111111111111111111111111112";
export const USDC = "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v";
const programs = {
  TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA: "spl-token",
  TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb: "token-2022",
} as const;

export type MintState = { ok: false } | {
  ok: true;
  tokenProgram: TokenSecurity["tokenProgram"];
  mintAuthority: AuthorityStatus;
  freezeAuthority: AuthorityStatus;
  supply: string;
  decimals: number;
  token2022Warnings: string[];
};

function authority(value: unknown): AuthorityStatus {
  if (value === null) return "revoked";
  return typeof value === "string" && value.length ? "active" : "unknown";
}

export class SolanaClient {
  private readonly cache = new Cache<MintState>();

  constructor(private readonly rpcUrl = "https://api.mainnet-beta.solana.com") {}

  getMintOnchainState(address: string): Promise<MintState> {
    return this.cache.getOrCompute(address, state => {
      if (!state.ok) return 30_000;
      return state.mintAuthority === "revoked" && state.freezeAuthority === "revoked" ? 3_600_000 : 600_000;
    }, () => this.readMint(address));
  }

  private async readMint(address: string): Promise<MintState> {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 4000);
    try {
      const response = await fetch(this.rpcUrl, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "getAccountInfo", params: [address, { encoding: "jsonParsed" }] }),
        signal: controller.signal,
        redirect: "error",
      });
      if (!response.ok) return { ok: false };
      const { result } = await response.json();
      const value = result?.value;
      const parsed = value?.data?.parsed;
      const info = parsed?.info;
      const tokenProgram = programs[value?.owner as keyof typeof programs];
      if (!tokenProgram || parsed?.type !== "mint" || !Number.isInteger(info?.decimals) ||
          info.decimals < 0 || info.decimals > 255 || typeof info.supply !== "string") return { ok: false };

      const token2022Warnings: string[] = [];
      if (tokenProgram === "token-2022" && Array.isArray(info.extensions)) {
        for (const { extension, state } of info.extensions) {
          if (["permanentDelegate", "transferFeeConfig", "transferHook"].includes(extension)) {
            token2022Warnings.push(extension);
          }
          if (extension === "defaultAccountState" && (state?.state ?? state?.accountState ?? state) === "frozen") {
            token2022Warnings.push("defaultAccountStateFrozen");
          }
        }
      }
      return {
        ok: true, tokenProgram, token2022Warnings,
        mintAuthority: authority(info.mintAuthority), freezeAuthority: authority(info.freezeAuthority),
        supply: info.supply, decimals: info.decimals,
      };
    } catch {
      return { ok: false };
    } finally {
      clearTimeout(timeout);
    }
  }
}
