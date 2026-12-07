import { create } from "zustand";

export interface TaskEntry {
  id: number;
  kind: "extract" | "compress";
  label: string;
  sourcePath: string;
  targetPath: string;
  bytesProcessed: number;
  totalBytes: number;
  speedMbps: number;
  etaSecs: number | null;
  elapsed: number;
  status: "running" | "completed" | "failed" | "canceled";
  filesProcessed?: number;
  directoriesCreated?: number;
  inputBytes?: number;
  outputBytes?: number;
  outputPath?: string;
  error?: string;
  createdAt: number;
}

interface TaskState {
  tasks: TaskEntry[];
  nextId: number;
  allocateTaskId: () => number;
  addTask: (kind: "extract" | "compress", label: string, sourcePath: string, targetPath: string) => number;
  updateProgress: (
    id: number,
    bytesProcessed: number,
    totalBytes: number,
    speedMbps: number,
    elapsed: number,
    etaSecs: number | null,
  ) => void;
  completeTask: (
    id: number,
    details: {
      outputPath: string;
      filesProcessed: number;
      directoriesCreated: number;
      inputBytes: number;
      outputBytes: number;
      elapsed: number;
    },
  ) => void;
  failTask: (id: number, error: string) => void;
  cancelTask: (id: number) => void;
  clearCompleted: () => void;
  clearTasks: () => void;
}

export const useTaskStore = create<TaskState>()((set, get) => ({
  tasks: [],
  nextId: 1,

  allocateTaskId: () => {
    const id = get().nextId;
    set((s) => ({ nextId: s.nextId + 1 }));
    return id;
  },

  addTask: (kind, label, sourcePath, targetPath) => {
    const id = get().nextId;
    set((s) => ({
      nextId: s.nextId + 1,
      tasks: [
        {
          id,
          kind,
          label,
          sourcePath,
          targetPath,
          bytesProcessed: 0,
          totalBytes: 0,
          speedMbps: 0,
          etaSecs: null,
          elapsed: 0,
          status: "running",
          createdAt: Date.now(),
        },
        ...s.tasks,
      ],
    }));
    return id;
  },

  updateProgress: (id, bytesProcessed, totalBytes, speedMbps, elapsed, etaSecs) =>
    set((s) => ({
      tasks: s.tasks.map((t) =>
        t.id === id
          ? {
              ...t,
              bytesProcessed,
              totalBytes: totalBytes > 0 ? totalBytes : t.totalBytes,
              speedMbps,
              elapsed,
              etaSecs,
            }
          : t,
      ),
    })),

  completeTask: (id, details) =>
    set((s) => ({
      tasks: s.tasks.map((t) =>
        t.id === id
          ? {
              ...t,
              status: "completed",
              bytesProcessed: details.inputBytes || t.bytesProcessed,
              totalBytes: details.inputBytes || t.totalBytes,
              outputPath: details.outputPath,
              filesProcessed: details.filesProcessed,
              directoriesCreated: details.directoriesCreated,
              inputBytes: details.inputBytes,
              outputBytes: details.outputBytes,
              elapsed: details.elapsed,
              etaSecs: 0,
            }
          : t,
      ),
    })),

  failTask: (id, error) =>
    set((s) => ({
      tasks: s.tasks.map((t) => (t.id === id ? { ...t, status: "failed", error } : t)),
    })),

  cancelTask: (id) =>
    set((s) => ({
      tasks: s.tasks.map((t) => (t.id === id ? { ...t, status: "canceled" } : t)),
    })),

  clearCompleted: () =>
    set((s) => ({ tasks: s.tasks.filter((t) => t.status === "running") })),

  clearTasks: () => set({ tasks: [] }),
}));
