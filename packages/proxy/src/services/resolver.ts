import { COINGECKO_ATTRIBUTION, evaluateVerdict } from "@app/shared";
import type { AlternateToken, AuthorityStatus, CurrencyCode, TokenCardData, TokenSecurity } from "@app/shared";
import { CoinGeckoClient, numeric } from "./coingecko.js";
import type { Coin, PoolAttributes, Resource, SearchCoin, TokenAttributes } from "./coingecko.js";
import { SOL, SolanaClient } from "./solana.js";
import type { MintState } from "./solana.js";

export interface LookupRequest {
  kind: "cashtag" | "address";
  q: string;
  currency: CurrencyCode;
  postAddress?: string;
}

type CardToken = NonNullable<TokenCardData["token"]>;
interface MintData {
  address: string;
  attributes: TokenAttributes;
  pools: Resource<PoolAttributes>[];
  info?: TokenAttributes;
  holders: Awaited<ReturnType<CoinGeckoClient["getTopHolders"]>>;
  rpc: MintState;
}
const quoteSymbols = new Set(["USDC", "USDT", "SOL", "WSOL"]);
const chainNames: Record<string, string> = {
  ethereum: "Ethereum", bitcoin: "Bitcoin", dogecoin: "Dogecoin",
  ripple: "XRP Ledger", cardano: "Cardano", "binance-smart-chain": "BNB Smart Chain",
};

function authority(value: unknown): AuthorityStatus {
  if (value === "yes" || value === "active") return "active";
  if (value === "no" || value === "revoked") return "revoked";
  return "unknown";
}

export function crossCheckSecurity(info: TokenAttributes | undefined, rpc: MintState): TokenSecurity {
  const mint = authority(info?.mint_authority);
  const freeze = authority(info?.freeze_authority);
  const caught = rpc.ok && ((rpc.mintAuthority === "active" && mint !== "active") ||
    (rpc.freezeAuthority === "active" && freeze !== "active"));
  return {
    mintAuthority: rpc.ok ? rpc.mintAuthority : mint,
    freezeAuthority: rpc.ok ? rpc.freezeAuthority : freeze,
    authoritySource: rpc.ok ? "solana-rpc" : info ? "coingecko" : "none",
    crossCheckStatus: caught ? "rpc-caught" : rpc.ok ? "confirmed" : "coingecko-only",
    isHoneypot: info?.is_honeypot === "yes" || info?.is_honeypot === "no" ? info.is_honeypot : "unknown",
    tokenProgram: rpc.ok ? rpc.tokenProgram : "unknown",
    token2022Warnings: rpc.ok ? rpc.token2022Warnings : [],
    gtVerified: info?.gt_verified === true,
    gtScore: numeric(info?.gt_score),
  };
}

function tokenAddress(relation: string | undefined): string | undefined {
  return relation?.startsWith("solana_") ? relation.slice(7) : undefined;
}

function poolAge(pools: Resource<PoolAttributes>[]): number | null {
  const times = pools.map(pool => Date.parse(pool.attributes.pool_created_at ?? "")).filter(Number.isFinite);
  return times.length ? Math.max(0, (Date.now() - Math.min(...times)) / 86_400_000) : null;
}

function asAlternate(address: string, token?: TokenAttributes, coin?: SearchCoin): AlternateToken {
  return {
    address,
    name: token?.name ?? coin?.name ?? address,
    symbol: token?.symbol ?? coin?.symbol ?? "",
    imageUrl: token?.image_url ?? token?.image?.large ?? coin?.large ?? null,
    priceUsd: numeric(token?.price_usd),
    marketCapUsd: numeric(token?.market_cap_usd),
    liquidityUsd: numeric(token?.total_reserve_in_usd),
    coingeckoCoinId: token?.coingecko_coin_id ?? coin?.id ?? null,
    coingeckoRank: coin?.market_cap_rank ?? null,
    gtVerified: token?.gt_verified === true,
    poolAgeDays: null,
  };
}

function compareLiquidity(a: AlternateToken, b: AlternateToken): number {
  return (b.liquidityUsd ?? 0) - (a.liquidityUsd ?? 0) || (b.marketCapUsd ?? 0) - (a.marketCapUsd ?? 0);
}

function local(value: number | null, fx: number): number | null {
  return value === null ? null : value * fx;
}

export class LookupNotFound extends Error {}

export class Resolver {
  constructor(private readonly cg: CoinGeckoClient, private readonly solana: SolanaClient) {}

  private async matches(ticker: string) {
    const [coins, pools] = await Promise.all([this.cg.search(ticker), this.cg.searchPools(ticker)]);
    const listed = coins.filter(coin => coin.symbol.toUpperCase() === ticker).sort((a, b) =>
      (a.market_cap_rank ?? Infinity) - (b.market_cap_rank ?? Infinity));
    const included = new Map(pools?.included?.map(token => [token.id, token.attributes]));
    const matches = new Map<string, AlternateToken>();
    const matchedPools = new Map<string, Resource<PoolAttributes>[]>();
    for (const pool of pools?.data ?? []) {
      for (const side of ["base", "quote"] as const) {
        const id = pool.relationships?.[`${side}_token`]?.data?.id;
        const token = included.get(id);
        const address = token?.address ?? tokenAddress(id);
        const symbol = token?.symbol?.toUpperCase();
        if (!address || symbol !== ticker || (side === "quote" && !quoteSymbols.has(ticker))) continue;
        const market = matchedPools.get(address) ?? [];
        market.push(pool);
        matchedPools.set(address, market);
        const match = asAlternate(address, token, listed.find(coin => coin.id === token?.coingecko_coin_id));
        match.priceUsd ??= numeric(pool.attributes[`${side}_token_price_usd`]);
        match.marketCapUsd ??= side === "base" ? numeric(pool.attributes.market_cap_usd) : null;
        match.liquidityUsd ??= numeric(pool.attributes.reserve_in_usd);
        const previous = matches.get(address);
        if (!previous || compareLiquidity(match, previous) < 0) matches.set(address, match);
      }
    }
    for (const [address, match] of matches) match.poolAgeDays = poolAge(matchedPools.get(address) ?? []);

    const first = listed[0];
    const coin = first ? await this.cg.getCoin(first.id) : null;
    const mint = first?.id === "solana" ? SOL : coin?.platforms?.solana || first?.platforms?.solana || null;
    const nonSolana = first && coin && first.market_cap_rank != null && !mint ? coin : null;
    let canonical = null;
    if (mint) {
      const match = matches.get(mint);
      const token = await this.cg.getSolanaToken(mint);
      canonical = asAlternate(mint, token?.data?.attributes, first);
      canonical.liquidityUsd ??= match?.liquidityUsd ?? null;
      canonical.poolAgeDays = match?.poolAgeDays ?? null;
    }
    return { listed, nonSolana, canonical, canonicalCoin: coin, matches: [...matches.values()].sort(compareLiquidity) };
  }

  private async readMint(address: string, allowPool = true): Promise<MintData> {
    const [token, pools, info, holders, rpc] = await Promise.all([
      this.cg.getSolanaToken(address), this.cg.getPools(address), this.cg.getTokenInfo(address),
      this.cg.getTopHolders(address), this.solana.getMintOnchainState(address),
    ]);
    const attributes = token?.data?.attributes;
    if (!attributes) {
      const pool = allowPool ? await this.cg.getPool(address) : null;
      const mint = tokenAddress(pool?.data?.relationships?.base_token?.data?.id);
      if (mint && mint !== address) return this.readMint(mint, false);
      throw new LookupNotFound();
    }
    return { address, attributes, pools: pools?.data ?? [], info: info?.data?.attributes, holders, rpc };
  }

  async resolveLookup({ kind, q, currency, postAddress }: LookupRequest): Promise<TokenCardData> {
    const fx = currency === "usd" ? Promise.resolve(1) : this.cg.getFxRates().then(rates => rates[currency]);
    const ticker = q.replace(/^\$/, "").toUpperCase();
    const addressData = kind === "address" ? await this.readMint(q) : null;
    const symbol = addressData ? addressData.attributes.symbol ?? addressData.info?.symbol ?? "" : ticker;
    const search = symbol ? await this.matches(symbol.toUpperCase()) :
      { listed: [], nonSolana: null, canonical: null, canonicalCoin: null, matches: [] };
    let { canonical, matches } = search;
    const fxRate = await fx;
    const base = {
      query: q, queryKind: kind, currency, fxRate,
      fetchedAt: new Date().toISOString(), attribution: COINGECKO_ATTRIBUTION,
    } as const;
    const copycat = (exclude: string | null, mismatch = false, message: string | null = null, limit = 4) => {
      const others = matches.filter(match => match.address !== exclude);
      return {
        canonicalToken: canonical, otherMatchesCount: others.length, alternates: others.slice(0, limit),
        message, postMismatch: mismatch, postLinkedAddress: postAddress ?? null,
      };
    };

    if (!addressData && search.nonSolana && !postAddress) {
      const coin = search.nonSolana;
      const chainId = coin.asset_platform_id || coin.id;
      const chainName = chainNames[chainId] ?? chainId.split("-").map(word => word.charAt(0).toUpperCase() + word.slice(1)).join(" ");
      const data = coin.market_data;
      const priceUsd = numeric(data?.current_price?.usd);
      const marketCapUsd = numeric(data?.market_cap?.usd);
      return {
        ...base, kind: "non-solana", verdict: "established", verdictTitle: "Looks established",
        verdictSubtitle: "This token has an established trading market. Its price can still fall.",
        chainName, isReadOnly: true, copycat: copycat(null),
        facts: [{ id: "chain", label: "Chain", shortValue: `Native on ${chainName} — view only`,
          detail: `Native on ${chainName} — view only`, status: "neutral", source: "coingecko" }],
        token: {
          address: null, name: coin.name, symbol: coin.symbol, imageUrl: coin.image?.large ?? coin.large ?? null,
          coingeckoCoinId: coin.id, coingeckoRank: coin.market_cap_rank ?? search.listed[0]?.market_cap_rank ?? null,
          coingeckoUrl: `https://www.coingecko.com/en/coins/${encodeURIComponent(coin.id)}`, solscanUrl: null,
          priceUsd, priceLocal: data?.current_price?.[currency] ?? local(priceUsd, fxRate),
          priceChange24h: numeric(data?.price_change_percentage_24h),
          marketCapUsd, marketCapLocal: data?.market_cap?.[currency] ?? local(marketCapUsd, fxRate),
          liquidityUsd: null, liquidityLocal: null, volume24hUsd: null, poolAgeDays: null,
          holderCount: null, top10HolderPct: null, security: null,
        },
      };
    }

    if (!canonical && matches.length && !search.nonSolana) {
      const batch = await this.cg.getSolanaTokensMulti(matches.slice(0, 6).map(match => match.address));
      const updated = new Map(batch?.data?.map(({ id, attributes }) => [attributes.address ?? tokenAddress(id), attributes]));
      matches = matches.map(match => {
        const token = updated.get(match.address);
        if (!token) return match;
        return {
          ...match, priceUsd: numeric(token.price_usd) ?? match.priceUsd,
          marketCapUsd: numeric(token.market_cap_usd) ?? match.marketCapUsd,
          liquidityUsd: numeric(token.total_reserve_in_usd) ?? match.liquidityUsd,
          coingeckoCoinId: token.coingecko_coin_id ?? match.coingeckoCoinId,
          gtVerified: token.gt_verified ?? match.gtVerified,
        };
      }).sort(compareLiquidity);
      const [first, second] = matches;
      const liquidity = first.liquidityUsd ?? 0;
      if (liquidity >= 50_000 && liquidity >= 5 * (second?.liquidityUsd ?? 0)) canonical = first;
    }

    let soleUnverifiedMatch = false;
    if (!addressData && !postAddress && !canonical) {
      if (!matches.length) throw new LookupNotFound();
      if (matches.length > 1) {
        const { copycatMessage, ...verdict } = evaluateVerdict({
          queryKind: kind, address: null, symbol, coingeckoCoinId: null, coingeckoRank: null,
          liquidityUsd: null, poolAgeDays: null, top10HolderPct: null, security: null, isAmbiguous: true,
        });
        return { ...base, ...verdict, kind: "ambiguous", chainName: "Solana", isReadOnly: true,
          token: null, copycat: copycat(null, false, copycatMessage, 5) };
      }
      soleUnverifiedMatch = true;
    }

    const { address, attributes, pools, info, holders, rpc } =
      addressData ?? await this.readMint(postAddress ?? canonical?.address ?? matches[0].address);
    const security = crossCheckSecurity(info ?? attributes, rpc);
    const basePool = pools.find(pool => tokenAddress(pool.relationships?.base_token?.data?.id) === address);
    const marketPool = basePool ?? pools[0];
    const market = marketPool?.attributes;
    const quoteSide = !basePool && tokenAddress(marketPool?.relationships?.quote_token?.data?.id) === address;
    const alternate = asAlternate(address, { ...attributes, ...info }, search.listed.find(coin =>
      coin.id === (info?.coingecko_coin_id ?? attributes.coingecko_coin_id) ||
      (canonical?.address === address && coin.id === canonical?.coingeckoCoinId)));
    const priceUsd = numeric(attributes.price_usd) ?? numeric(quoteSide ? market?.quote_token_price_usd : market?.base_token_price_usd);
    const liquidityUsd = numeric(attributes.total_reserve_in_usd) ?? numeric(market?.reserve_in_usd);
    const marketCapUsd = numeric(attributes.market_cap_usd);
    const holdings = holders?.data?.attributes?.holders?.map(holder => numeric(holder.percentage));
    const top10HolderPct = holdings?.length && holdings.every(value => value !== null)
      ? holdings.reduce<number>((sum, value) => sum + (value ?? 0), 0)
      : numeric(info?.holders?.distribution_percentage?.top_10);
    const coinChange24h = alternate.coingeckoCoinId && search.canonicalCoin?.id === alternate.coingeckoCoinId
      ? numeric(search.canonicalCoin.market_data?.price_change_percentage_24h)
      : null;
    const token: CardToken = {
      ...alternate,
      priceUsd, priceLocal: local(priceUsd, fxRate), liquidityUsd, liquidityLocal: local(liquidityUsd, fxRate),
      marketCapUsd, marketCapLocal: local(marketCapUsd, fxRate), security,
      priceChange24h: (quoteSide ? null : numeric(market?.price_change_percentage?.h24)) ?? coinChange24h,
      volume24hUsd: numeric(attributes.volume_usd?.h24 ?? market?.volume_usd?.h24),
      poolAgeDays: poolAge(pools),
      holderCount: numeric(info?.holders?.count), top10HolderPct,
      coingeckoUrl: alternate.coingeckoCoinId
        ? `https://www.coingecko.com/en/coins/${encodeURIComponent(alternate.coingeckoCoinId)}` : null,
      solscanUrl: `https://solscan.io/token/${encodeURIComponent(address)}`,
    };
    if (canonical?.address === address) {
      canonical = { ...alternate, priceUsd, marketCapUsd, liquidityUsd, poolAgeDays: token.poolAgeDays };
    }
    const mismatch = kind === "cashtag" && Boolean(postAddress) &&
      (canonical ? canonical.address !== address : Boolean(search.nonSolana));
    const { copycatMessage, ...verdict } = evaluateVerdict({
      ...token, queryKind: kind, canonicalToken: canonical, postMismatch: mismatch,
    });
    if (soleUnverifiedMatch && verdict.verdict !== "copycat") {
      verdict.verdictSubtitle = `Only 1 unverified Solana match found for $${symbol.toUpperCase()} — check the address before buying.`;
    }
    return { ...base, ...verdict, kind: "solana", chainName: "Solana", isReadOnly: false,
      token, copycat: copycat(address, mismatch, copycatMessage) };
  }
}
