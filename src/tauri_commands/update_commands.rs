use crate::update::{self, ReleaseInfo};

#[tauri::command]
pub async fn check_for_updates() -> Result<Option<ReleaseInfo>, String> {
    tauri::async_runtime::spawn_blocking(move || {
        update::check_latest_release().map_err(|e| e.to_string())
    })
    .await
    .map_err(|e| format!("Update check failed: {e}"))?
}
