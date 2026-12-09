use std::collections::HashMap;
use std::ffi::CString;
use std::fs::{File, OpenOptions};
use std::io;
use std::os::fd::{AsRawFd, FromRawFd, OwnedFd};
use std::os::unix::ffi::OsStrExt;
use std::os::unix::fs::FileExt;
use std::path::{Path, PathBuf};

const LARGE_MMAP_BYTES: usize = 4 * 1024 * 1024;
const DIR_FD_CACHE_CAP: usize = 128;

pub(crate) fn open_file_sequential(path: &Path) -> io::Result<File> {
    let file = File::open(path)?;
    // Best-effort hint for kernel sequential read-ahead (works on glibc & musl).
    unsafe {
        let _ = libc::posix_fadvise(file.as_raw_fd(), 0, 0, libc::POSIX_FADV_SEQUENTIAL);
    }
    Ok(file)
}

pub(crate) fn advise_mmap_sequential(mmap: &memmap2::Mmap) {
    let ptr = mmap.as_ptr() as *mut libc::c_void;
    let len = mmap.len();
    if ptr.is_null() || len == 0 {
        return;
    }
    unsafe {
        let _ = libc::madvise(ptr, len, libc::MADV_SEQUENTIAL | libc::MADV_WILLNEED);
        if len >= LARGE_MMAP_BYTES {
            let _ = libc::madvise(ptr, len, libc::MADV_HUGEPAGE);
        }
    }
}

pub(crate) fn preallocate_file(file: &File, expected_size: u64) {
    if expected_size >= 1024 * 1024
        && let Ok(len) = libc::off_t::try_from(expected_size)
    {
        // FALLOC_FL_KEEP_SIZE reserves physical extents without altering logical EOF.
        unsafe {
            let _ = libc::fallocate(file.as_raw_fd(), libc::FALLOC_FL_KEEP_SIZE, 0, len);
        }
    }
}

pub(crate) fn preallocate_and_set_len(file: &File, total_size: u64) -> io::Result<()> {
    preallocate_file(file, total_size);
    file.set_len(total_size)
}

pub(crate) fn create_output_file(path: &Path, expected_size: u64) -> io::Result<File> {
    let file = OpenOptions::new()
        .write(true)
        .create(true)
        .truncate(true)
        .open(path)?;
    preallocate_file(&file, expected_size);
    Ok(file)
}

pub(crate) fn write_all_at(file: &File, offset: u64, data: &[u8]) -> io::Result<()> {
    file.write_all_at(data, offset)
}

pub(crate) fn advise_dontneed_range(file: &File, offset: u64, len: u64) {
    if len == 0 {
        return;
    }
    let Ok(off) = libc::off_t::try_from(offset) else {
        return;
    };
    let Ok(adv_len) = libc::off_t::try_from(len) else {
        return;
    };
    unsafe {
        let _ = libc::posix_fadvise(file.as_raw_fd(), off, adv_len, libc::POSIX_FADV_DONTNEED);
    }
}

pub(crate) fn copy_file_range_exact(
    src: &File,
    src_offset: u64,
    dst: &File,
    dst_offset: u64,
    len: u64,
) -> io::Result<bool> {
    if len == 0 {
        return Ok(true);
    }
    let mut off_in = i64::try_from(src_offset).map_err(|_| {
        io::Error::new(
            io::ErrorKind::InvalidInput,
            "copy_file_range source offset overflow",
        )
    })?;
    let mut off_out = i64::try_from(dst_offset).map_err(|_| {
        io::Error::new(
            io::ErrorKind::InvalidInput,
            "copy_file_range dest offset overflow",
        )
    })?;
    let mut remaining = len;
    let mut first_call = true;

    while remaining > 0 {
        let chunk = usize::try_from(remaining).unwrap_or(usize::MAX / 2);
        let copied = unsafe {
            libc::syscall(
                libc::SYS_copy_file_range,
                src.as_raw_fd(),
                &raw mut off_in,
                dst.as_raw_fd(),
                &raw mut off_out,
                chunk,
                0u32,
            )
        };
        if copied < 0 {
            let err = io::Error::last_os_error();
            if err.kind() == io::ErrorKind::Interrupted {
                continue;
            }
            if first_call
                && matches!(
                    err.raw_os_error(),
                    Some(
                        libc::ENOSYS
                            | libc::EXDEV
                            | libc::EINVAL
                            | libc::EOPNOTSUPP
                            | libc::EISDIR
                            | libc::EPERM
                    )
                )
            {
                return Ok(false);
            }
            return Err(err);
        }
        if copied == 0 {
            if first_call {
                return Ok(false);
            }
            return Err(io::Error::new(
                io::ErrorKind::UnexpectedEof,
                "copy_file_range reached EOF prematurely",
            ));
        }
        first_call = false;
        remaining -= copied as u64;
    }

    Ok(true)
}

pub(crate) struct DirFdCache {
    dirs: HashMap<PathBuf, OwnedFd>,
}

impl DirFdCache {
    pub(crate) fn new() -> Self {
        Self {
            dirs: HashMap::with_capacity(DIR_FD_CACHE_CAP),
        }
    }

    fn get_or_open_dir(&mut self, parent: &Path) -> Option<libc::c_int> {
        if let Some(fd) = self.dirs.get(parent) {
            return Some(fd.as_raw_fd());
        }
        let dir_cstr = CString::new(parent.as_os_str().as_bytes()).ok()?;
        let raw_fd = unsafe {
            libc::open(
                dir_cstr.as_ptr(),
                libc::O_RDONLY | libc::O_DIRECTORY | libc::O_CLOEXEC,
            )
        };
        if raw_fd < 0 {
            return None;
        }
        if self.dirs.len() >= DIR_FD_CACHE_CAP {
            let mut removed = 0usize;
            let half = DIR_FD_CACHE_CAP / 2;
            self.dirs.retain(|_, _| {
                if removed < half {
                    removed += 1;
                    false
                } else {
                    true
                }
            });
        }
        let owned = unsafe { OwnedFd::from_raw_fd(raw_fd) };
        let fd_val = owned.as_raw_fd();
        self.dirs.insert(parent.to_path_buf(), owned);
        Some(fd_val)
    }

    pub(crate) fn create_file(&mut self, path: &Path, expected_size: u64) -> io::Result<File> {
        if let (Some(parent), Some(file_name)) = (path.parent(), path.file_name())
            && !parent.as_os_str().is_empty()
            && let Ok(name_cstr) = CString::new(file_name.as_bytes())
            && let Some(dir_fd) = self.get_or_open_dir(parent)
        {
            let raw_fd = loop {
                let fd = unsafe {
                    libc::openat(
                        dir_fd,
                        name_cstr.as_ptr(),
                        libc::O_WRONLY | libc::O_CREAT | libc::O_TRUNC | libc::O_CLOEXEC,
                        0o644 as libc::mode_t,
                    )
                };
                if fd >= 0 {
                    break fd;
                }
                let err = io::Error::last_os_error();
                if err.kind() == io::ErrorKind::Interrupted {
                    continue;
                }
                if err.raw_os_error() == Some(libc::EMFILE) {
                    self.dirs.clear();
                    return create_output_file(path, expected_size);
                }
                break -1;
            };
            if raw_fd >= 0 {
                let file = unsafe { File::from_raw_fd(raw_fd) };
                preallocate_file(&file, expected_size);
                return Ok(file);
            }
        }

        create_output_file(path, expected_size)
    }
}
