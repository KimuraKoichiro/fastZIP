import { useEffect, useMemo, useState } from "react";
import { open, save } from "@tauri-apps/plugin-dialog";
import {
  CaretDown,
  CaretRight,
  Eye,
  EyeSlash,
  FilePlus,
  FloppyDisk,
  FolderPlus,
  Play,
  Trash,
  WarningCircle,
  X,
} from "@phosphor-icons/react";
import { useCompressStore } from "../state/compressStore";
import { useTaskStore } from "../state/taskStore";
import { useUIStore } from "../state/uiStore";
import { useSettingsStore } from "../state/settingsStore";
import { useI18n } from "../hooks/useI18n";
import { tauriInvoke } from "../lib/tauri";
import {
  basename,
  formatBytes,
  formatExtension,
  formatSupportsPassword,
  formatSupportsThreads,
} from "../lib/format";
import FileIcon from "../components/FileIcon";
import Switch from "../components/Switch";
import type { CompressionFormat, CompressionLevel, ZipCompressionMethod } from "../types";

const PRIMARY_FORMATS: { value: CompressionFormat; label: string }[] = [
  { value: "zip", label: "ZIP" },
  { value: "seven_zip", label: "7Z" },
  { value: "tar_zst", label: "TAR.ZST" },
  { value: "tar_gz", label: "TAR.GZ" },
];

const EXTRA_ARCHIVE_FORMATS: { value: CompressionFormat; label: string }[] = [
  { value: "tar_xz", label: "TAR.XZ" },
  { value: "tar_bz2", label: "TAR.BZ2" },
  { value: "tar_lz4", label: "TAR.LZ4" },
  { value: "tar", label: "TAR" },
];

const STREAM_FORMATS: { value: CompressionFormat; label: string }[] = [
  { value: "zst", label: "ZST" },
  { value: "gz", label: "GZ" },
  { value: "xz", label: "XZ" },
  { value: "bz2", label: "BZ2" },
  { value: "lz4", label: "LZ4" },
];

const LEVELS: { value: CompressionLevel; labelKey: string }[] = [
  { value: "fastest", labelKey: "Fastest" },
  { value: "fast", labelKey: "Fast" },
  { value: "normal", labelKey: "Normal" },
  { value: "maximum", labelKey: "Maximum" },
  { value: "ultra", labelKey: "Ultra" },
];

const ZIP_METHODS: { value: ZipCompressionMethod; label: string }[] = [
  { value: "deflate", label: "Deflate" },
  { value: "zstd", label: "Zstandard" },
  { value: "bzip2", label: "BZip2" },
  { value: "xz", label: "XZ" },
  { value: "stored", label: "Store" },
];

const SPLIT_PRESETS = [
  { label: "Off", value: "" },
  { label: "10 MB", value: "10MB" },
  { label: "100 MB", value: "100MB" },
  { label: "700 MB", value: "700MB" },
  { label: "4 GB", value: "4GB" },
];

const COMMON_EXCLUSIONS = ["node_modules", ".git", "target", "*.tmp", "*.log", ".DS_Store"];

export default function CompressPage() {
  const { t } = useI18n();
  const addTask = useTaskStore((s) => s.addTask);
  const addToast = useUIStore((s) => s.addToast);
  const systemInfo = useSettingsStore((s) => s.systemInfo);

  const {
    sources,
    excludePatterns,
    outputPath,
    format,
    level,
    zipMethod,
    threads,
    password,
    confirmPassword,
    encryptNames,
    splitVolume,
    sfx,
    presets,
    loadingStats,
    addPaths,
    removeSource,
    clearSources,
    addExcludePattern,
    removeExcludePattern,
    setOutputPath,
    setFormat,
    setLevel,
    setZipMethod,
    setThreads,
    setPassword,
    setConfirmPassword,
    setEncryptNames,
    setSplitVolume,
    setSfx,
    refreshPresets,
    applySavedPreset,
    saveCurrentPreset,
    deleteSavedPreset,
  } = useCompressStore();

  const [patternInput, setPatternInput] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [presetInput, setPresetInput] = useState("");
  const [savingPresetOpen, setSavingPresetOpen] = useState(false);
  const [showAdvanced, setShowAdvanced] = useState(false);

  useEffect(() => {
    refreshPresets();
  }, [refreshPresets]);

  const totalSize = useMemo(() => sources.reduce((acc, s) => acc + s.size, 0), [sources]);
  const totalFiles = useMemo(() => sources.reduce((acc, s) => acc + s.file_count, 0), [sources]);
  const allowSingleStream = sources.length === 1 && !sources[0].is_dir;
  const supportsPassword = formatSupportsPassword(format);
  const supportsThreads = formatSupportsThreads(format);
  const passwordMismatch = Boolean(password && confirmPassword && password !== confirmPassword);
  const maxThreads = Math.max(
    1,
    systemInfo?.cpu_count ??
      (typeof navigator !== "undefined" && navigator.hardwareConcurrency
        ? navigator.hardwareConcurrency
        : 8),
  );
  const effectiveThreads = supportsThreads ? Math.min(threads, maxThreads) : 1;

  const browseFiles = async () => {
    const selected = await open({ multiple: true });
    if (Array.isArray(selected) && selected.length > 0) {
      await addPaths(selected as string[]);
    } else if (typeof selected === "string" && selected) {
      await addPaths([selected]);
    }
  };

  const browseFolders = async () => {
    const selected = await open({ directory: true, multiple: true });
    if (Array.isArray(selected) && selected.length > 0) {
      await addPaths(selected as string[]);
    } else if (typeof selected === "string" && selected) {
      await addPaths([selected]);
    }
  };

  const browseOutput = async () => {
    const ext = sfx ? "exe" : formatExtension(format).replace(/^\./, "");
    const filterExt = ext.includes(".") ? ext.split(".").pop()! : ext;
    const selected = await save({
      defaultPath: outputPath || `archive.${ext}`,
      filters: [
        {
          name: sfx ? "Self-Extracting Executable" : "Archive",
          extensions: [filterExt],
        },
      ],
    });
    if (typeof selected === "string" && selected) {
      setOutputPath(selected, true);
    }
  };

  const parseVolumeBytes = (raw: string): number | null => {
    const v = raw.trim().toUpperCase();
    if (!v) return null;
    const match = /^(\d+(?:\.\d+)?)\s*(B|K|KB|M|MB|G|GB)?$/.exec(v);
    if (!match) return null;
    const num = parseFloat(match[1]);
    const unit = match[2] ?? "B";
    if (unit === "G" || unit === "GB") return Math.round(num * 1073741824);
    if (unit === "M" || unit === "MB") return Math.round(num * 1048576);
    if (unit === "K" || unit === "KB") return Math.round(num * 1024);
    return Math.round(num);
  };

  const handleSavePreset = async (e: React.FormEvent) => {
    e.preventDefault();
    const name = presetInput.trim();
    if (!name) return;
    try {
      await saveCurrentPreset(name);
      setPresetInput("");
      setSavingPresetOpen(false);
      addToast(`${t("Saved")}: ${name}`, "success");
    } catch (err) {
      addToast(String(err), "error");
    }
  };

  const startCompression = () => {
    if (sources.length === 0 || !outputPath.trim()) return;
    if (supportsPassword && password && password !== confirmPassword) {
      addToast(t("Passwords do not match"), "error");
      return;
    }

    const parsedSplit = parseVolumeBytes(splitVolume);
    if (splitVolume.trim() && parsedSplit === null) {
      addToast(`${t("Invalid split volume size")}: ${splitVolume}`, "error");
      return;
    }

    const label = basename(outputPath.trim());
    const taskId = addTask("compress", label, sources[0].path, outputPath.trim());

    tauriInvoke("start_compress", {
      request: {
        sources: sources.map((s) => s.path),
        output_path: outputPath.trim(),
        options: {
          format,
          level,
          zip_method: zipMethod,
          thread_count: effectiveThreads,
          password: supportsPassword && password ? password : null,
          encrypt_file_names: format === "seven_zip" && Boolean(password) && encryptNames,
          split_volume_size: parsedSplit,
          sfx,
        },
        excluded_paths: [],
        exclude_patterns: excludePatterns,
      },
      taskId,
    }).catch((err) => addToast(String(err), "error"));
  };

  const isPrimaryFormat = PRIMARY_FORMATS.some((f) => f.value === format);

  return (
    <div className="flex-1 min-h-0 flex flex-col md:flex-row overflow-hidden bg-base">
      {/* Left: Staged Sources List */}
      <section className="flex-1 min-w-0 min-h-0 flex flex-col border-b md:border-b-0 md:border-r border-line-subtle bg-base">
        <div className="h-11 px-4 border-b border-line-subtle bg-chrome/50 flex items-center justify-between gap-2 shrink-0">
          <div className="flex items-center gap-2 min-w-0">
            <h2 className="text-[13px] font-semibold text-ink-primary">{t("Staged Sources")}</h2>
            {sources.length > 0 && (
              <span className="text-[11.5px] text-ink-muted tabular-nums truncate">
                {loadingStats
                  ? t("Calculating...")
                  : `${totalFiles} ${t("Files")} · ${formatBytes(totalSize)}`}
              </span>
            )}
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={browseFiles}
              className="h-7 inline-flex items-center gap-1 px-2.5 rounded-md bg-base hover:bg-hover border border-line-subtle text-[12px] font-medium text-ink-primary transition-colors duration-100"
            >
              <FilePlus size={13} />
              <span>{t("Add Files")}</span>
            </button>
            <button
              type="button"
              onClick={browseFolders}
              className="h-7 inline-flex items-center gap-1 px-2.5 rounded-md bg-base hover:bg-hover border border-line-subtle text-[12px] font-medium text-ink-primary transition-colors duration-100"
            >
              <FolderPlus size={13} />
              <span>{t("Add Folders")}</span>
            </button>
            {sources.length > 0 && (
              <button
                type="button"
                onClick={clearSources}
                title={t("Clear All")}
                className="h-7 w-7 rounded-md text-ink-muted hover:text-red-500 hover:bg-hover inline-flex items-center justify-center transition-colors duration-100"
              >
                <Trash size={13} />
              </button>
            )}
          </div>
        </div>

        <div className="flex-1 min-h-0 overflow-auto">
          {sources.length === 0 ? (
            <div className="h-full flex items-center justify-center p-6">
              <div
                onClick={browseFiles}
                className="w-full max-w-sm rounded-xl border border-dashed border-line-strong bg-subtle/60 hover:border-accent/60 hover:bg-subtle transition-colors duration-150 px-6 py-8 text-center cursor-pointer space-y-3"
              >
                <div className="w-10 h-10 rounded-lg bg-accent-soft text-accent-fg flex items-center justify-center mx-auto">
                  <FilePlus size={20} weight="duotone" />
                </div>
                <div className="space-y-1">
                  <p className="text-[14px] font-medium text-ink-primary">
                    {t("No sources staged yet")}
                  </p>
                  <p className="text-[12px] text-ink-muted">
                    {t("Drop files or folders here, or use the buttons above")}
                  </p>
                </div>
              </div>
            </div>
          ) : (
            <div className="divide-y divide-line-subtle/60">
              {sources.map((src) => (
                <div
                  key={src.path}
                  className="group h-10 px-4 flex items-center justify-between gap-3 hover:bg-hover/55 transition-colors duration-75"
                >
                  <div className="flex items-center gap-2.5 min-w-0 flex-1">
                    <FileIcon name={src.name} isDir={src.is_dir} size={17} />
                    <span className="text-[13px] font-medium text-ink-primary truncate">
                      {src.name}
                    </span>
                    <span className="text-[11.5px] text-ink-muted truncate font-mono flex-1" title={src.path}>
                      {src.path}
                    </span>
                  </div>

                  <div className="flex items-center gap-3 shrink-0">
                    <span className="text-[12px] text-ink-secondary tabular-nums">
                      {formatBytes(src.size)}
                    </span>
                    <button
                      type="button"
                      onClick={() => removeSource(src.path)}
                      title={t("Remove")}
                      aria-label={t("Remove")}
                      className="opacity-0 group-hover:opacity-100 p-1 rounded text-ink-muted hover:text-red-500 transition-opacity duration-100"
                    >
                      <X size={13} />
                    </button>
                  </div>
                </div>
              ))}
              <div className="px-4 py-2.5 text-[11.5px] text-ink-muted">
                {t("Drop files or folders here, or use the buttons above")}
              </div>
            </div>
          )}
        </div>
      </section>

      {/* Right: Compact Compression Configuration */}
      <aside className="w-full md:w-[316px] xl:w-[336px] shrink-0 flex flex-col bg-subtle/50 min-h-0">
        <div className="flex-1 min-h-0 overflow-y-auto p-4 space-y-4">
          {/* Output Path */}
          <div className="space-y-1.5">
            <label className="block text-[12px] font-medium text-ink-secondary">
              {t("Output Path")}
            </label>
            <div className="flex gap-1.5">
              <input
                type="text"
                value={outputPath}
                onChange={(e) => setOutputPath(e.target.value, true)}
                placeholder="output.zip"
                className="flex-1 min-w-0 px-2.5 py-1.5 rounded-lg bg-base border border-line-subtle text-[12.5px] font-mono text-ink-primary focus:outline-none focus:border-accent"
              />
              <button
                type="button"
                onClick={browseOutput}
                className="px-2.5 py-1.5 rounded-lg bg-base hover:bg-hover border border-line-subtle text-[12px] font-medium text-ink-primary shrink-0 transition-colors duration-100"
              >
                {t("Browse")}
              </button>
            </div>
          </div>

          {/* Archive Format */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <label className="text-[12px] font-medium text-ink-secondary">
                {t("Archive Format")}
              </label>
              <select
                value={isPrimaryFormat ? "" : format}
                onChange={(e) => {
                  if (e.target.value) setFormat(e.target.value as CompressionFormat);
                }}
                aria-label={t("More formats")}
                className="px-2 py-0.5 rounded-md bg-base border border-line-subtle text-[11.5px] text-ink-secondary focus:outline-none focus:border-accent"
              >
                <option value="" disabled>
                  {t("More formats")}...
                </option>
                <optgroup label={t("Archive Formats")}>
                  {EXTRA_ARCHIVE_FORMATS.map((f) => (
                    <option key={f.value} value={f.value}>
                      {f.label}
                    </option>
                  ))}
                </optgroup>
                {allowSingleStream && (
                  <optgroup label={t("Single File")}>
                    {STREAM_FORMATS.map((f) => (
                      <option key={f.value} value={f.value}>
                        {f.label}
                      </option>
                    ))}
                  </optgroup>
                )}
              </select>
            </div>

            <div className="grid grid-cols-4 rounded-lg border border-line-subtle bg-hover/70 p-0.5 gap-0.5">
              {PRIMARY_FORMATS.map((fmt) => {
                const active = format === fmt.value;
                return (
                  <button
                    key={fmt.value}
                    type="button"
                    onClick={() => setFormat(fmt.value)}
                    className={`py-1.5 rounded-md text-[12px] font-medium transition-colors duration-100 ${
                      active
                        ? "bg-base text-ink-primary shadow-xs border border-line-subtle"
                        : "text-ink-secondary hover:text-ink-primary"
                    }`}
                  >
                    {fmt.label}
                  </button>
                );
              })}
            </div>

            {!isPrimaryFormat && (
              <div className="text-[11.5px] text-accent-fg font-mono">
                {t("Selected")}: {format.toUpperCase().replace("_", ".")}
              </div>
            )}
          </div>

          {/* Compression Level */}
          <div className="space-y-1.5">
            <label className="block text-[12px] font-medium text-ink-secondary">
              {t("Compression Level")}
            </label>
            <div className="grid grid-cols-5 rounded-lg border border-line-subtle bg-hover/70 p-0.5 gap-0.5">
              {LEVELS.map((lvl) => {
                const active = level === lvl.value;
                return (
                  <button
                    key={lvl.value}
                    type="button"
                    onClick={() => setLevel(lvl.value)}
                    className={`py-1.5 rounded-md text-[11.5px] font-medium transition-colors duration-100 truncate px-1 ${
                      active
                        ? "bg-base text-ink-primary shadow-xs border border-line-subtle"
                        : "text-ink-secondary hover:text-ink-primary"
                    }`}
                  >
                    {t(lvl.labelKey)}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Password / Encryption */}
          {supportsPassword && (
            <div className="space-y-2 pt-1 border-t border-line-subtle">
              <label className="block text-[12px] font-medium text-ink-secondary">
                {t("Password (optional)")}
              </label>
              <div className="relative">
                <input
                  type={showPassword ? "text" : "password"}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  className="w-full pl-2.5 pr-8 py-1.5 rounded-lg bg-base border border-line-subtle text-[12.5px] text-ink-primary focus:outline-none focus:border-accent"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((v) => !v)}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-ink-muted hover:text-ink-primary"
                >
                  {showPassword ? <EyeSlash size={14} /> : <Eye size={14} />}
                </button>
              </div>

              {password && (
                <>
                  <input
                    type={showPassword ? "text" : "password"}
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    placeholder={t("Confirm password")}
                    className="w-full px-2.5 py-1.5 rounded-lg bg-base border border-line-subtle text-[12.5px] text-ink-primary focus:outline-none focus:border-accent"
                  />
                  {passwordMismatch && (
                    <div className="flex items-center gap-1.5 text-[11.5px] text-red-500">
                      <WarningCircle size={13} />
                      <span>{t("Passwords do not match")}</span>
                    </div>
                  )}
                  {format === "seven_zip" && (
                    <div className="flex items-center justify-between text-[12px] text-ink-primary pt-0.5">
                      <span>{t("Encrypt file names")}</span>
                      <Switch
                        checked={encryptNames}
                        onChange={setEncryptNames}
                        ariaLabel={t("Encrypt file names")}
                      />
                    </div>
                  )}
                </>
              )}
            </div>
          )}

          {/* Collapsible Advanced Options */}
          <div className="pt-2 border-t border-line-subtle">
            <button
              type="button"
              onClick={() => setShowAdvanced((v) => !v)}
              className="w-full flex items-center justify-between text-[12.5px] font-medium text-ink-secondary hover:text-ink-primary py-1"
            >
              <span>{t("Advanced Options")}</span>
              {showAdvanced ? <CaretDown size={13} /> : <CaretRight size={13} />}
            </button>

            {showAdvanced && (
              <div className="mt-3 space-y-3.5 text-[12px]">
                {/* ZIP Method */}
                {format === "zip" && (
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-ink-secondary">{t("ZIP Method")}</span>
                    <select
                      value={zipMethod}
                      onChange={(e) => setZipMethod(e.target.value as ZipCompressionMethod)}
                      className="w-36 px-2 py-1 rounded-md bg-base border border-line-subtle text-ink-primary focus:outline-none focus:border-accent"
                    >
                      {ZIP_METHODS.map((m) => (
                        <option key={m.value} value={m.value}>
                          {m.label}
                        </option>
                      ))}
                    </select>
                  </div>
                )}

                {/* Threads */}
                {supportsThreads && (
                  <div className="space-y-1">
                    <div className="flex items-center justify-between text-ink-secondary">
                      <span>{t("Threads")}</span>
                      <span className="font-mono text-ink-primary tabular-nums">
                        {effectiveThreads} / {maxThreads}
                      </span>
                    </div>
                    <input
                      type="range"
                      min={1}
                      max={maxThreads}
                      value={effectiveThreads}
                      onChange={(e) => setThreads(Number(e.target.value))}
                      className="w-full"
                    />
                  </div>
                )}

                {/* Split Volumes */}
                <div className="space-y-1.5">
                  <span className="block text-ink-secondary">{t("Split Volume Size")}</span>
                  <div className="flex flex-wrap gap-1">
                    {SPLIT_PRESETS.map((p) => {
                      const active = splitVolume === p.value;
                      return (
                        <button
                          key={p.label}
                          type="button"
                          onClick={() => setSplitVolume(p.value)}
                          className={`px-2 py-1 rounded-md border text-[11px] transition-colors duration-100 ${
                            active
                              ? "border-accent bg-accent-soft text-accent-fg font-medium"
                              : "border-line-subtle bg-base hover:bg-hover text-ink-secondary"
                          }`}
                        >
                          {p.value === "" ? t("Off") : p.label}
                        </button>
                      );
                    })}
                  </div>
                  <input
                    type="text"
                    value={splitVolume}
                    onChange={(e) => setSplitVolume(e.target.value)}
                    placeholder="e.g. 500MB"
                    className="w-full px-2.5 py-1 rounded-md bg-base border border-line-subtle font-mono text-ink-primary placeholder:text-ink-muted focus:outline-none focus:border-accent"
                  />
                </div>

                {/* Exclusion Patterns */}
                <div className="space-y-1.5">
                  <span className="block text-ink-secondary">{t("Exclusion Patterns")}</span>
                  <div className="flex flex-wrap gap-1">
                    {COMMON_EXCLUSIONS.map((pat) => {
                      const active = excludePatterns.includes(pat);
                      return (
                        <button
                          key={pat}
                          type="button"
                          onClick={() =>
                            active ? removeExcludePattern(pat) : addExcludePattern(pat)
                          }
                          className={`px-2 py-0.5 rounded font-mono text-[11px] border transition-colors duration-100 ${
                            active
                              ? "border-accent bg-accent-soft text-accent-fg"
                              : "border-line-subtle bg-base text-ink-muted hover:text-ink-primary"
                          }`}
                        >
                          {pat}
                        </button>
                      );
                    })}
                  </div>
                  <div className="flex gap-1.5">
                    <input
                      type="text"
                      value={patternInput}
                      onChange={(e) => setPatternInput(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter") {
                          e.preventDefault();
                          if (patternInput.trim()) {
                            addExcludePattern(patternInput.trim());
                            setPatternInput("");
                          }
                        }
                      }}
                      placeholder={t("Add pattern (e.g. *.log)")}
                      className="flex-1 px-2 py-1 rounded-md bg-base border border-line-subtle font-mono text-ink-primary placeholder:text-ink-muted focus:outline-none focus:border-accent"
                    />
                    <button
                      type="button"
                      onClick={() => {
                        if (patternInput.trim()) {
                          addExcludePattern(patternInput.trim());
                          setPatternInput("");
                        }
                      }}
                      className="px-2.5 py-1 rounded-md bg-base hover:bg-hover border border-line-subtle text-ink-primary"
                    >
                      {t("Add")}
                    </button>
                  </div>
                </div>

                {/* SFX */}
                {systemInfo?.sfx_available && (format === "zip" || format === "seven_zip") && (
                  <div className="flex items-center justify-between text-ink-primary pt-1">
                    <span>{t("Self-Extracting (.exe)")}</span>
                    <Switch
                      checked={sfx}
                      onChange={setSfx}
                      ariaLabel={t("Self-Extracting (.exe)")}
                    />
                  </div>
                )}

                {/* Saved Presets */}
                <div className="space-y-1.5 pt-1 border-t border-line-subtle">
                  <div className="flex items-center justify-between">
                    <span className="text-ink-secondary">{t("Saved Presets")}</span>
                    <button
                      type="button"
                      onClick={() => setSavingPresetOpen((v) => !v)}
                      className="inline-flex items-center gap-1 text-accent-fg hover:underline"
                    >
                      <FloppyDisk size={12} />
                      <span>{t("Save Preset")}</span>
                    </button>
                  </div>

                  {savingPresetOpen && (
                    <form onSubmit={handleSavePreset} className="flex gap-1.5">
                      <input
                        type="text"
                        value={presetInput}
                        onChange={(e) => setPresetInput(e.target.value)}
                        placeholder={t("Preset name")}
                        className="flex-1 px-2 py-1 rounded-md bg-base border border-line-subtle text-ink-primary focus:outline-none focus:border-accent"
                      />
                      <button
                        type="submit"
                        className="px-2.5 py-1 rounded-md bg-accent text-white font-medium"
                      >
                        {t("Save")}
                      </button>
                    </form>
                  )}

                  {presets.length > 0 && (
                    <div className="flex flex-wrap gap-1.5">
                      {presets.map((name) => (
                        <div
                          key={name}
                          className="inline-flex items-center rounded-md border border-line-subtle bg-base text-[11.5px]"
                        >
                          <button
                            type="button"
                            onClick={() => applySavedPreset(name)}
                            className="px-2 py-0.5 text-ink-primary hover:text-accent-fg"
                          >
                            {name}
                          </button>
                          <button
                            type="button"
                            onClick={() => deleteSavedPreset(name)}
                            className="pr-1.5 text-ink-muted hover:text-red-500"
                            title={t("Delete Preset")}
                          >
                            <X size={10} />
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Pinned Primary Action */}
        <div className="p-4 border-t border-line-subtle bg-chrome/60 shrink-0">
          <button
            type="button"
            disabled={sources.length === 0 || !outputPath.trim() || passwordMismatch}
            onClick={startCompression}
            className="w-full h-9 inline-flex items-center justify-center gap-2 rounded-lg bg-accent hover:bg-accent-hover text-white text-[13px] font-semibold disabled:opacity-45 transition-colors duration-100"
          >
            <Play size={14} weight="fill" />
            <span>{t("Create Archive")}</span>
          </button>
        </div>
      </aside>
    </div>
  );
}
