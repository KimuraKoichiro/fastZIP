import { ArchivePrismGraphic } from "./StudioArtwork";
import { useUIStore } from "../state/uiStore";
import { useI18n } from "../hooks/useI18n";

export default function DragDropOverlay() {
  const dragOver = useUIStore((s) => s.dragOver);
  const { t } = useI18n();

  if (!dragOver) return null;

  return (
    <div className="fixed inset-0 z-40 pointer-events-none bg-canvas/85 backdrop-blur-sm flex items-center justify-center p-8">
      <div className="w-full max-w-lg rounded-2xl border border-line-strong bg-surface px-10 py-10 text-center shadow-modal space-y-4">
        <ArchivePrismGraphic active className="w-full max-w-[320px] mx-auto" />
        <h3 className="font-display text-xl font-bold tracking-[-0.02em] text-ink-primary">
          {t("Drop files or an archive anywhere")}
        </h3>
        <p className="text-[14px] text-ink-secondary">
          {t("Drop an archive to inspect & extract, or files to compress")}
        </p>
      </div>
    </div>
  );
}
