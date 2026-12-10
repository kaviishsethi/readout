import { createRoot } from "react-dom/client";
import { sendBackground } from "../shared/messages";
import type { ExtensionSettings } from "../shared/messages";
import { observeTimeline } from "./detector";
import type { HoverTarget } from "./detector";
import { HoverCardHost } from "./HoverCardHost";
import type { HoverCardState } from "./HoverCardHost";
import { observeXTheme } from "./theme";
import type { XTheme } from "./theme";
import styles from "./hover.css?inline";

if (!document.getElementById("readout-hover-root")) mount();

function mount() {
  const host = document.createElement("div");
  host.id = "readout-hover-root";
  const shadow = host.attachShadow({ mode: "closed" });
  const sheet = new CSSStyleSheet();
  sheet.replaceSync(styles);
  shadow.adoptedStyleSheets = [sheet];
  const container = document.createElement("div");
  shadow.append(container);
  document.documentElement.append(host);
  const reactRoot = createRoot(container);

  let theme: XTheme = "light";
  let active: HoverTarget | null = null;
  let state: HoverCardState = { status: "loading" };
  let timeline: ReturnType<typeof observeTimeline> | undefined;

  function render() {
    reactRoot.render(active && timeline ? <HoverCardHost
      target={active}
      theme={theme}
      state={state}
      onPointerEnter={timeline.cancelClose}
      onPointerLeave={timeline.scheduleClose}
    /> : null);
  }

  const stopTheme = observeXTheme(next => {
    theme = next;
    render();
  });

  async function open(target: HoverTarget) {
    active = target;
    state = { status: "loading" };
    render();
    const response = await sendBackground({
      type: "LOOKUP", kind: target.kind, q: target.query, postAddress: target.postAddress ?? undefined,
    });
    if (active !== target) return;
    state = response.ok ? { status: "ready", data: response.data } : { status: "error", error: response.error };
    render();
  }

  function setEnabled(enabled: boolean) {
    if (enabled && !timeline) {
      timeline = observeTimeline(open, () => {
        active = null;
        render();
      });
    } else if (!enabled && timeline) {
      timeline.destroy();
      timeline = undefined;
    }
  }

  let settingsChanged = false;
  const onStorageChanged: Parameters<typeof chrome.storage.onChanged.addListener>[0] = (changes, area) => {
    if (area !== "sync" || !changes.settings) return;
    settingsChanged = true;
    timeline?.closeNow();
    const next = changes.settings.newValue as Partial<ExtensionSettings> | undefined;
    setEnabled(next?.enabled !== false);
  };
  chrome.storage?.onChanged?.addListener(onStorageChanged);
  void sendBackground({ type: "GET_SETTINGS" }).then(response => {
    if (!settingsChanged) setEnabled(response.ok ? response.data.enabled : true);
  });

  window.addEventListener("resize", render);
  window.addEventListener("pagehide", event => {
    if (event.persisted) {
      timeline?.closeNow();
      return;
    }
    settingsChanged = true;
    window.removeEventListener("resize", render);
    stopTheme();
    timeline?.destroy();
    chrome.storage?.onChanged?.removeListener(onStorageChanged);
    reactRoot.unmount();
    host.remove();
  });
}
