import { afterEach, expect, it, vi } from "vitest";
import { Cache } from "../cache.js";

afterEach(() => vi.useRealTimers());

it("coalesces in-flight work and expires from completion time", async () => {
  vi.useFakeTimers();
  const cache = new Cache<number>();
  const compute = vi.fn(async () => 42);
  const first = cache.getOrCompute("a", 100, compute);
  const second = cache.getOrCompute("a", 100, compute);
  expect(first).toBe(second);
  await expect(first).resolves.toBe(42);
  expect(compute).toHaveBeenCalledTimes(1);
  vi.advanceTimersByTime(100);
  expect(cache.get("a")).toBeUndefined();
});

it("evicts the least recently used value and allows retry after rejection", async () => {
  const cache = new Cache<number>(2);
  cache.set("a", 1, 1000);
  cache.set("b", 2, 1000);
  cache.get("a");
  cache.set("c", 3, 1000);
  expect(cache.get("b")).toBeUndefined();
  await expect(cache.getOrCompute("b", 1000, async () => { throw new Error("failure"); })).rejects.toThrow("failure");
  await expect(cache.getOrCompute("b", 1000, async () => 2)).resolves.toBe(2);
});
