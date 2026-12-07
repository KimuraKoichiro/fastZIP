import { create } from "zustand";
import type { PageKey } from "../types";

export interface ToastAction {
  label: string;
  onClick: () => void;
}

export interface Toast {
  id: number;
  message: string;
  kind: "info" | "error" | "success";
  action?: ToastAction;
}

const RECENT_STORAGE_KEY = "fastzip.recentArchives.v1";

function loadRecentArchives(): string[] {
  try {
    const raw = localStorage.getItem(RECENT_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter((x): x is string => typeof x === "string").slice(0, 10) : [];
  } catch {
    return [];
  }
}

function saveRecentArchives(paths: string[]) {
  try {
    localStorage.setItem(RECENT_STORAGE_KEY, JSON.stringify(paths.slice(0, 10)));
  } catch {
    // ignore storage quota failures
  }
}

interface UIState {
  activePage: PageKey;
  sidebarCollapsed: boolean;
  commandPaletteOpen: boolean;
  dragOver: boolean;
  toasts: Toast[];
  recentArchives: string[];

  setPage: (page: PageKey) => void;
  toggleSidebar: () => void;
  setCommandPaletteOpen: (open: boolean) => void;
  setDragOver: (over: boolean) => void;
  addToast: (message: string, kind?: "info" | "error" | "success", action?: ToastAction) => void;
  removeToast: (id: number) => void;
  addRecentArchive: (path: string) => void;
  removeRecentArchive: (path: string) => void;
  clearRecentArchives: () => void;
}

let nextToastId = 1;

export const useUIStore = create<UIState>()((set) => ({
  activePage: "explorer",
  sidebarCollapsed: false,
  commandPaletteOpen: false,
  dragOver: false,
  toasts: [],
  recentArchives: loadRecentArchives(),

  setPage: (activePage) => set({ activePage }),
  toggleSidebar: () => set((s) => ({ sidebarCollapsed: !s.sidebarCollapsed })),
  setCommandPaletteOpen: (commandPaletteOpen) => set({ commandPaletteOpen }),
  setDragOver: (dragOver) => set({ dragOver }),

  addToast: (message, kind = "info", action) => {
    const id = nextToastId++;
    set((s) => ({ toasts: [...s.toasts.slice(-4), { id, message, kind, action }] }));
    setTimeout(() => {
      set((s) => ({ toasts: s.toasts.filter((t) => t.id !== id) }));
    }, action ? 6500 : 4200);
  },

  removeToast: (id) => set((s) => ({ toasts: s.toasts.filter((t) => t.id !== id) })),

  addRecentArchive: (path) =>
    set((s) => {
      const next = [path, ...s.recentArchives.filter((p) => p !== path)].slice(0, 10);
      saveRecentArchives(next);
      return { recentArchives: next };
    }),

  removeRecentArchive: (path) =>
    set((s) => {
      const next = s.recentArchives.filter((p) => p !== path);
      saveRecentArchives(next);
      return { recentArchives: next };
    }),

  clearRecentArchives: () => {
    saveRecentArchives([]);
    set({ recentArchives: [] });
  },
}));
