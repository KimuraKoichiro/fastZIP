import { useEffect, useState } from "react";
import { getCurrentWindow } from "@tauri-apps/api/window";
import { motion } from "motion/react";
import {
  Copy,
  Desktop,
  FileArchive,
  GearSix,
  MagnifyingGlass,
  Minus,
  Moon,
  Square,
  Sun,
  X,
} from "@phosphor-icons/react";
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
  const setCommandPaletteOpen = useUIStore((s) => s.setCommandPaletteOpen);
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
      className="relative z-10 h-11 bg-transparent grid grid-cols-[1fr_auto_1fr] items-center gap-2 pl-4 pr-0 select-none shrink-0"
    >
      {/* Left: Brand Mark + @mention-style Active Archive Capsule */}
      <div className="flex items-center gap-2.5 min-w-0">
        <div className="flex items-center gap-2 pointer-events-none text-ink-primary shrink-0">
          <BrandMark size={20} />
          <span className="text-[13.5px] font-semibold tracking-[-0.02em] whitespace-nowrap">
            FastZIP
          </span>
        </div>

        {activePage === "explorer" && archivePath && (
          <div
            data-tauri-drag-region="false"
            onDoubleClick={(e) => e.stopPropagation()}
            className="hidden sm:inline-flex items-center gap-1.5 lark-mention pl-2 pr-1 py-0.5 text-[12px] font-medium min-w-0 max-w-[240px]"
          >
            <FileArchive size={13} weight="duotone" className="shrink-0" />
            <span className="truncate" title={archivePath}>
              {basename(archivePath)}
            </span>
            <button
              type="button"
              onClick={closeArchive}
              title={t("Close Archive")}
              aria-label={t("Close Archive")}
              className="p-0.5 rounded-full hover:bg-accent/20 transition-colors duration-100"
            >
              <X size={11} weight="bold" />
            </button>
          </div>
        )}
      </div>

      {/* Center: Feishu Bitable Underline View Tabs */}
      <nav
        aria-label="Primary navigation"
        onDoubleClick={(e) => e.stopPropagation()}
        data-tauri-drag-region="false"
        className="flex items-stretch h-11 gap-1 shrink-0"
      >
        {NAV_ITEMS.map(({ key, labelKey }) => {
          const active = activePage === key;
          return (
            <button
              key={key}
              type="button"
              onClick={() => setPage(key)}
              className={`relative px-3.5 inline-flex items-center gap-1.5 text-[13px] whitespace-nowrap transition-colors duration-150 ${
                active
                  ? "font-semibold text-accent-fg"
                  : "font-medium text-ink-secondary hover:text-ink-primary"
              }`}
            >
              <span>{t(labelKey)}</span>
              {key === "compress" && sources.length > 0 && (
                <span className="lark-tag lark-tag-blue tabular-nums">{sources.length}</span>
              )}
              {active && (
                <motion.span
                  layoutId="fastzip-mode-underline"
                  transition={{ type: "spring", stiffness: 540, damping: 40 }}
                  className="absolute bottom-[3px] left-2.5 right-2.5 h-[2px] rounded-full bg-accent"
                />
              )}
            </button>
          );
        })}
      </nav>

      {/* Right: Quiet Monochrome Actions + Native Window Controls */}
      <div
        className="flex items-center justify-self-end h-full shrink-0"
        onDoubleClick={(e) => e.stopPropagation()}
        data-tauri-drag-region="false"
      >
        <div className="flex items-center gap-0.5 pr-2">
          <button
            type="button"
            onClick={() => setCommandPaletteOpen(true)}
            title={`${t("Command Palette")} (Ctrl+K)`}
            aria-label={t("Command Palette")}
            className="w-7 h-7 rounded-[6px] flex items-center justify-center text-ink-secondary hover:text-ink-primary hover:bg-hover transition-colors duration-100"
          >
            <MagnifyingGlass size={14} />
          </button>

          <button
            type="button"
            onClick={() => setSettingsOpen(true)}
            title={`${t("Settings")} (Ctrl+,)`}
            aria-label={t("Settings")}
            className="w-7 h-7 rounded-[6px] flex items-center justify-center text-ink-secondary hover:text-ink-primary hover:bg-hover transition-colors duration-100"
          >
            <GearSix size={15} />
          </button>

          <button
            type="button"
            onClick={cycleTheme}
            title={`${t("Appearance")}: ${t(theme.charAt(0).toUpperCase() + theme.slice(1))}`}
            aria-label={t("Appearance")}
            className="w-7 h-7 rounded-[6px] flex items-center justify-center text-ink-secondary hover:text-ink-primary hover:bg-hover transition-colors duration-100"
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
            className="w-10 h-full flex items-center justify-center text-ink-secondary hover:bg-[#F54A45] hover:text-white transition-colors duration-100"
          >
            <X size={12} weight="bold" />
          </button>
        </div>
      </div>
    </header>
  );
}
