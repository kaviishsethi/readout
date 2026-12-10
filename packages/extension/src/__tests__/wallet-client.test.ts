// @vitest-environment jsdom
import { afterEach, expect, it, vi } from "vitest";
import { requestWallet } from "../content/wallet-client";
import { WALLET_CHANNEL } from "../content/wallet-protocol";

afterEach(() => {
  vi.restoreAllMocks();
  vi.useRealTimers();
});

function respond(requestId: string, result: unknown, origin = location.origin, source: Window | null = window) {
  window.dispatchEvent(new MessageEvent("message", {
    data: { channel: WALLET_CHANNEL, direction: "response", requestId, result }, source, origin,
  }));
}

it("correlates concurrent replies by ID and ignores the wrong origin or source", async () => {
  const post = vi.spyOn(window, "postMessage").mockImplementation(() => {});
  const first = requestWallet({ type: "DETECT_WALLETS" });
  const second = requestWallet({ type: "CONNECT_WALLET", walletId: "standard:1" });
  const [[a, origin], [b]] = post.mock.calls;
  expect(origin).toBe(location.origin);
  expect(a).toMatchObject({ channel: WALLET_CHANNEL, direction: "request", request: { type: "DETECT_WALLETS" } });
  expect(a.requestId).not.toBe(b.requestId);
  respond(a.requestId, "wrong origin", "https://example.org");
  respond(a.requestId, "wrong source", location.origin, null);
  respond(b.requestId, { publicKey: "key", walletName: "Wallet" });
  respond(a.requestId, [{ id: "standard:1", name: "Wallet", kind: "standard" }]);
  await expect(second).resolves.toEqual({ publicKey: "key", walletName: "Wallet" });
  await expect(first).resolves.toEqual([{ id: "standard:1", name: "Wallet", kind: "standard" }]);
});

it("rejects timed out requests and removes the message listener", async () => {
  vi.useFakeTimers();
  vi.spyOn(window, "postMessage").mockImplementation(() => {});
  const remove = vi.spyOn(window, "removeEventListener");
  const request = requestWallet({ type: "DETECT_WALLETS" }, 25);
  const rejected = expect(request).rejects.toThrow("did not respond in time");
  await vi.advanceTimersByTimeAsync(25);
  await rejected;
  expect(remove).toHaveBeenCalledWith("message", expect.any(Function));
});
