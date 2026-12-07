import type { ReactNode } from "react";
import TitleBar from "./TitleBar";
import SideNav from "./SideNav";
import StatusBar from "./StatusBar";
import Toast from "./Toast";
import CommandPalette from "./CommandPalette";
import DragDropOverlay from "./DragDropOverlay";

export default function Layout({ children }: { children: ReactNode }) {
  return (
    <div className="h-screen flex flex-col bg-canvas text-ink-primary overflow-hidden">
      <TitleBar />
      <div className="flex flex-1 min-h-0">
        <SideNav />
        <main className="flex-1 min-w-0 min-h-0 flex flex-col overflow-hidden bg-canvas">
          {children}
        </main>
      </div>
      <StatusBar />
      <CommandPalette />
      <DragDropOverlay />
      <Toast />
    </div>
  );
}
