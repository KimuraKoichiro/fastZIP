import { useEffect, useMemo, useState } from "react";
import { open, save } from "@tauri-apps/plugin-dialog";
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
  MagnifyingGlass,
  PencilSimple,
  Package,
  X,
} from "@phosphor-icons/react";
import { useTaskStore } from "../state/taskStore";
import { useUIStore } from "../state/uiStore";
import { useExplorerStore } from "../state/explorerStore";
import { useCompressStore } from "../state/compressStore";
import { useI18n } from "../hooks/useI18n";
import { tauriInvoke } from "../lib/tauri";
import { basename, dirname, formatBytes, formatDate, joinPath } from "../lib/format";
import FileIcon from "../components/FileIcon";
import HashModal from "../components/HashModal";
import type { FileInfo, QuickPlace } from "../types";

export default function FileManagerPage() {
  const { t } = useI18n();
  const addTask = useTaskStore((s) => s.addTask);
  const addToast = useUIStore((s) => s.addToast);
  const setPage = useUIStore((s) => s.setPage);

  const [places, setPlaces] = useState<QuickPlace[]>([]);
  const [currentDir, setCurrentDir] = useState("");
  const [history, setHistory] = useState<string[]>([]);
  const [historyIdx, setHistoryIdx] = useState(-1);
  const [files, setFiles] = useState<FileInfo[]>([]);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [loading, setLoading] = useState(false);
  const [filter, setFilter] = useState("");
  const [showHidden, setShowHidden] = useState(false);
  const [editingPath, setEditingPath] = useState(false);
  const [pathDraft, setPathDraft] = useState("");
  const [hashTarget, setHashTarget] = useState<string | null>(null);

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
          thread_count: 4,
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
        return <House size={14} />;
      case "desktop":
        return <Desktop size={14} />;
      case "downloads":
        return <DownloadSimple size={14} />;
      case "documents":
        return <FileText size={14} />;
      default:
        return <HardDrives size={14} />;
    }
  };

  return (
    <div className="flex-1 min-h-0 flex overflow-hidden">
      {/* Quick Places Rail */}
      <aside className="w-44 shrink-0 bg-surface border-r border-line-subtle p-2.5 overflow-y-auto hidden md:block">
        <div className="px-2 py-1 text-[11px] font-semibold uppercase tracking-wider text-ink-muted">
          {t("Quick Places")}
        </div>
        <div className="space-y-0.5 mt-1">
          {places.map((p) => {
            const active = currentDir.toLowerCase() === p.path.toLowerCase();
            return (
              <button
                key={p.path}
                type="button"
                onClick={() => loadDir(p.path)}
                className={`w-full flex items-center gap-2 px-2.5 py-1.5 rounded-lg text-xs transition-colors ${
                  active
                    ? "bg-accent-soft text-accent-fg font-medium"
                    : "text-ink-secondary hover:text-ink-primary hover:bg-hover"
                }`}
              >
                {placeIcon(p.kind)}
                <span className="truncate">{t(p.label)}</span>
              </button>
            );
          })}
        </div>
      </aside>

      {/* Main Directory View */}
      <div className="flex-1 min-w-0 min-h-0 flex flex-col bg-canvas">
        {/* Top Navigation Bar */}
        <div className="bg-surface border-b border-line-subtle px-4 py-2.5 flex flex-wrap items-center gap-2 shrink-0">
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={goBack}
              disabled={historyIdx <= 0}
              title={t("Back")}
              className="p-1.5 rounded-lg bg-elevated hover:bg-hover border border-line-subtle text-ink-secondary disabled:opacity-40"
            >
              <ArrowLeft size={14} weight="bold" />
            </button>
            <button
              type="button"
              onClick={goForward}
              disabled={historyIdx >= history.length - 1}
              title={t("Forward")}
              className="p-1.5 rounded-lg bg-elevated hover:bg-hover border border-line-subtle text-ink-secondary disabled:opacity-40"
            >
              <ArrowRight size={14} weight="bold" />
            </button>
            <button
              type="button"
              onClick={goUp}
              disabled={!currentDir || dirname(currentDir) === currentDir}
              title={t("Up")}
              className="p-1.5 rounded-lg bg-elevated hover:bg-hover border border-line-subtle text-ink-secondary disabled:opacity-40"
            >
              <ArrowUp size={14} weight="bold" />
            </button>
            <button
              type="button"
              onClick={() => currentDir && loadDir(currentDir, false)}
              title={t("Refresh")}
              className="p-1.5 rounded-lg bg-elevated hover:bg-hover border border-line-subtle text-ink-secondary"
            >
              <ArrowsClockwise size={14} className={loading ? "animate-spin" : ""} />
            </button>
          </div>

          {/* Path Bar */}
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
                className="w-full px-3 py-1.5 rounded-lg bg-elevated border border-accent text-xs font-mono text-ink-primary focus:outline-none"
              />
            </form>
          ) : (
            <div className="flex-1 min-w-[200px] flex items-center justify-between gap-2 px-3 py-1 rounded-lg bg-elevated border border-line-subtle">
              <span className="text-xs font-mono text-ink-primary truncate" title={currentDir}>
                {currentDir || "..."}
              </span>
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

          {/* Search & Hidden */}
          <div className="flex items-center gap-1.5">
            <div className="relative">
              <MagnifyingGlass
                size={13}
                className="absolute left-2.5 top-1/2 -translate-y-1/2 text-ink-muted"
              />
              <input
                type="text"
                value={filter}
                onChange={(e) => setFilter(e.target.value)}
                placeholder={t("Filter files...")}
                className="w-36 sm:w-44 pl-7 pr-6 py-1.5 rounded-lg bg-elevated border border-line-subtle text-xs text-ink-primary placeholder:text-ink-muted focus:outline-none focus:border-accent"
              />
              {filter && (
                <button
                  type="button"
                  onClick={() => setFilter("")}
                  className="absolute right-2 top-1/2 -translate-y-1/2 text-ink-muted hover:text-ink-primary"
                >
                  <X size={11} />
                </button>
              )}
            </div>

            <button
              type="button"
              onClick={() => setShowHidden((v) => !v)}
              title={t("Show hidden")}
              className={`p-1.5 rounded-lg border text-xs transition-colors ${
                showHidden
                  ? "border-accent bg-accent-soft text-accent-fg"
                  : "border-line-subtle bg-elevated text-ink-secondary hover:text-ink-primary"
              }`}
            >
              {showHidden ? <Eye size={15} /> : <EyeSlash size={15} />}
            </button>

            <button
              type="button"
              onClick={browseDir}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-elevated hover:bg-hover border border-line-subtle text-xs font-medium text-ink-primary"
            >
              <FolderOpen size={14} />
              <span>{t("Open Folder")}</span>
            </button>
          </div>
        </div>

        {/* File Table */}
        <div className="flex-1 min-h-0 overflow-auto">
          {visibleFiles.length === 0 ? (
            <div className="p-12 text-center text-xs text-ink-muted">
              {loading ? "Loading..." : t("Empty folder")}
            </div>
          ) : (
            <table className="w-full text-xs border-collapse">
              <thead className="sticky top-0 z-10 bg-elevated border-b border-line-subtle text-ink-secondary">
                <tr>
                  <th className="w-9 px-3 py-2 text-center">
                    <input
                      type="checkbox"
                      checked={allVisibleSelected}
                      onChange={toggleSelectAll}
                      className="rounded accent-sky-500"
                    />
                  </th>
                  <th className="px-3 py-2 text-left font-medium">{t("Name")}</th>
                  <th className="w-28 px-3 py-2 text-right font-medium">{t("Size")}</th>
                  <th className="w-40 px-3 py-2 text-right font-medium hidden sm:table-cell">
                    Modified
                  </th>
                  <th className="w-28 px-3 py-2 text-right font-medium" />
                </tr>
              </thead>
              <tbody className="divide-y divide-line-subtle bg-surface">
                {visibleFiles.map((f) => {
                  const checked = selected.has(f.path);
                  return (
                    <tr
                      key={f.path}
                      onDoubleClick={() => openEntry(f)}
                      className={`group transition-colors cursor-default ${
                        checked ? "bg-accent-soft/40" : "hover:bg-hover"
                      }`}
                    >
                      <td className="px-3 py-1.5 text-center">
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => toggleSelect(f.path)}
                          className="rounded accent-sky-500"
                        />
                      </td>
                      <td className="px-3 py-1.5">
                        <div className="flex items-center gap-2 min-w-0">
                          <FileIcon name={f.name} isDir={f.is_dir} size={15} />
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
                            <span className="px-1.5 py-0.5 rounded bg-accent-soft text-accent-fg text-[10px] font-medium shrink-0">
                              Archive
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="px-3 py-1.5 text-right font-mono text-ink-secondary tabular-nums">
                        {f.is_dir ? "-" : formatBytes(f.size)}
                      </td>
                      <td className="px-3 py-1.5 text-right font-mono text-[11px] text-ink-muted tabular-nums hidden sm:table-cell">
                        {formatDate(f.modified_secs)}
                      </td>
                      <td className="px-3 py-1.5 text-right">
                        <div className="inline-flex items-center gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
                          {f.is_archive && (
                            <button
                              type="button"
                              onClick={() => openEntry(f)}
                              title={t("Explorer")}
                              className="p-1 rounded text-accent-fg hover:bg-accent-soft"
                            >
                              <FileArchive size={14} />
                            </button>
                          )}
                          {!f.is_dir && (
                            <button
                              type="button"
                              onClick={() => setHashTarget(f.path)}
                              title={t("Checksums")}
                              className="p-1 rounded text-ink-secondary hover:text-ink-primary hover:bg-elevated"
                            >
                              <Fingerprint size={14} />
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => tauriInvoke("reveal_in_explorer", { path: f.path }).catch(() => {})}
                            title={t("Open Folder")}
                            className="p-1 rounded text-ink-secondary hover:text-ink-primary hover:bg-elevated"
                          >
                            <FolderOpen size={14} />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </div>

        {/* Selection Action Bar */}
        {selected.size > 0 && (
          <div className="bg-surface border-t border-line-subtle px-4 py-2 flex flex-wrap items-center justify-between gap-2 text-xs shrink-0">
            <span className="text-ink-secondary tabular-nums">
              {selected.size} item(s) selected
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setSelected(new Set())}
                className="px-2.5 py-1 rounded text-ink-muted hover:text-ink-primary"
              >
                {t("Clear Selection")}
              </button>
              <button
                type="button"
                onClick={stageInCompressStudio}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-elevated hover:bg-hover border border-line-subtle text-ink-primary font-medium"
              >
                <Package size={13} />
                <span>{t("Compress Selected")}</span>
              </button>
              <button
                type="button"
                onClick={quickZipHere}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-accent hover:bg-accent-hover text-white font-medium"
              >
                <FileArchive size={13} weight="bold" />
                <span>{t("Quick ZIP Here")}</span>
              </button>
            </div>
          </div>
        )}
      </div>

      {hashTarget && <HashModal filePath={hashTarget} onClose={() => setHashTarget(null)} />}
    </div>
  );
}
