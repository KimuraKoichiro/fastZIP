import { create } from "zustand";

export type LogLevel = "info" | "success" | "warn" | "error";

export interface LogEntry {
  id: number;
  time: Date;
  level: LogLevel;
  source: string;
  message: string;
}

interface LogState {
  logs: LogEntry[];
  pushLog: (message: string, level?: LogLevel, source?: string) => void;
  clearLogs: () => void;
}

let nextLogId = 1;

export const useLogStore = create<LogState>()((set) => ({
  logs: [],
  pushLog: (message, level = "info", source = "app") =>
    set((s) => ({
      logs: [...s.logs.slice(-999), { id: nextLogId++, time: new Date(), level, source, message }],
    })),
  clearLogs: () => set({ logs: [] }),
}));

export function pushLog(message: string, level: LogLevel = "info", source = "app") {
  useLogStore.getState().pushLog(message, level, source);
}
