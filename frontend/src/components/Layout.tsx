import type { ReactNode } from "react";
import TitleBar from "./TitleBar";
import StatusBar from "./StatusBar";
import TaskPill from "./TaskPill";
import SettingsModal from "./SettingsModal";
import CommandPalette from "./CommandPalette";
import DragDropOverlay from "./DragDropOverlay";
import Toast from "./Toast";
import { LarkAuraBackdrop } from "./BrandMark";

export default function Layout({ children }: { children: ReactNode }) {
  return (
    <div className="relative h-screen flex flex-col app-shell-bg text-ink-primary overflow-hidden border border-line-subtle">
      <LarkAuraBackdrop variant="shell" />
      <TitleBar />
      <main className="relative z-10 flex-1 min-w-0 min-h-0 flex flex-col px-2.5 pb-1 overflow-hidden">
        <div className="workspace-sheet flex-1 min-w-0 min-h-0 flex flex-col overflow-hidden">
          {children}
        </div>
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
