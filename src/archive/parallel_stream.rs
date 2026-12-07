use std::collections::{BTreeMap, VecDeque};
use std::io::{self, Write};
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::{Arc, Condvar, Mutex, mpsc};
use std::thread::{self, JoinHandle};

use bzip2::Compression as BzCompression;
use bzip2::write::BzEncoder;
use crc32fast::Hasher as Crc32Hasher;
use flate2::{Compress, Compression, FlushCompress, Status as FlateStatus};
use rayon::prelude::*;

const GZIP_CHUNK_BYTES: usize = 2 * 1024 * 1024;
const GZIP_DICT_BYTES: usize = 32 * 1024;
const GZIP_SCRATCH_BYTES: usize = 256 * 1024;
const BZIP2_BLOCK_BYTES: usize = 900 * 1024;

struct GzipChunkJob {
    index: usize,
    data: Vec<u8>,
    dict: Option<Vec<u8>>,
    is_last: bool,
}

struct GzipChunkResult {
    index: usize,
    compressed: Vec<u8>,
    crc: Crc32Hasher,
    raw_len: usize,
    recycled_data: Vec<u8>,
}

struct SharedGzipQueue {
    jobs: VecDeque<GzipChunkJob>,
    closed: bool,
}

/// Multi-threaded RFC 1952 single-member GZIP writer (`pigz`-style).
///
/// Splits the stream into independent-output deflate blocks synced at byte boundaries
/// while carrying a trailing 32 KiB preset dictionary between adjacent chunks to
/// preserve compression ratio across threads.
pub(crate) struct ParallelGzipWriter<W: Write> {
    inner: Option<W>,
    worker_count: usize,
    max_inflight: usize,
    inflight_count: usize,
    next_submit_index: usize,
    next_write_index: usize,
    pending_outputs: BTreeMap<usize, GzipChunkResult>,
    pending_full_chunk: Option<Vec<u8>>,
    prev_tail: Option<Vec<u8>>,
    active_buf: Vec<u8>,
    total_in: u64,
    combined_crc: Crc32Hasher,
    header_written: bool,
    finished: bool,
    first_error: Option<io::Error>,

    queue: Arc<(Mutex<SharedGzipQueue>, Condvar)>,
    cancel: Arc<AtomicBool>,
    result_rx: mpsc::Receiver<io::Result<GzipChunkResult>>,
    recycled_buffers: Vec<Vec<u8>>,
    workers: Vec<JoinHandle<()>>,
}

impl<W: Write> ParallelGzipWriter<W> {
    pub(crate) fn new(writer: W, level: u32, threads: usize) -> io::Result<Self> {
        let worker_count = threads.clamp(1, 32);
        let max_inflight = worker_count.saturating_mul(2).max(2);
        let level = level.clamp(1, 9);

        let queue = Arc::new((
            Mutex::new(SharedGzipQueue {
                jobs: VecDeque::new(),
                closed: false,
            }),
            Condvar::new(),
        ));
        let cancel = Arc::new(AtomicBool::new(false));
        let (result_tx, result_rx) = mpsc::channel();
        let mut workers = Vec::with_capacity(worker_count);

        for _ in 0..worker_count {
            let queue = Arc::clone(&queue);
            let cancel = Arc::clone(&cancel);
            let result_tx = result_tx.clone();
            workers.push(thread::spawn(move || {
                gzip_worker_loop(queue, cancel, result_tx, level);
            }));
        }

        let mut writer_obj = Self {
            inner: Some(writer),
            worker_count,
            max_inflight,
            inflight_count: 0,
            next_submit_index: 0,
            next_write_index: 0,
            pending_outputs: BTreeMap::new(),
            pending_full_chunk: None,
            prev_tail: None,
            active_buf: Vec::with_capacity(GZIP_CHUNK_BYTES),
            total_in: 0,
            combined_crc: Crc32Hasher::new(),
            header_written: false,
            finished: false,
            first_error: None,
            queue,
            cancel,
            result_rx,
            recycled_buffers: Vec::new(),
            workers,
        };
        writer_obj.write_header()?;
        Ok(writer_obj)
    }

    fn write_header(&mut self) -> io::Result<()> {
        if !self.header_written {
            const HEADER: [u8; 10] = [0x1f, 0x8b, 8, 0, 0, 0, 0, 0, 0, 0xff];
            self.inner_mut()?.write_all(&HEADER)?;
            self.header_written = true;
        }
        Ok(())
    }

    fn inner_mut(&mut self) -> io::Result<&mut W> {
        self.inner
            .as_mut()
            .ok_or_else(|| io::Error::other("ParallelGzipWriter already consumed"))
    }

    fn take_chunk_buffer(&mut self) -> Vec<u8> {
        if let Some(mut buf) = self.recycled_buffers.pop() {
            buf.clear();
            buf
        } else {
            Vec::with_capacity(GZIP_CHUNK_BYTES)
        }
    }

    fn drain_ready_results(&mut self) -> io::Result<()> {
        while let Ok(res) = self.result_rx.try_recv() {
            self.handle_worker_result(res)?;
        }
        self.flush_ordered_outputs()
    }

    fn wait_for_one_result(&mut self) -> io::Result<()> {
        let res = self
            .result_rx
            .recv()
            .map_err(|_| io::Error::other("Parallel GZIP worker channel closed unexpectedly"))?;
        self.handle_worker_result(res)?;
        while let Ok(res) = self.result_rx.try_recv() {
            self.handle_worker_result(res)?;
        }
        self.flush_ordered_outputs()
    }

    fn handle_worker_result(&mut self, res: io::Result<GzipChunkResult>) -> io::Result<()> {
        self.inflight_count = self.inflight_count.saturating_sub(1);
        match res {
            Ok(chunk) => {
                self.pending_outputs.insert(chunk.index, chunk);
                Ok(())
            }
            Err(err) => {
                self.cancel.store(true, Ordering::Relaxed);
                if self.first_error.is_none() {
                    self.first_error = Some(io::Error::new(err.kind(), err.to_string()));
                }
                Err(err)
            }
        }
    }

    fn flush_ordered_outputs(&mut self) -> io::Result<()> {
        while let Some(mut chunk) = self.pending_outputs.remove(&self.next_write_index) {
            if !chunk.compressed.is_empty() {
                self.inner_mut()?.write_all(&chunk.compressed)?;
            }
            self.combined_crc.combine(&chunk.crc);
            self.total_in = self.total_in.wrapping_add(chunk.raw_len as u64);
            if self.recycled_buffers.len() < self.worker_count.saturating_mul(2) {
                chunk.recycled_data.clear();
                self.recycled_buffers.push(chunk.recycled_data);
            }
            self.next_write_index += 1;
        }
        Ok(())
    }

    fn submit_chunk(&mut self, data: Vec<u8>, is_last: bool) -> io::Result<()> {
        if let Some(err) = self.first_error.take() {
            return Err(err);
        }

        self.drain_ready_results()?;
        while self.inflight_count >= self.max_inflight {
            self.wait_for_one_result()?;
        }

        let next_tail = if !is_last && !data.is_empty() {
            let start = data.len().saturating_sub(GZIP_DICT_BYTES);
            Some(data[start..].to_vec())
        } else {
            None
        };
        let dict = self.prev_tail.take();
        self.prev_tail = next_tail;

        let index = self.next_submit_index;
        self.next_submit_index += 1;
        self.inflight_count += 1;

        let (lock, cvar) = &*self.queue;
        {
            let mut guard = lock
                .lock()
                .map_err(|_| io::Error::other("Parallel GZIP queue lock poisoned"))?;
            guard.jobs.push_back(GzipChunkJob {
                index,
                data,
                dict,
                is_last,
            });
        }
        cvar.notify_one();
        Ok(())
    }

    fn shutdown_workers(&mut self) {
        self.cancel.store(true, Ordering::Relaxed);
        let (lock, cvar) = &*self.queue;
        if let Ok(mut guard) = lock.lock() {
            guard.closed = true;
            cvar.notify_all();
        }
        for handle in self.workers.drain(..) {
            let _ = handle.join();
        }
    }

    pub(crate) fn finish(mut self) -> io::Result<W> {
        self.finished = true;

        if let Some(err) = self.first_error.take() {
            self.shutdown_workers();
            return Err(err);
        }

        let res = (|| -> io::Result<()> {
            self.write_header()?;
            let tail_buf = std::mem::take(&mut self.active_buf);
            if let Some(pending) = self.pending_full_chunk.take() {
                if !tail_buf.is_empty() {
                    self.submit_chunk(pending, false)?;
                    self.submit_chunk(tail_buf, true)?;
                } else {
                    self.submit_chunk(pending, true)?;
                }
            } else {
                self.submit_chunk(tail_buf, true)?;
            }

            {
                let (lock, cvar) = &*self.queue;
                let mut guard = lock
                    .lock()
                    .map_err(|_| io::Error::other("Parallel GZIP queue lock poisoned"))?;
                guard.closed = true;
                cvar.notify_all();
            }

            while self.inflight_count > 0 {
                self.wait_for_one_result()?;
            }
            self.flush_ordered_outputs()?;

            if let Some(err) = self.first_error.take() {
                return Err(err);
            }

            let crc_val = self.combined_crc.clone().finalize();
            let isize_val = (self.total_in & 0xffff_ffff) as u32;
            let mut trailer = [0u8; 8];
            trailer[..4].copy_from_slice(&crc_val.to_le_bytes());
            trailer[4..8].copy_from_slice(&isize_val.to_le_bytes());
            let writer = self.inner_mut()?;
            writer.write_all(&trailer)?;
            writer.flush()?;
            Ok(())
        })();

        for handle in self.workers.drain(..) {
            let _ = handle.join();
        }

        res?;
        self.inner
            .take()
            .ok_or_else(|| io::Error::other("Missing inner writer after GZIP finish"))
    }
}

impl<W: Write> Drop for ParallelGzipWriter<W> {
    fn drop(&mut self) {
        if !self.finished && !self.workers.is_empty() {
            self.shutdown_workers();
        }
    }
}

impl<W: Write> Write for ParallelGzipWriter<W> {
    fn write(&mut self, mut buf: &[u8]) -> io::Result<usize> {
        let written = buf.len();
        while !buf.is_empty() {
            let space = GZIP_CHUNK_BYTES - self.active_buf.len();
            if space == 0 {
                if let Some(prev) = self.pending_full_chunk.take() {
                    self.submit_chunk(prev, false)?;
                }
                let next_buf = self.take_chunk_buffer();
                let filled = std::mem::replace(&mut self.active_buf, next_buf);
                self.pending_full_chunk = Some(filled);
                continue;
            }

            let to_copy = buf.len().min(space);
            self.active_buf.extend_from_slice(&buf[..to_copy]);
            buf = &buf[to_copy..];
        }
        Ok(written)
    }

    fn flush(&mut self) -> io::Result<()> {
        self.drain_ready_results()?;
        self.inner_mut()?.flush()
    }
}

fn gzip_worker_loop(
    queue: Arc<(Mutex<SharedGzipQueue>, Condvar)>,
    cancel: Arc<AtomicBool>,
    result_tx: mpsc::Sender<io::Result<GzipChunkResult>>,
    level: u32,
) {
    let mut compressor = Compress::new(Compression::new(level), false);
    let mut scratch = vec![0u8; GZIP_SCRATCH_BYTES];

    loop {
        if cancel.load(Ordering::Relaxed) {
            break;
        }

        let job = {
            let (lock, cvar) = &*queue;
            let Ok(mut guard) = lock.lock() else {
                break;
            };
            while guard.jobs.is_empty() && !guard.closed && !cancel.load(Ordering::Relaxed) {
                guard = match cvar.wait(guard) {
                    Ok(g) => g,
                    Err(_) => return,
                };
            }
            if cancel.load(Ordering::Relaxed) {
                break;
            }
            match guard.jobs.pop_front() {
                Some(job) => job,
                None if guard.closed => break,
                None => continue,
            }
        };

        let result = deflate_gzip_chunk(job, &mut compressor, &mut scratch);
        let is_err = result.is_err();
        if result_tx.send(result).is_err() || is_err {
            break;
        }
    }
}

fn deflate_gzip_chunk(
    job: GzipChunkJob,
    compressor: &mut Compress,
    scratch: &mut [u8],
) -> io::Result<GzipChunkResult> {
    compressor.reset();
    if let Some(dict) = job.dict.as_deref()
        && !dict.is_empty()
    {
        compressor.set_dictionary(dict).map_err(io::Error::other)?;
    }

    let raw_len = job.data.len();
    let mut crc = Crc32Hasher::new();
    crc.update(&job.data);

    let mut compressed = Vec::with_capacity(raw_len / 2 + 128);
    let mut offset = 0usize;
    let final_flush = if job.is_last {
        FlushCompress::Finish
    } else {
        FlushCompress::Sync
    };

    loop {
        let before_in = compressor.total_in();
        let before_out = compressor.total_out();
        let flush = if offset >= job.data.len() {
            final_flush
        } else {
            FlushCompress::None
        };
        let status = compressor
            .compress(&job.data[offset..], scratch, flush)
            .map_err(io::Error::other)?;
        let consumed = (compressor.total_in() - before_in) as usize;
        let produced = (compressor.total_out() - before_out) as usize;
        offset += consumed;
        if produced > 0 {
            compressed.extend_from_slice(&scratch[..produced]);
        }

        if offset >= job.data.len() {
            match flush {
                FlushCompress::Finish if status == FlateStatus::StreamEnd => break,
                FlushCompress::Sync
                    if produced < scratch.len() || status == FlateStatus::BufError =>
                {
                    break;
                }
                _ => {}
            }
        }

        if consumed == 0 && produced == 0 {
            return Err(io::Error::other("Parallel GZIP compressor stalled"));
        }
    }

    Ok(GzipChunkResult {
        index: job.index,
        compressed,
        crc,
        raw_len,
        recycled_data: job.data,
    })
}

/// Multi-threaded multi-stream BZip2 writer (`pbzip2`-style).
///
/// Emits concatenated standard `.bz2` member streams, decodable by `MultiBzDecoder`
/// and standard external bzip2 utilities while scaling across CPU cores.
pub(crate) struct ParallelBzip2Writer<W: Write> {
    inner: Option<W>,
    level: u32,
    threads: usize,
    block_buf: Vec<u8>,
    batch: Vec<Vec<u8>>,
    total_in: u64,
}

impl<W: Write> ParallelBzip2Writer<W> {
    pub(crate) fn new(writer: W, level: u32, threads: usize) -> Self {
        Self {
            inner: Some(writer),
            level: level.clamp(1, 9),
            threads: threads.clamp(1, 32),
            block_buf: Vec::with_capacity(BZIP2_BLOCK_BYTES),
            batch: Vec::new(),
            total_in: 0,
        }
    }

    fn flush_batch(&mut self) -> io::Result<()> {
        if self.batch.is_empty() {
            return Ok(());
        }
        let blocks = std::mem::take(&mut self.batch);
        let level = self.level;
        let compressed_blocks: Vec<io::Result<Vec<u8>>> = blocks
            .into_par_iter()
            .map(|block| {
                let mut encoder = BzEncoder::new(Vec::new(), BzCompression::new(level));
                encoder.write_all(&block)?;
                encoder.finish()
            })
            .collect();

        let writer = self
            .inner
            .as_mut()
            .ok_or_else(|| io::Error::other("ParallelBzip2Writer already finished"))?;
        for res in compressed_blocks {
            let bytes = res?;
            writer.write_all(&bytes)?;
        }
        Ok(())
    }

    pub(crate) fn finish(mut self) -> io::Result<W> {
        if !self.block_buf.is_empty() || (self.total_in == 0 && self.batch.is_empty()) {
            let tail = std::mem::take(&mut self.block_buf);
            self.batch.push(tail);
        }
        self.flush_batch()?;
        let mut writer = self
            .inner
            .take()
            .ok_or_else(|| io::Error::other("ParallelBzip2Writer already finished"))?;
        writer.flush()?;
        Ok(writer)
    }
}

impl<W: Write> Write for ParallelBzip2Writer<W> {
    fn write(&mut self, mut buf: &[u8]) -> io::Result<usize> {
        let written = buf.len();
        self.total_in = self.total_in.wrapping_add(written as u64);

        while !buf.is_empty() {
            let space = BZIP2_BLOCK_BYTES - self.block_buf.len();
            if space == 0 {
                let full =
                    std::mem::replace(&mut self.block_buf, Vec::with_capacity(BZIP2_BLOCK_BYTES));
                self.batch.push(full);
                if self.batch.len() >= self.threads {
                    self.flush_batch()?;
                }
                continue;
            }
            let take = buf.len().min(space);
            self.block_buf.extend_from_slice(&buf[..take]);
            buf = &buf[take..];
        }
        Ok(written)
    }

    fn flush(&mut self) -> io::Result<()> {
        self.flush_batch()?;
        if let Some(writer) = self.inner.as_mut() {
            writer.flush()?;
        }
        Ok(())
    }
}

#[cfg(test)]
mod tests {
    use std::io::Read;

    use bzip2::read::MultiBzDecoder;
    use flate2::read::{GzDecoder, MultiGzDecoder};

    use super::*;

    #[test]
    fn parallel_gzip_roundtrips_with_strict_single_member_decoder() {
        for size in [0usize, 137, 6 * 1024 * 1024 + 321] {
            let payload: Vec<u8> = (0..size)
                .map(|i| b"fastzip-parallel-gzip-stream\n"[i % 29])
                .collect();
            let mut writer = ParallelGzipWriter::new(Vec::new(), 6, 4).unwrap();
            for chunk in payload.chunks(77_777) {
                writer.write_all(chunk).unwrap();
            }
            let compressed = writer.finish().unwrap();

            let mut decoded_single = Vec::new();
            GzDecoder::new(&compressed[..])
                .read_to_end(&mut decoded_single)
                .unwrap();
            assert_eq!(decoded_single, payload);

            let mut decoded_multi = Vec::new();
            MultiGzDecoder::new(&compressed[..])
                .read_to_end(&mut decoded_multi)
                .unwrap();
            assert_eq!(decoded_multi, payload);
        }
    }

    #[test]
    fn parallel_bzip2_roundtrips_with_multi_stream_decoder() {
        for size in [0usize, 256, 3 * 1024 * 1024 + 513] {
            let payload: Vec<u8> = (0..size)
                .map(|i| b"fastzip-parallel-bzip2-payload\n"[i % 31])
                .collect();
            let mut writer = ParallelBzip2Writer::new(Vec::new(), 6, 4);
            writer.write_all(&payload).unwrap();
            let compressed = writer.finish().unwrap();

            let mut decoded = Vec::new();
            MultiBzDecoder::new(&compressed[..])
                .read_to_end(&mut decoded)
                .unwrap();
            assert_eq!(decoded, payload);
        }
    }
}
