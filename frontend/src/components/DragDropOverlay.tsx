import { FolderOpen } from "@phosphor-icons/react";
import { useUIStore } from "../state/uiStore";
import { useI18n } from "../hooks/useI18n";

export default function DragDropOverlay() {
  const dragOver = useUIStore((s) => s.dragOver);
  const { t } = useI18n();

  if (!dragOver) return null;

  return (
    <div className="fixed inset-0 z-40 pointer-events-none bg-base/80 backdrop-blur-sm flex items-center justify-center p-6">
      <div className="w-full max-w-md rounded-xl border-2 border-dashed border-accent bg-base px-8 py-9 text-center shadow-modal space-y-2.5">
        <div className="w-10 h-10 rounded-lg bg-accent-soft text-accent-fg flex items-center justify-center mx-auto">
          <FolderOpen size={20} weight="duotone" />
        </div>
        <h3 className="text-[15px] font-semibold text-ink-primary">
          {t("Drop files or an archive anywhere")}
        </h3>
        <p className="text-[12.5px] text-ink-secondary">
          {t("Drop an archive to inspect & extract, or files to compress")}
        </p>
      </div>
    </div>
  );
}
