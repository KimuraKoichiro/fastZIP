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
import { tauriInvoke } from "./lib/tauri";
import ExplorerPage from "./pages/ExplorerPage";
import CompressPage from "./pages/CompressPage";
import ComparePage from "./pages/ComparePage";
import TasksPage from "./pages/TasksPage";
import FileManagerPage from "./pages/FileManagerPage";
import BenchmarkPage from "./pages/BenchmarkPage";
import SettingsPage from "./pages/SettingsPage";
import LogsPage from "./pages/LogsPage";
import type { LaunchIntent } from "./types";

function AppShell() {
  useTheme();
  useGlobalTaskEvents();
  useGlobalDragDrop();
  useKeyboardShortcuts();

  const activePage = useUIStore((s) => s.activePage);
  const bootstrapSettings = useSettingsStore((s) => s.bootstrapSettings);

  useEffect(() => {
    bootstrapSettings();
    tauriInvoke<LaunchIntent | null>("take_launch_intent")
      .then((intent) => {
        if (!intent) return;
        if (intent.kind === "open_archive") {
          useUIStore.getState().setPage("explorer");
          useExplorerStore.getState().openArchive(intent.path);
        } else if (intent.kind === "compress") {
          useCompressStore.getState().replacePaths(intent.sources, intent.format);
          useUIStore.getState().setPage("compress");
        }
      })
      .catch(() => {});
  }, [bootstrapSettings]);

  const renderPage = () => {
    switch (activePage) {
      case "explorer":
        return <ExplorerPage />;
      case "compress":
        return <CompressPage />;
      case "compare":
        return <ComparePage />;
      case "files":
        return <FileManagerPage />;
      case "tasks":
        return <TasksPage />;
      case "benchmark":
        return <BenchmarkPage />;
      case "logs":
        return <LogsPage />;
      case "settings":
        return <SettingsPage />;
    }
  };

  return (
    <Layout>
      <AnimatePresence mode="wait" initial={false}>
        <motion.div
          key={activePage}
          initial={{ opacity: 0, y: 6 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -4 }}
          transition={{ duration: 0.16, ease: [0.32, 0.72, 0, 1] }}
          className="flex-1 min-h-0 flex flex-col overflow-hidden"
        >
          {renderPage()}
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
