import { formatAge, formatCurrency } from "./format.js";
import type { AlternateToken, PlainFact, TokenSecurity, VerdictKind } from "./types.js";

export const REGULATED_STABLECOINS: ReadonlySet<string> = new Set([
  "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v",
  "Es9vMFrzaCERmJfrF4H2FYD4KCoNkY11McCe8BenwNYB",
  "2b1kV6DkPAnxd5ixfnxCpjxmKwqjjaYmCZfHsFu24GXo",
]);

export interface VerdictInput {
  queryKind: "cashtag" | "address";
  address: string | null;
  symbol: string;
  coingeckoCoinId: string | null;
  coingeckoRank: number | null;
  liquidityUsd: number | null;
  poolAgeDays: number | null;
  top10HolderPct: number | null;
  security: TokenSecurity | null;
  canonicalToken?: AlternateToken | null;
  postMismatch?: boolean;
  isAmbiguous?: boolean;
}

export interface VerdictResult {
  verdict: VerdictKind;
  verdictTitle: string;
  verdictSubtitle: string;
  facts: PlainFact[];
  copycatMessage: string | null;
}

function authorityFact(id: "mint" | "freeze", security: TokenSecurity | null, stablecoin: boolean): PlainFact {
  const mint = id === "mint";
  const fact: PlainFact = {
    id,
    label: mint ? "Token supply" : "Wallet freezing",
    shortValue: "Unknown",
    detail: mint ? "We could not check who can create more tokens." : "We could not check who can freeze tokens.",
    status: "neutral",
  };
  const authority = mint ? security?.mintAuthority : security?.freezeAuthority;
  if (authority === "revoked") {
    fact.shortValue = mint ? "Can't print more" : "Can't freeze wallets";
    fact.detail = mint ? "No one can create more tokens using this permission." : "No one can freeze wallets using this permission.";
    fact.status = "good";
  } else if (authority === "active") {
    fact.shortValue = stablecoin
      ? mint ? "Issuer controls supply" : "Issuer can freeze tokens"
      : mint ? "Creator can print more" : "Creator can freeze your tokens";
    fact.detail = stablecoin
      ? mint ? "Issuer controls supply (normal for stablecoins)" : "The issuer can freeze tokens. This is normal for regulated stablecoins."
      : mint ? "Whoever holds this permission can create more tokens." : "Whoever holds this permission can block transfers from your wallet.";
    fact.status = stablecoin ? "neutral" : "danger";
  }
  if (security && security.authoritySource !== "none") {
    fact.source = security.crossCheckStatus === "confirmed" ? "both" : security.authoritySource;
    if (security.crossCheckStatus === "rpc-caught" && authority === "active") {
      fact.detail += " Solana's on-chain check found an active permission that CoinGecko missed.";
    }
  }
  return fact;
}

function findCopycatReason(input: VerdictInput, verified: boolean, hasPowerfulExtension: boolean): string | null {
  const { security, canonicalToken: canonical, liquidityUsd } = input;
  if (security?.isHoneypot === "yes") return "This token may let you buy it and then block you from selling.";
  if (input.postMismatch) return "The post links to a different token with the same ticker.";
  if (!verified && hasPowerfulExtension) return "This unverified token has a setting that can let someone move your tokens or freeze them by default.";

  if (
    input.queryKind === "address" && input.address && canonical &&
    canonical.address !== input.address && canonical.symbol.toUpperCase() === input.symbol.toUpperCase() &&
    (!verified || (liquidityUsd !== null && liquidityUsd < 50_000))
  ) {
    const canonicalLiquidity = canonical.liquidityUsd;
    if (canonicalLiquidity === null || liquidityUsd === null) return null;
    const largerListedToken = Boolean(canonical.coingeckoCoinId) && canonicalLiquidity > liquidityUsd;
    if (largerListedToken || (canonicalLiquidity >= 100_000 && canonicalLiquidity >= 20 * liquidityUsd)) {
      return `A different token named ${canonical.name} uses this ticker and has more money available for trading.`;
    }
  }
  return null;
}

export function evaluateVerdict(input: VerdictInput): VerdictResult {
  const { liquidityUsd, poolAgeDays, top10HolderPct, coingeckoRank, security } = input;
  const listed = Boolean(input.coingeckoCoinId);
  const verified = listed || security?.gtVerified === true;
  const stablecoin = input.address !== null && REGULATED_STABLECOINS.has(input.address);
  const lowLiquidity = liquidityUsd === null || liquidityUsd < 50_000;
  const young = poolAgeDays !== null && poolAgeDays < 14 && (coingeckoRank === null || coingeckoRank > 500);
  const concentrated = top10HolderPct !== null && top10HolderPct > 75 && (coingeckoRank === null || coingeckoRank > 200);
  const warnings = security?.token2022Warnings ?? [];
  const warningKeys = warnings.map((warning) => warning.toLowerCase().replace(/[^a-z0-9]/g, ""));
  const powerfulExtension = warningKeys.some((warning) => /permanentdelegate|defaultaccountstatefrozen/.test(warning));
  const transferWarning = warningKeys.some((warning) => /transferfee|transferhook/.test(warning));

  const copycatMessage = findCopycatReason(input, verified, powerfulExtension);
  if (input.isAmbiguous && !copycatMessage) {
    return {
      verdict: "ambiguous",
      verdictTitle: `Multiple tokens use $${input.symbol.toUpperCase()}`,
      verdictSubtitle: "Pick the token you meant — we never guess on ambiguous tickers.",
      facts: [],
      copycatMessage: null,
    };
  }

  const mint = authorityFact("mint", security, stablecoin);
  const freeze = authorityFact("freeze", security, stablecoin);
  const facts: PlainFact[] = [
    {
      id: "liquidity",
      label: "Selling",
      shortValue: liquidityUsd === null ? "Unknown" : lowLiquidity ? "Hard to sell large amounts" : "Can sell easily",
      detail: liquidityUsd === null
        ? "We could not check how much money is available for trading."
        : `${formatCurrency(liquidityUsd, "usd", { compact: true })} is available for trading. Large sales may drive the price down.`,
      status: lowLiquidity ? "warn" : "good",
      source: "coingecko",
    },
    {
      id: "age",
      label: "Market age",
      shortValue: formatAge(poolAgeDays),
      detail: "How long this market has been open for trading.",
      status: poolAgeDays === null ? "neutral" : young ? "warn" : "good",
      source: "coingecko",
    },
    mint,
    freeze,
    {
      id: "holders",
      label: "Who owns the tokens",
      shortValue: top10HolderPct === null ? "Unknown" : `Top 10 own ${Number(top10HolderPct.toFixed(1))}%`,
      detail: "When a few wallets own most of the tokens, their sales can drive the price down.",
      status: top10HolderPct === null ? "neutral" : concentrated ? "warn" : "good",
      source: "coingecko",
    },
  ];
  if (warnings.length) {
    facts.push({
      id: "extensions",
      label: "Extra token settings",
      shortValue: powerfulExtension ? "Tokens can be controlled by someone else" : transferWarning ? "Extra rules for transfers" : "Extra settings found",
      detail: powerfulExtension
        ? "A setting can let someone move tokens from your wallet or start wallets with transfers frozen."
        : transferWarning
          ? "Transfers may have extra fees or rules that can affect whether a transfer goes through."
          : "This token has extra settings that may affect how it works.",
      status: powerfulExtension ? "danger" : transferWarning ? "warn" : "neutral",
      ...(security?.authoritySource === "solana-rpc" ? { source: "solana-rpc" } : security?.authoritySource === "coingecko" ? { source: "coingecko" } : {}),
    });
  }

  if (copycatMessage) {
    return { verdict: "copycat", verdictTitle: "Likely a copycat", verdictSubtitle: copycatMessage, facts, copycatMessage };
  }
  const hasRedFlags = lowLiquidity || young || concentrated || mint.status === "danger" ||
    freeze.status === "danger" || transferWarning || powerfulExtension;
  const ageEstablished = (listed && coingeckoRank !== null && coingeckoRank <= 500) ||
    (poolAgeDays !== null && poolAgeDays >= 30);
  if (verified && liquidityUsd !== null && liquidityUsd >= 100_000 &&
      ageEstablished && !hasRedFlags) {
    return {
      verdict: "established",
      verdictTitle: "Looks established",
      verdictSubtitle: "This token has an established trading market. Its price can still fall.",
      facts,
      copycatMessage: null,
    };
  }
  return {
    verdict: "risky",
    verdictTitle: "New and risky",
    verdictSubtitle: hasRedFlags
      ? "One or more checks found reasons to be careful."
      : "There is too little evidence to call this token established.",
    facts,
    copycatMessage: null,
  };
}
