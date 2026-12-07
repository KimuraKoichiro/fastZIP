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
  TerminalWindow,
  GearSix,
} from "@phosphor-icons/react";
import { FastZipMark } from "./StudioArtwork";
import { useUIStore } from "../state/uiStore";
import { useSettingsStore } from "../state/settingsStore";
import { useTaskStore } from "../state/taskStore";
import { useExplorerStore } from "../state/explorerStore";
import { useCompressStore } from "../state/compressStore";
import { useI18n } from "../hooks/useI18n";
import { tauriInvoke } from "../lib/tauri";
import { basename } from "../lib/format";
import type { PageKey, ThemeMode } from "../types";

const NAV_ITEMS: { key: PageKey; labelKey: string }[] = [
  { key: "explorer", labelKey: "Explorer" },
  { key: "compress", labelKey: "Compress" },
  { key: "files", labelKey: "File Manager" },
  { key: "tasks", labelKey: "Tasks" },
  { key: "benchmark", labelKey: "Benchmark" },
];

export default function TitleBar() {
  const [maximized, setMaximized] = useState(false);
  const { t } = useI18n();
  const activePage = useUIStore((s) => s.activePage);
  const setPage = useUIStore((s) => s.setPage);
  const setCommandPaletteOpen = useUIStore((s) => s.setCommandPaletteOpen);
  const archivePath = useExplorerStore((s) => s.archivePath);
  const closeArchive = useExplorerStore((s) => s.closeArchive);
  const sources = useCompressStore((s) => s.sources);
  const theme = useSettingsStore((s) => s.theme);
  const setTheme = useSettingsStore((s) => s.setTheme);
  const tasks = useTaskStore((s) => s.tasks);

  const runningTasks = tasks.filter((item) => item.status === "running");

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
    const order: ThemeMode[] = ["light", "dark", "system"];
    const next = order[(order.indexOf(theme) + 1) % order.length];
    setTheme(next);
    await tauriInvoke("set_theme", { theme: next }).catch(() => {});
  };

  const toggleMaximize = async () => {
    await win.toggleMaximize().catch(() => {});
    setMaximized(await win.isMaximized().catch(() => false));
  };

  return (
    <header
      data-tauri-drag-region
      onDoubleClick={toggleMaximize}
      className="h-14 bg-surface border-b border-line-subtle grid grid-cols-[1fr_auto_1fr] items-center gap-4 px-5 select-none shrink-0"
    >
      {/* Left: Architectural Wordmark + Active Archive */}
      <div className="flex items-center gap-3 min-w-0 shrink-0">
        <div className="flex items-center gap-2.5 pointer-events-none text-ink-primary">
          <FastZipMark size={21} />
          <span className="font-display text-[17px] font-bold tracking-[-0.03em] whitespace-nowrap">
            FastZIP
          </span>
        </div>

        {activePage === "explorer" && archivePath && (
          <div
            data-tauri-drag-region="false"
            onDoubleClick={(e) => e.stopPropagation()}
            className="hidden lg:inline-flex items-center gap-1.5 text-[13px] text-ink-secondary min-w-0 max-w-[200px]"
          >
            <span className="text-line-strong">/</span>
            <span className="truncate" title={archivePath}>
              {basename(archivePath)}
            </span>
            <button
              type="button"
              onClick={closeArchive}
              title={t("Close Archive")}
              aria-label={t("Close Archive")}
              className="p-0.5 rounded text-ink-muted hover:text-ink-primary transition-colors duration-150"
            >
              <X size={12} weight="bold" />
            </button>
          </div>
        )}
      </div>

      {/* Center: Borderless Single-Line Navigation Links */}
      <nav
        aria-label="Primary navigation"
        onDoubleClick={(e) => e.stopPropagation()}
        data-tauri-drag-region="false"
        className="flex items-center h-full gap-6 shrink-0"
      >
        {NAV_ITEMS.map(({ key, labelKey }) => {
          const active = activePage === key;
          return (
            <button
              key={key}
              type="button"
              onClick={() => setPage(key)}
              className={`relative h-full inline-flex items-center gap-1.5 text-[14px] whitespace-nowrap transition-colors duration-150 ease-studio ${
                active
                  ? "font-semibold text-ink-primary"
                  : "font-medium text-ink-secondary hover:text-ink-primary"
              }`}
            >
              <span>{t(labelKey)}</span>

              {key === "compress" && sources.length > 0 && (
                <span className="text-[12px] font-semibold text-accent-fg tabular-nums">
                  {sources.length}
                </span>
              )}

              {key === "tasks" && runningTasks.length > 0 && (
                <span className="text-[12px] font-semibold text-accent-fg tabular-nums">
                  {runningTasks.length}
                </span>
              )}

              {active && (
                <span
                  aria-hidden="true"
                  className="absolute bottom-[-1px] left-0 right-0 h-[2px] bg-accent"
                />
              )}
            </button>
          );
        })}
      </nav>

      {/* Right: Search, Utility Icons, Theme Switch & Window Controls */}
      <div
        className="flex items-center justify-self-end h-full gap-1 shrink-0"
        onDoubleClick={(e) => e.stopPropagation()}
        data-tauri-drag-region="false"
      >
        <button
          type="button"
          onClick={() => setCommandPaletteOpen(true)}
          title={`${t("Command Palette")} (Ctrl+K)`}
          className="hidden md:inline-flex items-center gap-1.5 px-2.5 h-8 rounded-md text-[13px] text-ink-secondary hover:text-ink-primary hover:bg-elevated transition-[color,background-color] duration-150 ease-studio mr-1"
        >
          <MagnifyingGlass size={14} />
          <span className="text-ink-muted tabular-nums">Ctrl+K</span>
        </button>

        <button
          type="button"
          onClick={() => setPage("logs")}
          title={`${t("Logs")} (Ctrl+6)`}
          aria-label={t("Logs")}
          className={`w-8 h-8 rounded-md flex items-center justify-center transition-[color,background-color] duration-150 ease-studio ${
            activePage === "logs"
              ? "bg-accent-soft text-accent-fg"
              : "text-ink-secondary hover:text-ink-primary hover:bg-elevated"
          }`}
        >
          <TerminalWindow size={16} weight={activePage === "logs" ? "fill" : "regular"} />
        </button>

        <button
          type="button"
          onClick={() => setPage("settings")}
          title={`${t("Settings")} (Ctrl+7)`}
          aria-label={t("Settings")}
          className={`w-8 h-8 rounded-md flex items-center justify-center transition-[color,background-color] duration-150 ease-studio ${
            activePage === "settings"
              ? "bg-accent-soft text-accent-fg"
              : "text-ink-secondary hover:text-ink-primary hover:bg-elevated"
          }`}
        >
          <GearSix size={16} weight={activePage === "settings" ? "fill" : "regular"} />
        </button>

        <button
          type="button"
          onClick={cycleTheme}
          title={`${t("Appearance")}: ${theme}`}
          aria-label={t("Appearance")}
          className="w-8 h-8 rounded-md flex items-center justify-center text-ink-secondary hover:text-ink-primary hover:bg-elevated transition-[color,background-color] duration-150 ease-studio"
        >
          {theme === "dark" ? (
            <Moon size={16} weight="regular" />
          ) : theme === "light" ? (
            <Sun size={16} weight="regular" />
          ) : (
            <Desktop size={16} weight="regular" />
          )}
        </button>

        <div className="w-px h-4 bg-line-subtle mx-1.5" />

        <button
          type="button"
          onClick={() => win.minimize().catch(() => {})}
          title={t("Minimize")}
          aria-label={t("Minimize")}
          className="w-8 h-8 rounded-md flex items-center justify-center text-ink-secondary hover:text-ink-primary hover:bg-elevated transition-[color,background-color] duration-150"
        >
          <Minus size={14} weight="bold" />
        </button>
        <button
          type="button"
          onClick={toggleMaximize}
          title={maximized ? t("Restore") : t("Maximize")}
          aria-label={maximized ? t("Restore") : t("Maximize")}
          className="w-8 h-8 rounded-md flex items-center justify-center text-ink-secondary hover:text-ink-primary hover:bg-elevated transition-[color,background-color] duration-150"
        >
          {maximized ? <Copy size={13} weight="bold" /> : <Square size={13} weight="bold" />}
        </button>
        <button
          type="button"
          onClick={() => win.close().catch(() => {})}
          title={t("Close")}
          aria-label={t("Close")}
          className="w-8 h-8 rounded-md flex items-center justify-center text-ink-secondary hover:bg-red-600 hover:text-white transition-[color,background-color] duration-150"
        >
          <X size={14} weight="bold" />
        </button>
      </div>
    </header>
  );
}
