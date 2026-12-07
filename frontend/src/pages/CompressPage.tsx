import { useEffect, useMemo, useState } from "react";
import { open, save } from "@tauri-apps/plugin-dialog";
import {
  BookmarkSimple,
  Eye,
  EyeSlash,
  FilePlus,
  FloppyDisk,
  FolderPlus,
  Funnel,
  LockKey,
  Package,
  Play,
  Trash,
  WarningCircle,
  X,
} from "@phosphor-icons/react";
import { useCompressStore } from "../state/compressStore";
import { useTaskStore } from "../state/taskStore";
import { useUIStore } from "../state/uiStore";
import { useSettingsStore } from "../state/settingsStore";
import { useLogStore } from "../state/logStore";
import { useI18n } from "../hooks/useI18n";
import { tauriInvoke } from "../lib/tauri";
import {
  basename,
  formatBytes,
  formatExtension,
  formatLabel,
  formatSupportsPassword,
  formatSupportsThreads,
  isSingleFileStreamFormat,
} from "../lib/format";
import FileIcon from "../components/FileIcon";
import Switch from "../components/Switch";
import type { CompressionFormat, CompressionLevel, ZipCompressionMethod } from "../types";

const ARCHIVE_FORMATS: { value: CompressionFormat; label: string }[] = [
  { value: "zip", label: "ZIP" },
  { value: "seven_zip", label: "7Z" },
  { value: "tar_zst", label: "TAR.ZST" },
  { value: "tar_gz", label: "TAR.GZ" },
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

const COMMON_EXCLUSIONS = ["node_modules", ".git", "target", "dist", "*.tmp", "*.log", ".DS_Store"];

export default function CompressPage() {
  const { t } = useI18n();
  const addTask = useTaskStore((s) => s.addTask);
  const addToast = useUIStore((s) => s.addToast);
  const setPage = useUIStore((s) => s.setPage);
  const pushLog = useLogStore((s) => s.pushLog);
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
  const [showExclusions, setShowExclusions] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [presetInput, setPresetInput] = useState("");
  const [savingPresetOpen, setSavingPresetOpen] = useState(false);
  const [customSplit, setCustomSplit] = useState(false);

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

  const applyBuiltInProfile = (profile: "zip" | "7z" | "zst" | "targz") => {
    if (profile === "zip") {
      setFormat("zip");
      setLevel("normal");
      setZipMethod("deflate");
      setEncryptNames(false);
    } else if (profile === "7z") {
      setFormat("seven_zip");
      setLevel("ultra");
    } else if (profile === "zst") {
      setFormat("tar_zst");
      setLevel("fast");
    } else {
      setFormat("tar_gz");
      setLevel("normal");
    }
  };

  const handleSavePreset = async (e: React.FormEvent) => {
    e.preventDefault();
    const name = presetInput.trim();
    if (!name) return;
    try {
      await saveCurrentPreset(name);
      setPresetInput("");
      setSavingPresetOpen(false);
      addToast(`Saved preset "${name}"`, "success");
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
      addToast(`Invalid split volume size: ${splitVolume}`, "error");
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

    pushLog(`Started compression -> ${outputPath.trim()} (${effectiveThreads}T)`, "info", "compress");
    addToast(`Compression started: ${label}`, "success", {
      label: t("Tasks"),
      onClick: () => setPage("tasks"),
    });
  };

  return (
    <div className="flex-1 min-h-0 flex flex-col lg:flex-row overflow-hidden">
      {/* Left Panel: Flexible Source Staging Area */}
      <section className="flex-1 min-w-0 min-h-0 flex flex-col border-b lg:border-b-0 lg:border-r border-line-subtle bg-canvas">
        <div className="px-4 py-3 bg-surface border-b border-line-subtle flex flex-wrap items-center justify-between gap-2 shrink-0">
          <div>
            <h2 className="font-display text-sm font-bold text-ink-primary">{t("Staged Sources")}</h2>
            <p className="text-[11px] font-mono text-ink-muted tabular-nums">
              {sources.length} item(s) · {totalFiles} {t("Files")} · {formatBytes(totalSize)}
            </p>
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={browseFiles}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-accent hover:bg-accent-hover text-white text-xs font-semibold transition-colors active:scale-[0.98]"
            >
              <FilePlus size={14} weight="bold" />
              <span>{t("Add Files")}</span>
            </button>
            <button
              type="button"
              onClick={browseFolders}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-elevated hover:bg-hover border border-line-subtle text-xs font-medium text-ink-primary transition-colors"
            >
              <FolderPlus size={14} />
              <span>{t("Add Folders")}</span>
            </button>
            {sources.length > 0 && (
              <button
                type="button"
                onClick={clearSources}
                className="p-1.5 rounded-md text-ink-muted hover:text-red-500 hover:bg-hover transition-colors"
                title={t("Clear All")}
              >
                <Trash size={14} />
              </button>
            )}
          </div>
        </div>

        {/* Sources Stage */}
        <div className="flex-1 min-h-0 overflow-auto p-3.5">
          {sources.length === 0 ? (
            <div className="relative h-full min-h-[240px] rounded-lg border border-line-subtle bg-surface stage-dot-grid flex flex-col items-center justify-center p-6 text-center gap-3 panel-machined">
              <span className="pointer-events-none absolute top-3 left-3 w-3 h-3 border-t-2 border-l-2 border-accent/60" />
              <span className="pointer-events-none absolute top-3 right-3 w-3 h-3 border-t-2 border-r-2 border-accent/60" />
              <span className="pointer-events-none absolute bottom-3 left-3 w-3 h-3 border-b-2 border-l-2 border-accent/60" />
              <span className="pointer-events-none absolute bottom-3 right-3 w-3 h-3 border-b-2 border-r-2 border-accent/60" />

              <div className="w-11 h-11 rounded-md bg-accent-soft border border-accent/25 text-accent-fg flex items-center justify-center">
                <Package size={22} weight="duotone" />
              </div>
              <div>
                <p className="font-display text-sm font-bold text-ink-primary">
                  {t("No sources staged yet")}
                </p>
                <p className="text-xs text-ink-muted mt-1">
                  {t("Drop files or folders here, or use the buttons above")}
                </p>
              </div>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={browseFiles}
                  className="px-3 py-1.5 rounded-md bg-elevated hover:bg-hover border border-line-strong text-xs font-medium text-ink-primary"
                >
                  {t("Add Files")}
                </button>
                <button
                  type="button"
                  onClick={browseFolders}
                  className="px-3 py-1.5 rounded-md bg-elevated hover:bg-hover border border-line-strong text-xs font-medium text-ink-primary"
                >
                  {t("Add Folders")}
                </button>
              </div>
            </div>
          ) : (
            <div className="rounded-lg border border-line-subtle bg-surface divide-y divide-line-subtle overflow-hidden panel-machined">
              {sources.map((item) => (
                <div
                  key={item.path}
                  className="flex items-center gap-3 px-3.5 py-2.5 hover:bg-hover transition-colors group"
                >
                  <FileIcon name={item.name} isDir={item.is_dir} size={17} />
                  <div className="flex-1 min-w-0">
                    <div className="text-xs font-medium text-ink-primary truncate">{item.name}</div>
                    <div className="text-[11px] font-mono text-ink-muted truncate" title={item.path}>
                      {item.path}
                    </div>
                  </div>
                  <div className="text-right shrink-0 tabular-nums">
                    <div className="text-xs font-mono text-ink-secondary">{formatBytes(item.size)}</div>
                    {item.is_dir && (
                      <div className="text-[10px] font-mono text-ink-muted">
                        {item.file_count} {t("Files")}
                      </div>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() => removeSource(item.path)}
                    className="opacity-60 group-hover:opacity-100 p-1 rounded-sm text-ink-muted hover:text-red-500 transition-colors"
                  >
                    <X size={13} weight="bold" />
                  </button>
                </div>
              ))}
              {loadingStats && (
                <div className="px-3.5 py-2 text-xs font-mono text-ink-muted animate-pulse">
                  Calculating directory statistics...
                </div>
              )}
            </div>
          )}
        </div>

        {/* Exclusion Patterns Footer */}
        <div className="bg-surface border-t border-line-subtle px-4 py-2.5 shrink-0">
          <button
            type="button"
            onClick={() => setShowExclusions((v) => !v)}
            className="w-full flex items-center justify-between text-xs font-medium text-ink-secondary hover:text-ink-primary"
          >
            <span className="inline-flex items-center gap-1.5">
              <Funnel size={13} />
              <span>{t("Exclusion Patterns")}</span>
              {excludePatterns.length > 0 && (
                <span className="px-1.5 py-0.5 rounded-sm bg-accent-soft text-accent-fg font-mono text-[10px] font-semibold tabular-nums">
                  {excludePatterns.length}
                </span>
              )}
            </span>
            <span className="font-mono text-[11px] text-ink-muted">
              {showExclusions ? "Hide" : "Edit"}
            </span>
          </button>

          {showExclusions && (
            <div className="mt-2.5 space-y-2">
              <div className="flex gap-1.5">
                <input
                  type="text"
                  value={patternInput}
                  onChange={(e) => setPatternInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      e.preventDefault();
                      addExcludePattern(patternInput);
                      setPatternInput("");
                    }
                  }}
                  placeholder={t("Add pattern (e.g. *.log)")}
                  className="flex-1 px-2.5 py-1.5 rounded-md bg-elevated border border-line-subtle text-xs font-mono text-ink-primary focus:outline-none focus:border-accent"
                />
                <button
                  type="button"
                  onClick={() => {
                    addExcludePattern(patternInput);
                    setPatternInput("");
                  }}
                  className="px-3 py-1.5 rounded-md bg-elevated hover:bg-hover border border-line-subtle text-xs font-medium text-ink-primary"
                >
                  {t("Add")}
                </button>
              </div>

              <div className="flex flex-wrap gap-1">
                {COMMON_EXCLUSIONS.map((pat) => {
                  const active = excludePatterns.includes(pat);
                  return (
                    <button
                      key={pat}
                      type="button"
                      onClick={() => (active ? removeExcludePattern(pat) : addExcludePattern(pat))}
                      className={`px-2 py-0.5 rounded-sm font-mono text-[11px] border transition-colors ${
                        active
                          ? "bg-accent-soft border-accent text-accent-fg"
                          : "bg-elevated border-line-subtle text-ink-muted hover:text-ink-primary"
                      }`}
                    >
                      {pat}
                    </button>
                  );
                })}
                {excludePatterns
                  .filter((p) => !COMMON_EXCLUSIONS.includes(p))
                  .map((pat) => (
                    <span
                      key={pat}
                      className="inline-flex items-center gap-1 px-2 py-0.5 rounded-sm bg-accent-soft border border-accent text-accent-fg font-mono text-[11px]"
                    >
                      <span>{pat}</span>
                      <button type="button" onClick={() => removeExcludePattern(pat)}>
                        <X size={10} />
                      </button>
                    </span>
                  ))}
              </div>
            </div>
          )}
        </div>
      </section>

      {/* Right Panel: Fixed Pro Mastering Console */}
      <section className="w-full lg:w-[410px] xl:w-[430px] shrink-0 min-h-0 flex flex-col bg-surface">
        <div className="flex-1 min-h-0 overflow-auto p-4 space-y-4">
          {/* Quick Profiles & Presets */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-ink-muted">
                {t("Presets")}
              </span>
              <button
                type="button"
                onClick={() => setSavingPresetOpen((v) => !v)}
                className="inline-flex items-center gap-1 text-[11px] text-accent-fg hover:underline"
              >
                <BookmarkSimple size={12} />
                <span>{t("Save Preset")}</span>
              </button>
            </div>

            <div className="grid grid-cols-2 gap-1.5">
              <button
                type="button"
                onClick={() => applyBuiltInProfile("zip")}
                className="px-2.5 py-1.5 rounded-md bg-elevated hover:bg-hover border border-line-subtle text-[11px] font-medium text-ink-primary whitespace-nowrap truncate"
              >
                {t("Balanced ZIP")}
              </button>
              <button
                type="button"
                onClick={() => applyBuiltInProfile("7z")}
                className="px-2.5 py-1.5 rounded-md bg-elevated hover:bg-hover border border-line-subtle text-[11px] font-medium text-ink-primary whitespace-nowrap truncate"
              >
                {t("Ultra Compact 7Z")}
              </button>
              <button
                type="button"
                onClick={() => applyBuiltInProfile("zst")}
                className="px-2.5 py-1.5 rounded-md bg-elevated hover:bg-hover border border-line-subtle text-[11px] font-medium text-ink-primary whitespace-nowrap truncate"
              >
                {t("Fast TAR.ZST")}
              </button>
              <button
                type="button"
                onClick={() => applyBuiltInProfile("targz")}
                className="px-2.5 py-1.5 rounded-md bg-elevated hover:bg-hover border border-line-subtle text-[11px] font-medium text-ink-primary whitespace-nowrap truncate"
              >
                {t("Standard TAR.GZ")}
              </button>
            </div>

            {presets.length > 0 && (
              <div className="flex flex-wrap gap-1.5 pt-1">
                {presets.map((name) => (
                  <div
                    key={name}
                    className="inline-flex items-center rounded-sm border border-line-subtle bg-elevated text-[11px] overflow-hidden"
                  >
                    <button
                      type="button"
                      onClick={() =>
                        applySavedPreset(name)
                          .then(() => addToast(`Loaded preset "${name}"`, "info"))
                          .catch((err) => addToast(String(err), "error"))
                      }
                      className="px-2 py-1 hover:bg-hover text-ink-primary font-medium"
                    >
                      {name}
                    </button>
                    <button
                      type="button"
                      onClick={() => deleteSavedPreset(name)}
                      title={t("Delete Preset")}
                      className="px-1.5 py-1 text-ink-muted hover:text-red-500 border-l border-line-subtle"
                    >
                      <X size={10} />
                    </button>
                  </div>
                ))}
              </div>
            )}

            {savingPresetOpen && (
              <form onSubmit={handleSavePreset} className="flex gap-1.5 pt-1">
                <input
                  type="text"
                  value={presetInput}
                  onChange={(e) => setPresetInput(e.target.value)}
                  placeholder={t("Preset name")}
                  className="flex-1 px-2.5 py-1.5 rounded-md bg-elevated border border-line-subtle text-xs text-ink-primary focus:outline-none focus:border-accent"
                />
                <button
                  type="submit"
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-md bg-accent text-white text-xs font-medium"
                >
                  <FloppyDisk size={13} />
                  <span>{t("Add")}</span>
                </button>
              </form>
            )}
          </div>

          {/* Archive Format */}
          <div className="space-y-2">
            <label className="block text-[11px] font-semibold uppercase tracking-wider text-ink-muted">
              {t("Archive Format")}
            </label>
            <div className="grid grid-cols-4 gap-1.5">
              {ARCHIVE_FORMATS.map((f) => (
                <button
                  key={f.value}
                  type="button"
                  onClick={() => setFormat(f.value)}
                  className={`py-1.5 rounded-md border font-mono text-xs font-semibold transition-colors ${
                    format === f.value
                      ? "border-accent bg-accent-soft text-accent-fg"
                      : "border-line-subtle bg-elevated text-ink-secondary hover:text-ink-primary"
                  }`}
                >
                  {f.label}
                </button>
              ))}
            </div>
            <div className="grid grid-cols-5 gap-1.5">
              {STREAM_FORMATS.map((f) => (
                <button
                  key={f.value}
                  type="button"
                  disabled={sources.length > 0 && !allowSingleStream}
                  onClick={() => setFormat(f.value)}
                  className={`py-1 rounded-md border font-mono text-[11px] font-medium transition-colors disabled:opacity-40 disabled:cursor-not-allowed ${
                    format === f.value
                      ? "border-accent bg-accent-soft text-accent-fg"
                      : "border-line-subtle bg-elevated text-ink-secondary hover:text-ink-primary"
                  }`}
                >
                  {f.label}
                </button>
              ))}
            </div>
            {sources.length > 0 && !allowSingleStream && isSingleFileStreamFormat(format) && (
              <p className="text-[11px] text-amber-500 flex items-center gap-1">
                <WarningCircle size={13} />
                <span>{t("Single-file stream formats only support compressing a single file")}</span>
              </p>
            )}
          </div>

          {/* Compression Level */}
          <div className="space-y-1.5">
            <label className="block text-[11px] font-semibold uppercase tracking-wider text-ink-muted">
              {t("Compression Level")}
            </label>
            <div className="grid grid-cols-5 rounded-md border border-line-subtle bg-elevated p-0.5 gap-0.5">
              {LEVELS.map((lvl) => (
                <button
                  key={lvl.value}
                  type="button"
                  onClick={() => setLevel(lvl.value)}
                  className={`py-1.5 rounded-sm text-[11px] font-medium transition-colors ${
                    level === lvl.value
                      ? "bg-surface text-accent-fg shadow-sm"
                      : "text-ink-secondary hover:text-ink-primary"
                  }`}
                >
                  {t(lvl.labelKey)}
                </button>
              ))}
            </div>
          </div>

          {/* Codec Method + Full-Core Thread Slider */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {format === "zip" && (
              <div className="space-y-1.5">
                <label className="block text-[11px] font-semibold uppercase tracking-wider text-ink-muted">
                  {t("Compression Method")}
                </label>
                <select
                  value={zipMethod}
                  onChange={(e) => setZipMethod(e.target.value as ZipCompressionMethod)}
                  className="w-full px-3 py-2 rounded-md bg-elevated border border-line-subtle text-xs text-ink-primary focus:outline-none focus:border-accent"
                >
                  {ZIP_METHODS.map((m) => (
                    <option key={m.value} value={m.value}>
                      {m.label}
                    </option>
                  ))}
                </select>
              </div>
            )}

            <div className={`space-y-1.5 ${format !== "zip" ? "sm:col-span-2" : ""}`}>
              <div className="flex items-center justify-between gap-2">
                <label className="text-[11px] font-semibold uppercase tracking-wider text-ink-muted">
                  {t("Thread Count")}
                </label>
                <div className="flex items-center gap-1.5">
                  <span className="text-xs font-mono font-bold text-ink-primary tabular-nums">
                    {effectiveThreads}T
                  </span>
                  {supportsThreads && effectiveThreads < maxThreads && (
                    <button
                      type="button"
                      onClick={() => setThreads(maxThreads)}
                      className="px-1.5 py-0.5 rounded-sm bg-accent-soft text-accent-fg font-mono text-[10px] font-semibold hover:opacity-90"
                    >
                      MAX
                    </button>
                  )}
                </div>
              </div>
              <input
                type="range"
                min={1}
                max={maxThreads}
                disabled={!supportsThreads}
                value={effectiveThreads}
                onChange={(e) => setThreads(Number(e.target.value))}
                className="w-full disabled:opacity-40 cursor-pointer"
              />
            </div>
          </div>

          {/* Encryption */}
          {supportsPassword && (
            <div className="rounded-lg border border-line-subtle bg-elevated/60 p-3 space-y-2.5">
              <div className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-ink-muted">
                <LockKey size={13} />
                <span>{t("Encryption")}</span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <div className="relative">
                  <input
                    type={showPassword ? "text" : "password"}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder={t("Password (optional)")}
                    className="w-full pl-2.5 pr-8 py-1.5 rounded-md bg-surface border border-line-subtle text-xs text-ink-primary focus:outline-none focus:border-accent"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((v) => !v)}
                    className="absolute right-2 top-1/2 -translate-y-1/2 text-ink-muted hover:text-ink-primary"
                  >
                    {showPassword ? <EyeSlash size={13} /> : <Eye size={13} />}
                  </button>
                </div>
                <input
                  type={showPassword ? "text" : "password"}
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder={t("Confirm Password")}
                  disabled={!password}
                  className="w-full px-2.5 py-1.5 rounded-md bg-surface border border-line-subtle text-xs text-ink-primary focus:outline-none focus:border-accent disabled:opacity-50"
                />
              </div>
              {passwordMismatch && (
                <p className="text-[11px] text-red-500">{t("Passwords do not match")}</p>
              )}
              {format === "seven_zip" && (
                <div className="flex items-center justify-between gap-2 text-xs text-ink-primary pt-0.5">
                  <span>{t("Encrypt File Names")}</span>
                  <Switch
                    checked={encryptNames}
                    disabled={!password}
                    onChange={setEncryptNames}
                    ariaLabel={t("Encrypt File Names")}
                  />
                </div>
              )}
            </div>
          )}

          {/* Split Volumes & SFX */}
          <div className="space-y-2.5">
            <div className="flex items-center justify-between">
              <label className="text-[11px] font-semibold uppercase tracking-wider text-ink-muted">
                {t("Split Volume")}
              </label>
              <button
                type="button"
                onClick={() => setCustomSplit((v) => !v)}
                className="text-[11px] text-accent-fg hover:underline"
              >
                {t("Custom")}
              </button>
            </div>
            <div className="grid grid-cols-5 gap-1">
              {SPLIT_PRESETS.map((p) => {
                const active = !customSplit && splitVolume === p.value;
                return (
                  <button
                    key={p.label}
                    type="button"
                    onClick={() => {
                      setCustomSplit(false);
                      setSplitVolume(p.value);
                    }}
                    className={`py-1 rounded-sm border text-[11px] font-medium transition-colors ${
                      active
                        ? "border-accent bg-accent-soft text-accent-fg"
                        : "border-line-subtle bg-elevated text-ink-secondary hover:text-ink-primary"
                    }`}
                  >
                    {p.value === "" ? t("Off") : p.label}
                  </button>
                );
              })}
            </div>
            {customSplit && (
              <input
                type="text"
                value={splitVolume}
                onChange={(e) => setSplitVolume(e.target.value)}
                placeholder="e.g. 250MB or 2GB"
                className="w-full px-3 py-1.5 rounded-md bg-elevated border border-line-subtle text-xs font-mono text-ink-primary focus:outline-none focus:border-accent"
              />
            )}

            <div className="flex items-center justify-between gap-2 pt-1 text-xs text-ink-primary">
              <span>{t("Self-Extracting (.exe)")}</span>
              <Switch
                checked={sfx}
                disabled={Boolean(systemInfo && !systemInfo.sfx_available)}
                onChange={setSfx}
                ariaLabel={t("Self-Extracting (.exe)")}
              />
            </div>
            {systemInfo && !systemInfo.sfx_available && (
              <p className="text-[11px] text-ink-muted">
                Build <code>sfx-stub</code> alongside FastZIP to enable SFX creation.
              </p>
            )}
          </div>
        </div>

        {/* Sticky Bottom Launch Bar */}
        <div className="p-3.5 border-t border-line-subtle bg-elevated/60 space-y-2.5 shrink-0">
          <div className="space-y-1">
            <label className="block text-[10px] font-semibold uppercase tracking-wider text-ink-muted">
              {t("Output Path")}
            </label>
            <div className="flex gap-1.5">
              <input
                type="text"
                value={outputPath}
                onChange={(e) => setOutputPath(e.target.value, true)}
                placeholder="C:\path\to\archive.zip"
                className="flex-1 px-2.5 py-1.5 rounded-md bg-surface border border-line-subtle text-xs font-mono text-ink-primary focus:outline-none focus:border-accent"
              />
              <button
                type="button"
                onClick={browseOutput}
                className="px-2.5 py-1.5 rounded-md bg-surface hover:bg-hover border border-line-subtle text-xs font-medium text-ink-primary shrink-0"
              >
                {t("Save As")}
              </button>
            </div>
          </div>

          <button
            type="button"
            onClick={startCompression}
            disabled={sources.length === 0 || !outputPath.trim() || passwordMismatch}
            className="w-full inline-flex items-center justify-between gap-2 py-2.5 px-3.5 rounded-md bg-accent hover:bg-accent-hover text-white text-xs font-semibold disabled:opacity-50 disabled:cursor-not-allowed transition-colors active:scale-[0.98]"
          >
            <span className="inline-flex items-center gap-2">
              <Play size={14} weight="fill" />
              <span>{t("Start Compression")}</span>
            </span>
            <span className="font-mono text-[11px] px-1.5 py-0.5 rounded-sm bg-black/20 text-white/95 tabular-nums">
              {formatLabel(format)} · {effectiveThreads}T
              {sources.length > 0 ? ` · ${formatBytes(totalSize)}` : ""}
            </span>
          </button>
        </div>
      </section>
    </div>
  );
}
