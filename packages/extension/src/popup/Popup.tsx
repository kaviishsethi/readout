import { SUPPORTED_CURRENCIES } from "@app/shared";
import type { ExtensionSettings } from "../shared/messages";

export interface PopupProps {
  settings: ExtensionSettings | null;
  feedback: string;
  busy: boolean;
  onSave: (settings: ExtensionSettings) => void;
}

export function Popup({ settings, feedback, busy, onSave }: PopupProps) {
  return (
    <main>
      <h1>Readout</h1>
      {settings && <form key={JSON.stringify(settings)} onSubmit={event => {
        event.preventDefault();
        const fields = new FormData(event.currentTarget);
        const currency = SUPPORTED_CURRENCIES.find(({ code }) => code === fields.get("currency"))?.code ?? settings.currency;
        onSave({
          enabled: fields.has("enabled"),
          currency,
          proxyUrl: String(fields.get("proxyUrl") ?? ""),
        });
      }}>
        <fieldset disabled={busy}>
          <label className="toggle"><input type="checkbox" name="enabled" defaultChecked={settings.enabled} /> Enable token lookups on X</label>
          <label>Currency
            <select name="currency" defaultValue={settings.currency}>
              {SUPPORTED_CURRENCIES.map(({ code, label }) => <option key={code} value={code}>{label}</option>)}
            </select>
          </label>
          <label>Proxy URL
            <input type="url" name="proxyUrl" defaultValue={settings.proxyUrl} required />
          </label>
          <button type="submit">Save settings</button>
        </fieldset>
      </form>}
      <p role="status" hidden={!feedback}>{feedback}</p>
    </main>
  );
}
