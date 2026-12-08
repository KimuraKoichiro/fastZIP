import { useState } from "react";
import {
  ArrowUpRight,
  CheckCircle,
  CircleNotch,
  FolderOpen,
  Plus,
  Prohibit,
  Trash,
  WarningCircle,
  X,
} from "@phosphor-icons/react";
import { QueueHorizonGraphic } from "../components/StudioArtwork";
import { useTaskStore } from "../state/taskStore";
import { useUIStore } from "../state/uiStore";
import { useExplorerStore } from "../state/explorerStore";
import { useI18n } from "../hooks/useI18n";
import { tauriInvoke } from "../lib/tauri";
import { formatBytes, formatDuration, formatEta, formatRatio } from "../lib/format";

type FilterKind = "all" | "running" | "completed" | "failed";

export default function TasksPage() {
  const { t } = useI18n();
  const tasks = useTaskStore((s) => s.tasks);
  const cancelTaskStore = useTaskStore((s) => s.cancelTask);
  const clearCompleted = useTaskStore((s) => s.clearCompleted);
  const setPage = useUIStore((s) => s.setPage);
  const [filter, setFilter] = useState<FilterKind>("all");

  const filtered = tasks.filter((item) => {
    if (filter === "running") return item.status === "running";
    if (filter === "completed") return item.status === "completed";
    if (filter === "failed") return item.status === "failed" || item.status === "canceled";
    return true;
  });

  const cancel = (taskId: number) => {
    tauriInvoke("cancel_archive_task", { taskId }).catch(() => {});
    cancelTaskStore(taskId);
  };

  return (
    <div className="flex-1 min-h-0 flex flex-col bg-surface">
      {/* Header */}
      <div className="border-b border-line-subtle px-6 py-4 flex flex-wrap items-center justify-between gap-3 shrink-0">
        <div className="flex items-center gap-5">
          <h2 className="text-[16px] font-semibold text-ink-primary">{t("Task Queue")}</h2>
          <div className="flex rounded-full border border-line-subtle bg-elevated p-0.5 text-[13px]">
            {(["all", "running", "completed", "failed"] as FilterKind[]).map((key) => (
              <button
                key={key}
                type="button"
                onClick={() => setFilter(key)}
                className={`px-3.5 py-1 rounded-full font-medium transition-colors duration-150 ${
                  filter === key
                    ? "bg-surface text-accent-fg shadow-sm font-semibold"
                    : "text-ink-secondary hover:text-ink-primary"
                }`}
              >
                {t(key.charAt(0).toUpperCase() + key.slice(1))}
              </button>
            ))}
          </div>
        </div>

        {tasks.some((item) => item.status !== "running") && (
          <button
            type="button"
            onClick={clearCompleted}
            className="inline-flex items-center gap-1.5 text-[13px] font-medium text-ink-secondary hover:text-ink-primary transition-colors duration-150"
          >
            <Trash size={14} />
            <span>{t("Clear Completed")}</span>
          </button>
        )}
      </div>

      <div className="flex-1 min-h-0 overflow-auto p-6">
        {filtered.length === 0 ? (
          <div className="h-full min-h-[260px] flex items-center justify-center">
            <div className="bezel-outer max-w-md w-full rounded-[26px]">
              <div className="bezel-inner rounded-[21px] px-8 py-10 text-center space-y-5">
                <QueueHorizonGraphic className="w-48 h-auto mx-auto" />
                <div className="space-y-1.5">
                  <h3 className="text-[17px] font-semibold tracking-tight text-ink-primary">{t("No tasks yet")}</h3>
                  <p className="text-[13px] text-ink-secondary leading-relaxed">
                    {t("Start an extraction or compression to see live progress here.")}
                  </p>
                </div>
                <div className="flex items-center justify-center gap-3 pt-1">
                  <button
                    type="button"
                    onClick={() => setPage("compress")}
                    className="inline-flex items-center gap-1.5 px-5 py-2 rounded-full bg-accent hover:bg-accent-hover text-white text-[13px] font-semibold shadow-glow-accent transition-colors duration-150"
                  >
                    <Plus size={15} weight="bold" />
                    <span>{t("Create Archive")}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setPage("explorer")}
                    className="px-4 py-2 rounded-full bg-elevated hover:bg-hover border border-line-subtle text-[13px] font-medium text-ink-primary transition-colors duration-150"
                  >
                    {t("Explorer")}
                  </button>
                </div>
              </div>
            </div>
          </div>
        ) : (
          <div className="max-w-4xl mx-auto space-y-3">
            {filtered.map((task) => {
              const pct =
                task.status === "completed"
                  ? 100
                  : task.totalBytes > 0
                    ? Math.min(100, Math.round((task.bytesProcessed / task.totalBytes) * 100))
                    : 0;
              const eta = formatEta(task.etaSecs);
              const avgSpeed =
                task.status === "completed" && task.elapsed > 0 && task.inputBytes
                  ? task.inputBytes / task.elapsed / (1024 * 1024)
                  : task.speedMbps;

              return (
                <div key={task.id} className="rounded-2xl border border-line-subtle bg-elevated/45 px-5 py-4 space-y-3">
                  <div className="flex items-start justify-between gap-4">
                    <div className="flex items-center gap-3 min-w-0">
                      <span className="text-[13px] font-semibold text-accent-fg shrink-0">
                        {task.kind === "extract" ? t("Extract") : t("Compress")}
                      </span>
                      <span className="text-[15px] font-semibold text-ink-primary truncate">
                        {task.label}
                      </span>
                      <span
                        className={`inline-flex items-center gap-1.5 text-[13px] font-medium shrink-0 ${
                          task.status === "running"
                            ? "text-accent-fg"
                            : task.status === "completed"
                              ? "text-emerald-600 dark:text-emerald-400"
                              : task.status === "failed"
                                ? "text-red-500"
                                : "text-ink-muted"
                        }`}
                      >
                        {task.status === "running" && (
                          <CircleNotch size={13} weight="bold" className="animate-spin" />
                        )}
                        {task.status === "completed" && <CheckCircle size={13} weight="fill" />}
                        {task.status === "failed" && <WarningCircle size={13} weight="fill" />}
                        {task.status === "canceled" && <Prohibit size={13} />}
                        <span>{t(task.status.charAt(0).toUpperCase() + task.status.slice(1))}</span>
                      </span>
                    </div>

                    <div className="flex items-center gap-4 shrink-0 tabular-nums">
                      {(task.status === "running" || avgSpeed > 0) && (
                        <span className="text-[18px] font-bold text-ink-primary">
                          {avgSpeed.toFixed(1)}{" "}
                          <span className="text-[13px] font-normal text-ink-muted">MB/s</span>
                        </span>
                      )}
                      <span className="text-[13px] text-ink-muted">{formatDuration(task.elapsed)}</span>
                      {task.status === "running" && eta && (
                        <span className="text-[13px] text-ink-muted">ETA {eta}</span>
                      )}
                      {task.status === "running" && (
                        <button
                          type="button"
                          onClick={() => cancel(task.id)}
                          className="inline-flex items-center gap-1 text-[13px] font-medium text-red-500 hover:underline"
                        >
                          <X size={13} weight="bold" />
                          <span>{t("Cancel")}</span>
                        </button>
                      )}
                    </div>
                  </div>

                  {task.status === "running" && (
                    <div className="space-y-1.5">
                      <div className="w-full h-1 rounded-full bg-elevated overflow-hidden">
                        <div
                          className={`h-full rounded-full bg-accent transition-[width] duration-150 ${
                            task.totalBytes === 0 ? "animate-pulse w-1/2" : ""
                          }`}
                          style={task.totalBytes > 0 ? { width: `${pct}%` } : undefined}
                        />
                      </div>
                      <div className="flex justify-between text-[13px] text-ink-muted tabular-nums">
                        <span>
                          {formatBytes(task.bytesProcessed)}
                          {task.totalBytes > 0 ? ` / ${formatBytes(task.totalBytes)}` : ""}
                        </span>
                        {task.totalBytes > 0 && <span>{pct}%</span>}
                      </div>
                    </div>
                  )}

                  {task.status === "completed" && (
                    <div className="flex flex-wrap items-center justify-between gap-3 text-[13px]">
                      <div className="flex flex-wrap items-center gap-4 text-ink-secondary tabular-nums min-w-0">
                        <span className="truncate max-w-md">{task.outputPath ?? task.targetPath}</span>
                        {task.filesProcessed != null && (
                          <span>
                            {task.filesProcessed} {t("Files")}
                          </span>
                        )}
                        {task.kind === "compress" && task.inputBytes && task.outputBytes && (
                          <span>
                            {formatBytes(task.inputBytes)} to {formatBytes(task.outputBytes)} (
                            {formatRatio(task.outputBytes, task.inputBytes)})
                          </span>
                        )}
                      </div>
                      <div className="flex items-center gap-4">
                        <button
                          type="button"
                          onClick={() =>
                            tauriInvoke("reveal_in_explorer", {
                              path: task.outputPath ?? task.targetPath,
                            }).catch(() => {})
                          }
                          className="inline-flex items-center gap-1.5 text-[13px] font-medium text-ink-secondary hover:text-ink-primary transition-colors duration-150"
                        >
                          <FolderOpen size={14} />
                          <span>{t("Open Folder")}</span>
                        </button>
                        {task.kind === "compress" && task.outputPath && (
                          <button
                            type="button"
                            onClick={() => {
                              setPage("explorer");
                              useExplorerStore.getState().openArchive(task.outputPath!);
                            }}
                            className="inline-flex items-center gap-1 text-[13px] font-semibold text-accent-fg hover:underline"
                          >
                            <span>{t("Inspect Archive")}</span>
                            <ArrowUpRight size={13} />
                          </button>
                        )}
                      </div>
                    </div>
                  )}

                  {task.error && (
                    <p className="text-[13px] text-red-500 break-all">{task.error}</p>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
