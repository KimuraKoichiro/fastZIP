import { useEffect } from "react";
import { getCurrentWebview } from "@tauri-apps/api/webview";
import { isArchivePath } from "../lib/format";
import { useUIStore } from "../state/uiStore";
import { useExplorerStore } from "../state/explorerStore";
import { useCompressStore } from "../state/compressStore";
import { useLogStore } from "../state/logStore";

export function useGlobalDragDrop() {
  const setDragOver = useUIStore((s) => s.setDragOver);
  const setPage = useUIStore((s) => s.setPage);

  useEffect(() => {
    let active = true;
    let unlisten: (() => void) | undefined;

    getCurrentWebview()
      .onDragDropEvent((event) => {
        if (!active) return;
        const payload = event.payload;
        if (payload.type === "enter" || payload.type === "over") {
          setDragOver(true);
        } else if (payload.type === "leave") {
          setDragOver(false);
        } else if (payload.type === "drop") {
          setDragOver(false);
          const paths = payload.paths;
          if (!paths || paths.length === 0) return;

          const currentPage = useUIStore.getState().activePage;
          if (paths.length === 1 && isArchivePath(paths[0]) && currentPage !== "compress") {
            setPage("explorer");
            useExplorerStore.getState().openArchive(paths[0]);
            useLogStore.getState().pushLog(`Dropped archive: ${paths[0]}`, "info", "drop");
          } else {
            useCompressStore.getState().addPaths(paths);
            setPage("compress");
            useLogStore
              .getState()
              .pushLog(`Staged ${paths.length} dropped item(s) for compression`, "info", "drop");
          }
        }
      })
      .then((fn) => {
        if (active) unlisten = fn;
        else fn();
      })
      .catch(() => {});

    return () => {
      active = false;
      if (unlisten) unlisten();
    };
  }, [setDragOver, setPage]);
}
