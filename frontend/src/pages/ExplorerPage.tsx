import { useDeferredValue, useEffect, useMemo, useRef, useState } from "react";
import { open } from "@tauri-apps/plugin-dialog";
import { useVirtualizer } from "@tanstack/react-virtual";
import {
  Aperture,
  ArrowLeft,
  ArrowUp,
  ArrowUpRight,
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
  SquaresFour,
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
import ArchiveIntelligenceDock, {
  classifyCategory,
  type CategoryFilterKey,
} from "../components/explorer/ArchiveIntelligenceDock";
import type { FilenameEncoding } from "../types";

const ENTRY_ROW_HEIGHT = 44;
const FORMAT_PILLS = ["ZIP", "7Z", "TAR.ZST", "TAR.GZ", "TAR.XZ", "TAR.BZ2", "ISO", "WIM", "RAR"];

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
  const [categoryFilter, setCategoryFilter] = useState<CategoryFilterKey>("all");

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
    if (viewMode === "flat" || query.length > 0 || categoryFilter !== "all") {
      const source =
        viewMode === "flat" || query.length > 0
          ? treeIndex.flatNodes
          : treeIndex.byFolder.get(currentFolder) ?? [];
      list = source.filter((item) => {
        if (query && !item.searchKey.includes(query)) return false;
        if (categoryFilter !== "all") {
          if (item.isDir) return false;
          if (classifyCategory(item.name) !== categoryFilter) return false;
        }
        return true;
      });
    } else {
      list = [...(treeIndex.byFolder.get(currentFolder) ?? [])];
    }

    const dirSign = sortDir === "asc" ? 1 : -1;
    list.sort((a, b) => {
      if (a.isDir !== b.isDir) return a.isDir ? -1 : 1;
      if (sortField === "size") return (a.uncompressedSize - b.uncompressedSize) * dirSign;
      if (sortField === "packed") return (a.compressedSize - b.compressedSize) * dirSign;
      if (sortField === "ratio") {
        const ra = a.uncompressedSize > 0 ? a.compressedSize / a.uncompressedSize : 1;
        const rb = b.uncompressedSize > 0 ? b.compressedSize / b.uncompressedSize : 1;
        return (ra - rb) * dirSign;
      }
      return a.name.localeCompare(b.name) * dirSign;
    });
    return list;
  }, [treeIndex, currentFolder, viewMode, deferredSearch, sortField, sortDir, categoryFilter]);

  const showUpRow =
    (viewMode === "tree" || viewMode === "grid") &&
    currentFolder !== "" &&
    deferredSearch.trim() === "" &&
    categoryFilter === "all";

  const rowVirtualizer = useVirtualizer({
    count: viewMode === "tree" || viewMode === "flat" ? rows.length + (showUpRow ? 1 : 0) : 0,
    getScrollElement: () => tableScrollRef.current,
    estimateSize: () => ENTRY_ROW_HEIGHT,
    overscan: 14,
  });

  const allRowPaths = useMemo(() => rows.map((r) => r.fullPath), [rows]);
  const allVisibleSelected =
    allRowPaths.length > 0 && allRowPaths.every((p) => selectedPaths.has(p));

  const runSmartExtract = (selectedOnly: string[] | null) => {
    if (!archivePath) return;
    const targetDir = inspection?.suggested_output_dir ?? dirname(archivePath);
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
      extractOverridePaths ?? (selectedPaths.size > 0 ? Array.from(selectedPaths) : null);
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
      if (viewMode === "flat") setViewMode("tree");
      setSearchQuery("");
      setCategoryFilter("all");
      setCurrentFolder(node.fullPath);
      return;
    }
    setPreviewTargetPath(node.fullPath);
    openPreview(node.fullPath);
  };

  const breadcrumbs = currentFolder ? currentFolder.split("/").filter(Boolean) : [];

  useEffect(() => {
    if (!archivePath || viewMode === "xray" || rows.length === 0) return;

    const onKeyDown = (e: KeyboardEvent) => {
      if (
        needsPassword ||
        extractModalOpen ||
        hashModalOpen ||
        useUIStore.getState().commandPaletteOpen
      ) {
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
          if (viewMode === "tree" || viewMode === "flat") {
            rowVirtualizer.scrollToIndex(nextIdx + (showUpRow ? 1 : 0), { align: "auto" });
          }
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

      if (e.key === "Backspace" && (viewMode === "tree" || viewMode === "grid") && currentFolder) {
        e.preventDefault();
        setCurrentFolder(breadcrumbs.slice(0, -1).join("/"));
      }
    };

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  });

  // ── Welcome Studio Stage (Asymmetric Double-Bezel) ─────────────────
  if (!archivePath) {
    const cpuCount = systemInfo?.cpu_count ?? 8;

    return (
      <div className="flex-1 min-h-0 overflow-auto p-6 lg:p-8 flex items-center justify-center">
        <div className="w-full max-w-6xl grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
          {/* Left Sculptural Drop Vault (Double-Bezel) */}
          <div className="lg:col-span-7 bezel-outer">
            <div className="bezel-inner h-full p-7 lg:p-9 flex flex-col justify-between gap-7 relative overflow-hidden">
              <div
                aria-hidden="true"
                className="pointer-events-none absolute -top-24 -right-24 w-72 h-72 rounded-full opacity-50"
                style={{
                  background: "radial-gradient(circle, var(--accent-soft) 0%, transparent 70%)",
                }}
              />

              <div className="relative space-y-4">
                <h1 className="font-display text-[clamp(2rem,3.3vw,2.85rem)] font-bold leading-[1.06] tracking-[-0.035em] text-ink-primary max-w-[16ch]">
                  {t("Pack, inspect, and verify at native speed.")}
                </h1>
                <p className="text-[14.5px] leading-relaxed text-ink-secondary max-w-[46ch]">
                  {t(
                    "Drop an archive anywhere to inspect without extracting, or open files to build a new archive.",
                  )}
                </p>

                <div className="pt-2 flex flex-wrap items-center gap-3">
                  <button
                    type="button"
                    onClick={() => {
                      playTick();
                      browseArchive();
                    }}
                    className="group inline-flex items-center gap-3 pl-5 pr-2 py-2 rounded-full bg-accent hover:bg-accent-hover text-white text-[13.5px] font-semibold transition-colors duration-150 active:scale-[0.98]"
                  >
                    <FolderOpen size={16} weight="bold" />
                    <span>{t("Open Archive")}</span>
                    <span className="w-7 h-7 rounded-full bg-white/15 flex items-center justify-center transition-transform duration-150 group-hover:translate-x-0.5 group-hover:-translate-y-0.5">
                      <ArrowUpRight size={13} weight="bold" />
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      playTick();
                      setPage("compress");
                    }}
                    className="px-4 py-2 rounded-full bg-elevated hover:bg-hover border border-line-subtle text-[13.5px] font-medium text-ink-primary transition-colors duration-150"
                  >
                    {t("Create Archive")}
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      playTick();
                      setPage("compare");
                    }}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-elevated hover:bg-hover border border-line-subtle text-[13.5px] font-medium text-ink-secondary hover:text-ink-primary transition-colors duration-150"
                  >
                    <GitDiff size={14} />
                    <span>{t("Compare")}</span>
                  </button>
                </div>
              </div>

              {/* Drop Prism Stage */}
              <div
                onClick={browseArchive}
                className="group relative rounded-xl border border-line-subtle bg-canvas/85 px-6 py-4 flex items-center justify-between gap-4 cursor-pointer hover:border-line-strong transition-colors duration-150"
              >
                <ArchivePrismGraphic className="w-60 sm:w-72 h-auto shrink-0" />
                <div className="text-right space-y-1">
                  <div className="text-[13.5px] font-semibold text-ink-primary">
                    {t("Drop or browse an archive")}
                  </div>
                  <div className="text-[12px] text-ink-muted tabular-nums">
                    {cpuCount} {t("logical cores")}, SIMD mmap
                  </div>
                  <div className="text-[12px] font-mono text-accent-fg pt-0.5">Ctrl+O</div>
                </div>
              </div>
            </div>
          </div>

          {/* Right: Recent Archives Interactive Deck + Formats */}
          <div className="lg:col-span-5 flex flex-col gap-5">
            <div className="bezel-outer flex-1 flex flex-col">
              <div className="bezel-inner flex-1 p-5 flex flex-col justify-between gap-4">
                <div>
                  <div className="flex items-center justify-between mb-3">
                    <h2 className="text-[14px] font-semibold text-ink-primary">
                      {t("Recent Archives")}
                    </h2>
                    {recentArchives.length > 0 && (
                      <button
                        type="button"
                        onClick={clearRecentArchives}
                        className="text-[12px] text-ink-muted hover:text-ink-primary transition-colors duration-150"
                      >
                        {t("Clear recent")}
                      </button>
                    )}
                  </div>

                  {recentArchives.length === 0 ? (
                    <div className="py-10 text-center space-y-1.5">
                      <FileArchive size={28} weight="duotone" className="mx-auto text-ink-muted" />
                      <p className="text-[13px] text-ink-muted">{t("No recent archives yet")}</p>
                    </div>
                  ) : (
                    <div className="space-y-2">
                      {recentArchives.slice(0, 6).map((path) => (
                        <div
                          key={path}
                          className="group flex items-center justify-between gap-2.5 p-2.5 rounded-xl bg-canvas/70 hover:bg-elevated border border-line-subtle transition-colors duration-150"
                        >
                          <button
                            type="button"
                            onClick={() => openArchive(path)}
                            className="flex items-center gap-3 min-w-0 flex-1 text-left"
                          >
                            <FileIcon name={basename(path)} isDir={false} size={22} />
                            <div className="min-w-0 flex-1">
                              <div className="text-[13.5px] font-medium text-ink-primary group-hover:text-accent-fg truncate">
                                {basename(path)}
                              </div>
                              <div className="text-[11.5px] text-ink-muted truncate" title={path}>
                                {path}
                              </div>
                            </div>
                          </button>

                          <div className="flex items-center gap-0.5 opacity-0 group-hover:opacity-100 transition-opacity duration-150 shrink-0">
                            <button
                              type="button"
                              onClick={() => {
                                playTick();
                                useCompareStore.getState().setLeftPath(path);
                                setPage("compare");
                              }}
                              title={t("Compare")}
                              className="p-1.5 rounded-lg text-ink-muted hover:text-accent-fg hover:bg-surface"
                            >
                              <GitDiff size={13} />
                            </button>
                            <button
                              type="button"
                              onClick={() => removeRecentArchive(path)}
                              title={t("Remove")}
                              className="p-1.5 rounded-lg text-ink-muted hover:text-red-500 hover:bg-surface"
                            >
                              <X size={13} />
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                {/* Supported Formats Pill Cloud */}
                <div className="pt-3 border-t border-line-subtle space-y-2">
                  <div className="text-[12px] text-ink-muted">{t("Supported formats")}</div>
                  <div className="flex flex-wrap gap-1.5">
                    {FORMAT_PILLS.map((fmt) => (
                      <span
                        key={fmt}
                        className="px-2 py-0.5 rounded-md bg-elevated border border-line-subtle font-mono text-[11px] text-ink-secondary"
                      >
                        {fmt}
                      </span>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    );
  }

  const SortHeader = ({
    field,
    label,
    align = "left",
  }: {
    field: SortField;
    label: string;
    align?: "left" | "right";
  }) => {
    const active = sortField === field;
    return (
      <button
        type="button"
        onClick={() => setSort(field)}
        className={`inline-flex items-center gap-1 font-medium text-[12.5px] transition-colors duration-150 ${
          align === "right" ? "ml-auto" : ""
        } ${active ? "text-ink-primary" : "text-ink-muted hover:text-ink-primary"}`}
      >
        <span>{label}</span>
        {active && (sortDir === "asc" ? <CaretUp size={11} /> : <CaretDown size={11} />)}
      </button>
    );
  };

  // ── Loaded Archive Workspace ───────────────────────────────────────
  return (
    <div className="flex-1 min-h-0 flex flex-col">
      {/* Compact Consolidated Archive Bar */}
      <div className="px-5 py-3 border-b border-line-subtle bg-surface flex flex-wrap items-center justify-between gap-3 shrink-0">
        <div className="flex items-center gap-3 min-w-0 flex-wrap">
          <div className="w-8 h-8 rounded-xl bg-accent-soft text-accent-fg flex items-center justify-center shrink-0">
            <FileArchive size={17} weight="duotone" />
          </div>

          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <h1 className="text-[15px] font-bold font-display text-ink-primary truncate max-w-[260px]">
                {basename(archivePath)}
              </h1>
              {inspection && (
                <span className="px-2 py-0.5 rounded-full bg-elevated border border-line-subtle text-[11px] font-mono text-accent-fg">
                  {formatLabel(inspection.format)}
                </span>
              )}
              {password && <LockKey size={13} className="text-amber-500 shrink-0" />}
            </div>

            {/* Interactive Breadcrumbs inside header */}
            <div className="flex items-center gap-1 text-[12px] text-ink-muted flex-wrap mt-0.5">
              {currentFolder && (
                <button
                  type="button"
                  onClick={() => setCurrentFolder(breadcrumbs.slice(0, -1).join("/"))}
                  title={t("Up")}
                  className="p-0.5 text-ink-secondary hover:text-ink-primary rounded"
                >
                  <ArrowLeft size={12} weight="bold" />
                </button>
              )}
              <button
                type="button"
                onClick={() => setCurrentFolder("")}
                className={`px-1 rounded hover:bg-elevated ${
                  currentFolder === "" ? "font-semibold text-ink-primary" : "text-ink-muted"
                }`}
              >
                /
              </button>
              {breadcrumbs.map((seg, idx) => {
                const target = breadcrumbs.slice(0, idx + 1).join("/");
                const isLast = idx === breadcrumbs.length - 1;
                return (
                  <span key={target} className="inline-flex items-center gap-1">
                    <span>/</span>
                    <button
                      type="button"
                      onClick={() => setCurrentFolder(target)}
                      className={`px-1 rounded hover:bg-elevated truncate max-w-[140px] ${
                        isLast ? "font-semibold text-ink-primary" : "text-ink-secondary"
                      }`}
                    >
                      {seg}
                    </button>
                  </span>
                );
              })}
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* Search Input Pill */}
          <div className="relative">
            <MagnifyingGlass
              size={13}
              className="absolute left-3 top-1/2 -translate-y-1/2 text-ink-muted"
            />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={t("Search entries...")}
              className="w-40 xl:w-48 pl-8 pr-7 py-1.5 rounded-full bg-elevated border border-line-subtle text-[12.5px] text-ink-primary placeholder:text-ink-muted focus:outline-none focus:border-accent"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery("")}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-ink-muted hover:text-ink-primary"
              >
                <X size={11} />
              </button>
            )}
          </div>

          {/* 4-Way View Mode Pill Island */}
          <div className="flex rounded-full border border-line-subtle bg-elevated p-0.5">
            {(
              [
                { mode: "tree", Icon: TreeStructure, title: "Tree View" },
                { mode: "grid", Icon: SquaresFour, title: "Grid View" },
                { mode: "flat", Icon: ListBullets, title: "Flat View" },
                { mode: "xray", Icon: Aperture, title: "X-Ray Sunburst" },
              ] as const
            ).map(({ mode, Icon, title }) => (
              <button
                key={mode}
                type="button"
                onClick={() => {
                  playTick();
                  setViewMode(mode);
                }}
                title={t(title)}
                className={`p-1.5 rounded-full transition-colors duration-150 ${
                  viewMode === mode
                    ? "bg-surface text-accent-fg shadow-sm"
                    : "text-ink-muted hover:text-ink-primary"
                }`}
              >
                <Icon size={14} />
              </button>
            ))}
          </div>

          <select
            value={encoding}
            onChange={(e) => setEncoding(e.target.value as FilenameEncoding)}
            title={t("Filename Encoding")}
            className="px-2.5 py-1.5 rounded-full bg-elevated border border-line-subtle text-[12.5px] text-ink-secondary focus:outline-none focus:border-accent"
          >
            <option value="auto">{t("Auto")}</option>
            <option value="utf8">UTF-8</option>
            <option value="gbk">GBK</option>
            <option value="shift_jis">Shift-JIS</option>
            <option value="euc_kr">EUC-KR</option>
            <option value="windows1251">Win-1251</option>
          </select>

          {inspection?.format !== "wim" && (
            <button
              type="button"
              onClick={() => {
                playTick();
                runSmartExtract(null);
              }}
              disabled={loading || entries.length === 0}
              className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-full bg-accent hover:bg-accent-hover text-white text-[13px] font-semibold disabled:opacity-50 transition-colors duration-150 active:scale-[0.98]"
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
            title={t("Extract Options")}
            className="p-2 rounded-full bg-elevated hover:bg-hover border border-line-subtle text-ink-secondary hover:text-ink-primary disabled:opacity-50 transition-colors duration-150"
          >
            <SlidersHorizontal size={14} />
          </button>

          <button
            type="button"
            onClick={runIntegrityTest}
            disabled={testing || loading}
            title={testing ? t("Testing...") : t("Test Integrity")}
            className="p-2 rounded-full bg-elevated hover:bg-hover border border-line-subtle text-ink-secondary hover:text-ink-primary disabled:opacity-50 transition-colors duration-150"
          >
            <ShieldCheck size={14} className={testing ? "animate-pulse text-accent-fg" : ""} />
          </button>

          <button
            type="button"
            onClick={() => {
              playTick();
              useCompareStore.getState().setLeftPath(archivePath);
              setPage("compare");
            }}
            title={t("Compare")}
            className="p-2 rounded-full bg-elevated hover:bg-hover border border-line-subtle text-ink-secondary hover:text-ink-primary transition-colors duration-150"
          >
            <GitDiff size={14} />
          </button>

          <button
            type="button"
            onClick={() => setHashModalOpen(true)}
            title={t("Checksums")}
            className="p-2 rounded-full bg-elevated hover:bg-hover border border-line-subtle text-ink-secondary hover:text-ink-primary transition-colors duration-150"
          >
            <Fingerprint size={14} />
          </button>

          <button
            type="button"
            onClick={() => {
              setPreviewTargetPath(null);
              closeArchive();
            }}
            title={t("Close Archive")}
            className="p-2 rounded-full text-ink-muted hover:text-ink-primary hover:bg-elevated transition-colors duration-150"
          >
            <X size={14} weight="bold" />
          </button>
        </div>
      </div>

      {/* Integrity Banner */}
      {testReport && (
        <div
          className={`mx-5 mt-3 rounded-xl border px-4 py-2 flex items-center justify-between gap-3 text-[13px] ${
            testReport.entries_failed === 0 && testReport.errors.length === 0
              ? "border-accent/35 bg-accent-soft text-accent-fg"
              : "border-red-500/35 bg-red-500/10 text-red-500"
          }`}
        >
          <div className="flex items-center gap-3 min-w-0 tabular-nums">
            {testReport.entries_failed === 0 && testReport.errors.length === 0 ? (
              <CheckCircle size={15} weight="fill" className="shrink-0" />
            ) : (
              <WarningCircle size={15} weight="fill" className="shrink-0" />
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
            <X size={13} />
          </button>
        </div>
      )}

      {/* Main Spatial Split: Primary Viewport + Persistent Intelligence Dock / Preview Drawer */}
      <div className="flex-1 min-h-0 flex overflow-hidden">
        <div className="flex-1 min-w-0 min-h-0 flex flex-col">
          {loading ? (
            <div className="p-6 space-y-2.5">
              {Array.from({ length: 8 }).map((_, idx) => (
                <div key={idx} className="h-10 rounded-xl bg-elevated animate-pulse" />
              ))}
            </div>
          ) : error ? (
            <div className="p-6 max-w-lg mx-auto mt-10 rounded-2xl border border-red-500/30 bg-canvas text-center space-y-2">
              <WarningCircle size={28} className="mx-auto text-red-500" />
              <p className="text-[13px] text-red-500 break-words">{error}</p>
            </div>
          ) : viewMode === "xray" && treeIndex && !deferredSearch.trim() ? (
            <ArchiveSunburst
              treeIndex={treeIndex}
              currentFolder={currentFolder}
              onDrillDown={(folder) => {
                setSearchQuery("");
                setCategoryFilter("all");
                setCurrentFolder(folder);
              }}
              onPreviewFile={(entryPath) => {
                setPreviewTargetPath(entryPath);
                openPreview(entryPath);
              }}
              onCleanExtract={(keepEntries) => runSmartExtract(keepEntries)}
            />
          ) : rows.length === 0 && !showUpRow ? (
            <div className="p-12 text-center text-[14px] text-ink-muted">
              {searchQuery || categoryFilter !== "all"
                ? t("No entries match your filter")
                : t("Empty folder")}
            </div>
          ) : viewMode === "grid" ? (
            /* Finder / Spacedrive Gallery Tiles View */
            <div className="flex-1 min-h-0 overflow-auto p-5">
              <div className="grid grid-cols-[repeat(auto-fill,minmax(166px,1fr))] gap-3">
                {showUpRow && (
                  <button
                    type="button"
                    onClick={() => setCurrentFolder(breadcrumbs.slice(0, -1).join("/"))}
                    className="rounded-xl border border-line-subtle bg-elevated/55 hover:bg-elevated p-3.5 flex flex-col items-center justify-center gap-2 text-ink-secondary hover:text-ink-primary transition-colors duration-150"
                  >
                    <ArrowUp size={24} />
                    <span className="text-[13px] font-medium">..</span>
                  </button>
                )}

                {rows.map((node) => {
                  const isChecked = selectedPaths.has(node.fullPath);
                  const isFocused = focusedPath === node.fullPath;
                  return (
                    <div
                      key={node.fullPath}
                      onClick={() => setFocusedPath(node.fullPath)}
                      onDoubleClick={() => handlePreviewRow(node)}
                      className={`group relative rounded-xl border p-3.5 flex flex-col justify-between gap-3 cursor-default transition-colors duration-150 ${
                        isChecked
                          ? "border-accent bg-accent-soft"
                          : isFocused
                            ? "border-line-strong bg-elevated shadow-card"
                            : "border-line-subtle bg-canvas/60 hover:bg-elevated hover:border-line-strong"
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <FileIcon name={node.name} isDir={node.isDir} size={32} />
                        <div className="flex items-center gap-1">
                          {!node.isDir && (
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                handlePreviewRow(node);
                              }}
                              title={t("Preview")}
                              className="opacity-0 group-hover:opacity-100 p-1 rounded-md text-ink-muted hover:text-accent-fg hover:bg-surface transition-opacity duration-150"
                            >
                              <Eye size={13} />
                            </button>
                          )}
                          <input
                            type="checkbox"
                            checked={isChecked}
                            onChange={() => toggleSelect(node.fullPath)}
                            onClick={(e) => e.stopPropagation()}
                            className={`rounded transition-opacity duration-150 ${
                              isChecked ? "opacity-100" : "opacity-0 group-hover:opacity-100"
                            }`}
                          />
                        </div>
                      </div>

                      <div className="min-w-0">
                        <div
                          className="text-[13px] font-medium text-ink-primary truncate"
                          title={node.fullPath}
                        >
                          {node.name}
                        </div>
                        <div className="mt-0.5 flex items-center justify-between text-[11.5px] text-ink-muted tabular-nums">
                          <span>{node.hasSize ? formatBytes(node.uncompressedSize) : `${node.fileCount} items`}</span>
                          {node.hasSize && node.compressedSize > 0 && (
                            <span className="text-accent-fg">
                              {formatRatio(node.compressedSize, node.uncompressedSize)}
                            </span>
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          ) : (
            /* Refined Virtualized Table (Hover checkboxes + rounded pill rows) */
            <>
              <div className="grid grid-cols-[40px_minmax(0,1fr)_96px_96px_100px_42px] items-center bg-canvas/55 border-b border-line-subtle text-ink-muted px-5 h-9 shrink-0">
                <div className="flex items-center justify-center">
                  <input
                    type="checkbox"
                    checked={allVisibleSelected}
                    onChange={(e) => selectMultiple(allRowPaths, e.target.checked)}
                    className="rounded opacity-70 hover:opacity-100"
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

              <div ref={tableScrollRef} className="flex-1 min-h-0 overflow-auto py-1.5">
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
                          onClick={() => setCurrentFolder(breadcrumbs.slice(0, -1).join("/"))}
                          style={{
                            position: "absolute",
                            top: 0,
                            left: 0,
                            width: "100%",
                            height: `${vRow.size}px`,
                            transform: `translateY(${vRow.start}px)`,
                          }}
                          className="px-3 flex items-center"
                        >
                          <div className="w-full h-9 rounded-xl px-4 flex items-center gap-2 hover:bg-elevated cursor-pointer text-[13.5px] text-ink-secondary">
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
                        ? Math.min(
                            100,
                            Math.round((node.compressedSize / node.uncompressedSize) * 100),
                          )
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
                        className="px-3 flex items-center"
                      >
                        <div
                          className={`group w-full h-[38px] rounded-xl grid grid-cols-[36px_minmax(0,1fr)_96px_96px_100px_38px] items-center px-2 cursor-default transition-colors duration-100 ${
                            isChecked
                              ? "bg-accent-soft"
                              : isFocused
                                ? "bg-elevated"
                                : "hover:bg-elevated/75"
                          }`}
                        >
                          <div className="flex items-center justify-center">
                            <input
                              type="checkbox"
                              checked={isChecked}
                              onChange={() => toggleSelect(node.fullPath)}
                              onClick={(e) => e.stopPropagation()}
                              className={`rounded transition-opacity duration-150 ${
                                isChecked ? "opacity-100" : "opacity-0 group-hover:opacity-100"
                              }`}
                            />
                          </div>

                          <div className="px-2 min-w-0 flex items-center gap-2.5 text-[13.5px]">
                            <FileIcon name={node.name} isDir={node.isDir} size={18} />
                            <button
                              type="button"
                              onClick={() => {
                                if (node.isDir) {
                                  handlePreviewRow(node);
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
                              <span className="text-[12px] text-ink-muted tabular-nums shrink-0">
                                {node.fileCount}
                              </span>
                            )}
                          </div>

                          <div className="px-2 text-right text-[12.5px] text-ink-secondary tabular-nums truncate">
                            {node.hasSize ? formatBytes(node.uncompressedSize) : "-"}
                          </div>

                          <div className="px-2 text-right text-[12.5px] text-ink-muted tabular-nums truncate">
                            {node.compressedSize > 0 ? formatBytes(node.compressedSize) : "-"}
                          </div>

                          <div className="px-2 flex items-center justify-end gap-2 text-[12.5px] text-ink-muted tabular-nums">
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

                          <div className="flex items-center justify-end">
                            {!node.isDir && (
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  handlePreviewRow(node);
                                }}
                                title={t("Preview")}
                                className="opacity-0 group-hover:opacity-100 p-1.5 rounded-lg text-ink-secondary hover:text-accent-fg hover:bg-surface transition-opacity duration-150"
                              >
                                <Eye size={14} />
                              </button>
                            )}
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </>
          )}
        </div>

        {/* Right Side Dock: Preview Drawer when previewing, Live Intelligence Dock otherwise */}
        {previewTargetPath ? (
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
        ) : (
          treeIndex &&
          viewMode !== "xray" && (
            <ArchiveIntelligenceDock
              treeIndex={treeIndex}
              currentFolder={currentFolder}
              activeCategory={categoryFilter}
              onSelectCategory={setCategoryFilter}
              onDrillDown={(folder) => {
                setSearchQuery("");
                setCategoryFilter("all");
                setCurrentFolder(folder);
              }}
              onPreviewFile={(entryPath) => {
                setPreviewTargetPath(entryPath);
                openPreview(entryPath);
              }}
              onExpandXRay={() => setViewMode("xray")}
              onCleanExtract={(keepEntries) => runSmartExtract(keepEntries)}
            />
          )
        )}
      </div>

      {/* Floating Selection Action Capsule */}
      {selectedPaths.size > 0 && (
        <div className="fixed bottom-11 left-1/2 -translate-x-1/2 z-20">
          <div className="flex items-center gap-3 pl-4 pr-2 py-1.5 rounded-full bg-surface/95 backdrop-blur-xl border border-line-strong shadow-modal text-[13px]">
            <span className="text-ink-primary font-medium tabular-nums">
              {selectedPaths.size} {t("selected")}
            </span>
            <div className="h-4 w-px bg-line-subtle" />
            <button
              type="button"
              onClick={() => runSmartExtract(Array.from(selectedPaths))}
              className="px-3.5 py-1 rounded-full bg-accent hover:bg-accent-hover text-white font-semibold transition-colors duration-150"
            >
              {t("Extract Selected")}
            </button>
            <button
              type="button"
              onClick={clearSelection}
              className="p-1.5 rounded-full text-ink-muted hover:text-ink-primary hover:bg-elevated transition-colors duration-150"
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
