import { ArrowRight, Stack, Trash, X } from "@phosphor-icons/react";
import { useCompressStore } from "../state/compressStore";
import { useUIStore } from "../state/uiStore";
import { useI18n } from "../hooks/useI18n";
import { formatBytes } from "../lib/format";
import { playTick } from "../lib/tactileSound";

export default function CollectShelf() {
  const { t } = useI18n();
  const activePage = useUIStore((s) => s.activePage);
  const setPage = useUIStore((s) => s.setPage);
  const sources = useCompressStore((s) => s.sources);
  const removeSource = useCompressStore((s) => s.removeSource);
  const clearSources = useCompressStore((s) => s.clearSources);

  if (sources.length === 0 || activePage === "compress") {
    return null;
  }

  const totalBytes = sources.reduce((sum, s) => sum + s.size, 0);
  const visible = sources.slice(0, 3);
  const overflow = sources.length - visible.length;

  return (
    <div
      role="region"
      aria-label={t("Collect Shelf")}
      className="fixed bottom-9 left-1/2 -translate-x-1/2 z-30 max-w-[92vw]"
    >
      <div className="flex items-center gap-2.5 pl-4 pr-2 py-1.5 rounded-full bg-surface/95 backdrop-blur-md border border-line-strong shadow-modal">
        <div className="flex items-center gap-2 text-[13px] font-medium text-ink-primary shrink-0">
          <Stack size={15} weight="duotone" className="text-accent-fg" />
          <span className="tabular-nums">
            {sources.length} {t("staged")}
          </span>
          <span className="text-ink-muted tabular-nums">{formatBytes(totalBytes)}</span>
        </div>

        <div className="h-4 w-px bg-line-subtle hidden sm:block" />

        <div className="hidden sm:flex items-center gap-1.5 max-w-[360px] overflow-hidden">
          {visible.map((item) => (
            <span
              key={item.path}
              className="inline-flex items-center gap-1 pl-2.5 pr-1 py-0.5 rounded-full bg-elevated border border-line-subtle text-[12px] text-ink-secondary max-w-[115px]"
              title={item.path}
            >
              <span className="truncate">{item.name}</span>
              <button
                type="button"
                onClick={() => {
                  playTick();
                  removeSource(item.path);
                }}
                aria-label={t("Remove")}
                className="p-0.5 rounded hover:text-ink-primary transition-colors duration-100"
              >
                <X size={10} />
              </button>
            </span>
          ))}
          {overflow > 0 && (
            <span className="text-[12px] text-ink-muted tabular-nums shrink-0">
              +{overflow}
            </span>
          )}
        </div>

        <div className="flex items-center gap-1 shrink-0 pl-1">
          <button
            type="button"
            onClick={() => {
              playTick();
              setPage("compress");
            }}
            className="inline-flex items-center gap-1.5 px-3.5 py-1 rounded-full bg-accent hover:bg-accent-hover text-white text-[12.5px] font-semibold shadow-glow-accent transition-colors duration-150 active:scale-[0.98]"
          >
            <span>{t("Pack Shelf")}</span>
            <ArrowRight size={13} weight="bold" />
          </button>
          <button
            type="button"
            onClick={() => {
              playTick();
              clearSources();
            }}
            title={t("Clear All")}
            aria-label={t("Clear All")}
            className="p-1.5 rounded-full text-ink-muted hover:text-red-500 hover:bg-elevated transition-colors duration-150"
          >
            <Trash size={13} />
          </button>
        </div>
      </div>
    </div>
  );
}
