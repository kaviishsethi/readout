// @vitest-environment jsdom
import { afterEach, expect, it, vi } from "vitest";
import { detectXTheme, observeXTheme } from "../content/theme";

afterEach(() => {
  document.body.removeAttribute("style");
  document.documentElement.removeAttribute("style");
});

it.each([
  ["rgb(255, 255, 255)", "light"],
  ["rgb(21, 32, 43)", "dim"],
  ["rgb(0, 0, 0)", "dark"],
  ["rgb(4, 5, 6)", "dark"],
])("detects %s as %s", (background, expected) => {
  document.body.style.backgroundColor = background;
  expect(detectXTheme()).toBe(expected);
});

it("falls back to the document element and observes live theme changes", async () => {
  document.documentElement.style.backgroundColor = "white";
  const changed = vi.fn();
  const stop = observeXTheme(changed);
  expect(changed).toHaveBeenLastCalledWith("light");
  document.body.style.backgroundColor = "rgb(21, 32, 43)";
  await Promise.resolve();
  expect(changed).toHaveBeenLastCalledWith("dim");
  document.body.style.backgroundColor = "black";
  await Promise.resolve();
  expect(changed).toHaveBeenLastCalledWith("dark");
  stop();
  document.body.style.backgroundColor = "white";
  await Promise.resolve();
  expect(changed).toHaveBeenCalledTimes(3);
});
