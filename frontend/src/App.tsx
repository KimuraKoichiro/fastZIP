import { useEffect } from "react";
import { AnimatePresence, motion } from "motion/react";
import { useTheme } from "./hooks/useTheme";
import { useGlobalTaskEvents } from "./hooks/useGlobalTaskEvents";
import { useGlobalDragDrop } from "./hooks/useGlobalDragDrop";
import { useKeyboardShortcuts } from "./hooks/useKeyboardShortcuts";
import { I18nProvider } from "./components/I18nProvider";
import Layout from "./components/Layout";
import UpdateDialog from "./components/UpdateDialog";
import { useUIStore } from "./state/uiStore";
import { useSettingsStore } from "./state/settingsStore";
import { useExplorerStore } from "./state/explorerStore";
import { useCompressStore } from "./state/compressStore";
import { useTaskStore } from "./state/taskStore";
import { tauriInvoke } from "./lib/tauri";
import { basename } from "./lib/format";
import ExplorerPage from "./pages/ExplorerPage";
import CompressPage from "./pages/CompressPage";
import type { LaunchIntent } from "./types";

function AppShell() {
  useTheme();
  useGlobalTaskEvents();
  useGlobalDragDrop();
  useKeyboardShortcuts();

  const activePage = useUIStore((s) => s.activePage);
  const bootstrapSettings = useSettingsStore((s) => s.bootstrapSettings);

  useEffect(() => {
    let active = true;
    (async () => {
      await bootstrapSettings();
      if (!active) return;

      const intent = await tauriInvoke<LaunchIntent | null>("take_launch_intent").catch(() => null);
      if (!active || !intent) return;

      if (intent.kind === "open_archive") {
        useUIStore.getState().setPage("explorer");
        useExplorerStore.getState().openArchive(intent.path);
      } else if (intent.kind === "extract") {
        useUIStore.getState().setPage("explorer");
        useExplorerStore.getState().openArchive(intent.path);
        const prefs = useSettingsStore.getState().preferences;
        const label = basename(intent.path);
        const taskId = useTaskStore.getState().addTask("extract", label, intent.path, "");
        tauriInvoke("start_extract", {
          request: {
            path: intent.path,
            output_dir: null,
            overwrite_mode: prefs.default_overwrite,
            keep_paths: true,
            password: null,
            filename_encoding: "auto",
            scan_files: prefs.default_scan_files,
            selected_entries: null,
            smart_extract: true,
            known_total_bytes: null,
          },
          taskId,
        }).catch((err) => useUIStore.getState().addToast(String(err), "error"));
      } else if (intent.kind === "compress") {
        useCompressStore.getState().replacePaths(intent.sources, intent.format);
        useUIStore.getState().setPage("compress");
      }
    })();

    return () => {
      active = false;
    };
  }, [bootstrapSettings]);

  return (
    <Layout>
      <AnimatePresence mode="wait" initial={false}>
        <motion.div
          key={activePage}
          initial={{ opacity: 0, y: 4 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -3 }}
          transition={{ duration: 0.14, ease: [0.22, 1, 0.36, 1] }}
          className="flex-1 min-h-0 flex flex-col overflow-hidden"
        >
          {activePage === "explorer" ? <ExplorerPage /> : <CompressPage />}
        </motion.div>
      </AnimatePresence>
      <UpdateDialog />
    </Layout>
  );
}

export default function App() {
  return (
    <I18nProvider>
      <AppShell />
    </I18nProvider>
  );
}
