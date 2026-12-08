import type { ReactNode } from "react";
import TitleBar from "./TitleBar";
import StatusBar from "./StatusBar";
import Toast from "./Toast";
import TaskPill from "./TaskPill";
import SettingsModal from "./SettingsModal";
import CommandPalette from "./CommandPalette";
import DragDropOverlay from "./DragDropOverlay";

export default function Layout({ children }: { children: ReactNode }) {
  return (
    <div className="relative h-screen flex flex-col bg-base text-ink-primary overflow-hidden border border-line-subtle">
      <TitleBar />

      <main className="relative flex-1 min-w-0 min-h-0 flex flex-col overflow-hidden bg-base">
        {children}
      </main>

      <StatusBar />
      <TaskPill />
      <SettingsModal />
      <CommandPalette />
      <DragDropOverlay />
      <Toast />
    </div>
  );
}
