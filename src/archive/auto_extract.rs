//! Stage regular files before publishing them under handle-relative, no-follow paths.
use super::{
    ArchiveFormat, FilenameEncoding, decode_zip_filename, open_archive_input_reader, probe,
};
use anyhow::{Context, Result, bail, ensure};
use cap_fs_ext::DirExt;
use cap_std::{ambient_authority, fs::Dir};
use std::{
    ffi::OsString,
    io::{self, Read},
    path::{Path, PathBuf},
};

const MAX_ENTRIES: usize = 100_000;
const MAX_BYTES: u64 = 8 << 30;

#[derive(Clone, Copy)]
pub enum Destination {
    Here,
    Folder,
}

fn parts(name: &str) -> Result<Vec<String>> {
    ensure!(!name.starts_with(['/', '\\']), "絶対パスは解凍できません");
    let mut out = Vec::new();
    for part in name
        .split(['/', '\\'])
        .filter(|p| !p.is_empty() && *p != ".")
    {
        let base = part
            .split('.')
            .next()
            .unwrap_or("")
            .trim_end()
            .to_uppercase();
        let device = matches!(
            base.as_str(),
            "CON" | "NUL" | "AUX" | "PRN" | "CONIN$" | "CONOUT$"
        ) || ["COM", "LPT"].iter().any(|p| {
            base.strip_prefix(p).is_some_and(|s| {
                s.len() == 1 && s.as_bytes()[0].is_ascii_digit() || matches!(s, "¹" | "²" | "³")
            })
        });
        ensure!(
            !device
                && !part.ends_with(['.', ' '])
                && !part.contains([':', '<', '>', '"', '|', '?', '*'])
                && !part.chars().any(char::is_control),
            "解凍できないファイル名: {part}"
        );
        ensure!(part.len() <= 1020 && out.len() < 128, "パスが長すぎます");
        out.push(part.to_owned());
    }
    Ok(out)
}

fn stem(path: &Path) -> Result<OsString> {
    let name = path.file_name().context("ファイル名がありません")?;
    if let Some(s) = name.to_str() {
        for suffix in [
            ".tar.gz",
            ".tar.bz2",
            ".tar.xz",
            ".tar.zst",
            ".tar.lz4",
            ".tar.lzma",
        ] {
            if s.len() > suffix.len() && s.to_ascii_lowercase().ends_with(suffix) {
                return Ok(s[..s.len() - suffix.len()].into());
            }
        }
    }
    Ok(path.file_stem().unwrap_or(name).to_owned())
}

struct Entry {
    path: Vec<String>,
    file: Option<String>,
}
pub type Progress<'a> = dyn FnMut(&str, usize, u64) -> Result<()> + 'a;

struct Stage<'a> {
    progress: &'a mut Progress<'a>,
    password: Option<&'a str>,
    entries: Vec<Entry>,
    remaining: u64,
    name_budget: usize,
    source: Dir,
    temp: tempfile::TempDir,
}

impl Stage<'_> {
    fn add(&mut self, name: &str, directory: bool, data: &mut dyn Read) -> Result<()> {
        ensure!(
            self.entries.len() < MAX_ENTRIES,
            "ファイル数の上限を超えました"
        );
        self.name_budget = self
            .name_budget
            .checked_sub(name.len())
            .context("ファイル名の合計長が上限を超えました")?;
        let path = parts(name)?;
        if directory && path.is_empty() {
            return Ok(());
        }
        ensure!(!path.is_empty(), "ファイル名が空です");
        let file = if directory {
            None
        } else {
            let id = self.entries.len().to_string();
            let mut file = self.source.open_with(
                &id,
                cap_std::fs::OpenOptions::new().write(true).create_new(true),
            )?;
            let mut buf = [0; 64 * 1024];
            loop {
                (self.progress)(name, self.entries.len(), MAX_BYTES - self.remaining)?;
                let n = data.read(&mut buf)?;
                if n == 0 {
                    break;
                }
                self.remaining = self
                    .remaining
                    .checked_sub(n as u64)
                    .context("解凍容量の上限を超えました")?;
                std::io::Write::write_all(&mut file, &buf[..n])?;
            }
            Some(id)
        };
        self.entries.push(Entry { path, file });
        Ok(())
    }

    fn validate_names(&self) -> Result<()> {
        use std::collections::HashMap;
        use unicode_normalization::UnicodeNormalization;
        // Each node stores just one component, so shared prefixes do not amplify memory use.
        let mut nodes: HashMap<(usize, String), (usize, &str, bool)> = HashMap::new();
        for entry in &self.entries {
            let mut parent = 0;
            for (i, name) in entry.path.iter().enumerate() {
                let is_dir = i + 1 < entry.path.len() || entry.file.is_none();
                let normalized = name.nfc().flat_map(char::to_lowercase).collect();
                let id = nodes.len() + 1;
                ensure!(id <= 400_000, "パス構成要素の上限を超えました");
                let node = nodes
                    .entry((parent, normalized))
                    .or_insert((id, name, is_dir));
                ensure!(
                    node.1 == name && (node.0 == id || (node.2 && is_dir)),
                    "ファイル名が重複しています: {name}"
                );
                parent = node.0;
            }
        }
        Ok(())
    }

    fn check_existing(&self, root: &Dir) -> Result<()> {
        for entry in &self.entries {
            let mut dir = root.try_clone()?;
            for (i, name) in entry.path.iter().enumerate() {
                if i + 1 == entry.path.len() && entry.file.is_some() {
                    match dir.symlink_metadata(name) {
                        Ok(_) => bail!("同名のファイルが既に存在します: {name}"),
                        Err(e) if e.kind() == io::ErrorKind::NotFound => break,
                        Err(e) => return Err(e.into()),
                    }
                }
                match dir.open_dir_nofollow(name) {
                    Ok(next) => dir = next,
                    Err(e) if e.kind() == io::ErrorKind::NotFound => break,
                    Err(e) => return Err(e.into()),
                }
            }
        }
        Ok(())
    }

    fn publish(&self, root: &Dir) -> Result<()> {
        let source = &self.source;
        for entry in &self.entries {
            let mut dir = root.try_clone()?;
            for (i, part) in entry.path.iter().enumerate() {
                if i + 1 == entry.path.len()
                    && let Some(id) = &entry.file
                {
                    source.hard_link(id,&dir,part).with_context(|| format!("ファイルを作成できません（同名ファイルまたはハードリンク非対応）: {part}"))?;
                } else {
                    match dir.create_dir(part) {
                        Ok(()) => (),
                        Err(e) if e.kind() == io::ErrorKind::AlreadyExists => (),
                        Err(e) => return Err(e.into()),
                    }
                    dir = dir.open_dir_nofollow(part)?;
                }
            }
        }
        Ok(())
    }
}

fn unpack(
    stage: &mut Stage,
    path: &Path,
    logical_path: &Path,
    format: ArchiveFormat,
    encoding: FilenameEncoding,
) -> Result<()> {
    use ArchiveFormat::*;
    let (reader, _) = open_archive_input_reader(path)?;
    match format {
        Cpio => {
            super::cpio::visit(reader, |name, dir, data| stage.add(name, dir, data))?;
        }
        SevenZip => {
            let mut zip = super::SevenZReader::with_limits(
                reader,
                super::sevenz_password_from_option(stage.password),
                sevenz_turbo::ArchiveLimits {
                    memory_limit_bytes: 256 << 20,
                    max_end_header_bytes: 16 << 20,
                    max_entries: MAX_ENTRIES as u64,
                    max_unpack_bytes: stage.remaining,
                    ..Default::default()
                },
            )?;
            ensure!(
                zip.archive().files.len() <= MAX_ENTRIES,
                "ファイル数の上限を超えました"
            );
            zip.for_each_entries(|entry, data| {
                if entry.is_anti_item()
                    || entry.windows_attributes() & 0x400 != 0
                    || entry.size() > stage.remaining
                {
                    return Err(io::Error::other("解凍できない 7z エントリです").into());
                }
                stage
                    .add(entry.name(), entry.is_directory(), data)
                    .map_err(io::Error::other)?;
                Ok(true)
            })?;
        }
        Zip => {
            let mut zip = zip::ZipArchive::new(reader)?;
            ensure!(zip.len() <= MAX_ENTRIES, "ファイル数の上限を超えました");
            for i in 0..zip.len() {
                let mut entry = if let Some(password) = stage.password {
                    zip.by_index_decrypt(i, password.as_bytes())?
                } else {
                    zip.by_index(i)?
                };
                ensure!(!entry.is_symlink(), "リンクは解凍できません");
                ensure!(
                    entry.size() <= stage.remaining,
                    "解凍容量の上限を超えました"
                );
                let name = decode_zip_filename(entry.name_raw(), encoding);
                stage.add(&name, entry.is_dir(), &mut entry)?;
            }
        }
        Tar | TarGz | TarBz2 | TarXz | TarZst | TarLz4 => {
            let stream: Box<dyn Read> = if format == Tar {
                Box::new(reader)
            } else {
                probe::decoder(format, reader)?
            };
            let mut archive = tar::Archive::new(stream);
            let mut pending_name: Option<String> = None;
            for (index, entry) in archive.entries()?.raw(true).enumerate() {
                ensure!(index < MAX_ENTRIES, "TAR エントリ数の上限を超えました");
                let mut entry = entry?;
                let kind = entry.header().entry_type();
                if kind.is_gnu_longname() || kind.is_pax_local_extensions() {
                    ensure!(entry.size() <= 65536, "TAR 拡張ヘッダーが大きすぎます");
                    let mut bytes = Vec::new();
                    entry.read_to_end(&mut bytes)?;
                    if kind.is_gnu_longname() {
                        pending_name = Some(
                            std::str::from_utf8(&bytes)?
                                .trim_end_matches('\0')
                                .to_owned(),
                        );
                    } else {
                        for record in tar::PaxExtensions::new(&bytes) {
                            let record = record?;
                            match record.key()? {
                                "path" => pending_name = Some(record.value()?.to_owned()),
                                "size" | "linkpath" => {
                                    bail!("この TAR 拡張属性には対応していません")
                                }
                                key if key.starts_with("GNU.sparse") => {
                                    bail!("スパース TAR は未対応です")
                                }
                                _ => (),
                            }
                        }
                    }
                    continue;
                }
                ensure!(
                    kind.is_dir() || kind.is_file(),
                    "リンクまたは特殊ファイルは解凍できません"
                );
                ensure!(
                    entry.size() <= stage.remaining,
                    "解凍容量の上限を超えました"
                );
                let name = entry
                    .path()?
                    .to_str()
                    .context("TAR ファイル名を読み取れません")?
                    .to_owned();
                let expected = entry.size();
                let before = stage.remaining;
                stage.add(
                    &pending_name.take().unwrap_or(name),
                    kind.is_dir(),
                    &mut entry,
                )?;
                ensure!(
                    before - stage.remaining == expected,
                    "TAR エントリが途切れています"
                );
            }
            // Consume the trailer so checksum errors in the outer stream reach the caller.
            let mut trailer = archive.into_inner().take((1 << 20) + 1);
            ensure!(
                io::copy(&mut trailer, &mut io::sink())? <= 1 << 20,
                "TAR の末尾が長すぎます"
            );
        }
        Gz | Bz2 | Xz | Zst | Lz4 => {
            let mut stream = probe::decoder(format, reader)?;
            let mut name = stem(logical_path)?;
            if logical_path.file_name() == Some(name.as_os_str()) {
                name.push(".out");
            }
            stage.add(
                name.to_str().context("ファイル名を読み取れません")?,
                false,
                &mut stream,
            )?;
        }
        _ => bail!("この形式の自動解凍には未対応です: {format}"),
    }
    Ok(())
}

pub fn extract(path: &Path, mode: Destination, encoding: FilenameEncoding) -> Result<PathBuf> {
    extract_nested(path, mode, encoding, false)
}

pub fn extract_nested(
    path: &Path,
    mode: Destination,
    encoding: FilenameEncoding,
    recursive: bool,
) -> Result<PathBuf> {
    extract_with_progress(path, mode, encoding, recursive, None, &mut |_, _, _| Ok(()))
}

pub fn extract_with_progress(
    path: &Path,
    mode: Destination,
    encoding: FilenameEncoding,
    recursive: bool,
    password: Option<&str>,
    progress: &mut Progress<'_>,
) -> Result<PathBuf> {
    let format = probe::detect(path)?;
    let logical_path = super::native::logical_archive_input_path(path)?;
    let parent = path
        .parent()
        .filter(|p| !p.as_os_str().is_empty())
        .unwrap_or(Path::new("."));
    let temp = tempfile::Builder::new()
        .prefix(".fastzip-")
        .tempdir_in(parent)?;
    let mut stage = Stage {
        source: Dir::open_ambient_dir(temp.path(), ambient_authority())?,
        temp,
        entries: Vec::new(),
        remaining: MAX_BYTES,
        name_budget: 32 << 20,
        progress,
        password,
    };
    unpack(&mut stage, path, &logical_path, format, encoding)?;
    if recursive {
        let mut start = 0;
        for depth in 0..=4 {
            let end = stage.entries.len();
            for i in start..end {
                let Some(file) = &stage.entries[i].file else {
                    continue;
                };
                let physical = stage.temp.path().join(file);
                let Ok(inner) = probe::detect(&physical) else {
                    continue;
                };
                ensure!(depth < 4, "再帰解凍の深さが上限を超えました");
                let entry_path = &stage.entries[i].path;
                let name = PathBuf::from(entry_path.last().context("ファイル名が空です")?);
                let mut prefix = entry_path[..entry_path.len() - 1].to_vec();
                let base = stem(&name)?
                    .to_str()
                    .context("無効なファイル名")?
                    .to_owned();
                let mut dir = base.clone();
                let mut n = 0;
                while stage.entries.iter().any(|e| {
                    e.path.starts_with(&prefix)
                        && e.path
                            .get(prefix.len())
                            .is_some_and(|p| p.eq_ignore_ascii_case(&dir))
                }) {
                    n += 1;
                    dir = format!("{base} ({n})");
                }
                prefix.push(dir);
                let before = stage.entries.len();
                unpack(&mut stage, &physical, &name, inner, encoding)?;
                for entry in &mut stage.entries[before..] {
                    ensure!(prefix.len() + entry.path.len() <= 128, "パスが長すぎます");
                    let cost: usize = prefix.iter().map(String::len).sum();
                    stage.name_budget = stage
                        .name_budget
                        .checked_sub(cost)
                        .context("ファイル名の合計長が上限を超えました")?;
                    entry.path.splice(0..0, prefix.iter().cloned());
                }
            }
            if stage.entries.len() == end {
                break;
            }
            start = end;
        }
    }
    stage.validate_names()?;
    let dir = Dir::open_ambient_dir(parent, ambient_authority())?;
    if matches!(mode, Destination::Here) {
        stage.check_existing(&dir)?;
    }
    let (out, dest) = match mode {
        Destination::Here => (parent.to_owned(), dir),
        Destination::Folder => {
            let base = stem(&logical_path)?;
            let mut index = 0u32;
            loop {
                let mut name = base.clone();
                if index > 0 {
                    name.push(format!(" ({index})"));
                }
                ensure!(
                    parts(name.to_str().context("フォルダ名を読み取れません")?)?.len() == 1,
                    "解凍先フォルダ名が無効です"
                );
                match dir.create_dir(&name) {
                    Ok(()) => break (parent.join(&name), dir.open_dir_nofollow(&name)?),
                    Err(e) if e.kind() == io::ErrorKind::AlreadyExists => {
                        index = index.checked_add(1).context("連番の上限に達しました")?;
                    }
                    Err(e) => return Err(e.into()),
                }
            }
        }
    };
    stage.publish(&dest)?;
    Ok(out)
}
