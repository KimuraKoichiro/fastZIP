import { useEffect, useState } from "react";
import { open } from "@tauri-apps/plugin-shell";
import { ArrowSquareOut, X } from "@phosphor-icons/react";
import { useSettingsStore } from "../state/settingsStore";
import { useI18n } from "../hooks/useI18n";
import { tauriInvoke } from "../lib/tauri";
import type { ReleaseInfo } from "../types";

export default function UpdateDialog() {
  const { t } = useI18n();
  const initialized = useSettingsStore((s) => s.initialized);
  const autoUpdate = useSettingsStore((s) => s.autoUpdate);
  const [update, setUpdate] = useState<ReleaseInfo | null>(null);
  const [dismissed, setDismissed] = useState(false);

  useEffect(() => {
    if (!initialized || !autoUpdate) return;
    tauriInvoke<ReleaseInfo | null>("check_for_updates")
      .then((info) => {
        if (info) setUpdate(info);
      })
      .catch(() => {});
  }, [initialized, autoUpdate]);

  if (!update || dismissed) return null;

  return (
    <div className="fixed inset-0 bg-black/45 backdrop-blur-[2px] flex items-center justify-center z-50 p-4">
      <div className="bg-base border border-line-strong rounded-xl shadow-modal p-5 max-w-md w-full space-y-4">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h3 className="text-[15px] font-semibold text-ink-primary">{t("Update Available")}</h3>
            <p className="text-[12.5px] text-ink-secondary mt-0.5 tabular-nums">
              FastZIP v{update.version}
            </p>
          </div>
          <button
            type="button"
            onClick={() => setDismissed(true)}
            className="text-ink-muted hover:text-ink-primary p-1 rounded-md hover:bg-hover"
          >
            <X size={15} weight="bold" />
          </button>
        </div>

        {update.body && (
          <pre className="text-[11.5px] font-mono text-ink-secondary bg-subtle border border-line-subtle rounded-lg p-3 whitespace-pre-wrap max-h-40 overflow-auto">
            {update.body}
          </pre>
        )}

        <div className="flex gap-2.5 justify-end pt-1">
          <button
            type="button"
            onClick={() => setDismissed(true)}
            className="px-3.5 py-1.5 rounded-lg bg-subtle hover:bg-hover border border-line-subtle text-[12.5px] font-medium text-ink-secondary hover:text-ink-primary transition-colors duration-100"
          >
            {t("Later")}
          </button>
          <button
            type="button"
            onClick={() => {
              open(update.download_url).catch(() => {});
              setDismissed(true);
            }}
            className="inline-flex items-center gap-1.5 px-4 py-1.5 text-[12.5px] font-medium bg-accent hover:bg-accent-hover text-white rounded-lg transition-colors duration-100"
          >
            <span>{t("Download")}</span>
            <ArrowSquareOut size={13} weight="bold" />
          </button>
        </div>
      </div>
    </div>
  );
}
