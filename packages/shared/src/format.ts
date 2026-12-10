import { SUPPORTED_CURRENCIES } from "./types.js";
import type { CurrencyCode } from "./types.js";

export function formatCurrency(
  amount: number | null,
  currency: CurrencyCode,
  options?: { compact?: boolean },
): string {
  if (amount === null || !Number.isFinite(amount)) return "—";

  const value = Math.abs(amount);
  const symbol = SUPPORTED_CURRENCIES.find(({ code }) => code === currency)!.symbol;
  const amountText = new Intl.NumberFormat("en-US",
    options?.compact && value >= 1_000
      ? { notation: "compact", maximumFractionDigits: 2 }
      : value > 0 && value < 0.01
        ? { maximumSignificantDigits: 3 }
        : { minimumFractionDigits: currency === "jpy" ? 0 : 2, maximumFractionDigits: currency === "jpy" ? 0 : 2 },
  ).format(value);
  return `${amount < 0 ? "-" : ""}${symbol}${currency === "chf" ? " " : ""}${amountText}`;
}

export function formatAge(days: number | null): string {
  if (days === null || !Number.isFinite(days) || days < 0) return "Unknown";
  const units = [
    { size: 365, label: "year" },
    { size: 30, label: "month" },
    { size: 1, label: "day" },
    { size: 1 / 24, label: "hour" },
  ];
  for (const { size, label } of units) {
    if (days < size) continue;
    const count = Math.floor(days / size);
    return `${count}${label === "year" ? "+" : ""} ${label}${count === 1 ? "" : "s"} old`;
  }
  return "Less than an hour old";
}

export function formatPercent(pct: number | null): string {
  if (pct === null || !Number.isFinite(pct)) return "—";
  return `${pct > 0 ? "+" : ""}${pct.toFixed(1)}%`;
}

export function truncateAddress(addr: string): string {
  return addr.length <= 8 ? addr : `${addr.slice(0, 4)}…${addr.slice(-4)}`;
}
