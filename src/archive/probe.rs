//! Content probing used after the user opens or extracts a file.
use super::{ArchiveFormat, open_archive_input_reader};
use anyhow::{Context, Result, bail};
use std::io::{Read, Seek, SeekFrom};
use std::path::Path;

pub(super) fn decoder<'a>(
    format: ArchiveFormat,
    reader: impl Read + 'a,
) -> Result<Box<dyn Read + 'a>> {
    use ArchiveFormat::*;
    Ok(match format {
        Gz | TarGz => Box::new(flate2::read::MultiGzDecoder::new(reader)),
        Bz2 | TarBz2 => Box::new(bzip2::read::MultiBzDecoder::new(reader)),
        Xz | TarXz => Box::new(lzma_turbo::xz::XzReader::with_options(
            reader,
            lzma_turbo::xz::XzOptions::default().with_memory_limit(128 << 20),
        )),
        Zst | TarZst => {
            let mut decoder = zstd::stream::Decoder::new(reader)?;
            decoder.window_log_max(27)?;
            Box::new(decoder)
        }
        Lz4 | TarLz4 => Box::new(lz4_flex::frame::FrameDecoder::new(reader)),
        _ => bail!("ストリーム形式ではありません"),
    })
}

fn tar_header(bytes: &[u8]) -> bool {
    if bytes.len() < 512 || bytes[0] == 0 {
        return false;
    }
    let header = tar::Header::from_byte_slice(&bytes[..512]);
    let sum: u32 = bytes[..148]
        .iter()
        .chain(&bytes[156..512])
        .map(|&v| u32::from(v))
        .sum();
    header.cksum().ok() == Some(sum + 8 * 32) && header.size().is_ok()
}

pub fn detect(path: &Path) -> Result<ArchiveFormat> {
    use ArchiveFormat::*;
    let (mut reader, _) = open_archive_input_reader(path)?;
    let mut head = Vec::with_capacity(512);
    reader.by_ref().take(512).read_to_end(&mut head)?;
    let outer = match head.as_slice() {
        [0x50, 0x4b, 3, 4, ..] | [0x50, 0x4b, 5, 6, ..] => return Ok(Zip),
        [0x37, 0x7a, 0xbc, 0xaf, 0x27, 0x1c, ..] => return Ok(SevenZip),
        [0x52, 0x61, 0x72, 0x21, 0x1a, 0x07, 0, ..]
        | [0x52, 0x61, 0x72, 0x21, 0x1a, 0x07, 1, 0, ..] => return Ok(Rar),
        [b'M', b'S', b'W', b'I', b'M', 0, 0, 0, ..] => return Ok(Wim),
        [0x1f, 0x8b, 8, ..] => (Gz, TarGz),
        [b'B', b'Z', b'h', b'1'..=b'9', ..] => (Bz2, TarBz2),
        [0xfd, b'7', b'z', b'X', b'Z', 0, ..] => (Xz, TarXz),
        [0x28, 0xb5, 0x2f, 0xfd, ..] => (Zst, TarZst),
        [0x04, 0x22, 0x4d, 0x18, ..] => (Lz4, TarLz4),
        bytes
            if bytes.len() >= 110
                && matches!(&bytes[..6], b"070701" | b"070702")
                && bytes[6..110].iter().all(u8::is_ascii_hexdigit) =>
        {
            return Ok(Cpio);
        }
        bytes if tar_header(bytes) => return Ok(Tar),
        _ => {
            reader.seek(SeekFrom::Start(32768))?;
            let mut descriptor = [0u8; 7];
            if reader.read_exact(&mut descriptor).is_ok() && &descriptor[1..7] == b"CD001\x01" {
                return Ok(Iso);
            }
            bail!("圧縮形式を判別できません: {}", path.display());
        }
    };
    reader.rewind()?;
    let mut prefix = Vec::with_capacity(512);
    decoder(outer.0, reader.take(4 << 20))?
        .take(512)
        .read_to_end(&mut prefix)
        .context("圧縮ストリームの先頭を読み取れません")?;
    Ok(if tar_header(&prefix) {
        outer.1
    } else {
        outer.0
    })
}
