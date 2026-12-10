const BASE58 = "123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz";
const PROGRAM_IDS = new Set([
  "11111111111111111111111111111111",
  "TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA",
  "TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb",
  "ATokenGPvbdGVxr1b2hvZbsiqW5xWH25efTNsLJA8knL",
  "ComputeBudget111111111111111111111111111111",
]);
const WRAPPED_SOL = "So11111111111111111111111111111111111111112";

export function extractCashtags(text: string): string[] {
  const plainText = text.replace(
    /(?:[a-z][a-z\d+.-]*:\/\/|www\.)[^\s<>]+|\b(?:[\w-]+\.)+[a-z]{2,}(?:[/?#][^\s<>]*)?|[^\s<>]+@[^\s<>]+/gi,
    " ",
  );
  const matches = plainText.matchAll(/(?<![\p{L}\p{N}_$])\$([A-Za-z][A-Za-z0-9]{1,9})(?![\p{L}\p{N}_])/gu);
  return [...new Set(Array.from(matches, (match) => match[1].toUpperCase()))];
}

export function isValidSolanaAddress(value: string): boolean {
  if (value === WRAPPED_SOL) return true;
  if (!/^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(value) || PROGRAM_IDS.has(value)) return false;
  if (!/[A-Z]/.test(value) || !/[a-z]/.test(value) || !/\d/.test(value) || new Set(value).size < 8) return false;

  let decoded = 0n;
  for (const char of value) {
    decoded = decoded * 58n + BigInt(BASE58.indexOf(char));
  }
  const leadingZeroes = value.match(/^1*/)?.[0].length ?? 0;
  const significantBytes = Math.ceil(decoded.toString(16).length / 2);
  return leadingZeroes + significantBytes === 32;
}

export function extractSolanaAddresses(text: string): string[] {
  const words = text.match(/[\p{L}\p{N}_]+/gu) ?? [];
  return [...new Set(words.filter(isValidSolanaAddress))];
}

/** Extracts an address to resolve. Some routes carry a pool or trading pair address. */
export function extractSolanaAddressFromUrl(url: string): string | null {
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    return null;
  }
  if (!["https:", "http:"].includes(parsed.protocol)) return null;

  const host = parsed.hostname.replace(/^www\./, "");
  const path = parsed.pathname.replace(/\/$/, "");
  let address: string | null | undefined;
  switch (host) {
    case "dexscreener.com":
      address = path.match(/^\/solana\/([^/]+)$/)?.[1];
      break;
    case "birdeye.so":
      if ((parsed.searchParams.get("chain") ?? "solana") === "solana") {
        address = path.match(/^\/token\/([^/]+)$/)?.[1];
      }
      break;
    case "jup.ag":
    case "lite.jup.ag":
      address = path.match(/^\/(?:tokens?|swap)\/([^/]+)$/)?.[1];
      if (path === "/swap") address = parsed.searchParams.get("outputMint");
      if (address?.includes("-")) address = address.split("-").at(-1);
      break;
    case "pump.fun":
      address = path.match(/^\/(?:coin\/)?([^/]+)$/)?.[1];
      break;
    case "solscan.io":
      address = path.match(/^\/token\/([^/]+)$/)?.[1];
      break;
    case "coingecko.com":
      address = path.match(/^\/(?:[a-z-]+\/)?coins\/[^/]+\/solana\/([^/]+)$/)?.[1]
        ?? path.match(/^\/(?:[a-z-]+\/)?(?:chains|networks)\/solana\/tokens\/([^/]+)$/)?.[1];
      break;
    case "geckoterminal.com":
      address = path.match(/^\/(?:[a-z-]+\/)?solana\/(?:pools|tokens)\/([^/]+)$/)?.[1];
      break;
    case "photon-sol.tinyastro.io":
      address = path.match(/^\/(?:[a-z-]+\/)?(?:lp|token)\/([^/]+)$/)?.[1];
      break;
    case "axiom.trade":
      if ((parsed.searchParams.get("chain") ?? "sol") === "sol" || parsed.searchParams.get("chain") === "solana") {
        address = path.match(/^\/(?:meme|token|trade)\/([^/]+)$/)?.[1];
      }
      break;
    case "x.com":
    case "twitter.com":
    case "mobile.x.com":
    case "mobile.twitter.com": {
      if (path === "/search") {
        const rawQ = parsed.searchParams.get("q");
        if (rawQ) {
          let q = rawQ;
          if (q.includes("%")) {
            try {
              q = decodeURIComponent(q);
            } catch {
              // Keep single-decoded query if percent encoding is malformed.
            }
          }
          const explicit = q.match(/(?:^|[^a-z0-9_])solana:([1-9A-HJ-NP-Za-km-z]{32,44})(?![a-z0-9_])/i)?.[1];
          if (explicit) {
            address = explicit;
          } else {
            // Ignore addresses tagged with another chain prefix like base:<addr> or ethereum:<addr>.
            const withoutOtherChains = q.replace(
              /(?:^|[^a-z0-9_])[a-z0-9_-]+:[1-9A-HJ-NP-Za-km-z]{32,44}(?![a-z0-9_])/gi,
              " ",
            );
            address = extractSolanaAddresses(withoutOtherChains)[0];
          }
        }
      } else {
        address = path.match(/\/solana[:/]([1-9A-HJ-NP-Za-km-z]{32,44})(?:\/|$)/i)?.[1];
      }
      break;
    }
    case "gmgn.ai":
      address = path.match(/^\/sol\/token\/(?:[^/_]+_)?([^/]+)$/)?.[1];
      break;
    case "rugcheck.xyz":
      address = path.match(/^\/tokens\/([^/]+)$/)?.[1];
      break;
    case "raydium.io":
      if (path === "/swap") {
        address = parsed.searchParams.get("outputMint") ?? parsed.searchParams.get("outputCurrency");
      }
      break;
    case "bullx.io":
    case "neo.bullx.io":
      if (path === "/terminal" && (parsed.searchParams.get("chainId") ?? "1399811149") === "1399811149") {
        address = parsed.searchParams.get("address");
      }
      break;
    case "fomo.family":
    case "app.fomo.family":
    case "tryfomo.com": {
      const chain = parsed.searchParams.get("chain") ?? "solana";
      if (chain === "sol" || chain === "solana") {
        address = path.match(/^\/(?:solana|sol|tokens?\/solana|tokens?|coin)\/([^/]+)$/)?.[1]
          ?? parsed.searchParams.get("mint")
          ?? parsed.searchParams.get("address");
      }
      break;
    }
  }
  return address && isValidSolanaAddress(address) ? address : null;
}
