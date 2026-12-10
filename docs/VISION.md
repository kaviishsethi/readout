# Hover: vision and path

Updated December 10, 2026. "Hover" is a working name. This file is the source of truth for what we are building and
why. Change it when a decision changes.

> **One line:** know what a token is before you buy it, right where you found it.

## 1. The goal

Win the **Consumer Apps** track of
[Long Tail: a CoinGecko API Hackathon on Solana](https://superteam.fun/earn/listing/long-tail-consumer-apps-with-coingecko-data)
(Superteam Earn, $27.31k pool).

- **Judging lens:** *"Could someone new to crypto use it without help?"*
- **Judged on:** usefulness (*"Would someone use it next week?"*), CoinGecko data at work, execution (a judge runs it from the README), Solana integration, design and a 3-minute demo.
- **Dates:** submit by **Dec 15, 23:59 UTC**. Winners on **Dec 22**.
- **Hard rules:**
  - CoinGecko data must be core and attributed wherever shown.
  - Solana must be used for real: onchain data, wallets, payments or Blinks.
  - No API keys in the repo, and none in the extension either. Anything shipped in an extension can be extracted, so CoinGecko goes through a proxy we control.
  - The submission needs a public repo, a demo video of 3 minutes or less, and a README with "How CoinGecko API is used" and "How Solana is used."
  - One project per track.

## 2. The problem

People discover tokens on X. A post says "$TICKER is going to 100x" or drops a contract address. To check it, a newcomer has to:

1. copy the address;
2. open three sites;
3. read jargon (mint authority, liquidity, holders);
4. go back and decide.

Most skip the check. Impersonation makes it worse: many tokens share the same ticker, and the one in the post is often not the one people think it is.

## 3. What we build

A browser extension for X (Chrome, Manifest V3). Wherever a cashtag or Solana token address appears, hovering it shows one small card:

- **The answer first:** a single plain-language verdict ("Looks established", "New and risky", "Likely a copycat"). The detail sits underneath for anyone who wants it.
- **The basics in your currency:** price and 24h change.
- **The facts behind the verdict, in plain words:** how much can actually be sold (liquidity), how old the market is (pool age), whether the creator can still print more or freeze it (mint and freeze authority), and how much the top holders own.
- **Copycat warning:** "12 other tokens use this ticker." The card names the one most likely meant, ranked by CoinGecko listing and market cap, and shows which one the post actually links.
- **Buy $10:** one button that opens a Solana swap for the connected wallet, as a Blink or through the wallet extension. Nothing ever buys without the wallet's confirmation.

Keep it minimal: one card, as little text as possible, no dashboard.

## 4. How we use CoinGecko

- Search and token lookup to resolve cashtags and addresses, including every token that shares a ticker.
- Onchain token price and simple price in the user's currency.
- Token info and security (honeypot, mint and freeze authority, `gt_verified`) and top holders.
- A token's top pools, for liquidity and pool age.

Confirm exact endpoint paths and plan limits in the CoinGecko docs (or the Docs MCP) before building. Every card shows "Data by CoinGecko API."

## 5. How we use Solana

- Read the token's onchain state for authorities and holders, cross-checked against CoinGecko.
- Wallet connect and a swap (Jupiter) for "Buy $10," or a Blink that unfurls in the post.

## 6. Hard parts to get right

- **Ticker resolution.** Cashtags are ambiguous. Never present a guess as fact.
- **X's markup changes often.** Detect cashtags and addresses robustly (a MutationObserver on the timeline) and fail quietly.
- **Wallet access from an extension.** Wallet providers live in the page, not in the content script, so it needs an injected bridge or a Blink.
- **Rate limits.** Cache and batch through the proxy; don't fire a request on every hover.

## 7. Open decisions

- **The final name and logo.**
- **Where the proxy is hosted.** It must be publicly reachable, because judges install the extension.
- **The "Buy $10" path:** a Blink in the post, or a direct wallet swap.
- **Chains:** Solana-only cards, or other chains shown read-only.

## 8. Deliberately left out

- **Auto-buying, or trading from the card without wallet confirmation.**
- **Portfolio tracking.**
- **Sites other than X** for the first version.
