import { useEffect, useRef, useState } from "react";

const icon = { width: 16, height: 16, viewBox: "0 0 16 16", fill: "none", "aria-hidden": true, focusable: false } as const;
const stroke = { stroke: "currentColor", strokeWidth: 1.75, strokeLinecap: "round", strokeLinejoin: "round" } as const;

export const BackIcon = () => <svg {...icon}><path d="M10 3.5 5.5 8 10 12.5" {...stroke} /></svg>;
export const ArrowIcon = () => <svg {...icon}><path d="M3 8h9.5M8.5 4l4 4-4 4" {...stroke} /></svg>;
export const ChevronIcon = () => <svg {...icon} className="chevron"><path d="m4 6 4 4 4-4" {...stroke} /></svg>;
export const ExternalIcon = () => <svg {...icon} width={12} height={12}><path d="M5.5 3.5h7v7M12 4 4 12" {...stroke} /></svg>;
export const CloseIcon = () => <svg {...icon}><path d="m4 4 8 8M12 4l-8 8" {...stroke} /></svg>;

/** Token image with a monogram fallback for a missing or broken image (X's CSP blocks some hosts). */
export function TokenAvatar({ imageUrl, symbol, size }: { imageUrl: string | null; symbol: string; size: number }) {
  const [failed, setFailed] = useState(false);
  const style = { width: size, height: size, fontSize: Math.round(size * 0.38) };
  if (imageUrl && !failed) {
    return <img className="avatar" src={imageUrl} alt="" style={style} onError={() => setFailed(true)} />;
  }
  return <span className="avatar monogram" style={style} aria-hidden="true">{symbol.replace(/^\$/, "").slice(0, 2).toUpperCase() || "?"}</span>;
}

export type CopyState = "idle" | "copied" | "failed";

/** Copies text and reports the result for 1.5s. */
export function useCopy(): [CopyState, (text: string) => void] {
  const [state, setState] = useState<CopyState>("idle");
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);
  return [state, text => {
    const settle = (next: CopyState) => {
      setState(next);
      clearTimeout(timer.current);
      timer.current = setTimeout(() => setState("idle"), 1500);
    };
    navigator.clipboard.writeText(text).then(() => settle("copied"), () => settle("failed"));
  }];
}

const compact = new Intl.NumberFormat("en-US", { notation: "compact", maximumFractionDigits: 2 });
const precise = new Intl.NumberFormat("en-US", { maximumSignificantDigits: 4 });

/** Token amounts: 5,350,000 → 5.35M, 0.071234 → 0.07123. */
export function formatAmount(value: string | number): string {
  const amount = Number(value);
  if (!Number.isFinite(amount)) return "—";
  return Math.abs(amount) >= 1_000 ? compact.format(amount) : precise.format(amount);
}
