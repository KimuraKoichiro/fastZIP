import { ArchiveStackEmblem } from "./BrandMark";
import { useUIStore } from "../state/uiStore";
import { useI18n } from "../hooks/useI18n";

export default function DragDropOverlay() {
  const dragOver = useUIStore((s) => s.dragOver);
  const { t } = useI18n();

  if (!dragOver) return null;

  return (
    <div className="fixed inset-0 z-40 pointer-events-none bg-shell/75 backdrop-blur-md flex items-center justify-center p-6">
      <div className="w-full max-w-md drop-vessel-halo">
        <div className="rounded-[16px] border-2 border-dashed border-accent/70 bg-base px-8 py-10 text-center space-y-3.5">
          <ArchiveStackEmblem active />
          <div className="space-y-1">
            <h3 className="text-[15.5px] font-semibold tracking-[-0.015em] text-ink-primary">
              {t("Drop files or an archive anywhere")}
            </h3>
            <p className="text-[12.5px] text-ink-secondary">
              {t("Drop an archive to inspect & extract, or files to compress")}
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
