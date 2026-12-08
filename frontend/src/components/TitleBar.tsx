import { useEffect, useState } from "react";
import { getCurrentWindow } from "@tauri-apps/api/window";
import { motion } from "motion/react";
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
  ListChecks,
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
import { playTick } from "../lib/tactileSound";
import type { PageKey, ThemeMode } from "../types";

const NAV_ITEMS: { key: PageKey; labelKey: string }[] = [
  { key: "explorer", labelKey: "Explorer" },
  { key: "compress", labelKey: "Compress" },
  { key: "compare", labelKey: "Compare" },
  { key: "files", labelKey: "File Manager" },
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
  const runningProgress = (() => {
    if (runningTasks.length === 0) return 0;
    let total = 0;
    let done = 0;
    for (const item of runningTasks) {
      total += item.totalBytes || 0;
      done += item.bytesProcessed || 0;
    }
    return total > 0 ? Math.min(100, Math.round((done / total) * 100)) : 25;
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
    playTick();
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
      className="relative z-10 h-[48px] bg-surface border-b border-line-subtle grid grid-cols-[1fr_auto_1fr] items-center gap-3 pl-4 pr-0 select-none shrink-0"
    >
      {/* Left: Architectural Mark + Active Archive Pill */}
      <div className="flex items-center gap-2.5 min-w-0">
        <div className="flex items-center gap-2 pointer-events-none text-ink-primary shrink-0">
          <FastZipMark size={22} />
          <span className="font-display text-[16px] font-bold tracking-[-0.03em] whitespace-nowrap">
            FastZIP
          </span>
        </div>

        {activePage === "explorer" && archivePath && (
          <div
            data-tauri-drag-region="false"
            onDoubleClick={(e) => e.stopPropagation()}
            className="hidden lg:inline-flex items-center gap-1.5 pl-2.5 pr-1.5 py-1 rounded-full bg-elevated border border-line-subtle text-[12px] text-ink-secondary min-w-0 max-w-[220px]"
          >
            <span className="truncate font-medium text-ink-primary" title={archivePath}>
              {basename(archivePath)}
            </span>
            <button
              type="button"
              onClick={closeArchive}
              title={t("Close Archive")}
              aria-label={t("Close Archive")}
              className="p-0.5 rounded-full text-ink-muted hover:text-ink-primary hover:bg-hover transition-colors duration-150"
            >
              <X size={11} weight="bold" />
            </button>
          </div>
        )}
      </div>

      {/* Center: Integrated Segmented Navigation Pill */}
      <nav
        aria-label="Primary navigation"
        onDoubleClick={(e) => e.stopPropagation()}
        data-tauri-drag-region="false"
        className="flex items-center p-0.5 rounded-full bg-elevated border border-line-subtle shrink-0"
      >
        {NAV_ITEMS.map(({ key, labelKey }) => {
          const active = activePage === key;
          return (
            <button
              key={key}
              type="button"
              onClick={() => {
                if (!active) playTick();
                setPage(key);
              }}
              className={`relative px-3.5 py-1 rounded-full inline-flex items-center gap-1.5 text-[13px] whitespace-nowrap transition-colors duration-150 ${
                active
                  ? "font-semibold text-accent-fg"
                  : "font-medium text-ink-secondary hover:text-ink-primary"
              }`}
            >
              {active && (
                <motion.span
                  layoutId="fastzip-nav-pill"
                  transition={{ type: "spring", stiffness: 460, damping: 34 }}
                  className="absolute inset-0 rounded-full bg-surface border border-line-subtle shadow-sm"
                />
              )}
              <span className="relative z-10">{t(labelKey)}</span>

              {key === "compress" && sources.length > 0 && (
                <span className="relative z-10 px-1.5 py-0.2 rounded-full bg-accent-soft text-[11px] font-semibold text-accent-fg tabular-nums">
                  {sources.length}
                </span>
              )}
            </button>
          );
        })}
      </nav>

      {/* Right: Command Pill, Live Task Ring, Utility Icons & Window Controls */}
      <div
        className="flex items-center justify-self-end h-full shrink-0"
        onDoubleClick={(e) => e.stopPropagation()}
        data-tauri-drag-region="false"
      >
        <div className="flex items-center gap-1 pr-2">
          <button
            type="button"
            onClick={() => {
              playTick();
              setCommandPaletteOpen(true);
            }}
            title={`${t("Command Palette")} (Ctrl+K)`}
            className="hidden md:inline-flex items-center gap-1.5 px-2.5 h-7 rounded-full bg-elevated hover:bg-hover border border-line-subtle text-[12px] text-ink-secondary hover:text-ink-primary transition-colors duration-150 mr-1"
          >
            <MagnifyingGlass size={13} />
            <span className="text-ink-muted tabular-nums font-mono text-[11px]">Ctrl+K</span>
          </button>

          <button
            type="button"
            onClick={() => {
              playTick();
              setPage("tasks");
            }}
            title={`${t("Tasks")} (Ctrl+5)`}
            aria-label={t("Tasks")}
            className={`relative h-8 rounded-full flex items-center justify-center gap-1.5 transition-colors duration-150 ${
              runningTasks.length > 0 ? "px-2.5" : "w-8"
            } ${
              activePage === "tasks"
                ? "bg-accent-soft text-accent-fg border border-accent/30"
                : "text-ink-secondary hover:text-ink-primary hover:bg-elevated"
            }`}
          >
            {runningTasks.length > 0 ? (
              <>
                <svg width="16" height="16" viewBox="0 0 20 20" aria-hidden="true">
                  <circle
                    cx="10"
                    cy="10"
                    r="7"
                    fill="none"
                    stroke="currentColor"
                    strokeOpacity="0.2"
                    strokeWidth="2.2"
                  />
                  <circle
                    cx="10"
                    cy="10"
                    r="7"
                    fill="none"
                    stroke="var(--accent)"
                    strokeWidth="2.2"
                    strokeLinecap="round"
                    strokeDasharray={43.98}
                    strokeDashoffset={43.98 * (1 - runningProgress / 100)}
                    transform="rotate(-90 10 10)"
                  />
                </svg>
                <span className="text-[12px] font-semibold text-accent-fg tabular-nums">
                  {runningTasks.length}
                </span>
              </>
            ) : (
              <ListChecks size={16} weight={activePage === "tasks" ? "fill" : "regular"} />
            )}
          </button>

          <button
            type="button"
            onClick={() => {
              playTick();
              setPage("logs");
            }}
            title={`${t("Logs")} (Ctrl+7)`}
            aria-label={t("Logs")}
            className={`w-8 h-8 rounded-full flex items-center justify-center transition-colors duration-150 ${
              activePage === "logs"
                ? "bg-accent-soft text-accent-fg"
                : "text-ink-secondary hover:text-ink-primary hover:bg-elevated"
            }`}
          >
            <TerminalWindow size={16} weight={activePage === "logs" ? "fill" : "regular"} />
          </button>

          <button
            type="button"
            onClick={() => {
              playTick();
              setPage("settings");
            }}
            title={`${t("Settings")} (Ctrl+8)`}
            aria-label={t("Settings")}
            className={`w-8 h-8 rounded-full flex items-center justify-center transition-colors duration-150 ${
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
            className="w-8 h-8 rounded-full flex items-center justify-center text-ink-secondary hover:text-ink-primary hover:bg-elevated transition-colors duration-150"
          >
            {theme === "dark" ? (
              <Moon size={16} weight="regular" />
            ) : theme === "light" ? (
              <Sun size={16} weight="regular" />
            ) : (
              <Desktop size={16} weight="regular" />
            )}
          </button>
        </div>

        <div className="w-px h-4 bg-line-subtle" />

        <div className="flex items-stretch h-full">
          <button
            type="button"
            onClick={() => win.minimize().catch(() => {})}
            title={t("Minimize")}
            aria-label={t("Minimize")}
            className="w-11 h-full flex items-center justify-center text-ink-secondary hover:text-ink-primary hover:bg-hover transition-colors duration-150"
          >
            <Minus size={13} weight="bold" />
          </button>
          <button
            type="button"
            onClick={toggleMaximize}
            title={maximized ? t("Restore") : t("Maximize")}
            aria-label={maximized ? t("Restore") : t("Maximize")}
            className="w-11 h-full flex items-center justify-center text-ink-secondary hover:text-ink-primary hover:bg-hover transition-colors duration-150"
          >
            {maximized ? <Copy size={12} weight="bold" /> : <Square size={12} weight="bold" />}
          </button>
          <button
            type="button"
            onClick={() => win.close().catch(() => {})}
            title={t("Close")}
            aria-label={t("Close")}
            className="w-11 h-full flex items-center justify-center text-ink-secondary hover:bg-red-600 hover:text-white transition-colors duration-150"
          >
            <X size={13} weight="bold" />
          </button>
        </div>
      </div>
    </header>
  );
}
