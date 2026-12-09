//! Stage regular files before publishing them under handle-relative, no-follow paths.
use super::{
    ArchiveFormat, FilenameEncoding, decode_zip_filename, open_archive_input_reader, probe,
};
use anyhow::{Context, Result, bail, ensure};
use cap_fs_ext::DirExt;
use cap_std::{ambient_authority, fs::Dir};
use std::{
    ffi::OsString,
    fs::File,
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
struct Stage {
    temp: tempfile::TempDir,
    entries: Vec<Entry>,
    remaining: u64,
}

impl Stage {
    fn add(&mut self, name: &str, directory: bool, data: &mut dyn Read) -> Result<()> {
        ensure!(
            self.entries.len() < MAX_ENTRIES,
            "ファイル数の上限を超えました"
        );
        let path = parts(name)?;
        if directory && path.is_empty() {
            return Ok(());
        }
        ensure!(!path.is_empty(), "ファイル名が空です");
        let file = if directory {
            None
        } else {
            let id = self.entries.len().to_string();
            let mut file = File::create_new(self.temp.path().join(&id))?;
            let written = io::copy(&mut data.take(self.remaining + 1), &mut file)?;
            ensure!(written <= self.remaining, "解凍容量の上限を超えました");
            self.remaining -= written;
            Some(id)
        };
        self.entries.push(Entry { path, file });
        Ok(())
    }

    fn publish(&self, root: &Dir) -> Result<()> {
        let source = Dir::open_ambient_dir(self.temp.path(), ambient_authority())?;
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

pub fn extract(path: &Path, mode: Destination, encoding: FilenameEncoding) -> Result<PathBuf> {
    use ArchiveFormat::*;
    let format = probe::detect(path)?;
    let parent = path
        .parent()
        .filter(|p| !p.as_os_str().is_empty())
        .unwrap_or(Path::new("."));
    let (reader, logical_path) = open_archive_input_reader(path)?;
    let mut stage = Stage {
        temp: tempfile::Builder::new()
            .prefix(".fastzip-")
            .tempdir_in(parent)?,
        entries: Vec::new(),
        remaining: MAX_BYTES,
    };
    match format {
        SevenZip => {
            let mut zip = super::SevenZReader::new(reader, super::SevenZPassword::empty())?;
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
                let mut entry = zip.by_index(i)?;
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
            for entry in archive.entries()? {
                let mut entry = entry?;
                let kind = entry.header().entry_type();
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
                stage.add(&name, kind.is_dir(), &mut entry)?;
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
            let mut name = stem(&logical_path)?;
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
    let dir = Dir::open_ambient_dir(parent, ambient_authority())?;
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
