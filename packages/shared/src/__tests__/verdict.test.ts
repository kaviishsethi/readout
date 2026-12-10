import { describe, expect, it } from "vitest";
import { evaluateVerdict, REGULATED_STABLECOINS } from "../verdict.js";
import type { VerdictInput } from "../verdict.js";
import type { AlternateToken, TokenSecurity } from "../types.js";

const security: TokenSecurity = {
  mintAuthority: "revoked",
  freezeAuthority: "revoked",
  authoritySource: "solana-rpc",
  crossCheckStatus: "confirmed",
  isHoneypot: "no",
  tokenProgram: "spl-token",
  token2022Warnings: [],
  gtVerified: false,
  gtScore: null,
};

const established: VerdictInput = {
  address: "DezXAZ8z7PnrnRJjz3wXBoRgixCa6jVvh8MGS2B263",
  symbol: "BONK",
  queryKind: "address",
  coingeckoCoinId: "bonk",
  coingeckoRank: 501,
  liquidityUsd: 100_000,
  poolAgeDays: 30,
  top10HolderPct: 75,
  security,
};

const alternate: AlternateToken = {
  address: "So11111111111111111111111111111111111111112",
  name: "Original token",
  symbol: "bonk",
  imageUrl: null,
  priceUsd: null,
  marketCapUsd: null,
  liquidityUsd: 100_000,
  coingeckoCoinId: null,
  coingeckoRank: null,
  gtVerified: false,
  poolAgeDays: null,
};

describe("copycat and ambiguity", () => {
  it("prioritizes a honeypot over ambiguity and strong market metrics", () => {
    expect(evaluateVerdict({
      ...established,
      isAmbiguous: true,
      security: { ...security, isHoneypot: "yes" },
    }).verdict).toBe("copycat");
  });

  it("prioritizes a post mismatch over ambiguity", () => {
    expect(evaluateVerdict({ ...established, queryKind: "cashtag", postMismatch: true, isAmbiguous: true })).toMatchObject({
      verdict: "copycat",
      copycatMessage: expect.stringContaining("post links"),
    });
  });

  it("leaves the facts empty when the ticker is unresolved", () => {
    expect(evaluateVerdict({ ...established, queryKind: "cashtag", isAmbiguous: true })).toMatchObject({
      verdict: "ambiguous",
      facts: [],
      copycatMessage: null,
    });
  });

  const unlisted: VerdictInput = { ...established, coingeckoCoinId: null, liquidityUsd: 5_000, canonicalToken: alternate };
  it("flags an exact-symbol alternative at both liquidity thresholds", () => {
    expect(evaluateVerdict(unlisted).verdict).toBe("copycat");
  });
  it("flags a larger listed alternative without requiring twenty times the liquidity", () => {
    expect(evaluateVerdict({ ...unlisted, canonicalToken: { ...alternate, coingeckoCoinId: "original", liquidityUsd: 6_000 } }).verdict)
      .toBe("copycat");
  });
  it.each([
    { canonicalToken: { ...alternate, liquidityUsd: 99_999 } },
    { liquidityUsd: 5_001 },
    { liquidityUsd: null },
    { canonicalToken: { ...alternate, symbol: "BONKX" } },
    { canonicalToken: { ...alternate, address: established.address! } },
    { queryKind: "cashtag" as const },
  ])("requires evidence for an address-based copycat warning %#", (changes) => {
    expect(evaluateVerdict({ ...unlisted, ...changes }).verdict).toBe("risky");
  });
  it.each(["permanentDelegate", 'defaultAccountState: "frozen"'])("flags an unverified token with %s", (warning) => {
    expect(evaluateVerdict({
      ...established,
      coingeckoCoinId: null,
      security: { ...security, tokenProgram: "token-2022", token2022Warnings: [warning] },
    }).verdict).toBe("copycat");
  });
});

describe("market and security checks", () => {
  it("marks a listed token established at the liquidity and age thresholds", () => {
    expect(evaluateVerdict(established).verdict).toBe("established");
  });
  it("accepts GeckoTerminal verification as evidence", () => {
    expect(evaluateVerdict({ ...established, coingeckoCoinId: null, security: { ...security, gtVerified: true } }).verdict)
      .toBe("established");
  });
  it.each([
    { liquidityUsd: null },
    { liquidityUsd: 49_999 },
    { liquidityUsd: 99_999 },
    { poolAgeDays: 29 },
    { poolAgeDays: null },
    { coingeckoCoinId: null },
    { top10HolderPct: 75.1 },
    { security: { ...security, mintAuthority: "active" as const } },
    { security: { ...security, freezeAuthority: "active" as const } },
    { security: { ...security, tokenProgram: "token-2022" as const, token2022Warnings: ["transferFeeConfig"] } },
    { security: { ...security, tokenProgram: "token-2022" as const, token2022Warnings: ["transferHook"] } },
  ])("uses the risky verdict when the evidence falls short %#", (changes) => {
    expect(evaluateVerdict({ ...established, ...changes }).verdict).toBe("risky");
  });
  it("uses the exact ranked exceptions for age and holders", () => {
    expect(evaluateVerdict({ ...established, poolAgeDays: 13, coingeckoRank: 500 }).facts.find(({ id }) => id === "age")?.status).toBe("good");
    expect(evaluateVerdict({ ...established, poolAgeDays: 13, coingeckoRank: 500 }).verdict).toBe("established");
    expect(evaluateVerdict({ ...established, poolAgeDays: 13, coingeckoRank: 501 }).facts.find(({ id }) => id === "age")?.status).toBe("warn");
    expect(evaluateVerdict({ ...established, poolAgeDays: 14 }).facts.find(({ id }) => id === "age")?.status).toBe("good");
    expect(evaluateVerdict({ ...established, top10HolderPct: 90, coingeckoRank: 200 }).verdict).toBe("established");
    expect(evaluateVerdict({ ...established, top10HolderPct: 90, coingeckoRank: 201 }).verdict).toBe("risky");
  });
  it("uses clear plain-English verdict titles", () => {
    expect(evaluateVerdict(established).verdictTitle).toBe("Looks established");
    expect(evaluateVerdict({ ...established, liquidityUsd: 10_000 }).verdictTitle).toBe("New and risky");
    expect(evaluateVerdict({ ...established, postMismatch: true }).verdictTitle).toBe("Likely a copycat");
    expect(evaluateVerdict({ ...established, queryKind: "cashtag", isAmbiguous: true }).verdictTitle).toBe("Multiple tokens use $BONK");
  });
  it.each([...REGULATED_STABLECOINS])("explains issuer permissions for %s", (address) => {
    const result = evaluateVerdict({
      ...established,
      address,
      security: { ...security, mintAuthority: "active", freezeAuthority: "active" },
    });
    expect(result.verdict).toBe("established");
    expect(result.facts).toEqual(expect.arrayContaining([
      expect.objectContaining({ id: "mint", status: "neutral", detail: "Issuer controls supply (normal for stablecoins)" }),
      expect.objectContaining({ id: "freeze", status: "neutral" }),
    ]));
  });
  it("shows plain facts and identifies the authority check that found an active permission", () => {
    const result = evaluateVerdict({
      ...established,
      security: { ...security, mintAuthority: "active", crossCheckStatus: "rpc-caught" },
    });
    expect(result.facts).toEqual([
      expect.objectContaining({ id: "liquidity", shortValue: "Can sell easily", source: "coingecko" }),
      expect.objectContaining({ id: "age", shortValue: "1 month old" }),
      expect.objectContaining({ id: "mint", shortValue: "Creator can print more", source: "solana-rpc", detail: expect.stringContaining("CoinGecko missed") }),
      expect.objectContaining({ id: "freeze", shortValue: "Can't freeze wallets" }),
      expect.objectContaining({ id: "holders", shortValue: "Top 10 own 75%" }),
    ]);
  });
  it("shows unknown permissions and explains transfer warnings", () => {
    const result = evaluateVerdict({
      ...established,
      security: { ...security, mintAuthority: "unknown", tokenProgram: "token-2022", token2022Warnings: ["transferHook"] },
    });
    expect(result.facts).toEqual(expect.arrayContaining([
      expect.objectContaining({ id: "mint", shortValue: "Unknown", source: "both" }),
      expect.objectContaining({ id: "extensions", status: "warn", source: "solana-rpc" }),
    ]));
  });
});
