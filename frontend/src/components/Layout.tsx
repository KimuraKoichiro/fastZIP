import type { ReactNode } from "react";
import TitleBar from "./TitleBar";
import StatusBar from "./StatusBar";
import Toast from "./Toast";
import CommandPalette from "./CommandPalette";
import DragDropOverlay from "./DragDropOverlay";
import CollectShelf from "./CollectShelf";

export default function Layout({ children }: { children: ReactNode }) {
  return (
    <div className="relative h-screen flex flex-col bg-chassis text-ink-primary overflow-hidden">
      {/* Subtle fixed atmospheric top glow behind floating studio sheet */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-x-0 top-0 h-56 opacity-80 dark:opacity-100"
        style={{
          background:
            "radial-gradient(60% 100% at 50% 0%, var(--accent-soft) 0%, transparent 72%)",
        }}
      />

      <TitleBar />

      {/* Main Floating Rounded Studio Sheet */}
      <main className="relative z-10 mx-2 flex-1 min-w-0 min-h-0 flex flex-col overflow-hidden rounded-[18px] bg-surface border border-line-subtle specular-top">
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
