use crate::archive::auto_extract::{Destination, extract};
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
fn run(folder: bool) -> Result<()> {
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
    for path in paths {
        extract(
            &path,
            if folder {
                Destination::Folder
            } else {
                Destination::Here
            },
            FilenameEncoding::Auto,
        )?;
    }
    Ok(())
}

pub fn execute(folder: bool) -> Result<()> {
    let result = run(folder);
    if let Err(err) = &result {
        show_error(&format!("解凍できませんでした。\n{err:#}"));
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
