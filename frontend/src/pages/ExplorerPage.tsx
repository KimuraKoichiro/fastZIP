import { useMemo, useState } from "react";
import { open } from "@tauri-apps/plugin-dialog";
import {
  ArrowLeft,
  ArrowUp,
  CaretDown,
  CaretUp,
  CheckCircle,
  ClockCounterClockwise,
  Export,
  Eye,
  FileArchive,
  Fingerprint,
  FolderOpen,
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
import { normalizeArchivePath, type VirtualNode } from "../lib/archiveTree";
import FileIcon from "../components/FileIcon";
import HashModal from "../components/HashModal";
import PasswordPromptModal from "../components/explorer/PasswordPromptModal";
import ExtractModal, { type ExtractDialogConfig } from "../components/explorer/ExtractModal";
import PreviewDrawer from "../components/explorer/PreviewDrawer";
import type { FilenameEncoding } from "../types";

export default function ExplorerPage() {
  const { t } = useI18n();
  const setPage = useUIStore((s) => s.setPage);
  const recentArchives = useUIStore((s) => s.recentArchives);
  const removeRecentArchive = useUIStore((s) => s.removeRecentArchive);
  const clearRecentArchives = useUIStore((s) => s.clearRecentArchives);
  const addToast = useUIStore((s) => s.addToast);
  const addTask = useTaskStore((s) => s.addTask);
  const prefs = useSettingsStore((s) => s.preferences);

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
    const query = searchQuery.trim().toLowerCase();

    let list: VirtualNode[];
    if (viewMode === "flat" || query.length > 0) {
      list = entries.map((entry) => {
        const norm = normalizeArchivePath(entry.path);
        const name = norm.split("/").pop() || norm;
        return {
          name,
          fullPath: norm,
          isDir: entry.is_dir,
          uncompressedSize: entry.uncompressed_size ?? 0,
          compressedSize: entry.compressed_size ?? 0,
          hasSize: entry.uncompressed_size != null,
          fileCount: entry.is_dir ? 0 : 1,
          entry,
        };
      });
      if (query) {
        list = list.filter((item) => item.fullPath.toLowerCase().includes(query));
      }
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
        const rb = b.uncompressedSize > 0 ? b.compressedSize / b.compressedSize : 1;
        return (ra - rb) * dirSign;
      }
      return a.name.localeCompare(b.name, undefined, { numeric: true, sensitivity: "base" }) * dirSign;
    });

    return list;
  }, [treeIndex, entries, viewMode, currentFolder, searchQuery, sortField, sortDir]);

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

  // ── Welcome Hub (no archive loaded) ──────────────────────────────────
  if (!archivePath) {
    return (
      <div className="flex-1 min-h-0 overflow-auto p-6">
        <div className="max-w-4xl mx-auto space-y-6">
          {/* Drop Hero */}
          <div className="rounded-2xl border border-line-subtle bg-surface p-8 shadow-panel flex flex-col md:flex-row items-center justify-between gap-6">
            <div className="space-y-3 max-w-lg">
              <div className="inline-flex items-center gap-2 px-2.5 py-1 rounded-full bg-accent-soft text-accent-fg text-xs font-medium">
                <FileArchive size={14} weight="duotone" />
                <span>Native Rust Archive Engine</span>
              </div>
              <h1 className="text-2xl font-bold tracking-tight text-ink-primary">
                {t("Drop an archive here to explore")}
              </h1>
              <p className="text-sm text-ink-secondary leading-relaxed">
                {t("Drop an archive to inspect & extract, or files to compress")}
              </p>
              <div className="flex flex-wrap gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={browseArchive}
                  className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-accent hover:bg-accent-hover text-white text-xs font-semibold transition-colors active:scale-[0.98]"
                >
                  <FolderOpen size={16} weight="bold" />
                  <span>{t("Open Archive")}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setPage("compress")}
                  className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-elevated hover:bg-hover border border-line-subtle text-ink-primary text-xs font-semibold transition-colors active:scale-[0.98]"
                >
                  <Plus size={16} weight="bold" />
                  <span>{t("Create Archive")}</span>
                </button>
              </div>
            </div>

            <button
              type="button"
              onClick={browseArchive}
              className="w-full md:w-64 h-44 rounded-xl border-2 border-dashed border-line-strong hover:border-accent bg-elevated/60 hover:bg-accent-soft/30 flex flex-col items-center justify-center gap-2 text-ink-secondary hover:text-accent-fg transition-colors cursor-pointer shrink-0"
            >
              <FolderOpen size={32} weight="duotone" />
              <span className="text-xs font-medium">{t("Browse")}...</span>
              <span className="text-[11px] font-mono text-ink-muted">Ctrl+O</span>
            </button>
          </div>

          {/* Supported Formats Strip */}
          <div className="rounded-xl border border-line-subtle bg-surface px-4 py-3 flex flex-wrap items-center gap-2">
            <span className="text-xs font-medium text-ink-secondary mr-1">
              {t("Supported formats")}:
            </span>
            {["ZIP", "7Z", "TAR.ZST", "TAR.GZ", "TAR.XZ", "TAR.BZ2", "TAR.LZ4", "ISO", "WIM", "RAR"].map(
              (fmt) => (
                <span
                  key={fmt}
                  className="px-2 py-0.5 rounded bg-elevated border border-line-subtle font-mono text-[11px] text-ink-secondary"
                >
                  {fmt}
                </span>
              ),
            )}
          </div>

          {/* Recent Archives */}
          <div className="rounded-xl border border-line-subtle bg-surface overflow-hidden">
            <div className="px-4 py-3 border-b border-line-subtle flex items-center justify-between">
              <div className="flex items-center gap-2 text-xs font-semibold text-ink-primary">
                <ClockCounterClockwise size={15} className="text-ink-muted" />
                <span>{t("Recent Archives")}</span>
              </div>
              {recentArchives.length > 0 && (
                <button
                  type="button"
                  onClick={clearRecentArchives}
                  className="text-xs text-ink-muted hover:text-red-500 transition-colors"
                >
                  {t("Clear recent")}
                </button>
              )}
            </div>
            {recentArchives.length === 0 ? (
              <div className="px-4 py-8 text-center text-xs text-ink-muted">
                Open a ZIP, 7Z, TAR, ISO, or RAR file to see quick access history here.
              </div>
            ) : (
              <div className="divide-y divide-line-subtle">
                {recentArchives.map((p) => (
                  <div
                    key={p}
                    className="flex items-center gap-3 px-4 py-2.5 hover:bg-hover transition-colors group"
                  >
                    <FileArchive size={17} weight="duotone" className="text-accent-fg shrink-0" />
                    <button
                      type="button"
                      onClick={() => openArchive(p)}
                      className="flex-1 min-w-0 text-left"
                    >
                      <div className="text-xs font-medium text-ink-primary truncate">
                        {basename(p)}
                      </div>
                      <div className="text-[11px] font-mono text-ink-muted truncate">{p}</div>
                    </button>
                    <button
                      type="button"
                      onClick={() => removeRecentArchive(p)}
                      aria-label="Remove"
                      className="opacity-0 group-hover:opacity-100 p-1 text-ink-muted hover:text-red-500 transition-opacity"
                    >
                      <X size={13} />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    );
  }

  // ── Loaded Archive View ──────────────────────────────────────────────
  const savingsPct =
    treeIndex && treeIndex.totalUncompressed > 0 && treeIndex.totalCompressed > 0
      ? Math.max(
          0,
          Math.round((1 - treeIndex.totalCompressed / treeIndex.totalUncompressed) * 100),
        )
      : null;

  const SortHeader = ({ field, label, align = "left" }: { field: SortField; label: string; align?: "left" | "right" }) => (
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
      <div className="bg-surface border-b border-line-subtle px-4 py-3 space-y-3 shrink-0">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-9 h-9 rounded-lg bg-accent-soft text-accent-fg flex items-center justify-center shrink-0">
              <FileArchive size={20} weight="duotone" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <h2 className="text-sm font-semibold text-ink-primary truncate max-w-[420px]" title={archivePath}>
                  {basename(archivePath)}
                </h2>
                {inspection && (
                  <span className="px-2 py-0.5 rounded bg-elevated border border-line-subtle font-mono text-[10px] font-semibold text-accent-fg">
                    {formatLabel(inspection.format)}
                  </span>
                )}
                {password && (
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-amber-500/15 text-amber-500 text-[10px] font-medium">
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
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-accent hover:bg-accent-hover text-white text-xs font-semibold transition-colors active:scale-[0.98]"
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
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-accent hover:bg-accent-hover text-white text-xs font-semibold disabled:opacity-50 transition-colors active:scale-[0.98]"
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
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-elevated hover:bg-hover border border-line-subtle text-xs font-medium text-ink-primary disabled:opacity-50 transition-colors"
            >
              <SlidersHorizontal size={14} />
              <span>{t("Extract Options")}</span>
            </button>

            <button
              type="button"
              onClick={runIntegrityTest}
              disabled={testing || loading}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-elevated hover:bg-hover border border-line-subtle text-xs font-medium text-ink-primary disabled:opacity-50 transition-colors"
            >
              <ShieldCheck size={14} className={testing ? "animate-pulse text-accent" : ""} />
              <span>{testing ? t("Testing...") : t("Test Integrity")}</span>
            </button>

            <button
              type="button"
              onClick={() => setHashModalOpen(true)}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-elevated hover:bg-hover border border-line-subtle text-xs font-medium text-ink-primary transition-colors"
            >
              <Fingerprint size={14} />
              <span className="hidden lg:inline">{t("Checksums")}</span>
            </button>

            <button
              type="button"
              onClick={browseArchive}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-elevated hover:bg-hover border border-line-subtle text-xs font-medium text-ink-primary transition-colors"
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
              className="p-1.5 rounded-lg text-ink-muted hover:text-ink-primary hover:bg-hover border border-transparent hover:border-line-subtle transition-colors"
            >
              <X size={15} weight="bold" />
            </button>
          </div>
        </div>

        {/* Metrics & Filter Strip */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0 flex-wrap">
            {viewMode === "tree" && !searchQuery && (
              <div className="flex items-center gap-1 text-xs bg-elevated border border-line-subtle rounded-lg px-2 py-1">
                {currentFolder && (
                  <button
                    type="button"
                    onClick={() => {
                      const parts = breadcrumbs.slice(0, -1);
                      setCurrentFolder(parts.join("/"));
                    }}
                    title={t("Up")}
                    className="p-0.5 text-ink-secondary hover:text-ink-primary rounded"
                  >
                    <ArrowLeft size={13} weight="bold" />
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setCurrentFolder("")}
                  className={`px-1 rounded hover:bg-hover ${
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
                      <span className="text-ink-muted">/</span>
                      <button
                        type="button"
                        onClick={() => setCurrentFolder(target)}
                        className={`px-1 rounded hover:bg-hover truncate max-w-[140px] ${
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
                  <strong className="text-ink-secondary font-medium">
                    {formatBytes(treeIndex.totalUncompressed)}
                  </strong>
                </span>
                {savingsPct !== null && (
                  <span>
                    {t("Savings")}:{" "}
                    <strong className="text-emerald-500 font-medium">{savingsPct}%</strong>
                  </span>
                )}
              </div>
            )}
          </div>

          <div className="flex items-center gap-2">
            {/* Encoding switcher */}
            <select
              value={encoding}
              onChange={(e) => setEncoding(e.target.value as FilenameEncoding)}
              title={t("Filename Encoding")}
              className="px-2 py-1 rounded-lg bg-elevated border border-line-subtle text-[11px] text-ink-secondary focus:outline-none focus:border-accent"
            >
              <option value="auto">Encoding: Auto</option>
              <option value="utf8">UTF-8</option>
              <option value="gbk">GBK</option>
              <option value="shift_jis">Shift-JIS</option>
              <option value="euc_kr">EUC-KR</option>
              <option value="windows1251">Win-1251</option>
            </select>

            {/* View mode toggle */}
            <div className="flex rounded-lg border border-line-subtle bg-elevated p-0.5">
              <button
                type="button"
                onClick={() => setViewMode("tree")}
                title={t("Tree View")}
                className={`p-1 rounded-md transition-colors ${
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
                className={`p-1 rounded-md transition-colors ${
                  viewMode === "flat"
                    ? "bg-surface text-accent-fg shadow-sm"
                    : "text-ink-muted hover:text-ink-primary"
                }`}
              >
                <ListBullets size={14} />
              </button>
            </div>

            {/* Search */}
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
                className="w-44 pl-7 pr-6 py-1 rounded-lg bg-elevated border border-line-subtle text-xs text-ink-primary placeholder:text-ink-muted focus:outline-none focus:border-accent"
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
            className={`rounded-lg border px-3 py-2 flex items-center justify-between gap-3 text-xs ${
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
              <span className="text-ink-secondary tabular-nums">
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

      {/* Main Content Split: Entry Table + Preview Drawer */}
      <div className="flex-1 min-h-0 flex overflow-hidden">
        <div className="flex-1 min-w-0 min-h-0 overflow-auto bg-canvas">
          {loading ? (
            <div className="p-4 space-y-2">
              {Array.from({ length: 8 }).map((_, idx) => (
                <div key={idx} className="h-8 rounded-md bg-surface animate-pulse" />
              ))}
            </div>
          ) : error ? (
            <div className="p-6 max-w-lg mx-auto mt-10 rounded-xl border border-red-500/30 bg-surface text-center space-y-2">
              <WarningCircle size={28} className="mx-auto text-red-500" />
              <p className="text-xs text-red-500 break-words">{error}</p>
            </div>
          ) : rows.length === 0 ? (
            <div className="p-12 text-center text-xs text-ink-muted">
              {searchQuery ? t("No entries match your filter") : t("Empty folder")}
            </div>
          ) : (
            <table className="w-full text-xs border-collapse">
              <thead className="sticky top-0 z-10 bg-elevated border-b border-line-subtle text-ink-secondary">
                <tr>
                  <th className="w-9 px-3 py-2 text-center">
                    <input
                      type="checkbox"
                      checked={allVisibleSelected}
                      onChange={(e) => selectMultiple(allRowPaths, e.target.checked)}
                      className="rounded accent-sky-500"
                    />
                  </th>
                  <th className="px-3 py-2 text-left font-medium">
                    <SortHeader field="name" label={t("Name")} />
                  </th>
                  <th className="w-28 px-3 py-2 text-right font-medium">
                    <SortHeader field="size" label={t("Size")} align="right" />
                  </th>
                  <th className="w-28 px-3 py-2 text-right font-medium">
                    <SortHeader field="packed" label={t("Packed")} align="right" />
                  </th>
                  <th className="w-20 px-3 py-2 text-right font-medium hidden md:table-cell">
                    <SortHeader field="ratio" label={t("Ratio")} align="right" />
                  </th>
                  <th className="w-16 px-3 py-2 text-right font-medium" />
                </tr>
              </thead>
              <tbody className="divide-y divide-line-subtle bg-surface">
                {viewMode === "tree" && !searchQuery && currentFolder && (
                  <tr
                    onDoubleClick={() => {
                      const parts = breadcrumbs.slice(0, -1);
                      setCurrentFolder(parts.join("/"));
                    }}
                    onClick={() => {
                      const parts = breadcrumbs.slice(0, -1);
                      setCurrentFolder(parts.join("/"));
                    }}
                    className="hover:bg-hover cursor-pointer text-ink-secondary"
                  >
                    <td className="px-3 py-2" />
                    <td colSpan={5} className="px-3 py-2 font-medium flex items-center gap-2">
                      <ArrowUp size={14} />
                      <span>..</span>
                    </td>
                  </tr>
                )}
                {rows.map((node) => {
                  const isChecked = selectedPaths.has(node.fullPath);
                  const displayName =
                    viewMode === "flat" || searchQuery ? node.fullPath : node.name;
                  return (
                    <tr
                      key={node.fullPath}
                      onDoubleClick={() => handlePreviewRow(node)}
                      className={`group transition-colors cursor-default ${
                        isChecked ? "bg-accent-soft/40" : "hover:bg-hover"
                      }`}
                    >
                      <td className="px-3 py-1.5 text-center">
                        <input
                          type="checkbox"
                          checked={isChecked}
                          onChange={() => toggleSelect(node.fullPath)}
                          className="rounded accent-sky-500"
                        />
                      </td>
                      <td className="px-3 py-1.5">
                        <div className="flex items-center gap-2 min-w-0">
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
                            <span className="text-[10px] text-ink-muted tabular-nums shrink-0">
                              ({node.fileCount})
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="px-3 py-1.5 text-right font-mono text-ink-secondary tabular-nums">
                        {node.hasSize ? formatBytes(node.uncompressedSize) : "-"}
                      </td>
                      <td className="px-3 py-1.5 text-right font-mono text-ink-muted tabular-nums">
                        {node.compressedSize > 0 ? formatBytes(node.compressedSize) : "-"}
                      </td>
                      <td className="px-3 py-1.5 text-right font-mono text-ink-muted tabular-nums hidden md:table-cell">
                        {node.hasSize && node.compressedSize > 0
                          ? formatRatio(node.compressedSize, node.uncompressedSize)
                          : "-"}
                      </td>
                      <td className="px-3 py-1.5 text-right">
                        {!node.isDir && (
                          <button
                            type="button"
                            onClick={() => handlePreviewRow(node)}
                            title={t("Preview")}
                            className="opacity-0 group-hover:opacity-100 p-1 rounded text-ink-secondary hover:text-accent-fg hover:bg-accent-soft transition-all"
                          >
                            <Eye size={14} />
                          </button>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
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
          <span className="text-ink-secondary tabular-nums">
            {selectedPaths.size} item(s) selected
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={clearSelection}
              className="px-2.5 py-1 rounded text-ink-muted hover:text-ink-primary"
            >
              {t("Clear Selection")}
            </button>
            <button
              type="button"
              onClick={() => runSmartExtract(Array.from(selectedPaths))}
              className="px-3 py-1 rounded-md bg-accent hover:bg-accent-hover text-white font-medium"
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
