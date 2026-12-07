use std::env;
use std::fs;
use std::path::{Path, PathBuf};
use std::process::Command;
use std::time::UNIX_EPOCH;

use rayon::prelude::*;

use crate::archive::ArchiveFormat;

#[derive(Debug, Clone, serde::Serialize, serde::Deserialize)]
pub struct FileInfo {
    pub path: PathBuf,
    pub name: String,
    pub is_dir: bool,
    pub is_hidden: bool,
    pub is_archive: bool,
    pub size: u64,
    pub modified_secs: u64,
}

#[derive(Debug, Clone, serde::Serialize, serde::Deserialize)]
pub struct QuickPlace {
    pub label: String,
    pub path: PathBuf,
    pub kind: String,
}

#[derive(Debug, Clone, serde::Serialize, serde::Deserialize)]
pub struct PathStat {
    pub path: PathBuf,
    pub name: String,
    pub is_dir: bool,
    pub size: u64,
    pub file_count: u64,
}

#[tauri::command]
pub async fn list_directory(path: PathBuf) -> Result<Vec<FileInfo>, String> {
    tauri::async_runtime::spawn_blocking(move || list_directory_sync(&path))
        .await
        .map_err(|e| format!("Directory listing failed: {e}"))?
}

fn list_directory_sync(path: &Path) -> Result<Vec<FileInfo>, String> {
    let entries = fs::read_dir(path).map_err(|e| format!("Cannot read directory: {e}"))?;
    let mut files = Vec::new();

    for entry in entries.flatten() {
        let metadata = match entry.metadata() {
            Ok(m) => m,
            Err(_) => continue,
        };

        let entry_path = entry.path();
        let name = entry.file_name().to_string_lossy().into_owned();
        let is_dir = metadata.is_dir();
        let is_hidden = is_hidden_entry(&name, &metadata);
        let is_archive = !is_dir && ArchiveFormat::detect(&entry_path).is_ok();

        files.push(FileInfo {
            path: entry_path,
            name,
            is_dir,
            is_hidden,
            is_archive,
            size: if is_dir { 0 } else { metadata.len() },
            modified_secs: metadata
                .modified()
                .ok()
                .and_then(|t| t.duration_since(UNIX_EPOCH).ok())
                .map(|d| d.as_secs())
                .unwrap_or(0),
        });
    }

    files.sort_by(|a, b| {
        b.is_dir
            .cmp(&a.is_dir)
            .then_with(|| a.name.to_lowercase().cmp(&b.name.to_lowercase()))
    });

    Ok(files)
}

#[cfg(target_os = "windows")]
fn is_hidden_entry(name: &str, metadata: &fs::Metadata) -> bool {
    use std::os::windows::fs::MetadataExt;
    const FILE_ATTRIBUTE_HIDDEN: u32 = 0x2;
    const FILE_ATTRIBUTE_SYSTEM: u32 = 0x4;
    let attrs = metadata.file_attributes();
    (attrs & (FILE_ATTRIBUTE_HIDDEN | FILE_ATTRIBUTE_SYSTEM)) != 0 || name.starts_with('.')
}

#[cfg(not(target_os = "windows"))]
fn is_hidden_entry(name: &str, _metadata: &fs::Metadata) -> bool {
    name.starts_with('.')
}

#[tauri::command]
pub async fn get_file_info(path: PathBuf) -> Result<FileInfo, String> {
    tauri::async_runtime::spawn_blocking(move || {
        let metadata = fs::metadata(&path).map_err(|e| format!("Cannot read file info: {e}"))?;
        let name = path
            .file_name()
            .map(|n| n.to_string_lossy().into_owned())
            .unwrap_or_else(|| path.to_string_lossy().into_owned());
        let is_dir = metadata.is_dir();
        let is_hidden = is_hidden_entry(&name, &metadata);
        let is_archive = !is_dir && ArchiveFormat::detect(&path).is_ok();

        Ok(FileInfo {
            path,
            name,
            is_dir,
            is_hidden,
            is_archive,
            size: if is_dir { 0 } else { metadata.len() },
            modified_secs: metadata
                .modified()
                .ok()
                .and_then(|t| t.duration_since(UNIX_EPOCH).ok())
                .map(|d| d.as_secs())
                .unwrap_or(0),
        })
    })
    .await
    .map_err(|e| format!("File info failed: {e}"))?
}

#[tauri::command]
pub async fn get_quick_places() -> Vec<QuickPlace> {
    tauri::async_runtime::spawn_blocking(get_quick_places_sync)
        .await
        .unwrap_or_default()
}

fn get_quick_places_sync() -> Vec<QuickPlace> {
    let mut places = Vec::new();

    if let Some(home) = user_home_dir() {
        let candidates = [
            ("Home", home.clone(), "home"),
            ("Desktop", home.join("Desktop"), "desktop"),
            ("Downloads", home.join("Downloads"), "downloads"),
            ("Documents", home.join("Documents"), "documents"),
        ];
        for (label, path, kind) in candidates {
            if path.is_dir() {
                places.push(QuickPlace {
                    label: label.to_string(),
                    path,
                    kind: kind.to_string(),
                });
            }
        }
    }

    #[cfg(target_os = "windows")]
    {
        for letter in b'A'..=b'Z' {
            let root = PathBuf::from(format!("{}:\\", letter as char));
            if root.exists() {
                places.push(QuickPlace {
                    label: format!("{}:", letter as char),
                    path: root,
                    kind: "drive".to_string(),
                });
            }
        }
    }

    #[cfg(not(target_os = "windows"))]
    {
        places.push(QuickPlace {
            label: "/".to_string(),
            path: PathBuf::from("/"),
            kind: "drive".to_string(),
        });
    }

    places
}

fn user_home_dir() -> Option<PathBuf> {
    env::var_os("USERPROFILE")
        .or_else(|| env::var_os("HOME"))
        .map(PathBuf::from)
}

#[tauri::command]
pub async fn stat_paths(paths: Vec<PathBuf>) -> Vec<PathStat> {
    tauri::async_runtime::spawn_blocking(move || {
        paths
            .into_iter()
            .map(|p| {
                let name = p
                    .file_name()
                    .map(|n| n.to_string_lossy().into_owned())
                    .unwrap_or_else(|| p.to_string_lossy().into_owned());
                let is_dir = p.is_dir();
                let (size, file_count) = compute_path_size_and_count(&p);
                PathStat {
                    path: p,
                    name,
                    is_dir,
                    size,
                    file_count,
                }
            })
            .collect()
    })
    .await
    .unwrap_or_default()
}

pub(crate) fn compute_path_size_and_count(path: &Path) -> (u64, u64) {
    let Ok(meta) = fs::metadata(path) else {
        return (0, 0);
    };
    if meta.is_file() {
        return (meta.len(), 1);
    }
    if !meta.is_dir() {
        return (0, 0);
    }

    compute_dir_parallel(path)
}

fn compute_dir_parallel(dir: &Path) -> (u64, u64) {
    let Ok(entries) = fs::read_dir(dir) else {
        return (0, 0);
    };
    let children: Vec<_> = entries.flatten().collect();
    if children.is_empty() {
        return (0, 0);
    }

    children
        .into_par_iter()
        .map(|entry| {
            let Ok(meta) = entry.metadata() else {
                return (0, 0);
            };
            if meta.is_dir() {
                compute_dir_parallel(&entry.path())
            } else if meta.is_file() {
                (meta.len(), 1)
            } else {
                (0, 0)
            }
        })
        .reduce(
            || (0, 0),
            |a, b| (a.0.saturating_add(b.0), a.1.saturating_add(b.1)),
        )
}

#[tauri::command]
pub async fn reveal_in_explorer(path: PathBuf) -> Result<(), String> {
    tauri::async_runtime::spawn_blocking(move || reveal_in_explorer_sync(&path))
        .await
        .map_err(|e| format!("Failed to reveal path: {e}"))?
}

fn reveal_in_explorer_sync(path: &Path) -> Result<(), String> {
    #[cfg(target_os = "windows")]
    {
        if path.is_file() {
            Command::new("explorer")
                .arg(format!("/select,{}", path.display()))
                .spawn()
                .map_err(|e| format!("Failed to open Explorer: {e}"))?;
        } else {
            let target = if path.exists() {
                path
            } else {
                path.parent().unwrap_or(path)
            };
            Command::new("explorer")
                .arg(target)
                .spawn()
                .map_err(|e| format!("Failed to open Explorer: {e}"))?;
        }
        Ok(())
    }

    #[cfg(target_os = "macos")]
    {
        let mut cmd = Command::new("open");
        if path.is_file() {
            cmd.arg("-R").arg(path);
        } else {
            cmd.arg(path);
        }
        cmd.spawn()
            .map_err(|e| format!("Failed to open Finder: {e}"))?;
        return Ok(());
    }

    #[cfg(all(unix, not(target_os = "macos")))]
    {
        let target = if path.is_file() {
            path.parent().unwrap_or(path)
        } else {
            path
        };
        Command::new("xdg-open")
            .arg(target)
            .spawn()
            .map_err(|e| format!("Failed to open file manager: {e}"))?;
        Ok(())
    }
}

#[tauri::command]
pub async fn open_in_default_app(path: PathBuf) -> Result<(), String> {
    tauri::async_runtime::spawn_blocking(move || {
        #[cfg(target_os = "windows")]
        {
            Command::new("cmd")
                .args(["/C", "start", ""])
                .arg(&path)
                .spawn()
                .map_err(|e| format!("Failed to open file: {e}"))?;
            Ok(())
        }
        #[cfg(target_os = "macos")]
        {
            Command::new("open")
                .arg(&path)
                .spawn()
                .map_err(|e| format!("Failed to open file: {e}"))?;
            return Ok(());
        }
        #[cfg(all(unix, not(target_os = "macos")))]
        {
            Command::new("xdg-open")
                .arg(&path)
                .spawn()
                .map_err(|e| format!("Failed to open file: {e}"))?;
            Ok(())
        }
    })
    .await
    .map_err(|e| format!("Failed to open file: {e}"))?
}
