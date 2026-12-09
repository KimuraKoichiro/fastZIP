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
    const selected = await open({
      directory: true,
      multiple: false,
      defaultPath: outputDir || undefined,
    });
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
      className="fixed inset-0 z-50 bg-black/35 dark:bg-black/55 backdrop-blur-[2px] flex items-center justify-center p-4"
      onClick={onClose}
    >
      <motion.form
        initial={{ opacity: 0, scale: 0.97, y: 8 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        transition={{ duration: 0.16, ease: [0.22, 1, 0.36, 1] }}
        onSubmit={handleSubmit}
        onClick={(e) => e.stopPropagation()}
        className="modal-surface w-full max-w-md flex flex-col"
      >
        <div className="h-11 px-5 lark-card-header flex items-center justify-between gap-3">
          <div className="flex items-center gap-2 min-w-0">
            <h3 className="text-[14.5px] font-semibold tracking-[-0.015em] text-lark-indigo truncate">
              {t("Extract Options")}
            </h3>
            <span className="lark-tag lark-tag-blue tabular-nums shrink-0">
              {selectedCount > 0 ? `${selectedCount} ${t("selected")}` : t("Extract All")}
            </span>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="text-ink-secondary hover:text-ink-primary p-1 rounded-[6px] hover:bg-base/60 transition-colors duration-100"
          >
            <X size={15} weight="bold" />
          </button>
        </div>

        <div className="p-5 space-y-4">
          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <label className="text-[12.5px] font-medium text-ink-secondary">{t("Output Folder")}</label>
              <div className="inline-flex items-center gap-2 text-[12px] text-ink-secondary">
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
                className="flex-1 px-3 py-1.5 rounded-[6px] bg-base border border-line-subtle text-[12.5px] text-ink-primary focus:outline-none focus:border-accent"
              />
              <button
                type="button"
                onClick={browseOutput}
                className="btn-secondary inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[6px] text-[12.5px] font-medium"
              >
                <FolderOpen size={14} />
                <span>{t("Browse")}</span>
              </button>
            </div>
          </div>

          <div className="space-y-1.5">
            <label className="text-[12.5px] font-medium text-ink-secondary">{t("Overwrite Mode")}</label>
            <div className="grid grid-cols-3 rounded-[8px] border border-line-subtle bg-subtle p-[3px] gap-0.5">
              {(["overwrite", "skip", "error"] as OverwriteMode[]).map((mode) => (
                <button
                  key={mode}
                  type="button"
                  onClick={() => setOverwriteMode(mode)}
                  className={`px-2.5 py-1.5 rounded-[5px] text-[12.5px] transition-colors duration-100 ${
                    overwriteMode === mode
                      ? "bg-base text-accent-fg font-semibold shadow-xs border border-line-subtle"
                      : "text-ink-secondary font-medium hover:text-ink-primary"
                  }`}
                >
                  {t(mode.charAt(0).toUpperCase() + mode.slice(1))}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <label className="text-[12.5px] font-medium text-ink-secondary">
                {t("Filename Encoding")}
              </label>
              <select
                value={encoding}
                onChange={(e) => setEncoding(e.target.value as FilenameEncoding)}
                className="w-full px-2.5 py-1.5 rounded-[6px] bg-base border border-line-subtle text-[12.5px] text-ink-primary focus:outline-none focus:border-accent"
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
              <label className="text-[12.5px] font-medium text-ink-secondary">
                {t("Password (optional)")}
              </label>
              <div className="relative">
                <input
                  type={showPassword ? "text" : "password"}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  className="w-full pl-3 pr-8 py-1.5 rounded-[6px] bg-base border border-line-subtle text-[12.5px] text-ink-primary focus:outline-none focus:border-accent"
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

          <div className="border-y border-line-soft divide-y divide-line-soft">
            <div className="py-2.5 flex items-center justify-between text-[12.5px] text-ink-primary">
              <span>{t("Keep Folder Structure")}</span>
              <Switch
                checked={keepPaths}
                onChange={setKeepPaths}
                ariaLabel={t("Keep Folder Structure")}
              />
            </div>

            {systemInfo?.amsi_available && (
              <div className="py-2.5 flex items-center justify-between text-[12.5px] text-ink-primary">
                <span>{t("AMSI Malware Scan")}</span>
                <Switch
                  checked={scanFiles}
                  onChange={setScanFiles}
                  ariaLabel={t("AMSI Malware Scan")}
                />
              </div>
            )}
          </div>
        </div>

        <div className="px-5 py-3 bg-subtle border-t border-line-subtle flex justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="btn-secondary px-3.5 py-1.5 rounded-[6px] text-[12.5px] font-medium"
          >
            {t("Cancel")}
          </button>
          <button
            type="submit"
            disabled={!outputDir.trim()}
            className="btn-primary px-4 py-1.5 rounded-[6px] text-[12.5px] font-medium"
          >
            {t("Extract Now")}
          </button>
        </div>
      </motion.form>
    </div>
  );
}
