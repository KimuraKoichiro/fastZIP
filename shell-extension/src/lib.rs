#![cfg(windows)]
use std::ffi::{OsString, c_void};
use std::io::Write;
use std::os::windows::{ffi::OsStringExt, process::CommandExt};
use std::path::PathBuf;
use std::process::{Command, Stdio};
use std::sync::atomic::{AtomicUsize, Ordering};
use windows::Win32::{
    Foundation::*,
    Globalization::GetUserDefaultUILanguage,
    System::{Com::*, LibraryLoader::*},
    UI::Shell::*,
};
use windows::core::*;

const HERE: GUID = GUID::from_u128(0x08e1636f_d9bf_4985_aa15_36b8ac0341ea);
const FOLDER: GUID = GUID::from_u128(0x4ccc44f3_a578_4563_ae4b_8fbc16bac184);
static ACTIVE: AtomicUsize = AtomicUsize::new(0);

fn sibling(name: &str) -> Result<PathBuf> {
    unsafe {
        let mut module = HMODULE::default();
        GetModuleHandleExW(
            GET_MODULE_HANDLE_EX_FLAG_FROM_ADDRESS | GET_MODULE_HANDLE_EX_FLAG_UNCHANGED_REFCOUNT,
            PCWSTR(DllGetClassObject as *const () as *const u16),
            &mut module,
        )?;
        let mut text = vec![0; 32768];
        let n = GetModuleFileNameW(Some(module), &mut text) as usize;
        if n == 0 || n >= text.len() {
            return Err(Error::from_win32());
        }
        Ok(PathBuf::from(OsString::from_wide(&text[..n])).with_file_name(name))
    }
}

#[implement(IExplorerCommand)]
struct Verb(GUID);
impl Drop for Verb {
    fn drop(&mut self) {
        ACTIVE.fetch_sub(1, Ordering::SeqCst);
    }
}
impl IExplorerCommand_Impl for Verb_Impl {
    fn GetTitle(&self, _: Ref<IShellItemArray>) -> Result<PWSTR> {
        let ja = unsafe { GetUserDefaultUILanguage() } & 0x3ff == 0x11;
        let label = match (self.0 == HERE, ja) {
            (true, true) => "自動判別してここに解凍",
            (false, true) => "自動判別してフォルダに解凍",
            (true, false) => "Auto-detect and extract here",
            (false, false) => "Auto-detect and extract to folder",
        };
        unsafe { SHStrDupW(&HSTRING::from(label)) }
    }
    fn GetIcon(&self, _: Ref<IShellItemArray>) -> Result<PWSTR> {
        let file = sibling(if self.0 == HERE {
            "extract-here.ico"
        } else {
            "extract-folder.ico"
        })?;
        unsafe { SHStrDupW(&HSTRING::from(file.as_os_str())) }
    }
    fn GetToolTip(&self, _: Ref<IShellItemArray>) -> Result<PWSTR> {
        Err(E_NOTIMPL.into())
    }
    fn GetCanonicalName(&self) -> Result<GUID> {
        Ok(self.0)
    }
    fn GetState(&self, items: Ref<IShellItemArray>, _: BOOL) -> Result<u32> {
        Ok(if items.is_null() {
            ECS_HIDDEN
        } else {
            ECS_ENABLED
        }
        .0 as u32)
    }
    fn GetFlags(&self) -> Result<u32> {
        Ok(0)
    }
    fn EnumSubCommands(&self) -> Result<IEnumExplorerCommand> {
        Err(E_NOTIMPL.into())
    }
    fn Invoke(&self, items: Ref<IShellItemArray>, _: Ref<IBindCtx>) -> Result<()> {
        let items = items.ok()?;
        let count = unsafe { items.GetCount()? };
        if count == 0 || count > 100_000 {
            return Err(E_INVALIDARG.into());
        }
        let mut packet = count.to_le_bytes().to_vec();
        for i in 0..count {
            let path = unsafe { items.GetItemAt(i)?.GetDisplayName(SIGDN_FILESYSPATH)? };
            let units = unsafe { path.as_wide() };
            let valid = units.len() <= 32767 && packet.len() + 4 + units.len() * 2 <= 64 << 20;
            if valid {
                packet.extend_from_slice(&(units.len() as u32).to_le_bytes());
                for u in units {
                    packet.extend_from_slice(&u.to_le_bytes());
                }
            }
            unsafe { CoTaskMemFree(Some(path.0.cast())) };
            if !valid {
                return Err(E_INVALIDARG.into());
            }
        }
        let mut child = Command::new(sibling("fastzip-cli.exe")?)
            .args([
                "shell-worker",
                if self.0 == HERE { "here" } else { "folder" },
            ])
            .creation_flags(0x08000000)
            .stdin(Stdio::piped())
            .stdout(Stdio::null())
            .stderr(Stdio::null())
            .spawn()?;
        child.stdin.take().ok_or(E_FAIL)?.write_all(&packet)?;
        Ok(())
    }
}

#[implement(IClassFactory)]
struct Factory(GUID);
impl Drop for Factory {
    fn drop(&mut self) {
        ACTIVE.fetch_sub(1, Ordering::SeqCst);
    }
}
impl IClassFactory_Impl for Factory_Impl {
    fn CreateInstance(
        &self,
        outer: Ref<IUnknown>,
        iid: *const GUID,
        out: *mut *mut c_void,
    ) -> Result<()> {
        if out.is_null() || iid.is_null() {
            return Err(E_POINTER.into());
        }
        unsafe {
            *out = std::ptr::null_mut();
        }
        if !outer.is_null() {
            return Err(CLASS_E_NOAGGREGATION.into());
        }
        ACTIVE.fetch_add(1, Ordering::SeqCst);
        let verb: IExplorerCommand = Verb(self.0).into();
        unsafe { verb.query(iid, out).ok() }
    }
    fn LockServer(&self, lock: BOOL) -> Result<()> {
        if lock.as_bool() {
            ACTIVE.fetch_add(1, Ordering::SeqCst);
        } else {
            ACTIVE.fetch_sub(1, Ordering::SeqCst);
        }
        Ok(())
    }
}

#[unsafe(no_mangle)]
unsafe extern "system" fn DllGetClassObject(
    class: *const GUID,
    iid: *const GUID,
    out: *mut *mut c_void,
) -> HRESULT {
    if class.is_null() || iid.is_null() || out.is_null() {
        return E_POINTER;
    }
    unsafe {
        *out = std::ptr::null_mut();
    }
    let class = unsafe { *class };
    if class != HERE && class != FOLDER {
        return CLASS_E_CLASSNOTAVAILABLE;
    }
    ACTIVE.fetch_add(1, Ordering::SeqCst);
    let factory: IClassFactory = Factory(class).into();
    unsafe { factory.query(iid, out) }
}
#[unsafe(no_mangle)]
extern "system" fn DllCanUnloadNow() -> HRESULT {
    if ACTIVE.load(Ordering::SeqCst) == 0 {
        S_OK
    } else {
        S_FALSE
    }
}
