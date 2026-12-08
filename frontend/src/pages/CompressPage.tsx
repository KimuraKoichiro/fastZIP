import { useEffect, useMemo, useState } from "react";
import { motion } from "motion/react";
import { open, save } from "@tauri-apps/plugin-dialog";
import {
  BookmarkSimple,
  Eye,
  EyeSlash,
  FilePlus,
  FloppyDisk,
  FolderPlus,
  Funnel,
  Play,
  Trash,
  WarningCircle,
  X,
} from "@phosphor-icons/react";
import { StagingFolioGraphic } from "../components/StudioArtwork";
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
import { playTick } from "../lib/tactileSound";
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

  const applyIntentRecipe = (recipe: "share" | "vault" | "warp" | "clean_code") => {
    playTick();
    if (recipe === "share") {
      setFormat("zip");
      setLevel("normal");
      setZipMethod("deflate");
      setEncryptNames(false);
    } else if (recipe === "vault") {
      setFormat("seven_zip");
      setLevel("ultra");
    } else if (recipe === "warp") {
      setFormat("tar_zst");
      setLevel("fastest");
    } else {
      setFormat("zip");
      setLevel("normal");
      setZipMethod("deflate");
      for (const pat of [".git", "node_modules", "target", ".DS_Store", "__MACOSX"]) {
        if (!excludePatterns.includes(pat)) addExcludePattern(pat);
      }
      setShowExclusions(true);
    }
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
    <div className="flex-1 min-h-0 flex flex-col lg:flex-row overflow-hidden bg-surface">
      {/* Left Open Source Plane */}
      <section className="flex-1 min-w-0 min-h-0 flex flex-col bg-canvas/45 border-b lg:border-b-0 lg:border-r border-line-subtle">
        <div className="px-6 py-4 bg-surface border-b border-line-subtle flex flex-wrap items-center justify-between gap-3 shrink-0">
          <div>
            <h2 className="text-[16px] font-semibold text-ink-primary">{t("Staged Sources")}</h2>
            <p className="text-[13px] text-ink-muted tabular-nums mt-0.5">
              {sources.length > 0
                ? `${totalFiles} ${t("Files")}, ${formatBytes(totalSize)}`
                : t("Select files or folders to archive")}
            </p>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={browseFiles}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-elevated hover:bg-hover border border-line-subtle text-[13px] font-medium text-ink-primary transition-colors duration-150"
            >
              <FilePlus size={15} />
              <span>{t("Add Files")}</span>
            </button>
            <button
              type="button"
              onClick={browseFolders}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-elevated hover:bg-hover border border-line-subtle text-[13px] font-medium text-ink-primary transition-colors duration-150"
            >
              <FolderPlus size={15} />
              <span>{t("Add Folders")}</span>
            </button>
            {sources.length > 0 && (
              <button
                type="button"
                onClick={clearSources}
                className="p-2 rounded-full text-ink-muted hover:text-red-500 hover:bg-hover transition-colors duration-150"
                title={t("Clear All")}
              >
                <Trash size={15} />
              </button>
            )}
          </div>
        </div>

        <div className="flex-1 min-h-0 overflow-auto">
          {sources.length === 0 ? (
            <div className="h-full min-h-[280px] flex items-center justify-center p-6 sm:p-10">
              <div className="bezel-outer w-full max-w-lg rounded-[26px]">
                <div className="bezel-inner rounded-[21px] px-8 py-10 flex flex-col items-center justify-center text-center gap-5">
                  <StagingFolioGraphic className="w-48 h-auto" />
                  <div className="space-y-1.5 max-w-sm">
                    <p className="text-[17px] font-semibold tracking-tight text-ink-primary">
                      {t("No sources staged yet")}
                    </p>
                    <p className="text-[13px] text-ink-secondary leading-relaxed">
                      {t("Drop files or folders here, or use the buttons above")}
                    </p>
                  </div>
                  <div className="flex items-center gap-2.5 pt-1">
                    <button
                      type="button"
                      onClick={browseFiles}
                      className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full bg-accent hover:bg-accent-hover text-white text-[13px] font-semibold shadow-glow-accent transition-colors duration-150 active:scale-[0.98]"
                    >
                      <FilePlus size={15} weight="duotone" />
                      <span>{t("Add Files")}</span>
                    </button>
                    <button
                      type="button"
                      onClick={browseFolders}
                      className="inline-flex items-center gap-2 px-4 py-2.5 rounded-full bg-elevated hover:bg-hover border border-line-subtle text-[13px] font-medium text-ink-primary transition-colors duration-150"
                    >
                      <FolderPlus size={15} weight="duotone" />
                      <span>{t("Add Folders")}</span>
                    </button>
                  </div>
                </div>
              </div>
            </div>
          ) : (
            <div className="p-3 space-y-1.5">
              {sources.map((item) => (
                <div
                  key={item.path}
                  className="flex items-center gap-3.5 px-4 py-2.5 rounded-xl bg-surface/65 hover:bg-elevated border border-line-subtle/60 hover:border-line-subtle transition-colors duration-100 group"
                >
                  <FileIcon name={item.name} isDir={item.is_dir} size={19} />
                  <div className="flex-1 min-w-0">
                    <div className="text-[13.5px] font-medium text-ink-primary truncate">
                      {item.name}
                    </div>
                    <div className="text-[12px] text-ink-muted truncate" title={item.path}>
                      {item.path}
                    </div>
                  </div>
                  <div className="text-right shrink-0 tabular-nums">
                    <div className="text-[13px] font-medium text-ink-secondary">
                      {formatBytes(item.size)}
                    </div>
                    {item.is_dir && (
                      <div className="text-[11.5px] text-ink-muted">
                        {item.file_count} {t("Files")}
                      </div>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() => removeSource(item.path)}
                    className="opacity-50 group-hover:opacity-100 p-1.5 rounded-full text-ink-muted hover:text-red-500 hover:bg-hover transition-opacity duration-150"
                  >
                    <X size={14} weight="bold" />
                  </button>
                </div>
              ))}
              {loadingStats && (
                <div className="px-4 py-2.5 text-[13px] text-ink-muted animate-pulse">
                  Calculating directory statistics...
                </div>
              )}
            </div>
          )}
        </div>

        {/* Exclusion Patterns Footer */}
        <div className="bg-surface border-t border-line-subtle px-6 py-3 shrink-0">
          <button
            type="button"
            onClick={() => setShowExclusions((v) => !v)}
            className="w-full flex items-center justify-between text-[13px] font-medium text-ink-secondary hover:text-ink-primary transition-colors duration-150"
          >
            <span className="inline-flex items-center gap-2">
              <Funnel size={14} />
              <span>{t("Exclusion Patterns")}</span>
              {excludePatterns.length > 0 && (
                <span className="text-accent-fg font-semibold tabular-nums">
                  ({excludePatterns.length})
                </span>
              )}
            </span>
            <span className="text-ink-muted">
              {showExclusions ? t("Hide") : t("Edit")}
            </span>
          </button>

          {showExclusions && (
            <div className="mt-3 space-y-2.5">
              <div className="flex gap-2">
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
                  className="flex-1 px-3 py-1.5 rounded-lg bg-elevated border border-line-subtle text-[13px] font-mono text-ink-primary focus:outline-none focus:border-accent"
                />
                <button
                  type="button"
                  onClick={() => {
                    addExcludePattern(patternInput);
                    setPatternInput("");
                  }}
                  className="px-3.5 py-1.5 rounded-lg bg-elevated hover:bg-hover border border-line-subtle text-[13px] font-medium text-ink-primary"
                >
                  {t("Add")}
                </button>
              </div>

              <div className="flex flex-wrap gap-1.5">
                {COMMON_EXCLUSIONS.map((pat) => {
                  const active = excludePatterns.includes(pat);
                  return (
                    <button
                      key={pat}
                      type="button"
                      onClick={() => (active ? removeExcludePattern(pat) : addExcludePattern(pat))}
                      className={`px-2.5 py-1 rounded-md font-mono text-[12px] border transition-colors duration-150 ${
                        active
                          ? "bg-accent-soft border-accent text-accent-fg font-medium"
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
                      className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-accent-soft border border-accent text-accent-fg font-mono text-[12px]"
                    >
                      <span>{pat}</span>
                      <button type="button" onClick={() => removeExcludePattern(pat)}>
                        <X size={11} />
                      </button>
                    </span>
                  ))}
              </div>
            </div>
          )}
        </div>
      </section>

      {/* Right Continuous Inspector Sheet (Separated cleanly by 1px rules) */}
      <aside className="w-full lg:w-[440px] xl:w-[460px] shrink-0 min-h-0 flex flex-col bg-surface">
        <div className="flex-1 min-h-0 overflow-auto px-6 py-4 divide-y divide-line-subtle">
          {/* Intent Recipes (Goal-oriented, Permute-inspired) */}
          <div className="pb-4 space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="text-[13px] font-semibold text-ink-primary">
                {t("Intent Recipes")}
              </span>
              <button
                type="button"
                onClick={() => {
                  playTick();
                  setShowAdvanced((v) => !v);
                }}
                className="text-[12.5px] font-medium text-accent-fg hover:underline"
              >
                {showAdvanced ? t("Simple View") : t("Fine-Tune Parameters")}
              </button>
            </div>

            <div className="grid grid-cols-2 gap-1.5">
              <button
                type="button"
                onClick={() => applyIntentRecipe("share")}
                className={`p-2.5 rounded-lg border text-left transition-colors duration-150 ${
                  format === "zip" && level === "normal" && !excludePatterns.includes("node_modules")
                    ? "border-accent bg-accent-soft"
                    : "border-line-subtle bg-elevated hover:bg-hover"
                }`}
              >
                <div className="text-[13px] font-semibold text-ink-primary">{t("Universal Share")}</div>
                <div className="text-[11.5px] text-ink-muted mt-0.5">ZIP, Deflate SIMD</div>
              </button>
              <button
                type="button"
                onClick={() => applyIntentRecipe("vault")}
                className={`p-2.5 rounded-lg border text-left transition-colors duration-150 ${
                  format === "seven_zip" && level === "ultra"
                    ? "border-accent bg-accent-soft"
                    : "border-line-subtle bg-elevated hover:bg-hover"
                }`}
              >
                <div className="text-[13px] font-semibold text-ink-primary">{t("Maximum Vault")}</div>
                <div className="text-[11.5px] text-ink-muted mt-0.5">7Z, LZMA2 Ultra</div>
              </button>
              <button
                type="button"
                onClick={() => applyIntentRecipe("warp")}
                className={`p-2.5 rounded-lg border text-left transition-colors duration-150 ${
                  format === "tar_zst"
                    ? "border-accent bg-accent-soft"
                    : "border-line-subtle bg-elevated hover:bg-hover"
                }`}
              >
                <div className="text-[13px] font-semibold text-ink-primary">{t("Warp Backup")}</div>
                <div className="text-[11.5px] text-ink-muted mt-0.5">TAR.ZST, {effectiveThreads}T</div>
              </button>
              <button
                type="button"
                onClick={() => applyIntentRecipe("clean_code")}
                className={`p-2.5 rounded-lg border text-left transition-colors duration-150 ${
                  format === "zip" && excludePatterns.includes("node_modules")
                    ? "border-accent bg-accent-soft"
                    : "border-line-subtle bg-elevated hover:bg-hover"
                }`}
              >
                <div className="text-[13px] font-semibold text-ink-primary">{t("Clean Code Drop")}</div>
                <div className="text-[11.5px] text-ink-muted mt-0.5">ZIP, {t("Skip build artifacts")}</div>
              </button>
            </div>
          </div>

          {/* Tactile Speed <-> Size Spectrum Dial (Teenage Engineering inspired) */}
          <div className="py-4 space-y-2.5">
            <div className="flex items-center justify-between text-[13px]">
              <span className="font-medium text-ink-secondary">{t("Speed ↔ Size Dial")}</span>
              <span className="font-mono text-[12px] text-accent-fg font-semibold tabular-nums">
                {t(LEVELS.find((l) => l.value === level)?.labelKey ?? "Normal")}, {effectiveThreads}T
              </span>
            </div>

            <div className="rounded-xl border border-line-subtle bg-elevated p-2 space-y-2">
              <div className="grid grid-cols-5 gap-1">
                {LEVELS.map((lvl, idx) => {
                  const active = level === lvl.value;
                  return (
                    <button
                      key={lvl.value}
                      type="button"
                      onClick={() => {
                        playTick();
                        setLevel(lvl.value);
                      }}
                      className={`relative flex flex-col items-center py-1.5 rounded-lg transition-colors duration-150 ${
                        active
                          ? "text-accent-fg font-semibold"
                          : "text-ink-secondary hover:text-ink-primary"
                      }`}
                    >
                      {active && (
                        <motion.span
                          layoutId="compress-level-thumb"
                          transition={{ type: "spring", stiffness: 460, damping: 34 }}
                          className="absolute inset-0 rounded-lg bg-surface border border-line-strong shadow-sm"
                        />
                      )}
                      <span className="relative z-10 flex items-center gap-0.5 mb-1">
                        {Array.from({ length: 5 }).map((_, dotIdx) => (
                          <span
                            key={dotIdx}
                            className={`w-1 h-2 rounded-full ${
                              dotIdx <= idx
                                ? active
                                  ? "bg-accent"
                                  : "bg-ink-muted"
                                : "bg-line-subtle"
                            }`}
                          />
                        ))}
                      </span>
                      <span className="relative z-10 text-[11.5px] leading-none">{t(lvl.labelKey)}</span>
                    </button>
                  );
                })}
              </div>
              <div className="flex items-center justify-between px-1 text-[11.5px] text-ink-muted">
                <span>{t("Peak throughput")}</span>
                <span>{t("Smallest footprint")}</span>
              </div>
            </div>
          </div>

          {/* Progressive Disclosure: Full Technical Matrix */}
          {(showAdvanced || presets.length > 0 || Boolean(password) || Boolean(splitVolume) || sfx) && (
            <div className="py-3.5 space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-[13px] font-medium text-ink-secondary">{t("Presets")}</span>
                <button
                  type="button"
                  onClick={() => setSavingPresetOpen((v) => !v)}
                  className="inline-flex items-center gap-1 text-[13px] font-medium text-accent-fg hover:underline"
                >
                  <BookmarkSimple size={13} />
                  <span>{t("Save Preset")}</span>
                </button>
              </div>

                <div className="grid grid-cols-2 rounded-lg border border-line-subtle bg-elevated p-0.5 gap-0.5">
                  <button
                    type="button"
                    onClick={() => applyBuiltInProfile("zip")}
                    className="px-2.5 py-1.5 rounded-md hover:bg-surface text-[13px] font-medium text-ink-primary transition-colors duration-150 truncate"
                  >
                    {t("Balanced ZIP")}
                  </button>
                  <button
                    type="button"
                    onClick={() => applyBuiltInProfile("7z")}
                    className="px-2.5 py-1.5 rounded-md hover:bg-surface text-[13px] font-medium text-ink-primary transition-colors duration-150 truncate"
                  >
                    {t("Ultra Compact 7Z")}
                  </button>
                  <button
                    type="button"
                    onClick={() => applyBuiltInProfile("zst")}
                    className="px-2.5 py-1.5 rounded-md hover:bg-surface text-[13px] font-medium text-ink-primary transition-colors duration-150 truncate"
                  >
                    {t("Fast TAR.ZST")}
                  </button>
                  <button
                    type="button"
                    onClick={() => applyBuiltInProfile("targz")}
                    className="px-2.5 py-1.5 rounded-md hover:bg-surface text-[13px] font-medium text-ink-primary transition-colors duration-150 truncate"
                  >
                    {t("Standard TAR.GZ")}
                  </button>
                </div>

            {presets.length > 0 && (
              <div className="flex flex-wrap gap-1.5 pt-1">
                {presets.map((name) => (
                  <div
                    key={name}
                    className="inline-flex items-center rounded-md border border-line-subtle bg-elevated text-[13px] overflow-hidden"
                  >
                    <button
                      type="button"
                      onClick={() =>
                        applySavedPreset(name)
                          .then(() => addToast(`Loaded preset "${name}"`, "info"))
                          .catch((err) => addToast(String(err), "error"))
                      }
                      className="px-2.5 py-1 hover:bg-hover text-ink-primary font-medium"
                    >
                      {name}
                    </button>
                    <button
                      type="button"
                      onClick={() => deleteSavedPreset(name)}
                      title={t("Delete Preset")}
                      className="px-1.5 py-1 text-ink-muted hover:text-red-500 border-l border-line-subtle"
                    >
                      <X size={11} />
                    </button>
                  </div>
                ))}
              </div>
            )}

            {savingPresetOpen && (
              <form onSubmit={handleSavePreset} className="flex gap-2 pt-1">
                <input
                  type="text"
                  value={presetInput}
                  onChange={(e) => setPresetInput(e.target.value)}
                  placeholder={t("Preset name")}
                  className="flex-1 px-3 py-1.5 rounded-lg bg-elevated border border-line-subtle text-[13px] text-ink-primary focus:outline-none focus:border-accent"
                />
                <button
                  type="submit"
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-accent text-white text-[13px] font-medium"
                >
                  <FloppyDisk size={14} />
                  <span>{t("Add")}</span>
                </button>
              </form>
            )}
          </div>
          )}

          {/* Archive Format */}
          {showAdvanced && (
            <>
              <div className="py-3.5 space-y-2">
            <label className="block text-[13px] font-medium text-ink-secondary">
              {t("Archive Format")}
            </label>
            <div className="grid grid-cols-4 rounded-lg border border-line-subtle bg-elevated p-0.5 gap-0.5">
              {ARCHIVE_FORMATS.map((f) => (
                <button
                  key={f.value}
                  type="button"
                  onClick={() => setFormat(f.value)}
                  className={`py-1.5 rounded-md text-[13px] font-medium transition-colors duration-150 ${
                    format === f.value
                      ? "bg-surface text-accent-fg shadow-sm font-semibold"
                      : "text-ink-secondary hover:text-ink-primary"
                  }`}
                >
                  {f.label}
                </button>
              ))}
            </div>
            <div className="grid grid-cols-5 rounded-lg border border-line-subtle bg-elevated p-0.5 gap-0.5">
              {STREAM_FORMATS.map((f) => (
                <button
                  key={f.value}
                  type="button"
                  disabled={sources.length > 0 && !allowSingleStream}
                  onClick={() => setFormat(f.value)}
                  className={`py-1 rounded-md text-[12px] font-medium transition-colors duration-150 disabled:opacity-40 disabled:cursor-not-allowed ${
                    format === f.value
                      ? "bg-surface text-accent-fg shadow-sm font-semibold"
                      : "text-ink-secondary hover:text-ink-primary"
                  }`}
                >
                  {f.label}
                </button>
              ))}
            </div>
            {sources.length > 0 && !allowSingleStream && isSingleFileStreamFormat(format) && (
              <p className="text-[12px] text-amber-600 dark:text-amber-400 flex items-center gap-1.5">
                <WarningCircle size={14} />
                <span>{t("Single-file stream formats only support compressing a single file")}</span>
              </p>
            )}
          </div>

          {/* Compression Level */}
          <div className="py-3.5 space-y-2">
            <label className="block text-[13px] font-medium text-ink-secondary">
              {t("Compression Level")}
            </label>
            <div className="grid grid-cols-5 rounded-lg border border-line-subtle bg-elevated p-0.5 gap-0.5">
              {LEVELS.map((lvl) => (
                <button
                  key={lvl.value}
                  type="button"
                  onClick={() => setLevel(lvl.value)}
                  className={`py-1.5 rounded-md text-[12.5px] font-medium transition-colors duration-150 ${
                    level === lvl.value
                      ? "bg-surface text-accent-fg shadow-sm font-semibold"
                      : "text-ink-secondary hover:text-ink-primary"
                  }`}
                >
                  {t(lvl.labelKey)}
                </button>
              ))}
            </div>
          </div>

          {/* Method + Full-Core Thread Slider */}
          <div className="py-3.5 grid grid-cols-1 sm:grid-cols-2 gap-4">
            {format === "zip" && (
              <div className="space-y-1.5">
                <label className="block text-[13px] font-medium text-ink-secondary">
                  {t("Compression Method")}
                </label>
                <select
                  value={zipMethod}
                  onChange={(e) => setZipMethod(e.target.value as ZipCompressionMethod)}
                  className="w-full px-3 py-2 rounded-lg bg-elevated border border-line-subtle text-[13px] text-ink-primary focus:outline-none focus:border-accent"
                >
                  {ZIP_METHODS.map((m) => (
                    <option key={m.value} value={m.value}>
                      {m.label}
                    </option>
                  ))}
                </select>
              </div>
            )}

            <div className={`space-y-2 ${format !== "zip" ? "sm:col-span-2" : ""}`}>
              <div className="flex items-center justify-between gap-2">
                <label className="text-[13px] font-medium text-ink-secondary">
                  {t("Thread Count")}
                </label>
                <div className="flex items-center gap-2">
                  <span className="text-[13px] font-semibold text-ink-primary tabular-nums">
                    {effectiveThreads}T
                  </span>
                  {supportsThreads && effectiveThreads < maxThreads && (
                    <button
                      type="button"
                      onClick={() => setThreads(maxThreads)}
                      className="text-[12px] font-semibold text-accent-fg hover:underline"
                    >
                      {t("Max")}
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
            <div className="py-3.5 space-y-2">
              <label className="block text-[13px] font-medium text-ink-secondary">
                {t("Encryption")}
              </label>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <div className="relative">
                  <input
                    type={showPassword ? "text" : "password"}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder={t("Password (optional)")}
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
                <input
                  type={showPassword ? "text" : "password"}
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder={t("Confirm Password")}
                  disabled={!password}
                  className="w-full px-3 py-2 rounded-lg bg-elevated border border-line-subtle text-[13px] text-ink-primary focus:outline-none focus:border-accent disabled:opacity-50"
                />
              </div>
              {passwordMismatch && (
                <p className="text-[12px] text-red-500">{t("Passwords do not match")}</p>
              )}
              {format === "seven_zip" && (
                <div className="flex items-center justify-between gap-2 text-[13px] text-ink-primary pt-1">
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
          <div className="pt-3.5 space-y-2.5">
            <div className="flex items-center justify-between">
              <label className="text-[13px] font-medium text-ink-secondary">
                {t("Split Volume")}
              </label>
              <button
                type="button"
                onClick={() => setCustomSplit((v) => !v)}
                className="text-[13px] font-medium text-accent-fg hover:underline"
              >
                {t("Custom")}
              </button>
            </div>
            <div className="grid grid-cols-5 rounded-lg border border-line-subtle bg-elevated p-0.5 gap-0.5">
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
                    className={`py-1 rounded-md text-[12px] font-medium transition-colors duration-150 ${
                      active
                        ? "bg-surface text-accent-fg shadow-sm font-semibold"
                        : "text-ink-secondary hover:text-ink-primary"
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
                className="w-full px-3 py-2 rounded-lg bg-elevated border border-line-subtle text-[13px] font-mono text-ink-primary focus:outline-none focus:border-accent"
              />
            )}

            <div className="flex items-center justify-between gap-2 pt-2 text-[13px] text-ink-primary">
              <span>{t("Self-Extracting (.exe)")}</span>
              <Switch
                checked={sfx}
                disabled={Boolean(systemInfo && !systemInfo.sfx_available)}
                onChange={setSfx}
                ariaLabel={t("Self-Extracting (.exe)")}
              />
            </div>
            {systemInfo && !systemInfo.sfx_available && (
              <p className="text-[12px] text-ink-muted">
                Build sfx-stub alongside FastZIP to enable SFX creation.
              </p>
            )}
          </div>
            </>
          )}
        </div>

        {/* Sticky Bottom Output & Launch Footer */}
        <div className="px-6 py-4 border-t border-line-subtle bg-canvas/55 space-y-3 shrink-0">
          <div className="space-y-1.5">
            <label className="block text-[13px] font-medium text-ink-secondary">
              {t("Output Path")}
            </label>
            <div className="flex gap-2">
              <input
                type="text"
                value={outputPath}
                onChange={(e) => setOutputPath(e.target.value, true)}
                placeholder="C:\path\to\archive.zip"
                className="flex-1 px-3 py-2 rounded-lg bg-surface border border-line-subtle text-[13px] text-ink-primary focus:outline-none focus:border-accent"
              />
              <button
                type="button"
                onClick={browseOutput}
                className="px-3 py-2 rounded-lg bg-surface hover:bg-hover border border-line-subtle text-[13px] font-medium text-ink-primary shrink-0 transition-colors duration-150"
              >
                {t("Save As")}
              </button>
            </div>
          </div>

          <button
            type="button"
            onClick={startCompression}
            disabled={sources.length === 0 || !outputPath.trim() || passwordMismatch}
            className="w-full inline-flex items-center justify-between gap-2 py-2.5 px-5 rounded-full bg-accent hover:bg-accent-hover text-white text-[14px] font-semibold shadow-glow-accent disabled:opacity-50 disabled:shadow-none disabled:cursor-not-allowed transition-colors duration-150 active:scale-[0.98]"
          >
            <span className="inline-flex items-center gap-2">
              <Play size={15} weight="fill" />
              <span>{t("Start Compression")}</span>
            </span>
            <span className="text-[13px] font-medium text-white/90 tabular-nums">
              {formatLabel(format)} {effectiveThreads}T
              {sources.length > 0 ? `, ${formatBytes(totalSize)}` : ""}
            </span>
          </button>
        </div>
      </aside>
    </div>
  );
}
