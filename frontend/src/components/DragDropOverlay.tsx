import { FileArrowDown } from "@phosphor-icons/react";
import { useUIStore } from "../state/uiStore";
import { useI18n } from "../hooks/useI18n";

export default function DragDropOverlay() {
  const dragOver = useUIStore((s) => s.dragOver);
  const { t } = useI18n();

  if (!dragOver) return null;

  return (
    <div className="fixed inset-0 z-40 pointer-events-none bg-canvas/75 backdrop-blur-sm flex items-center justify-center p-8">
      <div className="w-full max-w-md rounded-2xl border-2 border-dashed border-accent bg-surface/95 px-8 py-10 text-center shadow-modal">
        <div className="mx-auto w-12 h-12 rounded-xl bg-accent-soft text-accent-fg flex items-center justify-center mb-3">
          <FileArrowDown size={26} weight="duotone" />
        </div>
        <h3 className="text-base font-semibold text-ink-primary">
          {t("Drop files or an archive anywhere")}
        </h3>
        <p className="mt-1 text-xs text-ink-secondary">
          {t("Drop an archive to inspect & extract, or files to compress")}
        </p>
      </div>
    </div>
  );
}
