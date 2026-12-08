import { useEffect } from "react";
import { open } from "@tauri-apps/plugin-dialog";
import { ARCHIVE_EXTENSIONS } from "../lib/format";
import { useUIStore } from "../state/uiStore";
import { useExplorerStore } from "../state/explorerStore";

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

      if (mod && e.key === ",") {
        e.preventDefault();
        const ui = useUIStore.getState();
        ui.setSettingsOpen(!ui.settingsOpen);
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

      if (mod && e.key === "1") {
        e.preventDefault();
        useUIStore.getState().setPage("explorer");
        return;
      }

      if (mod && e.key === "2") {
        e.preventDefault();
        useUIStore.getState().setPage("compress");
        return;
      }

      if (e.key === "Escape") {
        const ui = useUIStore.getState();
        if (ui.commandPaletteOpen) {
          ui.setCommandPaletteOpen(false);
          return;
        }
        if (ui.settingsOpen) {
          ui.setSettingsOpen(false);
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
