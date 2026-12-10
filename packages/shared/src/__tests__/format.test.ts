import { expect, it } from "vitest";
import { formatAge, formatCurrency, formatPercent, truncateAddress } from "../format.js";
import { SUPPORTED_CURRENCIES } from "../types.js";

it.each([
  [0.00000187, "$0.00000187"],
  [0.009876, "$0.00988"],
  [58.95, "$58.95"],
  [-58.95, "-$58.95"],
  [0, "$0.00"],
  [null, "—"],
  [Infinity, "—"],
])("formats %s USD", (amount, expected) => {
  expect(formatCurrency(amount, "usd")).toBe(expected);
});

it.each(SUPPORTED_CURRENCIES)("uses the $code symbol", ({ code, symbol }) => {
  const amount = code === "jpy" ? "58" : "58.00";
  expect(formatCurrency(58, code)).toBe(`${symbol}${code === "chf" ? " " : ""}${amount}`);
});

it.each([[1_310_000, "$1.31M"], [420_000, "$420K"], [999, "$999.00"]])("formats %s in compact mode", (amount, expected) => {
  expect(formatCurrency(amount, "usd", { compact: true })).toBe(expected);
});

it.each([
  [3 / 24, "3 hours old"],
  [0, "Less than an hour old"],
  [1, "1 day old"],
  [5, "5 days old"],
  [120, "4 months old"],
  [730, "2+ years old"],
  [null, "Unknown"],
  [-1, "Unknown"],
])("formats %s days", (days, expected) => {
  expect(formatAge(days)).toBe(expected);
});

it.each([[4.2, "+4.2%"], [-2, "-2.0%"], [0, "0.0%"], [null, "—"], [NaN, "—"]])("formats %s percent", (pct, expected) => {
  expect(formatPercent(pct)).toBe(expected);
});

it("truncates long addresses and preserves short values", () => {
  expect(truncateAddress("DezXAZ8z7PnrnRJjz3wXBoRgixCa6jVvh8MGS2B263")).toBe("DezX…B263");
  expect(truncateAddress("short")).toBe("short");
});
