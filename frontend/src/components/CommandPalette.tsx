import { useEffect, useMemo, useRef, useState } from "react";
import { motion } from "motion/react";
import { open } from "@tauri-apps/plugin-dialog";
import {
  MagnifyingGlass,
  FolderOpen,
  FileArchive,
  HardDrives,
  ListChecks,
  Gauge,
  TerminalWindow,
  GearSix,
  Sun,
  ShieldCheck,
  ClockCounterClockwise,
  GitDiff,
  SpeakerHigh,
} from "@phosphor-icons/react";
import { useUIStore } from "../state/uiStore";
import { useExplorerStore } from "../state/explorerStore";
import { useSettingsStore } from "../state/settingsStore";
import { useI18n } from "../hooks/useI18n";
import { tauriInvoke } from "../lib/tauri";
import { isSoundEnabled, setSoundEnabled, playTick } from "../lib/tactileSound";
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
        id: "act-sound",
        label: `${t("Tactile Sound Cues")}: ${isSoundEnabled() ? t("On") : t("Off")}`,
        Icon: SpeakerHigh,
        run: () => {
          const next = !isSoundEnabled();
          setSoundEnabled(next);
          if (next) playTick();
          close();
        },
      },
      {
        id: "nav-explorer",
        label: t("Explorer"),
        hint: "Ctrl+1",
        Icon: FolderOpen,
        run: () => {
          close();
          setPage("explorer");
        },
      },
      {
        id: "nav-compress",
        label: t("Compress"),
        hint: "Ctrl+2",
        Icon: FileArchive,
        run: () => {
          close();
          setPage("compress");
        },
      },
      {
        id: "nav-compare",
        label: t("Compare Archives"),
        hint: "Ctrl+3",
        Icon: GitDiff,
        run: () => {
          close();
          setPage("compare");
        },
      },
      {
        id: "nav-files",
        label: t("File Manager"),
        hint: "Ctrl+4",
        Icon: HardDrives,
        run: () => {
          close();
          setPage("files");
        },
      },
      {
        id: "nav-tasks",
        label: t("Tasks"),
        hint: "Ctrl+5",
        Icon: ListChecks,
        run: () => {
          close();
          setPage("tasks");
        },
      },
      {
        id: "nav-benchmark",
        label: t("Benchmark"),
        hint: "Ctrl+6",
        Icon: Gauge,
        run: () => {
          close();
          setPage("benchmark");
        },
      },
      {
        id: "nav-logs",
        label: t("Logs"),
        hint: "Ctrl+7",
        Icon: TerminalWindow,
        run: () => {
          close();
          setPage("logs");
        },
      },
      {
        id: "nav-settings",
        label: t("Settings"),
        hint: "Ctrl+8",
        Icon: GearSix,
        run: () => {
          close();
          setPage("settings");
        },
      },
    ];

    for (const recent of recentArchives.slice(0, 6)) {
      list.push({
        id: `recent-${recent}`,
        label: `${basename(recent)}`,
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
  }, [t, setOpen, setPage, recentArchives, archivePath, theme, setTheme]);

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
      setSelectedIdx((i) =>
        filtered.length ? (i - 1 + filtered.length) % filtered.length : 0,
      );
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
      className="fixed inset-0 z-50 bg-black/50 backdrop-blur-[4px] flex items-start justify-center pt-[14vh] px-4"
      onClick={() => setOpen(false)}
    >
      <motion.div
        initial={{ opacity: 0, scale: 0.97, y: -8 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        transition={{ duration: 0.16, ease: [0.22, 1, 0.36, 1] }}
        className="w-full max-w-lg bezel-outer rounded-[22px] shadow-modal overflow-hidden"
        onClick={(e) => e.stopPropagation()}
        onKeyDown={handleKeyDown}
      >
        <div className="bezel-inner rounded-[17px] overflow-hidden">
        <div className="flex items-center gap-3 px-4 h-12 border-b border-line-subtle">
          <MagnifyingGlass size={16} className="text-ink-muted shrink-0" />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={t("Search commands or recent archives...")}
            className="flex-1 bg-transparent text-[14px] text-ink-primary placeholder:text-ink-muted focus:outline-none"
          />
          <span className="text-[12px] text-ink-muted tabular-nums">Esc</span>
        </div>

        <div className="max-h-80 overflow-y-auto py-1.5">
          {filtered.length === 0 ? (
            <div className="px-4 py-8 text-center text-[13px] text-ink-muted">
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
                  className={`w-[calc(100%-16px)] mx-2 rounded-xl flex items-center gap-3 px-3.5 py-2.5 text-left text-[14px] transition-colors duration-100 ${
                    active
                      ? "bg-accent-soft text-accent-fg font-medium"
                      : "text-ink-primary hover:bg-hover"
                  }`}
                >
                  <Icon size={16} weight={active ? "fill" : "regular"} className="shrink-0" />
                  <span className="truncate">{item.label}</span>
                  {item.hint && (
                    <span className="ml-auto text-[12px] text-ink-muted truncate max-w-[200px] tabular-nums">
                      {item.hint}
                    </span>
                  )}
                </button>
              );
            })
          )}
        </div>
        </div>
      </motion.div>
    </div>
  );
}
