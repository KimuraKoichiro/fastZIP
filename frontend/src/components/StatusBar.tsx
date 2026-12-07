import { Globe, ShieldCheck, Cpu } from "@phosphor-icons/react";
import { useSettingsStore } from "../state/settingsStore";
import { useExplorerStore } from "../state/explorerStore";
import { useCompressStore } from "../state/compressStore";
import { useTaskStore } from "../state/taskStore";
import { useUIStore } from "../state/uiStore";
import { useI18n } from "../hooks/useI18n";
import { tauriInvoke } from "../lib/tauri";
import { formatBytes, formatLabel } from "../lib/format";

export default function StatusBar() {
  const { t } = useI18n();
  const activePage = useUIStore((s) => s.activePage);
  const language = useSettingsStore((s) => s.language);
  const locales = useSettingsStore((s) => s.locales);
  const setLanguage = useSettingsStore((s) => s.setLanguage);
  const systemInfo = useSettingsStore((s) => s.systemInfo);
  const backends = useSettingsStore((s) => s.backends);
  const tasks = useTaskStore((s) => s.tasks);

  const inspection = useExplorerStore((s) => s.inspection);
  const treeIndex = useExplorerStore((s) => s.treeIndex);
  const selectedPaths = useExplorerStore((s) => s.selectedPaths);
  const sources = useCompressStore((s) => s.sources);

  const runningCount = tasks.filter((item) => item.status === "running").length;
  const rarReady = backends.find((b) => b.kind === "rar_adapter")?.available ?? false;

  const handleLanguageChange = async (code: string) => {
    setLanguage(code);
    await tauriInvoke("set_language", { code }).catch(() => {});
  };

  const contextSummary = (() => {
    if (activePage === "explorer" && inspection && treeIndex) {
      const sel = selectedPaths.size > 0 ? ` · ${selectedPaths.size} selected` : "";
      return `${formatLabel(inspection.format)} · ${treeIndex.totalFiles} ${t("Files")} · ${formatBytes(treeIndex.totalUncompressed)}${sel}`;
    }
    if (activePage === "compress" && sources.length > 0) {
      const total = sources.reduce((acc, s) => acc + s.size, 0);
      return `${sources.length} staged · ${formatBytes(total)}`;
    }
    return t("Ready");
  })();

  const featureTags = systemInfo?.engine_features?.length
    ? ["mmap", "SIMD", "MT"]
    : [];

  return (
    <footer className="h-7 bg-surface border-t border-line-subtle px-3 flex items-center justify-between text-[11px] text-ink-muted shrink-0">
      <div className="flex items-center gap-2.5 min-w-0">
        <span className="inline-flex items-center gap-1.5 text-ink-secondary">
          <span
            className={`w-1.5 h-1.5 rounded-full ${
              runningCount > 0 ? "bg-accent animate-pulse" : "bg-emerald-500"
            }`}
          />
          <span className="truncate">{contextSummary}</span>
        </span>
        {rarReady && (
          <span className="hidden md:inline-flex items-center px-1.5 py-px rounded-sm bg-elevated border border-line-subtle font-mono text-[10px] text-ink-secondary">
            RAR
          </span>
        )}
      </div>

      <div className="flex items-center gap-3 shrink-0">
        {featureTags.length > 0 && (
          <span className="hidden lg:inline-flex items-center gap-1 font-mono text-[10px] text-ink-muted">
            {featureTags.map((tag, idx) => (
              <span key={tag} className="inline-flex items-center gap-1">
                {idx > 0 && <span className="opacity-40">·</span>}
                <span>{tag}</span>
              </span>
            ))}
          </span>
        )}
        {systemInfo?.amsi_available && (
          <span className="hidden md:inline-flex items-center gap-1" title="Windows AMSI available">
            <ShieldCheck size={12} className="text-emerald-500" />
            <span className="font-mono text-[10px]">AMSI</span>
          </span>
        )}
        {systemInfo && (
          <span className="hidden sm:inline-flex items-center gap-1 font-mono tabular-nums text-ink-secondary">
            <Cpu size={12} />
            <span>{systemInfo.cpu_count}T</span>
          </span>
        )}
        {locales.length > 0 && (
          <label className="inline-flex items-center gap-1 cursor-pointer hover:text-ink-primary transition-colors">
            <Globe size={12} />
            <select
              value={language}
              onChange={(e) => handleLanguageChange(e.target.value)}
              aria-label={t("Interface Language")}
              className="bg-transparent text-[11px] text-ink-secondary hover:text-ink-primary focus:outline-none cursor-pointer"
            >
              {locales.map((loc) => (
                <option key={loc.code} value={loc.code} className="bg-surface text-ink-primary">
                  {loc.code === "zh-CN" ? loc.name_zh : loc.name_en}
                </option>
              ))}
            </select>
          </label>
        )}
        <span className="font-mono text-[10px] text-ink-muted tabular-nums">
          v{systemInfo?.version ?? "0.3.0"}
        </span>
      </div>
    </footer>
  );
}
