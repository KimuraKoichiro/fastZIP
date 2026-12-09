mod dialog;
use crate::archive::auto_extract::{Destination, extract_with_progress};
use crate::encoding::FilenameEncoding;
use anyhow::{Result, ensure};
use std::ffi::OsString;
use std::io::{self, Read};
use std::os::windows::ffi::OsStringExt;
use std::path::PathBuf;

fn number(input: &mut impl Read) -> Result<usize> {
    let mut buf = [0; 4];
    input.read_exact(&mut buf)?;
    Ok(u32::from_le_bytes(buf) as usize)
}
fn run(mode: &str) -> Result<()> {
    let mut input = io::stdin().lock().take(64 << 20);
    let count = number(&mut input)?;
    ensure!((1..=100_000).contains(&count), "選択数が無効です");
    let mut paths = Vec::with_capacity(count);
    for _ in 0..count {
        let len = number(&mut input)?;
        ensure!((1..=32767).contains(&len), "パス長が無効です");
        let mut bytes = vec![0; len * 2];
        input.read_exact(&mut bytes)?;
        let units: Vec<_> = bytes
            .chunks_exact(2)
            .map(|b| u16::from_le_bytes([b[0], b[1]]))
            .collect();
        let path = PathBuf::from(OsString::from_wide(&units));
        ensure!(
            path.is_absolute() && !units.contains(&0),
            "無効な選択パスです"
        );
        paths.push(path);
    }
    if mode == "zip" || mode == "7z" {
        use crate::archive::{ArchiveService, CompressionFormat, CompressionOptions};
        let first = &paths[0];
        let parent = first
            .parent()
            .ok_or_else(|| anyhow::anyhow!("圧縮先を取得できません"))?;
        let base = first
            .file_name()
            .ok_or_else(|| anyhow::anyhow!("ファイル名を取得できません"))?;
        let tmp = tempfile::tempdir_in(parent)?;
        let staging = tmp.path().join(format!("archive.{mode}"));
        let format = if mode == "zip" {
            CompressionFormat::Zip
        } else {
            CompressionFormat::SevenZip
        };
        ArchiveService::new().compress_with_options(
            &paths,
            &staging,
            CompressionOptions {
                format,
                ..Default::default()
            },
        )?;
        for i in 0..=u32::MAX {
            let mut name = base.to_owned();
            if i > 0 {
                name.push(format!(" ({i})"));
            }
            name.push(format!(".{mode}"));
            match std::fs::hard_link(&staging, parent.join(name)) {
                Ok(()) => return Ok(()),
                Err(e) if e.kind() == io::ErrorKind::AlreadyExists => continue,
                Err(e) => return Err(e.into()),
            }
        }
        anyhow::bail!("連番の上限を超えました");
    }
    for path in paths {
        if mode == "open" {
            std::process::Command::new(std::env::current_exe()?.with_file_name("fastzip.exe"))
                .arg("--archive")
                .arg(path)
                .spawn()?;
        } else {
            extract_file(&path, mode == "folder")?;
        }
    }

    Ok(())
}

pub fn extract_file(path: &std::path::Path, folder: bool) -> Result<()> {
    use windows::Win32::System::Com::*;
    let init = unsafe { CoInitializeEx(None, COINIT_APARTMENTTHREADED) };
    init.ok()?;
    let perform = |password: Option<&str>| {
        let mut dlg = dialog::Progress::new(path);
        extract_with_progress(
            path,
            if folder {
                Destination::Folder
            } else {
                Destination::Here
            },
            FilenameEncoding::Auto,
            false,
            password,
            &mut |n, c, b| dlg.update(n, c, b),
        )
    };
    let result = (|| match perform(None) {
        Ok(out) => Ok(out),
        Err(e)
            if matches!(
                e.downcast_ref::<zip::result::ZipError>(),
                Some(zip::result::ZipError::UnsupportedArchive(
                    zip::result::ZipError::PASSWORD_REQUIRED
                ))
            ) || e
                .downcast_ref::<sevenz_turbo::Error>()
                .is_some_and(|e| e.is_password_required()) =>
        {
            perform(Some(&dialog::password(path)?))
        }
        Err(e) => Err(e),
    })();
    unsafe {
        CoUninitialize();
    }
    result.map(|_| ())
}

pub fn execute(mode: &str) -> Result<()> {
    let result = run(mode);
    if let Err(err) = &result {
        show_error(&format!("操作を完了できませんでした。\n{err:#}"));
    }
    result
}
pub fn show_error(message: &str) {
    use windows_sys::Win32::UI::WindowsAndMessaging::{MB_ICONERROR, MB_OK, MessageBoxW};
    let message: Vec<u16> = message.encode_utf16().chain([0]).collect();
    let title: Vec<u16> = "FastZIP".encode_utf16().chain([0]).collect();
    unsafe {
        MessageBoxW(
            std::ptr::null_mut(),
            message.as_ptr(),
            title.as_ptr(),
            MB_ICONERROR | MB_OK,
        );
    }
}
