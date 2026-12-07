use std::path::PathBuf;
use std::sync::atomic::Ordering;
use std::thread;

use tauri::{AppHandle, Emitter};

use crate::benchmark::{self, BenchmarkConfig, BenchmarkEntry};

use super::{register_task, unregister_task};

#[derive(Debug, Clone, serde::Serialize, serde::Deserialize)]
pub struct BenchmarkProgressEvent {
    pub task_id: u64,
    pub completed: usize,
    pub total: usize,
    pub entry: BenchmarkEntry,
}

#[derive(Debug, Clone, serde::Serialize, serde::Deserialize)]
pub struct BenchmarkCompletedEvent {
    pub task_id: u64,
    pub entries: Vec<BenchmarkEntry>,
}

#[derive(Debug, Clone, serde::Serialize, serde::Deserialize)]
pub struct BenchmarkFailedEvent {
    pub task_id: u64,
    pub error: String,
}

#[derive(Debug, Clone, serde::Serialize, serde::Deserialize)]
pub struct BenchmarkCanceledEvent {
    pub task_id: u64,
}

#[tauri::command]
pub async fn run_benchmark(output_dir: Option<PathBuf>) -> Result<Vec<BenchmarkEntry>, String> {
    tauri::async_runtime::spawn_blocking(move || {
        benchmark::run_benchmark_with_progress(
            output_dir.as_deref(),
            &mut |_, _, _| {},
            &mut || false,
        )
        .map_err(|e| e.to_string())
    })
    .await
    .map_err(|e| format!("Benchmark task failed: {e}"))?
}

#[tauri::command]
pub fn start_benchmark(
    app: AppHandle,
    output_dir: Option<PathBuf>,
    task_id: u64,
    thread_count: Option<u32>,
    payload_mb: Option<usize>,
) {
    let cancel_flag = register_task(task_id);
    let mut config = BenchmarkConfig::default();
    if let Some(t) = thread_count.filter(|&v| v > 0) {
        config.thread_count = t;
    }
    if let Some(mb) = payload_mb.filter(|&v| v > 0) {
        config.payload_bytes = mb.clamp(1, 64) * 1024 * 1024;
    }

    thread::spawn(move || {
        let result = benchmark::run_benchmark_with_config(
            output_dir.as_deref(),
            config,
            &mut |completed, total, entry| {
                if !cancel_flag.load(Ordering::SeqCst) {
                    let _ = app.emit(
                        "benchmark-progress",
                        BenchmarkProgressEvent {
                            task_id,
                            completed,
                            total,
                            entry: entry.clone(),
                        },
                    );
                }
            },
            &mut || cancel_flag.load(Ordering::SeqCst),
        );

        unregister_task(task_id);

        if cancel_flag.load(Ordering::SeqCst) {
            let _ = app.emit("benchmark-canceled", BenchmarkCanceledEvent { task_id });
            return;
        }

        match result {
            Ok(entries) => {
                let _ = app.emit(
                    "benchmark-completed",
                    BenchmarkCompletedEvent { task_id, entries },
                );
            }
            Err(e) => {
                let _ = app.emit(
                    "benchmark-failed",
                    BenchmarkFailedEvent {
                        task_id,
                        error: format!("{e:#}"),
                    },
                );
            }
        }
    });
}
