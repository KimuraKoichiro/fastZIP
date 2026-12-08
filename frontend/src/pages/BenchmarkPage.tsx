import { useMemo, useState } from "react";
import { open } from "@tauri-apps/plugin-dialog";
import {
  DownloadSimple,
  FolderOpen,
  Play,
  Stop,
} from "@phosphor-icons/react";
import { BenchmarkCurveGraphic } from "../components/StudioArtwork";
import ParetoCanvas from "../components/benchmark/ParetoCanvas";
import { useTaskStore } from "../state/taskStore";
import { useUIStore } from "../state/uiStore";
import { useCompressStore } from "../state/compressStore";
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

export default function BenchmarkPage() {
  const { t } = useI18n();
  const allocateTaskId = useTaskStore((s) => s.allocateTaskId);
  const addToast = useUIStore((s) => s.addToast);
  const setPage = useUIStore((s) => s.setPage);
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
    <div className="flex-1 min-h-0 flex flex-col bg-surface">
      {/* Header Controls */}
      <div className="border-b border-line-subtle px-6 py-4 flex flex-wrap items-center justify-between gap-4 shrink-0">
        <div>
          <h2 className="text-[16px] font-semibold text-ink-primary">{t("Performance Benchmark")}</h2>
          <p className="text-[13px] text-ink-muted tabular-nums mt-0.5">
            {activeThreads} {t("threads")}, {payloadMb} MB {t("payload")}, 70 {t("test cases")}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {/* Multi-Core vs Single-Core Connected Toggle */}
          <div className="flex rounded-full border border-line-subtle bg-elevated p-0.5 text-[13px]">
            <button
              type="button"
              disabled={running}
              onClick={() => setMode("multi")}
              className={`px-3.5 py-1 rounded-full font-medium transition-colors duration-150 disabled:opacity-50 ${
                mode === "multi"
                  ? "bg-surface text-accent-fg shadow-sm font-semibold"
                  : "text-ink-secondary hover:text-ink-primary"
              }`}
            >
              {t("All Cores")} ({cpuCount}T)
            </button>
            <button
              type="button"
              disabled={running}
              onClick={() => setMode("single")}
              className={`px-3.5 py-1 rounded-full font-medium transition-colors duration-150 disabled:opacity-50 ${
                mode === "single"
                  ? "bg-surface text-accent-fg shadow-sm font-semibold"
                  : "text-ink-secondary hover:text-ink-primary"
              }`}
            >
              {t("Single Core (1T)")}
            </button>
          </div>

          {/* Payload Size Selector */}
          <div className="flex rounded-full border border-line-subtle bg-elevated p-0.5 text-[13px] tabular-nums">
            {([4, 8, 16] as const).map((mb) => (
              <button
                key={mb}
                type="button"
                disabled={running}
                onClick={() => setPayloadMb(mb)}
                className={`px-3 py-1 rounded-full font-medium transition-colors duration-150 disabled:opacity-50 ${
                  payloadMb === mb
                    ? "bg-surface text-accent-fg shadow-sm font-semibold"
                    : "text-ink-secondary hover:text-ink-primary"
                }`}
              >
                {mb} MB
              </button>
            ))}
          </div>

          <div className="flex items-center gap-1.5">
            <input
              type="text"
              value={outputDir}
              onChange={(e) => setOutputDir(e.target.value)}
              placeholder={t("Auto-cleaned temp folder")}
              className="w-52 px-3.5 py-1.5 rounded-full bg-elevated border border-line-subtle text-[13px] text-ink-primary placeholder:text-ink-muted focus:outline-none focus:border-accent"
            />
            <button
              type="button"
              onClick={browseOutput}
              title={t("Output directory (optional)")}
              className="p-2 rounded-full bg-elevated hover:bg-hover border border-line-subtle text-ink-secondary transition-colors duration-150"
            >
              <FolderOpen size={15} />
            </button>
          </div>

          {running ? (
            <button
              type="button"
              onClick={cancelRun}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-red-600 hover:bg-red-700 text-white text-[13px] font-semibold transition-colors duration-150"
            >
              <Stop size={14} weight="fill" />
              <span>{t("Cancel Benchmark")}</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={startRun}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-accent hover:bg-accent-hover text-white text-[13px] font-semibold shadow-glow-accent transition-colors duration-150 active:scale-[0.98]"
            >
              <Play size={14} weight="fill" />
              <span>{t("Run Benchmark")}</span>
            </button>
          )}
        </div>
      </div>

      {/* Content */}
      <div className="flex-1 min-h-0 overflow-auto">
        {running && (
          <div className="px-6 py-4 border-b border-line-subtle bg-canvas/45 space-y-2">
            <div className="flex items-center justify-between text-[13px] tabular-nums">
              <span className="font-medium text-ink-primary">
                {progress.label || "Initializing benchmark..."}
              </span>
              <span className="text-ink-muted">
                {progress.completed} / {progress.total} ({pct}%)
              </span>
            </div>
            <div className="w-full h-1.5 rounded-full bg-elevated overflow-hidden">
              <div
                className="h-full rounded-full bg-accent transition-[width] duration-150"
                style={{ width: `${pct}%` }}
              />
            </div>
          </div>
        )}

        {results.length === 0 && !running ? (
          <div className="min-h-full grid grid-cols-1 lg:grid-cols-12 items-center px-10 py-10 lg:px-14 gap-10 max-w-6xl mx-auto">
            <div className="lg:col-span-5 space-y-5">
              <h1 className="font-display text-[clamp(1.85rem,3vw,2.5rem)] font-bold leading-[1.08] tracking-[-0.03em] text-ink-primary">
                {t("Measure every codec on this machine")}
              </h1>
              <p className="text-[15px] leading-relaxed text-ink-secondary max-w-[44ch]">
                {t("Compare throughput and compression ratio across ZIP, 7Z, Zstandard, GZIP, BZip2, XZ, and LZ4.")}
              </p>
              <div className="pt-1 flex flex-wrap items-center gap-5 text-[13px] text-ink-secondary tabular-nums">
                <span>
                  {activeThreads} / {cpuCount} {t("threads")}
                </span>
                <span>{payloadMb} MB {t("payload")}</span>
                <span>70 {t("test cases")}</span>
              </div>
              <div className="pt-2">
                <button
                  type="button"
                  onClick={startRun}
                  className="inline-flex items-center gap-2 px-6 py-2.5 rounded-full bg-accent hover:bg-accent-hover text-white text-[14px] font-semibold shadow-glow-accent transition-colors duration-150 active:scale-[0.98]"
                >
                  <Play size={15} weight="fill" />
                  <span>{t("Run Benchmark")}</span>
                </button>
              </div>
            </div>

            <div className="lg:col-span-7 flex items-center justify-center">
              <div className="bezel-outer w-full max-w-[520px] rounded-[26px]">
                <div className="bezel-inner rounded-[21px] p-6">
                  <BenchmarkCurveGraphic className="w-full h-auto" />
                </div>
              </div>
            </div>
          </div>
        ) : (
          <div className="px-6 py-6 space-y-6 max-w-6xl mx-auto">
            {/* Double-Bezel 3-Column Metric Ledger */}
            {kpis && (
              <div className="bezel-outer rounded-[22px]">
                <div className="bezel-inner rounded-[17px] p-5 grid grid-cols-1 sm:grid-cols-3 divide-y sm:divide-y-0 sm:divide-x divide-line-subtle">
                  <div className="sm:pr-6 py-2 sm:py-0">
                    <div className="text-[13px] font-medium text-ink-secondary">
                      {t("Fastest Throughput")}
                    </div>
                    <div className="mt-1.5 text-[28px] font-bold font-display tracking-[-0.025em] text-ink-primary tabular-nums leading-none">
                      {kpis.fastest.speedMbps.toFixed(1)}{" "}
                      <span className="text-[14px] font-normal text-ink-muted">MB/s</span>
                    </div>
                    <div className="mt-2 text-[13px] text-accent-fg font-medium">
                      {formatLabel(kpis.fastest.format)}, {levelLabel(kpis.fastest.level)}
                    </div>
                  </div>

                  <div className="sm:px-6 py-2 sm:py-0">
                    <div className="text-[13px] font-medium text-ink-secondary">
                      {t("Best Ratio")}
                    </div>
                    <div className="mt-1.5 text-[28px] font-bold font-display tracking-[-0.025em] text-ink-primary tabular-nums leading-none">
                      {(kpis.smallest.ratio * 100).toFixed(2)}%
                    </div>
                    <div className="mt-2 text-[13px] text-ink-secondary font-medium">
                      {formatLabel(kpis.smallest.format)}, {levelLabel(kpis.smallest.level)}
                    </div>
                  </div>

                  <div className="sm:pl-6 py-2 sm:py-0">
                    <div className="text-[13px] font-medium text-ink-secondary">
                      {t("Best Balance")}
                    </div>
                    <div className="mt-1.5 text-[26px] font-bold font-display tracking-[-0.025em] text-ink-primary leading-none">
                      {formatLabel(kpis.balanced.format)} ({levelLabel(kpis.balanced.level)})
                    </div>
                    <div className="mt-2 text-[13px] text-ink-secondary tabular-nums">
                      {kpis.balanced.speedMbps.toFixed(1)} MB/s, {(kpis.balanced.ratio * 100).toFixed(1)}%
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* Filter & Export Bar */}
            {rows.length > 0 && (
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <div className="flex rounded-full border border-line-subtle bg-elevated p-0.5 text-[13px]">
                    {(["compressible", "incompressible", "all"] as const).map((k) => (
                      <button
                        key={k}
                        type="button"
                        onClick={() => setKindFilter(k)}
                        className={`px-3.5 py-1 rounded-full font-medium transition-colors duration-150 ${
                          kindFilter === k
                            ? "bg-surface text-accent-fg shadow-sm font-semibold"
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
                    className="px-3.5 py-1.5 rounded-full bg-elevated border border-line-subtle text-[13px] text-ink-secondary focus:outline-none focus:border-accent"
                  >
                    <option value="speed">{t("Sort by speed")}</option>
                    <option value="ratio">{t("Sort by ratio")}</option>
                    <option value="format">{t("Sort by format")}</option>
                  </select>
                </div>

                <div className="flex items-center gap-4 text-[13px]">
                  <button
                    type="button"
                    onClick={exportCsv}
                    className="inline-flex items-center gap-1.5 font-medium text-ink-secondary hover:text-ink-primary transition-colors duration-150"
                  >
                    <DownloadSimple size={14} />
                    <span>{t("Export CSV")}</span>
                  </button>
                  <button
                    type="button"
                    onClick={exportJson}
                    className="inline-flex items-center gap-1.5 font-medium text-ink-secondary hover:text-ink-primary transition-colors duration-150"
                  >
                    <DownloadSimple size={14} />
                    <span>{t("Export JSON")}</span>
                  </button>
                </div>
              </div>
            )}

            {/* Live Interactive Pareto Frontier Canvas */}
            {rows.length > 1 && (
              <ParetoCanvas
                rows={rows}
                onApplyRecipe={(fmt, lvl) => {
                  const cs = useCompressStore.getState();
                  cs.setFormat(fmt);
                  cs.setLevel(lvl);
                  setPage("compress");
                  addToast(`Applied ${formatLabel(fmt)} (${levelLabel(lvl)}) to Compress Studio`, "info");
                }}
              />
            )}

            {/* Open Hairline Results Table */}
            {rows.length > 0 && (
              <div className="border-t border-line-subtle">
                <table className="w-full text-[13px] border-collapse">
                  <thead className="border-b border-line-subtle text-ink-secondary">
                    <tr>
                      <th className="py-2.5 pr-4 text-left font-medium">{t("Format")}</th>
                      <th className="py-2.5 px-4 text-left font-medium">{t("Level")}</th>
                      <th className="py-2.5 px-4 text-right font-medium">{t("Size")}</th>
                      <th className="py-2.5 px-4 text-right font-medium">{t("Ratio")}</th>
                      <th className="py-2.5 px-4 text-right font-medium w-64">{t("Speed")}</th>
                      <th className="py-2.5 pl-4 text-right font-medium hidden sm:table-cell">{t("Time")}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-line-subtle">
                    {rows.map((r, i) => {
                      const speedWidth = Math.max(3, Math.round((r.speedMbps / maxSpeed) * 100));
                      return (
                        <tr
                          key={`${r.format}-${r.level}-${r.data_kind}-${i}`}
                          className="hover:bg-hover/50 transition-colors duration-100"
                        >
                          <td className="py-2.5 pr-4 font-semibold text-ink-primary">
                            {formatLabel(r.format)}
                          </td>
                          <td className="py-2.5 px-4 text-ink-secondary">{levelLabel(r.level)}</td>
                          <td className="py-2.5 px-4 text-right text-ink-secondary tabular-nums">
                            {formatBytes(r.output_bytes)}
                          </td>
                          <td className="py-2.5 px-4 text-right text-ink-primary tabular-nums">
                            {(r.ratio * 100).toFixed(1)}%
                          </td>
                          <td className="py-2.5 px-4">
                            <div className="flex items-center justify-end gap-3">
                              <div className="w-32 h-1.5 rounded-full bg-elevated overflow-hidden hidden sm:block">
                                <div
                                  className="h-full rounded-full bg-accent"
                                  style={{ width: `${speedWidth}%` }}
                                />
                              </div>
                              <span className="font-semibold text-ink-primary tabular-nums w-24 text-right">
                                {r.speedMbps.toFixed(1)} MB/s
                              </span>
                            </div>
                          </td>
                          <td className="py-2.5 pl-4 text-right text-ink-muted tabular-nums hidden sm:table-cell">
                            {formatDuration(r.elapsed)}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
