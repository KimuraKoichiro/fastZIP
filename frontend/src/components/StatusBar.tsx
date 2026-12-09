import { Globe } from "@phosphor-icons/react";
import { LarkTricolorBar } from "./BrandMark";
import { useSettingsStore } from "../state/settingsStore";
import { useExplorerStore } from "../state/explorerStore";
import { useCompressStore } from "../state/compressStore";
import { useTaskStore } from "../state/taskStore";
import { useUIStore } from "../state/uiStore";
import { useI18n } from "../hooks/useI18n";
import { tauriInvoke } from "../lib/tauri";
import { formatBytes, formatLabel, formatRatio } from "../lib/format";

export default function StatusBar() {
  const { t } = useI18n();
  const activePage = useUIStore((s) => s.activePage);
  const language = useSettingsStore((s) => s.language);
  const locales = useSettingsStore((s) => s.locales);
  const setLanguage = useSettingsStore((s) => s.setLanguage);
  const systemInfo = useSettingsStore((s) => s.systemInfo);

  const inspection = useExplorerStore((s) => s.inspection);
  const treeIndex = useExplorerStore((s) => s.treeIndex);
  const selectedPaths = useExplorerStore((s) => s.selectedPaths);
  const sources = useCompressStore((s) => s.sources);
  const tasks = useTaskStore((s) => s.tasks);

  const hasRunning = tasks.some((item) => item.status === "running");

  const handleLanguageChange = async (code: string) => {
    setLanguage(code);
    await tauriInvoke("set_language", { code }).catch(() => {});
  };

  return (
    <footer className="relative z-10 h-7 bg-transparent px-3.5 flex items-center justify-between text-[11.5px] text-ink-muted shrink-0">
      <div className="flex items-center gap-2 min-w-0 tabular-nums">
        <LarkTricolorBar className="mr-0.5" />
        <span
          className={`w-1.5 h-1.5 rounded-full shrink-0 ${
            hasRunning ? "bg-accent animate-pulse" : "bg-lark-teal-deep"
          }`}
        />

        {activePage === "explorer" && inspection && treeIndex ? (
          <>
            <span className="lark-tag lark-tag-blue uppercase tracking-wide">
              {formatLabel(inspection.format)}
            </span>
            <span className="text-ink-secondary">
              {treeIndex.totalFiles} {t("Files")}
            </span>
            <span className="text-line-strong">·</span>
            <span>{formatBytes(treeIndex.totalUncompressed)}</span>
            {treeIndex.totalCompressed > 0 && treeIndex.totalUncompressed > 0 && (
              <>
                <span className="text-ink-muted">→</span>
                <span>{formatBytes(treeIndex.totalCompressed)}</span>
                <span className="text-lark-teal-deep font-medium">
                  ({formatRatio(treeIndex.totalCompressed, treeIndex.totalUncompressed)})
                </span>
              </>
            )}
            {selectedPaths.size > 0 && (
              <>
                <span className="text-line-strong">·</span>
                <span className="text-accent-fg font-medium">
                  {selectedPaths.size} {t("selected")}
                </span>
              </>
            )}
          </>
        ) : activePage === "compress" && sources.length > 0 ? (
          <>
            <span className="text-ink-primary font-medium">
              {sources.length} {t("staged")}
            </span>
            <span className="text-line-strong">·</span>
            <span>{formatBytes(sources.reduce((acc, s) => acc + s.size, 0))}</span>
          </>
        ) : (
          <span className="text-ink-secondary">{t("Ready")}</span>
        )}
      </div>

      <div className="flex items-center gap-3.5 shrink-0 tabular-nums">
        {systemInfo && (
          <span className="hidden sm:inline text-ink-muted">
            {systemInfo.cpu_count} {t("threads")}
          </span>
        )}
        {locales.length > 0 && (
          <span className="relative inline-flex items-center gap-1 cursor-pointer text-ink-secondary hover:text-ink-primary transition-colors duration-100">
            <Globe size={12} />
            <span>
              {(() => {
                const activeLoc = locales.find((l) => l.code === language);
                if (!activeLoc) return language;
                return activeLoc.code === "zh-CN" ? activeLoc.name_zh : activeLoc.name_en;
              })()}
            </span>
            <select
              value={language}
              onChange={(e) => handleLanguageChange(e.target.value)}
              aria-label={t("Interface Language")}
              className="absolute inset-0 opacity-0 cursor-pointer"
            >
              {locales.map((loc) => (
                <option key={loc.code} value={loc.code} className="bg-base text-ink-primary">
                  {loc.code === "zh-CN" ? loc.name_zh : loc.name_en}
                </option>
              ))}
            </select>
          </span>
        )}
        <span className="text-ink-muted">v{systemInfo?.version ?? "0.3.0"}</span>
      </div>
    </footer>
  );
}
