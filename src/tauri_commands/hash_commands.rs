use std::path::PathBuf;

use crate::hash::{self, ChecksumResult, HashAlgorithm};

#[tauri::command]
pub async fn calculate_checksum(
    path: PathBuf,
    algorithm: String,
) -> Result<ChecksumResult, String> {
    tauri::async_runtime::spawn_blocking(move || {
        let algo = match algorithm.to_lowercase().as_str() {
            "sha1" => HashAlgorithm::Sha1,
            "md5" => HashAlgorithm::Md5,
            "sha512" => HashAlgorithm::Sha512,
            "sha256" => HashAlgorithm::Sha256,
            "blake3" => HashAlgorithm::Blake3,
            "crc32" => HashAlgorithm::Crc32,
            other => return Err(format!("Unknown hash algorithm: {other}")),
        };
        hash::file_checksum(&path, algo).map_err(|e| e.to_string())
    })
    .await
    .map_err(|e| format!("Checksum task failed: {e}"))?
}

#[tauri::command]
pub async fn calculate_all_checksums(path: PathBuf) -> Result<Vec<ChecksumResult>, String> {
    tauri::async_runtime::spawn_blocking(move || {
        hash::file_checksums(&path).map_err(|e| e.to_string())
    })
    .await
    .map_err(|e| format!("Checksum task failed: {e}"))?
}
