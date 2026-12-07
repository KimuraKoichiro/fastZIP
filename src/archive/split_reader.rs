use std::fs::File;
use std::io::{self, Read, Seek, SeekFrom};
use std::path::PathBuf;

use anyhow::{Context, Result, anyhow, bail};

use super::split_volume_base_path;

#[derive(Debug, Clone)]
struct VolumeSlice {
    path: PathBuf,
    start: u64,
    end: u64,
}

/// Zero-copy `Read + Seek` view over ordered split archive volumes (`*.001`, `*.002`, ...).
///
/// Maps logical byte offsets directly to the underlying volume files without
/// concatenating all parts into a temporary file on disk.
pub(crate) struct SplitVolumeReader {
    volumes: Vec<VolumeSlice>,
    total_len: u64,
    pos: u64,
    active_idx: Option<usize>,
    active_file: Option<File>,
}

impl SplitVolumeReader {
    pub(crate) fn open(volume_paths: Vec<PathBuf>) -> Result<Self> {
        if volume_paths.is_empty() {
            bail!("No split archive volumes were provided");
        }

        let mut volumes = Vec::with_capacity(volume_paths.len());
        let mut cursor = 0u64;

        for (index, path) in volume_paths.into_iter().enumerate() {
            let expected_part = index as u32 + 1;
            let (_, actual_part, _) = split_volume_base_path(&path)
                .ok_or_else(|| anyhow!("Invalid split volume name: {}", path.display()))?;
            if actual_part != expected_part {
                bail!(
                    "Split archive volume set is incomplete. Missing part {:03}.",
                    expected_part
                );
            }

            let len = path
                .metadata()
                .with_context(|| format!("Failed to inspect split volume {}", path.display()))?
                .len();
            let start = cursor;
            let end = cursor
                .checked_add(len)
                .ok_or_else(|| anyhow!("Combined split archive size overflowed u64"))?;
            cursor = end;
            volumes.push(VolumeSlice { path, start, end });
        }

        Ok(Self {
            volumes,
            total_len: cursor,
            pos: 0,
            active_idx: None,
            active_file: None,
        })
    }

    fn locate_volume(&self, pos: u64) -> Option<usize> {
        if pos >= self.total_len {
            return None;
        }
        let idx = self.volumes.partition_point(|slice| slice.end <= pos);
        self.volumes
            .get(idx)
            .filter(|slice| pos >= slice.start && pos < slice.end)
            .map(|_| idx)
    }
}

impl Read for SplitVolumeReader {
    fn read(&mut self, buf: &mut [u8]) -> io::Result<usize> {
        if buf.is_empty() || self.pos >= self.total_len {
            return Ok(0);
        }

        let mut total_read = 0usize;
        while total_read < buf.len() && self.pos < self.total_len {
            let Some(idx) = self.locate_volume(self.pos) else {
                break;
            };
            let slice = &self.volumes[idx];
            let local_offset = self.pos - slice.start;
            let available = (slice.end - self.pos) as usize;
            let to_read = (buf.len() - total_read).min(available);

            if self.active_idx != Some(idx) || self.active_file.is_none() {
                let mut file = File::open(&slice.path)?;
                if local_offset > 0 {
                    file.seek(SeekFrom::Start(local_offset))?;
                }
                self.active_file = Some(file);
                self.active_idx = Some(idx);
            } else if let Some(file) = self.active_file.as_mut() {
                let cur = file.stream_position()?;
                if cur != local_offset {
                    file.seek(SeekFrom::Start(local_offset))?;
                }
            }

            let file = self
                .active_file
                .as_mut()
                .ok_or_else(|| io::Error::other("Missing active split volume handle"))?;
            let n = file.read(&mut buf[total_read..total_read + to_read])?;
            if n == 0 {
                return Err(io::Error::new(
                    io::ErrorKind::UnexpectedEof,
                    format!(
                        "Unexpected EOF reading split volume {}",
                        slice.path.display()
                    ),
                ));
            }
            total_read += n;
            self.pos += n as u64;
        }

        Ok(total_read)
    }
}

impl Seek for SplitVolumeReader {
    fn seek(&mut self, style: SeekFrom) -> io::Result<u64> {
        let new_pos: i128 = match style {
            SeekFrom::Start(offset) => offset as i128,
            SeekFrom::End(delta) => self.total_len as i128 + delta as i128,
            SeekFrom::Current(delta) => self.pos as i128 + delta as i128,
        };
        if new_pos < 0 {
            return Err(io::Error::new(
                io::ErrorKind::InvalidInput,
                "Cannot seek before the beginning of split archive volumes",
            ));
        }
        self.pos = u64::try_from(new_pos)
            .map_err(|_| io::Error::new(io::ErrorKind::InvalidInput, "Split seek overflow"))?;
        Ok(self.pos)
    }
}

#[cfg(test)]
mod tests {
    use std::fs;
    use tempfile::tempdir;

    use super::*;

    #[test]
    fn reads_and_seeks_across_split_volumes_zero_copy() {
        let dir = tempdir().unwrap();
        let p1 = dir.path().join("demo.zip.001");
        let p2 = dir.path().join("demo.zip.002");
        let p3 = dir.path().join("demo.zip.003");
        fs::write(&p1, b"ABCDEFG").unwrap();
        fs::write(&p2, b"HIJKLM").unwrap();
        fs::write(&p3, b"NOPQRST").unwrap();

        let mut reader = SplitVolumeReader::open(vec![p1, p2, p3]).unwrap();
        let mut all = Vec::new();
        reader.read_to_end(&mut all).unwrap();
        assert_eq!(&all, b"ABCDEFGHIJKLMNOPQRST");

        reader.seek(SeekFrom::Start(5)).unwrap();
        let mut cross = [0u8; 6];
        reader.read_exact(&mut cross).unwrap();
        assert_eq!(&cross, b"FGHIJK");

        reader.seek(SeekFrom::End(-4)).unwrap();
        let mut tail = [0u8; 4];
        reader.read_exact(&mut tail).unwrap();
        assert_eq!(&tail, b"QRST");
    }
}
