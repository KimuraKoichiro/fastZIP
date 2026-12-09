//! Streaming SVR4 newc and crc reader. Device nodes and links are never materialized.
use super::ArchiveEntry;
use anyhow::{Context, Result, ensure};
use std::io::{self, Read};
use std::path::PathBuf;

struct Payload<R> {
    reader: R,
    sum: u32,
    crc: bool,
}
impl<R: Read> Read for Payload<R> {
    fn read(&mut self, buf: &mut [u8]) -> io::Result<usize> {
        let n = self.reader.read(buf)?;
        if self.crc {
            self.sum = buf[..n]
                .iter()
                .fold(self.sum, |s, &v| s.wrapping_add(v.into()));
        }
        Ok(n)
    }
}

fn hex(bytes: &[u8]) -> Result<u32> {
    ensure!(
        bytes.iter().all(u8::is_ascii_hexdigit),
        "CPIO ヘッダーの数値が無効です"
    );
    Ok(u32::from_str_radix(std::str::from_utf8(bytes)?, 16)?)
}
fn padding(reader: &mut impl Read, size: u64) -> Result<()> {
    let mut pad = [0; 3];
    reader.read_exact(&mut pad[..((4 - size % 4) % 4) as usize])?;
    Ok(())
}

pub(super) fn visit(
    mut reader: impl Read,
    mut visit: impl FnMut(&str, bool, &mut dyn Read) -> Result<()>,
) -> Result<Vec<ArchiveEntry>> {
    let mut result = Vec::new();
    let mut total = 0u64;
    let mut names = 0u64;
    loop {
        let mut header = [0; 110];
        reader
            .read_exact(&mut header)
            .context("CPIO ヘッダーが途切れています")?;
        let crc = &header[..6] == b"070702";
        ensure!(crc || &header[..6] == b"070701", "CPIO ヘッダーが無効です");
        let field = |n: usize| hex(&header[6 + 8 * n..14 + 8 * n]);
        let mode = field(1)? & 0o170000;
        let size = u64::from(field(6)?);
        let name_len = field(11)? as usize;
        ensure!(
            (1..=32768).contains(&name_len),
            "CPIO ファイル名が長すぎます"
        );
        let mut bytes = vec![0; name_len];
        reader.read_exact(&mut bytes)?;
        ensure!(
            bytes.pop() == Some(0) && !bytes.contains(&0),
            "CPIO ファイル名が無効です"
        );
        let name = String::from_utf8(bytes)?;
        padding(&mut reader, 110 + name_len as u64)?;
        if name == "TRAILER!!!" {
            ensure!(size == 0, "CPIO 終端が無効です");
            break;
        }
        ensure!(
            mode == 0o040000 && size == 0 || mode == 0o100000 && field(4)? == 1,
            "リンクまたは特殊ファイルは解凍できません"
        );
        total += size;
        names += name_len as u64;
        ensure!(
            result.len() < 100_000 && total <= 8 << 30 && names <= 32 << 20,
            "CPIO の安全上限を超えました"
        );
        let mut payload = Payload {
            reader: reader.by_ref().take(size),
            sum: 0,
            crc,
        };
        visit(&name, mode == 0o040000, &mut payload)?;
        io::copy(&mut payload, &mut io::sink())?;
        ensure!(
            payload.reader.limit() == 0 && (!crc || payload.sum == field(12)?),
            "CPIO データまたはチェックサムが無効です"
        );
        padding(&mut reader, size)?;
        result.push(ArchiveEntry {
            path: PathBuf::from(name),
            is_dir: mode == 0o040000,
            uncompressed_size: Some(size),
            compressed_size: None,
        });
    }
    Ok(result)
}
