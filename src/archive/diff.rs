use std::collections::BTreeMap;
use std::path::{Path, PathBuf};

use anyhow::Result;
use serde::{Deserialize, Serialize};

use super::service::ArchiveService;
use super::{ArchiveEntry, ArchiveFormat, FilenameEncoding};

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum ArchiveDiffKind {
    Added,
    Removed,
    Modified,
    Unchanged,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct ArchiveDiffEntry {
    pub path: String,
    pub is_dir: bool,
    pub kind: ArchiveDiffKind,
    pub left_size: Option<u64>,
    pub right_size: Option<u64>,
    pub left_packed: Option<u64>,
    pub right_packed: Option<u64>,
    pub size_delta: i64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ArchiveDiffReport {
    pub left_path: PathBuf,
    pub right_path: PathBuf,
    pub left_format: ArchiveFormat,
    pub right_format: ArchiveFormat,
    pub left_total_size: u64,
    pub right_total_size: u64,
    pub left_total_packed: u64,
    pub right_total_packed: u64,
    pub added_count: usize,
    pub removed_count: usize,
    pub modified_count: usize,
    pub unchanged_count: usize,
    pub entries: Vec<ArchiveDiffEntry>,
}

fn normalize_path(raw: &Path) -> String {
    let raw_str = raw.to_string_lossy().replace('\\', "/");
    raw_str.trim_matches('/').to_string()
}

fn collect_entries_map(entries: Vec<ArchiveEntry>) -> (BTreeMap<String, ArchiveEntry>, u64, u64) {
    let mut map = BTreeMap::new();
    let mut total_size = 0u64;
    let mut total_packed = 0u64;
    for entry in entries {
        let key = normalize_path(&entry.path);
        if key.is_empty() {
            continue;
        }
        if !entry.is_dir {
            total_size = total_size.saturating_add(entry.uncompressed_size.unwrap_or(0));
            total_packed = total_packed.saturating_add(entry.compressed_size.unwrap_or(0));
        }
        map.insert(key, entry);
    }
    (map, total_size, total_packed)
}

fn signed_delta(left: Option<u64>, right: Option<u64>) -> i64 {
    let l = i64::try_from(left.unwrap_or(0)).unwrap_or(i64::MAX);
    let r = i64::try_from(right.unwrap_or(0)).unwrap_or(i64::MAX);
    r.saturating_sub(l)
}

/// Compare two archives in memory without extracting payloads to disk.
pub fn diff_archives(
    service: &ArchiveService,
    left_path: &Path,
    right_path: &Path,
    left_password: Option<&str>,
    right_password: Option<&str>,
    encoding: FilenameEncoding,
) -> Result<ArchiveDiffReport> {
    let left_inspection = service.inspect_archive(left_path)?;
    let right_inspection = service.inspect_archive(right_path)?;

    let left_entries =
        service.list_archive_with_password_and_encoding(left_path, left_password, encoding)?;
    let right_entries =
        service.list_archive_with_password_and_encoding(right_path, right_password, encoding)?;

    let (left_map, left_total_size, left_total_packed) = collect_entries_map(left_entries);
    let (right_map, right_total_size, right_total_packed) = collect_entries_map(right_entries);

    let mut all_paths = BTreeMap::<String, ()>::new();
    for k in left_map.keys() {
        all_paths.insert(k.clone(), ());
    }
    for k in right_map.keys() {
        all_paths.insert(k.clone(), ());
    }

    let mut added_count = 0usize;
    let mut removed_count = 0usize;
    let mut modified_count = 0usize;
    let mut unchanged_count = 0usize;
    let mut entries = Vec::with_capacity(all_paths.len());

    for path in all_paths.into_keys() {
        match (left_map.get(&path), right_map.get(&path)) {
            (None, Some(r)) => {
                added_count += 1;
                let right_size = if r.is_dir { None } else { r.uncompressed_size };
                let right_packed = if r.is_dir { None } else { r.compressed_size };
                entries.push(ArchiveDiffEntry {
                    path,
                    is_dir: r.is_dir,
                    kind: ArchiveDiffKind::Added,
                    left_size: None,
                    right_size,
                    left_packed: None,
                    right_packed,
                    size_delta: signed_delta(None, right_size),
                });
            }
            (Some(l), None) => {
                removed_count += 1;
                let left_size = if l.is_dir { None } else { l.uncompressed_size };
                let left_packed = if l.is_dir { None } else { l.compressed_size };
                entries.push(ArchiveDiffEntry {
                    path,
                    is_dir: l.is_dir,
                    kind: ArchiveDiffKind::Removed,
                    left_size,
                    right_size: None,
                    left_packed,
                    right_packed: None,
                    size_delta: signed_delta(left_size, None),
                });
            }
            (Some(l), Some(r)) => {
                let left_size = if l.is_dir { None } else { l.uncompressed_size };
                let right_size = if r.is_dir { None } else { r.uncompressed_size };
                let left_packed = if l.is_dir { None } else { l.compressed_size };
                let right_packed = if r.is_dir { None } else { r.compressed_size };
                let is_changed =
                    l.is_dir != r.is_dir || left_size != right_size || left_packed != right_packed;
                let kind = if is_changed {
                    modified_count += 1;
                    ArchiveDiffKind::Modified
                } else {
                    unchanged_count += 1;
                    ArchiveDiffKind::Unchanged
                };
                entries.push(ArchiveDiffEntry {
                    path,
                    is_dir: r.is_dir,
                    kind,
                    left_size,
                    right_size,
                    left_packed,
                    right_packed,
                    size_delta: signed_delta(left_size, right_size),
                });
            }
            (None, None) => {}
        }
    }

    entries.sort_by(|a, b| {
        let a_changed = a.kind != ArchiveDiffKind::Unchanged;
        let b_changed = b.kind != ArchiveDiffKind::Unchanged;
        b_changed
            .cmp(&a_changed)
            .then_with(|| {
                b.size_delta
                    .unsigned_abs()
                    .cmp(&a.size_delta.unsigned_abs())
            })
            .then_with(|| a.path.cmp(&b.path))
    });

    Ok(ArchiveDiffReport {
        left_path: left_path.to_path_buf(),
        right_path: right_path.to_path_buf(),
        left_format: left_inspection.format,
        right_format: right_inspection.format,
        left_total_size,
        right_total_size,
        left_total_packed,
        right_total_packed,
        added_count,
        removed_count,
        modified_count,
        unchanged_count,
        entries,
    })
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::archive::{CompressionFormat, CompressionLevel, CompressionOptions};
    use std::fs;
    use tempfile::tempdir;

    #[test]
    fn diffs_two_zip_versions_accurately() {
        let dir = tempdir().unwrap();
        let src_v1 = dir.path().join("v1");
        let src_v2 = dir.path().join("v2");
        fs::create_dir_all(&src_v1).unwrap();
        fs::create_dir_all(&src_v2).unwrap();

        fs::write(src_v1.join("same.txt"), b"identical").unwrap();
        fs::write(src_v1.join("changed.txt"), b"hello").unwrap();
        fs::write(src_v1.join("removed.txt"), b"goodbye-old-file").unwrap();

        fs::write(src_v2.join("same.txt"), b"identical").unwrap();
        fs::write(src_v2.join("changed.txt"), b"hello-expanded-payload").unwrap();
        fs::write(src_v2.join("added.txt"), b"brand-new").unwrap();

        let service = ArchiveService::new();
        let zip1 = dir.path().join("v1.zip");
        let zip2 = dir.path().join("v2.zip");
        let opts = CompressionOptions {
            format: CompressionFormat::Zip,
            level: CompressionLevel::Normal,
            ..Default::default()
        };

        service
            .compress_with_options(
                &[
                    src_v1.join("same.txt"),
                    src_v1.join("changed.txt"),
                    src_v1.join("removed.txt"),
                ],
                &zip1,
                opts.clone(),
            )
            .unwrap();
        service
            .compress_with_options(
                &[
                    src_v2.join("same.txt"),
                    src_v2.join("changed.txt"),
                    src_v2.join("added.txt"),
                ],
                &zip2,
                opts,
            )
            .unwrap();

        let report =
            diff_archives(&service, &zip1, &zip2, None, None, FilenameEncoding::Auto).unwrap();
        assert_eq!(report.added_count, 1);
        assert_eq!(report.removed_count, 1);
        assert_eq!(report.modified_count, 1);
        assert_eq!(report.unchanged_count, 1);

        let changed = report
            .entries
            .iter()
            .find(|e| e.path == "changed.txt")
            .unwrap();
        assert_eq!(changed.kind, ArchiveDiffKind::Modified);
        assert_eq!(changed.size_delta, 17);

        let added = report
            .entries
            .iter()
            .find(|e| e.path == "added.txt")
            .unwrap();
        assert_eq!(added.kind, ArchiveDiffKind::Added);
        assert_eq!(added.size_delta, 9);

        let removed = report
            .entries
            .iter()
            .find(|e| e.path == "removed.txt")
            .unwrap();
        assert_eq!(removed.kind, ArchiveDiffKind::Removed);
        assert_eq!(removed.size_delta, -16);
    }

    #[test]
    fn diffs_across_zip_and_7z_formats() {
        let dir = tempdir().unwrap();
        let f1 = dir.path().join("alpha.txt");
        let f2 = dir.path().join("beta.txt");
        fs::write(&f1, b"same-content").unwrap();
        fs::write(&f2, b"extra-file").unwrap();

        let service = ArchiveService::new();
        let zip_arc = dir.path().join("a.zip");
        let seven_arc = dir.path().join("b.7z");

        service
            .compress_with_options(
                &[f1.clone()],
                &zip_arc,
                CompressionOptions {
                    format: CompressionFormat::Zip,
                    level: CompressionLevel::Fast,
                    ..Default::default()
                },
            )
            .unwrap();
        service
            .compress_with_options(
                &[f1, f2],
                &seven_arc,
                CompressionOptions {
                    format: CompressionFormat::SevenZip,
                    level: CompressionLevel::Fast,
                    ..Default::default()
                },
            )
            .unwrap();

        let report = diff_archives(
            &service,
            &zip_arc,
            &seven_arc,
            None,
            None,
            FilenameEncoding::Auto,
        )
        .unwrap();
        assert_eq!(report.left_format, ArchiveFormat::Zip);
        assert_eq!(report.right_format, ArchiveFormat::SevenZip);
        assert_eq!(report.added_count, 1);
        assert_eq!(report.removed_count, 0);
    }
}
