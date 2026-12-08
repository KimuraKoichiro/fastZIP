import { useEffect } from "react";
import { getCurrentWindow, ProgressBarStatus } from "@tauri-apps/api/window";
import { useTauriEvent } from "./useTauriEvent";
import { useTaskStore } from "../state/taskStore";
import { useUIStore } from "../state/uiStore";
import { useSettingsStore } from "../state/settingsStore";
import { useI18n } from "./useI18n";
import { tauriInvoke } from "../lib/tauri";
import type {
  TaskCanceledEvent,
  TaskCompletedEvent,
  TaskFailedEvent,
  TaskProgressEvent,
} from "../types";

export function useGlobalTaskEvents() {
  const { t } = useI18n();
  const updateProgress = useTaskStore((s) => s.updateProgress);
  const completeTask = useTaskStore((s) => s.completeTask);
  const failTask = useTaskStore((s) => s.failTask);
  const cancelTask = useTaskStore((s) => s.cancelTask);
  const tasks = useTaskStore((s) => s.tasks);
  const addToast = useUIStore((s) => s.addToast);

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

    const task = useTaskStore.getState().tasks.find((item) => item.id === p.task_id);
    const label = task?.label ?? `#${p.task_id}`;

    const openFolder = () => {
      tauriInvoke("reveal_in_explorer", { path: p.output_path }).catch(() => {});
    };

    if (useSettingsStore.getState().preferences.open_after_complete) {
      openFolder();
    }

    addToast(`${t("Completed")}: ${label}`, "success", {
      label: t("Open Folder"),
      onClick: openFolder,
    });
  });

  useTauriEvent<TaskFailedEvent>("task-failed", (p) => {
    failTask(p.task_id, p.error);
    const task = useTaskStore.getState().tasks.find((item) => item.id === p.task_id);
    const label = task?.label ?? `#${p.task_id}`;
    addToast(`${t("Failed")}: ${label} — ${p.error}`, "error");
  });

  useTauriEvent<TaskCanceledEvent>("task-canceled", (p) => {
    cancelTask(p.task_id);
  });

  useEffect(() => {
    const running = tasks.filter((item) => item.status === "running");
    const win = getCurrentWindow();
    if (running.length === 0) {
      win.setProgressBar({ status: ProgressBarStatus.None }).catch(() => {});
      return;
    }

    const total = running.reduce((acc, item) => acc + item.totalBytes, 0);
    const processed = running.reduce((acc, item) => acc + item.bytesProcessed, 0);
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
