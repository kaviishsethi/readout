import { VersionedTransaction } from "@solana/web3.js";
import type { WalletInfo } from "../shared/messages";
import { WALLET_CHANNEL } from "./wallet-protocol";
import type { WalletRequest, WalletResults } from "./wallet-protocol";

const chain = "solana:mainnet";
interface StandardAccount {
  address: string;
  chains: readonly string[];
  features: readonly string[];
}
interface StandardWallet {
  name: string;
  icon?: string;
  chains: readonly string[];
  accounts: readonly StandardAccount[];
  features: {
    "standard:connect"?: { connect(): Promise<{ accounts: readonly StandardAccount[] }> };
    "solana:signAndSendTransaction"?: {
      signAndSendTransaction(input: { transaction: Uint8Array; account: StandardAccount; chain: string }):
        Promise<readonly { signature: Uint8Array }[]>;
    };
  };
}
interface LegacyPublicKey { toBase58(): string }
interface LegacyProvider {
  publicKey?: LegacyPublicKey | null;
  connect(): Promise<{ publicKey?: LegacyPublicKey } | undefined>;
  signAndSendTransaction(transaction: VersionedTransaction): Promise<{ signature: string } | string>;
}
type DetectedWallet =
  | { info: WalletInfo; standard: StandardWallet }
  | { info: WalletInfo; legacy: LegacyProvider };

const standardWallets = new Map<StandardWallet, string>();
let nextStandardId = 0;
const register = (...wallets: StandardWallet[]) => {
  const added = wallets.filter(wallet => wallet && !standardWallets.has(wallet));
  for (const wallet of added) standardWallets.set(wallet, `standard:${++nextStandardId}`);
  return () => {
    for (const wallet of added) standardWallets.delete(wallet);
  };
};
const registry = Object.freeze({ register });
const walletNavigator = navigator as Navigator & {
  wallets?: StandardWallet[] | { get(): readonly StandardWallet[] };
};

window.addEventListener("wallet-standard:register-wallet", event => {
  const callback = (event as CustomEvent).detail;
  if (typeof callback === "function") callback(registry);
});
window.dispatchEvent(new CustomEvent("wallet-standard:app-ready", { detail: registry }));

function discover(): DetectedWallet[] {
  const injected = walletNavigator.wallets;
  if (Array.isArray(injected)) register(...injected);
  else if (typeof injected?.get === "function") register(...injected.get());
  const result: DetectedWallet[] = [];
  const names = new Set<string>();
  for (const [wallet, id] of standardWallets) {
    if (!wallet.chains?.includes(chain) || !wallet.features?.["standard:connect"]) continue;
    result.push({ info: { id, name: wallet.name, icon: wallet.icon, kind: "standard" }, standard: wallet });
    if (wallet.features["solana:signAndSendTransaction"]) names.add(wallet.name.toLowerCase());
  }
  const page = window as Window & {
    phantom?: { solana?: LegacyProvider };
    solflare?: LegacyProvider;
    backpack?: { solana?: LegacyProvider };
    jupiter?: { solana?: LegacyProvider };
    solana?: LegacyProvider;
  };
  const seen = new Set<LegacyProvider>();
  for (const [id, name, provider] of [
    ["phantom", "Phantom", page.phantom?.solana],
    ["solflare", "Solflare", page.solflare],
    ["backpack", "Backpack", page.backpack?.solana],
    ["jupiter", "Jupiter", page.jupiter?.solana],
    ["solana", "Solana wallet", page.solana],
  ] as const) {
    if (typeof provider?.connect !== "function" || seen.has(provider)) continue;
    seen.add(provider);
    if (names.has(name.toLowerCase())) continue;
    result.push({ info: { id: `legacy:${id}`, name, kind: "legacy" }, legacy: provider });
  }
  return result;
}

const standardAccounts = new WeakMap<StandardWallet, string>();

function encodeSignature(bytes: Uint8Array): string {
  const alphabet = "123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz";
  let value = 0n;
  let leadingZeros = 0;
  while (leadingZeros < bytes.length && bytes[leadingZeros] === 0) leadingZeros++;
  for (const byte of bytes) value = (value << 8n) + BigInt(byte);
  let encoded = "";
  while (value > 0n) {
    encoded = alphabet[Number(value % 58n)] + encoded;
    value /= 58n;
  }
  return "1".repeat(leadingZeros) + encoded;
}

async function handle(request: WalletRequest): Promise<WalletResults[WalletRequest["type"]]> {
  if (request?.type !== "DETECT_WALLETS" && request?.type !== "CONNECT_WALLET" && request?.type !== "SIGN_AND_SEND_SWAP") {
    return { error: "Unknown wallet operation." };
  }
  const wallets = discover();
  if (request.type === "DETECT_WALLETS") return wallets.map(wallet => wallet.info);
  const wallet = wallets.find(({ info }) => info.id === request.walletId);
  if (!wallet) return { error: "Wallet is unavailable." };

  if (request.type === "CONNECT_WALLET") {
    if ("standard" in wallet) {
      const connect = wallet.standard.features["standard:connect"];
      if (!connect) return { error: "The wallet cannot connect." };
      const { accounts } = await connect.connect();
      const account = accounts.find(item => item.chains.includes(chain));
      if (!account) return { error: "The wallet returned no Solana mainnet account." };
      standardAccounts.set(wallet.standard, account.address);
      return { publicKey: account.address, walletName: wallet.info.name };
    }
    const result = await wallet.legacy.connect();
    const publicKey = (result?.publicKey ?? wallet.legacy.publicKey)?.toBase58();
    return publicKey ? { publicKey, walletName: wallet.info.name } : { error: "The wallet returned no public key." };
  }

  if (typeof request.swapTransactionBase64 !== "string" || request.swapTransactionBase64.length > 1_644) {
    return { error: "Invalid swap transaction." };
  }
  const transaction = Uint8Array.from(atob(request.swapTransactionBase64), char => char.charCodeAt(0));
  if (!transaction.length) return { error: "Invalid swap transaction." };

  // Both provider methods request approval and handle sending. The bridge never signs locally.
  if ("standard" in wallet) {
    const feature = wallet.standard.features["solana:signAndSendTransaction"];
    const address = standardAccounts.get(wallet.standard);
    const account = wallet.standard.accounts.find(item => item.address === address && item.chains.includes(chain));
    if (!feature || !account?.features.includes("solana:signAndSendTransaction")) {
      return { error: "Connect a wallet that supports Solana swaps." };
    }
    const [result] = await feature.signAndSendTransaction({ transaction, account, chain });
    return result?.signature?.length === 64
      ? { signature: encodeSignature(result.signature) } : { error: "The wallet returned no signature." };
  }
  if (!wallet.legacy.publicKey || typeof wallet.legacy.signAndSendTransaction !== "function") {
    return { error: "Connect a wallet that supports Solana swaps." };
  }
  const result = await wallet.legacy.signAndSendTransaction(VersionedTransaction.deserialize(transaction));
  const signature = typeof result === "string" ? result : result?.signature;
  return signature ? { signature } : { error: "The wallet returned no signature." };
}

const origin = window.location.origin;
window.addEventListener("message", async (event: MessageEvent) => {
  if (event.origin !== origin || event.source !== window) return;
  const message = event.data;
  if (message?.channel !== WALLET_CHANNEL || message.direction !== "request" || typeof message.requestId !== "string") return;
  let result: WalletResults[WalletRequest["type"]];
  try {
    result = await handle(message.request);
  } catch (error) {
    const failure = error as { code?: number; name?: string; message?: string } | null;
    result = failure?.code === 4001 || failure?.name === "AbortError" ||
      /reject|declin|cancel|denied/i.test(failure?.message ?? "")
      ? { cancelled: true } : { error: failure?.message || "Wallet request failed." };
  }
  window.postMessage({ channel: WALLET_CHANNEL, direction: "response", requestId: message.requestId, result }, origin);
});
