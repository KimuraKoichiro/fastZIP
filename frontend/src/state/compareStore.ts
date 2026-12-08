import { create } from "zustand";
import { tauriInvoke } from "../lib/tauri";
import type { ArchiveDiffReport, EntryPreview, FilenameEncoding } from "../types";

export type DiffFilter = "all" | "changed" | "added" | "removed" | "modified" | "unchanged";

interface CompareState {
  leftPath: string;
  rightPath: string;
  leftPassword: string;
  rightPassword: string;
  encoding: FilenameEncoding;
  report: ArchiveDiffReport | null;
  loading: boolean;
  error: string;
  filter: DiffFilter;
  searchQuery: string;
  selectedDiffPath: string | null;
  leftPreview: EntryPreview | null;
  rightPreview: EntryPreview | null;
  previewLoading: boolean;
  previewError: string;

  setLeftPath: (path: string) => void;
  setRightPath: (path: string) => void;
  setPair: (left: string, right: string) => void;
  swapPaths: () => void;
  setLeftPassword: (password: string) => void;
  setRightPassword: (password: string) => void;
  setFilter: (filter: DiffFilter) => void;
  setSearchQuery: (query: string) => void;
  runDiff: () => Promise<void>;
  openInMemoryDiff: (entryPath: string) => Promise<void>;
  closeDiffPreview: () => void;
  reset: () => void;
}

export const useCompareStore = create<CompareState>()((set, get) => ({
  leftPath: "",
  rightPath: "",
  leftPassword: "",
  rightPassword: "",
  encoding: "auto",
  report: null,
  loading: false,
  error: "",
  filter: "changed",
  searchQuery: "",
  selectedDiffPath: null,
  leftPreview: null,
  rightPreview: null,
  previewLoading: false,
  previewError: "",

  setLeftPath: (leftPath) => set({ leftPath, report: null, error: "" }),
  setRightPath: (rightPath) => set({ rightPath, report: null, error: "" }),
  setPair: (leftPath, rightPath) =>
    set({
      leftPath,
      rightPath,
      report: null,
      error: "",
      selectedDiffPath: null,
      leftPreview: null,
      rightPreview: null,
    }),

  swapPaths: () => {
    const { leftPath, rightPath, leftPassword, rightPassword } = get();
    set({
      leftPath: rightPath,
      rightPath: leftPath,
      leftPassword: rightPassword,
      rightPassword: leftPassword,
      report: null,
      error: "",
      selectedDiffPath: null,
      leftPreview: null,
      rightPreview: null,
    });
  },

  setLeftPassword: (leftPassword) => set({ leftPassword }),
  setRightPassword: (rightPassword) => set({ rightPassword }),
  setFilter: (filter) => set({ filter }),
  setSearchQuery: (searchQuery) => set({ searchQuery }),

  runDiff: async () => {
    const { leftPath, rightPath, leftPassword, rightPassword, encoding } = get();
    if (!leftPath || !rightPath) return;

    set({
      loading: true,
      error: "",
      selectedDiffPath: null,
      leftPreview: null,
      rightPreview: null,
    });

    try {
      const report = await tauriInvoke<ArchiveDiffReport>("diff_archives", {
        leftPath,
        rightPath,
        leftPassword: leftPassword || null,
        rightPassword: rightPassword || null,
        encoding,
      });
      const hasChanges = report.added_count + report.removed_count + report.modified_count > 0;
      set({
        report,
        loading: false,
        filter: hasChanges ? "changed" : "all",
      });
    } catch (err) {
      set({ loading: false, error: String(err) });
    }
  },

  openInMemoryDiff: async (entryPath) => {
    const { report, leftPath, rightPath, leftPassword, rightPassword, encoding } = get();
    if (!report) return;
    const item = report.entries.find((e) => e.path === entryPath);
    if (!item || item.is_dir) return;

    set({
      selectedDiffPath: entryPath,
      leftPreview: null,
      rightPreview: null,
      previewLoading: true,
      previewError: "",
    });

    const fetchSide = async (path: string, password: string): Promise<EntryPreview | null> =>
      tauriInvoke<EntryPreview>("preview_archive_entry", {
        path,
        entryPath,
        password: password || null,
        encoding,
      });

    try {
      const [leftPreview, rightPreview] = await Promise.all([
        item.left_size !== null ? fetchSide(leftPath, leftPassword) : Promise.resolve(null),
        item.right_size !== null ? fetchSide(rightPath, rightPassword) : Promise.resolve(null),
      ]);
      set({ leftPreview, rightPreview, previewLoading: false });
    } catch (err) {
      set({ previewLoading: false, previewError: String(err) });
    }
  },

  closeDiffPreview: () =>
    set({
      selectedDiffPath: null,
      leftPreview: null,
      rightPreview: null,
      previewLoading: false,
      previewError: "",
    }),

  reset: () =>
    set({
      report: null,
      loading: false,
      error: "",
      selectedDiffPath: null,
      leftPreview: null,
      rightPreview: null,
    }),
}));
