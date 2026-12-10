/**
 * Illustrative card data for component tests and the offline sandbox. Shapes follow the proxy's TokenCardData;
 * numbers are sample values, not live market data.
 */
import { COINGECKO_ATTRIBUTION, evaluateVerdict } from "@app/shared";
import type { AlternateToken, PlainFact, SwapQuoteResponse, TokenCardData, TokenSecurity } from "@app/shared";

export const BONK = "DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263";
export const FAKE_BONK = "BonkUg9t46HnxF4erZzmnB4Ae6oEcDS4V66zqUoUhwWY";
export const USDC = "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v";
export const NEW_TOKEN = "2qEHjDLDLbuBgRYvsxhc5D6uDWAivNFZGan56P1tpump";
const CAT_A = "7GCihgDB8fe6KNjn2MYtkzZcRjQy3t9GHdC8uHYmW2hr";
const CAT_B = "JUPyiwrYJFskUPiHa7hkeR8VUtAeFoSYbKedZNsDvCN";

const alt = (address: string, name: string, symbol: string, liquidityUsd: number | null, extra: Partial<AlternateToken> = {}): AlternateToken => ({
  address, name, symbol, imageUrl: null, priceUsd: null, marketCapUsd: null, liquidityUsd,
  coingeckoCoinId: null, coingeckoRank: null, gtVerified: false, poolAgeDays: null, ...extra,
});

const canonicalBonk = alt(BONK, "Bonk", "BONK", 18_400_000, {
  coingeckoCoinId: "bonk", coingeckoRank: 160, gtVerified: true, poolAgeDays: 700, imageUrl: null,
});

const bonkLookalikes = [
  alt("8wXtPeU6557ETkp9WHFY1n1EcU6NxDvbAggHGsMYiHsB", "Bonk 2.0", "BONK", 41_200),
  alt("5z3EqYQo9HiCEs3R84RCDMu2n7anpDMxRhdK8PSWmrRC", "BONK INU", "BONK", 8_900),
  alt("6dhTynDkYsVM7cbF7TKfC9DWB636TcEM935fq7JzL2ES", "Baby Bonk", "BONK", 2_300),
  alt("9nEqaUcb16sQ3Tn1psbkWqyhPdLmfHWjKGymREjsAgTE", "bonk", "BONK", 640),
];

const security = (patch: Partial<TokenSecurity> = {}): TokenSecurity => ({
  mintAuthority: "revoked", freezeAuthority: "revoked", authoritySource: "solana-rpc", crossCheckStatus: "confirmed",
  isHoneypot: "no", tokenProgram: "spl-token", token2022Warnings: [], gtVerified: true, gtScore: 92, ...patch,
});

type Token = NonNullable<TokenCardData["token"]>;
function solanaCard(query: string, queryKind: "cashtag" | "address", token: Token, copycat: Partial<TokenCardData["copycat"]> = {}): TokenCardData {
  const postMismatch = copycat.postMismatch ?? false;
  const { copycatMessage, ...verdict } = evaluateVerdict({
    queryKind, address: token.address, symbol: token.symbol, coingeckoCoinId: token.coingeckoCoinId,
    coingeckoRank: token.coingeckoRank, liquidityUsd: token.liquidityUsd, poolAgeDays: token.poolAgeDays,
    top10HolderPct: token.top10HolderPct, security: token.security,
    canonicalToken: copycat.canonicalToken ?? null, postMismatch,
  });
  return {
    kind: "solana", query, queryKind, ...verdict, chainName: "Solana", isReadOnly: false, token,
    copycat: {
      otherMatchesCount: 0, canonicalToken: null, alternates: [], postMismatch, postLinkedAddress: null,
      message: copycatMessage, ...copycat,
    },
    currency: "usd", fxRate: 1, fetchedAt: "2026-12-10T12:00:00.000Z", attribution: COINGECKO_ATTRIBUTION,
  };
}

const token = (patch: Partial<Token>): Token => ({
  address: null, name: "", symbol: "", imageUrl: null, coingeckoCoinId: null, coingeckoRank: null,
  coingeckoUrl: null, solscanUrl: null, priceUsd: null, priceLocal: null, priceChange24h: null,
  marketCapUsd: null, marketCapLocal: null, liquidityUsd: null, liquidityLocal: null, volume24hUsd: null,
  poolAgeDays: null, holderCount: null, top10HolderPct: null, security: null, ...patch,
  ...(patch.address ? { solscanUrl: `https://solscan.io/token/${patch.address}` } : {}),
  ...(patch.coingeckoCoinId ? { coingeckoUrl: `https://www.coingecko.com/en/coins/${patch.coingeckoCoinId}` } : {}),
});

const bonkToken = token({
  address: BONK, name: "Bonk", symbol: "BONK", coingeckoCoinId: "bonk", coingeckoRank: 160,
  priceUsd: 0.00001871, priceLocal: 0.00001871, priceChange24h: 4.2, marketCapUsd: 1_420_000_000,
  marketCapLocal: 1_420_000_000, liquidityUsd: 18_400_000, liquidityLocal: 18_400_000, poolAgeDays: 700,
  holderCount: 912_000, top10HolderPct: 38.4, security: security(),
});

export const bonkEstablished = solanaCard("BONK", "cashtag", bonkToken, {
  otherMatchesCount: 12, canonicalToken: canonicalBonk, alternates: bonkLookalikes,
});

export const bonkByAddress = solanaCard(BONK, "address", bonkToken, {
  otherMatchesCount: 12, canonicalToken: canonicalBonk, alternates: bonkLookalikes,
});

export const bonkCopycat = solanaCard("BONK", "cashtag", token({
  address: FAKE_BONK, name: "Bonk", symbol: "BONK", priceUsd: 0.0000412, priceLocal: 0.0000412, priceChange24h: -38.6,
  liquidityUsd: 6_200, liquidityLocal: 6_200, poolAgeDays: 0.4, top10HolderPct: 91.2,
  security: security({ mintAuthority: "active", freezeAuthority: "active", crossCheckStatus: "rpc-caught", gtVerified: false, gtScore: 12 }),
}), {
  otherMatchesCount: 12, canonicalToken: canonicalBonk, alternates: [canonicalBonk, ...bonkLookalikes.slice(0, 3)],
  postMismatch: true, postLinkedAddress: FAKE_BONK,
});

/** A lookalike reached by address, with no post context: copycat by ticker, so Buy $10 shows the guard. */
export const bonkCopycatByAddress: TokenCardData = { ...bonkCopycat, query: FAKE_BONK, queryKind: "address",
  copycat: { ...bonkCopycat.copycat, postMismatch: false, postLinkedAddress: null } };

export const newToken = solanaCard(NEW_TOKEN, "address", token({
  address: NEW_TOKEN, name: "Moon Hat", symbol: "MHAT", priceUsd: 0.000231, priceLocal: 0.000231, priceChange24h: 212.5,
  liquidityUsd: 31_800, liquidityLocal: 31_800, poolAgeDays: 0.2, top10HolderPct: 64.1,
  security: security({ crossCheckStatus: "confirmed", gtVerified: false, gtScore: 41 }),
}));

export const usdc = solanaCard("USDC", "cashtag", token({
  address: USDC, name: "USDC", symbol: "USDC", coingeckoCoinId: "usd-coin", coingeckoRank: 7,
  priceUsd: 1.0001, priceLocal: 1.0001, priceChange24h: 0.01, marketCapUsd: 61_000_000_000, marketCapLocal: 61_000_000_000,
  liquidityUsd: 420_000_000, liquidityLocal: 420_000_000, poolAgeDays: 1500, top10HolderPct: 52.3,
  security: security({ mintAuthority: "active", freezeAuthority: "active" }),
}), { otherMatchesCount: 23, alternates: [alt("Fu5yWfSJmbUQ5D3PwmuAZFrXFUQrkWTyBPU2hyM8V1qx", "USD Coin (fake)", "USDC", 1_100)] });

const chainFact: PlainFact = {
  id: "chain", label: "Chain", shortValue: "Native on Ethereum — view only",
  detail: "Native on Ethereum — view only", status: "neutral", source: "coingecko",
};

export const eth: TokenCardData = {
  kind: "non-solana", query: "ETH", queryKind: "cashtag", verdict: "established", verdictTitle: "Looks established",
  verdictSubtitle: "This token has an established trading market. Its price can still fall.",
  chainName: "Ethereum", isReadOnly: true, facts: [chainFact],
  token: token({
    name: "Ethereum", symbol: "ETH", coingeckoCoinId: "ethereum", coingeckoRank: 2,
    priceUsd: 3_912.4, priceLocal: 3_912.4, priceChange24h: -1.8, marketCapUsd: 471_000_000_000, marketCapLocal: 471_000_000_000,
  }),
  copycat: {
    otherMatchesCount: 7, canonicalToken: null, postMismatch: false, postLinkedAddress: null, message: null,
    alternates: [alt("2FPyTwcZLUg1MDrwsyoP4D6s1tM7hAkHYRjkNb5w6Pxk", "Ether (Portal)", "ETH", 2_800_000), alt(CAT_B, "ETH on Sol", "ETH", 3_400)],
  },
  currency: "usd", fxRate: 1, fetchedAt: "2026-12-10T12:00:00.000Z", attribution: COINGECKO_ATTRIBUTION,
};

const ambiguousVerdict = (symbol: string) => evaluateVerdict({
  queryKind: "cashtag", address: null, symbol, coingeckoCoinId: null, coingeckoRank: null,
  liquidityUsd: null, poolAgeDays: null, top10HolderPct: null, security: null, isAmbiguous: true,
});

const { copycatMessage: _unused, ...catVerdict } = ambiguousVerdict("CAT");
export const catAmbiguous: TokenCardData = {
  kind: "ambiguous", query: "CAT", queryKind: "cashtag", ...catVerdict, chainName: "Solana", isReadOnly: true, token: null,
  copycat: {
    otherMatchesCount: 5, canonicalToken: null, postMismatch: false, postLinkedAddress: null, message: null,
    alternates: [
      alt(CAT_A, "Cat in a Dogs World", "CAT", 48_200, { poolAgeDays: 310 }),
      alt(CAT_B, "Simons Cat", "CAT", 31_900),
      alt("3oQwNvAfZMuPWjVPC12ukY7RPA9JiGwLod6Pr4Lkpump", "Catcoin", "CAT", 12_400),
      alt("CATbDzd4b8LE4G1gC1qtqvB2mxtsL7KzbNfKJpCU1H7V", "cat", "CAT", 910),
      alt("4k3Dyjzvzp8eMZWUXbBCjEvwSkkk59S5iCNLY3QrkX6R", "CAT 2.0", "CAT", null),
    ],
  },
  currency: "usd", fxRate: 1, fetchedAt: "2026-12-10T12:00:00.000Z", attribution: COINGECKO_ATTRIBUTION,
};

/** Address lookups for tokens offered from a list, built from their list row so every row opens a card. */
function fromAlternate(source: AlternateToken): TokenCardData {
  return solanaCard(source.address, "address", token({
    address: source.address, name: source.name, symbol: source.symbol, priceUsd: 0.0042, priceLocal: 0.0042,
    priceChange24h: -6.1, liquidityUsd: source.liquidityUsd, liquidityLocal: source.liquidityUsd,
    poolAgeDays: source.poolAgeDays ?? 9, top10HolderPct: 71.5, coingeckoCoinId: source.coingeckoCoinId,
    coingeckoRank: source.coingeckoRank, security: security({ gtVerified: source.gtVerified }),
  }));
}

/** Resolves a LOOKUP the way the proxy would, from fixtures only. Returns null for "Token not found". */
export function lookupFixture(kind: "cashtag" | "address", q: string, postAddress?: string): TokenCardData | null {
  if (kind === "cashtag") {
    const symbol = q.replace(/^\$/, "").toUpperCase();
    if (symbol === "BONK") return postAddress === FAKE_BONK ? bonkCopycat : bonkEstablished;
    return { USDC: usdc, ETH: eth, CAT: catAmbiguous }[symbol] ?? null;
  }
  if (q === BONK) return bonkByAddress;
  if (q === FAKE_BONK) return bonkCopycatByAddress;
  if (q === USDC) return usdc;
  if (q === NEW_TOKEN) return newToken;
  const listed = [...catAmbiguous.copycat.alternates, ...bonkLookalikes, ...eth.copycat.alternates, ...usdc.copycat.alternates]
    .find(({ address }) => address === q);
  return listed ? fromAlternate(listed) : null;
}

export function quoteFixture(outputMint: string, inputAsset: "USDC" | "SOL", symbol = "BONK"): SwapQuoteResponse {
  const outAmountUi = symbol === "BONK" ? "534759.358" : "43290.04";
  return {
    inputAsset, inputMint: inputAsset === "USDC" ? USDC : "So11111111111111111111111111111111111111112", outputMint,
    amountUsd: 10, inAmount: inputAsset === "USDC" ? "10000000" : "71240000", inAmountUi: inputAsset === "USDC" ? "10" : "0.07124",
    outAmount: "0", outAmountUi, outDecimals: 5, priceImpactPct: outputMint === NEW_TOKEN ? 4.6 : 0.12, routeLabel: "Raydium CLMM → Orca",
  };
}

