import { useEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import { sendBackground } from "../shared/messages";
import type { ExtensionSettings } from "../shared/messages";
import { Popup } from "./Popup";
import "./popup.css";

function PopupApp() {
  const [settings, setSettings] = useState<ExtensionSettings | null>(null);
  const [feedback, setFeedback] = useState("Loading settings…");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    void sendBackground({ type: "GET_SETTINGS" }).then(response => {
      if (response.ok) setSettings(response.data);
      setFeedback(response.ok ? "" : response.error);
    });
  }, []);

  async function save(next: ExtensionSettings) {
    setBusy(true);
    setFeedback("");
    const response = await sendBackground({ type: "SET_SETTINGS", settings: next });
    if (response.ok) setSettings(response.data);
    setFeedback(response.ok ? "Settings saved." : response.error);
    setBusy(false);
  }

  return <Popup settings={settings} feedback={feedback} busy={busy} onSave={save} />;
}

createRoot(document.getElementById("root")!).render(<PopupApp />);
