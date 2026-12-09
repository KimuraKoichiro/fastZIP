use std::cell::RefCell;
#[cfg(not(unix))]
use std::fs::OpenOptions;
use std::io::{self, Cursor, Read};
use std::path::Path;

use crc32fast::hash as crc32;
use lzma_turbo::xz::{XzReader, stream_table, vli};
#[cfg(not(unix))]
use memmap2::MmapMut;
use rayon::prelude::*;

use super::super::platform;
#[cfg(unix)]
use super::super::platform::ParallelFileSink;

const XZ_STREAM_HEADER_SIZE: usize = 12;
const XZ_FOOTER_MAGIC: [u8; 2] = *b"YZ";
const XZ_MMAP_MAX_BLOCK_UNCOMP_BYTES: u64 = 256 * 1024 * 1024;
const XZ_TEST_SCRATCH_BYTES: usize = 64 * 1024;

#[derive(Clone, Copy)]
struct XzMmapBlock {
    header_bytes: [u8; XZ_STREAM_HEADER_SIZE],
    stream_flags: [u8; 2],
    file_offset: usize,
    padded_size: usize,
    unpadded_size: u64,
    #[cfg_attr(not(unix), allow(dead_code))]
    uncompressed_offset: u64,
    uncompressed_size: u64,
}

struct ParsedXzMmap {
    blocks: Vec<XzMmapBlock>,
    total_uncomp: u64,
}

fn parse_xz_mmap_blocks(slice: &[u8]) -> Option<ParsedXzMmap> {
    let streams = stream_table(&mut Cursor::new(slice), u64::MAX).ok()?;
    let mut blocks = Vec::new();
    let mut base_uncomp = 0u64;

    for s in streams {
        let stream_off = usize::try_from(s.stream_offset).ok()?;
        let header_slice = slice.get(stream_off..stream_off + XZ_STREAM_HEADER_SIZE)?;
        let header_bytes: [u8; XZ_STREAM_HEADER_SIZE] = header_slice.try_into().ok()?;
        let stream_flags = s.header.flags.raw;
        let stream_uncomp = s.index.uncompressed_size()?;
        let stream_blocks = s.index.blocks(s.stream_offset)?;

        for b in stream_blocks {
            if b.record.uncompressed_size > XZ_MMAP_MAX_BLOCK_UNCOMP_BYTES {
                return None;
            }
            let file_offset = usize::try_from(b.file_offset).ok()?;
            let padded_size = usize::try_from(b.record.padded_size()?).ok()?;
            let end = file_offset.checked_add(padded_size)?;
            if end > slice.len() {
                return None;
            }
            let uncompressed_offset = base_uncomp.checked_add(b.uncompressed_offset)?;
            blocks.push(XzMmapBlock {
                header_bytes,
                stream_flags,
                file_offset,
                padded_size,
                unpadded_size: b.record.unpadded_size,
                uncompressed_offset,
                uncompressed_size: b.record.uncompressed_size,
            });
        }

        base_uncomp = base_uncomp.checked_add(stream_uncomp)?;
    }

    if blocks.len() < 2 || base_uncomp == 0 {
        return None;
    }

    Some(ParsedXzMmap {
        blocks,
        total_uncomp: base_uncomp,
    })
}

fn build_single_block_index_and_footer(block: &XzMmapBlock) -> ([u8; 40], usize) {
    let mut buf = [0u8; 40];
    buf[0] = 0x00; // Index indicator
    buf[1] = 0x01; // Number of records = 1
    let mut pos = 2usize;
    pos += vli::encode(block.unpadded_size, &mut buf[pos..pos + vli::VLI_MAX_BYTES]);
    pos += vli::encode(
        block.uncompressed_size,
        &mut buf[pos..pos + vli::VLI_MAX_BYTES],
    );

    // Pad Index body so total Index length (body + 4-byte CRC32) is a multiple of 4 bytes.
    while !pos.is_multiple_of(4) {
        buf[pos] = 0;
        pos += 1;
    }
    let idx_crc = crc32(&buf[..pos]);
    buf[pos..pos + 4].copy_from_slice(&idx_crc.to_le_bytes());
    let index_len = pos + 4;
    let backward_size = ((index_len as u32) / 4) - 1;

    let mut fpos = index_len;
    buf[fpos + 4..fpos + 8].copy_from_slice(&backward_size.to_le_bytes());
    buf[fpos + 8..fpos + 10].copy_from_slice(&block.stream_flags);
    buf[fpos + 10..fpos + 12].copy_from_slice(&XZ_FOOTER_MAGIC);
    let footer_crc = crc32(&buf[fpos + 4..fpos + 10]);
    buf[fpos..fpos + 4].copy_from_slice(&footer_crc.to_le_bytes());
    fpos += 12;

    (buf, fpos)
}

pub(crate) fn try_extract_xz_mmap_parallel(
    mmap: &[u8],
    destination: &Path,
    should_cancel: &mut impl FnMut() -> bool,
) -> Option<io::Result<u64>> {
    let parsed = parse_xz_mmap_blocks(mmap)?;
    let total_usize = usize::try_from(parsed.total_uncomp).ok()?;
    if parsed.total_uncomp > isize::MAX as u64 {
        return None;
    }
    if should_cancel() {
        return Some(Err(io::Error::new(
            io::ErrorKind::Interrupted,
            "Operation canceled",
        )));
    }

    #[cfg(unix)]
    {
        let _ = total_usize;
        let sink = match ParallelFileSink::open(destination, parsed.total_uncomp) {
            Ok(s) => s,
            Err(_) => return None,
        };

        let decode_res: io::Result<()> = parsed.blocks.par_iter().try_for_each(|block| {
            platform::configure_worker_thread();
            let expected = usize::try_from(block.uncompressed_size)
                .map_err(|_| io::Error::new(io::ErrorKind::InvalidData, "XZ block too large"))?;
            let block_slice = &mmap[block.file_offset..block.file_offset + block.padded_size];
            let (tail_buf, tail_len) = build_single_block_index_and_footer(block);

            let stream_reader = Cursor::new(block.header_bytes)
                .chain(Cursor::new(block_slice))
                .chain(Cursor::new(&tail_buf[..tail_len]));
            let mut decoder = XzReader::new(stream_reader);

            thread_local! {
                static XZ_BLOCK_BUF: RefCell<Vec<u8>> = const { RefCell::new(Vec::new()) };
            }
            XZ_BLOCK_BUF.with(|cell| -> io::Result<()> {
                let mut out = cell.borrow_mut();
                out.clear();
                if out.capacity() < expected {
                    out.reserve(expected);
                }
                let written = decoder.read_to_end(&mut out)?;
                if written != expected {
                    return Err(io::Error::new(
                        io::ErrorKind::InvalidData,
                        format!(
                            "XZ block decompressed size mismatch: expected {expected}, got {written}"
                        ),
                    ));
                }
                sink.write_chunk(block.uncompressed_offset, &out[..written])
            })
        });

        drop(sink);

        if let Err(err) = decode_res {
            let _ = std::fs::remove_file(destination);
            return Some(Err(err));
        }
        if should_cancel() {
            let _ = std::fs::remove_file(destination);
            return Some(Err(io::Error::new(
                io::ErrorKind::Interrupted,
                "Operation canceled",
            )));
        }

        Some(Ok(parsed.total_uncomp))
    }

    #[cfg(not(unix))]
    {
        let out_file = match OpenOptions::new()
            .read(true)
            .write(true)
            .create(true)
            .truncate(true)
            .open(platform::normalize_fs_path(destination).as_ref())
        {
            Ok(f) => f,
            Err(_) => return None,
        };
        if platform::preallocate_and_set_len(&out_file, parsed.total_uncomp).is_err() {
            drop(out_file);
            let _ = std::fs::remove_file(destination);
            return None;
        }
        let mut out_mmap = match unsafe { MmapMut::map_mut(&out_file) } {
            Ok(m) => m,
            Err(_) => {
                drop(out_file);
                let _ = std::fs::remove_file(destination);
                return None;
            }
        };

        let mut work: Vec<(XzMmapBlock, &mut [u8])> = Vec::with_capacity(parsed.blocks.len());
        let mut rest = &mut out_mmap[..total_usize];
        for &block in &parsed.blocks {
            let len = usize::try_from(block.uncompressed_size).ok()?;
            let (chunk, next) = rest.split_at_mut(len);
            work.push((block, chunk));
            rest = next;
        }

        let decode_res: io::Result<()> = work.into_par_iter().try_for_each(|(block, dst)| {
            platform::configure_worker_thread();
            let block_slice = &mmap[block.file_offset..block.file_offset + block.padded_size];
            let (tail_buf, tail_len) = build_single_block_index_and_footer(&block);
            let stream_reader = Cursor::new(block.header_bytes)
                .chain(Cursor::new(block_slice))
                .chain(Cursor::new(&tail_buf[..tail_len]));
            let mut decoder = XzReader::new(stream_reader);

            let mut pos = 0usize;
            while pos < dst.len() {
                let n = decoder.read(&mut dst[pos..])?;
                if n == 0 {
                    break;
                }
                pos += n;
            }
            if pos != dst.len() {
                return Err(io::Error::new(
                    io::ErrorKind::InvalidData,
                    format!(
                        "XZ block decompressed size mismatch: expected {}, got {pos}",
                        dst.len()
                    ),
                ));
            }
            let mut extra = [0u8; 1];
            if decoder.read(&mut extra)? != 0 {
                return Err(io::Error::new(
                    io::ErrorKind::InvalidData,
                    "XZ block uncompressed size exceeded declared size",
                ));
            }
            Ok(())
        });

        drop(out_mmap);
        drop(out_file);

        if let Err(err) = decode_res {
            let _ = std::fs::remove_file(destination);
            return Some(Err(err));
        }
        if should_cancel() {
            let _ = std::fs::remove_file(destination);
            return Some(Err(io::Error::new(
                io::ErrorKind::Interrupted,
                "Operation canceled",
            )));
        }

        Some(Ok(parsed.total_uncomp))
    }
}

pub(crate) fn try_test_xz_mmap_parallel(mmap: &[u8]) -> Option<io::Result<u64>> {
    let parsed = parse_xz_mmap_blocks(mmap)?;
    let total_res: io::Result<u64> = parsed
        .blocks
        .par_iter()
        .map(|block| -> io::Result<u64> {
            platform::configure_worker_thread();
            let block_slice = &mmap[block.file_offset..block.file_offset + block.padded_size];
            let (tail_buf, tail_len) = build_single_block_index_and_footer(block);
            let stream_reader = Cursor::new(block.header_bytes)
                .chain(Cursor::new(block_slice))
                .chain(Cursor::new(&tail_buf[..tail_len]));
            let mut decoder = XzReader::new(stream_reader);

            thread_local! {
                static XZ_TEST_SCRATCH: RefCell<Vec<u8>> = const { RefCell::new(Vec::new()) };
            }
            XZ_TEST_SCRATCH.with(|cell| {
                let mut scratch = cell.borrow_mut();
                if scratch.len() != XZ_TEST_SCRATCH_BYTES {
                    scratch.resize(XZ_TEST_SCRATCH_BYTES, 0);
                }
                let mut total = 0u64;
                loop {
                    let n = decoder.read(&mut scratch)?;
                    if n == 0 {
                        break;
                    }
                    total += n as u64;
                }
                if total != block.uncompressed_size {
                    return Err(io::Error::new(
                        io::ErrorKind::InvalidData,
                        format!(
                            "XZ block verified size mismatch: expected {}, got {total}",
                            block.uncompressed_size
                        ),
                    ));
                }
                Ok(total)
            })
        })
        .try_reduce(|| 0u64, |a, b| Ok(a + b));

    Some(total_res)
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::io::Write;
    use tempfile::tempdir;

    fn make_multiblock_xz(payload: &[u8], block_size: u64) -> Vec<u8> {
        let props = lzma_turbo::LzmaEncProps::new()
            .with_level(3)
            .with_dict_size(256 * 1024);
        let mut out = Vec::new();
        {
            let mut writer = lzma_turbo::XzWriter::new(&mut out, &props).unwrap();
            writer.set_block_size(block_size);
            writer.set_threads(2);
            writer.write_all(payload).unwrap();
            writer.finish().unwrap();
        }
        out
    }

    #[test]
    fn parallel_xz_extract_and_test_multiblock_and_multistream() {
        let dir = tempdir().unwrap();
        let mut payload = Vec::with_capacity(6 * 1024 * 1024);
        for i in 0..(6 * 1024 * 1024usize) {
            payload.push(((i * 29 + (i >> 9) ^ (i >> 13)) & 0xFF) as u8);
        }

        let xz_multi_block = make_multiblock_xz(&payload, 1024 * 1024);
        assert!(parse_xz_mmap_blocks(&xz_multi_block).unwrap().blocks.len() >= 2);

        let dest = dir.path().join("xz_par_out.bin");
        let extracted = try_extract_xz_mmap_parallel(&xz_multi_block, &dest, &mut || false)
            .unwrap()
            .unwrap();
        assert_eq!(extracted, payload.len() as u64);
        assert_eq!(std::fs::read(&dest).unwrap(), payload);
        assert_eq!(
            try_test_xz_mmap_parallel(&xz_multi_block).unwrap().unwrap(),
            payload.len() as u64
        );

        // Concatenated multi-stream XZ
        let s1 = make_multiblock_xz(&payload[..2 * 1024 * 1024], 512 * 1024);
        let s2 = make_multiblock_xz(&payload[2 * 1024 * 1024..], 1024 * 1024);
        let mut multi_stream = s1;
        multi_stream.extend_from_slice(&s2);
        let dest2 = dir.path().join("xz_ms_out.bin");
        let extracted2 = try_extract_xz_mmap_parallel(&multi_stream, &dest2, &mut || false)
            .unwrap()
            .unwrap();
        assert_eq!(extracted2, payload.len() as u64);
        assert_eq!(std::fs::read(&dest2).unwrap(), payload);
        assert_eq!(
            try_test_xz_mmap_parallel(&multi_stream).unwrap().unwrap(),
            payload.len() as u64
        );

        // Bit-flip corruption must fail test & extract cleanly.
        let mut corrupt = xz_multi_block.clone();
        let mid = corrupt.len() / 2;
        corrupt[mid] ^= 0x55;
        assert!(try_test_xz_mmap_parallel(&corrupt).unwrap().is_err());

        // Cancel returns Interrupted.
        let dest_cancel = dir.path().join("xz_cancel.bin");
        let cancel_res = try_extract_xz_mmap_parallel(&xz_multi_block, &dest_cancel, &mut || true)
            .unwrap()
            .unwrap_err();
        assert_eq!(cancel_res.kind(), io::ErrorKind::Interrupted);
    }
}
