import { useDeferredValue, useEffect, useMemo, useRef, useState } from "react";
import { open } from "@tauri-apps/plugin-dialog";
import { useVirtualizer } from "@tanstack/react-virtual";
import {
  Aperture,
  ArrowLeft,
  ArrowUp,
  CaretDown,
  CaretUp,
  CheckCircle,
  Export,
  Eye,
  FileArchive,
  Fingerprint,
  FolderOpen,
  GitDiff,
  ListBullets,
  LockKey,
  MagnifyingGlass,
  ShieldCheck,
  SlidersHorizontal,
  TreeStructure,
  WarningCircle,
  X,
} from "@phosphor-icons/react";
import { ArchivePrismGraphic } from "../components/StudioArtwork";
import { useExplorerStore, type SortField } from "../state/explorerStore";
import { useCompareStore } from "../state/compareStore";
import { useUIStore } from "../state/uiStore";
import { useTaskStore } from "../state/taskStore";
import { useSettingsStore } from "../state/settingsStore";
import { useI18n } from "../hooks/useI18n";
import { tauriInvoke } from "../lib/tauri";
import { playTick } from "../lib/tactileSound";
import {
  ARCHIVE_EXTENSIONS,
  basename,
  dirname,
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
import ArchiveSunburst from "../components/explorer/ArchiveSunburst";
import type { FilenameEncoding } from "../types";

const ENTRY_ROW_HEIGHT = 40;
const SUPPORTED_FORMAT_LIST =
  "ZIP, 7Z, TAR.ZST, TAR.GZ, TAR.XZ, TAR.BZ2, TAR.LZ4, ISO, WIM, RAR";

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
  const [focusedPath, setFocusedPath] = useState<string | null>(null);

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

  // Spacebar QuickLook + arrow key navigation inside loaded archive table
  useEffect(() => {
    if (!archivePath || viewMode === "xray" || rows.length === 0) return;

    const onKeyDown = (e: KeyboardEvent) => {
      if (needsPassword || extractModalOpen || hashModalOpen || useUIStore.getState().commandPaletteOpen) {
        return;
      }
      const tag = (document.activeElement?.tagName ?? "").toUpperCase();
      if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;

      if (e.key === "ArrowDown" || e.key === "ArrowUp") {
        e.preventDefault();
        const curIdx = focusedPath ? rows.findIndex((r) => r.fullPath === focusedPath) : -1;
        const delta = e.key === "ArrowDown" ? 1 : -1;
        const nextIdx =
          curIdx < 0
            ? e.key === "ArrowDown"
              ? 0
              : rows.length - 1
            : Math.max(0, Math.min(rows.length - 1, curIdx + delta));
        const nextNode = rows[nextIdx];
        if (nextNode) {
          setFocusedPath(nextNode.fullPath);
          const vOffset = viewMode === "tree" && currentFolder !== "" && !deferredSearch.trim() ? 1 : 0;
          rowVirtualizer.scrollToIndex(nextIdx + vOffset, { align: "auto" });
        }
        return;
      }

      if (e.key === " " && focusedPath) {
        e.preventDefault();
        const node = rows.find((r) => r.fullPath === focusedPath);
        if (!node) return;
        if (node.isDir) {
          handlePreviewRow(node);
        } else if (previewTargetPath === node.fullPath && preview) {
          setPreviewTargetPath(null);
          closePreview();
        } else {
          playTick();
          handlePreviewRow(node);
        }
        return;
      }

      if (e.key === "Enter" && focusedPath) {
        const node = rows.find((r) => r.fullPath === focusedPath);
        if (node) {
          e.preventDefault();
          handlePreviewRow(node);
        }
        return;
      }

      if (e.key === "Backspace" && viewMode === "tree" && currentFolder) {
        e.preventDefault();
        const parts = currentFolder.split("/").filter(Boolean);
        setCurrentFolder(parts.slice(0, -1).join("/"));
      }
    };

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  });

  // ── Welcome Stage (Full-Bleed Editorial Studio Split) ────────────────
  if (!archivePath) {
    const cpuCount = systemInfo?.cpu_count ?? 8;
    const runtimeLine = `${cpuCount} ${t("logical cores")}, ${t("memory-mapped ZIP")}, ${t("zero-copy split volumes")}${systemInfo?.amsi_available ? ", Windows AMSI" : ""}`;

    return (
      <div className="flex-1 min-h-0 overflow-auto bg-surface">
        <div className="min-h-full grid grid-cols-1 lg:grid-cols-12">
          {/* Left Studio Plane: Monumental Type + Sculptural Prism Drop Zone */}
          <section className="lg:col-span-8 flex flex-col justify-between px-10 py-10 lg:px-14 lg:py-12">
            <div className="max-w-xl">
              <h1 className="font-display text-[clamp(2.2rem,3.5vw,3.1rem)] font-bold leading-[1.06] tracking-[-0.035em] text-ink-primary">
                {t("Pack, inspect, and verify at native speed.")}
              </h1>
              <p className="mt-4 text-[15px] leading-relaxed text-ink-secondary max-w-[46ch]">
                {t("Drop an archive anywhere to inspect without extracting, or open files to build a new archive.")}
              </p>

              <div className="mt-7 flex flex-wrap items-center gap-6">
                <button
                  type="button"
                  onClick={browseArchive}
                  className="inline-flex items-center gap-2.5 px-5 py-2.5 rounded-lg bg-accent hover:bg-accent-hover text-white text-[14px] font-semibold transition-colors duration-150 ease-studio active:scale-[0.98]"
                >
                  <FolderOpen size={16} weight="bold" />
                  <span>{t("Open Archive")}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setPage("compress")}
                  className="text-[14px] font-medium text-ink-primary hover:text-accent-fg transition-colors duration-150"
                >
                  {t("Create Archive")}
                </button>
              </div>
            </div>

            {/* Interactive Sculptural Archive Stage */}
            <button
              type="button"
              onClick={browseArchive}
              className="group mt-10 w-full rounded-xl bg-canvas hover:bg-elevated/80 border border-line-subtle hover:border-accent/45 px-7 py-6 flex flex-col sm:flex-row items-center justify-between gap-6 text-left transition-[background-color,border-color] duration-200 ease-studio cursor-pointer"
            >
              <ArchivePrismGraphic className="w-full max-w-[390px] h-auto shrink-0" />
              <div className="sm:text-right space-y-1">
                <div className="text-[14px] font-semibold text-ink-primary">
                  {t("Drop or browse an archive")}
                </div>
                <div className="text-[13px] text-ink-muted tabular-nums">
                  ZIP, 7Z, TAR.ZST, ISO, WIM, RAR
                </div>
                <div className="pt-1 text-[13px] font-medium text-accent-fg">
                  Ctrl+O
                </div>
              </div>
            </button>
          </section>

          {/* Right Editorial Index Rail: Open Hairline Lists, Zero Nested Card Boxes */}
          <aside className="lg:col-span-4 border-t lg:border-t-0 lg:border-l border-line-subtle bg-canvas/60 px-8 py-10 lg:px-10 flex flex-col justify-between gap-8">
            <div className="space-y-4">
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-[16px] font-semibold text-ink-primary">
                  {t("Recent Archives")}
                </h2>
                {recentArchives.length > 0 && (
                  <button
                    type="button"
                    onClick={clearRecentArchives}
                    className="text-[13px] text-ink-muted hover:text-red-500 transition-colors duration-150"
                  >
                    {t("Clear recent")}
                  </button>
                )}
              </div>

              {recentArchives.length === 0 ? (
                <p className="text-[14px] text-ink-secondary leading-relaxed py-4 border-t border-line-subtle">
                  {t("Open a ZIP, 7Z, TAR, ISO, or RAR archive to see history here.")}
                </p>
              ) : (
                <div className="divide-y divide-line-subtle border-t border-line-subtle">
                  {recentArchives.map((p) => (
                    <div
                      key={p}
                      className="flex items-center justify-between gap-3 py-3 group"
                    >
                      <button
                        type="button"
                        onClick={() => openArchive(p)}
                        className="flex-1 min-w-0 text-left"
                      >
                        <div className="text-[14px] font-medium text-ink-primary group-hover:text-accent-fg transition-colors duration-150 truncate">
                          {basename(p)}
                        </div>
                        <div className="text-[13px] text-ink-muted truncate" title={p}>
                          {dirname(p)}
                        </div>
                      </button>
                      <button
                        type="button"
                        onClick={() => removeRecentArchive(p)}
                        aria-label="Remove"
                        className="opacity-0 group-hover:opacity-100 p-1 text-ink-muted hover:text-red-500 transition-opacity duration-150"
                      >
                        <X size={14} />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="pt-6 border-t border-line-subtle space-y-5">
              <div className="space-y-1">
                <div className="text-[13px] font-medium text-ink-secondary">
                  {t("Supported formats")}
                </div>
                <p className="text-[13px] text-ink-primary leading-relaxed">
                  {SUPPORTED_FORMAT_LIST}
                </p>
              </div>
              <div className="space-y-1">
                <div className="text-[13px] font-medium text-ink-secondary">
                  {t("Parallel runtime")}
                </div>
                <p className="text-[13px] text-ink-primary leading-relaxed tabular-nums">
                  {runtimeLine}
                </p>
              </div>
            </div>
          </aside>
        </div>
      </div>
    );
  }

  // ── Loaded Archive View (Editorial Virtualized Inspector) ────────────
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
      className={`inline-flex items-center gap-1 hover:text-ink-primary transition-colors duration-150 ${
        align === "right" ? "justify-end ml-auto" : ""
      }`}
    >
      <span>{label}</span>
      {sortField === field &&
        (sortDir === "asc" ? <CaretUp size={12} weight="bold" /> : <CaretDown size={12} weight="bold" />)}
    </button>
  );

  return (
    <div className="flex-1 min-h-0 flex flex-col overflow-hidden bg-surface">
      {/* Header Toolbar */}
      <div className="border-b border-line-subtle px-6 py-4 space-y-3.5 shrink-0">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3.5 min-w-0">
            <FileArchive size={22} weight="duotone" className="text-accent-fg shrink-0" />
            <div className="min-w-0">
              <div className="flex items-center gap-3 flex-wrap">
                <h2
                  className="font-display text-[19px] font-bold tracking-[-0.02em] text-ink-primary truncate max-w-[400px]"
                  title={archivePath}
                >
                  {basename(archivePath)}
                </h2>
                {inspection && (
                  <span className="text-[13px] font-semibold text-accent-fg">
                    {formatLabel(inspection.format)}
                  </span>
                )}
                {password && (
                  <span className="inline-flex items-center gap-1 text-[13px] font-medium text-amber-600 dark:text-amber-400">
                    <LockKey size={13} weight="fill" />
                    <span>{t("Encrypted")}</span>
                  </span>
                )}
              </div>
              <div className="text-[13px] text-ink-muted truncate" title={archivePath}>
                {archivePath}
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            {selectedPaths.size > 0 ? (
              <button
                type="button"
                onClick={() => runSmartExtract(Array.from(selectedPaths))}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-accent hover:bg-accent-hover text-white text-[13px] font-semibold transition-colors duration-150 active:scale-[0.98]"
              >
                <Export size={15} weight="bold" />
                <span>
                  {t("Extract Selected")} ({selectedPaths.size})
                </span>
              </button>
            ) : (
              <button
                type="button"
                onClick={() => runSmartExtract(null)}
                disabled={loading || entries.length === 0}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-accent hover:bg-accent-hover text-white text-[13px] font-semibold disabled:opacity-50 transition-colors duration-150 active:scale-[0.98]"
              >
                <Export size={15} weight="bold" />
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
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-[13px] font-medium text-ink-secondary hover:text-ink-primary hover:bg-elevated disabled:opacity-50 transition-colors duration-150"
            >
              <SlidersHorizontal size={15} />
              <span>{t("Extract Options")}</span>
            </button>

            <button
              type="button"
              onClick={runIntegrityTest}
              disabled={testing || loading}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-[13px] font-medium text-ink-secondary hover:text-ink-primary hover:bg-elevated disabled:opacity-50 transition-colors duration-150"
            >
              <ShieldCheck size={15} className={testing ? "animate-pulse text-accent" : ""} />
              <span>{testing ? t("Testing...") : t("Test Integrity")}</span>
            </button>

            <button
              type="button"
              onClick={() => {
                playTick();
                useCompareStore.getState().setLeftPath(archivePath);
                setPage("compare");
              }}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-[13px] font-medium text-ink-secondary hover:text-ink-primary hover:bg-elevated transition-colors duration-150"
            >
              <GitDiff size={15} />
              <span className="hidden lg:inline">{t("Compare")}</span>
            </button>

            <button
              type="button"
              onClick={() => setHashModalOpen(true)}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-[13px] font-medium text-ink-secondary hover:text-ink-primary hover:bg-elevated transition-colors duration-150"
            >
              <Fingerprint size={15} />
              <span className="hidden lg:inline">{t("Checksums")}</span>
            </button>

            <button
              type="button"
              onClick={browseArchive}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-[13px] font-medium text-ink-secondary hover:text-ink-primary hover:bg-elevated transition-colors duration-150"
            >
              <FolderOpen size={15} />
              <span className="hidden xl:inline">{t("Open Archive")}</span>
            </button>

            <button
              type="button"
              onClick={() => {
                setPreviewTargetPath(null);
                closeArchive();
              }}
              title={t("Close Archive")}
              className="p-2 rounded-lg text-ink-muted hover:text-ink-primary hover:bg-elevated transition-colors duration-150"
            >
              <X size={15} weight="bold" />
            </button>
          </div>
        </div>

        {/* Breadcrumbs + Stats + View & Filter Controls */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-4 min-w-0 flex-wrap">
            {viewMode === "tree" && !searchQuery && (
              <div className="flex items-center gap-1 text-[13px]">
                {currentFolder && (
                  <button
                    type="button"
                    onClick={() => {
                      const parts = breadcrumbs.slice(0, -1);
                      setCurrentFolder(parts.join("/"));
                    }}
                    title={t("Up")}
                    className="p-1 text-ink-secondary hover:text-ink-primary rounded"
                  >
                    <ArrowLeft size={14} weight="bold" />
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setCurrentFolder("")}
                  className={`px-1.5 py-0.5 rounded hover:bg-elevated ${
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
                        className={`px-1.5 py-0.5 rounded hover:bg-elevated truncate max-w-[140px] ${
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
              <div className="flex items-center gap-4 text-[13px] text-ink-secondary tabular-nums">
                <span>
                  {treeIndex.totalFiles} {t("Files")}
                </span>
                <span>
                  {t("Uncompressed")}: {formatBytes(treeIndex.totalUncompressed)}
                </span>
                {savingsPct !== null && packedPct !== null && (
                  <span className="inline-flex items-center gap-2">
                    <span className="text-accent-fg font-medium">
                      {t("Savings")} {savingsPct}%
                    </span>
                    <span
                      className="hidden sm:inline-block w-16 h-1.5 rounded-full bg-elevated overflow-hidden"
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

          <div className="flex items-center gap-2.5">
            <select
              value={encoding}
              onChange={(e) => setEncoding(e.target.value as FilenameEncoding)}
              title={t("Filename Encoding")}
              className="px-2.5 py-1.5 rounded-lg bg-elevated border border-line-subtle text-[13px] text-ink-secondary focus:outline-none focus:border-accent"
            >
              <option value="auto">{t("Auto")}</option>
              <option value="utf8">UTF-8</option>
              <option value="gbk">GBK</option>
              <option value="shift_jis">Shift-JIS</option>
              <option value="euc_kr">EUC-KR</option>
              <option value="windows1251">Win-1251</option>
            </select>

            <div className="flex rounded-lg border border-line-subtle bg-elevated p-0.5">
              <button
                type="button"
                onClick={() => {
                  playTick();
                  setViewMode("tree");
                }}
                title={t("Tree View")}
                className={`p-1.5 rounded-md transition-colors duration-150 ${
                  viewMode === "tree"
                    ? "bg-surface text-accent-fg shadow-sm"
                    : "text-ink-muted hover:text-ink-primary"
                }`}
              >
                <TreeStructure size={15} />
              </button>
              <button
                type="button"
                onClick={() => {
                  playTick();
                  setViewMode("flat");
                }}
                title={t("Flat View")}
                className={`p-1.5 rounded-md transition-colors duration-150 ${
                  viewMode === "flat"
                    ? "bg-surface text-accent-fg shadow-sm"
                    : "text-ink-muted hover:text-ink-primary"
                }`}
              >
                <ListBullets size={15} />
              </button>
              <button
                type="button"
                onClick={() => {
                  playTick();
                  setViewMode("xray");
                }}
                title={t("X-Ray Sunburst")}
                className={`p-1.5 rounded-md transition-colors duration-150 ${
                  viewMode === "xray"
                    ? "bg-surface text-accent-fg shadow-sm"
                    : "text-ink-muted hover:text-ink-primary"
                }`}
              >
                <Aperture size={15} />
              </button>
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
                placeholder={t("Search entries...")}
                className="w-48 pl-8 pr-7 py-1.5 rounded-lg bg-elevated border border-line-subtle text-[13px] text-ink-primary placeholder:text-ink-muted focus:outline-none focus:border-accent"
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
        </div>

        {/* Integrity test banner */}
        {testReport && (
          <div
            className={`rounded-lg border px-4 py-2.5 flex items-center justify-between gap-3 text-[13px] ${
              testReport.entries_failed === 0 && testReport.errors.length === 0
                ? "border-emerald-500/35 bg-emerald-500/10 text-emerald-700 dark:text-emerald-400"
                : "border-red-500/35 bg-red-500/10 text-red-500"
            }`}
          >
            <div className="flex items-center gap-3 min-w-0 tabular-nums">
              {testReport.entries_failed === 0 && testReport.errors.length === 0 ? (
                <CheckCircle size={16} weight="fill" className="shrink-0" />
              ) : (
                <WarningCircle size={16} weight="fill" className="shrink-0" />
              )}
              <span className="font-semibold">
                {testReport.entries_failed === 0 && testReport.errors.length === 0
                  ? t("Integrity check passed")
                  : t("Integrity check failed")}
              </span>
              <span className="text-ink-secondary">
                {testReport.entries_tested} {t("Entries tested")}
              </span>
              <span className="text-ink-secondary">{formatBytes(testReport.bytes_read)}</span>
              <span className="text-ink-secondary">{formatDuration(testReport.elapsed)}</span>
            </div>
            <button type="button" onClick={clearTestReport} className="text-ink-muted hover:text-ink-primary">
              <X size={14} />
            </button>
          </div>
        )}
      </div>

      {/* Main Content Split: Virtualized Entry Table + Preview Drawer */}
      <div className="flex-1 min-h-0 flex overflow-hidden">
        <div className="flex-1 min-w-0 min-h-0 flex flex-col">
          {loading ? (
            <div className="p-6 space-y-2.5">
              {Array.from({ length: 8 }).map((_, idx) => (
                <div key={idx} className="h-9 rounded-md bg-elevated animate-pulse" />
              ))}
            </div>
          ) : error ? (
            <div className="p-6 max-w-lg mx-auto mt-10 rounded-xl border border-red-500/30 bg-canvas text-center space-y-2">
              <WarningCircle size={28} className="mx-auto text-red-500" />
              <p className="text-[13px] text-red-500 break-words">{error}</p>
            </div>
          ) : viewMode === "xray" && treeIndex && !deferredSearch.trim() ? (
            <ArchiveSunburst
              treeIndex={treeIndex}
              currentFolder={currentFolder}
              onDrillDown={(folder) => {
                setSearchQuery("");
                setCurrentFolder(folder);
              }}
              onPreviewFile={(entryPath) => {
                setPreviewTargetPath(entryPath);
                openPreview(entryPath);
              }}
              onCleanExtract={(keepEntries) => {
                runSmartExtract(keepEntries);
              }}
            />
          ) : rows.length === 0 && !showUpRow ? (
            <div className="p-12 text-center text-[14px] text-ink-muted">
              {searchQuery ? t("No entries match your filter") : t("Empty folder")}
            </div>
          ) : (
            <>
              {/* Header */}
              <div className="grid grid-cols-[40px_minmax(0,1fr)_104px_104px_104px_44px] items-center bg-canvas/70 border-b border-line-subtle text-ink-secondary text-[13px] font-medium px-4 h-9 shrink-0">
                <div className="flex items-center justify-center">
                  <input
                    type="checkbox"
                    checked={allVisibleSelected}
                    onChange={(e) => selectMultiple(allRowPaths, e.target.checked)}
                    className="rounded"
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
                          className="grid grid-cols-[40px_minmax(0,1fr)] items-center px-4 border-b border-line-subtle hover:bg-hover/60 cursor-pointer text-[14px] text-ink-secondary"
                        >
                          <div />
                          <div className="px-2 flex items-center gap-2 font-medium">
                            <ArrowUp size={14} />
                            <span>..</span>
                          </div>
                        </div>
                      );
                    }

                    const dataIdx = showUpRow ? vRow.index - 1 : vRow.index;
                    const node = rows[dataIdx];
                    if (!node) return null;

                    const isChecked = selectedPaths.has(node.fullPath);
                    const isFocused = focusedPath === node.fullPath;
                    const displayName =
                      viewMode === "flat" || deferredSearch.trim() ? node.fullPath : node.name;
                    const ratioNum =
                      node.hasSize && node.uncompressedSize > 0 && node.compressedSize > 0
                        ? Math.min(100, Math.round((node.compressedSize / node.uncompressedSize) * 100))
                        : null;

                    return (
                      <div
                        key={node.fullPath}
                        onClick={() => setFocusedPath(node.fullPath)}
                        onDoubleClick={() => handlePreviewRow(node)}
                        style={{
                          position: "absolute",
                          top: 0,
                          left: 0,
                          width: "100%",
                          height: `${vRow.size}px`,
                          transform: `translateY(${vRow.start}px)`,
                        }}
                        className={`group grid grid-cols-[40px_minmax(0,1fr)_104px_104px_104px_44px] items-center px-4 border-b border-line-subtle transition-colors duration-100 cursor-default ${
                          isChecked
                            ? "bg-accent-soft"
                            : isFocused
                              ? "bg-hover/80"
                              : "hover:bg-hover/60"
                        }`}
                      >
                        <div className="flex items-center justify-center">
                          <input
                            type="checkbox"
                            checked={isChecked}
                            onChange={() => toggleSelect(node.fullPath)}
                            className="rounded"
                          />
                        </div>

                        <div className="px-2 min-w-0 flex items-center gap-2.5 text-[14px]">
                          <FileIcon name={node.name} isDir={node.isDir} size={17} />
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
                            <span className="text-[13px] text-ink-muted tabular-nums shrink-0">
                              {node.fileCount}
                            </span>
                          )}
                        </div>

                        <div className="px-2 text-right text-[13px] text-ink-secondary tabular-nums truncate">
                          {node.hasSize ? formatBytes(node.uncompressedSize) : "-"}
                        </div>

                        <div className="px-2 text-right text-[13px] text-ink-muted tabular-nums truncate">
                          {node.compressedSize > 0 ? formatBytes(node.compressedSize) : "-"}
                        </div>

                        <div className="px-2 flex items-center justify-end gap-2 text-[13px] text-ink-muted tabular-nums">
                          {ratioNum !== null && (
                            <span className="hidden lg:inline-block w-8 h-1 rounded-full bg-elevated overflow-hidden">
                              <span
                                className="block h-full bg-accent rounded-full"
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
                              className="opacity-0 group-hover:opacity-100 p-1.5 rounded-md text-ink-secondary hover:text-accent-fg hover:bg-accent-soft transition-[opacity,color,background-color] duration-150"
                            >
                              <Eye size={15} />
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

      {/* Floating Selection Action Capsule */}
      {selectedPaths.size > 0 && (
        <div className="fixed bottom-11 left-1/2 -translate-x-1/2 z-20">
          <div className="flex items-center gap-3 pl-4 pr-2.5 py-1.5 rounded-xl bg-surface/95 backdrop-blur-md border border-line-strong shadow-modal text-[13px]">
            <span className="text-ink-primary font-medium tabular-nums">
              {selectedPaths.size} {t("selected")}
            </span>
            <div className="h-4 w-px bg-line-subtle" />
            <button
              type="button"
              onClick={() => runSmartExtract(Array.from(selectedPaths))}
              className="px-3.5 py-1 rounded-lg bg-accent hover:bg-accent-hover text-white font-semibold transition-colors duration-150"
            >
              {t("Extract Selected")}
            </button>
            <button
              type="button"
              onClick={clearSelection}
              className="p-1.5 rounded-lg text-ink-muted hover:text-ink-primary hover:bg-elevated transition-colors duration-150"
              title={t("Clear Selection")}
            >
              <X size={13} />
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
