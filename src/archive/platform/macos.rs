use std::ffi::CString;
use std::fs::{File, OpenOptions};
use std::io;
use std::mem::size_of;
use std::os::fd::AsRawFd;
use std::os::unix::fs::FileExt;
use std::path::Path;
use std::ptr;

const MACOS_F_NOCACHE_MIN_BYTES: u64 = 256 * 1024 * 1024;
const QOS_CLASS_USER_INITIATED: libc::c_uint = 0x19;

unsafe extern "C" {
    fn pthread_set_qos_class_self_np(
        qos_class: libc::c_uint,
        relative_priority: libc::c_int,
    ) -> libc::c_int;
}

pub(crate) fn detect_performance_cpus(logical_fallback: usize) -> usize {
    let Ok(name) = CString::new("hw.perflevel0.logicalcpu") else {
        return logical_fallback;
    };
    let mut val: libc::c_int = 0;
    let mut size = size_of::<libc::c_int>();
    let rc = unsafe {
        libc::sysctlbyname(
            name.as_ptr(),
            (&raw mut val).cast::<libc::c_void>(),
            &raw mut size,
            ptr::null_mut(),
            0,
        )
    };
    if rc == 0 && val > 0 {
        val as usize
    } else {
        logical_fallback
    }
}

pub(crate) fn configure_worker_thread() {
    unsafe {
        let _ = pthread_set_qos_class_self_np(QOS_CLASS_USER_INITIATED, 0);
    }
}

pub(crate) fn open_file_sequential(path: &Path) -> io::Result<File> {
    let file = File::open(path)?;
    // Best-effort hint for APFS/HFS+ aggressive read-ahead.
    unsafe {
        let _ = libc::fcntl(file.as_raw_fd(), libc::F_RDAHEAD, 1 as libc::c_int);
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
        let _ = libc::madvise(ptr, len, libc::MADV_SEQUENTIAL);
    }
}

pub(crate) fn preallocate_file(file: &File, expected_size: u64) {
    if expected_size >= 1024 * 1024
        && let Ok(len) = libc::off_t::try_from(expected_size)
    {
        let mut store = libc::fstore_t {
            fst_flags: libc::F_ALLOCATECONTIG | libc::F_ALLOCATEALL,
            fst_posmode: libc::F_PEOFPOSMODE,
            fst_offset: 0,
            fst_length: len,
            fst_bytesalloc: 0,
        };
        unsafe {
            if libc::fcntl(file.as_raw_fd(), libc::F_PREALLOCATE, &mut store) == -1 {
                store.fst_flags = libc::F_ALLOCATEALL;
                let _ = libc::fcntl(file.as_raw_fd(), libc::F_PREALLOCATE, &mut store);
            }
        }
    }
}

pub(crate) fn preallocate_and_set_len(file: &File, total_size: u64) -> io::Result<()> {
    preallocate_file(file, total_size);
    file.set_len(total_size)?;
    if total_size >= MACOS_F_NOCACHE_MIN_BYTES {
        unsafe {
            let _ = libc::fcntl(file.as_raw_fd(), libc::F_NOCACHE, 1 as libc::c_int);
        }
    }
    Ok(())
}

pub(crate) fn create_output_file(path: &Path, expected_size: u64) -> io::Result<File> {
    let file = OpenOptions::new()
        .write(true)
        .create(true)
        .truncate(true)
        .open(path)?;
    preallocate_file(&file, expected_size);
    if expected_size >= MACOS_F_NOCACHE_MIN_BYTES {
        unsafe {
            let _ = libc::fcntl(file.as_raw_fd(), libc::F_NOCACHE, 1 as libc::c_int);
        }
    }
    Ok(file)
}

pub(crate) fn write_all_at(file: &File, offset: u64, data: &[u8]) -> io::Result<()> {
    file.write_all_at(data, offset)
}
