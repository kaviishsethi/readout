import { afterEach, expect, it, vi } from "vitest";
import { CoinGeckoClient } from "../services/coingecko.js";
import { crossCheckSecurity } from "../services/resolver.js";
import { SolanaClient, USDC } from "../services/solana.js";

afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

it.each([
  ["pro", "demo", 10010],
  ["demo", "pro", 10011],
] as const)("coalesces requests and flips from %s to %s once", async (initial, next, code) => {
  const fetchMock = vi.fn<typeof fetch>()
    .mockResolvedValueOnce(Response.json({ status: { error_code: code } }, { status: 400 }))
    .mockResolvedValueOnce(Response.json({ coins: [] }))
    .mockResolvedValueOnce(Response.json({ coins: [] }))
    .mockResolvedValueOnce(Response.json({ error_code: code }, { status: 400 }));
  vi.stubGlobal("fetch", fetchMock);
  const client = new CoinGeckoClient(undefined, initial);
  await Promise.all([client.search("BONK"), client.search("BONK")]);
  await client.search("SOL");
  await expect(client.search("BTC")).rejects.toThrow("CoinGecko request failed");
  expect(fetchMock).toHaveBeenCalledTimes(4);
  const host = (tier: string) => tier === "pro" ? "pro-api.coingecko.com" : "api.coingecko.com";
  expect(fetchMock.mock.calls.map(([url]) => new URL(String(url)).host))
    .toEqual([host(initial), host(next), host(next), host(next)]);
});

it("normalizes USDC rates to USD and tolerates unavailable top holders", async () => {
  vi.stubGlobal("fetch", vi.fn<typeof fetch>()
    .mockResolvedValueOnce(Response.json({ "usd-coin": { usd: 0.99, eur: 0.891 }, solana: { usd: 120 } }))
    .mockResolvedValueOnce(new Response(null, { status: 403 })));
  const client = new CoinGeckoClient(undefined, "demo");
  const rates = await client.getFxRates();
  expect(rates.usd).toBe(1);
  expect(rates.eur).toBeCloseTo(0.9);
  expect(rates.jpy).toBe(1);
  await expect(client.getSolUsd()).resolves.toBe(120);
  await expect(client.getTopHolders(USDC)).resolves.toBeNull();
});

it("sends one getAccountInfo call and reports active permissions missed by CoinGecko", async () => {
  const fetchMock = vi.fn<typeof fetch>().mockResolvedValueOnce(Response.json({ result: { value: {
    owner: "TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb",
    data: { parsed: { type: "mint", info: {
      mintAuthority: USDC, freezeAuthority: null, supply: "100", decimals: 6,
      extensions: [{ extension: "permanentDelegate" }, { extension: "transferFeeConfig" },
        { extension: "defaultAccountState", state: { accountState: "frozen" } }, { extension: "transferHook" }],
    } } },
  } } }));
  vi.stubGlobal("fetch", fetchMock);
  const solana = new SolanaClient();
  const state = await solana.getMintOnchainState(USDC);
  expect(await solana.getMintOnchainState(USDC)).toBe(state);
  expect(fetchMock).toHaveBeenCalledTimes(1);
  expect(JSON.parse(String(fetchMock.mock.calls[0][1]?.body))).toEqual({
    jsonrpc: "2.0", id: 1, method: "getAccountInfo", params: [USDC, { encoding: "jsonParsed" }],
  });
  expect(crossCheckSecurity({ mint_authority: null, freeze_authority: "no" }, state)).toMatchObject({
    mintAuthority: "active", freezeAuthority: "revoked", crossCheckStatus: "rpc-caught",
    tokenProgram: "token-2022",
    token2022Warnings: ["permanentDelegate", "transferFeeConfig", "defaultAccountStateFrozen", "transferHook"],
  });
});

it("aborts slow RPCs and negatively caches the result for 30 seconds", async () => {
  vi.useFakeTimers();
  const fetchMock = vi.fn<typeof fetch>((_, init) => new Promise((_, reject) => {
    init?.signal?.addEventListener("abort", () => reject(new Error("timeout")));
  }));
  vi.stubGlobal("fetch", fetchMock);
  const solana = new SolanaClient();
  const response = solana.getMintOnchainState(USDC);
  await vi.advanceTimersByTimeAsync(4000);
  await expect(response).resolves.toEqual({ ok: false });
  await solana.getMintOnchainState(USDC);
  expect(fetchMock).toHaveBeenCalledTimes(1);
  await vi.advanceTimersByTimeAsync(30_000);
  const retry = solana.getMintOnchainState(USDC);
  await vi.advanceTimersByTimeAsync(4000);
  await retry;
  expect(fetchMock).toHaveBeenCalledTimes(2);
});

it.each([
  [USDC, 600_000],
  [null, 3_600_000],
] as const)("caches mint authority %s for the matching lifetime", async (mintAuthority, ttl) => {
  vi.useFakeTimers();
  const fetchMock = vi.fn<typeof fetch>(async () => Response.json({ result: { value: {
    owner: "TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA",
    data: { parsed: { type: "mint", info: { mintAuthority, freezeAuthority: null, supply: "100", decimals: 6 } } },
  } } }));
  vi.stubGlobal("fetch", fetchMock);
  const solana = new SolanaClient();
  await solana.getMintOnchainState(USDC);
  vi.advanceTimersByTime(ttl - 1);
  await solana.getMintOnchainState(USDC);
  expect(fetchMock).toHaveBeenCalledTimes(1);
  vi.advanceTimersByTime(1);
  await solana.getMintOnchainState(USDC);
  expect(fetchMock).toHaveBeenCalledTimes(2);
});
