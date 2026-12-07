use std::fs::File;
use std::io::Read;
use std::path::Path;
use std::time::Instant;

use anyhow::{Context, Result};
use serde::{Deserialize, Serialize};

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

pub fn file_checksum(path: &Path, algorithm: HashAlgorithm) -> Result<ChecksumResult> {
    let started = Instant::now();
    let mut file = File::open(path).with_context(|| format!("Cannot open: {}", path.display()))?;
    let mut buffer = [0u8; 65536];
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
            let digest = hasher.finalize();
            let hex = digest
                .iter()
                .map(|b| format!("{:02x}", b))
                .collect::<String>();
            Ok(ChecksumResult {
                algorithm,
                hex_digest: hex,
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
    let mut buffer = vec![0u8; 128 * 1024];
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
    let sha_hex = sha256
        .finalize()
        .iter()
        .map(|b| format!("{:02x}", b))
        .collect::<String>();

    Ok(vec![
        ChecksumResult {
            algorithm: HashAlgorithm::Sha256,
            hex_digest: sha_hex,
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
    }
}
