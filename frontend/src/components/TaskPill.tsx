import { X } from "@phosphor-icons/react";
import { AnimatePresence, motion } from "motion/react";
import { useTaskStore } from "../state/taskStore";
import { useI18n } from "../hooks/useI18n";
import { tauriInvoke } from "../lib/tauri";
import { formatEta } from "../lib/format";

export default function TaskPill() {
  const { t } = useI18n();
  const tasks = useTaskStore((s) => s.tasks);

  const running = tasks.filter((item) => item.status === "running");

  return (
    <AnimatePresence>
      {running.length > 0 && (
        <div className="fixed bottom-9 right-4 z-30 w-[308px] flex flex-col gap-2">
          {running.slice(0, 3).map((task) => {
            const pct =
              task.totalBytes > 0
                ? Math.min(100, Math.max(0, Math.round((task.bytesProcessed / task.totalBytes) * 100)))
                : null;
            const eta = formatEta(task.etaSecs);

            return (
              <motion.div
                key={task.id}
                initial={{ opacity: 0, y: 12, scale: 0.96 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: 8, scale: 0.97 }}
                transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
                className="modal-surface backdrop-blur-xl rounded-2xl p-3.5 space-y-2.5"
              >
                <div className="flex items-start justify-between gap-2.5">
                  <div className="min-w-0 flex-1">
                    <div className="text-[11px] font-semibold text-accent-fg tracking-wide">
                      {task.kind === "extract" ? t("Extracting") : t("Compressing")}
                    </div>
                    <div
                      className="text-[12.5px] font-medium text-ink-primary truncate mt-0.5"
                      title={task.label}
                    >
                      {task.label}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => tauriInvoke("cancel_archive_task", { taskId: task.id }).catch(() => {})}
                    title={t("Cancel")}
                    aria-label={t("Cancel")}
                    className="p-1 rounded-lg text-ink-muted hover:text-red-500 hover:bg-hover transition-colors duration-100 shrink-0"
                  >
                    <X size={13} weight="bold" />
                  </button>
                </div>

                <div className="h-1.5 w-full rounded-full bg-hover overflow-hidden">
                  {pct !== null ? (
                    <div
                      className="h-full bg-gradient-to-r from-[#00D6B9] via-[#12B8F5] to-[#3370FF] rounded-full transition-[width] duration-150"
                      style={{ width: `${Math.max(4, pct)}%` }}
                    />
                  ) : (
                    <div className="h-full w-2/5 bg-gradient-to-r from-[#00D6B9] via-[#12B8F5] to-[#3370FF] rounded-full animate-pulse" />
                  )}
                </div>

                <div className="flex items-center justify-between text-[11px] text-ink-muted tabular-nums">
                  <span className="font-medium text-ink-secondary">
                    {pct !== null ? `${pct}%` : t("Working...")}
                  </span>
                  <span className="px-1.5 py-px rounded bg-subtle border border-line-subtle">
                    {task.speedMbps > 0 ? `${task.speedMbps.toFixed(0)} MB/s` : t("Working...")}
                    {task.speedMbps > 0 && eta ? ` · ${eta}` : ""}
                  </span>
                </div>
              </motion.div>
            );
          })}
        </div>
      )}
    </AnimatePresence>
  );
}
