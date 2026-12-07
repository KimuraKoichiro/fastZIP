use std::fs::File;
use std::io::Read;
use std::path::Path;
use std::time::{Duration, Instant};

use anyhow::{Context, Result};
use serde::{Deserialize, Serialize};

const HASH_MMAP_THRESHOLD_BYTES: u64 = 256 * 1024;
const HASH_RAYON_MIN_BYTES: u64 = 4 * 1024 * 1024;
const HASH_STREAM_BUFFER_BYTES: usize = 1024 * 1024;

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum HashAlgorithm {
    Crc32,
    Sha256,
    Blake3,
}

impl HashAlgorithm {
    pub fn label(&self) -> &'static str {
        match self {
            Self::Crc32 => "CRC-32",
            Self::Sha256 => "SHA-256",
            Self::Blake3 => "BLAKE3",
        }
    }

    pub fn all() -> &'static [Self] {
        &[Self::Sha256, Self::Blake3, Self::Crc32]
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

fn format_sha256_hex(digest: &[u8]) -> String {
    digest.iter().map(|b| format!("{:02x}", b)).collect()
}

fn try_mmap_hash_file(file: &File) -> Option<memmap2::Mmap> {
    let len = file.metadata().ok()?.len();
    if len < HASH_MMAP_THRESHOLD_BYTES {
        return None;
    }
    // SAFETY: File is opened read-only and immutable for the duration of hashing.
    unsafe { memmap2::Mmap::map(file).ok() }
}

pub fn file_checksum(path: &Path, algorithm: HashAlgorithm) -> Result<ChecksumResult> {
    let started = Instant::now();
    let mut file = File::open(path).with_context(|| format!("Cannot open: {}", path.display()))?;

    if let Some(mmap) = try_mmap_hash_file(&file) {
        let data = &mmap[..];
        let total_bytes = data.len() as u64;
        let hex_digest = match algorithm {
            HashAlgorithm::Crc32 => format!("{:08x}", crc32fast::hash(data)),
            HashAlgorithm::Sha256 => {
                use sha2::Digest;
                let digest = sha2::Sha256::digest(data);
                format_sha256_hex(&digest)
            }
            HashAlgorithm::Blake3 => {
                let mut hasher = blake3::Hasher::new();
                if total_bytes >= HASH_RAYON_MIN_BYTES {
                    hasher.update_rayon(data);
                } else {
                    hasher.update(data);
                }
                hasher.finalize().to_hex().to_string()
            }
        };
        return Ok(ChecksumResult {
            algorithm,
            hex_digest,
            file_size: total_bytes,
            elapsed: started.elapsed(),
        });
    }

    let mut buffer = vec![0u8; HASH_STREAM_BUFFER_BYTES];
    let mut total_bytes: u64 = 0;

    match algorithm {
        HashAlgorithm::Crc32 => {
            let mut hasher = crc32fast::Hasher::new();
            loop {
                let n = file.read(&mut buffer)?;
                if n == 0 {
                    break;
                }
                hasher.update(&buffer[..n]);
                total_bytes += n as u64;
            }
            Ok(ChecksumResult {
                algorithm,
                hex_digest: format!("{:08x}", hasher.finalize()),
                file_size: total_bytes,
                elapsed: started.elapsed(),
            })
        }
        HashAlgorithm::Sha256 => {
            use sha2::Digest;
            let mut hasher = sha2::Sha256::new();
            loop {
                let n = file.read(&mut buffer)?;
                if n == 0 {
                    break;
                }
                hasher.update(&buffer[..n]);
                total_bytes += n as u64;
            }
            Ok(ChecksumResult {
                algorithm,
                hex_digest: format_sha256_hex(&hasher.finalize()),
                file_size: total_bytes,
                elapsed: started.elapsed(),
            })
        }
        HashAlgorithm::Blake3 => {
            let mut hasher = blake3::Hasher::new();
            loop {
                let n = file.read(&mut buffer)?;
                if n == 0 {
                    break;
                }
                hasher.update(&buffer[..n]);
                total_bytes += n as u64;
            }
            Ok(ChecksumResult {
                algorithm,
                hex_digest: hasher.finalize().to_hex().to_string(),
                file_size: total_bytes,
                elapsed: started.elapsed(),
            })
        }
    }
}

pub fn file_checksums(path: &Path) -> Result<Vec<ChecksumResult>> {
    use sha2::Digest;

    let started = Instant::now();
    let mut file = File::open(path).with_context(|| format!("Cannot open: {}", path.display()))?;

    if let Some(mmap) = try_mmap_hash_file(&file) {
        let data = &mmap[..];
        let total_bytes = data.len() as u64;

        let ((sha_hex, sha_elapsed), (blake_hex, blake_elapsed), (crc_hex, crc_elapsed)) =
            std::thread::scope(|scope| {
                let sha_handle = scope.spawn(|| -> (String, Duration) {
                    let t0 = Instant::now();
                    let digest = sha2::Sha256::digest(data);
                    (format_sha256_hex(&digest), t0.elapsed())
                });
                let crc_handle = scope.spawn(|| -> (String, Duration) {
                    let t0 = Instant::now();
                    let digest = crc32fast::hash(data);
                    (format!("{digest:08x}"), t0.elapsed())
                });

                let b0 = Instant::now();
                let mut b3 = blake3::Hasher::new();
                if total_bytes >= HASH_RAYON_MIN_BYTES {
                    b3.update_rayon(data);
                } else {
                    b3.update(data);
                }
                let blake_res = (b3.finalize().to_hex().to_string(), b0.elapsed());

                let sha_res = sha_handle.join().unwrap_or_else(|_| {
                    let t0 = Instant::now();
                    (format_sha256_hex(&sha2::Sha256::digest(data)), t0.elapsed())
                });
                let crc_res = crc_handle.join().unwrap_or_else(|_| {
                    let t0 = Instant::now();
                    (format!("{:08x}", crc32fast::hash(data)), t0.elapsed())
                });
                (sha_res, blake_res, crc_res)
            });

        return Ok(vec![
            ChecksumResult {
                algorithm: HashAlgorithm::Sha256,
                hex_digest: sha_hex,
                file_size: total_bytes,
                elapsed: sha_elapsed,
            },
            ChecksumResult {
                algorithm: HashAlgorithm::Blake3,
                hex_digest: blake_hex,
                file_size: total_bytes,
                elapsed: blake_elapsed,
            },
            ChecksumResult {
                algorithm: HashAlgorithm::Crc32,
                hex_digest: crc_hex,
                file_size: total_bytes,
                elapsed: crc_elapsed,
            },
        ]);
    }

    let mut buffer = vec![0u8; HASH_STREAM_BUFFER_BYTES];
    let mut total_bytes: u64 = 0;

    let mut sha256 = sha2::Sha256::new();
    let mut blake3 = blake3::Hasher::new();
    let mut crc32 = crc32fast::Hasher::new();

    loop {
        let n = file.read(&mut buffer)?;
        if n == 0 {
            break;
        }
        let chunk = &buffer[..n];
        sha256.update(chunk);
        blake3.update(chunk);
        crc32.update(chunk);
        total_bytes += n as u64;
    }

    let elapsed = started.elapsed();

    Ok(vec![
        ChecksumResult {
            algorithm: HashAlgorithm::Sha256,
            hex_digest: format_sha256_hex(&sha256.finalize()),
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
        assert_eq!(multi.len(), 3);

        for entry in multi {
            let single = file_checksum(&file_path, entry.algorithm).unwrap();
            assert_eq!(entry.hex_digest, single.hex_digest);
            assert_eq!(entry.file_size, single.file_size);
        }

        // Verify mmap + multi-core rayon hashing path (>= 256 KiB) matches consistently
        let big_path = dir.path().join("big_mmap.bin");
        let big_payload: Vec<u8> = (0..(1024 * 1024))
            .map(|i| ((i * 73 + 19) & 0xFF) as u8)
            .collect();
        std::fs::write(&big_path, &big_payload).unwrap();

        let big_multi = file_checksums(&big_path).unwrap();
        assert_eq!(big_multi.len(), 3);
        for entry in big_multi {
            let single = file_checksum(&big_path, entry.algorithm).unwrap();
            assert_eq!(entry.hex_digest, single.hex_digest);
            assert_eq!(entry.file_size, big_payload.len() as u64);
        }
    }
}
