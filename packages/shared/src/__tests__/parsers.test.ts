import { describe, expect, it } from "vitest";
import { extractCashtags, extractSolanaAddressFromUrl, extractSolanaAddresses, isValidSolanaAddress } from "../parsers.js";

const usdc = "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v";
const wrappedSol = "So11111111111111111111111111111111111111112";
const smartCallMint = "8H6ab2dcyzsVskP3LK6q5eQrX9q7N2eVW2bvivxapump";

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
    `https://twitter.com/search?q=%24BONK+OR+solana%3A${usdc}&src=cashtag_click`,
    `https://mobile.x.com/search?q=(%24call%20OR%20solana%3A${usdc})`,
    `https://x.com/search?q=${usdc}`,
    `https://gmgn.ai/sol/token/ref_${usdc}`,
    `https://rugcheck.xyz/tokens/${usdc}`,
    `https://raydium.io/swap/?outputMint=${usdc}`,
    `https://neo.bullx.io/terminal?chainId=1399811149&address=${usdc}`,
    `https://fomo.family/token/solana/${usdc}`,
  ])("extracts from %s", (url) => {
    expect(extractSolanaAddressFromUrl(url)).toBe(usdc);
  });
  it("extracts exact mint from X Smart Cashtag search URLs", () => {
    expect(
      extractSolanaAddressFromUrl(`https://x.com/search?q=%24call%20OR%20solana%3A${smartCallMint}`),
    ).toBe(smartCallMint);
  });
  it.each([
    `https://dexscreener.com/base/${usdc}`,
    `https://birdeye.so/token/${usdc}?chain=ethereum`,
    `https://axiom.trade/meme/${usdc}?chain=bnb`,
    `https://solscan.io.evil.example/token/${usdc}`,
    `https://solscan.io/account/${usdc}`,
    `https://x.com/search?q=%24call%20OR%20base%3A${usdc}`,
    `https://x.com/search?q=%24BONK&src=cashtag_click`,
    `https://x.com/user/status/12345`,
    `https://neo.bullx.io/terminal?chainId=8453&address=${usdc}`,
    `https://fomo.family/token/${usdc}?chain=base`,
    `ftp://solscan.io/token/${usdc}`,
    "not a URL",
  ])("rejects %s", (url) => {
    expect(extractSolanaAddressFromUrl(url)).toBeNull();
  });
});
