import { FileArrowDown } from "@phosphor-icons/react";
import { useUIStore } from "../state/uiStore";
import { useI18n } from "../hooks/useI18n";

export default function DragDropOverlay() {
  const dragOver = useUIStore((s) => s.dragOver);
  const { t } = useI18n();

  if (!dragOver) return null;

  return (
    <div className="fixed inset-0 z-40 pointer-events-none bg-canvas/80 backdrop-blur-sm flex items-center justify-center p-8">
      <div className="relative w-full max-w-md rounded-lg border border-line-strong bg-surface/95 stage-dot-grid px-8 py-10 text-center shadow-modal">
        <span className="absolute top-2.5 left-2.5 w-3.5 h-3.5 border-t-2 border-l-2 border-accent" />
        <span className="absolute top-2.5 right-2.5 w-3.5 h-3.5 border-t-2 border-r-2 border-accent" />
        <span className="absolute bottom-2.5 left-2.5 w-3.5 h-3.5 border-b-2 border-l-2 border-accent" />
        <span className="absolute bottom-2.5 right-2.5 w-3.5 h-3.5 border-b-2 border-r-2 border-accent" />

        <div className="mx-auto w-12 h-12 rounded-md bg-accent-soft text-accent-fg border border-accent/25 flex items-center justify-center mb-3">
          <FileArrowDown size={24} weight="duotone" />
        </div>
        <h3 className="font-display text-base font-bold text-ink-primary">
          {t("Drop files or an archive anywhere")}
        </h3>
        <p className="mt-1 text-xs text-ink-secondary">
          {t("Drop an archive to inspect & extract, or files to compress")}
        </p>
      </div>
    </div>
  );
}
