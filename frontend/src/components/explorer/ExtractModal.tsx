import { useEffect, useState } from "react";
import { motion } from "motion/react";
import { open } from "@tauri-apps/plugin-dialog";
import { Eye, EyeSlash, FolderOpen, X } from "@phosphor-icons/react";
import { useSettingsStore } from "../../state/settingsStore";
import { useI18n } from "../../hooks/useI18n";
import { tauriInvoke } from "../../lib/tauri";
import Switch from "../Switch";
import type { FilenameEncoding, OverwriteMode } from "../../types";

export interface ExtractDialogConfig {
  outputDir: string;
  overwriteMode: OverwriteMode;
  keepPaths: boolean;
  password: string;
  encoding: FilenameEncoding;
  scanFiles: boolean;
  smartExtract: boolean;
}

export default function ExtractModal({
  archivePath,
  suggestedOutputDir,
  initialPassword,
  initialEncoding,
  selectedCount,
  onExtract,
  onClose,
}: {
  archivePath: string;
  suggestedOutputDir: string;
  initialPassword: string;
  initialEncoding: FilenameEncoding;
  selectedCount: number;
  onExtract: (config: ExtractDialogConfig) => void;
  onClose: () => void;
}) {
  const { t } = useI18n();
  const prefs = useSettingsStore((s) => s.preferences);
  const systemInfo = useSettingsStore((s) => s.systemInfo);

  const [smartExtract, setSmartExtract] = useState(prefs.smart_extract);
  const [keepPaths, setKeepPaths] = useState(true);
  const [outputDir, setOutputDir] = useState(suggestedOutputDir);
  const [overwriteMode, setOverwriteMode] = useState<OverwriteMode>(prefs.default_overwrite);
  const [encoding, setEncoding] = useState<FilenameEncoding>(initialEncoding);
  const [password, setPassword] = useState(initialPassword);
  const [showPassword, setShowPassword] = useState(false);
  const [scanFiles, setScanFiles] = useState(prefs.default_scan_files);

  useEffect(() => {
    if (!smartExtract) return;
    tauriInvoke<string>("get_suggested_output_dir", {
      path: archivePath,
      password: password || null,
      encoding,
      keepPaths,
    })
      .then((dir) => setOutputDir(dir))
      .catch(() => {});
  }, [archivePath, smartExtract, keepPaths, encoding, password]);

  const browseOutput = async () => {
    const selected = await open({ directory: true, multiple: false, defaultPath: outputDir || undefined });
    if (typeof selected === "string" && selected) {
      setSmartExtract(false);
      setOutputDir(selected);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!outputDir.trim()) return;
    onExtract({
      outputDir: outputDir.trim(),
      overwriteMode,
      keepPaths,
      password,
      encoding,
      scanFiles,
      smartExtract,
    });
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/50 backdrop-blur-[4px] flex items-center justify-center p-4"
      onClick={onClose}
    >
      <motion.form
        initial={{ opacity: 0, scale: 0.96, y: 10 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
        onSubmit={handleSubmit}
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-lg bezel-outer rounded-[24px] shadow-modal"
      >
        <div className="bezel-inner rounded-[19px] p-6 space-y-5">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h3 className="text-[16px] font-semibold text-ink-primary">{t("Extract Options")}</h3>
            <p className="text-[13px] text-ink-muted mt-0.5 tabular-nums">
              {selectedCount > 0 ? `${selectedCount} ${t("selected")}` : t("Extract All")}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="text-ink-muted hover:text-ink-primary p-1 rounded"
          >
            <X size={16} weight="bold" />
          </button>
        </div>

        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <label className="text-[13px] font-medium text-ink-secondary">{t("Output Folder")}</label>
            <div className="inline-flex items-center gap-2 text-[13px] text-ink-secondary">
              <span>{t("Smart Extract")}</span>
              <Switch checked={smartExtract} onChange={setSmartExtract} ariaLabel={t("Smart Extract")} />
            </div>
          </div>
          <div className="flex gap-2">
            <input
              type="text"
              value={outputDir}
              onChange={(e) => {
                setSmartExtract(false);
                setOutputDir(e.target.value);
              }}
              className="flex-1 px-3 py-2 rounded-lg bg-elevated border border-line-subtle text-[13px] text-ink-primary focus:outline-none focus:border-accent"
            />
            <button
              type="button"
              onClick={browseOutput}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-elevated hover:bg-hover border border-line-subtle text-[13px] font-medium text-ink-primary transition-colors duration-150"
            >
              <FolderOpen size={14} />
              <span>{t("Browse")}</span>
            </button>
          </div>
        </div>

        <div className="space-y-2">
          <label className="text-[13px] font-medium text-ink-secondary">{t("Overwrite Mode")}</label>
          <div className="grid grid-cols-3 rounded-lg border border-line-subtle bg-elevated p-0.5 gap-0.5">
            {(["overwrite", "skip", "error"] as OverwriteMode[]).map((mode) => (
              <button
                key={mode}
                type="button"
                onClick={() => setOverwriteMode(mode)}
                className={`px-3 py-1.5 rounded-md text-[13px] font-medium transition-colors duration-150 ${
                  overwriteMode === mode
                    ? "bg-surface text-accent-fg shadow-sm font-semibold"
                    : "text-ink-secondary hover:text-ink-primary"
                }`}
              >
                {t(mode.charAt(0).toUpperCase() + mode.slice(1))}
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div className="space-y-1.5">
            <label className="text-[13px] font-medium text-ink-secondary">
              {t("Filename Encoding")}
            </label>
            <select
              value={encoding}
              onChange={(e) => setEncoding(e.target.value as FilenameEncoding)}
              className="w-full px-3 py-2 rounded-lg bg-elevated border border-line-subtle text-[13px] text-ink-primary focus:outline-none focus:border-accent"
            >
              <option value="auto">{t("Auto")}</option>
              <option value="utf8">UTF-8</option>
              <option value="gbk">GBK / GB18030 (CP936)</option>
              <option value="shift_jis">Shift-JIS (CP932)</option>
              <option value="euc_kr">EUC-KR (CP949)</option>
              <option value="windows1251">Windows-1251</option>
            </select>
          </div>

          <div className="space-y-1.5">
            <label className="text-[13px] font-medium text-ink-secondary">
              {t("Password (optional)")}
            </label>
            <div className="relative">
              <input
                type={showPassword ? "text" : "password"}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
                className="w-full pl-3 pr-8 py-2 rounded-lg bg-elevated border border-line-subtle text-[13px] text-ink-primary focus:outline-none focus:border-accent"
              />
              <button
                type="button"
                onClick={() => setShowPassword((v) => !v)}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-ink-muted hover:text-ink-primary"
              >
                {showPassword ? <EyeSlash size={14} /> : <Eye size={14} />}
              </button>
            </div>
          </div>
        </div>

        <div className="space-y-3 pt-3 border-t border-line-subtle">
          <div className="flex items-center justify-between text-[13px] text-ink-primary">
            <span>{t("Keep Folder Structure")}</span>
            <Switch
              checked={keepPaths}
              onChange={setKeepPaths}
              ariaLabel={t("Keep Folder Structure")}
            />
          </div>

          {systemInfo?.amsi_available && (
            <div className="flex items-center justify-between text-[13px] text-ink-primary">
              <span>{t("AMSI Malware Scan")}</span>
              <Switch
                checked={scanFiles}
                onChange={setScanFiles}
                ariaLabel={t("AMSI Malware Scan")}
              />
            </div>
          )}
        </div>

        <div className="flex justify-end gap-3 pt-3 border-t border-line-subtle">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-full bg-elevated hover:bg-hover border border-line-subtle text-[13px] font-medium text-ink-secondary hover:text-ink-primary transition-colors duration-150"
          >
            {t("Cancel")}
          </button>
          <button
            type="submit"
            disabled={!outputDir.trim()}
            className="px-5 py-2 rounded-full bg-accent hover:bg-accent-hover text-white text-[13px] font-semibold shadow-glow-accent disabled:opacity-50 disabled:shadow-none transition-colors duration-150 active:scale-[0.98]"
          >
            {t("Extract Now")}
          </button>
        </div>
        </div>
      </motion.form>
    </div>
  );
}
