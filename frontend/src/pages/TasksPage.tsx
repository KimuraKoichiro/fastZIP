import { useState } from "react";
import {
  ArrowUpRight,
  CheckCircle,
  CircleNotch,
  FileArchive,
  FolderOpen,
  ListChecks,
  Plus,
  Prohibit,
  Trash,
  WarningCircle,
  X,
} from "@phosphor-icons/react";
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
    <div className="flex-1 min-h-0 flex flex-col bg-canvas">
      {/* Header */}
      <div className="bg-surface border-b border-line-subtle px-5 py-3 flex flex-wrap items-center justify-between gap-3 shrink-0">
        <div className="flex items-center gap-3">
          <h2 className="font-display text-sm font-bold text-ink-primary">{t("Task Queue")}</h2>
          <div className="flex rounded-md border border-line-subtle bg-elevated p-0.5 text-[11px]">
            {(["all", "running", "completed", "failed"] as FilterKind[]).map((key) => (
              <button
                key={key}
                type="button"
                onClick={() => setFilter(key)}
                className={`px-2.5 py-1 rounded-sm font-medium capitalize transition-colors ${
                  filter === key
                    ? "bg-surface text-accent-fg shadow-sm"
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
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md border border-line-subtle bg-elevated hover:bg-hover text-xs text-ink-secondary hover:text-ink-primary transition-colors"
          >
            <Trash size={13} />
            <span>{t("Clear Completed")}</span>
          </button>
        )}
      </div>

      {/* Task List */}
      <div className="flex-1 min-h-0 overflow-auto p-5">
        {filtered.length === 0 ? (
          <div className="max-w-lg mx-auto mt-12 rounded-lg border border-line-subtle bg-surface stage-dot-grid panel-machined p-8 text-center space-y-4">
            <div className="w-11 h-11 mx-auto rounded-md bg-elevated border border-line-strong text-ink-secondary flex items-center justify-center">
              <ListChecks size={22} weight="duotone" />
            </div>
            <div className="space-y-1">
              <h3 className="font-display text-sm font-bold text-ink-primary">{t("No tasks yet")}</h3>
              <p className="text-xs text-ink-secondary max-w-sm mx-auto">
                {t("Start an extraction or compression to see live progress here.")}
              </p>
            </div>
            <div className="flex items-center justify-center gap-2 pt-1">
              <button
                type="button"
                onClick={() => setPage("explorer")}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-elevated hover:bg-hover border border-line-strong text-xs font-medium text-ink-primary"
              >
                <FolderOpen size={14} />
                <span>{t("Explorer")}</span>
              </button>
              <button
                type="button"
                onClick={() => setPage("compress")}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-accent hover:bg-accent-hover text-white text-xs font-semibold"
              >
                <Plus size={14} weight="bold" />
                <span>{t("Create Archive")}</span>
              </button>
            </div>
          </div>
        ) : (
          <div className="max-w-4xl mx-auto space-y-2.5">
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
                <div
                  key={task.id}
                  className="rounded-lg border border-line-subtle bg-surface p-4 space-y-2.5 panel-machined"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span
                        className={`px-2 py-0.5 rounded-sm font-mono text-[10px] font-semibold uppercase ${
                          task.kind === "extract"
                            ? "bg-accent-soft text-accent-fg border border-accent/25"
                            : "bg-elevated text-ink-primary border border-line-strong"
                        }`}
                      >
                        {task.kind}
                      </span>
                      <span className="text-xs font-semibold text-ink-primary truncate">
                        {task.label}
                      </span>
                      <span
                        className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-sm text-[11px] font-medium ${
                          task.status === "running"
                            ? "bg-accent-soft text-accent-fg"
                            : task.status === "completed"
                              ? "bg-emerald-500/15 text-emerald-500"
                              : task.status === "failed"
                                ? "bg-red-500/15 text-red-500"
                                : "bg-elevated text-ink-muted"
                        }`}
                      >
                        {task.status === "running" && (
                          <CircleNotch size={11} weight="bold" className="animate-spin" />
                        )}
                        {task.status === "completed" && <CheckCircle size={11} weight="fill" />}
                        {task.status === "failed" && <WarningCircle size={11} weight="fill" />}
                        {task.status === "canceled" && <Prohibit size={11} />}
                        <span>{t(task.status.charAt(0).toUpperCase() + task.status.slice(1))}</span>
                      </span>
                    </div>

                    <div className="flex items-center gap-2.5 shrink-0 font-mono tabular-nums">
                      {(task.status === "running" || avgSpeed > 0) && (
                        <span className="text-sm font-bold text-ink-primary">
                          {avgSpeed.toFixed(1)}{" "}
                          <span className="text-[10px] font-normal text-ink-muted">MB/s</span>
                        </span>
                      )}
                      <span className="text-xs text-ink-muted">{formatDuration(task.elapsed)}</span>
                      {task.status === "running" && eta && (
                        <span className="text-xs text-ink-muted">ETA {eta}</span>
                      )}
                      {task.status === "running" && (
                        <button
                          type="button"
                          onClick={() => cancel(task.id)}
                          className="ml-1 inline-flex items-center gap-1 px-2 py-1 rounded-md bg-red-500/10 text-red-500 hover:bg-red-500/20 font-sans text-[11px] font-medium"
                        >
                          <X size={11} weight="bold" />
                          <span>{t("Cancel")}</span>
                        </button>
                      )}
                    </div>
                  </div>

                  {task.status === "running" && (
                    <div className="space-y-1">
                      <div className="w-full h-1 rounded-full bg-elevated overflow-hidden">
                        <div
                          className={`h-full rounded-full bg-accent transition-all duration-150 ${
                            task.totalBytes === 0 ? "animate-pulse w-1/2" : ""
                          }`}
                          style={task.totalBytes > 0 ? { width: `${pct}%` } : undefined}
                        />
                      </div>
                      <div className="flex justify-between text-[11px] font-mono text-ink-muted tabular-nums">
                        <span>
                          {formatBytes(task.bytesProcessed)}
                          {task.totalBytes > 0 ? ` / ${formatBytes(task.totalBytes)}` : ""}
                        </span>
                        {task.totalBytes > 0 && <span>{pct}%</span>}
                      </div>
                    </div>
                  )}

                  {task.status === "completed" && (
                    <div className="flex flex-wrap items-center justify-between gap-2 pt-1 text-xs">
                      <div className="text-[11px] text-ink-secondary font-mono truncate max-w-xl">
                        {task.outputPath ?? task.targetPath}
                        {task.filesProcessed != null && ` · ${task.filesProcessed} ${t("Files")}`}
                        {task.kind === "compress" &&
                          task.inputBytes &&
                          task.outputBytes &&
                          ` · ${formatBytes(task.inputBytes)} -> ${formatBytes(task.outputBytes)} (${formatRatio(
                            task.outputBytes,
                            task.inputBytes,
                          )})`}
                      </div>
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() =>
                            tauriInvoke("reveal_in_explorer", {
                              path: task.outputPath ?? task.targetPath,
                            }).catch(() => {})
                          }
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-elevated hover:bg-hover border border-line-subtle text-[11px] font-medium text-ink-primary"
                        >
                          <FolderOpen size={12} />
                          <span>{t("Open Folder")}</span>
                        </button>
                        {task.kind === "compress" && task.outputPath && (
                          <button
                            type="button"
                            onClick={() => {
                              setPage("explorer");
                              useExplorerStore.getState().openArchive(task.outputPath!);
                            }}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-accent-soft text-accent-fg text-[11px] font-semibold hover:opacity-90"
                          >
                            <FileArchive size={12} />
                            <span>{t("Inspect Archive")}</span>
                            <ArrowUpRight size={11} />
                          </button>
                        )}
                      </div>
                    </div>
                  )}

                  {task.error && (
                    <p className="text-xs text-red-500 font-mono break-all">{task.error}</p>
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
