export const SUPPORTED_CURRENCIES = [
  { code: "usd", symbol: "$", label: "US Dollar" },
  { code: "eur", symbol: "€", label: "Euro" },
  { code: "gbp", symbol: "£", label: "British Pound" },
  { code: "cad", symbol: "CA$", label: "Canadian Dollar" },
  { code: "aud", symbol: "A$", label: "Australian Dollar" },
  { code: "jpy", symbol: "¥", label: "Japanese Yen" },
  { code: "inr", symbol: "₹", label: "Indian Rupee" },
  { code: "brl", symbol: "R$", label: "Brazilian Real" },
  { code: "sgd", symbol: "S$", label: "Singapore Dollar" },
  { code: "chf", symbol: "CHF", label: "Swiss Franc" },
] as const;

export type CurrencyCode = (typeof SUPPORTED_CURRENCIES)[number]["code"];
export type VerdictKind = "established" | "risky" | "copycat" | "ambiguous";
export type AuthorityStatus = "revoked" | "active" | "unknown";
export type AuthoritySource = "solana-rpc" | "coingecko" | "none";
export type CrossCheckStatus = "confirmed" | "rpc-caught" | "coingecko-only";
export type FactStatus = "good" | "warn" | "danger" | "neutral";

export interface PlainFact {
  id: "liquidity" | "age" | "mint" | "freeze" | "holders" | "extensions" | "chain";
  label: string;
  shortValue: string;
  detail: string;
  status: FactStatus;
  source?: "solana-rpc" | "coingecko" | "both";
}

export interface AlternateToken {
  address: string;
  name: string;
  symbol: string;
  imageUrl: string | null;
  priceUsd: number | null;
  marketCapUsd: number | null;
  liquidityUsd: number | null;
  coingeckoCoinId: string | null;
  coingeckoRank: number | null;
  gtVerified: boolean;
  poolAgeDays: number | null;
}

export interface TokenSecurity {
  mintAuthority: AuthorityStatus;
  freezeAuthority: AuthorityStatus;
  authoritySource: AuthoritySource;
  crossCheckStatus: CrossCheckStatus;
  isHoneypot: "yes" | "no" | "unknown";
  tokenProgram: "spl-token" | "token-2022" | "unknown";
  token2022Warnings: string[];
  gtVerified: boolean;
  gtScore: number | null;
}

export const COINGECKO_ATTRIBUTION = "Data by CoinGecko API";

export interface TokenCardData {
  kind: "solana" | "non-solana" | "ambiguous";
  query: string;
  queryKind: "cashtag" | "address";
  verdict: VerdictKind;
  verdictTitle: string;
  verdictSubtitle: string;
  chainName: string;
  isReadOnly: boolean;
  token: {
    address: string | null;
    name: string;
    symbol: string;
    imageUrl: string | null;
    coingeckoCoinId: string | null;
    coingeckoRank: number | null;
    coingeckoUrl: string | null;
    solscanUrl: string | null;
    priceUsd: number | null;
    priceLocal: number | null;
    priceChange24h: number | null;
    marketCapUsd: number | null;
    marketCapLocal: number | null;
    liquidityUsd: number | null;
    liquidityLocal: number | null;
    volume24hUsd: number | null;
    poolAgeDays: number | null;
    holderCount: number | null;
    top10HolderPct: number | null;
    security: TokenSecurity | null;
  } | null;
  facts: PlainFact[];
  copycat: {
    otherMatchesCount: number;
    canonicalToken: AlternateToken | null;
    alternates: AlternateToken[];
    postMismatch: boolean;
    postLinkedAddress: string | null;
    message: string | null;
  };
  currency: CurrencyCode;
  fxRate: number;
  fetchedAt: string;
  attribution: typeof COINGECKO_ATTRIBUTION;
}

export type SwapInputAsset = "USDC" | "SOL";

export interface SwapQuoteRequest {
  outputMint: string;
  amountUsd?: number;
  inputAsset?: SwapInputAsset;
  slippageBps?: number;
}

export interface SwapQuoteResponse {
  inputAsset: SwapInputAsset;
  inputMint: string;
  outputMint: string;
  amountUsd: number;
  inAmount: string;
  inAmountUi: string;
  outAmount: string;
  outAmountUi: string;
  outDecimals: number;
  priceImpactPct: number;
  routeLabel: string;
}

export interface SwapBuildRequest {
  userPublicKey: string;
  outputMint: string;
  amountUsd?: number;
  inputAsset?: SwapInputAsset;
  slippageBps?: number;
}

export interface SwapBuildResponse {
  /** Base64-encoded unsigned VersionedTransaction for wallet review and signing. */
  swapTransaction: string;
  lastValidBlockHeight: number;
  quote: SwapQuoteResponse;
}
