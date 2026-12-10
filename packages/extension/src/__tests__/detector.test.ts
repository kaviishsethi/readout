// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { getPostAddress, observeTimeline, scanRoot } from "../content/detector";

const address = "So11111111111111111111111111111111111111112";
function tweet(html: string) {
  document.body.innerHTML = `<article data-testid="tweet"><div data-testid="tweetText">${html}</div></article>`;
  return document.querySelector<HTMLElement>('[data-testid="tweetText"]')!;
}

afterEach(() => {
  document.body.replaceChildren();
  vi.useRealTimers();
});

describe("timeline detection", () => {
  it("marks search links and generic tweet links while preserving their children", () => {
    const root = tweet('<a href="/search?q=%24BONK"><span>$Bonk</span></a><a href="/other"> $jup </a>');
    const link = root.querySelector("a")!;
    const child = link.firstChild;
    scanRoot(root);
    expect(link.firstChild).toBe(child);
    expect(link.dataset.readoutTarget).toBe("cashtag");
    expect(link.dataset.readoutQuery).toBe("BONK");
    expect(root.lastElementChild?.getAttribute("data-readout-query")).toBe("JUP");
  });

  it("wraps valid addresses in tweet text and skips links and editable fields", () => {
    const root = tweet(`Mint (${address}). <a href="/foo">${address}</a><span contenteditable="false">${address}</span>`);
    const text = root.textContent;
    scanRoot(root);
    scanRoot(root);
    const spans = root.querySelectorAll<HTMLElement>('[data-readout-target="address"]');
    expect(spans).toHaveLength(1);
    expect(spans[0].dataset.readoutQuery).toBe(address);
    expect(spans[0].style.cursor).toBe("help");
    expect(root.textContent).toBe(text);
  });

  it("rejects currency amounts even on search URLs", () => {
    const root = tweet('<a href="/search?q=%2410">$10</a> <a href="/search?q=%24100k">$100k</a>');
    scanRoot(root);
    expect(root.querySelector("[data-readout-target]")).toBeNull();
  });

  it.each([address, `<a href="https://dexscreener.com/solana/${address}">Dex</a>`,
    `<a href="https://pump.fun/coin/${address}">Pump</a>`])("finds the post address in %s", context => {
    const root = tweet(`<a>$BONK</a> ${context}`);
    expect(getPostAddress(root.querySelector("a")!)).toBe(address);
  });

  it("observes inserted tweet text and settles after its own wrapping mutation", async () => {
    const timeline = observeTimeline(vi.fn(), vi.fn());
    const root = tweet("<a>$BONK</a>");
    const mutations = vi.fn();
    const observer = new MutationObserver(mutations);
    observer.observe(root, { attributes: true, childList: true, subtree: true });
    try {
      root.append(` ${address}`);
      await new Promise(resolve => setTimeout(resolve, 0));
      expect(root.querySelectorAll('[data-readout-target="address"]')).toHaveLength(1);
      mutations.mockClear();
      await new Promise(resolve => setTimeout(resolve, 0));
      expect(mutations).not.toHaveBeenCalled();
    } finally {
      observer.disconnect();
      timeline.destroy();
    }
  });

  it("uses the same open delay for focus and preserves the close grace period", () => {
    vi.useFakeTimers();
    const root = tweet("<a>$BONK</a>");
    const target = root.querySelector("a")!;
    const opened = vi.fn();
    const closed = vi.fn();
    const timeline = observeTimeline(opened, closed);
    try {
      target.dispatchEvent(new FocusEvent("focusin", { bubbles: true }));
      vi.advanceTimersByTime(219);
      expect(opened).not.toHaveBeenCalled();
      vi.advanceTimersByTime(1);
      expect(opened).toHaveBeenCalledWith({ element: target, kind: "cashtag", query: "BONK", postAddress: null });
      target.dispatchEvent(new FocusEvent("focusout", { bubbles: true }));
      vi.advanceTimersByTime(179);
      expect(closed).not.toHaveBeenCalled();
      timeline.cancelClose();
      vi.advanceTimersByTime(1);
      expect(closed).not.toHaveBeenCalled();
      document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape" }));
      expect(closed).toHaveBeenCalledOnce();
    } finally {
      timeline.destroy();
    }
  });
});
