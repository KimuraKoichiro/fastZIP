import { create } from "zustand";
import { tauriInvoke } from "../lib/tauri";
import {
  isSingleFileStreamFormat,
  replaceArchiveExtension,
  suggestArchiveOutputPath,
} from "../lib/format";
import type {
  CompressionFormat,
  CompressionLevel,
  DecodedPreset,
  PathStat,
  ZipCompressionMethod,
} from "../types";

interface CompressState {
  sources: PathStat[];
  excludePatterns: string[];
  outputPath: string;
  outputManuallyEdited: boolean;
  format: CompressionFormat;
  level: CompressionLevel;
  zipMethod: ZipCompressionMethod;
  threads: number;
  password: string;
  confirmPassword: string;
  encryptNames: boolean;
  splitVolume: string;
  sfx: boolean;
  presets: string[];
  loadingStats: boolean;

  addPaths: (paths: string[]) => Promise<void>;
  replacePaths: (paths: string[], preferredFormat?: CompressionFormat | null) => Promise<void>;
  removeSource: (path: string) => void;
  clearSources: () => void;
  addExcludePattern: (pattern: string) => void;
  removeExcludePattern: (pattern: string) => void;
  setOutputPath: (path: string, manual?: boolean) => void;
  setFormat: (format: CompressionFormat) => void;
  setLevel: (level: CompressionLevel) => void;
  setZipMethod: (method: ZipCompressionMethod) => void;
  setThreads: (threads: number) => void;
  setPassword: (password: string) => void;
  setConfirmPassword: (confirmPassword: string) => void;
  setEncryptNames: (encryptNames: boolean) => void;
  setSplitVolume: (splitVolume: string) => void;
  setSfx: (sfx: boolean) => void;
  refreshPresets: () => Promise<void>;
  applySavedPreset: (name: string) => Promise<void>;
  saveCurrentPreset: (name: string) => Promise<void>;
  deleteSavedPreset: (name: string) => Promise<void>;
}

function defaultThreadCount(): number {
  const hw = typeof navigator !== "undefined" && navigator.hardwareConcurrency ? navigator.hardwareConcurrency : 8;
  return Math.max(1, Math.min(32, hw));
}

export const useCompressStore = create<CompressState>()((set, get) => ({
  sources: [],
  excludePatterns: [],
  outputPath: "",
  outputManuallyEdited: false,
  format: "zip",
  level: "normal",
  zipMethod: "deflate",
  threads: defaultThreadCount(),
  password: "",
  confirmPassword: "",
  encryptNames: false,
  splitVolume: "",
  sfx: false,
  presets: [],
  loadingStats: false,

  addPaths: async (paths) => {
    const existing = get().sources;
    const uniqueNew = paths.filter((p) => !existing.some((s) => s.path === p));
    if (uniqueNew.length === 0) return;

    set({ loadingStats: true });
    try {
      const stats = await tauriInvoke<PathStat[]>("stat_paths", { paths: uniqueNew });
      const merged = [...get().sources, ...stats];
      let nextFormat = get().format;
      const singleStreamOnly = merged.length === 1 && !merged[0].is_dir;
      if (!singleStreamOnly && isSingleFileStreamFormat(nextFormat)) {
        nextFormat = "tar_zst";
      }
      const nextOutput = get().outputManuallyEdited
        ? get().outputPath
        : suggestArchiveOutputPath(merged, nextFormat);

      set({
        sources: merged,
        format: nextFormat,
        outputPath: nextOutput,
        loadingStats: false,
      });
    } catch {
      set({ loadingStats: false });
    }
  },

  replacePaths: async (paths, preferredFormat) => {
    set({ loadingStats: true });
    try {
      const stats = await tauriInvoke<PathStat[]>("stat_paths", { paths });
      let nextFormat = preferredFormat ?? get().format;
      const singleStreamOnly = stats.length === 1 && !stats[0].is_dir;
      if (!singleStreamOnly && isSingleFileStreamFormat(nextFormat)) {
        nextFormat = "tar_zst";
      }
      const nextOutput = suggestArchiveOutputPath(stats, nextFormat);
      set({
        sources: stats,
        format: nextFormat,
        outputPath: nextOutput,
        outputManuallyEdited: false,
        loadingStats: false,
      });
    } catch {
      set({ loadingStats: false });
    }
  },

  removeSource: (path) =>
    set((s) => {
      const nextSources = s.sources.filter((item) => item.path !== path);
      const nextOutput =
        nextSources.length === 0
          ? ""
          : s.outputManuallyEdited
            ? s.outputPath
            : suggestArchiveOutputPath(nextSources, s.format);
      return { sources: nextSources, outputPath: nextOutput };
    }),

  clearSources: () => set({ sources: [], outputPath: "", outputManuallyEdited: false }),

  addExcludePattern: (pattern) => {
    const trimmed = pattern.trim();
    if (!trimmed) return;
    set((s) =>
      s.excludePatterns.includes(trimmed)
        ? s
        : { excludePatterns: [...s.excludePatterns, trimmed] },
    );
  },

  removeExcludePattern: (pattern) =>
    set((s) => ({
      excludePatterns: s.excludePatterns.filter((p) => p !== pattern),
    })),

  setOutputPath: (outputPath, manual = true) =>
    set({ outputPath, outputManuallyEdited: manual }),

  setFormat: (format) =>
    set((s) => {
      const nextOutput = s.outputPath
        ? s.sfx
          ? s.outputPath
          : replaceArchiveExtension(s.outputPath, format)
        : suggestArchiveOutputPath(s.sources, format);
      return {
        format,
        outputPath: nextOutput,
        encryptNames: format === "seven_zip" ? s.encryptNames : false,
      };
    }),

  setLevel: (level) => set({ level }),
  setZipMethod: (zipMethod) => set({ zipMethod }),
  setThreads: (threads) => set({ threads: Math.max(1, Math.min(64, threads)) }),
  setPassword: (password) => set({ password }),
  setConfirmPassword: (confirmPassword) => set({ confirmPassword }),
  setEncryptNames: (encryptNames) => set({ encryptNames }),
  setSplitVolume: (splitVolume) => set({ splitVolume }),

  setSfx: (sfx) =>
    set((s) => {
      if (!s.outputPath) return { sfx };
      if (sfx && !s.outputPath.toLowerCase().endsWith(".exe")) {
        return { sfx, outputPath: replaceArchiveExtension(s.outputPath, s.format).replace(/\.[^.]+(\.(gz|bz2|xz|zst|lz4))?$/, ".exe") };
      }
      if (!sfx && s.outputPath.toLowerCase().endsWith(".exe")) {
        return { sfx, outputPath: replaceArchiveExtension(s.outputPath, s.format) };
      }
      return { sfx };
    }),

  refreshPresets: async () => {
    const presets = await tauriInvoke<string[]>("list_presets").catch(() => []);
    set({ presets });
  },

  applySavedPreset: async (name) => {
    const raw = await tauriInvoke<string>("load_preset", { name });
    const decoded = await tauriInvoke<DecodedPreset>("decode_preset_value", { value: raw });
    set((s) => {
      const nextOutput = s.outputPath
        ? replaceArchiveExtension(s.outputPath, decoded.format)
        : suggestArchiveOutputPath(s.sources, decoded.format);
      return {
        format: decoded.format,
        level: decoded.level,
        zipMethod: decoded.zip_method,
        threads: decoded.thread_count,
        encryptNames: decoded.encrypt_file_names,
        outputPath: nextOutput,
      };
    });
  },

  saveCurrentPreset: async (name) => {
    const s = get();
    const encoded = await tauriInvoke<string>("encode_preset_value", {
      format: s.format,
      level: s.level,
      method: s.zipMethod,
      threads: s.threads,
      encryptFileNames: s.encryptNames,
    });
    await tauriInvoke("save_preset", { name, value: encoded });
    await get().refreshPresets();
  },

  deleteSavedPreset: async (name) => {
    await tauriInvoke("delete_preset", { name });
    await get().refreshPresets();
  },
}));
