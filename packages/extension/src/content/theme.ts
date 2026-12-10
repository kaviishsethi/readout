export type XTheme = "light" | "dim" | "dark";

export function detectXTheme(doc: Document = document): XTheme {
  const view = doc.defaultView;
  for (const element of [doc.body, doc.documentElement]) {
    if (!element || !view) continue;
    const color = view.getComputedStyle(element).backgroundColor;
    const channels = color.match(/^rgba?\((\d+),\s*(\d+),\s*(\d+)(?:,\s*([\d.]+))?\)$/);
    if (!channels || Number(channels[4]) === 0) continue;
    const [, red, green, blue] = channels.map(Number);
    if (red === 21 && green === 32 && blue === 43) return "dim";
    return 0.2126 * red + 0.7152 * green + 0.0722 * blue < 55 ? "dark" : "light";
  }
  return view?.matchMedia?.("(prefers-color-scheme: dark)").matches ? "dark" : "light";
}

export function observeXTheme(callback: (theme: XTheme) => void, doc: Document = document): () => void {
  let theme = detectXTheme(doc);
  callback(theme);
  const update = () => {
    const next = detectXTheme(doc);
    if (next !== theme) callback(theme = next);
  };
  let body = doc.body;
  const observer = new MutationObserver(() => {
    if (body !== doc.body) {
      body = doc.body;
      attach();
    }
    update();
  });
  function attach() {
    observer.disconnect();
    observer.observe(doc.documentElement, { attributes: true, childList: true });
    if (body) observer.observe(body, { attributes: true });
  }
  attach();
  const preference = doc.defaultView?.matchMedia?.("(prefers-color-scheme: dark)");
  preference?.addEventListener("change", update);
  return () => {
    observer.disconnect();
    preference?.removeEventListener("change", update);
  };
}
