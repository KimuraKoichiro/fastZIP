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
    <div className="fixed inset-0 bg-black/35 dark:bg-black/55 backdrop-blur-[2px] flex items-center justify-center z-50 p-4">
      <div className="modal-surface max-w-md w-full flex flex-col">
        <div className="px-5 py-3 lark-card-header flex items-center justify-between gap-3">
          <div className="flex items-center gap-2 min-w-0">
            <h3 className="text-[14.5px] font-semibold tracking-[-0.015em] text-lark-indigo">
              {t("Update Available")}
            </h3>
            <span className="lark-tag lark-tag-blue font-mono tabular-nums">
              v{update.version}
            </span>
          </div>
          <button
            type="button"
            onClick={() => setDismissed(true)}
            className="text-ink-secondary hover:text-ink-primary p-1 rounded-[6px] hover:bg-base/60 transition-colors duration-100"
          >
            <X size={15} weight="bold" />
          </button>
        </div>

        <div className="p-5">
          {update.body ? (
            <pre className="text-[11.5px] font-mono text-ink-secondary bg-subtle border border-line-subtle rounded-[8px] p-3.5 whitespace-pre-wrap max-h-44 overflow-auto">
              {update.body}
            </pre>
          ) : (
            <p className="text-[12.5px] text-ink-secondary tabular-nums">
              FastZIP v{update.version}
            </p>
          )}
        </div>

        <div className="px-5 py-3 bg-subtle border-t border-line-subtle flex gap-2 justify-end">
          <button
            type="button"
            onClick={() => setDismissed(true)}
            className="btn-secondary px-3.5 py-1.5 rounded-[6px] text-[12.5px] font-medium"
          >
            {t("Later")}
          </button>
          <button
            type="button"
            onClick={() => {
              open(update.download_url).catch(() => {});
              setDismissed(true);
            }}
            className="btn-primary inline-flex items-center gap-1.5 px-4 py-1.5 text-[12.5px] font-medium rounded-[6px]"
          >
            <span>{t("Download")}</span>
            <ArrowSquareOut size={13} weight="bold" />
          </button>
        </div>
      </div>
    </div>
  );
}
