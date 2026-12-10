import { describe, expect, it } from "vitest";
import { extractCashtags, extractSolanaAddressFromUrl, extractSolanaAddresses, isValidSolanaAddress } from "../parsers.js";

const usdc = "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v";
const wrappedSol = "So11111111111111111111111111111111111111112";

describe("cashtags", () => {
  it("normalizes case and deduplicates in encounter order", () => {
    expect(extractCashtags("($sol), $PePe! $SOL and $a123456789")).toEqual(["SOL", "PEPE", "A123456789"]);
  });
  it("rejects currency amounts and partial matches", () => {
    expect(extractCashtags("$10 $100k $1.5M $20B $500 $A $abcdefghijk $SOL_suffix x$SOL $$SOL $KSOL")).toEqual([]);
  });
  it("ignores cashtags in URLs and email addresses", () => {
    expect(extractCashtags("https://example.com/$SOL www.example.com/$BONK example.com/$DOG $PEPE@example.com $JUP")).toEqual(["JUP"]);
  });
});

describe("Solana addresses", () => {
  it.each([usdc, wrappedSol, "Es9vMFrzaCERmJfrF4H2FYD4KCoNkY11McCe8BenwNYB"])("accepts %s", (value) => {
    expect(isValidSolanaAddress(value)).toBe(true);
  });
  it.each([
    "11111111111111111111111111111111",
    "TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA",
    "TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb",
    "ATokenGPvbdGVxr1b2hvZbsiqW5xWH25efTNsLJA8knL",
    "ComputeBudget111111111111111111111111111111",
    "0xabcdef1234567890abcdef1234567890abcdef12",
    "abcdefghijklmnopqrstuvwxyzABCDEF",
    "A".repeat(44),
    "A1b".repeat(11),
    "z".repeat(43) + "1",
    usdc + "q",
  ])("rejects %s", (value) => {
    expect(isValidSolanaAddress(value)).toBe(false);
  });
  it("extracts whole addresses once, even next to punctuation", () => {
    expect(extractSolanaAddresses(`(${usdc}), ${wrappedSol}! ${usdc} _${usdc} 0x${usdc}`)).toEqual([usdc, wrappedSol]);
  });
});

describe("address links", () => {
  it.each([
    `https://dexscreener.com/solana/${usdc}`,
    `https://birdeye.so/token/${usdc}?chain=solana`,
    `https://jup.ag/swap/SOL-${usdc}`,
    `https://jup.ag/swap?outputMint=${usdc}`,
    `https://pump.fun/coin/${usdc}`,
    `https://solscan.io/token/${usdc}`,
    `https://www.coingecko.com/en/coins/usdc/solana/${usdc}`,
    `https://www.geckoterminal.com/solana/tokens/${usdc}`,
    `https://photon-sol.tinyastro.io/en/lp/${usdc}`,
    `https://axiom.trade/meme/${usdc}?chain=sol`,
  ])("extracts from %s", (url) => {
    expect(extractSolanaAddressFromUrl(url)).toBe(usdc);
  });
  it.each([
    `https://dexscreener.com/base/${usdc}`,
    `https://birdeye.so/token/${usdc}?chain=ethereum`,
    `https://axiom.trade/meme/${usdc}?chain=bnb`,
    `https://solscan.io.evil.example/token/${usdc}`,
    `https://solscan.io/account/${usdc}`,
    `ftp://solscan.io/token/${usdc}`,
    "not a URL",
  ])("rejects %s", (url) => {
    expect(extractSolanaAddressFromUrl(url)).toBeNull();
  });
});
