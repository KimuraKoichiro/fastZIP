import { useEffect, useState } from "react";
import { getCurrentWindow } from "@tauri-apps/api/window";
import { motion } from "motion/react";
import { Copy, Desktop, GearSix, Minus, Moon, Square, Sun, X } from "@phosphor-icons/react";
import { BrandMark } from "./BrandMark";
import { useUIStore } from "../state/uiStore";
import { useSettingsStore } from "../state/settingsStore";
import { useExplorerStore } from "../state/explorerStore";
import { useCompressStore } from "../state/compressStore";
import { useI18n } from "../hooks/useI18n";
import { tauriInvoke } from "../lib/tauri";
import { basename } from "../lib/format";
import type { PageKey, ThemeMode } from "../types";

const NAV_ITEMS: { key: PageKey; labelKey: string }[] = [
  { key: "explorer", labelKey: "Browse" },
  { key: "compress", labelKey: "Pack" },
];

export default function TitleBar() {
  const [maximized, setMaximized] = useState(false);
  const { t } = useI18n();
  const activePage = useUIStore((s) => s.activePage);
  const setPage = useUIStore((s) => s.setPage);
  const setSettingsOpen = useUIStore((s) => s.setSettingsOpen);
  const archivePath = useExplorerStore((s) => s.archivePath);
  const closeArchive = useExplorerStore((s) => s.closeArchive);
  const sources = useCompressStore((s) => s.sources);
  const theme = useSettingsStore((s) => s.theme);
  const setTheme = useSettingsStore((s) => s.setTheme);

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
      className="relative z-10 h-10 bg-chrome border-b border-line-subtle grid grid-cols-[1fr_auto_1fr] items-center gap-2 pl-3.5 pr-0 select-none shrink-0"
    >
      {/* Left: Brand Mark + Active Archive Name */}
      <div className="flex items-center gap-2 min-w-0">
        <div className="flex items-center gap-2 pointer-events-none text-ink-primary shrink-0">
          <BrandMark size={18} />
          <span className="text-[13px] font-semibold tracking-[-0.01em] whitespace-nowrap">
            FastZIP
          </span>
        </div>

        {activePage === "explorer" && archivePath && (
          <div
            data-tauri-drag-region="false"
            onDoubleClick={(e) => e.stopPropagation()}
            className="hidden sm:inline-flex items-center gap-1 text-[12px] text-ink-muted min-w-0 max-w-[240px]"
          >
            <span className="text-line-strong">/</span>
            <span className="truncate font-medium text-ink-secondary" title={archivePath}>
              {basename(archivePath)}
            </span>
            <button
              type="button"
              onClick={closeArchive}
              title={t("Close Archive")}
              aria-label={t("Close Archive")}
              className="p-0.5 rounded hover:bg-hover text-ink-muted hover:text-ink-primary transition-colors duration-100"
            >
              <X size={11} weight="bold" />
            </button>
          </div>
        )}
      </div>

      {/* Center: Compact 2-Mode Switcher */}
      <nav
        aria-label="Primary navigation"
        onDoubleClick={(e) => e.stopPropagation()}
        data-tauri-drag-region="false"
        className="flex items-center p-0.5 rounded-lg bg-hover/80 border border-line-subtle shrink-0"
      >
        {NAV_ITEMS.map(({ key, labelKey }) => {
          const active = activePage === key;
          return (
            <button
              key={key}
              type="button"
              onClick={() => setPage(key)}
              className={`relative px-3.5 py-1 rounded-md inline-flex items-center gap-1.5 text-[12.5px] whitespace-nowrap transition-colors duration-150 ${
                active ? "font-medium text-ink-primary" : "text-ink-secondary hover:text-ink-primary"
              }`}
            >
              {active && (
                <motion.span
                  layoutId="fastzip-mode-pill"
                  transition={{ type: "spring", stiffness: 520, damping: 38 }}
                  className="absolute inset-0 rounded-[5px] bg-base shadow-xs border border-line-subtle"
                />
              )}
              <span className="relative z-10">{t(labelKey)}</span>
              {key === "compress" && sources.length > 0 && (
                <span className="relative z-10 px-1.5 py-px rounded bg-accent-soft text-[11px] font-medium text-accent-fg tabular-nums">
                  {sources.length}
                </span>
              )}
            </button>
          );
        })}
      </nav>

      {/* Right: Settings, Theme & Window Controls */}
      <div
        className="flex items-center justify-self-end h-full shrink-0"
        onDoubleClick={(e) => e.stopPropagation()}
        data-tauri-drag-region="false"
      >
        <div className="flex items-center gap-1 pr-2">
          <button
            type="button"
            onClick={() => setSettingsOpen(true)}
            title={`${t("Settings")} (Ctrl+,)`}
            aria-label={t("Settings")}
            className="w-7 h-7 rounded-md flex items-center justify-center text-ink-secondary hover:text-ink-primary hover:bg-hover transition-colors duration-100"
          >
            <GearSix size={15} />
          </button>

          <button
            type="button"
            onClick={cycleTheme}
            title={`${t("Appearance")}: ${t(theme.charAt(0).toUpperCase() + theme.slice(1))}`}
            aria-label={t("Appearance")}
            className="w-7 h-7 rounded-md flex items-center justify-center text-ink-secondary hover:text-ink-primary hover:bg-hover transition-colors duration-100"
          >
            {theme === "dark" ? (
              <Moon size={15} />
            ) : theme === "light" ? (
              <Sun size={15} />
            ) : (
              <Desktop size={15} />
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
            className="w-10 h-full flex items-center justify-center text-ink-secondary hover:text-ink-primary hover:bg-hover transition-colors duration-100"
          >
            <Minus size={12} weight="bold" />
          </button>
          <button
            type="button"
            onClick={toggleMaximize}
            title={maximized ? t("Restore") : t("Maximize")}
            aria-label={maximized ? t("Restore") : t("Maximize")}
            className="w-10 h-full flex items-center justify-center text-ink-secondary hover:text-ink-primary hover:bg-hover transition-colors duration-100"
          >
            {maximized ? <Copy size={11} weight="bold" /> : <Square size={11} weight="bold" />}
          </button>
          <button
            type="button"
            onClick={() => win.close().catch(() => {})}
            title={t("Close")}
            aria-label={t("Close")}
            className="w-10 h-full flex items-center justify-center text-ink-secondary hover:bg-red-600 hover:text-white transition-colors duration-100"
          >
            <X size={12} weight="bold" />
          </button>
        </div>
      </div>
    </header>
  );
}
