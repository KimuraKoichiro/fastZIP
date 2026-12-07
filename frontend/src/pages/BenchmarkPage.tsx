import { useMemo, useState } from "react";
import { open } from "@tauri-apps/plugin-dialog";
import {
  Cpu,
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
import { useSettingsStore } from "../state/settingsStore";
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

const BENCH_CODECS = [
  { name: "ZIP", detail: "Parallel Deflate · libdeflater / zlib-rs" },
  { name: "7Z", detail: "LZMA2 Multi-Thread Solid" },
  { name: "TAR.ZST", detail: "Zstandard MT" },
  { name: "TAR.GZ", detail: "Pigz-Style Parallel GZIP" },
  { name: "TAR.XZ", detail: "XZ / LZMA2 MT" },
  { name: "TAR.BZ2", detail: "Pbzip2 Multi-Stream BZip2" },
  { name: "TAR.LZ4", detail: "LZ4 Flex 4MB Block" },
];

export default function BenchmarkPage() {
  const { t } = useI18n();
  const allocateTaskId = useTaskStore((s) => s.allocateTaskId);
  const addToast = useUIStore((s) => s.addToast);
  const pushLog = useLogStore((s) => s.pushLog);
  const systemInfo = useSettingsStore((s) => s.systemInfo);

  const cpuCount = systemInfo?.cpu_count ?? 8;

  const [mode, setMode] = useState<"multi" | "single">("multi");
  const [payloadMb, setPayloadMb] = useState<4 | 8 | 16>(4);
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

  const activeThreads = mode === "single" ? 1 : cpuCount;

  const startRun = () => {
    const taskId = allocateTaskId();
    setResults([]);
    setProgress({ completed: 0, total: 70, label: "" });
    setRunningTaskId(taskId);
    tauriInvoke("start_benchmark", {
      outputDir: outputDir.trim() || null,
      taskId,
      threadCount: activeThreads,
      payloadMb,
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
      {/* Header Controls */}
      <div className="bg-surface border-b border-line-subtle px-5 py-3 flex flex-wrap items-center justify-between gap-3 shrink-0">
        <div>
          <h2 className="font-display text-sm font-bold text-ink-primary">{t("Performance Benchmark")}</h2>
          <p className="text-[11px] font-mono text-ink-muted tabular-nums">
            {activeThreads}T · {payloadMb} MB {t("Payload Size")} · 70 codecs/levels
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* Multi-Core vs Single-Core Toggle */}
          <div className="flex rounded-md border border-line-subtle bg-elevated p-0.5 text-[11px]">
            <button
              type="button"
              disabled={running}
              onClick={() => setMode("multi")}
              className={`px-2.5 py-1 rounded-sm font-medium transition-colors disabled:opacity-50 ${
                mode === "multi"
                  ? "bg-surface text-accent-fg shadow-sm"
                  : "text-ink-secondary hover:text-ink-primary"
              }`}
            >
              {t("All Cores")} ({cpuCount}T)
            </button>
            <button
              type="button"
              disabled={running}
              onClick={() => setMode("single")}
              className={`px-2.5 py-1 rounded-sm font-medium transition-colors disabled:opacity-50 ${
                mode === "single"
                  ? "bg-surface text-accent-fg shadow-sm"
                  : "text-ink-secondary hover:text-ink-primary"
              }`}
            >
              {t("Single Core (1T)")}
            </button>
          </div>

          {/* Payload Size Selector */}
          <div className="flex rounded-md border border-line-subtle bg-elevated p-0.5 text-[11px] font-mono">
            {([4, 8, 16] as const).map((mb) => (
              <button
                key={mb}
                type="button"
                disabled={running}
                onClick={() => setPayloadMb(mb)}
                className={`px-2 py-1 rounded-sm font-medium transition-colors disabled:opacity-50 ${
                  payloadMb === mb
                    ? "bg-surface text-accent-fg shadow-sm"
                    : "text-ink-secondary hover:text-ink-primary"
                }`}
              >
                {mb} MB
              </button>
            ))}
          </div>

          <div className="flex items-center gap-1">
            <input
              type="text"
              value={outputDir}
              onChange={(e) => setOutputDir(e.target.value)}
              placeholder={t("Auto-cleaned temp folder")}
              className="w-40 px-2.5 py-1.5 rounded-md bg-elevated border border-line-subtle text-xs font-mono text-ink-primary placeholder:text-ink-muted focus:outline-none focus:border-accent"
            />
            <button
              type="button"
              onClick={browseOutput}
              title={t("Output directory (optional)")}
              className="p-1.5 rounded-md bg-elevated hover:bg-hover border border-line-subtle text-ink-secondary"
            >
              <FolderOpen size={15} />
            </button>
          </div>

          {running ? (
            <button
              type="button"
              onClick={cancelRun}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-md bg-red-600 hover:bg-red-700 text-white text-xs font-semibold transition-colors"
            >
              <Stop size={14} weight="fill" />
              <span>{t("Cancel Benchmark")}</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={startRun}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-md bg-accent hover:bg-accent-hover text-white text-xs font-semibold transition-colors active:scale-[0.98]"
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
          <div className="rounded-lg border border-line-subtle bg-surface p-4 space-y-2 panel-machined">
            <div className="flex items-center justify-between text-xs">
              <span className="font-mono font-medium text-ink-primary">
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
          <div className="max-w-4xl mx-auto mt-4 grid grid-cols-1 lg:grid-cols-12 gap-5">
            {/* Left: Start Panel */}
            <div className="lg:col-span-5 rounded-lg border border-line-subtle bg-surface stage-dot-grid panel-machined p-6 flex flex-col justify-between space-y-5">
              <div className="space-y-2.5">
                <div className="w-10 h-10 rounded-md bg-accent-soft border border-accent/25 text-accent-fg flex items-center justify-center">
                  <Gauge size={22} weight="duotone" />
                </div>
                <h3 className="font-display text-lg font-bold text-ink-primary">
                  {t("Speed Lab")}
                </h3>
                <p className="text-xs text-ink-secondary leading-relaxed">
                  Test ZIP, 7Z, TAR.ZST, TAR.GZ, TAR.XZ, TAR.BZ2, and TAR.LZ4 side by side on your CPU.
                </p>
              </div>

              <div className="grid grid-cols-2 gap-2 text-xs">
                <div className="rounded-md bg-surface/90 border border-line-subtle p-2.5">
                  <div className="text-[10px] uppercase tracking-wider text-ink-muted">
                    {t("Worker Threads")}
                  </div>
                  <div className="font-mono font-bold text-sm text-ink-primary tabular-nums mt-0.5">
                    {activeThreads}T / {cpuCount}T
                  </div>
                </div>
                <div className="rounded-md bg-surface/90 border border-line-subtle p-2.5">
                  <div className="text-[10px] uppercase tracking-wider text-ink-muted">
                    {t("Payload Size")}
                  </div>
                  <div className="font-mono font-bold text-sm text-ink-primary tabular-nums mt-0.5">
                    {payloadMb} MB × 70
                  </div>
                </div>
              </div>

              <button
                type="button"
                onClick={startRun}
                className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-md bg-accent hover:bg-accent-hover text-white text-xs font-semibold transition-colors active:scale-[0.98]"
              >
                <Play size={14} weight="fill" />
                <span>
                  {t("Run Benchmark")} ({activeThreads}T · {payloadMb} MB)
                </span>
              </button>
            </div>

            {/* Right: Hardware & Codec Matrix */}
            <div className="lg:col-span-7 rounded-lg border border-line-subtle bg-surface p-5 panel-machined space-y-3.5">
              <div className="flex items-center justify-between border-b border-line-subtle pb-2.5">
                <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-ink-primary">
                  <Cpu size={14} className="text-accent-fg" />
                  <span>{t("Hardware Matrix")}</span>
                </div>
                <span className="font-mono text-[10px] text-ink-muted">
                  7 codecs × 5 levels × 2 classes
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {BENCH_CODECS.map((codec) => (
                  <div
                    key={codec.name}
                    className="rounded-md bg-elevated border border-line-subtle px-3 py-2 flex items-center justify-between gap-2"
                  >
                    <span className="font-mono text-xs font-bold text-ink-primary">
                      {codec.name}
                    </span>
                    <span className="text-[11px] font-mono text-ink-muted truncate">
                      {codec.detail}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        ) : (
          <>
            {/* Summary KPI Cards */}
            {kpis && (
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="rounded-lg border border-line-subtle bg-surface p-4 panel-machined">
                  <div className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-ink-muted mb-1">
                    <Lightning size={13} className="text-accent-fg" />
                    <span>{t("Fastest Throughput")}</span>
                  </div>
                  <div className="text-xl font-bold font-mono text-ink-primary tabular-nums">
                    {kpis.fastest.speedMbps.toFixed(1)}{" "}
                    <span className="text-xs font-normal text-ink-muted">MB/s</span>
                  </div>
                  <div className="text-xs font-mono text-ink-secondary mt-0.5">
                    {formatLabel(kpis.fastest.format)} · {levelLabel(kpis.fastest.level)}
                  </div>
                </div>

                <div className="rounded-lg border border-line-subtle bg-surface p-4 panel-machined">
                  <div className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-ink-muted mb-1">
                    <Sparkle size={13} className="text-emerald-500" />
                    <span>{t("Best Ratio")}</span>
                  </div>
                  <div className="text-xl font-bold font-mono text-ink-primary tabular-nums">
                    {(kpis.smallest.ratio * 100).toFixed(2)}%
                  </div>
                  <div className="text-xs font-mono text-ink-secondary mt-0.5">
                    {formatLabel(kpis.smallest.format)} · {levelLabel(kpis.smallest.level)}
                  </div>
                </div>

                <div className="rounded-lg border border-line-subtle bg-surface p-4 panel-machined">
                  <div className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-ink-muted mb-1">
                    <Scales size={13} className="text-accent-fg" />
                    <span>{t("Best Balance")}</span>
                  </div>
                  <div className="text-xl font-bold font-mono text-ink-primary tabular-nums">
                    {formatLabel(kpis.balanced.format)} · {levelLabel(kpis.balanced.level)}
                  </div>
                  <div className="text-xs font-mono text-ink-secondary tabular-nums mt-0.5">
                    {kpis.balanced.speedMbps.toFixed(1)} MB/s · {(kpis.balanced.ratio * 100).toFixed(1)}%
                  </div>
                </div>
              </div>
            )}

            {/* Filter & Export Controls */}
            {rows.length > 0 && (
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <div className="flex rounded-md border border-line-subtle bg-surface p-0.5 text-[11px]">
                    {(["compressible", "incompressible", "all"] as const).map((k) => (
                      <button
                        key={k}
                        type="button"
                        onClick={() => setKindFilter(k)}
                        className={`px-2.5 py-1 rounded-sm font-medium transition-colors ${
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
                    className="px-2.5 py-1 rounded-md bg-surface border border-line-subtle text-[11px] text-ink-secondary focus:outline-none focus:border-accent"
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
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-surface hover:bg-hover border border-line-subtle text-[11px] font-medium text-ink-primary"
                  >
                    <DownloadSimple size={12} />
                    <span>{t("Export CSV")}</span>
                  </button>
                  <button
                    type="button"
                    onClick={exportJson}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-surface hover:bg-hover border border-line-subtle text-[11px] font-medium text-ink-primary"
                  >
                    <DownloadSimple size={12} />
                    <span>{t("Export JSON")}</span>
                  </button>
                </div>
              </div>
            )}

            {/* Results Table with Horizontal Signal Vermilion Throughput Bars */}
            {rows.length > 0 && (
              <div className="rounded-lg border border-line-subtle bg-surface overflow-hidden panel-machined">
                <table className="w-full text-xs border-collapse">
                  <thead className="bg-elevated border-b border-line-subtle text-ink-secondary">
                    <tr>
                      <th className="px-3 py-2 text-left font-medium">{t("Format")}</th>
                      <th className="px-3 py-2 text-left font-medium">Level</th>
                      <th className="px-3 py-2 text-right font-medium">{t("Size")}</th>
                      <th className="px-3 py-2 text-right font-medium">{t("Ratio")}</th>
                      <th className="px-3 py-2 text-right font-medium w-60">{t("Speed")}</th>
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
                            <div className="flex items-center justify-end gap-2.5">
                              <div className="w-28 h-1.5 rounded-full bg-elevated overflow-hidden hidden sm:block">
                                <div
                                  className="h-full rounded-full bg-accent"
                                  style={{ width: `${speedWidth}%` }}
                                />
                              </div>
                              <span className="font-mono font-semibold text-ink-primary tabular-nums w-20 text-right">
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
