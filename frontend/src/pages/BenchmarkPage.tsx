import { useMemo, useState } from "react";
import { open } from "@tauri-apps/plugin-dialog";
import {
  DownloadSimple,
  FolderOpen,
  Gauge,
  Lightning,
  Play,
  Scales,
  Sparkle,
  Stop,
} from "@phosphor-icons/react";
import { useTaskStore } from "../state/taskStore";
import { useUIStore } from "../state/uiStore";
import { useLogStore } from "../state/logStore";
import { useTauriEvent } from "../hooks/useTauriEvent";
import { useI18n } from "../hooks/useI18n";
import { tauriInvoke } from "../lib/tauri";
import { formatBytes, formatDuration, formatLabel, levelLabel } from "../lib/format";
import type {
  BenchmarkCanceledEvent,
  BenchmarkCompletedEvent,
  BenchmarkEntry,
  BenchmarkFailedEvent,
  BenchmarkProgressEvent,
  DataKind,
} from "../types";

interface ComputedRow extends BenchmarkEntry {
  ratio: number;
  speedMbps: number;
}

export default function BenchmarkPage() {
  const { t } = useI18n();
  const allocateTaskId = useTaskStore((s) => s.allocateTaskId);
  const addToast = useUIStore((s) => s.addToast);
  const pushLog = useLogStore((s) => s.pushLog);

  const [outputDir, setOutputDir] = useState("");
  const [results, setResults] = useState<BenchmarkEntry[]>([]);
  const [runningTaskId, setRunningTaskId] = useState<number | null>(null);
  const [progress, setProgress] = useState<{ completed: number; total: number; label: string }>({
    completed: 0,
    total: 0,
    label: "",
  });
  const [kindFilter, setKindFilter] = useState<DataKind | "all">("compressible");
  const [sortBy, setSortBy] = useState<"speed" | "ratio" | "format">("speed");

  useTauriEvent<BenchmarkProgressEvent>("benchmark-progress", (p) => {
    if (p.task_id !== runningTaskId) return;
    setResults((prev) => [...prev, p.entry]);
    setProgress({
      completed: p.completed,
      total: p.total,
      label: `${formatLabel(p.entry.format)} (${levelLabel(p.entry.level)})`,
    });
  });

  useTauriEvent<BenchmarkCompletedEvent>("benchmark-completed", (p) => {
    if (p.task_id !== runningTaskId) return;
    setResults(p.entries);
    setRunningTaskId(null);
    pushLog(`Benchmark completed (${p.entries.length} cases)`, "success", "benchmark");
    addToast(`Benchmark completed (${p.entries.length} cases)`, "success");
  });

  useTauriEvent<BenchmarkFailedEvent>("benchmark-failed", (p) => {
    if (p.task_id !== runningTaskId) return;
    setRunningTaskId(null);
    pushLog(`Benchmark failed: ${p.error}`, "error", "benchmark");
    addToast(`Benchmark failed: ${p.error}`, "error");
  });

  useTauriEvent<BenchmarkCanceledEvent>("benchmark-canceled", (p) => {
    if (p.task_id !== runningTaskId) return;
    setRunningTaskId(null);
    pushLog("Benchmark canceled", "warn", "benchmark");
    addToast("Benchmark canceled", "info");
  });

  const browseOutput = async () => {
    const selected = await open({ directory: true, multiple: false });
    if (typeof selected === "string" && selected) {
      setOutputDir(selected);
    }
  };

  const startRun = () => {
    const taskId = allocateTaskId();
    setResults([]);
    setProgress({ completed: 0, total: 70, label: "" });
    setRunningTaskId(taskId);
    tauriInvoke("start_benchmark", {
      outputDir: outputDir.trim() || null,
      taskId,
    }).catch((err) => {
      setRunningTaskId(null);
      addToast(String(err), "error");
    });
  };

  const cancelRun = () => {
    if (runningTaskId == null) return;
    tauriInvoke("cancel_archive_task", { taskId: runningTaskId }).catch(() => {});
  };

  const rows = useMemo<ComputedRow[]>(() => {
    const filtered = results.filter((e) => kindFilter === "all" || e.data_kind === kindFilter);
    const enriched = filtered.map((e) => ({
      ...e,
      ratio: e.input_bytes > 0 ? e.output_bytes / e.input_bytes : 1,
      speedMbps: e.elapsed > 0 ? e.input_bytes / e.elapsed / (1024 * 1024) : 0,
    }));

    enriched.sort((a, b) => {
      if (sortBy === "speed") return b.speedMbps - a.speedMbps;
      if (sortBy === "ratio") return a.ratio - b.ratio;
      return formatLabel(a.format).localeCompare(formatLabel(b.format));
    });
    return enriched;
  }, [results, kindFilter, sortBy]);

  const maxSpeed = useMemo(() => Math.max(1, ...rows.map((r) => r.speedMbps)), [rows]);

  const kpis = useMemo(() => {
    if (rows.length === 0) return null;
    const fastest = rows.reduce((best, r) => (r.speedMbps > best.speedMbps ? r : best), rows[0]);
    const smallest = rows.reduce((best, r) => (r.ratio < best.ratio ? r : best), rows[0]);
    // Balance score: high throughput + low ratio
    const balanced = rows.reduce((best, r) => {
      const score = r.speedMbps / Math.max(0.05, r.ratio);
      const bestScore = best.speedMbps / Math.max(0.05, best.ratio);
      return score > bestScore ? r : best;
    }, rows[0]);
    return { fastest, smallest, balanced };
  }, [rows]);

  const downloadFile = (filename: string, content: string, mime: string) => {
    const blob = new Blob([content], { type: mime });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
  };

  const exportCsv = () => {
    const header = "format,level,data_kind,input_bytes,output_bytes,ratio,speed_mbps,elapsed_secs\n";
    const body = rows
      .map(
        (r) =>
          `${r.format},${r.level},${r.data_kind},${r.input_bytes},${r.output_bytes},${r.ratio.toFixed(
            4,
          )},${r.speedMbps.toFixed(2)},${r.elapsed.toFixed(4)}`,
      )
      .join("\n");
    downloadFile("fastzip-benchmark.csv", header + body, "text/csv");
  };

  const exportJson = () => {
    downloadFile("fastzip-benchmark.json", JSON.stringify(rows, null, 2), "application/json");
  };

  const running = runningTaskId !== null;
  const pct = progress.total > 0 ? Math.min(100, Math.round((progress.completed / progress.total) * 100)) : 0;

  return (
    <div className="flex-1 min-h-0 flex flex-col bg-canvas">
      {/* Header */}
      <div className="bg-surface border-b border-line-subtle px-5 py-3 flex flex-wrap items-center justify-between gap-3 shrink-0">
        <div>
          <h2 className="text-sm font-semibold text-ink-primary">{t("Performance Benchmark")}</h2>
          <p className="text-[11px] text-ink-muted">
            Measures compression ratio and throughput across all codecs on 1 MB test payloads.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1">
            <input
              type="text"
              value={outputDir}
              onChange={(e) => setOutputDir(e.target.value)}
              placeholder={t("Auto-cleaned temp folder")}
              className="w-48 px-2.5 py-1.5 rounded-lg bg-elevated border border-line-subtle text-xs font-mono text-ink-primary placeholder:text-ink-muted focus:outline-none focus:border-accent"
            />
            <button
              type="button"
              onClick={browseOutput}
              title={t("Output directory (optional)")}
              className="p-1.5 rounded-lg bg-elevated hover:bg-hover border border-line-subtle text-ink-secondary"
            >
              <FolderOpen size={15} />
            </button>
          </div>

          {running ? (
            <button
              type="button"
              onClick={cancelRun}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-red-600 hover:bg-red-700 text-white text-xs font-semibold transition-colors"
            >
              <Stop size={14} weight="fill" />
              <span>{t("Cancel Benchmark")}</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={startRun}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-accent hover:bg-accent-hover text-white text-xs font-semibold transition-colors active:scale-[0.98]"
            >
              <Play size={14} weight="fill" />
              <span>{t("Run Benchmark")}</span>
            </button>
          )}
        </div>
      </div>

      {/* Content */}
      <div className="flex-1 min-h-0 overflow-auto p-5 space-y-4">
        {running && (
          <div className="rounded-xl border border-line-subtle bg-surface p-4 space-y-2">
            <div className="flex items-center justify-between text-xs">
              <span className="font-medium text-ink-primary">
                {progress.label || "Initializing benchmark..."}
              </span>
              <span className="font-mono text-ink-muted tabular-nums">
                {progress.completed} / {progress.total} ({pct}%)
              </span>
            </div>
            <div className="w-full h-1.5 rounded-full bg-elevated overflow-hidden">
              <div
                className="h-full rounded-full bg-accent transition-all duration-150"
                style={{ width: `${pct}%` }}
              />
            </div>
          </div>
        )}

        {results.length === 0 && !running ? (
          <div className="max-w-md mx-auto mt-14 rounded-2xl border border-line-subtle bg-surface p-8 text-center space-y-3">
            <Gauge size={34} weight="duotone" className="mx-auto text-accent-fg" />
            <h3 className="text-sm font-semibold text-ink-primary">{t("Performance Benchmark")}</h3>
            <p className="text-xs text-ink-secondary">
              Test ZIP, 7Z, TAR.ZST, TAR.GZ, TAR.XZ, TAR.BZ2, and TAR.LZ4 side by side on your CPU.
            </p>
            <button
              type="button"
              onClick={startRun}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-accent hover:bg-accent-hover text-white text-xs font-semibold"
            >
              <Play size={14} weight="fill" />
              <span>{t("Run Benchmark")}</span>
            </button>
          </div>
        ) : (
          <>
            {/* Summary KPI Cards */}
            {kpis && (
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="rounded-xl border border-line-subtle bg-surface p-3.5">
                  <div className="flex items-center gap-1.5 text-[11px] font-medium text-ink-muted mb-1">
                    <Lightning size={13} className="text-amber-500" />
                    <span>{t("Fastest Throughput")}</span>
                  </div>
                  <div className="text-base font-bold font-mono text-ink-primary tabular-nums">
                    {kpis.fastest.speedMbps.toFixed(1)} MB/s
                  </div>
                  <div className="text-[11px] text-ink-secondary">
                    {formatLabel(kpis.fastest.format)} · {levelLabel(kpis.fastest.level)}
                  </div>
                </div>

                <div className="rounded-xl border border-line-subtle bg-surface p-3.5">
                  <div className="flex items-center gap-1.5 text-[11px] font-medium text-ink-muted mb-1">
                    <Sparkle size={13} className="text-emerald-500" />
                    <span>{t("Best Ratio")}</span>
                  </div>
                  <div className="text-base font-bold font-mono text-ink-primary tabular-nums">
                    {(kpis.smallest.ratio * 100).toFixed(2)}%
                  </div>
                  <div className="text-[11px] text-ink-secondary">
                    {formatLabel(kpis.smallest.format)} · {levelLabel(kpis.smallest.level)}
                  </div>
                </div>

                <div className="rounded-xl border border-line-subtle bg-surface p-3.5">
                  <div className="flex items-center gap-1.5 text-[11px] font-medium text-ink-muted mb-1">
                    <Scales size={13} className="text-accent-fg" />
                    <span>{t("Best Balance")}</span>
                  </div>
                  <div className="text-base font-bold font-mono text-ink-primary tabular-nums">
                    {formatLabel(kpis.balanced.format)} ({levelLabel(kpis.balanced.level)})
                  </div>
                  <div className="text-[11px] text-ink-secondary tabular-nums">
                    {kpis.balanced.speedMbps.toFixed(1)} MB/s · {(kpis.balanced.ratio * 100).toFixed(1)}%
                  </div>
                </div>
              </div>
            )}

            {/* Filter & Export Controls */}
            {rows.length > 0 && (
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <div className="flex rounded-lg border border-line-subtle bg-surface p-0.5 text-[11px]">
                    {(["compressible", "incompressible", "all"] as const).map((k) => (
                      <button
                        key={k}
                        type="button"
                        onClick={() => setKindFilter(k)}
                        className={`px-2.5 py-1 rounded-md font-medium transition-colors ${
                          kindFilter === k
                            ? "bg-accent-soft text-accent-fg"
                            : "text-ink-secondary hover:text-ink-primary"
                        }`}
                      >
                        {k === "compressible"
                          ? t("Compressible")
                          : k === "incompressible"
                            ? t("Incompressible")
                            : t("All")}
                      </button>
                    ))}
                  </div>

                  <select
                    value={sortBy}
                    onChange={(e) => setSortBy(e.target.value as "speed" | "ratio" | "format")}
                    className="px-2.5 py-1 rounded-lg bg-surface border border-line-subtle text-[11px] text-ink-secondary focus:outline-none"
                  >
                    <option value="speed">Sort: Speed (desc)</option>
                    <option value="ratio">Sort: Ratio (best)</option>
                    <option value="format">Sort: Format</option>
                  </select>
                </div>

                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={exportCsv}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-surface hover:bg-hover border border-line-subtle text-[11px] font-medium text-ink-primary"
                  >
                    <DownloadSimple size={12} />
                    <span>{t("Export CSV")}</span>
                  </button>
                  <button
                    type="button"
                    onClick={exportJson}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-surface hover:bg-hover border border-line-subtle text-[11px] font-medium text-ink-primary"
                  >
                    <DownloadSimple size={12} />
                    <span>{t("Export JSON")}</span>
                  </button>
                </div>
              </div>
            )}

            {/* Results Table */}
            {rows.length > 0 && (
              <div className="rounded-xl border border-line-subtle bg-surface overflow-hidden">
                <table className="w-full text-xs border-collapse">
                  <thead className="bg-elevated border-b border-line-subtle text-ink-secondary">
                    <tr>
                      <th className="px-3 py-2 text-left font-medium">{t("Format")}</th>
                      <th className="px-3 py-2 text-left font-medium">Level</th>
                      <th className="px-3 py-2 text-right font-medium">{t("Size")}</th>
                      <th className="px-3 py-2 text-right font-medium">{t("Ratio")}</th>
                      <th className="px-3 py-2 text-right font-medium w-44">{t("Speed")}</th>
                      <th className="px-3 py-2 text-right font-medium hidden sm:table-cell">Time</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-line-subtle">
                    {rows.map((r, i) => {
                      const speedWidth = Math.max(4, Math.round((r.speedMbps / maxSpeed) * 100));
                      return (
                        <tr key={`${r.format}-${r.level}-${r.data_kind}-${i}`} className="hover:bg-hover">
                          <td className="px-3 py-2 font-mono font-semibold text-ink-primary">
                            {formatLabel(r.format)}
                          </td>
                          <td className="px-3 py-2 text-ink-secondary">{levelLabel(r.level)}</td>
                          <td className="px-3 py-2 text-right font-mono text-ink-secondary tabular-nums">
                            {formatBytes(r.output_bytes)}
                          </td>
                          <td className="px-3 py-2 text-right font-mono text-ink-primary tabular-nums">
                            {(r.ratio * 100).toFixed(1)}%
                          </td>
                          <td className="px-3 py-2">
                            <div className="flex items-center justify-end gap-2">
                              <div className="w-20 h-1.5 rounded-full bg-elevated overflow-hidden hidden sm:block">
                                <div
                                  className="h-full rounded-full bg-accent"
                                  style={{ width: `${speedWidth}%` }}
                                />
                              </div>
                              <span className="font-mono text-ink-primary tabular-nums w-16 text-right">
                                {r.speedMbps.toFixed(1)} MB/s
                              </span>
                            </div>
                          </td>
                          <td className="px-3 py-2 text-right font-mono text-ink-muted tabular-nums hidden sm:table-cell">
                            {formatDuration(r.elapsed)}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
}
