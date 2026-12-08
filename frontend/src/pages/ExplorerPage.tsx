import { useDeferredValue, useEffect, useMemo, useRef, useState } from "react";
import { open } from "@tauri-apps/plugin-dialog";
import {
  ArrowLeft,
  ArrowUp,
  Broom,
  CaretDown,
  CaretUp,
  CheckCircle,
  DotsThree,
  Export,
  Eye,
  FileArchive,
  Fingerprint,
  FolderOpen,
  ListBullets,
  LockKey,
  MagnifyingGlass,
  ShieldCheck,
  SlidersHorizontal,
  TreeStructure,
  WarningCircle,
  X,
} from "@phosphor-icons/react";
import { useVirtualizer } from "@tanstack/react-virtual";
import { useExplorerStore, type SortField } from "../state/explorerStore";
import { useCompressStore } from "../state/compressStore";
import { useUIStore } from "../state/uiStore";
import { useTaskStore } from "../state/taskStore";
import { useSettingsStore } from "../state/settingsStore";
import { useI18n } from "../hooks/useI18n";
import { tauriInvoke } from "../lib/tauri";
import {
  ARCHIVE_EXTENSIONS,
  basename,
  dirname,
  formatBytes,
  formatDuration,
  formatRatio,
} from "../lib/format";
import { type VirtualNode } from "../lib/archiveTree";
import FileIcon from "../components/FileIcon";
import HashModal from "../components/HashModal";
import PasswordPromptModal from "../components/explorer/PasswordPromptModal";
import ExtractModal, { type ExtractDialogConfig } from "../components/explorer/ExtractModal";
import PreviewDrawer from "../components/explorer/PreviewDrawer";
import type { FilenameEncoding } from "../types";

const ENTRY_ROW_HEIGHT = 34;

function isOsJunkPath(fullPath: string): boolean {
  const lower = fullPath.toLowerCase();
  const base = lower.split("/").pop() ?? "";
  return (
    lower.startsWith("__macosx/") ||
    lower.includes("/__macosx/") ||
    base === ".ds_store" ||
    base === "thumbs.db" ||
    base === "desktop.ini"
  );
}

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
  const [focusedPath, setFocusedPath] = useState<string | null>(null);
  const [moreMenuOpen, setMoreMenuOpen] = useState(false);

  const deferredSearch = useDeferredValue(searchQuery);
  const tableScrollRef = useRef<HTMLDivElement>(null);
  const moreMenuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!moreMenuOpen) return;
    const onPointerDown = (e: MouseEvent) => {
      if (moreMenuRef.current && !moreMenuRef.current.contains(e.target as Node)) {
        setMoreMenuOpen(false);
      }
    };
    window.addEventListener("mousedown", onPointerDown);
    return () => window.removeEventListener("mousedown", onPointerDown);
  }, [moreMenuOpen]);

  const browseArchive = async () => {
    const selected = await open({
      multiple: false,
      filters: [{ name: "Archives", extensions: ARCHIVE_EXTENSIONS }],
    });
    if (typeof selected === "string" && selected) {
      await openArchive(selected);
    }
  };

  const selectFilesToPack = async () => {
    const selected = await open({ multiple: true });
    if (Array.isArray(selected) && selected.length > 0) {
      await useCompressStore.getState().addPaths(selected as string[]);
      setPage("compress");
    } else if (typeof selected === "string" && selected) {
      await useCompressStore.getState().addPaths([selected]);
      setPage("compress");
    } else {
      setPage("compress");
    }
  };

  const rows = useMemo<VirtualNode[]>(() => {
    if (!treeIndex) return [];
    const query = deferredSearch.trim().toLowerCase();

    let list: VirtualNode[];
    if (viewMode === "flat" || query.length > 0) {
      const source = treeIndex.flatNodes;
      list = query ? source.filter((item) => item.searchKey.includes(query)) : [...source];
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
  }, [treeIndex, currentFolder, viewMode, deferredSearch, sortField, sortDir]);

  const { junkCount, cleanFilePaths } = useMemo(() => {
    if (!treeIndex) return { junkCount: 0, cleanFilePaths: [] as string[] };
    let junk = 0;
    const clean: string[] = [];
    for (const node of treeIndex.flatNodes) {
      if (node.isDir) continue;
      if (isOsJunkPath(node.fullPath)) junk += 1;
      else clean.push(node.fullPath);
    }
    return { junkCount: junk, cleanFilePaths: clean };
  }, [treeIndex]);

  const showUpRow =
    viewMode === "tree" && currentFolder !== "" && deferredSearch.trim() === "";

  const rowVirtualizer = useVirtualizer({
    count: rows.length + (showUpRow ? 1 : 0),
    getScrollElement: () => tableScrollRef.current,
    estimateSize: () => ENTRY_ROW_HEIGHT,
    overscan: 16,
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
  };

  const handlePreviewOrOpen = (node: VirtualNode) => {
    if (node.isDir) {
      if (viewMode === "flat") setViewMode("tree");
      setSearchQuery("");
      setCurrentFolder(node.fullPath);
      return;
    }
    setPreviewTargetPath(node.fullPath);
    openPreview(node.fullPath);
  };

  const breadcrumbs = currentFolder ? currentFolder.split("/").filter(Boolean) : [];

  useEffect(() => {
    if (!archivePath || rows.length === 0) return;

    const onKeyDown = (e: KeyboardEvent) => {
      if (
        needsPassword ||
        extractModalOpen ||
        hashModalOpen ||
        useUIStore.getState().commandPaletteOpen ||
        useUIStore.getState().settingsOpen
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
          rowVirtualizer.scrollToIndex(nextIdx + (showUpRow ? 1 : 0), { align: "auto" });
          if (previewTargetPath && !nextNode.isDir) {
            setPreviewTargetPath(nextNode.fullPath);
            openPreview(nextNode.fullPath);
          }
        }
        return;
      }

      if (e.key === " " && focusedPath) {
        e.preventDefault();
        const node = rows.find((r) => r.fullPath === focusedPath);
        if (!node) return;
        if (node.isDir) {
          handlePreviewOrOpen(node);
        } else if (previewTargetPath === node.fullPath && preview) {
          setPreviewTargetPath(null);
          closePreview();
        } else {
          handlePreviewOrOpen(node);
        }
        return;
      }

      if (e.key === "Enter" && focusedPath) {
        const node = rows.find((r) => r.fullPath === focusedPath);
        if (node) {
          e.preventDefault();
          handlePreviewOrOpen(node);
        }
        return;
      }

      if (e.key === "Backspace" && viewMode === "tree" && currentFolder) {
        e.preventDefault();
        setCurrentFolder(breadcrumbs.slice(0, -1).join("/"));
      }
    };

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  });

  // ── Calm Empty State ───────────────────────────────────────────────
  if (!archivePath) {
    return (
      <div className="flex-1 min-h-0 overflow-auto flex items-center justify-center p-6">
        <div className="w-full max-w-md space-y-5">
          <div
            onClick={browseArchive}
            className="rounded-xl border border-dashed border-line-strong bg-subtle/60 hover:border-accent/60 hover:bg-subtle transition-colors duration-150 px-6 py-8 text-center cursor-pointer space-y-4"
          >
            <div className="w-11 h-11 rounded-lg bg-accent-soft text-accent-fg flex items-center justify-center mx-auto">
              <FileArchive size={24} weight="duotone" />
            </div>

            <div className="space-y-1">
              <h1 className="text-[15.5px] font-semibold text-ink-primary">
                {t("Drop an archive to browse, or files to pack")}
              </h1>
              <p className="text-[12px] text-ink-muted">
                ZIP · 7Z · TAR.ZST · TAR.GZ · TAR.XZ · RAR · ISO · WIM
              </p>
            </div>

            <div
              className="pt-1 flex items-center justify-center gap-2.5"
              onClick={(e) => e.stopPropagation()}
            >
              <button
                type="button"
                onClick={browseArchive}
                className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-lg bg-accent hover:bg-accent-hover text-white text-[13px] font-medium transition-colors duration-100"
              >
                <FolderOpen size={15} weight="bold" />
                <span>{t("Open Archive")}</span>
              </button>
              <button
                type="button"
                onClick={selectFilesToPack}
                className="px-3.5 py-1.5 rounded-lg bg-base hover:bg-hover border border-line-subtle text-[13px] font-medium text-ink-primary transition-colors duration-100"
              >
                {t("Select Files to Pack")}
              </button>
            </div>
          </div>

          {recentArchives.length > 0 && (
            <div className="space-y-2">
              <div className="flex items-center justify-between px-1">
                <h2 className="text-[12px] font-medium text-ink-muted">
                  {t("Recent Archives")}
                </h2>
                <button
                  type="button"
                  onClick={clearRecentArchives}
                  className="text-[11.5px] text-ink-muted hover:text-ink-primary transition-colors duration-100"
                >
                  {t("Clear recent")}
                </button>
              </div>

              <div className="rounded-xl border border-line-subtle bg-base divide-y divide-line-subtle overflow-hidden">
                {recentArchives.slice(0, 5).map((path) => (
                  <div
                    key={path}
                    className="group h-9 px-3 flex items-center justify-between gap-2.5 hover:bg-hover/65 transition-colors duration-100"
                  >
                    <button
                      type="button"
                      onClick={() => openArchive(path)}
                      className="flex items-center gap-2.5 min-w-0 flex-1 text-left"
                    >
                      <FileIcon name={basename(path)} isDir={false} size={16} />
                      <span className="text-[12.5px] font-medium text-ink-primary group-hover:text-accent-fg truncate">
                        {basename(path)}
                      </span>
                      <span
                        className="text-[11.5px] text-ink-muted truncate flex-1 font-mono"
                        title={path}
                      >
                        {dirname(path)}
                      </span>
                    </button>
                    <button
                      type="button"
                      onClick={() => removeRecentArchive(path)}
                      title={t("Remove")}
                      aria-label={t("Remove")}
                      className="opacity-0 group-hover:opacity-100 p-1 rounded text-ink-muted hover:text-red-500 transition-opacity duration-100"
                    >
                      <X size={12} />
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}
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
        className={`inline-flex items-center gap-1 font-medium text-[11.5px] transition-colors duration-100 ${
          align === "right" ? "ml-auto" : ""
        } ${active ? "text-ink-primary" : "text-ink-muted hover:text-ink-primary"}`}
      >
        <span>{label}</span>
        {active && (sortDir === "asc" ? <CaretUp size={10} /> : <CaretDown size={10} />)}
      </button>
    );
  };

  // ── Loaded Archive Workspace ───────────────────────────────────────
  return (
    <div className="flex-1 min-h-0 flex flex-col">
      {/* Compact Single-Row Archive Toolbar */}
      <div className="h-11 px-3.5 border-b border-line-subtle bg-chrome/50 flex items-center justify-between gap-2 shrink-0">
        {/* Left: Breadcrumbs */}
        <div className="min-w-0 flex items-center gap-1 text-[12.5px] overflow-x-auto no-scrollbar">
          {currentFolder && viewMode === "tree" && (
            <button
              type="button"
              onClick={() => setCurrentFolder(breadcrumbs.slice(0, -1).join("/"))}
              title={t("Up")}
              className="p-1 rounded-md text-ink-secondary hover:text-ink-primary hover:bg-hover shrink-0"
            >
              <ArrowLeft size={13} weight="bold" />
            </button>
          )}
          <button
            type="button"
            onClick={() => setCurrentFolder("")}
            className={`px-1.5 py-0.5 rounded hover:bg-hover shrink-0 ${
              currentFolder === "" ? "font-semibold text-ink-primary" : "text-ink-muted"
            }`}
          >
            /
          </button>
          {breadcrumbs.map((seg, idx) => {
            const target = breadcrumbs.slice(0, idx + 1).join("/");
            const isLast = idx === breadcrumbs.length - 1;
            return (
              <span key={target} className="inline-flex items-center gap-1 shrink-0">
                <span className="text-ink-muted">/</span>
                <button
                  type="button"
                  onClick={() => setCurrentFolder(target)}
                  className={`px-1.5 py-0.5 rounded hover:bg-hover truncate max-w-[140px] ${
                    isLast ? "font-semibold text-ink-primary" : "text-ink-secondary"
                  }`}
                >
                  {seg}
                </button>
              </span>
            );
          })}
          {password && <LockKey size={13} className="text-amber-500 ml-1 shrink-0" />}
        </div>

        {/* Right: Search, View, Encoding, Extract, More */}
        <div className="flex items-center gap-1.5 shrink-0">
          <div className="relative">
            <MagnifyingGlass
              size={12}
              className="absolute left-2.5 top-1/2 -translate-y-1/2 text-ink-muted pointer-events-none"
            />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={t("Search entries...")}
              className="w-32 focus:w-44 transition-[width] duration-150 h-7 pl-7 pr-6 rounded-md bg-base border border-line-subtle text-[12px] text-ink-primary placeholder:text-ink-muted focus:outline-none focus:border-accent"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery("")}
                className="absolute right-1.5 top-1/2 -translate-y-1/2 text-ink-muted hover:text-ink-primary"
              >
                <X size={11} />
              </button>
            )}
          </div>

          <div className="flex items-center h-7 rounded-md border border-line-subtle bg-hover/70 p-0.5">
            {(
              [
                { mode: "tree", Icon: TreeStructure, title: "Tree View" },
                { mode: "flat", Icon: ListBullets, title: "Flat View" },
              ] as const
            ).map(({ mode, Icon, title }) => (
              <button
                key={mode}
                type="button"
                onClick={() => setViewMode(mode)}
                title={t(title)}
                className={`h-6 w-6 rounded flex items-center justify-center transition-colors duration-100 ${
                  viewMode === mode
                    ? "bg-base text-ink-primary shadow-xs"
                    : "text-ink-muted hover:text-ink-primary"
                }`}
              >
                <Icon size={13} />
              </button>
            ))}
          </div>

          <select
            value={encoding}
            onChange={(e) => setEncoding(e.target.value as FilenameEncoding)}
            title={t("Filename Encoding")}
            className="h-7 px-2 rounded-md bg-base border border-line-subtle text-[12px] text-ink-secondary focus:outline-none focus:border-accent"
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
              onClick={() => runSmartExtract(null)}
              disabled={loading || entries.length === 0}
              className="h-7 inline-flex items-center gap-1.5 px-3 rounded-md bg-accent hover:bg-accent-hover text-white text-[12px] font-medium disabled:opacity-50 transition-colors duration-100"
            >
              <Export size={13} weight="bold" />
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
            className="h-7 w-7 rounded-md bg-base hover:bg-hover border border-line-subtle text-ink-secondary hover:text-ink-primary inline-flex items-center justify-center disabled:opacity-50 transition-colors duration-100"
          >
            <SlidersHorizontal size={13} />
          </button>

          <div ref={moreMenuRef} className="relative">
            <button
              type="button"
              onClick={() => setMoreMenuOpen((v) => !v)}
              title={t("More Actions")}
              aria-label={t("More Actions")}
              className="h-7 w-7 rounded-md bg-base hover:bg-hover border border-line-subtle text-ink-secondary hover:text-ink-primary inline-flex items-center justify-center transition-colors duration-100"
            >
              <DotsThree size={16} weight="bold" />
            </button>

            {moreMenuOpen && (
              <div className="absolute right-0 top-full mt-1.5 w-52 rounded-lg bg-base border border-line-strong shadow-popover py-1 z-30 text-[12.5px]">
                <button
                  type="button"
                  disabled={testing || loading}
                  onClick={() => {
                    setMoreMenuOpen(false);
                    runIntegrityTest();
                  }}
                  className="w-full px-3 py-1.5 flex items-center gap-2 text-left text-ink-primary hover:bg-hover disabled:opacity-50"
                >
                  <ShieldCheck size={14} className="text-ink-secondary" />
                  <span>{testing ? t("Testing...") : t("Test Integrity")}</span>
                </button>

                {junkCount > 0 && cleanFilePaths.length > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      setMoreMenuOpen(false);
                      runSmartExtract(cleanFilePaths);
                    }}
                    className="w-full px-3 py-1.5 flex items-center justify-between gap-2 text-left text-ink-primary hover:bg-hover"
                  >
                    <span className="inline-flex items-center gap-2">
                      <Broom size={14} className="text-amber-500" />
                      <span>{t("Clean Extract (Skip Junk)")}</span>
                    </span>
                    <span className="text-[11px] font-mono text-ink-muted tabular-nums">
                      -{junkCount}
                    </span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => {
                    setMoreMenuOpen(false);
                    setHashModalOpen(true);
                  }}
                  className="w-full px-3 py-1.5 flex items-center gap-2 text-left text-ink-primary hover:bg-hover"
                >
                  <Fingerprint size={14} className="text-ink-secondary" />
                  <span>{t("Checksums")}</span>
                </button>

                <div className="my-1 h-px bg-line-subtle" />

                <button
                  type="button"
                  onClick={() => {
                    setMoreMenuOpen(false);
                    setPreviewTargetPath(null);
                    closeArchive();
                  }}
                  className="w-full px-3 py-1.5 flex items-center gap-2 text-left text-ink-secondary hover:text-ink-primary hover:bg-hover"
                >
                  <X size={14} />
                  <span>{t("Close Archive")}</span>
                </button>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Integrity Banner */}
      {testReport && (
        <div
          className={`px-4 py-1.5 border-b border-line-subtle flex items-center justify-between gap-3 text-[12px] ${
            testReport.entries_failed === 0 && testReport.errors.length === 0
              ? "bg-emerald-500/10 text-emerald-700 dark:text-emerald-300"
              : "bg-red-500/10 text-red-600 dark:text-red-400"
          }`}
        >
          <div className="flex items-center gap-3 min-w-0 tabular-nums">
            {testReport.entries_failed === 0 && testReport.errors.length === 0 ? (
              <CheckCircle size={14} weight="fill" className="shrink-0" />
            ) : (
              <WarningCircle size={14} weight="fill" className="shrink-0" />
            )}
            <span className="font-medium">
              {testReport.entries_failed === 0 && testReport.errors.length === 0
                ? t("Integrity check passed")
                : t("Integrity check failed")}
            </span>
            <span className="opacity-80">
              {testReport.entries_tested} {t("Entries tested")}
            </span>
            <span className="opacity-80">{formatBytes(testReport.bytes_read)}</span>
            <span className="opacity-80">{formatDuration(testReport.elapsed)}</span>
          </div>
          <button type="button" onClick={clearTestReport} className="opacity-70 hover:opacity-100">
            <X size={12} />
          </button>
        </div>
      )}

      {/* Main Content Split: File Table + On-Demand PreviewDrawer */}
      <div className="flex-1 min-h-0 flex overflow-hidden">
        <div className="flex-1 min-w-0 min-h-0 flex flex-col">
          {loading ? (
            <div className="p-4 space-y-2">
              {Array.from({ length: 10 }).map((_, idx) => (
                <div key={idx} className="h-7 rounded bg-subtle animate-pulse" />
              ))}
            </div>
          ) : error ? (
            <div className="p-5 max-w-md mx-auto mt-10 rounded-xl border border-red-500/30 bg-subtle text-center space-y-2">
              <WarningCircle size={24} className="mx-auto text-red-500" />
              <p className="text-[12.5px] text-red-500 break-words">{error}</p>
            </div>
          ) : rows.length === 0 && !showUpRow ? (
            <div className="p-12 text-center text-[13px] text-ink-muted">
              {searchQuery ? t("No entries match your filter") : t("Empty folder")}
            </div>
          ) : (
            <>
              <div className="grid grid-cols-[36px_minmax(0,1fr)_88px_88px_92px_36px] items-center bg-subtle border-b border-line-subtle text-ink-muted px-2 h-8 shrink-0">
                <div className="flex items-center justify-center">
                  <input
                    type="checkbox"
                    checked={allVisibleSelected}
                    onChange={(e) => selectMultiple(allRowPaths, e.target.checked)}
                    className="rounded opacity-75 hover:opacity-100"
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

              <div ref={tableScrollRef} className="flex-1 min-h-0 overflow-auto">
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
                          className="px-2 flex items-center hover:bg-hover/65 cursor-pointer border-b border-line-subtle/50"
                        >
                          <div className="pl-9 flex items-center gap-2 text-[12.5px] text-ink-secondary">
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
                        onDoubleClick={() => handlePreviewOrOpen(node)}
                        style={{
                          position: "absolute",
                          top: 0,
                          left: 0,
                          width: "100%",
                          height: `${vRow.size}px`,
                          transform: `translateY(${vRow.start}px)`,
                        }}
                        className={`group grid grid-cols-[36px_minmax(0,1fr)_88px_88px_92px_36px] items-center px-2 border-b border-line-subtle/40 cursor-default transition-colors duration-75 ${
                          isChecked
                            ? "bg-accent-soft"
                            : isFocused
                              ? "bg-hover"
                              : "hover:bg-hover/65"
                        }`}
                      >
                        <div className="flex items-center justify-center">
                          <input
                            type="checkbox"
                            checked={isChecked}
                            onChange={() => toggleSelect(node.fullPath)}
                            onClick={(e) => e.stopPropagation()}
                            className={`rounded transition-opacity duration-100 ${
                              isChecked ? "opacity-100" : "opacity-0 group-hover:opacity-100"
                            }`}
                          />
                        </div>

                        <div className="px-2 min-w-0 flex items-center gap-2 text-[12.5px]">
                          <FileIcon name={node.name} isDir={node.isDir} size={16} />
                          <button
                            type="button"
                            onClick={() => {
                              if (node.isDir) handlePreviewOrOpen(node);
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
                            <span className="text-[11px] text-ink-muted tabular-nums shrink-0">
                              {node.fileCount}
                            </span>
                          )}
                        </div>

                        <div className="px-2 text-right text-[12px] text-ink-secondary tabular-nums truncate">
                          {node.hasSize ? formatBytes(node.uncompressedSize) : "-"}
                        </div>

                        <div className="px-2 text-right text-[12px] text-ink-muted tabular-nums truncate">
                          {node.compressedSize > 0 ? formatBytes(node.compressedSize) : "-"}
                        </div>

                        <div className="px-2 flex items-center justify-end gap-1.5 text-[12px] text-ink-muted tabular-nums">
                          {ratioNum !== null && (
                            <span className="hidden sm:inline-block w-6 h-1 rounded-full bg-hover overflow-hidden">
                              <span
                                className="block h-full bg-accent rounded-full"
                                style={{ width: `${Math.max(8, ratioNum)}%` }}
                              />
                            </span>
                          )}
                          <span>
                            {node.hasSize && node.compressedSize > 0
                              ? formatRatio(node.compressedSize, node.uncompressedSize)
                              : "-"}
                          </span>
                        </div>

                        <div className="flex items-center justify-center">
                          {!node.isDir && (
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                handlePreviewOrOpen(node);
                              }}
                              title={`${t("Preview")} (Space)`}
                              className="opacity-0 group-hover:opacity-100 p-1 rounded text-ink-secondary hover:text-accent-fg hover:bg-base transition-opacity duration-100"
                            >
                              <Eye size={13} />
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

        {previewTargetPath && (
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
        )}
      </div>

      {/* Slim Selection Action Bar */}
      {selectedPaths.size > 0 && (
        <div className="h-9 px-4 bg-chrome border-t border-line-subtle flex items-center justify-between text-[12px] shrink-0">
          <span className="text-ink-primary font-medium tabular-nums">
            {selectedPaths.size} {t("selected")}
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={clearSelection}
              className="px-2.5 py-1 rounded-md text-ink-secondary hover:text-ink-primary hover:bg-hover transition-colors duration-100"
            >
              {t("Clear Selection")}
            </button>
            <button
              type="button"
              onClick={() => runSmartExtract(Array.from(selectedPaths))}
              className="inline-flex items-center gap-1.5 px-3 py-1 rounded-md bg-accent hover:bg-accent-hover text-white font-medium transition-colors duration-100"
            >
              <Export size={12} weight="bold" />
              <span>{t("Extract Selected")}</span>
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
