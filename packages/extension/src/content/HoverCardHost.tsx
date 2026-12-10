import type { TokenCardData } from "@app/shared";
import type { HoverTarget } from "./detector";
import type { XTheme } from "./theme";

export type HoverCardState =
  | { status: "loading" }
  | { status: "error"; error: string }
  | { status: "ready"; data: TokenCardData };

export interface HoverCardHostProps {
  target: HoverTarget;
  theme: XTheme;
  state: HoverCardState;
  onPointerEnter: () => void;
  onPointerLeave: () => void;
}

export function HoverCardHost({ target, theme, state, onPointerEnter, onPointerLeave }: HoverCardHostProps) {
  const rect = target.element.getBoundingClientRect();
  const width = Math.max(0, Math.min(320, window.innerWidth - 24));
  const below = window.innerHeight - rect.bottom - 12;
  const above = rect.top - 12;
  const showAbove = below < 160 && above > below;
  return (
    <aside
      className="readout-card"
      data-theme={theme}
      aria-label="Readout token lookup"
      aria-live="polite"
      onPointerEnter={onPointerEnter}
      onPointerLeave={onPointerLeave}
      style={{
        width,
        left: Math.max(12, Math.min(rect.left, window.innerWidth - width - 12)),
        maxHeight: Math.max(48, showAbove ? above : below),
        ...(showAbove ? { bottom: window.innerHeight - rect.top + 4 } : { top: rect.bottom + 4 }),
      }}
    >
      <strong>{state.status === "ready"
        ? state.data.token?.name ?? state.data.query
        : target.kind === "cashtag" ? `$${target.query}` : target.query}</strong>
      {state.status === "loading" && <p>Looking up token…</p>}
      {state.status === "error" && <p>{state.error}</p>}
      {state.status === "ready" && <>
        <p>{state.data.verdictTitle}</p>
        <small>{state.data.attribution}</small>
      </>}
    </aside>
  );
}
