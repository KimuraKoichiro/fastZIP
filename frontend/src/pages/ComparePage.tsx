import { useDeferredValue, useMemo, useRef } from "react";
import { open } from "@tauri-apps/plugin-dialog";
import { useVirtualizer } from "@tanstack/react-virtual";
import {
  ArrowsLeftRight,
  Eye,
  FolderOpen,
  GitDiff,
  MagnifyingGlass,
  Play,
  WarningCircle,
  X,
} from "@phosphor-icons/react";
import { useCompareStore, type DiffFilter } from "../state/compareStore";
import { useUIStore } from "../state/uiStore";
import { useI18n } from "../hooks/useI18n";
import { ARCHIVE_EXTENSIONS, basename, formatBytes, formatLabel } from "../lib/format";
import { playTick } from "../lib/tactileSound";
import FileIcon from "../components/FileIcon";
import type { ArchiveDiffEntry, EntryPreview } from "../types";

const DIFF_ROW_HEIGHT = 40;

interface DiffLine {
  kind: "same" | "add" | "del";
  text: string;
}

function computeLineDiff(leftText: string, rightText: string): DiffLine[] {
  const a = leftText.split(/\r?\n/).slice(0, 320);
  const b = rightText.split(/\r?\n/).slice(0, 320);
  const m = a.length;
  const n = b.length;

  // DP table for clean line-by-line diff
  const dp: Uint16Array[] = Array.from({ length: m + 1 }, () => new Uint16Array(n + 1));
  for (let i = m - 1; i >= 0; i--) {
    for (let j = n - 1; j >= 0; j--) {
      if (a[i] === b[j]) {
        dp[i][j] = dp[i + 1][j + 1] + 1;
      } else {
        dp[i][j] = dp[i + 1][j] >= dp[i][j + 1] ? dp[i + 1][j] : dp[i][j + 1];
      }
    }
  }

  const out: DiffLine[] = [];
  let i = 0;
  let j = 0;
  while (i < m && j < n) {
    if (a[i] === b[j]) {
      out.push({ kind: "same", text: a[i] });
      i++;
      j++;
    } else if (dp[i + 1][j] >= dp[i][j + 1]) {
      out.push({ kind: "del", text: a[i] });
      i++;
    } else {
      out.push({ kind: "add", text: b[j] });
      j++;
    }
  }
  while (i < m) out.push({ kind: "del", text: a[i++] });
  while (j < n) out.push({ kind: "add", text: b[j++] });
  return out;
}

function formatSignedDelta(delta: number): string {
  if (delta === 0) return "0 B";
  const sign = delta > 0 ? "+" : "-";
  return `${sign}${formatBytes(Math.abs(delta))}`;
}

export default function ComparePage() {
  const { t } = useI18n();
  const recentArchives = useUIStore((s) => s.recentArchives);
  const {
    leftPath,
    rightPath,
    report,
    loading,
    error,
    filter,
    searchQuery,
    selectedDiffPath,
    leftPreview,
    rightPreview,
    previewLoading,
    previewError,
    setLeftPath,
    setRightPath,
    swapPaths,
    setFilter,
    setSearchQuery,
    runDiff,
    openInMemoryDiff,
    closeDiffPreview,
  } = useCompareStore();

  const deferredSearch = useDeferredValue(searchQuery);
  const scrollRef = useRef<HTMLDivElement>(null);

  const pickArchive = async (side: "left" | "right") => {
    const selected = await open({
      multiple: false,
      filters: [{ name: "Archives", extensions: ARCHIVE_EXTENSIONS }],
    });
    if (typeof selected === "string" && selected) {
      playTick();
      if (side === "left") setLeftPath(selected);
      else setRightPath(selected);
    }
  };

  const filteredEntries = useMemo<ArchiveDiffEntry[]>(() => {
    if (!report) return [];
    const q = deferredSearch.trim().toLowerCase();
    return report.entries.filter((entry) => {
      if (filter === "changed" && entry.kind === "unchanged") return false;
      if (filter !== "all" && filter !== "changed" && entry.kind !== filter) return false;
      if (q && !entry.path.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [report, filter, deferredSearch]);

  const rowVirtualizer = useVirtualizer({
    count: filteredEntries.length,
    getScrollElement: () => scrollRef.current,
    estimateSize: () => DIFF_ROW_HEIGHT,
    overscan: 14,
  });

  const lineDiff = useMemo<DiffLine[] | null>(() => {
    if (!selectedDiffPath) return null;
    if (leftPreview && leftPreview.kind !== "text") return null;
    if (rightPreview && rightPreview.kind !== "text") return null;
    const lt = leftPreview?.text_content ?? "";
    const rt = rightPreview?.text_content ?? "";
    if (!leftPreview && !rightPreview) return null;
    return computeLineDiff(lt, rt);
  }, [selectedDiffPath, leftPreview, rightPreview]);

  const totalNetDelta = report
    ? report.right_total_size - report.left_total_size
    : 0;

  const filterTabs: { key: DiffFilter; label: string; count?: number }[] = report
    ? [
        {
          key: "changed",
          label: t("Changed"),
          count: report.added_count + report.removed_count + report.modified_count,
        },
        { key: "added", label: t("Added"), count: report.added_count },
        { key: "removed", label: t("Removed"), count: report.removed_count },
        { key: "modified", label: t("Modified"), count: report.modified_count },
        { key: "unchanged", label: t("Unchanged"), count: report.unchanged_count },
        { key: "all", label: t("All"), count: report.entries.length },
      ]
    : [];

  return (
    <div className="flex-1 min-h-0 flex flex-col bg-surface">
      {/* Top Dual Archive Selector Header */}
      <div className="px-6 py-4 border-b border-line-subtle space-y-3 shrink-0">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-[16px] font-bold font-display text-ink-primary">
              {t("Archive Diff Studio")}
            </h1>
            <p className="text-[13px] text-ink-secondary">
              {t("Compare entries, size deltas, and text files across two archives without extracting to disk.")}
            </p>
          </div>

          <button
            type="button"
            disabled={!leftPath || !rightPath || loading}
            onClick={() => {
              playTick();
              runDiff();
            }}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-accent hover:bg-accent-hover text-white text-[13px] font-semibold disabled:opacity-45 transition-colors duration-150 active:scale-[0.98]"
          >
            <Play size={14} weight="fill" />
            <span>{loading ? t("Comparing...") : t("Compare Archives")}</span>
          </button>
        </div>

        {/* Left <-> Right Archive Pickers */}
        <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-2.5">
          <div className="flex items-center gap-2 min-w-0 rounded-lg border border-line-subtle bg-elevated px-3 py-1.5">
            <span className="text-[12px] font-semibold text-ink-muted shrink-0">A</span>
            <input
              type="text"
              value={leftPath}
              onChange={(e) => setLeftPath(e.target.value)}
              placeholder={t("Baseline archive path...")}
              className="flex-1 min-w-0 bg-transparent text-[13px] text-ink-primary placeholder:text-ink-muted focus:outline-none truncate"
            />
            <button
              type="button"
              onClick={() => pickArchive("left")}
              className="p-1 rounded text-ink-secondary hover:text-ink-primary hover:bg-hover transition-colors duration-150"
              title={t("Open Archive")}
            >
              <FolderOpen size={15} />
            </button>
          </div>

          <button
            type="button"
            onClick={() => {
              playTick();
              swapPaths();
            }}
            title={t("Swap A and B")}
            className="justify-self-center p-2 rounded-lg bg-elevated hover:bg-hover border border-line-subtle text-ink-secondary hover:text-ink-primary transition-colors duration-150"
          >
            <ArrowsLeftRight size={15} />
          </button>

          <div className="flex items-center gap-2 min-w-0 rounded-lg border border-line-subtle bg-elevated px-3 py-1.5">
            <span className="text-[12px] font-semibold text-accent-fg shrink-0">B</span>
            <input
              type="text"
              value={rightPath}
              onChange={(e) => setRightPath(e.target.value)}
              placeholder={t("Target archive path...")}
              className="flex-1 min-w-0 bg-transparent text-[13px] text-ink-primary placeholder:text-ink-muted focus:outline-none truncate"
            />
            <button
              type="button"
              onClick={() => pickArchive("right")}
              className="p-1 rounded text-ink-secondary hover:text-ink-primary hover:bg-hover transition-colors duration-150"
              title={t("Open Archive")}
            >
              <FolderOpen size={15} />
            </button>
          </div>
        </div>

        {/* Summary & Filter Controls when report loaded */}
        {report && (
          <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
            <div className="flex flex-wrap items-center gap-3">
              <div className="flex flex-wrap rounded-lg border border-line-subtle bg-elevated p-0.5 text-[12.5px]">
                {filterTabs.map((tab) => (
                  <button
                    key={tab.key}
                    type="button"
                    onClick={() => {
                      playTick();
                      setFilter(tab.key);
                    }}
                    className={`px-2.5 py-1 rounded-md font-medium tabular-nums transition-colors duration-150 ${
                      filter === tab.key
                        ? "bg-surface text-accent-fg shadow-sm font-semibold"
                        : "text-ink-secondary hover:text-ink-primary"
                    }`}
                  >
                    {tab.label} {tab.count !== undefined ? `(${tab.count})` : ""}
                  </button>
                ))}
              </div>

              <div className="text-[12.5px] text-ink-secondary tabular-nums flex items-center gap-3">
                <span>
                  {formatLabel(report.left_format)} → {formatLabel(report.right_format)}
                </span>
                <span
                  className={
                    totalNetDelta > 0
                      ? "text-amber-600 dark:text-amber-400 font-semibold"
                      : totalNetDelta < 0
                        ? "text-accent-fg font-semibold"
                        : "text-ink-muted"
                  }
                >
                  {formatSignedDelta(totalNetDelta)}
                </span>
              </div>
            </div>

            <div className="relative">
              <MagnifyingGlass
                size={14}
                className="absolute left-3 top-1/2 -translate-y-1/2 text-ink-muted"
              />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder={t("Filter entries...")}
                className="w-52 pl-8 pr-7 py-1.5 rounded-lg bg-elevated border border-line-subtle text-[13px] text-ink-primary placeholder:text-ink-muted focus:outline-none focus:border-accent"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery("")}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-ink-muted hover:text-ink-primary"
                >
                  <X size={12} />
                </button>
              )}
            </div>
          </div>
        )}
      </div>

      {/* Main Content Split: Virtualized Diff Ledger + In-Memory Line Diff Drawer */}
      <div className="flex-1 min-h-0 flex overflow-hidden">
        <div className="flex-1 min-w-0 min-h-0 flex flex-col">
          {error ? (
            <div className="p-6 max-w-lg mx-auto mt-10 rounded-xl border border-red-500/30 bg-canvas text-center space-y-2">
              <WarningCircle size={26} className="mx-auto text-red-500" />
              <p className="text-[13px] text-red-500 break-words">{error}</p>
            </div>
          ) : !report ? (
            <div className="flex-1 min-h-0 flex flex-col items-center justify-center p-10 text-center gap-5">
              <div className="w-12 h-12 rounded-xl bg-accent-soft text-accent-fg flex items-center justify-center">
                <GitDiff size={24} weight="duotone" />
              </div>
              <div className="space-y-1.5 max-w-md">
                <p className="text-[16px] font-semibold text-ink-primary">
                  {t("Select two archives to inspect what changed")}
                </p>
                <p className="text-[13px] text-ink-secondary leading-relaxed">
                  {t("Drop two archives anywhere on the window, or pick versions A and B above.")}
                </p>
              </div>
              {recentArchives.length > 0 && (
                <div className="space-y-2 max-w-xl">
                  <div className="text-[12.5px] text-ink-muted">{t("Recent Archives")}</div>
                  <div className="flex flex-wrap items-center justify-center gap-2">
                    {recentArchives.slice(0, 6).map((path) => (
                      <button
                        key={path}
                        type="button"
                        onClick={() => {
                          playTick();
                          if (!leftPath) setLeftPath(path);
                          else if (!rightPath && path !== leftPath) setRightPath(path);
                          else setLeftPath(path);
                        }}
                        title={path}
                        className="px-3 py-1 rounded-lg bg-elevated hover:bg-hover border border-line-subtle text-[12.5px] text-ink-primary transition-colors duration-150 truncate max-w-[200px]"
                      >
                        {basename(path)}
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>
          ) : filteredEntries.length === 0 ? (
            <div className="p-12 text-center text-[14px] text-ink-muted">
              {t("No matching diff entries")}
            </div>
          ) : (
            <>
              <div className="grid grid-cols-[54px_minmax(0,1fr)_96px_96px_104px_42px] items-center bg-canvas/70 border-b border-line-subtle text-ink-secondary text-[13px] font-medium px-5 h-9 shrink-0">
                <div>{t("State")}</div>
                <div className="px-2">{t("Path")}</div>
                <div className="px-2 text-right">A</div>
                <div className="px-2 text-right">B</div>
                <div className="px-2 text-right">{t("Delta")}</div>
                <div />
              </div>

              <div ref={scrollRef} className="flex-1 min-h-0 overflow-auto bg-surface">
                <div
                  style={{
                    height: `${rowVirtualizer.getTotalSize()}px`,
                    width: "100%",
                    position: "relative",
                  }}
                >
                  {rowVirtualizer.getVirtualItems().map((vRow) => {
                    const entry = filteredEntries[vRow.index];
                    if (!entry) return null;

                    const badge =
                      entry.kind === "added"
                        ? { label: "+", cls: "text-accent-fg font-bold" }
                        : entry.kind === "removed"
                          ? { label: "-", cls: "text-red-500 font-bold" }
                          : entry.kind === "modified"
                            ? { label: "~", cls: "text-amber-600 dark:text-amber-400 font-bold" }
                            : { label: "=", cls: "text-ink-muted" };

                    const active = selectedDiffPath === entry.path;

                    return (
                      <div
                        key={`${entry.kind}:${entry.path}`}
                        onClick={() => {
                          if (!entry.is_dir) {
                            playTick();
                            openInMemoryDiff(entry.path);
                          }
                        }}
                        style={{
                          position: "absolute",
                          top: 0,
                          left: 0,
                          width: "100%",
                          height: `${vRow.size}px`,
                          transform: `translateY(${vRow.start}px)`,
                        }}
                        className={`group grid grid-cols-[54px_minmax(0,1fr)_96px_96px_104px_42px] items-center px-5 border-b border-line-subtle text-[13.5px] transition-colors duration-100 ${
                          entry.is_dir ? "cursor-default" : "cursor-pointer"
                        } ${active ? "bg-accent-soft" : "hover:bg-hover/60"}`}
                      >
                        <div className={`font-mono text-[14px] ${badge.cls}`}>{badge.label}</div>

                        <div className="px-2 min-w-0 flex items-center gap-2.5">
                          <FileIcon name={basename(entry.path)} isDir={entry.is_dir} size={16} />
                          <span className="truncate text-ink-primary" title={entry.path}>
                            {entry.path}
                          </span>
                        </div>

                        <div className="px-2 text-right text-[13px] text-ink-muted tabular-nums truncate">
                          {entry.left_size !== null ? formatBytes(entry.left_size) : "—"}
                        </div>

                        <div className="px-2 text-right text-[13px] text-ink-secondary tabular-nums truncate">
                          {entry.right_size !== null ? formatBytes(entry.right_size) : "—"}
                        </div>

                        <div
                          className={`px-2 text-right text-[13px] tabular-nums font-medium truncate ${
                            entry.size_delta > 0
                              ? "text-amber-600 dark:text-amber-400"
                              : entry.size_delta < 0
                                ? "text-accent-fg"
                                : "text-ink-muted"
                          }`}
                        >
                          {entry.is_dir ? "—" : formatSignedDelta(entry.size_delta)}
                        </div>

                        <div className="flex items-center justify-end">
                          {!entry.is_dir && (
                            <span className="opacity-0 group-hover:opacity-100 text-ink-secondary transition-opacity duration-150">
                              <Eye size={14} />
                            </span>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </>
          )}
        </div>

        {/* In-Memory Entry Diff Drawer */}
        {selectedDiffPath && (
          <aside className="w-[460px] shrink-0 border-l border-line-subtle bg-surface flex flex-col min-h-0">
            <div className="px-5 py-3.5 border-b border-line-subtle flex items-center justify-between gap-3">
              <div className="min-w-0">
                <div className="text-[13.5px] font-semibold text-ink-primary truncate" title={selectedDiffPath}>
                  {basename(selectedDiffPath)}
                </div>
                <div className="text-[12px] text-ink-muted truncate">{selectedDiffPath}</div>
              </div>
              <button
                type="button"
                onClick={closeDiffPreview}
                className="p-1.5 rounded-lg text-ink-muted hover:text-ink-primary hover:bg-elevated"
              >
                <X size={14} weight="bold" />
              </button>
            </div>

            <div className="flex-1 min-h-0 overflow-auto p-4">
              {previewLoading ? (
                <div className="py-12 text-center text-[13px] text-ink-muted">
                  {t("Reading entries from memory...")}
                </div>
              ) : previewError ? (
                <div className="p-4 rounded-lg border border-red-500/30 text-[13px] text-red-500 break-words">
                  {previewError}
                </div>
              ) : lineDiff ? (
                <div className="font-mono text-[12px] leading-relaxed rounded-lg border border-line-subtle bg-canvas overflow-hidden">
                  {lineDiff.map((ln, idx) => (
                    <div
                      key={idx}
                      className={`px-3 py-0.5 whitespace-pre-wrap break-all ${
                        ln.kind === "add"
                          ? "bg-accent-soft text-accent-fg"
                          : ln.kind === "del"
                            ? "bg-red-500/10 text-red-500"
                            : "text-ink-secondary"
                      }`}
                    >
                      <span className="inline-block w-4 select-none opacity-70">
                        {ln.kind === "add" ? "+" : ln.kind === "del" ? "-" : " "}
                      </span>
                      {ln.text}
                    </div>
                  ))}
                </div>
              ) : (
                <BinaryOrImageDiffSummary left={leftPreview} right={rightPreview} />
              )}
            </div>
          </aside>
        )}
      </div>
    </div>
  );
}

function BinaryOrImageDiffSummary({
  left,
  right,
}: {
  left: EntryPreview | null;
  right: EntryPreview | null;
}) {
  const { t } = useI18n();
  return (
    <div className="space-y-4 text-[13px]">
      {left && (
        <div className="space-y-1.5 pb-3 border-b border-line-subtle">
          <div className="font-semibold text-ink-primary">A ({t("Baseline")})</div>
          <div className="flex items-center gap-3 text-ink-secondary tabular-nums">
            <span>{left.total_size !== null ? formatBytes(left.total_size) : "—"}</span>
            <span className="text-ink-muted">{left.mime_type}</span>
          </div>
          {left.kind === "image" && left.base64_data && (
            <img
              src={`data:${left.mime_type};base64,${left.base64_data}`}
              alt="A preview"
              className="max-h-40 rounded-lg border border-line-subtle object-contain bg-canvas"
            />
          )}
          {left.hex_dump && (
            <pre className="p-2.5 rounded-lg bg-canvas font-mono text-[11px] text-ink-muted overflow-auto max-h-40">
              {left.hex_dump}
            </pre>
          )}
        </div>
      )}

      {right && (
        <div className="space-y-1.5">
          <div className="font-semibold text-ink-primary">B ({t("Target")})</div>
          <div className="flex items-center gap-3 text-ink-secondary tabular-nums">
            <span>{right.total_size !== null ? formatBytes(right.total_size) : "—"}</span>
            <span className="text-ink-muted">{right.mime_type}</span>
          </div>
          {right.kind === "image" && right.base64_data && (
            <img
              src={`data:${right.mime_type};base64,${right.base64_data}`}
              alt="B preview"
              className="max-h-40 rounded-lg border border-line-subtle object-contain bg-canvas"
            />
          )}
          {right.hex_dump && (
            <pre className="p-2.5 rounded-lg bg-canvas font-mono text-[11px] text-ink-muted overflow-auto max-h-40">
              {right.hex_dump}
            </pre>
          )}
        </div>
      )}
    </div>
  );
}
