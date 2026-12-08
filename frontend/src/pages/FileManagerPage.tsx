import { useEffect, useMemo, useRef, useState } from "react";
import { open, save } from "@tauri-apps/plugin-dialog";
import { useVirtualizer } from "@tanstack/react-virtual";
import {
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  ArrowsClockwise,
  Desktop,
  DownloadSimple,
  Eye,
  EyeSlash,
  FileArchive,
  FileText,
  Fingerprint,
  FolderOpen,
  HardDrives,
  House,
  ListBullets,
  MagnifyingGlass,
  Package,
  PencilSimple,
  Plus,
  SquaresFour,
  X,
} from "@phosphor-icons/react";
import { useTaskStore } from "../state/taskStore";
import { useUIStore } from "../state/uiStore";
import { useExplorerStore } from "../state/explorerStore";
import { useCompressStore } from "../state/compressStore";
import { useSettingsStore } from "../state/settingsStore";
import { useI18n } from "../hooks/useI18n";
import { tauriInvoke } from "../lib/tauri";
import { basename, dirname, formatBytes, formatDate, joinPath } from "../lib/format";
import { playShelfDrop, playTick } from "../lib/tactileSound";
import FileIcon from "../components/FileIcon";
import HashModal from "../components/HashModal";
import type { FileInfo, QuickPlace } from "../types";

const FILE_ROW_HEIGHT = 44;

export default function FileManagerPage() {
  const { t } = useI18n();
  const addTask = useTaskStore((s) => s.addTask);
  const addToast = useUIStore((s) => s.addToast);
  const setPage = useUIStore((s) => s.setPage);
  const recentArchives = useUIStore((s) => s.recentArchives);
  const systemInfo = useSettingsStore((s) => s.systemInfo);

  const [places, setPlaces] = useState<QuickPlace[]>([]);
  const [currentDir, setCurrentDir] = useState("");
  const [history, setHistory] = useState<string[]>([]);
  const [historyIdx, setHistoryIdx] = useState(-1);
  const [files, setFiles] = useState<FileInfo[]>([]);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [loading, setLoading] = useState(false);
  const [filter, setFilter] = useState("");
  const [showHidden, setShowHidden] = useState(false);
  const [viewMode, setViewMode] = useState<"list" | "grid">("list");
  const [editingPath, setEditingPath] = useState(false);
  const [pathDraft, setPathDraft] = useState("");
  const [hashTarget, setHashTarget] = useState<string | null>(null);

  const tableScrollRef = useRef<HTMLDivElement>(null);

  const loadDir = async (path: string, recordHistory = true) => {
    setLoading(true);
    try {
      const list = await tauriInvoke<FileInfo[]>("list_directory", { path });
      setFiles(list);
      setCurrentDir(path);
      setPathDraft(path);
      setSelected(new Set());
      setFilter("");
      if (recordHistory) {
        setHistory((prev) => {
          const base = prev.slice(0, historyIdx + 1);
          if (base[base.length - 1] === path) return base;
          const next = [...base, path];
          setHistoryIdx(next.length - 1);
          return next;
        });
      }
    } catch (err) {
      addToast(String(err), "error");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    tauriInvoke<QuickPlace[]>("get_quick_places")
      .then((list) => {
        setPlaces(list);
        if (list.length > 0 && !currentDir) {
          const preferred = list.find((p) => p.kind === "home") ?? list[0];
          loadDir(preferred.path);
        }
      })
      .catch(() => {});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const browseDir = async () => {
    const chosen = await open({ directory: true, multiple: false });
    if (typeof chosen === "string" && chosen) {
      await loadDir(chosen);
    }
  };

  const goBack = () => {
    if (historyIdx > 0) {
      const nextIdx = historyIdx - 1;
      setHistoryIdx(nextIdx);
      loadDir(history[nextIdx], false);
    }
  };

  const goForward = () => {
    if (historyIdx < history.length - 1) {
      const nextIdx = historyIdx + 1;
      setHistoryIdx(nextIdx);
      loadDir(history[nextIdx], false);
    }
  };

  const goUp = () => {
    if (!currentDir) return;
    const parent = dirname(currentDir);
    if (parent && parent !== currentDir) {
      loadDir(parent);
    }
  };

  const visibleFiles = useMemo(() => {
    const q = filter.trim().toLowerCase();
    return files.filter((f) => {
      if (!showHidden && f.is_hidden) return false;
      if (q && !f.name.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [files, showHidden, filter]);

  const rowVirtualizer = useVirtualizer({
    count: viewMode === "list" ? visibleFiles.length : 0,
    getScrollElement: () => tableScrollRef.current,
    estimateSize: () => FILE_ROW_HEIGHT,
    overscan: 16,
  });

  const pathSegments = useMemo(() => {
    if (!currentDir) return [];
    const normalized = currentDir.replace(/[\\/]+$/, "");
    if (!normalized) return [];
    const parts = normalized.split(/[\\/]/).filter(Boolean);
    const items: { label: string; fullPath: string }[] = [];
    for (let i = 0; i < parts.length; i++) {
      const label = i === 0 && parts[0].endsWith(":") ? `${parts[0]}\\` : parts[i];
      const fullPath =
        i === 0 && parts[0].endsWith(":")
          ? `${parts[0]}\\`
          : parts.slice(0, i + 1).join(currentDir.includes("\\") ? "\\" : "/");
      items.push({ label, fullPath });
    }
    return items;
  }, [currentDir]);

  const allVisibleSelected =
    visibleFiles.length > 0 && visibleFiles.every((f) => selected.has(f.path));

  const toggleSelect = (path: string) => {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(path)) next.delete(path);
      else next.add(path);
      return next;
    });
  };

  const toggleSelectAll = () => {
    if (allVisibleSelected) {
      setSelected(new Set());
    } else {
      setSelected(new Set(visibleFiles.map((f) => f.path)));
    }
  };

  const stageInCompressStudio = async () => {
    const paths = Array.from(selected);
    if (paths.length === 0) return;
    await useCompressStore.getState().replacePaths(paths);
    setPage("compress");
  };

  const addSelectionToShelf = async () => {
    const paths = Array.from(selected);
    if (paths.length === 0) return;
    await useCompressStore.getState().addPaths(paths);
    playShelfDrop();
    setSelected(new Set());
  };

  const quickZipHere = async () => {
    const selectedPaths = Array.from(selected);
    if (selectedPaths.length === 0 || !currentDir) return;
    const defaultName =
      selectedPaths.length === 1
        ? `${basename(selectedPaths[0]).replace(/\.[^.]+$/, "") || "archive"}.zip`
        : `${basename(currentDir) || "archive"}.zip`;

    const out = await save({
      defaultPath: joinPath(currentDir, defaultName),
      filters: [{ name: "ZIP Archive", extensions: ["zip"] }],
    });
    if (typeof out !== "string" || !out) return;

    const taskId = addTask("compress", basename(out), selectedPaths[0], out);
    tauriInvoke("start_compress", {
      request: {
        sources: selectedPaths,
        output_path: out,
        options: {
          format: "zip",
          level: "normal",
          zip_method: "deflate",
          thread_count: Math.max(1, systemInfo?.cpu_count ?? 8),
          password: null,
          encrypt_file_names: false,
          split_volume_size: null,
          sfx: false,
        },
      },
      taskId,
    }).catch((err) => addToast(String(err), "error"));
    addToast(`Compressing ${selectedPaths.length} item(s)...`, "info");
  };

  const openEntry = (f: FileInfo) => {
    if (f.is_dir) {
      loadDir(f.path);
      return;
    }
    if (f.is_archive) {
      setPage("explorer");
      useExplorerStore.getState().openArchive(f.path);
      return;
    }
    tauriInvoke("open_in_default_app", { path: f.path }).catch((err) =>
      addToast(String(err), "error"),
    );
  };

  const placeIcon = (kind: QuickPlace["kind"]) => {
    switch (kind) {
      case "home":
        return <House size={15} weight="duotone" />;
      case "desktop":
        return <Desktop size={15} weight="duotone" />;
      case "downloads":
        return <DownloadSimple size={15} weight="duotone" />;
      case "documents":
        return <FileText size={15} weight="duotone" />;
      default:
        return <HardDrives size={15} weight="duotone" />;
    }
  };

  const folderPlaces = places.filter((p) => p.kind !== "drive");
  const drivePlaces = places.filter((p) => p.kind === "drive");

  const renderPlaceGroup = (title: string, items: QuickPlace[]) => {
    if (items.length === 0) return null;
    return (
      <div className="space-y-1">
        <div className="px-2.5 pb-1 text-[11.5px] font-medium text-ink-muted">{title}</div>
        {items.map((place) => {
          const active = currentDir.toLowerCase() === place.path.toLowerCase();
          return (
            <button
              key={place.path}
              type="button"
              onClick={() => {
                playTick();
                loadDir(place.path);
              }}
              className={`w-full flex items-center gap-2.5 px-2.5 py-2 rounded-xl text-[13px] transition-colors duration-150 ${
                active
                  ? "bg-elevated border border-line-subtle text-accent-fg font-semibold shadow-sm"
                  : "border border-transparent text-ink-secondary hover:text-ink-primary hover:bg-elevated/60"
              }`}
              title={place.path}
            >
              {placeIcon(place.kind)}
              <span className="truncate">{t(place.label)}</span>
            </button>
          );
        })}
      </div>
    );
  };

  return (
    <div className="flex-1 min-h-0 flex overflow-hidden">
      {/* Arc/Finder-style Grouped Sidebar Rail */}
      <aside className="w-56 shrink-0 bg-canvas/55 border-r border-line-subtle p-3.5 space-y-5 overflow-y-auto hidden md:block">
        {renderPlaceGroup(t("Quick Places"), folderPlaces)}
        {renderPlaceGroup(t("Drives"), drivePlaces)}

        {recentArchives.length > 0 && (
          <div className="space-y-1 pt-2 border-t border-line-subtle">
            <div className="px-2.5 pb-1 text-[11.5px] font-medium text-ink-muted">
              {t("Recent Archives")}
            </div>
            {recentArchives.slice(0, 4).map((arc) => (
              <button
                key={arc}
                type="button"
                onClick={() => {
                  playTick();
                  setPage("explorer");
                  useExplorerStore.getState().openArchive(arc);
                }}
                title={arc}
                className="w-full flex items-center gap-2.5 px-2.5 py-1.5 rounded-xl text-[12.5px] text-ink-secondary hover:text-ink-primary hover:bg-elevated/60 transition-colors duration-150"
              >
                <FileArchive size={14} weight="duotone" className="text-accent-fg shrink-0" />
                <span className="truncate">{basename(arc)}</span>
              </button>
            ))}
          </div>
        )}
      </aside>

      {/* Main Directory Canvas */}
      <div className="flex-1 min-w-0 min-h-0 flex flex-col bg-surface">
        {/* Address + View & Filter Toolbar */}
        <div className="px-5 py-3 border-b border-line-subtle flex flex-wrap items-center gap-2 shrink-0">
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={goBack}
              disabled={historyIdx <= 0}
              className="p-2 rounded-full hover:bg-elevated text-ink-secondary hover:text-ink-primary disabled:opacity-35 transition-colors duration-150"
            >
              <ArrowLeft size={14} weight="bold" />
            </button>
            <button
              type="button"
              onClick={goForward}
              disabled={historyIdx >= history.length - 1}
              className="p-2 rounded-full hover:bg-elevated text-ink-secondary hover:text-ink-primary disabled:opacity-35 transition-colors duration-150"
            >
              <ArrowRight size={14} weight="bold" />
            </button>
            <button
              type="button"
              onClick={goUp}
              disabled={!currentDir || dirname(currentDir) === currentDir}
              title={t("Up")}
              className="p-2 rounded-full hover:bg-elevated text-ink-secondary hover:text-ink-primary disabled:opacity-35 transition-colors duration-150"
            >
              <ArrowUp size={14} weight="bold" />
            </button>
            <button
              type="button"
              onClick={() => currentDir && loadDir(currentDir, false)}
              title={t("Refresh")}
              className="p-2 rounded-full hover:bg-elevated text-ink-secondary hover:text-ink-primary transition-colors duration-150"
            >
              <ArrowsClockwise size={14} className={loading ? "animate-spin" : ""} />
            </button>
          </div>

          {editingPath ? (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                setEditingPath(false);
                if (pathDraft.trim()) loadDir(pathDraft.trim());
              }}
              className="flex-1 min-w-[200px]"
            >
              <input
                type="text"
                autoFocus
                value={pathDraft}
                onChange={(e) => setPathDraft(e.target.value)}
                onBlur={() => setEditingPath(false)}
                className="w-full px-3.5 py-1.5 rounded-full bg-elevated border border-accent text-[13px] text-ink-primary focus:outline-none"
              />
            </form>
          ) : (
            <div
              onDoubleClick={() => {
                setPathDraft(currentDir);
                setEditingPath(true);
              }}
              className="flex-1 min-w-[200px] flex items-center justify-between gap-2 px-3.5 py-1.5 rounded-full bg-elevated border border-line-subtle overflow-hidden"
            >
              <div className="flex items-center gap-1 text-[12.5px] overflow-x-auto no-scrollbar">
                {pathSegments.length === 0 ? (
                  <span className="text-ink-muted">...</span>
                ) : (
                  pathSegments.map((seg, idx) => (
                    <span key={seg.fullPath} className="inline-flex items-center gap-1 shrink-0">
                      {idx > 0 && <span className="text-ink-muted">/</span>}
                      <button
                        type="button"
                        onClick={() => loadDir(seg.fullPath)}
                        className={`px-1.5 py-0.5 rounded-full hover:bg-hover transition-colors duration-150 ${
                          idx === pathSegments.length - 1
                            ? "text-ink-primary font-semibold"
                            : "text-ink-secondary"
                        }`}
                      >
                        {seg.label}
                      </button>
                    </span>
                  ))
                )}
              </div>
              <button
                type="button"
                onClick={() => {
                  setPathDraft(currentDir);
                  setEditingPath(true);
                }}
                className="text-ink-muted hover:text-ink-primary shrink-0"
              >
                <PencilSimple size={12} />
              </button>
            </div>
          )}

          <div className="flex items-center gap-2">
            <div className="relative">
              <MagnifyingGlass
                size={13}
                className="absolute left-3 top-1/2 -translate-y-1/2 text-ink-muted"
              />
              <input
                type="text"
                value={filter}
                onChange={(e) => setFilter(e.target.value)}
                placeholder={t("Filter files...")}
                className="w-36 sm:w-44 pl-8 pr-7 py-1.5 rounded-full bg-elevated border border-line-subtle text-[12.5px] text-ink-primary placeholder:text-ink-muted focus:outline-none focus:border-accent"
              />
              {filter && (
                <button
                  type="button"
                  onClick={() => setFilter("")}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-ink-muted hover:text-ink-primary"
                >
                  <X size={11} />
                </button>
              )}
            </div>

            <div className="flex rounded-full border border-line-subtle bg-elevated p-0.5">
              <button
                type="button"
                onClick={() => {
                  playTick();
                  setViewMode("list");
                }}
                title={t("Flat View")}
                className={`p-1.5 rounded-full transition-colors duration-150 ${
                  viewMode === "list"
                    ? "bg-surface text-accent-fg shadow-sm"
                    : "text-ink-muted hover:text-ink-primary"
                }`}
              >
                <ListBullets size={14} />
              </button>
              <button
                type="button"
                onClick={() => {
                  playTick();
                  setViewMode("grid");
                }}
                title={t("Grid View")}
                className={`p-1.5 rounded-full transition-colors duration-150 ${
                  viewMode === "grid"
                    ? "bg-surface text-accent-fg shadow-sm"
                    : "text-ink-muted hover:text-ink-primary"
                }`}
              >
                <SquaresFour size={14} />
              </button>
            </div>

            <button
              type="button"
              onClick={() => setShowHidden((v) => !v)}
              title={t("Show hidden")}
              className={`p-2 rounded-full border transition-colors duration-150 ${
                showHidden
                  ? "border-accent bg-accent-soft text-accent-fg"
                  : "border-line-subtle bg-elevated text-ink-secondary hover:text-ink-primary"
              }`}
            >
              {showHidden ? <Eye size={14} /> : <EyeSlash size={14} />}
            </button>

            <button
              type="button"
              onClick={browseDir}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-elevated hover:bg-hover border border-line-subtle text-[12.5px] font-medium text-ink-primary transition-colors duration-150"
            >
              <FolderOpen size={14} />
              <span className="hidden lg:inline">{t("Open Folder")}</span>
            </button>
          </div>
        </div>

        {/* Viewport: Grid Gallery Tiles vs Modern Pill-Row Table */}
        <div className="flex-1 min-h-0 flex flex-col">
          {visibleFiles.length === 0 ? (
            <div className="p-12 text-center text-[14px] text-ink-muted">
              {loading ? t("Loading...") : t("Empty folder")}
            </div>
          ) : viewMode === "grid" ? (
            <div className="flex-1 min-h-0 overflow-auto p-5">
              <div className="grid grid-cols-[repeat(auto-fill,minmax(166px,1fr))] gap-3">
                {visibleFiles.map((f) => {
                  const checked = selected.has(f.path);
                  return (
                    <div
                      key={f.path}
                      onDoubleClick={() => openEntry(f)}
                      className={`group relative rounded-xl border p-3.5 flex flex-col justify-between gap-3 cursor-default transition-colors duration-150 ${
                        checked
                          ? "border-accent bg-accent-soft"
                          : "border-line-subtle bg-canvas/60 hover:bg-elevated hover:border-line-strong"
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <FileIcon name={f.name} isDir={f.is_dir} size={32} />
                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            onClick={async (e) => {
                              e.stopPropagation();
                              await useCompressStore.getState().addPaths([f.path]);
                              playShelfDrop();
                              addToast(`${t("Staged")} ${f.name}`, "info");
                            }}
                            title={t("Add to Collect Shelf")}
                            className="opacity-0 group-hover:opacity-100 p-1 rounded-md text-accent-fg hover:bg-surface transition-opacity duration-150"
                          >
                            <Plus size={13} weight="bold" />
                          </button>
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() => toggleSelect(f.path)}
                            onClick={(e) => e.stopPropagation()}
                            className={`rounded transition-opacity duration-150 ${
                              checked ? "opacity-100" : "opacity-0 group-hover:opacity-100"
                            }`}
                          />
                        </div>
                      </div>

                      <div className="min-w-0">
                        <button
                          type="button"
                          onClick={() => (f.is_dir ? loadDir(f.path) : undefined)}
                          className="w-full text-left text-[13px] font-medium text-ink-primary hover:text-accent-fg truncate"
                          title={f.path}
                        >
                          {f.name}
                        </button>
                        <div className="mt-0.5 flex items-center justify-between text-[11.5px] text-ink-muted tabular-nums">
                          <span>{f.is_dir ? t("directory") : formatBytes(f.size)}</span>
                          {f.is_archive && (
                            <span className="text-accent-fg font-medium">{t("Archive")}</span>
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          ) : (
            <>
              <div className="grid grid-cols-[40px_minmax(0,1fr)_96px_156px_118px] items-center bg-canvas/55 border-b border-line-subtle text-ink-muted text-[12.5px] font-medium px-5 h-9 shrink-0">
                <div className="flex items-center justify-center">
                  <input
                    type="checkbox"
                    checked={allVisibleSelected}
                    onChange={toggleSelectAll}
                    className="rounded opacity-70 hover:opacity-100"
                  />
                </div>
                <div className="px-2">{t("Name")}</div>
                <div className="px-2 text-right">{t("Size")}</div>
                <div className="px-2 text-right hidden sm:block">{t("Modified")}</div>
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
                    const f = visibleFiles[vRow.index];
                    if (!f) return null;
                    const checked = selected.has(f.path);

                    return (
                      <div
                        key={f.path}
                        onDoubleClick={() => openEntry(f)}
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
                          className={`group w-full h-[38px] rounded-xl grid grid-cols-[36px_minmax(0,1fr)_96px_156px_114px] items-center px-2 cursor-default transition-colors duration-100 ${
                            checked ? "bg-accent-soft" : "hover:bg-elevated/75"
                          }`}
                        >
                          <div className="flex items-center justify-center">
                            <input
                              type="checkbox"
                              checked={checked}
                              onChange={() => toggleSelect(f.path)}
                              onClick={(e) => e.stopPropagation()}
                              className={`rounded transition-opacity duration-150 ${
                                checked ? "opacity-100" : "opacity-0 group-hover:opacity-100"
                              }`}
                            />
                          </div>

                          <div className="px-2 min-w-0 flex items-center gap-2.5 text-[13.5px]">
                            <FileIcon name={f.name} isDir={f.is_dir} size={18} />
                            <button
                              type="button"
                              onClick={() => (f.is_dir ? loadDir(f.path) : undefined)}
                              className={`truncate text-left ${
                                f.is_dir
                                  ? "font-medium text-ink-primary hover:text-accent-fg cursor-pointer"
                                  : "text-ink-primary"
                              }`}
                            >
                              {f.name}
                            </button>
                            {f.is_archive && (
                              <span className="px-1.5 py-0.2 rounded-md bg-accent-soft text-[11px] font-medium text-accent-fg shrink-0">
                                {t("Archive")}
                              </span>
                            )}
                          </div>

                          <div className="px-2 text-right text-[12.5px] text-ink-secondary tabular-nums truncate">
                            {f.is_dir ? "-" : formatBytes(f.size)}
                          </div>

                          <div className="px-2 text-right text-[12.5px] text-ink-muted tabular-nums truncate hidden sm:block">
                            {formatDate(f.modified_secs)}
                          </div>

                          <div className="px-1 flex items-center justify-end gap-0.5 opacity-0 group-hover:opacity-100 transition-opacity duration-150">
                            <button
                              type="button"
                              onClick={async () => {
                                await useCompressStore.getState().addPaths([f.path]);
                                playShelfDrop();
                                addToast(`${t("Staged")} ${f.name}`, "info");
                              }}
                              title={t("Add to Collect Shelf")}
                              className="p-1.5 rounded-lg text-accent-fg hover:bg-surface"
                            >
                              <Plus size={14} weight="bold" />
                            </button>
                            {f.is_archive && (
                              <button
                                type="button"
                                onClick={() => openEntry(f)}
                                title={t("Explorer")}
                                className="p-1.5 rounded-lg text-accent-fg hover:bg-surface"
                              >
                                <FileArchive size={14} />
                              </button>
                            )}
                            {!f.is_dir && (
                              <button
                                type="button"
                                onClick={() => setHashTarget(f.path)}
                                title={t("Checksums")}
                                className="p-1.5 rounded-lg text-ink-secondary hover:text-ink-primary hover:bg-surface"
                              >
                                <Fingerprint size={14} />
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() =>
                                tauriInvoke("reveal_in_explorer", { path: f.path }).catch(() => {})
                              }
                              title={t("Open Folder")}
                              className="p-1.5 rounded-lg text-ink-secondary hover:text-ink-primary hover:bg-surface"
                            >
                              <FolderOpen size={14} />
                            </button>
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

        {/* Floating Selection Action Capsule */}
        {selected.size > 0 && (
          <div className="fixed bottom-11 left-1/2 -translate-x-1/2 z-20 max-w-[92vw]">
            <div className="flex flex-wrap items-center gap-2.5 pl-4 pr-2 py-1.5 rounded-full bg-surface/95 backdrop-blur-xl border border-line-strong shadow-modal text-[13px]">
              <span className="text-ink-primary font-medium tabular-nums">
                {selected.size} {t("selected")}
              </span>
              <div className="h-4 w-px bg-line-subtle" />
              <button
                type="button"
                onClick={addSelectionToShelf}
                className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-elevated hover:bg-hover border border-line-subtle text-ink-primary font-medium transition-colors duration-150"
              >
                <Plus size={13} weight="bold" />
                <span>{t("Add to Collect Shelf")}</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  playTick();
                  stageInCompressStudio();
                }}
                className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-elevated hover:bg-hover border border-line-subtle text-ink-primary font-medium transition-colors duration-150"
              >
                <Package size={13} />
                <span>{t("Compress Selected")}</span>
              </button>
              <button
                type="button"
                onClick={quickZipHere}
                className="inline-flex items-center gap-1.5 px-3.5 py-1 rounded-full bg-accent hover:bg-accent-hover text-white font-semibold transition-colors duration-150"
              >
                <FileArchive size={13} weight="bold" />
                <span>{t("Quick ZIP Here")}</span>
              </button>
              <button
                type="button"
                onClick={() => setSelected(new Set())}
                title={t("Clear Selection")}
                className="p-1.5 rounded-full text-ink-muted hover:text-ink-primary hover:bg-elevated transition-colors duration-150"
              >
                <X size={13} />
              </button>
            </div>
          </div>
        )}
      </div>

      {hashTarget && <HashModal filePath={hashTarget} onClose={() => setHashTarget(null)} />}
    </div>
  );
}
