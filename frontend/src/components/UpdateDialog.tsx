import { useEffect, useState } from "react";
import { open } from "@tauri-apps/plugin-shell";
import { ArrowSquareOut, Sparkle, X } from "@phosphor-icons/react";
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
    <div className="fixed inset-0 bg-black/60 backdrop-blur-[2px] flex items-center justify-center z-50 p-4">
      <div className="bg-surface border border-line-strong rounded-lg shadow-modal p-5 max-w-md w-full panel-machined">
        <div className="flex items-start justify-between gap-3 mb-3">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-accent-soft text-accent-fg flex items-center justify-center">
              <Sparkle size={18} weight="duotone" />
            </div>
            <div>
              <h3 className="text-sm font-semibold text-ink-primary">{t("Update Available")}</h3>
              <p className="text-xs text-ink-secondary">FastZIP v{update.version}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setDismissed(true)}
            className="text-ink-muted hover:text-ink-primary p-1 rounded"
          >
            <X size={15} weight="bold" />
          </button>
        </div>

        {update.body && (
          <pre className="text-xs font-mono text-ink-secondary bg-elevated border border-line-subtle rounded-lg p-3 mb-4 whitespace-pre-wrap max-h-44 overflow-auto">
            {update.body}
          </pre>
        )}

        <div className="flex gap-2 justify-end">
          <button
            type="button"
            onClick={() => setDismissed(true)}
            className="px-3.5 py-1.5 text-xs font-medium text-ink-secondary hover:bg-hover rounded-lg border border-line-subtle transition-colors"
          >
            {t("Later")}
          </button>
          <button
            type="button"
            onClick={() => {
              open(update.download_url).catch(() => {});
              setDismissed(true);
            }}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-medium bg-accent hover:bg-accent-hover text-white rounded-lg transition-colors active:scale-[0.98]"
          >
            <span>{t("Download")}</span>
            <ArrowSquareOut size={13} weight="bold" />
          </button>
        </div>
      </div>
    </div>
  );
}
