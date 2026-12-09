use std::env;
#[cfg(target_os = "windows")]
use std::ffi::OsStr;
use std::fs;
#[cfg(target_os = "windows")]
use std::os::windows::ffi::OsStrExt;
use std::path::{Path, PathBuf};

use anyhow::{Context, Result, anyhow, bail};
use serde::{Deserialize, Serialize};

use crate::archive::{CompressionFormat, CompressionLevel, ZipCompressionMethod};
#[cfg(target_os = "windows")]
use windows_sys::Win32::Foundation::{
    ERROR_ACCESS_DENIED, ERROR_FILE_NOT_FOUND, ERROR_PATH_NOT_FOUND,
};
#[cfg(target_os = "windows")]
use windows_sys::Win32::System::Registry::{
    HKEY, HKEY_CURRENT_USER, HKEY_LOCAL_MACHINE, KEY_QUERY_VALUE, KEY_READ, KEY_SET_VALUE, REG_SZ,
    RegCloseKey, RegCreateKeyW, RegDeleteTreeW, RegDeleteValueW, RegOpenKeyExW, RegQueryValueExW,
    RegSetValueExW,
};

const SETTINGS_SECTION: &str = "ui";
const LANGUAGE_KEY: &str = "language";
const THEME_KEY: &str = "theme";
const AUTOUPDATE_KEY: &str = "auto_update";
const PREFERENCES_SECTION: &str = "preferences";
const PRESETS_SECTION: &str = "presets";
const SETTINGS_FILE_NAME: &str = "settings.ini";
const SETTINGS_DIR_NAME: &str = "FastZIP";

#[cfg(target_os = "windows")]
const AUTOSTART_RUN_SUBKEY: &str = r"Software\Microsoft\Windows\CurrentVersion\Run";
#[cfg(target_os = "windows")]
const AUTOSTART_VALUE_NAME: &str = "FastZIP";
#[cfg(target_os = "windows")]
const SHELL_COMPRESS_KEY: &str = r"Software\Classes\AllFilesystemObjects\shell\FastZIPCompressTo";
#[cfg(target_os = "windows")]
const SHELL_ARCHIVE_EXTENSIONS: &[&str] = &[
    ".zip", ".7z", ".tar", ".tgz", ".gz", ".bz2", ".xz", ".zst", ".lz4", ".rar", ".iso", ".wim",
];

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct AppPreferences {
    pub smart_extract: bool,
    pub open_after_complete: bool,
    pub default_overwrite: String,
    pub default_scan_files: bool,
    pub default_threads: u32,
}

impl Default for AppPreferences {
    fn default() -> Self {
        Self {
            smart_extract: true,
            open_after_complete: false,
            default_overwrite: "overwrite".to_string(),
            default_scan_files: false,
            default_threads: 0,
        }
    }
}

pub fn load_preferred_language_value() -> Option<String> {
    for path in settings_search_paths() {
        let Some(contents) = read_settings_file(&path) else {
            continue;
        };
        if let Some(value) = parse_ini_value(&contents, SETTINGS_SECTION, LANGUAGE_KEY) {
            return Some(value);
        }
    }

    None
}

pub fn save_preferred_language_value(value: &str) -> Result<PathBuf> {
    let path = user_settings_path()
        .ok_or_else(|| anyhow!("LOCALAPPDATA is not available for FastZIP settings"))?;
    update_ini_key(&path, SETTINGS_SECTION, LANGUAGE_KEY, value)?;
    Ok(path)
}

pub fn load_preferred_theme() -> Option<String> {
    for path in settings_search_paths() {
        if let Some(value) = read_settings_key(&path, SETTINGS_SECTION, THEME_KEY) {
            return Some(value);
        }
    }
    None
}

pub fn save_preferred_theme_value(value: &str) -> Result<PathBuf> {
    let path = user_settings_path()
        .ok_or_else(|| anyhow!("LOCALAPPDATA is not available for FastZIP settings"))?;
    update_ini_key(&path, SETTINGS_SECTION, THEME_KEY, value)?;
    Ok(path)
}

#[cfg(target_os = "windows")]
pub fn load_autostart_enabled() -> Result<bool> {
    if autostart_value_in_key(HKEY_CURRENT_USER)? {
        return Ok(true);
    }
    if autostart_value_in_key(HKEY_LOCAL_MACHINE)? {
        return Ok(true);
    }
    Ok(false)
}

#[cfg(not(target_os = "windows"))]
pub fn load_autostart_enabled() -> Result<bool> {
    Ok(false)
}

#[cfg(target_os = "windows")]
pub fn save_autostart_enabled(executable_path: &Path, enabled: bool) -> Result<()> {
    if enabled {
        let key = create_current_user_run_key(KEY_SET_VALUE)?;
        let resolved_path = executable_path
            .canonicalize()
            .unwrap_or_else(|_| executable_path.to_path_buf());
        let command = format!("\"{}\" gui", resolved_path.display());
        let value_name = wide_null(OsStr::new(AUTOSTART_VALUE_NAME));
        let value = wide_null(OsStr::new(command.as_str()));
        let data_len = (value.len() * std::mem::size_of::<u16>()) as u32;
        let status = unsafe {
            RegSetValueExW(
                key.0,
                value_name.as_ptr(),
                0,
                REG_SZ,
                value.as_ptr().cast::<u8>(),
                data_len,
            )
        };
        if status != 0 {
            return Err(anyhow!(
                "Failed to enable FastZIP autostart (Windows error code {status})"
            ));
        }
        return Ok(());
    }

    delete_autostart_value(HKEY_CURRENT_USER)?;
    delete_autostart_value(HKEY_LOCAL_MACHINE)?;
    Ok(())
}

#[cfg(not(target_os = "windows"))]
pub fn save_autostart_enabled(_executable_path: &Path, _enabled: bool) -> Result<()> {
    Err(anyhow!("Autostart is not supported on this platform"))
}

#[cfg(target_os = "windows")]
pub fn delete_autostart_hklm_value() -> Result<()> {
    delete_autostart_value(HKEY_LOCAL_MACHINE)
}

pub fn load_auto_update_enabled() -> bool {
    for path in settings_search_paths() {
        if let Some(value) = read_settings_key(&path, SETTINGS_SECTION, AUTOUPDATE_KEY) {
            return value.to_lowercase() != "false";
        }
    }
    true
}

pub fn save_auto_update_enabled(enabled: bool) -> Result<PathBuf> {
    let path = user_settings_path()
        .ok_or_else(|| anyhow!("LOCALAPPDATA is not available for FastZIP settings"))?;
    update_ini_key(
        &path,
        SETTINGS_SECTION,
        AUTOUPDATE_KEY,
        if enabled { "true" } else { "false" },
    )?;
    Ok(path)
}

pub fn load_app_preferences() -> AppPreferences {
    let mut prefs = AppPreferences::default();
    for path in settings_search_paths() {
        let Some(contents) = read_settings_file(&path) else {
            continue;
        };
        if let Some(v) = parse_ini_value(&contents, PREFERENCES_SECTION, "smart_extract") {
            prefs.smart_extract = v.to_lowercase() != "false";
        }
        if let Some(v) = parse_ini_value(&contents, PREFERENCES_SECTION, "open_after_complete") {
            prefs.open_after_complete = v.to_lowercase() == "true";
        }
        if let Some(v) = parse_ini_value(&contents, PREFERENCES_SECTION, "default_overwrite")
            && matches!(v.as_str(), "overwrite" | "skip" | "error")
        {
            prefs.default_overwrite = v;
        }
        if let Some(v) = parse_ini_value(&contents, PREFERENCES_SECTION, "default_scan_files") {
            prefs.default_scan_files = v.to_lowercase() == "true";
        }
        if let Some(v) = parse_ini_value(&contents, PREFERENCES_SECTION, "default_threads")
            && let Ok(parsed) = v.parse::<u32>()
        {
            prefs.default_threads = parsed;
        }
        break;
    }
    prefs
}

pub fn save_app_preferences(prefs: &AppPreferences) -> Result<PathBuf> {
    let path = user_settings_path()
        .ok_or_else(|| anyhow!("LOCALAPPDATA is not available for FastZIP settings"))?;
    save_app_preferences_to_path(&path, prefs)?;
    Ok(path)
}

fn save_app_preferences_to_path(path: &Path, prefs: &AppPreferences) -> Result<()> {
    let overwrite = match prefs.default_overwrite.as_str() {
        "skip" => "skip",
        "error" => "error",
        _ => "overwrite",
    };
    update_ini_key(
        path,
        PREFERENCES_SECTION,
        "smart_extract",
        if prefs.smart_extract { "true" } else { "false" },
    )?;
    update_ini_key(
        path,
        PREFERENCES_SECTION,
        "open_after_complete",
        if prefs.open_after_complete {
            "true"
        } else {
            "false"
        },
    )?;
    update_ini_key(path, PREFERENCES_SECTION, "default_overwrite", overwrite)?;
    update_ini_key(
        path,
        PREFERENCES_SECTION,
        "default_scan_files",
        if prefs.default_scan_files {
            "true"
        } else {
            "false"
        },
    )?;
    update_ini_key(
        path,
        PREFERENCES_SECTION,
        "default_threads",
        &prefs.default_threads.to_string(),
    )?;
    Ok(())
}

fn settings_search_paths() -> Vec<PathBuf> {
    let mut paths = Vec::new();

    if let Some(path) = user_settings_path() {
        paths.push(path);
    }

    if let Some(path) = common_settings_path() {
        if !paths.iter().any(|existing| existing == &path) {
            paths.push(path);
        }
    }

    paths
}

fn user_settings_path() -> Option<PathBuf> {
    env::var_os("LOCALAPPDATA")
        .or_else(|| env::var_os("XDG_CONFIG_HOME"))
        .or_else(|| env::var_os("HOME").map(|h| PathBuf::from(h).join(".config").into_os_string()))
        .map(PathBuf::from)
        .map(|root| root.join(SETTINGS_DIR_NAME).join(SETTINGS_FILE_NAME))
}

fn common_settings_path() -> Option<PathBuf> {
    env::var_os("PROGRAMDATA")
        .map(PathBuf::from)
        .map(|root| root.join(SETTINGS_DIR_NAME).join(SETTINGS_FILE_NAME))
}

fn read_settings_file(path: &Path) -> Option<String> {
    fs::read_to_string(path).ok()
}

fn read_settings_key(path: &Path, section: &str, key: &str) -> Option<String> {
    read_settings_file(path).and_then(|contents| parse_ini_value(&contents, section, key))
}

/// Update or insert a single `key=value` inside `[section]` without disturbing any other
/// sections, keys, or comments in the INI file.
fn update_ini_key(path: &Path, section: &str, key: &str, value: &str) -> Result<()> {
    let parent = path
        .parent()
        .ok_or_else(|| anyhow!("Settings file path has no parent: {}", path.display()))?;
    fs::create_dir_all(parent)
        .with_context(|| format!("Failed to create settings directory {}", parent.display()))?;

    let existing = fs::read_to_string(path).unwrap_or_default();
    let updated = upsert_ini_section_key(&existing, section, key, value);
    fs::write(path, updated)
        .with_context(|| format!("Failed to write settings file {}", path.display()))?;
    Ok(())
}

fn upsert_ini_section_key(existing: &str, section: &str, key: &str, value: &str) -> String {
    let mut lines: Vec<String> = existing.lines().map(|l| l.to_string()).collect();
    let mut target_section_start: Option<usize> = None;
    let mut target_section_end: Option<usize> = None;
    let mut in_target = false;

    for (idx, raw_line) in lines.iter().enumerate() {
        let trimmed = raw_line.trim();
        if let Some(sec_name) = trimmed
            .strip_prefix('[')
            .and_then(|v| v.strip_suffix(']'))
            .map(str::trim)
        {
            if in_target {
                target_section_end = Some(idx);
                break;
            }
            if sec_name.eq_ignore_ascii_case(section) {
                in_target = true;
                target_section_start = Some(idx);
            }
            continue;
        }

        if in_target
            && !trimmed.is_empty()
            && !trimmed.starts_with(';')
            && !trimmed.starts_with('#')
            && let Some((existing_key, _)) = trimmed.split_once('=')
            && existing_key.trim().eq_ignore_ascii_case(key)
        {
            lines[idx] = format!("{key}={value}");
            return format_ini_lines(&lines);
        }
    }

    if let Some(section_start) = target_section_start {
        let insert_at = target_section_end.unwrap_or(lines.len());
        // Insert before trailing blank lines at the end of the target section
        let mut pos = insert_at;
        while pos > section_start + 1 && lines[pos - 1].trim().is_empty() {
            pos -= 1;
        }
        lines.insert(pos, format!("{key}={value}"));
    } else {
        if lines.is_empty() {
            lines.push("; FastZIP user preferences".to_string());
        } else if !lines.last().is_some_and(|l| l.trim().is_empty()) {
            lines.push(String::new());
        }
        lines.push(format!("[{section}]"));
        lines.push(format!("{key}={value}"));
    }

    format_ini_lines(&lines)
}

fn remove_ini_key(existing: &str, section: &str, key: &str) -> String {
    let mut output: Vec<String> = Vec::new();
    let mut in_target = false;

    for raw_line in existing.lines() {
        let trimmed = raw_line.trim();
        if let Some(sec_name) = trimmed
            .strip_prefix('[')
            .and_then(|v| v.strip_suffix(']'))
            .map(str::trim)
        {
            in_target = sec_name.eq_ignore_ascii_case(section);
            output.push(raw_line.to_string());
            continue;
        }

        if in_target
            && !trimmed.is_empty()
            && !trimmed.starts_with(';')
            && !trimmed.starts_with('#')
        {
            if let Some((existing_key, _)) = trimmed.split_once('=') {
                if existing_key.trim().eq_ignore_ascii_case(key) {
                    continue;
                }
            }
        }

        output.push(raw_line.to_string());
    }

    format_ini_lines(&output)
}

fn format_ini_lines(lines: &[String]) -> String {
    if lines.is_empty() {
        return String::new();
    }
    lines.join("\r\n") + "\r\n"
}

fn parse_ini_value(contents: &str, target_section: &str, target_key: &str) -> Option<String> {
    let mut current_section = String::new();

    for raw_line in contents.lines() {
        let line = raw_line.trim();
        if line.is_empty() || line.starts_with(';') || line.starts_with('#') {
            continue;
        }

        if let Some(section_name) = line
            .strip_prefix('[')
            .and_then(|value| value.strip_suffix(']'))
            .map(str::trim)
        {
            current_section.clear();
            current_section.push_str(section_name);
            continue;
        }

        if !current_section.eq_ignore_ascii_case(target_section) {
            continue;
        }

        let Some((key, value)) = line.split_once('=') else {
            continue;
        };
        if !key.trim().eq_ignore_ascii_case(target_key) {
            continue;
        }

        let normalized = value.trim().trim_matches('"').trim_matches('\'');
        if normalized.is_empty() {
            return None;
        }
        return Some(normalized.to_string());
    }

    None
}

#[cfg(target_os = "windows")]
struct RegistryKey(HKEY);

#[cfg(target_os = "windows")]
impl Drop for RegistryKey {
    fn drop(&mut self) {
        if !self.0.is_null() {
            unsafe {
                RegCloseKey(self.0);
            }
        }
    }
}

#[cfg(target_os = "windows")]
fn create_current_user_run_key(_access: u32) -> Result<RegistryKey> {
    let subkey = wide_null(OsStr::new(AUTOSTART_RUN_SUBKEY));
    let mut key: HKEY = std::ptr::null_mut();
    let status = unsafe { RegCreateKeyW(HKEY_CURRENT_USER, subkey.as_ptr(), &mut key) };
    if status != 0 {
        return Err(anyhow!(
            "Failed to create FastZIP autostart registry key (Windows error code {status})"
        ));
    }
    Ok(RegistryKey(key))
}

#[cfg(target_os = "windows")]
fn autostart_value_in_key(root: HKEY) -> Result<bool> {
    let subkey = wide_null(OsStr::new(AUTOSTART_RUN_SUBKEY));
    let mut key: HKEY = std::ptr::null_mut();
    let status = unsafe { RegOpenKeyExW(root, subkey.as_ptr(), 0, KEY_QUERY_VALUE, &mut key) };
    if status == ERROR_FILE_NOT_FOUND {
        return Ok(false);
    }
    if status != 0 {
        return Ok(false);
    }
    let _guard = RegistryKey(key);

    let value_name = wide_null(OsStr::new(AUTOSTART_VALUE_NAME));
    let mut value_type = 0u32;
    let mut data_len = 0u32;
    let status = unsafe {
        RegQueryValueExW(
            key,
            value_name.as_ptr(),
            std::ptr::null_mut(),
            &mut value_type,
            std::ptr::null_mut(),
            &mut data_len,
        )
    };
    if status == ERROR_FILE_NOT_FOUND {
        return Ok(false);
    }
    if status != 0 {
        return Ok(false);
    }
    Ok(value_type == REG_SZ && data_len >= 2)
}

#[cfg(target_os = "windows")]
fn delete_autostart_value(root: HKEY) -> Result<()> {
    let subkey = wide_null(OsStr::new(AUTOSTART_RUN_SUBKEY));
    let mut key: HKEY = std::ptr::null_mut();
    let status = unsafe {
        RegOpenKeyExW(
            root,
            subkey.as_ptr(),
            0,
            KEY_SET_VALUE | KEY_QUERY_VALUE,
            &mut key,
        )
    };
    if status == ERROR_FILE_NOT_FOUND {
        return Ok(());
    }
    if status == ERROR_ACCESS_DENIED {
        if root == HKEY_LOCAL_MACHINE {
            return Err(anyhow!(
                "FastZIP autostart was installed for all users (HKLM) and cannot be disabled \
                 without administrator privileges.\n\n\
                 Run FastZIP as administrator once to turn off autostart, \
                 or delete the 'FastZIP' value manually from:\n\
                 HKEY_LOCAL_MACHINE\\Software\\Microsoft\\Windows\\CurrentVersion\\Run"
            ));
        }
        return Err(anyhow!(
            "Cannot access the Windows Run registry key. \
             Try running FastZIP as administrator to change autostart."
        ));
    }
    if status != 0 {
        return Ok(());
    }
    let _guard = RegistryKey(key);

    let value_name = wide_null(OsStr::new(AUTOSTART_VALUE_NAME));
    let status = unsafe { RegDeleteValueW(key, value_name.as_ptr()) };
    if status == ERROR_FILE_NOT_FOUND || status == 0 {
        return Ok(());
    }
    if status == ERROR_ACCESS_DENIED {
        if root == HKEY_LOCAL_MACHINE {
            return Err(anyhow!(
                "FastZIP autostart was installed for all users (HKLM) and cannot be disabled \
                 without administrator privileges.\n\n\
                 Run FastZIP as administrator once to turn off autostart, \
                 or delete the 'FastZIP' value manually from:\n\
                 HKEY_LOCAL_MACHINE\\Software\\Microsoft\\Windows\\CurrentVersion\\Run"
            ));
        }
        return Err(anyhow!(
            "Cannot remove the FastZIP autostart value from the registry. \
             Try running FastZIP as administrator."
        ));
    }
    Err(anyhow!(
        "Failed to disable FastZIP autostart (Windows error code {status})"
    ))
}

#[cfg(target_os = "windows")]
fn wide_null(value: &OsStr) -> Vec<u16> {
    value.encode_wide().chain(Some(0)).collect()
}

#[cfg(target_os = "windows")]
fn create_hkcu_key(subkey_path: &str) -> Result<RegistryKey> {
    let subkey = wide_null(OsStr::new(subkey_path));
    let mut key: HKEY = std::ptr::null_mut();
    let status = unsafe { RegCreateKeyW(HKEY_CURRENT_USER, subkey.as_ptr(), &mut key) };
    if status != 0 {
        return Err(anyhow!(
            "Failed to create HKCU registry key '{subkey_path}' (Windows error code {status})"
        ));
    }
    Ok(RegistryKey(key))
}

#[cfg(target_os = "windows")]
fn set_hkcu_string(subkey_path: &str, name: Option<&str>, value: &str) -> Result<()> {
    let key = create_hkcu_key(subkey_path)?;
    let value_name = wide_null(OsStr::new(name.unwrap_or("")));
    let value_name_ptr = if name.is_some() {
        value_name.as_ptr()
    } else {
        std::ptr::null()
    };
    let wide_val = wide_null(OsStr::new(value));
    let data_len = (wide_val.len() * std::mem::size_of::<u16>()) as u32;
    let status = unsafe {
        RegSetValueExW(
            key.0,
            value_name_ptr,
            0,
            REG_SZ,
            wide_val.as_ptr().cast::<u8>(),
            data_len,
        )
    };
    if status != 0 {
        return Err(anyhow!(
            "Failed to set HKCU registry value under '{subkey_path}' (Windows error code {status})"
        ));
    }
    Ok(())
}

#[cfg(target_os = "windows")]
fn delete_hkcu_tree(subkey_path: &str) -> Result<()> {
    let subkey = wide_null(OsStr::new(subkey_path));
    let status = unsafe { RegDeleteTreeW(HKEY_CURRENT_USER, subkey.as_ptr()) };
    if status == 0 || status == ERROR_FILE_NOT_FOUND || status == ERROR_PATH_NOT_FOUND {
        return Ok(());
    }
    Err(anyhow!(
        "Failed to remove HKCU registry tree '{subkey_path}' (Windows error code {status})"
    ))
}

#[cfg(target_os = "windows")]
pub fn load_shell_menu_enabled() -> Result<bool> {
    let subkey = wide_null(OsStr::new(SHELL_COMPRESS_KEY));
    let mut key: HKEY = std::ptr::null_mut();
    let status =
        unsafe { RegOpenKeyExW(HKEY_CURRENT_USER, subkey.as_ptr(), 0, KEY_READ, &mut key) };
    if status == 0 {
        let _guard = RegistryKey(key);
        return Ok(true);
    }
    if status == ERROR_FILE_NOT_FOUND || status == ERROR_PATH_NOT_FOUND {
        return Ok(false);
    }
    Ok(false)
}

#[cfg(not(target_os = "windows"))]
pub fn load_shell_menu_enabled() -> Result<bool> {
    Ok(false)
}

#[cfg(target_os = "windows")]
pub fn save_shell_menu_enabled(executable_path: &Path, enabled: bool, is_zh: bool) -> Result<()> {
    if enabled {
        let resolved = executable_path
            .canonicalize()
            .unwrap_or_else(|_| executable_path.to_path_buf());
        let resolved_str = resolved.to_string_lossy();
        let exe = resolved_str
            .strip_prefix(r"\\?\")
            .unwrap_or(resolved_str.as_ref());
        let icon = format!("{exe},0");

        let compress_label = if is_zh {
            "用 FastZIP 压缩"
        } else {
            "Compress with FastZIP"
        };
        let smart_extract_label = if is_zh {
            "用 FastZIP 智能解压"
        } else {
            "Smart Extract with FastZIP"
        };
        let open_label = if is_zh {
            "用 FastZIP 浏览"
        } else {
            "Open in FastZIP"
        };
        let more_label = if is_zh {
            "更多格式..."
        } else {
            "More options..."
        };

        set_hkcu_string(SHELL_COMPRESS_KEY, Some("MUIVerb"), compress_label)?;
        set_hkcu_string(SHELL_COMPRESS_KEY, Some("Icon"), &icon)?;
        set_hkcu_string(SHELL_COMPRESS_KEY, Some("MultiSelectModel"), "Player")?;
        set_hkcu_string(SHELL_COMPRESS_KEY, Some("SubCommands"), "")?;

        let dir = executable_path
            .parent()
            .ok_or_else(|| anyhow!("FastZIP の配置先が不明です"))?;
        let launcher = dir.join("fastzip-action.exe");
        for (key, label, mode, icon) in [
            (
                "FastZIP01Here",
                "自動判別してここに解凍",
                "here",
                "extract-here.ico",
            ),
            (
                "FastZIP02Folder",
                "自動判別してフォルダに解凍",
                "folder",
                "extract-folder.ico",
            ),
        ] {
            let key = format!(r"Software\Classes\*\shell\{key}");
            set_hkcu_string(&key, Some("MUIVerb"), label)?;
            set_hkcu_string(&key, Some("Position"), "Top")?;
            set_hkcu_string(&key, Some("MultiSelectModel"), "Document")?;
            set_hkcu_string(&key, Some("Icon"), &dir.join(icon).to_string_lossy())?;
            set_hkcu_string(
                &format!(r"{key}\command"),
                None,
                &format!(r#""{}" {mode} "%1""#, launcher.display()),
            )?;
        }
        let sub_items = [
            (
                "01_zip",
                "ZIP",
                format!("\"{exe}\" shell-compress --format zip \"%1\""),
            ),
            (
                "02_7z",
                "7Z",
                format!("\"{exe}\" shell-compress --format 7z \"%1\""),
            ),
            (
                "03_tarzst",
                "TAR.ZST",
                format!("\"{exe}\" shell-compress --format tar.zst \"%1\""),
            ),
            (
                "04_targz",
                "TAR.GZ",
                format!("\"{exe}\" shell-compress --format tar.gz \"%1\""),
            ),
            (
                "05_more",
                more_label,
                format!("\"{exe}\" shell-compress \"%1\""),
            ),
        ];
        for (verb, label, cmd) in sub_items {
            let verb_key = format!(r"{SHELL_COMPRESS_KEY}\shell\{verb}");
            set_hkcu_string(&verb_key, Some("MUIVerb"), label)?;
            set_hkcu_string(&verb_key, Some("Icon"), &icon)?;
            set_hkcu_string(&verb_key, Some("MultiSelectModel"), "Player")?;
            let cmd_key = format!(r"{verb_key}\command");
            set_hkcu_string(&cmd_key, None, &cmd)?;
        }

        let extract_cmd = format!("\"{exe}\" shell-extract \"%1\"");
        let open_cmd = format!("\"{exe}\" --archive \"%1\"");
        for ext in SHELL_ARCHIVE_EXTENSIONS {
            let extract_key =
                format!(r"Software\Classes\SystemFileAssociations\{ext}\shell\FastZIPSmartExtract");
            set_hkcu_string(&extract_key, None, smart_extract_label)?;
            set_hkcu_string(&extract_key, Some("MUIVerb"), smart_extract_label)?;
            set_hkcu_string(&extract_key, Some("Icon"), &icon)?;
            set_hkcu_string(&format!(r"{extract_key}\command"), None, &extract_cmd)?;

            let open_key =
                format!(r"Software\Classes\SystemFileAssociations\{ext}\shell\FastZIPOpen");
            set_hkcu_string(&open_key, None, open_label)?;
            set_hkcu_string(&open_key, Some("MUIVerb"), open_label)?;
            set_hkcu_string(&open_key, Some("Icon"), &icon)?;
            set_hkcu_string(&format!(r"{open_key}\command"), None, &open_cmd)?;
        }
        return Ok(());
    }

    for verb in ["FastZIP01Here", "FastZIP02Folder"] {
        delete_hkcu_tree(&format!(r"Software\Classes\*\shell\{verb}"))?;
    }
    delete_hkcu_tree(SHELL_COMPRESS_KEY)?;
    for ext in SHELL_ARCHIVE_EXTENSIONS {
        delete_hkcu_tree(&format!(
            r"Software\Classes\SystemFileAssociations\{ext}\shell\FastZIPSmartExtract"
        ))?;
        delete_hkcu_tree(&format!(
            r"Software\Classes\SystemFileAssociations\{ext}\shell\FastZIPOpen"
        ))?;
    }
    Ok(())
}

#[cfg(not(target_os = "windows"))]
pub fn save_shell_menu_enabled(
    _executable_path: &Path,
    _enabled: bool,
    _is_zh: bool,
) -> Result<()> {
    Err(anyhow!(
        "Context menu integration is only supported on Windows"
    ))
}

// --- Presets ---

pub fn load_preset(name: &str) -> Option<String> {
    for path in settings_search_paths() {
        let Some(contents) = read_settings_file(&path) else {
            continue;
        };
        if let Some(value) = parse_ini_value(&contents, PRESETS_SECTION, name) {
            return Some(value);
        }
    }
    None
}

pub fn save_preset(name: &str, value: &str) -> Result<PathBuf> {
    let path = user_settings_path()
        .ok_or_else(|| anyhow!("LOCALAPPDATA is not available for FastZIP settings"))?;
    update_ini_key(&path, PRESETS_SECTION, name, value)?;
    Ok(path)
}

pub fn list_preset_names() -> Vec<String> {
    let mut names = Vec::new();
    for path in settings_search_paths() {
        let Some(contents) = read_settings_file(&path) else {
            continue;
        };
        let mut in_presets = false;
        for raw_line in contents.lines() {
            let trimmed = raw_line.trim();
            if trimmed.is_empty() || trimmed.starts_with(';') || trimmed.starts_with('#') {
                continue;
            }
            if let Some(section_name) = trimmed
                .strip_prefix('[')
                .and_then(|v| v.strip_suffix(']'))
                .map(str::trim)
            {
                in_presets = section_name.eq_ignore_ascii_case(PRESETS_SECTION);
                continue;
            }
            if in_presets {
                if let Some((key, _value)) = trimmed.split_once('=') {
                    let name = key.trim().to_string();
                    if !name.is_empty() && !names.contains(&name) {
                        names.push(name);
                    }
                }
            }
        }
    }
    names.sort();
    names
}

pub fn encode_preset_value(
    format: CompressionFormat,
    level: CompressionLevel,
    method: ZipCompressionMethod,
    threads: u32,
    encrypt_file_names: bool,
) -> String {
    format!(
        "{}|{}|{}|{}|{}",
        format.primary_suffix(),
        level_name(level),
        method_name(method),
        threads,
        if encrypt_file_names { "yes" } else { "no" }
    )
}

pub fn decode_preset_value(
    value: &str,
) -> Result<(
    CompressionFormat,
    CompressionLevel,
    ZipCompressionMethod,
    u32,
    bool,
)> {
    let parts: Vec<&str> = value.split('|').collect();
    if parts.len() != 5 {
        bail!(
            "Invalid preset value: expected 5 fields, got {}",
            parts.len()
        );
    }
    let format =
        CompressionFormat::detect(&std::path::PathBuf::from(format!("dummy{}", parts[0])))?;
    let level = parse_level_name(parts[1])?;
    let method = parse_method_name(parts[2])?;
    let threads: u32 = parts[3].parse().unwrap_or(1);
    let encrypt = parts[4] == "yes";
    Ok((format, level, method, threads, encrypt))
}

fn level_name(level: CompressionLevel) -> &'static str {
    match level {
        CompressionLevel::Fastest => "fastest",
        CompressionLevel::Fast => "fast",
        CompressionLevel::Normal => "normal",
        CompressionLevel::Maximum => "maximum",
        CompressionLevel::Ultra => "ultra",
    }
}

fn parse_level_name(name: &str) -> Result<CompressionLevel> {
    match name.to_lowercase().as_str() {
        "fastest" => Ok(CompressionLevel::Fastest),
        "fast" => Ok(CompressionLevel::Fast),
        "normal" => Ok(CompressionLevel::Normal),
        "maximum" => Ok(CompressionLevel::Maximum),
        "ultra" => Ok(CompressionLevel::Ultra),
        other => bail!("Unknown compression level: {other}"),
    }
}

fn method_name(method: ZipCompressionMethod) -> &'static str {
    match method {
        ZipCompressionMethod::Deflate => "deflate",
        ZipCompressionMethod::Stored => "stored",
        ZipCompressionMethod::Bzip2 => "bzip2",
        ZipCompressionMethod::Zstd => "zstd",
        ZipCompressionMethod::Xz => "xz",
    }
}

fn parse_method_name(name: &str) -> Result<ZipCompressionMethod> {
    match name.to_lowercase().as_str() {
        "deflate" => Ok(ZipCompressionMethod::Deflate),
        "stored" => Ok(ZipCompressionMethod::Stored),
        "bzip2" => Ok(ZipCompressionMethod::Bzip2),
        "zstd" => Ok(ZipCompressionMethod::Zstd),
        "xz" => Ok(ZipCompressionMethod::Xz),
        other => bail!("Unknown ZIP compression method: {other}"),
    }
}

pub fn delete_preset(name: &str) -> Result<()> {
    let path = user_settings_path()
        .ok_or_else(|| anyhow!("LOCALAPPDATA is not available for FastZIP settings"))?;
    let contents = match fs::read_to_string(&path) {
        Ok(contents) => contents,
        Err(_) => return Ok(()),
    };

    let output = remove_ini_key(&contents, PRESETS_SECTION, name);
    fs::write(&path, output)
        .with_context(|| format!("Failed to write settings file {}", path.display()))?;
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;
    use tempfile::tempdir;

    #[test]
    fn ini_updates_preserve_other_sections_and_keys() {
        let dir = tempdir().unwrap();
        let ini_path = dir.path().join("settings.ini");

        update_ini_key(
            &ini_path,
            PRESETS_SECTION,
            "Ultra7z",
            ".7z|ultra|deflate|8|yes",
        )
        .unwrap();
        update_ini_key(&ini_path, SETTINGS_SECTION, LANGUAGE_KEY, "zh-CN").unwrap();
        update_ini_key(&ini_path, SETTINGS_SECTION, THEME_KEY, "dark").unwrap();
        update_ini_key(&ini_path, SETTINGS_SECTION, AUTOUPDATE_KEY, "false").unwrap();

        let prefs = AppPreferences {
            smart_extract: false,
            open_after_complete: true,
            default_overwrite: "skip".to_string(),
            default_scan_files: true,
            default_threads: 6,
        };
        save_app_preferences_to_path(&ini_path, &prefs).unwrap();

        // Now update language again — presets, theme, auto_update, and preferences must remain!
        update_ini_key(&ini_path, SETTINGS_SECTION, LANGUAGE_KEY, "ja").unwrap();

        let contents = fs::read_to_string(&ini_path).unwrap();
        assert_eq!(
            parse_ini_value(&contents, PRESETS_SECTION, "Ultra7z"),
            Some(".7z|ultra|deflate|8|yes".to_string())
        );
        assert_eq!(
            parse_ini_value(&contents, SETTINGS_SECTION, LANGUAGE_KEY),
            Some("ja".to_string())
        );
        assert_eq!(
            parse_ini_value(&contents, SETTINGS_SECTION, THEME_KEY),
            Some("dark".to_string())
        );
        assert_eq!(
            parse_ini_value(&contents, SETTINGS_SECTION, AUTOUPDATE_KEY),
            Some("false".to_string())
        );
        assert_eq!(
            parse_ini_value(&contents, PREFERENCES_SECTION, "default_overwrite"),
            Some("skip".to_string())
        );
        assert_eq!(
            parse_ini_value(&contents, PREFERENCES_SECTION, "default_threads"),
            Some("6".to_string())
        );

        let after_delete = remove_ini_key(&contents, PRESETS_SECTION, "Ultra7z");
        assert_eq!(
            parse_ini_value(&after_delete, PRESETS_SECTION, "Ultra7z"),
            None
        );
        assert_eq!(
            parse_ini_value(&after_delete, SETTINGS_SECTION, THEME_KEY),
            Some("dark".to_string())
        );
    }
}
