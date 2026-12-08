import { create } from "zustand";
import { tauriInvoke } from "../lib/tauri";
import { buildArchiveTreeIndex, type ArchiveTreeIndex } from "../lib/archiveTree";
import { useLogStore } from "./logStore";
import { useUIStore } from "./uiStore";
import type {
  ArchiveEntry,
  ArchiveInspection,
  EntryPreview,
  FilenameEncoding,
  TestReport,
} from "../types";

export type ExplorerViewMode = "tree" | "grid" | "flat" | "xray";
export type SortField = "name" | "size" | "packed" | "ratio";
export type SortDir = "asc" | "desc";

interface ExplorerState {
  archivePath: string;
  inspection: ArchiveInspection | null;
  entries: ArchiveEntry[];
  treeIndex: ArchiveTreeIndex | null;
  encoding: FilenameEncoding;
  password: string;
  needsPassword: boolean;
  passwordError: string;
  currentFolder: string;
  viewMode: ExplorerViewMode;
  selectedPaths: Set<string>;
  searchQuery: string;
  sortField: SortField;
  sortDir: SortDir;
  loading: boolean;
  error: string;
  testReport: TestReport | null;
  testing: boolean;
  preview: EntryPreview | null;
  previewLoading: boolean;
  previewError: string;

  openArchive: (path: string, passwordOverride?: string, encodingOverride?: FilenameEncoding) => Promise<void>;
  reloadEntries: (passwordOverride?: string, encodingOverride?: FilenameEncoding) => Promise<void>;
  closeArchive: () => void;
  setEncoding: (encoding: FilenameEncoding) => Promise<void>;
  submitPassword: (password: string) => Promise<void>;
  dismissPasswordPrompt: () => void;
  setCurrentFolder: (folder: string) => void;
  setViewMode: (mode: ExplorerViewMode) => void;
  setSearchQuery: (q: string) => void;
  setSort: (field: SortField) => void;
  toggleSelect: (path: string) => void;
  selectMultiple: (paths: string[], checked: boolean) => void;
  clearSelection: () => void;
  runIntegrityTest: () => Promise<void>;
  clearTestReport: () => void;
  openPreview: (entryPath: string) => Promise<void>;
  closePreview: () => void;
}

function isPasswordError(msg: string): boolean {
  const lower = msg.toLowerCase();
  return lower.includes("password") || lower.includes("encrypted") || lower.includes("bad password");
}

export const useExplorerStore = create<ExplorerState>()((set, get) => ({
  archivePath: "",
  inspection: null,
  entries: [],
  treeIndex: null,
  encoding: "auto",
  password: "",
  needsPassword: false,
  passwordError: "",
  currentFolder: "",
  viewMode: "tree",
  selectedPaths: new Set(),
  searchQuery: "",
  sortField: "name",
  sortDir: "asc",
  loading: false,
  error: "",
  testReport: null,
  testing: false,
  preview: null,
  previewLoading: false,
  previewError: "",

  openArchive: async (path, passwordOverride, encodingOverride) => {
    const encoding = encodingOverride ?? get().encoding;
    const password = passwordOverride !== undefined ? passwordOverride : "";
    set({
      archivePath: path,
      inspection: null,
      entries: [],
      treeIndex: null,
      password,
      needsPassword: false,
      passwordError: "",
      currentFolder: "",
      selectedPaths: new Set(),
      searchQuery: "",
      loading: true,
      error: "",
      testReport: null,
      preview: null,
      previewError: "",
    });

    try {
      const inspection = await tauriInvoke<ArchiveInspection>("inspect_archive", { path });
      set({ inspection });

      if (!inspection.backend_available) {
        const msg = inspection.backend_detail;
        set({ loading: false, error: msg });
        useLogStore.getState().pushLog(msg, "warn", "explorer");
        return;
      }

      const entries = await tauriInvoke<ArchiveEntry[]>("list_archive", {
        path,
        password: password || null,
        encoding,
      });

      const treeIndex = buildArchiveTreeIndex(entries);
      const rootItems = treeIndex.byFolder.get("") ?? [];
      const autoFolder =
        rootItems.length === 1 && rootItems[0].isDir ? rootItems[0].fullPath : "";
      set({
        entries,
        treeIndex,
        currentFolder: autoFolder,
        loading: false,
        needsPassword: false,
        passwordError: "",
      });
      useUIStore.getState().addRecentArchive(path);
      useLogStore
        .getState()
        .pushLog(`Opened ${path} (${entries.length} entries)`, "info", "explorer");
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      if (isPasswordError(msg)) {
        set({
          loading: false,
          needsPassword: true,
          passwordError: password ? msg : "",
        });
      } else {
        set({ loading: false, error: msg });
        useUIStore.getState().addToast(msg, "error");
        useLogStore.getState().pushLog(`Failed to open ${path}: ${msg}`, "error", "explorer");
      }
    }
  },

  reloadEntries: async (passwordOverride, encodingOverride) => {
    const state = get();
    if (!state.archivePath) return;
    const password = passwordOverride !== undefined ? passwordOverride : state.password;
    const encoding = encodingOverride ?? state.encoding;

    set({ loading: true, error: "", passwordError: "" });
    try {
      const entries = await tauriInvoke<ArchiveEntry[]>("list_archive", {
        path: state.archivePath,
        password: password || null,
        encoding,
      });
      const treeIndex = buildArchiveTreeIndex(entries);
      const rootItems = treeIndex.byFolder.get("") ?? [];
      const nextFolder =
        state.currentFolder === "" && rootItems.length === 1 && rootItems[0].isDir
          ? rootItems[0].fullPath
          : state.currentFolder;
      set({
        entries,
        treeIndex,
        currentFolder: nextFolder,
        password,
        encoding,
        loading: false,
        needsPassword: false,
        passwordError: "",
      });
      useUIStore.getState().addRecentArchive(state.archivePath);
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      if (isPasswordError(msg)) {
        set({ loading: false, needsPassword: true, passwordError: msg });
      } else {
        set({ loading: false, error: msg });
        useUIStore.getState().addToast(msg, "error");
      }
    }
  },

  closeArchive: () =>
    set({
      archivePath: "",
      inspection: null,
      entries: [],
      treeIndex: null,
      password: "",
      needsPassword: false,
      passwordError: "",
      currentFolder: "",
      selectedPaths: new Set(),
      searchQuery: "",
      loading: false,
      error: "",
      testReport: null,
      preview: null,
      previewError: "",
    }),

  setEncoding: async (encoding) => {
    set({ encoding });
    if (get().archivePath) {
      await get().reloadEntries(undefined, encoding);
    }
  },

  submitPassword: async (password) => {
    set({ password });
    await get().reloadEntries(password);
  },

  dismissPasswordPrompt: () => set({ needsPassword: false }),

  setCurrentFolder: (currentFolder) => set({ currentFolder, selectedPaths: new Set() }),
  setViewMode: (viewMode) => set({ viewMode }),
  setSearchQuery: (searchQuery) => set({ searchQuery }),

  setSort: (field) =>
    set((s) => ({
      sortField: field,
      sortDir: s.sortField === field && s.sortDir === "asc" ? "desc" : "asc",
    })),

  toggleSelect: (path) =>
    set((s) => {
      const next = new Set(s.selectedPaths);
      if (next.has(path)) next.delete(path);
      else next.add(path);
      return { selectedPaths: next };
    }),

  selectMultiple: (paths, checked) =>
    set((s) => {
      const next = new Set(s.selectedPaths);
      for (const p of paths) {
        if (checked) next.add(p);
        else next.delete(p);
      }
      return { selectedPaths: next };
    }),

  clearSelection: () => set({ selectedPaths: new Set() }),

  runIntegrityTest: async () => {
    const { archivePath, password } = get();
    if (!archivePath) return;
    set({ testing: true, testReport: null });
    try {
      const report = await tauriInvoke<TestReport>("test_archive", {
        path: archivePath,
        password: password || null,
      });
      set({ testReport: report, testing: false });
      const healthy = report.entries_failed === 0 && report.errors.length === 0;
      useLogStore
        .getState()
        .pushLog(
          `Integrity test for ${archivePath}: ${healthy ? "OK" : `${report.entries_failed} failed`} (${report.entries_tested} entries)`,
          healthy ? "success" : "error",
          "explorer",
        );
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      set({ testing: false });
      useUIStore.getState().addToast(`Integrity test failed: ${msg}`, "error");
      useLogStore.getState().pushLog(`Integrity test failed: ${msg}`, "error", "explorer");
    }
  },

  clearTestReport: () => set({ testReport: null }),

  openPreview: async (entryPath) => {
    const { archivePath, password, encoding } = get();
    if (!archivePath) return;
    set({ previewLoading: true, previewError: "", preview: null });
    try {
      const preview = await tauriInvoke<EntryPreview>("preview_archive_entry", {
        path: archivePath,
        entryPath,
        password: password || null,
        encoding,
      });
      set({ preview, previewLoading: false });
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      set({ previewError: msg, previewLoading: false });
    }
  },

  closePreview: () => set({ preview: null, previewLoading: false, previewError: "" }),
}));
