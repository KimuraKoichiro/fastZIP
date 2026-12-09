use std::collections::{BTreeMap, HashSet};
use std::fs::File;
use std::io::{Read, Seek, SeekFrom};
use std::path::{Path, PathBuf};
use std::sync::Arc;

use anyhow::{Context, Result, anyhow, bail};
use memmap2::Mmap;

use super::codecs::{
    MmapWriteItem, check_destination_overwrite, create_parent_dirs_for_items,
    extract_mmap_items_parallel, push_dedup_mmap_item,
};
use super::platform;
use super::{
    ArchiveEntry, ExtractOptions, ExtractPathPlan, ExtractionReport, contains_unsafe_components,
    ensure_directory_cached, prepare_output_file, resolve_output_path, sanitize_relative_path,
    try_mmap_file, write_extracted_bytes_to_path,
};

/// ISO 9660 sector size in bytes.
const SECTOR_SIZE: usize = 2048;

/// Wrapper to adapt `std::io::Read + Seek` to `iso9660_simple::Read`.
struct IsoReader<R: Read + Seek> {
    inner: R,
}

impl<R: Read + Seek> iso9660_simple::Read for IsoReader<R> {
    fn read(&mut self, position: usize, buffer: &mut [u8]) -> Option<()> {
        self.inner.seek(SeekFrom::Start(position as u64)).ok()?;
        self.inner.read_exact(buffer).ok()
    }
}

/// Zero-copy `'static` wrapper adapting `Arc<Mmap>` to `iso9660_simple::Read`.
struct MmapIsoReader {
    mmap: Arc<Mmap>,
}

impl iso9660_simple::Read for MmapIsoReader {
    fn read(&mut self, position: usize, buffer: &mut [u8]) -> Option<()> {
        let end = position.checked_add(buffer.len())?;
        let src = self.mmap.get(position..end)?;
        buffer.copy_from_slice(src);
        Some(())
    }
}

#[derive(Clone)]
struct StackFrame {
    path: PathBuf,
    lba: usize,
}

/// Metadata for a file to extract, collected while traversing the ISO directory tree.
struct FileToExtract {
    path: PathBuf,
    lba: usize,
    file_size: usize,
}

fn open_iso_with_optional_mmap(
    path: &Path,
) -> Result<(File, Option<Arc<Mmap>>, iso9660_simple::ISO9660)> {
    let file = platform::open_file_sequential(path)
        .with_context(|| format!("Failed to open ISO file: {}", path.display()))?;
    if let Some(mmap) = try_mmap_file(&file) {
        let mmap = Arc::new(mmap);
        let reader = MmapIsoReader {
            mmap: Arc::clone(&mmap),
        };
        if let Some(iso) = iso9660_simple::ISO9660::from_device(reader) {
            return Ok((file, Some(mmap), iso));
        }
    }

    let reader_file = platform::open_file_sequential(path)
        .with_context(|| format!("Failed to open ISO file: {}", path.display()))?;
    let iso = iso9660_simple::ISO9660::from_device(IsoReader { inner: reader_file })
        .ok_or_else(|| anyhow!("Failed to read ISO 9660 filesystem from {}", path.display()))?;
    Ok((file, None, iso))
}

/// Cleans an ISO 9660 entry name, skipping `.`/`..`/sentinel names and stripping optional `;ver` file revisions.
fn clean_iso_entry_name(name: &str, is_dir: bool) -> Option<&str> {
    if matches!(name, "" | "\0" | "\x01" | "." | "..") {
        return None;
    }
    if !is_dir
        && let Some((base, ver)) = name.rsplit_once(';')
        && !base.is_empty()
        && !ver.is_empty()
        && ver.bytes().all(|b| b.is_ascii_digit())
    {
        let trimmed = base.trim_end_matches('.');
        return (!trimmed.is_empty()).then_some(trimmed);
    }
    Some(name)
}

/// Visit one ISO directory, collecting directories/files or raw `ArchiveEntry` items.
fn visit_iso_dir_entries(
    iso: &mut iso9660_simple::ISO9660,
    lba: Option<usize>,
    parent_path: &Path,
    visited_lbas: &mut HashSet<usize>,
    entries: &mut Vec<ArchiveEntry>,
) -> Vec<StackFrame> {
    let dir_iter = match lba {
        Some(pos) => iso.read_directory(pos),
        None => iso.read_root(),
    };

    let mut children = Vec::new();
    for entry in &dir_iter {
        let is_dir = entry.is_folder();
        let Some(name) = clean_iso_entry_name(&entry.name, is_dir) else {
            continue;
        };
        let entry_path = parent_path.join(name);
        if is_dir {
            entries.push(ArchiveEntry {
                path: entry_path.clone(),
                is_dir: true,
                uncompressed_size: None,
                compressed_size: None,
            });
            let child_lba = entry.lsb_position() as usize;
            if visited_lbas.insert(child_lba) {
                children.push(StackFrame {
                    path: entry_path,
                    lba: child_lba,
                });
            }
        } else {
            entries.push(ArchiveEntry {
                path: entry_path,
                is_dir: false,
                uncompressed_size: Some(entry.file_size() as u64),
                compressed_size: None,
            });
        }
    }
    children
}

fn collect_iso_tree_for_extract(
    iso: &mut iso9660_simple::ISO9660,
    should_cancel: &mut impl FnMut() -> bool,
) -> Result<(Vec<PathBuf>, Vec<FileToExtract>)> {
    let mut dirs = Vec::new();
    let mut files = Vec::new();
    let mut stack: Vec<StackFrame> = Vec::new();
    let mut visited_lbas: HashSet<usize> = HashSet::new();
    visited_lbas.insert(iso.root().lba.get() as usize);

    {
        let root_iter = iso.read_root();
        for entry in &root_iter {
            if should_cancel() {
                bail!("Operation canceled");
            }
            let is_dir = entry.is_folder();
            let Some(name) = clean_iso_entry_name(&entry.name, is_dir) else {
                continue;
            };
            let entry_path = PathBuf::from(name);
            if is_dir {
                dirs.push(entry_path.clone());
                let child_lba = entry.lsb_position() as usize;
                if visited_lbas.insert(child_lba) {
                    stack.push(StackFrame {
                        path: entry_path,
                        lba: child_lba,
                    });
                }
            } else {
                files.push(FileToExtract {
                    path: entry_path,
                    lba: entry.lsb_position() as usize,
                    file_size: entry.file_size() as usize,
                });
            }
        }
    }

    while let Some(frame) = stack.pop() {
        let dir_iter = iso.read_directory(frame.lba);
        for entry in &dir_iter {
            if should_cancel() {
                bail!("Operation canceled");
            }
            let is_dir = entry.is_folder();
            let Some(name) = clean_iso_entry_name(&entry.name, is_dir) else {
                continue;
            };
            let entry_path = frame.path.join(name);
            if is_dir {
                dirs.push(entry_path.clone());
                let child_lba = entry.lsb_position() as usize;
                if visited_lbas.insert(child_lba) {
                    stack.push(StackFrame {
                        path: entry_path,
                        lba: child_lba,
                    });
                }
            } else {
                files.push(FileToExtract {
                    path: entry_path,
                    lba: entry.lsb_position() as usize,
                    file_size: entry.file_size() as usize,
                });
            }
        }
    }

    Ok((dirs, files))
}

/// List all files and directories in an ISO 9660 image.
pub fn list_iso(path: &Path) -> Result<Vec<ArchiveEntry>> {
    let (_, _, mut iso) = open_iso_with_optional_mmap(path)?;
    let mut entries = Vec::new();
    let mut visited_lbas: HashSet<usize> = HashSet::new();
    visited_lbas.insert(iso.root().lba.get() as usize);
    let mut stack = visit_iso_dir_entries(
        &mut iso,
        None,
        Path::new(""),
        &mut visited_lbas,
        &mut entries,
    );

    while let Some(frame) = stack.pop() {
        let children = visit_iso_dir_entries(
            &mut iso,
            Some(frame.lba),
            &frame.path,
            &mut visited_lbas,
            &mut entries,
        );
        stack.extend(children);
    }

    Ok(entries)
}

/// Extract all files from an ISO 9660 image.
pub fn extract_iso<F>(
    path: &Path,
    options: &ExtractOptions,
    plan: &ExtractPathPlan,
    progress: &mut F,
    should_cancel: &mut impl FnMut() -> bool,
) -> Result<ExtractionReport>
where
    F: FnMut(u64),
{
    let (file, mmap_opt, mut iso) = open_iso_with_optional_mmap(path)?;
    let (dirs, mut raw_files) = collect_iso_tree_for_extract(&mut iso, should_cancel)?;

    let mut report = ExtractionReport::new(options.output_dir.clone());
    let mut known_dirs: HashSet<PathBuf> = HashSet::new();

    for raw_dir in dirs {
        if contains_unsafe_components(&raw_dir) {
            continue;
        }
        let safe_path = sanitize_relative_path(&raw_dir);
        if safe_path.as_os_str().is_empty() || plan.should_skip(&safe_path) {
            continue;
        }
        let destination = resolve_output_path(&safe_path, options, plan)?;
        ensure_directory_cached(&destination, &mut report, &mut known_dirs)?;
    }

    if let Some(mmap) = mmap_opt {
        let mut prepared_items: Vec<MmapWriteItem> = Vec::with_capacity(raw_files.len());
        let mut seen_dests: BTreeMap<PathBuf, usize> = BTreeMap::new();

        for entry in raw_files {
            if should_cancel() {
                bail!("Operation canceled");
            }
            if contains_unsafe_components(&entry.path) {
                continue;
            }
            let safe_path = sanitize_relative_path(&entry.path);
            if safe_path.as_os_str().is_empty() || plan.should_skip(&safe_path) {
                continue;
            }
            let destination = resolve_output_path(&safe_path, options, plan)?;
            let Some(atomic_replace) =
                check_destination_overwrite(&destination, options.overwrite_mode)?
            else {
                continue;
            };
            let data_start = entry
                .lba
                .checked_mul(SECTOR_SIZE)
                .ok_or_else(|| anyhow!("ISO LBA offset overflow"))?;
            let end = data_start
                .checked_add(entry.file_size)
                .ok_or_else(|| anyhow!("ISO file length overflow"))?;
            if end > mmap.len() {
                bail!(
                    "ISO entry '{}' extends beyond image EOF",
                    entry.path.display()
                );
            }
            let scan_name = entry.path.to_string_lossy().into_owned();
            push_dedup_mmap_item(
                &mut prepared_items,
                &mut seen_dests,
                MmapWriteItem {
                    destination,
                    data_start,
                    data_len: entry.file_size,
                    atomic_replace,
                    scan_name,
                },
                options.overwrite_mode,
            )?;
        }

        if !prepared_items.is_empty() {
            // Sort by physical LBA ascending for sequential page-in and disk access.
            prepared_items.sort_unstable_by_key(|item| item.data_start);
            create_parent_dirs_for_items(&prepared_items, &mut report, &mut known_dirs)?;
            extract_mmap_items_parallel(
                Some(&file),
                &mmap[..],
                &prepared_items,
                options,
                progress,
                should_cancel,
            )?;
            report.files_written += prepared_items.len();
        }

        return Ok(report);
    }

    // Fallback path when mmap is unavailable: sort by LBA ascending to minimize File seeks.
    raw_files.sort_unstable_by_key(|entry| entry.lba);
    let mut data_reader = platform::open_file_sequential(path)
        .with_context(|| format!("Failed to open ISO file for data reads: {}", path.display()))?;

    for file_info in &raw_files {
        if should_cancel() {
            bail!("Operation canceled");
        }
        if contains_unsafe_components(&file_info.path) {
            continue;
        }
        let safe_path = sanitize_relative_path(&file_info.path);
        if safe_path.as_os_str().is_empty() || plan.should_skip(&safe_path) {
            continue;
        }
        let destination = resolve_output_path(&safe_path, options, plan)?;
        if !prepare_output_file(&destination, options.overwrite_mode, &mut report)? {
            continue;
        }
        let byte_offset = (file_info.lba as u64) * (SECTOR_SIZE as u64);
        let mut data = vec![0u8; file_info.file_size];
        data_reader.seek(SeekFrom::Start(byte_offset))?;
        data_reader.read_exact(&mut data)?;
        if options.scan_files {
            super::amsi_scan_data(&file_info.path.to_string_lossy(), &data, options)?;
        }
        write_extracted_bytes_to_path(&destination, &data, false, progress, should_cancel)?;
        report.files_written += 1;
    }

    Ok(report)
}

/// Read up to `max_bytes` from a single file inside an ISO 9660 image.
/// Returns `(bytes, total_file_size)`.
pub(crate) fn read_iso_entry_preview(
    path: &Path,
    target_path: &Path,
    max_bytes: usize,
) -> Result<(Vec<u8>, u64)> {
    let (_, mmap_opt, mut iso) = open_iso_with_optional_mmap(path)?;
    let target_norm = super::normalize_archive_rel_path(target_path);
    let mut stack: Vec<StackFrame> = Vec::new();
    let mut visited_lbas: HashSet<usize> = HashSet::new();
    visited_lbas.insert(iso.root().lba.get() as usize);

    {
        let root_iter = iso.read_root();
        for entry in &root_iter {
            let is_dir = entry.is_folder();
            let Some(name) = clean_iso_entry_name(&entry.name, is_dir) else {
                continue;
            };
            let entry_path = PathBuf::from(name);
            if is_dir {
                let child_lba = entry.lsb_position() as usize;
                if visited_lbas.insert(child_lba) {
                    stack.push(StackFrame {
                        path: entry_path,
                        lba: child_lba,
                    });
                }
            } else if super::normalize_archive_rel_path(&entry_path) == target_norm {
                return read_iso_slice(
                    path,
                    mmap_opt.as_deref(),
                    entry.lsb_position() as usize,
                    entry.file_size() as u64,
                    max_bytes,
                );
            }
        }
    }

    while let Some(frame) = stack.pop() {
        let dir_iter = iso.read_directory(frame.lba);
        for entry in &dir_iter {
            let is_dir = entry.is_folder();
            let Some(name) = clean_iso_entry_name(&entry.name, is_dir) else {
                continue;
            };
            let entry_path = frame.path.join(name);
            if is_dir {
                let child_lba = entry.lsb_position() as usize;
                if visited_lbas.insert(child_lba) {
                    stack.push(StackFrame {
                        path: entry_path,
                        lba: child_lba,
                    });
                }
            } else if super::normalize_archive_rel_path(&entry_path) == target_norm {
                return read_iso_slice(
                    path,
                    mmap_opt.as_deref(),
                    entry.lsb_position() as usize,
                    entry.file_size() as u64,
                    max_bytes,
                );
            }
        }
    }

    Err(anyhow!(
        "Entry '{}' not found in ISO image {}",
        target_path.display(),
        path.display()
    ))
}

fn read_iso_slice(
    path: &Path,
    mmap: Option<&Mmap>,
    lba: usize,
    total_size: u64,
    max_bytes: usize,
) -> Result<(Vec<u8>, u64)> {
    let to_read = (total_size as usize).min(max_bytes);
    let byte_offset = (lba as u64) * (SECTOR_SIZE as u64);
    if let Some(m) = mmap {
        let start = usize::try_from(byte_offset).context("ISO offset overflow")?;
        let end = start.checked_add(to_read).context("ISO preview overflow")?;
        let slice = m
            .get(start..end)
            .ok_or_else(|| anyhow!("ISO entry preview extends beyond EOF"))?;
        return Ok((slice.to_vec(), total_size));
    }

    let mut reader = File::open(path)?;
    reader.seek(SeekFrom::Start(byte_offset))?;
    let mut data = vec![0u8; to_read];
    reader.read_exact(&mut data)?;
    Ok((data, total_size))
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::fs;
    use tempfile::tempdir;

    use crate::archive::OverwriteMode;

    fn write_both_u16(dst: &mut [u8], val: u16) {
        dst[0..2].copy_from_slice(&val.to_le_bytes());
        dst[2..4].copy_from_slice(&val.to_be_bytes());
    }

    fn write_both_u32(dst: &mut [u8], val: u32) {
        dst[0..4].copy_from_slice(&val.to_le_bytes());
        dst[4..8].copy_from_slice(&val.to_be_bytes());
    }

    fn push_dir_record(sec: &mut Vec<u8>, lba: u32, size: u32, flags: u8, name: &[u8]) {
        let len = (33 + name.len() + usize::from(name.len() % 2 == 0)) as u8;
        let start = sec.len();
        sec.resize(start + len as usize, 0);
        let rec = &mut sec[start..start + len as usize];
        rec[0] = len;
        write_both_u32(&mut rec[2..10], lba);
        write_both_u32(&mut rec[10..18], size);
        rec[25] = flags;
        write_both_u16(&mut rec[28..32], 1);
        rec[32] = name.len() as u8;
        rec[33..33 + name.len()].copy_from_slice(name);
    }

    fn build_minimal_iso() -> Vec<u8> {
        // Sectors:
        // 0..16: system area
        // 16: PVD
        // 17: Volume descriptor terminator
        // 18: Root directory
        // 19: SUBDIR directory
        // 20: ALPHA.TXT payload
        // 21: SUBDIR/BETA.BIN payload
        let total_sectors = 22usize;
        let mut img = vec![0u8; total_sectors * SECTOR_SIZE];

        // Build Root Directory (sector 18) and Subdir (sector 19) first to know their sizes.
        let mut root_dir = Vec::new();
        push_dir_record(&mut root_dir, 18, SECTOR_SIZE as u32, 0x02, b"\0");
        push_dir_record(&mut root_dir, 18, SECTOR_SIZE as u32, 0x02, b"\x01");
        push_dir_record(&mut root_dir, 19, SECTOR_SIZE as u32, 0x02, b"SUBDIR");
        let alpha = b"hello-from-iso-root!";
        push_dir_record(&mut root_dir, 20, alpha.len() as u32, 0x00, b"ALPHA.TXT;1");
        img[18 * SECTOR_SIZE..18 * SECTOR_SIZE + root_dir.len()].copy_from_slice(&root_dir);

        let mut sub_dir = Vec::new();
        push_dir_record(&mut sub_dir, 19, SECTOR_SIZE as u32, 0x02, b"\0");
        push_dir_record(&mut sub_dir, 18, SECTOR_SIZE as u32, 0x02, b"\x01");
        let beta = vec![0x42u8; 1500];
        push_dir_record(&mut sub_dir, 21, beta.len() as u32, 0x00, b"BETA.BIN;1");
        img[19 * SECTOR_SIZE..19 * SECTOR_SIZE + sub_dir.len()].copy_from_slice(&sub_dir);

        img[20 * SECTOR_SIZE..20 * SECTOR_SIZE + alpha.len()].copy_from_slice(alpha);
        img[21 * SECTOR_SIZE..21 * SECTOR_SIZE + beta.len()].copy_from_slice(&beta);

        // Sector 16: PVD
        let pvd = &mut img[16 * SECTOR_SIZE..17 * SECTOR_SIZE];
        pvd[0] = 0x01;
        pvd[1..6].copy_from_slice(b"CD001");
        pvd[6] = 0x01;
        write_both_u32(&mut pvd[80..88], total_sectors as u32);
        write_both_u16(&mut pvd[120..124], 1);
        write_both_u16(&mut pvd[124..128], 1);
        write_both_u16(&mut pvd[128..132], SECTOR_SIZE as u16);
        // Root Directory Record at PVD offset 156..190 (34 bytes)
        let mut root_entry = Vec::new();
        push_dir_record(&mut root_entry, 18, SECTOR_SIZE as u32, 0x02, b"\0");
        pvd[156..156 + 34].copy_from_slice(&root_entry[..34]);

        // Sector 17: Terminator
        let term = &mut img[17 * SECTOR_SIZE..18 * SECTOR_SIZE];
        term[0] = 0xFF;
        term[1..6].copy_from_slice(b"CD001");
        term[6] = 0x01;

        img
    }

    #[test]
    fn iso_mmap_list_preview_and_parallel_extract_roundtrip() {
        let dir = tempdir().unwrap();
        let iso_path = dir.path().join("test.iso");
        fs::write(&iso_path, build_minimal_iso()).unwrap();

        let listed = list_iso(&iso_path).unwrap();
        assert_eq!(listed.len(), 3);

        let (preview, total) =
            read_iso_entry_preview(&iso_path, Path::new("SUBDIR/BETA.BIN"), 16).unwrap();
        assert_eq!(total, 1500);
        assert_eq!(preview, vec![0x42u8; 16]);

        let out_dir = dir.path().join("out");
        let plan = ExtractPathPlan::default();
        let opts = ExtractOptions {
            output_dir: out_dir.clone(),
            overwrite_mode: OverwriteMode::Overwrite,
            ..ExtractOptions::default()
        };
        let report = extract_iso(&iso_path, &opts, &plan, &mut |_| {}, &mut || false).unwrap();
        assert_eq!(report.files_written, 2);
        assert_eq!(
            fs::read(out_dir.join("ALPHA.TXT")).unwrap(),
            b"hello-from-iso-root!"
        );
        assert_eq!(
            fs::read(out_dir.join("SUBDIR/BETA.BIN")).unwrap(),
            vec![0x42u8; 1500]
        );
    }
}
