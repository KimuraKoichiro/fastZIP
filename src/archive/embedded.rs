//! Seekable, length-limited view of an embedded FastZIP payload.
use std::fs::File;
use std::io::{self, Read, Seek, SeekFrom};

pub(crate) struct EmbeddedFile {
    file: File,
    start: u64,
    len: u64,
    pos: u64,
}
impl EmbeddedFile {
    pub(super) fn from_footer(mut file: File) -> io::Result<Option<Self>> {
        let len = file.metadata()?.len();
        if len < 22 {
            return Ok(None);
        }
        file.seek(SeekFrom::End(-20))?;
        let mut footer = [0; 20];
        file.read_exact(&mut footer)?;
        if &footer[..8] != b"FSTZPSFX" {
            return Ok(None);
        }
        let size = u64::from_le_bytes(footer[12..].try_into().unwrap());
        let start = (len - 20)
            .checked_sub(size)
            .filter(|&n| n >= 2 && size > 0)
            .ok_or_else(|| io::Error::other("SFX ペイロード長が無効です"))?;
        file.seek(SeekFrom::Start(start))?;
        Ok(Some(Self {
            file,
            start,
            len: size,
            pos: 0,
        }))
    }
}
impl Read for EmbeddedFile {
    fn read(&mut self, buf: &mut [u8]) -> io::Result<usize> {
        let n = self.len.saturating_sub(self.pos).min(buf.len() as u64) as usize;
        let n = self.file.read(&mut buf[..n])?;
        self.pos += n as u64;
        Ok(n)
    }
}
impl Seek for EmbeddedFile {
    fn seek(&mut self, offset: SeekFrom) -> io::Result<u64> {
        let pos = match offset {
            SeekFrom::Start(v) => Some(v),
            SeekFrom::Current(v) => self.pos.checked_add_signed(v),
            SeekFrom::End(v) => self.len.checked_add_signed(v),
        }
        .ok_or_else(|| io::Error::other("SFX オフセットが無効です"))?;
        let absolute = self
            .start
            .checked_add(pos)
            .ok_or_else(|| io::Error::other("SFX オフセットが大きすぎます"))?;
        self.file.seek(SeekFrom::Start(absolute))?;
        self.pos = pos;
        Ok(pos)
    }
}
