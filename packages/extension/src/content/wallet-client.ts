import { WALLET_CHANNEL } from "./wallet-protocol";
import type { WalletRequest, WalletResults } from "./wallet-protocol";

const timeoutMs = 120_000;

export function requestWallet<T extends WalletRequest>(
  request: T,
  timeout = timeoutMs,
): Promise<WalletResults[T["type"]]> {
  return new Promise((resolve, reject) => {
    const requestId = crypto.randomUUID();
    const origin = window.location.origin;
    const cleanup = () => {
      clearTimeout(timer);
      window.removeEventListener("message", receive);
    };
    function receive(event: MessageEvent) {
      if (event.source !== window || event.origin !== origin) return;
      const message = event.data;
      if (message?.channel !== WALLET_CHANNEL || message.direction !== "response" || message.requestId !== requestId) return;
      cleanup();
      resolve(message.result);
    }
    const timer = setTimeout(() => {
      cleanup();
      reject(new Error("The wallet did not respond in time."));
    }, timeout);
    window.addEventListener("message", receive);
    try {
      window.postMessage({ channel: WALLET_CHANNEL, direction: "request", requestId, request }, origin);
    } catch (error) {
      cleanup();
      reject(error);
    }
  });
}

export const detectWallets = () => requestWallet({ type: "DETECT_WALLETS" }, 3_000);
export const connectWallet = (walletId: string) => requestWallet({ type: "CONNECT_WALLET", walletId });
export const signAndSendSwap = (walletId: string, swapTransactionBase64: string) =>
  requestWallet({ type: "SIGN_AND_SEND_SWAP", walletId, swapTransactionBase64 });
