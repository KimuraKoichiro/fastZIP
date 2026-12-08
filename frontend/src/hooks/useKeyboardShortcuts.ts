import { useEffect } from "react";
import { open } from "@tauri-apps/plugin-dialog";
import { ARCHIVE_EXTENSIONS } from "../lib/format";
import { useUIStore } from "../state/uiStore";
import { useExplorerStore } from "../state/explorerStore";
import type { PageKey } from "../types";

const PAGE_ORDER: PageKey[] = [
  "explorer",
  "compress",
  "compare",
  "files",
  "tasks",
  "benchmark",
  "logs",
  "settings",
];

export function useKeyboardShortcuts() {
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const mod = e.ctrlKey || e.metaKey;

      if (mod && e.key.toLowerCase() === "k") {
        e.preventDefault();
        const ui = useUIStore.getState();
        ui.setCommandPaletteOpen(!ui.commandPaletteOpen);
        return;
      }

      if (mod && e.key.toLowerCase() === "o") {
        e.preventDefault();
        open({
          multiple: false,
          filters: [{ name: "Archives", extensions: ARCHIVE_EXTENSIONS }],
        }).then((selected) => {
          if (typeof selected === "string" && selected) {
            useUIStore.getState().setPage("explorer");
            useExplorerStore.getState().openArchive(selected);
          }
        });
        return;
      }

      if (mod && e.key.toLowerCase() === "n") {
        e.preventDefault();
        useUIStore.getState().setPage("compress");
        return;
      }

      if (mod && /^[1-8]$/.test(e.key)) {
        e.preventDefault();
        const idx = Number(e.key) - 1;
        if (PAGE_ORDER[idx]) {
          useUIStore.getState().setPage(PAGE_ORDER[idx]);
        }
        return;
      }

      if (e.key === "Escape") {
        const ui = useUIStore.getState();
        if (ui.commandPaletteOpen) {
          ui.setCommandPaletteOpen(false);
          return;
        }
        const explorer = useExplorerStore.getState();
        if (explorer.preview || explorer.previewLoading || explorer.previewError) {
          explorer.closePreview();
        }
      }
    };

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);
}
