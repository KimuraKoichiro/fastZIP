import { useEffect } from "react";
import { getCurrentWindow, ProgressBarStatus } from "@tauri-apps/api/window";
import { useTauriEvent } from "./useTauriEvent";
import { useTaskStore } from "../state/taskStore";
import { useUIStore } from "../state/uiStore";
import { useLogStore } from "../state/logStore";
import { useSettingsStore } from "../state/settingsStore";
import { tauriInvoke } from "../lib/tauri";
import { playCompleteChime } from "../lib/tactileSound";
import type {
  TaskCanceledEvent,
  TaskCompletedEvent,
  TaskFailedEvent,
  TaskProgressEvent,
} from "../types";

export function useGlobalTaskEvents() {
  const updateProgress = useTaskStore((s) => s.updateProgress);
  const completeTask = useTaskStore((s) => s.completeTask);
  const failTask = useTaskStore((s) => s.failTask);
  const cancelTask = useTaskStore((s) => s.cancelTask);
  const tasks = useTaskStore((s) => s.tasks);
  const addToast = useUIStore((s) => s.addToast);
  const pushLog = useLogStore((s) => s.pushLog);

  useTauriEvent<TaskProgressEvent>("task-progress", (p) => {
    updateProgress(p.task_id, p.bytes_processed, p.total_bytes, p.speed_mbps, p.elapsed, p.eta_secs);
  });

  useTauriEvent<TaskCompletedEvent>("task-completed", (p) => {
    completeTask(p.task_id, {
      outputPath: p.output_path,
      filesProcessed: p.files_processed,
      directoriesCreated: p.directories_created,
      inputBytes: p.input_bytes,
      outputBytes: p.output_bytes,
      elapsed: p.elapsed,
    });

    const task = useTaskStore.getState().tasks.find((t) => t.id === p.task_id);
    const label = task?.label ?? `#${p.task_id}`;
    pushLog(
      `Task completed: ${label} -> ${p.output_path} (${p.files_processed} files in ${p.elapsed.toFixed(1)}s)`,
      "success",
      task?.kind ?? "task",
    );

    const openFolder = () => {
      tauriInvoke("reveal_in_explorer", { path: p.output_path }).catch(() => {});
    };

    if (useSettingsStore.getState().preferences.open_after_complete) {
      openFolder();
    }

    playCompleteChime();
    addToast(`Completed: ${label}`, "success", {
      label: "Open Folder",
      onClick: openFolder,
    });
  });

  useTauriEvent<TaskFailedEvent>("task-failed", (p) => {
    failTask(p.task_id, p.error);
    const task = useTaskStore.getState().tasks.find((t) => t.id === p.task_id);
    const label = task?.label ?? `#${p.task_id}`;
    pushLog(`Task failed (${label}): ${p.error}`, "error", task?.kind ?? "task");
    addToast(`Failed: ${label} — ${p.error}`, "error");
  });

  useTauriEvent<TaskCanceledEvent>("task-canceled", (p) => {
    cancelTask(p.task_id);
    const task = useTaskStore.getState().tasks.find((t) => t.id === p.task_id);
    const label = task?.label ?? `#${p.task_id}`;
    pushLog(`Task canceled: ${label}`, "warn", task?.kind ?? "task");
  });

  // Sync Windows/OS taskbar progress indicator with running tasks
  useEffect(() => {
    const running = tasks.filter((t) => t.status === "running");
    const win = getCurrentWindow();
    if (running.length === 0) {
      win.setProgressBar({ status: ProgressBarStatus.None }).catch(() => {});
      return;
    }

    const total = running.reduce((acc, t) => acc + t.totalBytes, 0);
    const processed = running.reduce((acc, t) => acc + t.bytesProcessed, 0);
    if (total > 0) {
      const pct = Math.max(1, Math.min(100, Math.round((processed / total) * 100)));
      win
        .setProgressBar({ status: ProgressBarStatus.Normal, progress: pct })
        .catch(() => {});
    } else {
      win.setProgressBar({ status: ProgressBarStatus.Indeterminate }).catch(() => {});
    }
  }, [tasks]);
}
