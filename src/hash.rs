use std::fs::File;
use std::io::{self, Read};
use std::path::Path;
use std::sync::mpsc;
use std::time::Instant;

use anyhow::{Context, Result};
use serde::{Deserialize, Serialize};
use sha2::Digest;

const HASH_SMALL_BUFFER_BYTES: usize = 256 * 1024;
const HASH_PIPE_SEQ_CHUNK_BYTES: usize = 512 * 1024;
const HASH_PIPE_BLAKE3_CHUNK_BYTES: usize = 4 * 1024 * 1024;
const HASH_PIPE_MULTI_CHUNK_BYTES: usize = 2 * 1024 * 1024;
const HASH_PIPELINE_MIN_BYTES: u64 = 2 * 1024 * 1024;
const HASH_BLAKE3_RAYON_MIN_CHUNK: usize = 256 * 1024;

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum HashAlgorithm {
    Crc32,
    Md5,
    Sha1,
    Sha512,
    Sha256,
    Blake3,
}

impl HashAlgorithm {
    pub fn label(&self) -> &'static str {
        match self {
            Self::Crc32 => "CRC-32",
            Self::Sha256 => "SHA-256",
            Self::Md5 => "MD5",
            Self::Sha1 => "SHA-1",
            Self::Sha512 => "SHA-512",
            Self::Blake3 => "BLAKE3",
        }
    }

    pub fn all() -> &'static [Self] {
        &[
            Self::Sha256,
            Self::Blake3,
            Self::Crc32,
            Self::Sha512,
            Self::Md5,
            Self::Sha1,
        ]
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ChecksumResult {
    pub algorithm: HashAlgorithm,
    pub hex_digest: String,
    pub file_size: u64,
    #[serde(with = "crate::serde_helpers::serde_duration")]
    pub elapsed: std::time::Duration,
}

fn digest_hex(digest: &[u8]) -> String {
    digest.iter().map(|b| format!("{:02x}", b)).collect()
}

fn read_chunk_full(file: &mut File, buf: &mut [u8]) -> io::Result<usize> {
    let mut filled = 0usize;
    while filled < buf.len() {
        match file.read(&mut buf[filled..]) {
            Ok(0) => break,
            Ok(n) => filled += n,
            Err(err) if err.kind() == io::ErrorKind::Interrupted => continue,
            Err(err) => return Err(err),
        }
    }
    Ok(filled)
}

fn run_pipelined_chunks(
    file: &mut File,
    chunk_bytes: usize,
    mut on_chunk: impl FnMut(&[u8]),
) -> io::Result<u64> {
    let (data_tx, data_rx) = mpsc::sync_channel::<io::Result<(Vec<u8>, usize)>>(2);
    let (recycle_tx, recycle_rx) = mpsc::sync_channel::<Vec<u8>>(3);
    for _ in 0..3 {
        let _ = recycle_tx.send(vec![0u8; chunk_bytes]);
    }

    let mut total_bytes: u64 = 0;
    let read_res: io::Result<()> = std::thread::scope(|scope| {
        let reader_handle = scope.spawn(move || {
            while let Ok(mut buf) = recycle_rx.recv() {
                match read_chunk_full(file, &mut buf) {
                    Ok(0) => break,
                    Ok(n) => {
                        if data_tx.send(Ok((buf, n))).is_err() {
                            break;
                        }
                    }
                    Err(err) => {
                        let _ = data_tx.send(Err(err));
                        break;
                    }
                }
            }
        });

        while let Ok(item) = data_rx.recv() {
            match item {
                Ok((buf, n)) => {
                    on_chunk(&buf[..n]);
                    total_bytes = total_bytes.saturating_add(n as u64);
                    // Reader drops recycle_rx upon EOF while buffers may remain queued in data_rx.
                    let _ = recycle_tx.send(buf);
                }
                Err(err) => {
                    drop(recycle_tx);
                    drop(data_rx);
                    let _ = reader_handle.join();
                    return Err(err);
                }
            }
        }

        drop(recycle_tx);
        let _ = reader_handle.join();
        Ok(())
    });

    read_res?;
    Ok(total_bytes)
}

fn feed_hash(
    file: &mut File,
    file_len: u64,
    chunk_size: usize,
    mut update: impl FnMut(&[u8]),
) -> io::Result<u64> {
    if file_len >= HASH_PIPELINE_MIN_BYTES {
        return run_pipelined_chunks(file, chunk_size, update);
    }
    let mut buffer = vec![0; HASH_SMALL_BUFFER_BYTES];
    let mut total = 0;
    loop {
        let n = file.read(&mut buffer)?;
        if n == 0 {
            return Ok(total);
        }
        update(&buffer[..n]);
        total += n as u64;
    }
}

fn digest<D: Digest>(file: &mut File, len: u64) -> io::Result<(String, u64)> {
    let mut hasher = D::new();
    let total = feed_hash(file, len, HASH_PIPE_SEQ_CHUNK_BYTES, |bytes| {
        hasher.update(bytes)
    })?;
    Ok((digest_hex(&hasher.finalize()), total))
}

pub fn file_checksum(path: &Path, algorithm: HashAlgorithm) -> Result<ChecksumResult> {
    let started = Instant::now();
    let mut file = crate::archive::native::open_file_sequential(path)
        .with_context(|| format!("Cannot open: {}", path.display()))?;
    let len = file.metadata()?.len();
    let (hex_digest, file_size) = match algorithm {
        HashAlgorithm::Sha256 => digest::<sha2::Sha256>(&mut file, len)?,
        HashAlgorithm::Sha512 => digest::<sha2::Sha512>(&mut file, len)?,
        HashAlgorithm::Md5 => digest::<md5::Md5>(&mut file, len)?,
        HashAlgorithm::Sha1 => digest::<sha1::Sha1>(&mut file, len)?,
        HashAlgorithm::Crc32 => {
            let mut hash = crc32fast::Hasher::new();
            let total = feed_hash(&mut file, len, HASH_PIPE_SEQ_CHUNK_BYTES, |data| {
                hash.update(data)
            })?;
            (format!("{:08x}", hash.finalize()), total)
        }
        HashAlgorithm::Blake3 => {
            let mut hash = blake3::Hasher::new();
            let total = feed_hash(&mut file, len, HASH_PIPE_BLAKE3_CHUNK_BYTES, |data| {
                if data.len() >= HASH_BLAKE3_RAYON_MIN_CHUNK {
                    hash.update_rayon(data);
                } else {
                    hash.update(data);
                }
            })?;
            (hash.finalize().to_hex().to_string(), total)
        }
    };
    Ok(ChecksumResult {
        algorithm,
        hex_digest,
        file_size,
        elapsed: started.elapsed(),
    })
}

pub fn file_checksums(path: &Path) -> Result<Vec<ChecksumResult>> {
    let started = Instant::now();
    let mut file = crate::archive::native::open_file_sequential(path)
        .with_context(|| format!("Cannot open: {}", path.display()))?;
    let file_len = file.metadata().map(|meta| meta.len()).unwrap_or(0);

    let mut sha256 = sha2::Sha256::new();
    let mut blake3 = blake3::Hasher::new();
    let mut crc32 = crc32fast::Hasher::new();

    let mut sha512 = sha2::Sha512::new();
    let mut sha1 = sha1::Sha1::new();
    let mut md5 = md5::Md5::new();
    let total_bytes = feed_hash(&mut file, file_len, HASH_PIPE_MULTI_CHUNK_BYTES, |chunk| {
        if chunk.len() >= HASH_BLAKE3_RAYON_MIN_CHUNK {
            rayon::join(
                || {
                    sha256.update(chunk);
                    sha512.update(chunk);
                },
                || {
                    rayon::join(
                        || {
                            crc32.update(chunk);
                            sha1.update(chunk);
                            md5.update(chunk);
                        },
                        || {
                            blake3.update_rayon(chunk);
                        },
                    );
                },
            );
        } else {
            sha256.update(chunk);
            sha512.update(chunk);
            crc32.update(chunk);
            sha1.update(chunk);
            md5.update(chunk);
            blake3.update(chunk);
        }
    })?;

    let elapsed = started.elapsed();

    Ok(vec![
        ChecksumResult {
            algorithm: HashAlgorithm::Sha256,
            hex_digest: digest_hex(&sha256.finalize()),
            file_size: total_bytes,
            elapsed,
        },
        ChecksumResult {
            algorithm: HashAlgorithm::Blake3,
            hex_digest: blake3.finalize().to_hex().to_string(),
            file_size: total_bytes,
            elapsed,
        },
        ChecksumResult {
            algorithm: HashAlgorithm::Crc32,
            hex_digest: format!("{:08x}", crc32.finalize()),
            file_size: total_bytes,
            elapsed,
        },
        ChecksumResult {
            algorithm: HashAlgorithm::Sha512,
            hex_digest: digest_hex(&sha512.finalize()),
            file_size: total_bytes,
            elapsed,
        },
        ChecksumResult {
            algorithm: HashAlgorithm::Md5,
            hex_digest: digest_hex(&md5.finalize()),
            file_size: total_bytes,
            elapsed,
        },
        ChecksumResult {
            algorithm: HashAlgorithm::Sha1,
            hex_digest: digest_hex(&sha1.finalize()),
            file_size: total_bytes,
            elapsed,
        },
    ])
}

#[cfg(test)]
mod tests {
    use super::*;
    use tempfile::tempdir;

    #[test]
    fn single_pass_checksums_match_individual_calls() {
        let dir = tempdir().unwrap();
        let file_path = dir.path().join("sample.bin");
        std::fs::write(
            &file_path,
            b"FastZIP single-pass hashing test payload 0123456789",
        )
        .unwrap();

        let multi = file_checksums(&file_path).unwrap();
        assert_eq!(multi.len(), 6);

        for entry in multi {
            let single = file_checksum(&file_path, entry.algorithm).unwrap();
            assert_eq!(entry.hex_digest, single.hex_digest);
            assert_eq!(entry.file_size, single.file_size);
        }

        // Verify pipelined sequential hashing path (>= HASH_PIPELINE_MIN_BYTES) matches consistently
        let big_path = dir.path().join("big_pipelined.bin");
        let big_payload: Vec<u8> = (0..(4 * 1024 * 1024))
            .map(|i| ((i * 73 + 19) & 0xFF) as u8)
            .collect();
        std::fs::write(&big_path, &big_payload).unwrap();

        let big_multi = file_checksums(&big_path).unwrap();
        assert_eq!(big_multi.len(), 6);
        for entry in &big_multi {
            let single = file_checksum(&big_path, entry.algorithm).unwrap();
            assert_eq!(entry.hex_digest, single.hex_digest);
            assert_eq!(entry.file_size, big_payload.len() as u64);
            assert_eq!(single.file_size, big_payload.len() as u64);
        }
        assert_eq!(
            big_multi[0].hex_digest,
            "866213f530ea2c9a982972d26b78d60a1a5702a7c0534ecc89b5a3cf3ce24391"
        );
    }
}
