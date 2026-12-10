import type { SwapBuildRequest, SwapBuildResponse, SwapQuoteRequest, SwapQuoteResponse } from "@app/shared";
import { Cache } from "../cache.js";
import { CoinGeckoClient } from "./coingecko.js";
import { SOL, SolanaClient, USDC } from "./solana.js";

const base = "https://lite-api.jup.ag/swap/v1";

interface JupiterQuote {
  inputMint: string;
  outputMint: string;
  inAmount: string;
  outAmount: string;
  priceImpactPct: string;
  routePlan: { swapInfo: { label: string } }[];
}

function formatUnits(amount: string, decimals: number): string {
  if (decimals === 0) return amount;
  const padded = amount.padStart(decimals + 1, "0");
  const fraction = padded.slice(-decimals).replace(/0+$/, "");
  return padded.slice(0, -decimals) + (fraction ? `.${fraction}` : "");
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  try {
    const response = await fetch(base + path, { ...init, signal: AbortSignal.timeout(8000), redirect: "error" });
    if (response.ok) return await response.json() as T;
  } catch {
    // Preserve a stable error without reflecting upstream response data.
  }
  throw new Error("Jupiter request failed");
}

export class JupiterClient {
  private readonly quoteCache = new Cache<{ raw: JupiterQuote; quote: SwapQuoteResponse }>();

  constructor(private readonly cg: CoinGeckoClient, private readonly solana: SolanaClient) {}

  private async mintDecimals(mint: string): Promise<number> {
    if (mint === SOL) return 9;
    if (mint === USDC) return 6;
    const token = await this.cg.getSolanaToken(mint).catch(() => null);
    const decimals = token?.data?.attributes?.decimals;
    if (typeof decimals === "number" && Number.isInteger(decimals) && decimals >= 0 && decimals <= 255) return decimals;
    const mintState = await this.solana.getMintOnchainState(mint);
    if (mintState.ok) return mintState.decimals;
    throw new Error("Swap output decimals unavailable");
  }

  private quote({ outputMint, amountUsd = 10, inputAsset = "USDC", slippageBps = 50 }: SwapQuoteRequest) {
    const inputMint = inputAsset === "USDC" ? USDC : SOL;
    const inDecimals = inputAsset === "USDC" ? 6 : 9;
    const key = JSON.stringify([outputMint, amountUsd, inputAsset, slippageBps]);
    return this.quoteCache.getOrCompute(key, 10_000, async () => {
      const inputUsd = inputAsset === "USDC" ? 1 : await this.cg.getSolUsd();
      if (!inputUsd || inputUsd <= 0) throw new Error("SOL price unavailable");
      const units = Math.floor(amountUsd / inputUsd * 10 ** inDecimals);
      if (!Number.isSafeInteger(units) || units <= 0) throw new Error("Swap amount out of range");
      const params = new URLSearchParams({ inputMint, outputMint, amount: String(units), slippageBps: String(slippageBps) });
      const [raw, outDecimals] = await Promise.all([
        request<JupiterQuote>(`/quote?${params}`), this.mintDecimals(outputMint),
      ]);
      const priceImpact = Number(raw.priceImpactPct);
      if (raw.inputMint !== inputMint || raw.outputMint !== outputMint || raw.inAmount !== String(units) ||
          !/^\d+$/.test(raw.outAmount) || !Number.isFinite(priceImpact) || !raw.routePlan?.length) {
        throw new Error("Invalid Jupiter quote");
      }
      const quote: SwapQuoteResponse = {
        inputAsset, inputMint, outputMint, amountUsd, inAmount: raw.inAmount,
        inAmountUi: formatUnits(raw.inAmount, inDecimals), outAmount: raw.outAmount,
        outAmountUi: formatUnits(raw.outAmount, outDecimals), outDecimals, priceImpactPct: priceImpact * 100,
        routeLabel: [...new Set(raw.routePlan.map(({ swapInfo }) => swapInfo.label))].join(" → "),
      };
      return { raw, quote };
    });
  }

  async getSwapQuote(input: SwapQuoteRequest): Promise<SwapQuoteResponse> {
    return (await this.quote(input)).quote;
  }

  async buildSwapTransaction(input: SwapBuildRequest): Promise<SwapBuildResponse> {
    const { raw, quote } = await this.quote(input);
    const transaction = await request<Omit<SwapBuildResponse, "quote"> & { simulationError?: unknown }>("/swap", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        quoteResponse: raw, userPublicKey: input.userPublicKey, wrapAndUnwrapSol: true,
        dynamicComputeUnitLimit: true, prioritizationFeeLamports: "auto",
      }),
    });
    if (!transaction.swapTransaction || !Number.isSafeInteger(transaction.lastValidBlockHeight) || transaction.simulationError) {
      throw new Error("Swap transaction unavailable");
    }
    return { swapTransaction: transaction.swapTransaction, lastValidBlockHeight: transaction.lastValidBlockHeight, quote };
  }
}
