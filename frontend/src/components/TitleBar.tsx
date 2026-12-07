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
  FolderOpen,
  FileArchive,
  HardDrives,
  ListChecks,
  Gauge,
  TerminalWindow,
  GearSix,
} from "@phosphor-icons/react";
import appIcon from "../assets/fastzip-icon.png";
import { useUIStore } from "../state/uiStore";
import { useSettingsStore } from "../state/settingsStore";
import { useTaskStore } from "../state/taskStore";
import { useExplorerStore } from "../state/explorerStore";
import { useCompressStore } from "../state/compressStore";
import { useI18n } from "../hooks/useI18n";
import { tauriInvoke } from "../lib/tauri";
import { basename } from "../lib/format";
import type { PageKey, ThemeMode } from "../types";

const NAV_ITEMS: { key: PageKey; labelKey: string; Icon: typeof FolderOpen }[] = [
  { key: "explorer", labelKey: "Explorer", Icon: FolderOpen },
  { key: "compress", labelKey: "Compress", Icon: FileArchive },
  { key: "files", labelKey: "File Manager", Icon: HardDrives },
  { key: "tasks", labelKey: "Tasks", Icon: ListChecks },
  { key: "benchmark", labelKey: "Benchmark", Icon: Gauge },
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
    const order: ThemeMode[] = ["dark", "light", "system"];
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
      className="h-12 bg-surface border-b border-line-subtle flex items-center justify-between gap-2 px-3 select-none shrink-0"
    >
      {/* Left: Brand Identity + Active Archive Chip */}
      <div className="flex items-center gap-2.5 min-w-0 shrink-0">
        <div className="flex items-center gap-2 pointer-events-none">
          <img src={appIcon} alt="FastZIP" className="w-5 h-5 rounded-sm object-contain shrink-0" />
          <span className="font-display text-[13.5px] font-bold tracking-tight text-ink-primary whitespace-nowrap">
            FastZIP
          </span>
        </div>

        {activePage === "explorer" && archivePath && (
          <div
            data-tauri-drag-region="false"
            onDoubleClick={(e) => e.stopPropagation()}
            className="hidden lg:inline-flex items-center gap-1.5 pl-2 pr-1 h-6 rounded-sm bg-elevated border border-line-subtle max-w-[190px]"
          >
            <span className="font-mono text-[11px] text-ink-secondary truncate" title={archivePath}>
              {basename(archivePath)}
            </span>
            <button
              type="button"
              onClick={closeArchive}
              title={t("Close Archive")}
              aria-label={t("Close Archive")}
              className="p-0.5 rounded-sm text-ink-muted hover:text-ink-primary hover:bg-hover transition-colors"
            >
              <X size={11} weight="bold" />
            </button>
          </div>
        )}
      </div>

      {/* Center: Segmented Precision Navigation Rail */}
      <nav
        aria-label="Primary Navigation"
        onDoubleClick={(e) => e.stopPropagation()}
        data-tauri-drag-region="false"
        className="flex items-center gap-0.5 bg-elevated/90 border border-line-subtle rounded-lg p-0.5 shrink-0"
      >
        {NAV_ITEMS.map(({ key, labelKey, Icon }) => {
          const active = activePage === key;
          return (
            <button
              key={key}
              type="button"
              onClick={() => setPage(key)}
              className={`relative h-[30px] px-2.5 rounded-md flex items-center gap-1.5 text-[12px] font-medium whitespace-nowrap transition-colors ${
                active
                  ? "bg-surface text-ink-primary border border-line-subtle shadow-sm"
                  : "border border-transparent text-ink-secondary hover:text-ink-primary hover:bg-hover/70"
              }`}
            >
              <Icon
                size={14}
                weight={active ? "fill" : "regular"}
                className={active ? "text-accent" : "shrink-0"}
              />
              <span>{t(labelKey)}</span>

              {key === "compress" && sources.length > 0 && (
                <span className="px-1 py-px rounded-sm bg-accent-soft text-accent-fg font-mono text-[10px] font-semibold tabular-nums">
                  {sources.length}
                </span>
              )}

              {key === "tasks" && runningTasks.length > 0 && (
                <span className="inline-flex items-center gap-1 px-1 py-px rounded-sm bg-accent-soft text-accent-fg font-mono text-[10px] font-semibold tabular-nums">
                  <CircleNotch size={10} weight="bold" className="animate-spin" />
                  <span>{runningTasks.length}</span>
                </span>
              )}

              {active && (
                <span
                  aria-hidden="true"
                  className="absolute -bottom-[1px] left-2.5 right-2.5 h-[2px] rounded-full bg-accent"
                />
              )}
            </button>
          );
        })}
      </nav>

      {/* Right: Command Palette + Logs + Settings + Theme + Window Controls */}
      <div
        className="flex items-center h-full gap-1 shrink-0"
        onDoubleClick={(e) => e.stopPropagation()}
        data-tauri-drag-region="false"
      >
        <button
          type="button"
          onClick={() => setCommandPaletteOpen(true)}
          title={`${t("Command Palette")} (Ctrl+K)`}
          className="hidden md:inline-flex items-center gap-1.5 px-2.5 h-7 rounded-md bg-elevated hover:bg-hover border border-line-subtle text-[11px] text-ink-muted hover:text-ink-primary transition-colors mr-0.5"
        >
          <MagnifyingGlass size={12} weight="bold" />
          <kbd className="font-mono text-[10px] text-ink-secondary">Ctrl+K</kbd>
        </button>

        <button
          type="button"
          onClick={() => setPage("logs")}
          title={`${t("Logs")} (Ctrl+6)`}
          aria-label={t("Logs")}
          className={`w-7 h-7 rounded-md flex items-center justify-center transition-colors ${
            activePage === "logs"
              ? "bg-accent-soft text-accent-fg border border-accent/25"
              : "text-ink-secondary hover:text-ink-primary hover:bg-hover"
          }`}
        >
          <TerminalWindow size={15} weight={activePage === "logs" ? "fill" : "regular"} />
        </button>

        <button
          type="button"
          onClick={() => setPage("settings")}
          title={`${t("Settings")} (Ctrl+7)`}
          aria-label={t("Settings")}
          className={`w-7 h-7 rounded-md flex items-center justify-center transition-colors ${
            activePage === "settings"
              ? "bg-accent-soft text-accent-fg border border-accent/25"
              : "text-ink-secondary hover:text-ink-primary hover:bg-hover"
          }`}
        >
          <GearSix size={15} weight={activePage === "settings" ? "fill" : "regular"} />
        </button>

        <button
          type="button"
          onClick={cycleTheme}
          title={`${t("Appearance")}: ${theme}`}
          aria-label={t("Appearance")}
          className="w-7 h-7 rounded-md flex items-center justify-center text-ink-secondary hover:text-ink-primary hover:bg-hover transition-colors"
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
          className="w-8 h-7 rounded-md flex items-center justify-center text-ink-secondary hover:text-ink-primary hover:bg-hover transition-colors"
        >
          <Minus size={14} weight="bold" />
        </button>
        <button
          type="button"
          onClick={toggleMaximize}
          title={maximized ? t("Restore") : t("Maximize")}
          aria-label={maximized ? t("Restore") : t("Maximize")}
          className="w-8 h-7 rounded-md flex items-center justify-center text-ink-secondary hover:text-ink-primary hover:bg-hover transition-colors"
        >
          {maximized ? <Copy size={13} weight="bold" /> : <Square size={13} weight="bold" />}
        </button>
        <button
          type="button"
          onClick={() => win.close().catch(() => {})}
          title={t("Close")}
          aria-label={t("Close")}
          className="w-8 h-7 rounded-md flex items-center justify-center text-ink-secondary hover:bg-red-600 hover:text-white transition-colors"
        >
          <X size={14} weight="bold" />
        </button>
      </div>
    </header>
  );
}
