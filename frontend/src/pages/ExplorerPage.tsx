import { useDeferredValue, useMemo, useRef, useState } from "react";
import { open } from "@tauri-apps/plugin-dialog";
import { useVirtualizer } from "@tanstack/react-virtual";
import {
  ArrowLeft,
  ArrowUp,
  CaretDown,
  CaretUp,
  CheckCircle,
  ClockCounterClockwise,
  Cpu,
  Export,
  Eye,
  FileArchive,
  Fingerprint,
  FolderOpen,
  HardDrives,
  ListBullets,
  LockKey,
  MagnifyingGlass,
  Plus,
  ShieldCheck,
  SlidersHorizontal,
  TreeStructure,
  WarningCircle,
  X,
} from "@phosphor-icons/react";
import { useExplorerStore, type SortField } from "../state/explorerStore";
import { useUIStore } from "../state/uiStore";
import { useTaskStore } from "../state/taskStore";
import { useSettingsStore } from "../state/settingsStore";
import { useI18n } from "../hooks/useI18n";
import { tauriInvoke } from "../lib/tauri";
import {
  ARCHIVE_EXTENSIONS,
  basename,
  formatBytes,
  formatDuration,
  formatLabel,
  formatRatio,
} from "../lib/format";
import { type VirtualNode } from "../lib/archiveTree";
import FileIcon from "../components/FileIcon";
import HashModal from "../components/HashModal";
import PasswordPromptModal from "../components/explorer/PasswordPromptModal";
import ExtractModal, { type ExtractDialogConfig } from "../components/explorer/ExtractModal";
import PreviewDrawer from "../components/explorer/PreviewDrawer";
import type { FilenameEncoding } from "../types";

const ENTRY_ROW_HEIGHT = 36;
const SUPPORTED_FORMAT_TAGS = [
  "ZIP",
  "7Z",
  "TAR.ZST",
  "TAR.GZ",
  "TAR.XZ",
  "TAR.BZ2",
  "TAR.LZ4",
  "ISO",
  "WIM",
  "RAR",
];

export default function ExplorerPage() {
  const { t } = useI18n();
  const setPage = useUIStore((s) => s.setPage);
  const recentArchives = useUIStore((s) => s.recentArchives);
  const removeRecentArchive = useUIStore((s) => s.removeRecentArchive);
  const clearRecentArchives = useUIStore((s) => s.clearRecentArchives);
  const addToast = useUIStore((s) => s.addToast);
  const addTask = useTaskStore((s) => s.addTask);
  const prefs = useSettingsStore((s) => s.preferences);
  const systemInfo = useSettingsStore((s) => s.systemInfo);

  const {
    archivePath,
    inspection,
    entries,
    treeIndex,
    encoding,
    password,
    needsPassword,
    passwordError,
    currentFolder,
    viewMode,
    selectedPaths,
    searchQuery,
    sortField,
    sortDir,
    loading,
    error,
    testReport,
    testing,
    preview,
    previewLoading,
    previewError,
    openArchive,
    closeArchive,
    setEncoding,
    submitPassword,
    dismissPasswordPrompt,
    setCurrentFolder,
    setViewMode,
    setSearchQuery,
    setSort,
    toggleSelect,
    selectMultiple,
    clearSelection,
    runIntegrityTest,
    clearTestReport,
    openPreview,
    closePreview,
  } = useExplorerStore();

  const [extractModalOpen, setExtractModalOpen] = useState(false);
  const [extractOverridePaths, setExtractOverridePaths] = useState<string[] | null>(null);
  const [hashModalOpen, setHashModalOpen] = useState(false);
  const [previewTargetPath, setPreviewTargetPath] = useState<string | null>(null);

  const deferredSearch = useDeferredValue(searchQuery);
  const tableScrollRef = useRef<HTMLDivElement>(null);

  const browseArchive = async () => {
    const selected = await open({
      multiple: false,
      filters: [{ name: "Archives", extensions: ARCHIVE_EXTENSIONS }],
    });
    if (typeof selected === "string" && selected) {
      await openArchive(selected);
    }
  };

  const rows = useMemo<VirtualNode[]>(() => {
    if (!treeIndex) return [];
    const query = deferredSearch.trim().toLowerCase();

    let list: VirtualNode[];
    if (viewMode === "flat" || query.length > 0) {
      list = query
        ? treeIndex.flatNodes.filter((item) => item.searchKey.includes(query))
        : [...treeIndex.flatNodes];
    } else {
      list = [...(treeIndex.byFolder.get(currentFolder) ?? [])];
    }

    const dirSign = sortDir === "asc" ? 1 : -1;
    list.sort((a, b) => {
      if (a.isDir !== b.isDir) return a.isDir ? -1 : 1;
      if (sortField === "size") {
        return (a.uncompressedSize - b.uncompressedSize) * dirSign;
      }
      if (sortField === "packed") {
        return (a.compressedSize - b.compressedSize) * dirSign;
      }
      if (sortField === "ratio") {
        const ra = a.uncompressedSize > 0 ? a.compressedSize / a.uncompressedSize : 1;
        const rb = b.uncompressedSize > 0 ? b.compressedSize / b.uncompressedSize : 1;
        return (ra - rb) * dirSign;
      }
      return a.name.localeCompare(b.name, undefined, { numeric: true, sensitivity: "base" }) * dirSign;
    });

    return list;
  }, [treeIndex, viewMode, currentFolder, deferredSearch, sortField, sortDir]);

  const showUpRow = viewMode === "tree" && !deferredSearch.trim() && Boolean(currentFolder);
  const virtualCount = rows.length + (showUpRow ? 1 : 0);

  const rowVirtualizer = useVirtualizer({
    count: virtualCount,
    getScrollElement: () => tableScrollRef.current,
    estimateSize: () => ENTRY_ROW_HEIGHT,
    overscan: 16,
  });

  const allRowPaths = useMemo(() => rows.map((r) => r.fullPath), [rows]);
  const allVisibleSelected =
    allRowPaths.length > 0 && allRowPaths.every((p) => selectedPaths.has(p));

  const runSmartExtract = async (selectedOnly: string[] | null) => {
    if (!archivePath) return;
    let targetDir = inspection?.suggested_output_dir ?? "";
    if (prefs.smart_extract) {
      targetDir = await tauriInvoke<string>("get_suggested_output_dir", {
        path: archivePath,
        password: password || null,
        encoding,
        keepPaths: true,
      }).catch(() => targetDir);
    }

    const label =
      selectedOnly && selectedOnly.length > 0
        ? `${basename(archivePath)} (${selectedOnly.length})`
        : basename(archivePath);
    const taskId = addTask("extract", label, archivePath, targetDir);

    tauriInvoke("start_extract", {
      request: {
        path: archivePath,
        output_dir: targetDir || null,
        overwrite_mode: prefs.default_overwrite,
        keep_paths: true,
        password: password || null,
        filename_encoding: encoding,
        scan_files: prefs.default_scan_files,
        selected_entries: selectedOnly,
        smart_extract: prefs.smart_extract,
        known_total_bytes:
          selectedOnly && selectedOnly.length > 0 ? null : (treeIndex?.totalUncompressed ?? null),
      },
      taskId,
    }).catch((err) => addToast(String(err), "error"));

    addToast(`Extracting ${label}...`, "info");
  };

  const handleModalExtract = (config: ExtractDialogConfig) => {
    setExtractModalOpen(false);
    const chosen =
      extractOverridePaths ??
      (selectedPaths.size > 0 ? Array.from(selectedPaths) : null);
    setExtractOverridePaths(null);

    const label =
      chosen && chosen.length > 0
        ? `${basename(archivePath)} (${chosen.length})`
        : basename(archivePath);
    const taskId = addTask("extract", label, archivePath, config.outputDir);

    tauriInvoke("start_extract", {
      request: {
        path: archivePath,
        output_dir: config.outputDir,
        overwrite_mode: config.overwriteMode,
        keep_paths: config.keepPaths,
        password: config.password || null,
        filename_encoding: config.encoding,
        scan_files: config.scanFiles,
        selected_entries: chosen,
        smart_extract: config.smartExtract,
        known_total_bytes:
          chosen && chosen.length > 0 ? null : (treeIndex?.totalUncompressed ?? null),
      },
      taskId,
    }).catch((err) => addToast(String(err), "error"));

    addToast(`Extracting ${label}...`, "info");
  };

  const handlePreviewRow = (node: VirtualNode) => {
    if (node.isDir) {
      setViewMode("tree");
      setSearchQuery("");
      setCurrentFolder(node.fullPath);
      return;
    }
    setPreviewTargetPath(node.fullPath);
    openPreview(node.fullPath);
  };

  const breadcrumbs = currentFolder ? currentFolder.split("/").filter(Boolean) : [];

  // ── Welcome Stage (Asymmetric Precision Instrument Workbench) ────────
  if (!archivePath) {
    const cpuCount = systemInfo?.cpu_count ?? 8;
    return (
      <div className="flex-1 min-h-0 overflow-auto p-6">
        <div className="max-w-5xl mx-auto space-y-5">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
            {/* Left 7 Cols: Machined Drop Stage with Registration Brackets */}
            <section className="lg:col-span-7 relative rounded-lg border border-line-subtle bg-surface stage-dot-grid panel-machined p-7 flex flex-col justify-between min-h-[360px]">
              <span className="pointer-events-none absolute top-3 left-3 w-3.5 h-3.5 border-t-2 border-l-2 border-accent/70" />
              <span className="pointer-events-none absolute top-3 right-3 w-3.5 h-3.5 border-t-2 border-r-2 border-accent/70" />
              <span className="pointer-events-none absolute bottom-3 left-3 w-3.5 h-3.5 border-b-2 border-l-2 border-accent/70" />
              <span className="pointer-events-none absolute bottom-3 right-3 w-3.5 h-3.5 border-b-2 border-r-2 border-accent/70" />

              <div className="space-y-3.5">
                <div className="inline-flex items-center gap-2 px-2 py-0.5 rounded-sm bg-accent-soft border border-accent/25 text-accent-fg font-mono text-[10px] font-semibold uppercase tracking-wider">
                  <span className="w-1.5 h-1.5 rounded-full bg-accent" />
                  <span>{t("Native Parallel Engine")}</span>
                </div>

                <h1 className="font-display text-2xl sm:text-[28px] font-bold tracking-tight text-ink-primary leading-tight">
                  {t("Drop an archive here to explore")}
                </h1>

                <p className="text-xs sm:text-[13px] text-ink-secondary leading-relaxed max-w-xl">
                  {t("Drop an archive to inspect & extract, or files to compress")}
                </p>
              </div>

              <div className="mt-6 space-y-4">
                <div className="flex flex-wrap items-center gap-2.5">
                  <button
                    type="button"
                    onClick={browseArchive}
                    className="inline-flex items-center gap-2 px-4 py-2 rounded-md bg-accent hover:bg-accent-hover text-white text-xs font-semibold transition-colors active:scale-[0.98]"
                  >
                    <FolderOpen size={15} weight="bold" />
                    <span>{t("Open Archive")}</span>
                    <kbd className="ml-1 font-mono text-[10px] px-1 py-px rounded-sm bg-black/20 text-white/90">
                      Ctrl+O
                    </kbd>
                  </button>
                  <button
                    type="button"
                    onClick={() => setPage("compress")}
                    className="inline-flex items-center gap-2 px-4 py-2 rounded-md bg-elevated hover:bg-hover border border-line-strong text-ink-primary text-xs font-semibold transition-colors active:scale-[0.98]"
                  >
                    <Plus size={15} weight="bold" />
                    <span>{t("Create Archive")}</span>
                    <kbd className="ml-1 font-mono text-[10px] px-1 py-px rounded-sm bg-surface border border-line-subtle text-ink-muted">
                      Ctrl+N
                    </kbd>
                  </button>
                </div>

                <button
                  type="button"
                  onClick={browseArchive}
                  className="w-full py-5 px-4 rounded-md border border-dashed border-line-strong hover:border-accent bg-surface/85 hover:bg-accent-soft/20 flex items-center justify-between gap-3 text-ink-secondary hover:text-ink-primary transition-colors cursor-pointer"
                >
                  <span className="inline-flex items-center gap-2.5 text-xs font-medium">
                    <FileArchive size={18} weight="duotone" className="text-accent-fg shrink-0" />
                    <span>{t("Browse")} ZIP / 7Z / TAR.ZST / ISO / WIM / RAR...</span>
                  </span>
                  <span className="font-mono text-[11px] text-ink-muted shrink-0">
                    {cpuCount}T READY
                  </span>
                </button>
              </div>
            </section>

            {/* Right 5 Cols: Engine Telemetry + Recent Archives */}
            <aside className="lg:col-span-5 flex flex-col gap-4">
              {/* Engine Telemetry Card */}
              <div className="rounded-lg border border-line-subtle bg-surface p-4 panel-machined space-y-3">
                <div className="flex items-center justify-between border-b border-line-subtle pb-2.5">
                  <div className="flex items-center gap-2">
                    <Cpu size={15} weight="duotone" className="text-accent-fg" />
                    <span className="text-xs font-semibold uppercase tracking-wider text-ink-primary">
                      {t("Engine Telemetry")}
                    </span>
                  </div>
                  <span className="font-mono text-[10px] px-1.5 py-0.5 rounded-sm bg-elevated border border-line-subtle text-ink-secondary tabular-nums">
                    v{systemInfo?.version ?? "0.3.0"}
                  </span>
                </div>

                <div className="grid grid-cols-2 gap-2.5 text-xs">
                  <div className="rounded-md bg-elevated border border-line-subtle p-2.5">
                    <div className="text-[10px] uppercase tracking-wider text-ink-muted">
                      {t("Worker Threads")}
                    </div>
                    <div className="mt-0.5 font-mono text-sm font-bold text-ink-primary tabular-nums">
                      {cpuCount} {t("Logical Cores")}
                    </div>
                  </div>
                  <div className="rounded-md bg-elevated border border-line-subtle p-2.5">
                    <div className="text-[10px] uppercase tracking-wider text-ink-muted">
                      {t("ZIP Pipeline")}
                    </div>
                    <div className="mt-0.5 font-mono text-xs font-semibold text-ink-primary">
                      mmap · libdeflate SIMD
                    </div>
                  </div>
                  <div className="rounded-md bg-elevated border border-line-subtle p-2.5">
                    <div className="text-[10px] uppercase tracking-wider text-ink-muted">
                      {t("Split Volumes")}
                    </div>
                    <div className="mt-0.5 font-mono text-xs font-semibold text-ink-primary">
                      {t("Zero-Copy Split")}
                    </div>
                  </div>
                  <div className="rounded-md bg-elevated border border-line-subtle p-2.5">
                    <div className="text-[10px] uppercase tracking-wider text-ink-muted">
                      {t("Security & Hash")}
                    </div>
                    <div className="mt-0.5 font-mono text-xs font-semibold text-ink-primary">
                      {systemInfo?.amsi_available ? "BLAKE3 · AMSI" : "BLAKE3-Rayon"}
                    </div>
                  </div>
                </div>
              </div>

              {/* Recent Archives Card */}
              <div className="flex-1 rounded-lg border border-line-subtle bg-surface overflow-hidden panel-machined flex flex-col">
                <div className="px-4 py-2.5 border-b border-line-subtle flex items-center justify-between shrink-0">
                  <div className="flex items-center gap-2 text-xs font-semibold text-ink-primary">
                    <ClockCounterClockwise size={14} className="text-ink-muted" />
                    <span>{t("Recent Archives")}</span>
                  </div>
                  {recentArchives.length > 0 && (
                    <button
                      type="button"
                      onClick={clearRecentArchives}
                      className="text-[11px] text-ink-muted hover:text-red-500 transition-colors"
                    >
                      {t("Clear recent")}
                    </button>
                  )}
                </div>

                {recentArchives.length === 0 ? (
                  <div className="flex-1 px-4 py-7 flex flex-col items-center justify-center text-center gap-2 text-xs text-ink-muted">
                    <HardDrives size={20} weight="duotone" className="opacity-60" />
                    <span>
                      {t("Open a ZIP, 7Z, TAR, ISO, or RAR archive to see history here.")}
                    </span>
                  </div>
                ) : (
                  <div className="divide-y divide-line-subtle overflow-y-auto max-h-[200px]">
                    {recentArchives.map((p) => (
                      <div
                        key={p}
                        className="flex items-center gap-2.5 px-4 py-2 hover:bg-hover transition-colors group"
                      >
                        <FileArchive size={16} weight="duotone" className="text-accent-fg shrink-0" />
                        <button
                          type="button"
                          onClick={() => openArchive(p)}
                          className="flex-1 min-w-0 text-left"
                        >
                          <div className="text-xs font-medium text-ink-primary truncate">
                            {basename(p)}
                          </div>
                          <div className="text-[10px] font-mono text-ink-muted truncate">{p}</div>
                        </button>
                        <button
                          type="button"
                          onClick={() => removeRecentArchive(p)}
                          aria-label="Remove"
                          className="opacity-0 group-hover:opacity-100 p-1 text-ink-muted hover:text-red-500 transition-opacity"
                        >
                          <X size={12} />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </aside>
          </div>

          {/* Supported Formats Telemetry Strip */}
          <div className="rounded-lg border border-line-subtle bg-surface px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 panel-machined">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-ink-muted">
              {t("Supported formats")}
            </span>
            <div className="flex flex-wrap items-center gap-1.5">
              {SUPPORTED_FORMAT_TAGS.map((fmt) => (
                <span
                  key={fmt}
                  className="px-2 py-0.5 rounded-sm bg-elevated border border-line-subtle font-mono text-[11px] text-ink-secondary"
                >
                  {fmt}
                </span>
              ))}
            </div>
          </div>
        </div>
      </div>
    );
  }

  // ── Loaded Archive View (Virtualized Precision Inspector) ────────────
  const savingsPct =
    treeIndex && treeIndex.totalUncompressed > 0 && treeIndex.totalCompressed > 0
      ? Math.max(
          0,
          Math.min(100, Math.round((1 - treeIndex.totalCompressed / treeIndex.totalUncompressed) * 100)),
        )
      : null;

  const packedPct = savingsPct !== null ? Math.max(4, 100 - savingsPct) : null;

  const SortHeader = ({
    field,
    label,
    align = "left",
  }: {
    field: SortField;
    label: string;
    align?: "left" | "right";
  }) => (
    <button
      type="button"
      onClick={() => setSort(field)}
      className={`inline-flex items-center gap-1 hover:text-ink-primary transition-colors ${
        align === "right" ? "justify-end ml-auto" : ""
      }`}
    >
      <span>{label}</span>
      {sortField === field &&
        (sortDir === "asc" ? <CaretUp size={11} weight="bold" /> : <CaretDown size={11} weight="bold" />)}
    </button>
  );

  return (
    <div className="flex-1 min-h-0 flex flex-col overflow-hidden">
      {/* Archive Summary + Action Toolbar */}
      <div className="bg-surface border-b border-line-subtle px-4 py-2.5 space-y-2.5 shrink-0">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-8 h-8 rounded-md bg-accent-soft border border-accent/25 text-accent-fg flex items-center justify-center shrink-0">
              <FileArchive size={18} weight="duotone" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <h2
                  className="font-display text-sm font-bold text-ink-primary truncate max-w-[380px]"
                  title={archivePath}
                >
                  {basename(archivePath)}
                </h2>
                {inspection && (
                  <span className="px-1.5 py-0.5 rounded-sm bg-elevated border border-line-subtle font-mono text-[10px] font-semibold text-accent-fg">
                    {formatLabel(inspection.format)}
                  </span>
                )}
                {password && (
                  <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-sm bg-amber-500/15 text-amber-500 text-[10px] font-medium">
                    <LockKey size={11} weight="fill" />
                    <span>{t("Encrypted")}</span>
                  </span>
                )}
              </div>
              <div className="text-[11px] text-ink-muted truncate font-mono" title={archivePath}>
                {archivePath}
              </div>
            </div>
          </div>

          {/* Primary Actions */}
          <div className="flex flex-wrap items-center gap-1.5">
            {selectedPaths.size > 0 ? (
              <button
                type="button"
                onClick={() => runSmartExtract(Array.from(selectedPaths))}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-accent hover:bg-accent-hover text-white text-xs font-semibold transition-colors active:scale-[0.98]"
              >
                <Export size={14} weight="bold" />
                <span>
                  {t("Extract Selected")} ({selectedPaths.size})
                </span>
              </button>
            ) : (
              <button
                type="button"
                onClick={() => runSmartExtract(null)}
                disabled={loading || entries.length === 0}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-accent hover:bg-accent-hover text-white text-xs font-semibold disabled:opacity-50 transition-colors active:scale-[0.98]"
              >
                <Export size={14} weight="bold" />
                <span>{t("Smart Extract")}</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => {
                setExtractOverridePaths(null);
                setExtractModalOpen(true);
              }}
              disabled={loading || entries.length === 0}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md bg-elevated hover:bg-hover border border-line-subtle text-xs font-medium text-ink-primary disabled:opacity-50 transition-colors"
            >
              <SlidersHorizontal size={14} />
              <span>{t("Extract Options")}</span>
            </button>

            <button
              type="button"
              onClick={runIntegrityTest}
              disabled={testing || loading}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md bg-elevated hover:bg-hover border border-line-subtle text-xs font-medium text-ink-primary disabled:opacity-50 transition-colors"
            >
              <ShieldCheck size={14} className={testing ? "animate-pulse text-accent" : ""} />
              <span>{testing ? t("Testing...") : t("Test Integrity")}</span>
            </button>

            <button
              type="button"
              onClick={() => setHashModalOpen(true)}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md bg-elevated hover:bg-hover border border-line-subtle text-xs font-medium text-ink-primary transition-colors"
            >
              <Fingerprint size={14} />
              <span className="hidden lg:inline">{t("Checksums")}</span>
            </button>

            <button
              type="button"
              onClick={browseArchive}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md bg-elevated hover:bg-hover border border-line-subtle text-xs font-medium text-ink-primary transition-colors"
            >
              <FolderOpen size={14} />
              <span className="hidden xl:inline">{t("Open Archive")}</span>
            </button>

            <button
              type="button"
              onClick={() => {
                setPreviewTargetPath(null);
                closeArchive();
              }}
              title={t("Close Archive")}
              className="p-1.5 rounded-md text-ink-muted hover:text-ink-primary hover:bg-hover border border-transparent hover:border-line-subtle transition-colors"
            >
              <X size={15} weight="bold" />
            </button>
          </div>
        </div>

        {/* Metrics + Savings Visual Bar & Filter Controls */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0 flex-wrap">
            {viewMode === "tree" && !searchQuery && (
              <div className="flex items-center gap-1 text-xs bg-elevated border border-line-subtle rounded-md px-2 py-1">
                {currentFolder && (
                  <button
                    type="button"
                    onClick={() => {
                      const parts = breadcrumbs.slice(0, -1);
                      setCurrentFolder(parts.join("/"));
                    }}
                    title={t("Up")}
                    className="p-0.5 text-ink-secondary hover:text-ink-primary rounded-sm"
                  >
                    <ArrowLeft size={13} weight="bold" />
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setCurrentFolder("")}
                  className={`px-1 rounded-sm hover:bg-hover font-mono ${
                    currentFolder === "" ? "font-semibold text-ink-primary" : "text-ink-secondary"
                  }`}
                >
                  /
                </button>
                {breadcrumbs.map((seg, idx) => {
                  const target = breadcrumbs.slice(0, idx + 1).join("/");
                  const isLast = idx === breadcrumbs.length - 1;
                  return (
                    <span key={target} className="inline-flex items-center gap-1">
                      <span className="text-ink-muted font-mono">/</span>
                      <button
                        type="button"
                        onClick={() => setCurrentFolder(target)}
                        className={`px-1 rounded-sm hover:bg-hover truncate max-w-[140px] ${
                          isLast ? "font-semibold text-ink-primary" : "text-ink-secondary"
                        }`}
                      >
                        {seg}
                      </button>
                    </span>
                  );
                })}
              </div>
            )}

            {treeIndex && (
              <div className="flex items-center gap-3 text-[11px] text-ink-muted tabular-nums px-1">
                <span>
                  {treeIndex.totalFiles} {t("Files")} · {treeIndex.totalDirs} {t("Folders")}
                </span>
                <span>
                  {t("Uncompressed")}:{" "}
                  <strong className="font-mono text-ink-secondary font-medium">
                    {formatBytes(treeIndex.totalUncompressed)}
                  </strong>
                </span>
                {savingsPct !== null && packedPct !== null && (
                  <span className="inline-flex items-center gap-2">
                    <span>
                      {t("Savings")}:{" "}
                      <strong className="font-mono text-emerald-500 font-semibold">
                        {savingsPct}%
                      </strong>
                    </span>
                    <span
                      className="hidden sm:inline-block w-16 h-1.5 rounded-full bg-elevated border border-line-subtle overflow-hidden"
                      title={`${t("Packed")}: ${formatBytes(treeIndex.totalCompressed)}`}
                    >
                      <span
                        className="block h-full bg-accent rounded-full"
                        style={{ width: `${packedPct}%` }}
                      />
                    </span>
                  </span>
                )}
              </div>
            )}
          </div>

          <div className="flex items-center gap-2">
            <select
              value={encoding}
              onChange={(e) => setEncoding(e.target.value as FilenameEncoding)}
              title={t("Filename Encoding")}
              className="px-2 py-1 rounded-md bg-elevated border border-line-subtle text-[11px] text-ink-secondary focus:outline-none focus:border-accent"
            >
              <option value="auto">{t("Auto")}</option>
              <option value="utf8">UTF-8</option>
              <option value="gbk">GBK</option>
              <option value="shift_jis">Shift-JIS</option>
              <option value="euc_kr">EUC-KR</option>
              <option value="windows1251">Win-1251</option>
            </select>

            <div className="flex rounded-md border border-line-subtle bg-elevated p-0.5">
              <button
                type="button"
                onClick={() => setViewMode("tree")}
                title={t("Tree View")}
                className={`p-1 rounded-sm transition-colors ${
                  viewMode === "tree"
                    ? "bg-surface text-accent-fg shadow-sm"
                    : "text-ink-muted hover:text-ink-primary"
                }`}
              >
                <TreeStructure size={14} />
              </button>
              <button
                type="button"
                onClick={() => setViewMode("flat")}
                title={t("Flat View")}
                className={`p-1 rounded-sm transition-colors ${
                  viewMode === "flat"
                    ? "bg-surface text-accent-fg shadow-sm"
                    : "text-ink-muted hover:text-ink-primary"
                }`}
              >
                <ListBullets size={14} />
              </button>
            </div>

            <div className="relative">
              <MagnifyingGlass
                size={13}
                className="absolute left-2.5 top-1/2 -translate-y-1/2 text-ink-muted"
              />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder={t("Search entries...")}
                className="w-44 pl-7 pr-6 py-1 rounded-md bg-elevated border border-line-subtle text-xs text-ink-primary placeholder:text-ink-muted focus:outline-none focus:border-accent"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery("")}
                  className="absolute right-2 top-1/2 -translate-y-1/2 text-ink-muted hover:text-ink-primary"
                >
                  <X size={11} />
                </button>
              )}
            </div>
          </div>
        </div>

        {/* Integrity test banner */}
        {testReport && (
          <div
            className={`rounded-md border px-3 py-2 flex items-center justify-between gap-3 text-xs ${
              testReport.entries_failed === 0 && testReport.errors.length === 0
                ? "border-emerald-500/40 bg-emerald-500/10 text-emerald-500"
                : "border-red-500/40 bg-red-500/10 text-red-500"
            }`}
          >
            <div className="flex items-center gap-2 min-w-0">
              {testReport.entries_failed === 0 && testReport.errors.length === 0 ? (
                <CheckCircle size={16} weight="fill" className="shrink-0" />
              ) : (
                <WarningCircle size={16} weight="fill" className="shrink-0" />
              )}
              <span className="font-medium">
                {testReport.entries_failed === 0 && testReport.errors.length === 0
                  ? t("Integrity check passed")
                  : t("Integrity check failed")}
              </span>
              <span className="text-ink-secondary font-mono tabular-nums">
                · {testReport.entries_tested} {t("Entries tested")} ·{" "}
                {formatBytes(testReport.bytes_read)} · {formatDuration(testReport.elapsed)}
              </span>
            </div>
            <button type="button" onClick={clearTestReport} className="text-ink-muted hover:text-ink-primary">
              <X size={14} />
            </button>
          </div>
        )}
      </div>

      {/* Main Content Split: Virtualized Entry Grid + Preview Drawer */}
      <div className="flex-1 min-h-0 flex overflow-hidden">
        <div className="flex-1 min-w-0 min-h-0 flex flex-col bg-canvas">
          {loading ? (
            <div className="p-4 space-y-2">
              {Array.from({ length: 8 }).map((_, idx) => (
                <div key={idx} className="h-8 rounded-md bg-surface animate-pulse" />
              ))}
            </div>
          ) : error ? (
            <div className="p-6 max-w-lg mx-auto mt-10 rounded-lg border border-red-500/30 bg-surface text-center space-y-2">
              <WarningCircle size={28} className="mx-auto text-red-500" />
              <p className="text-xs text-red-500 break-words">{error}</p>
            </div>
          ) : rows.length === 0 && !showUpRow ? (
            <div className="p-12 text-center text-xs text-ink-muted">
              {searchQuery ? t("No entries match your filter") : t("Empty folder")}
            </div>
          ) : (
            <>
              {/* Sticky Fixed Header Row */}
              <div className="grid grid-cols-[36px_minmax(0,1fr)_96px_96px_96px_44px] items-center bg-elevated border-b border-line-subtle text-ink-secondary text-[11px] font-medium px-2 h-8 shrink-0">
                <div className="flex items-center justify-center">
                  <input
                    type="checkbox"
                    checked={allVisibleSelected}
                    onChange={(e) => selectMultiple(allRowPaths, e.target.checked)}
                    className="rounded-sm"
                  />
                </div>
                <div className="px-2">
                  <SortHeader field="name" label={t("Name")} />
                </div>
                <div className="px-2 text-right">
                  <SortHeader field="size" label={t("Size")} align="right" />
                </div>
                <div className="px-2 text-right">
                  <SortHeader field="packed" label={t("Packed")} align="right" />
                </div>
                <div className="px-2 text-right">
                  <SortHeader field="ratio" label={t("Ratio")} align="right" />
                </div>
                <div />
              </div>

              {/* Virtualized Scroll Viewport */}
              <div ref={tableScrollRef} className="flex-1 min-h-0 overflow-auto bg-surface">
                <div
                  style={{
                    height: `${rowVirtualizer.getTotalSize()}px`,
                    width: "100%",
                    position: "relative",
                  }}
                >
                  {rowVirtualizer.getVirtualItems().map((vRow) => {
                    if (showUpRow && vRow.index === 0) {
                      return (
                        <div
                          key="__up__"
                          onClick={() => {
                            const parts = breadcrumbs.slice(0, -1);
                            setCurrentFolder(parts.join("/"));
                          }}
                          style={{
                            position: "absolute",
                            top: 0,
                            left: 0,
                            width: "100%",
                            height: `${vRow.size}px`,
                            transform: `translateY(${vRow.start}px)`,
                          }}
                          className="grid grid-cols-[36px_minmax(0,1fr)] items-center px-2 border-b border-line-subtle hover:bg-hover cursor-pointer text-xs text-ink-secondary"
                        >
                          <div />
                          <div className="px-2 flex items-center gap-2 font-mono font-medium">
                            <ArrowUp size={13} />
                            <span>..</span>
                          </div>
                        </div>
                      );
                    }

                    const dataIdx = showUpRow ? vRow.index - 1 : vRow.index;
                    const node = rows[dataIdx];
                    if (!node) return null;

                    const isChecked = selectedPaths.has(node.fullPath);
                    const displayName =
                      viewMode === "flat" || deferredSearch.trim() ? node.fullPath : node.name;
                    const ratioNum =
                      node.hasSize && node.uncompressedSize > 0 && node.compressedSize > 0
                        ? Math.min(100, Math.round((node.compressedSize / node.uncompressedSize) * 100))
                        : null;

                    return (
                      <div
                        key={node.fullPath}
                        onDoubleClick={() => handlePreviewRow(node)}
                        style={{
                          position: "absolute",
                          top: 0,
                          left: 0,
                          width: "100%",
                          height: `${vRow.size}px`,
                          transform: `translateY(${vRow.start}px)`,
                        }}
                        className={`group grid grid-cols-[36px_minmax(0,1fr)_96px_96px_96px_44px] items-center px-2 border-b border-line-subtle text-xs transition-colors cursor-default ${
                          isChecked ? "bg-accent-soft/45" : "hover:bg-hover"
                        }`}
                      >
                        <div className="flex items-center justify-center">
                          <input
                            type="checkbox"
                            checked={isChecked}
                            onChange={() => toggleSelect(node.fullPath)}
                            className="rounded-sm"
                          />
                        </div>

                        <div className="px-2 min-w-0 flex items-center gap-2">
                          <FileIcon name={node.name} isDir={node.isDir} size={15} />
                          <button
                            type="button"
                            onClick={() => {
                              if (node.isDir) {
                                setViewMode("tree");
                                setSearchQuery("");
                                setCurrentFolder(node.fullPath);
                              }
                            }}
                            className={`truncate text-left ${
                              node.isDir
                                ? "font-medium text-ink-primary hover:text-accent-fg cursor-pointer"
                                : "text-ink-primary"
                            }`}
                            title={node.fullPath}
                          >
                            {displayName}
                          </button>
                          {node.isDir && node.fileCount > 0 && (
                            <span className="text-[10px] font-mono text-ink-muted tabular-nums shrink-0">
                              ({node.fileCount})
                            </span>
                          )}
                        </div>

                        <div className="px-2 text-right font-mono text-ink-secondary tabular-nums truncate">
                          {node.hasSize ? formatBytes(node.uncompressedSize) : "-"}
                        </div>

                        <div className="px-2 text-right font-mono text-ink-muted tabular-nums truncate">
                          {node.compressedSize > 0 ? formatBytes(node.compressedSize) : "-"}
                        </div>

                        <div className="px-2 flex items-center justify-end gap-1.5 font-mono text-[11px] text-ink-muted tabular-nums">
                          {ratioNum !== null && (
                            <span className="hidden lg:inline-block w-8 h-1 rounded-full bg-elevated overflow-hidden">
                              <span
                                className="block h-full bg-accent/80 rounded-full"
                                style={{ width: `${Math.max(6, ratioNum)}%` }}
                              />
                            </span>
                          )}
                          <span>
                            {node.hasSize && node.compressedSize > 0
                              ? formatRatio(node.compressedSize, node.uncompressedSize)
                              : "-"}
                          </span>
                        </div>

                        <div className="flex items-center justify-end pr-1">
                          {!node.isDir && (
                            <button
                              type="button"
                              onClick={() => handlePreviewRow(node)}
                              title={t("Preview")}
                              className="opacity-0 group-hover:opacity-100 p-1 rounded-sm text-ink-secondary hover:text-accent-fg hover:bg-accent-soft transition-all"
                            >
                              <Eye size={14} />
                            </button>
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

        <PreviewDrawer
          entryPath={previewTargetPath}
          preview={preview}
          loading={previewLoading}
          error={previewError}
          onExtractOne={(entryPath) => {
            setExtractOverridePaths([entryPath]);
            setExtractModalOpen(true);
          }}
          onClose={() => {
            setPreviewTargetPath(null);
            closePreview();
          }}
        />
      </div>

      {/* Selected bar */}
      {selectedPaths.size > 0 && (
        <div className="bg-surface border-t border-line-subtle px-4 py-2 flex items-center justify-between text-xs shrink-0">
          <span className="font-mono text-ink-secondary tabular-nums">
            {selectedPaths.size} item(s) selected
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={clearSelection}
              className="px-2.5 py-1 rounded-md text-ink-muted hover:text-ink-primary"
            >
              {t("Clear Selection")}
            </button>
            <button
              type="button"
              onClick={() => runSmartExtract(Array.from(selectedPaths))}
              className="px-3 py-1 rounded-md bg-accent hover:bg-accent-hover text-white font-semibold"
            >
              {t("Extract Selected")}
            </button>
          </div>
        </div>
      )}

      {needsPassword && (
        <PasswordPromptModal
          archivePath={archivePath}
          error={passwordError}
          onSubmit={submitPassword}
          onCancel={dismissPasswordPrompt}
        />
      )}

      {extractModalOpen && (
        <ExtractModal
          archivePath={archivePath}
          suggestedOutputDir={inspection?.suggested_output_dir ?? ""}
          initialPassword={password}
          initialEncoding={encoding}
          selectedCount={extractOverridePaths?.length ?? selectedPaths.size}
          onExtract={handleModalExtract}
          onClose={() => {
            setExtractModalOpen(false);
            setExtractOverridePaths(null);
          }}
        />
      )}

      {hashModalOpen && (
        <HashModal filePath={archivePath} onClose={() => setHashModalOpen(false)} />
      )}
    </div>
  );
}
