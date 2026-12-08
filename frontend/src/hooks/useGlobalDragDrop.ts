import { useEffect } from "react";
import { getCurrentWebview } from "@tauri-apps/api/webview";
import { isArchivePath } from "../lib/format";
import { useUIStore } from "../state/uiStore";
import { useExplorerStore } from "../state/explorerStore";
import { useCompressStore } from "../state/compressStore";
import { useCompareStore } from "../state/compareStore";
import { useLogStore } from "../state/logStore";
import { playShelfDrop } from "../lib/tactileSound";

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
          if (paths.length === 2 && isArchivePath(paths[0]) && isArchivePath(paths[1])) {
            useCompareStore.getState().setPair(paths[0], paths[1]);
            setPage("compare");
            useCompareStore.getState().runDiff();
            useLogStore
              .getState()
              .pushLog(`Comparing archives: ${paths[0]} vs ${paths[1]}`, "info", "drop");
          } else if (paths.length === 1 && isArchivePath(paths[0]) && currentPage === "compare") {
            const cmp = useCompareStore.getState();
            if (!cmp.leftPath) {
              cmp.setLeftPath(paths[0]);
            } else {
              cmp.setRightPath(paths[0]);
              cmp.runDiff();
            }
          } else if (paths.length === 1 && isArchivePath(paths[0]) && currentPage !== "compress") {
            setPage("explorer");
            useExplorerStore.getState().openArchive(paths[0]);
            useLogStore.getState().pushLog(`Dropped archive: ${paths[0]}`, "info", "drop");
          } else {
            useCompressStore.getState().addPaths(paths);
            playShelfDrop();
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
