import { useEffect, useMemo, useRef, useState } from "react";
import { motion } from "motion/react";
import { open } from "@tauri-apps/plugin-dialog";
import {
  ClockCounterClockwise,
  FileArchive,
  FolderOpen,
  GearSix,
  MagnifyingGlass,
  ShieldCheck,
  Sun,
} from "@phosphor-icons/react";
import { useUIStore } from "../state/uiStore";
import { useExplorerStore } from "../state/explorerStore";
import { useSettingsStore } from "../state/settingsStore";
import { useI18n } from "../hooks/useI18n";
import { tauriInvoke } from "../lib/tauri";
import { ARCHIVE_EXTENSIONS, basename } from "../lib/format";
import type { ThemeMode } from "../types";

interface PaletteItem {
  id: string;
  label: string;
  hint?: string;
  Icon: typeof FolderOpen;
  run: () => void;
}

export default function CommandPalette() {
  const { t } = useI18n();
  const isOpen = useUIStore((s) => s.commandPaletteOpen);
  const setOpen = useUIStore((s) => s.setCommandPaletteOpen);
  const setPage = useUIStore((s) => s.setPage);
  const setSettingsOpen = useUIStore((s) => s.setSettingsOpen);
  const recentArchives = useUIStore((s) => s.recentArchives);
  const archivePath = useExplorerStore((s) => s.archivePath);
  const theme = useSettingsStore((s) => s.theme);
  const setTheme = useSettingsStore((s) => s.setTheme);

  const [query, setQuery] = useState("");
  const [selectedIdx, setSelectedIdx] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (isOpen) {
      setQuery("");
      setSelectedIdx(0);
      setTimeout(() => inputRef.current?.focus(), 20);
    }
  }, [isOpen]);

  const items = useMemo<PaletteItem[]>(() => {
    const close = () => setOpen(false);

    const list: PaletteItem[] = [
      {
        id: "act-open",
        label: t("Open Archive"),
        hint: "Ctrl+O",
        Icon: FolderOpen,
        run: () => {
          close();
          open({
            multiple: false,
            filters: [{ name: "Archives", extensions: ARCHIVE_EXTENSIONS }],
          }).then((selected) => {
            if (typeof selected === "string" && selected) {
              setPage("explorer");
              useExplorerStore.getState().openArchive(selected);
            }
          });
        },
      },
      {
        id: "act-compress",
        label: t("Create Archive"),
        hint: "Ctrl+N",
        Icon: FileArchive,
        run: () => {
          close();
          setPage("compress");
        },
      },
      ...(archivePath
        ? [
            {
              id: "act-test",
              label: `${t("Test Integrity")}: ${basename(archivePath)}`,
              Icon: ShieldCheck,
              run: () => {
                close();
                setPage("explorer");
                useExplorerStore.getState().runIntegrityTest();
              },
            },
          ]
        : []),
      {
        id: "act-settings",
        label: t("Settings"),
        hint: "Ctrl+,",
        Icon: GearSix,
        run: () => {
          close();
          setSettingsOpen(true);
        },
      },
      {
        id: "act-theme",
        label: `${t("Appearance")}: ${theme === "dark" ? t("Light") : t("Dark")}`,
        Icon: Sun,
        run: () => {
          const next: ThemeMode = theme === "dark" ? "light" : "dark";
          setTheme(next);
          tauriInvoke("set_theme", { theme: next }).catch(() => {});
          close();
        },
      },
      {
        id: "nav-explorer",
        label: t("Browse"),
        hint: "Ctrl+1",
        Icon: FolderOpen,
        run: () => {
          close();
          setPage("explorer");
        },
      },
      {
        id: "nav-compress",
        label: t("Pack"),
        hint: "Ctrl+2",
        Icon: FileArchive,
        run: () => {
          close();
          setPage("compress");
        },
      },
    ];

    for (const recent of recentArchives.slice(0, 6)) {
      list.push({
        id: `recent-${recent}`,
        label: basename(recent),
        hint: recent,
        Icon: ClockCounterClockwise,
        run: () => {
          close();
          setPage("explorer");
          useExplorerStore.getState().openArchive(recent);
        },
      });
    }

    return list;
  }, [t, setOpen, setPage, setSettingsOpen, recentArchives, archivePath, theme, setTheme]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return items;
    return items.filter(
      (item) =>
        item.label.toLowerCase().includes(q) || (item.hint?.toLowerCase().includes(q) ?? false),
    );
  }, [items, query]);

  useEffect(() => {
    setSelectedIdx(0);
  }, [query]);

  if (!isOpen) return null;

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setSelectedIdx((i) => (filtered.length ? (i + 1) % filtered.length : 0));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setSelectedIdx((i) => (filtered.length ? (i - 1 + filtered.length) % filtered.length : 0));
    } else if (e.key === "Enter" && filtered[selectedIdx]) {
      e.preventDefault();
      filtered[selectedIdx].run();
    } else if (e.key === "Escape") {
      e.preventDefault();
      setOpen(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/40 dark:bg-black/60 backdrop-blur-[6px] flex items-start justify-center pt-[14vh] px-4"
      onClick={() => setOpen(false)}
    >
      <motion.div
        initial={{ opacity: 0, scale: 0.98, y: -6 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        transition={{ duration: 0.14, ease: [0.22, 1, 0.36, 1] }}
        className="modal-surface w-full max-w-md overflow-hidden"
        onClick={(e) => e.stopPropagation()}
        onKeyDown={handleKeyDown}
      >
        <div className="flex items-center gap-2.5 px-4 h-11 border-b border-line-subtle bg-subtle/45">
          <MagnifyingGlass size={15} className="text-ink-muted shrink-0" />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={t("Search commands or recent archives...")}
            className="flex-1 bg-transparent text-[13px] text-ink-primary placeholder:text-ink-muted focus:outline-none"
          />
          <span className="px-1.5 py-0.5 rounded bg-base border border-line-subtle text-[10.5px] font-mono text-ink-muted">
            Esc
          </span>
        </div>

        <div className="max-h-72 overflow-y-auto py-1.5">
          {filtered.length === 0 ? (
            <div className="px-4 py-7 text-center text-[12.5px] text-ink-muted">
              {t("No matching commands")}
            </div>
          ) : (
            filtered.map((item, idx) => {
              const active = idx === selectedIdx;
              const Icon = item.Icon;
              return (
                <button
                  key={item.id}
                  type="button"
                  onMouseEnter={() => setSelectedIdx(idx)}
                  onClick={item.run}
                  className={`w-[calc(100%-12px)] mx-1.5 rounded-lg flex items-center gap-2.5 px-3 py-2 text-left text-[13px] transition-colors duration-100 ${
                    active ? "bg-accent-soft text-accent-fg font-medium" : "text-ink-primary hover:bg-hover"
                  }`}
                >
                  <Icon size={15} className="shrink-0" />
                  <span className="truncate">{item.label}</span>
                  {item.hint && (
                    <span className="ml-auto text-[11px] font-mono text-ink-muted truncate max-w-[180px] tabular-nums">
                      {item.hint}
                    </span>
                  )}
                </button>
              );
            })
          )}
        </div>
      </motion.div>
    </div>
  );
}
