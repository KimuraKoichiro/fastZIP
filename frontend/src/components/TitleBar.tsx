import { useEffect, useState } from "react";
import { getCurrentWindow } from "@tauri-apps/api/window";
import {
  MagnifyingGlass,
  Minus,
  Square,
  Copy,
  X,
  Sun,
  Moon,
  Desktop,
  CircleNotch,
} from "@phosphor-icons/react";
import appIcon from "../assets/fastzip-icon.png";
import { useUIStore } from "../state/uiStore";
import { useSettingsStore } from "../state/settingsStore";
import { useTaskStore } from "../state/taskStore";
import { useExplorerStore } from "../state/explorerStore";
import { useI18n } from "../hooks/useI18n";
import { tauriInvoke } from "../lib/tauri";
import { basename } from "../lib/format";
import type { ThemeMode } from "../types";

export default function TitleBar() {
  const [maximized, setMaximized] = useState(false);
  const { t } = useI18n();
  const activePage = useUIStore((s) => s.activePage);
  const setPage = useUIStore((s) => s.setPage);
  const setCommandPaletteOpen = useUIStore((s) => s.setCommandPaletteOpen);
  const archivePath = useExplorerStore((s) => s.archivePath);
  const theme = useSettingsStore((s) => s.theme);
  const setTheme = useSettingsStore((s) => s.setTheme);
  const tasks = useTaskStore((s) => s.tasks);

  const runningTasks = tasks.filter((item) => item.status === "running");
  const runningProgress = (() => {
    if (runningTasks.length === 0) return null;
    const total = runningTasks.reduce((a, b) => a + b.totalBytes, 0);
    const done = runningTasks.reduce((a, b) => a + b.bytesProcessed, 0);
    if (total <= 0) return null;
    return Math.min(100, Math.round((done / total) * 100));
  })();

  const win = getCurrentWindow();

  useEffect(() => {
    win.isMaximized().then(setMaximized).catch(() => {});
    let unlisten: (() => void) | undefined;
    win
      .onResized(() => {
        win.isMaximized().then(setMaximized).catch(() => {});
      })
      .then((fn) => {
        unlisten = fn;
      })
      .catch(() => {});
    return () => {
      if (unlisten) unlisten();
    };
  }, [win]);

  const cycleTheme = async () => {
    const order: ThemeMode[] = ["dark", "light", "system"];
    const next = order[(order.indexOf(theme) + 1) % order.length];
    setTheme(next);
    await tauriInvoke("set_theme", { theme: next }).catch(() => {});
  };

  const toggleMaximize = async () => {
    await win.toggleMaximize().catch(() => {});
    setMaximized(await win.isMaximized().catch(() => false));
  };

  const pageLabels: Record<string, string> = {
    explorer: t("Explorer"),
    compress: t("Compress"),
    files: t("File Manager"),
    tasks: t("Tasks"),
    benchmark: t("Benchmark"),
    logs: t("Logs"),
    settings: t("Settings"),
  };

  return (
    <header
      data-tauri-drag-region
      onDoubleClick={toggleMaximize}
      className="h-10 bg-surface border-b border-line-subtle flex items-center justify-between px-2.5 select-none shrink-0"
    >
      {/* Left: Brand + current context */}
      <div className="flex items-center gap-2.5 min-w-0 pointer-events-none">
        <img src={appIcon} alt="FastZIP" className="w-5 h-5 rounded object-contain shrink-0" />
        <span className="text-[13px] font-semibold tracking-tight text-ink-primary">FastZIP</span>
        <span className="text-line-strong text-xs">/</span>
        <span className="text-xs font-medium text-ink-secondary truncate max-w-[260px]">
          {activePage === "explorer" && archivePath
            ? basename(archivePath)
            : pageLabels[activePage]}
        </span>
      </div>

      {/* Center: Quick Command Search Trigger */}
      <div
        className="hidden sm:flex items-center"
        onDoubleClick={(e) => e.stopPropagation()}
        data-tauri-drag-region="false"
      >
        <button
          type="button"
          onClick={() => setCommandPaletteOpen(true)}
          className="flex items-center gap-2 px-3 h-7 rounded-md bg-elevated hover:bg-hover border border-line-subtle text-xs text-ink-muted hover:text-ink-primary transition-colors w-64 justify-between"
        >
          <span className="flex items-center gap-1.5 truncate">
            <MagnifyingGlass size={13} weight="bold" />
            <span className="truncate">{t("Command Palette")}</span>
          </span>
          <kbd className="font-mono text-[10px] px-1.5 py-0.5 rounded bg-surface border border-line-subtle text-ink-muted">
            Ctrl+K
          </kbd>
        </button>
      </div>

      {/* Right: Running task pill + theme toggle + window controls */}
      <div
        className="flex items-center h-full gap-1"
        onDoubleClick={(e) => e.stopPropagation()}
        data-tauri-drag-region="false"
      >
        {runningTasks.length > 0 && (
          <button
            type="button"
            onClick={() => setPage("tasks")}
            className="flex items-center gap-1.5 px-2.5 h-6 mr-1 rounded-full bg-accent-soft text-accent-fg text-[11px] font-medium hover:opacity-90 transition-opacity tabular-nums"
          >
            <CircleNotch size={12} weight="bold" className="animate-spin" />
            <span>
              {runningTasks.length} {t("Running")}
              {runningProgress != null ? ` · ${runningProgress}%` : ""}
            </span>
          </button>
        )}

        <button
          type="button"
          onClick={cycleTheme}
          title={`${t("Appearance")}: ${theme}`}
          className="w-8 h-7 rounded-md flex items-center justify-center text-ink-secondary hover:text-ink-primary hover:bg-hover transition-colors"
        >
          {theme === "dark" ? (
            <Moon size={15} weight="duotone" />
          ) : theme === "light" ? (
            <Sun size={15} weight="duotone" />
          ) : (
            <Desktop size={15} weight="duotone" />
          )}
        </button>

        <div className="w-px h-4 bg-line-subtle mx-1" />

        <button
          type="button"
          onClick={() => win.minimize().catch(() => {})}
          title={t("Minimize")}
          aria-label={t("Minimize")}
          className="w-9 h-7 rounded-md flex items-center justify-center text-ink-secondary hover:text-ink-primary hover:bg-hover transition-colors"
        >
          <Minus size={14} weight="bold" />
        </button>
        <button
          type="button"
          onClick={toggleMaximize}
          title={maximized ? t("Restore") : t("Maximize")}
          aria-label={maximized ? t("Restore") : t("Maximize")}
          className="w-9 h-7 rounded-md flex items-center justify-center text-ink-secondary hover:text-ink-primary hover:bg-hover transition-colors"
        >
          {maximized ? <Copy size={13} weight="bold" /> : <Square size={13} weight="bold" />}
        </button>
        <button
          type="button"
          onClick={() => win.close().catch(() => {})}
          title={t("Close")}
          aria-label={t("Close")}
          className="w-9 h-7 rounded-md flex items-center justify-center text-ink-secondary hover:bg-red-600 hover:text-white transition-colors"
        >
          <X size={14} weight="bold" />
        </button>
      </div>
    </header>
  );
}
