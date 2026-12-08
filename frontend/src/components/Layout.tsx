import type { ReactNode } from "react";
import TitleBar from "./TitleBar";
import StatusBar from "./StatusBar";
import Toast from "./Toast";
import CommandPalette from "./CommandPalette";
import DragDropOverlay from "./DragDropOverlay";
import CollectShelf from "./CollectShelf";

export default function Layout({ children }: { children: ReactNode }) {
  return (
    <div className="relative h-screen flex flex-col bg-surface text-ink-primary overflow-hidden border border-line-subtle">
      <TitleBar />

      <main className="relative flex-1 min-w-0 min-h-0 flex flex-col overflow-hidden bg-surface">
        {children}
      </main>

      <StatusBar />
      <CollectShelf />
      <CommandPalette />
      <DragDropOverlay />
      <Toast />
    </div>
  );
}
