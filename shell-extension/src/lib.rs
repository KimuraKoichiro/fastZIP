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

const ROOT: GUID = GUID::from_u128(0x18c48034_ef6e_4d00_bb58_f6e8a8f7321b);
const DIR_ROOT: GUID = GUID::from_u128(0x35302fb9_3b77_4338_8275_1d8c50d96db3);
const OPEN: GUID = GUID::from_u128(0x109181c2_2239_45a7_8d05_aaff213028ba);
const ZIP: GUID = GUID::from_u128(0xd78d617b_4b9b_4fb7_ae82_c565f947d657);
const SEVEN: GUID = GUID::from_u128(0x618cdd72_75cf_4864_9a50_186b1a6819df);
const FILE_COMMANDS: &[GUID] = &[HERE, FOLDER, OPEN, ZIP, SEVEN];
const DIR_COMMANDS: &[GUID] = &[ZIP, SEVEN];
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
        let labels = if self.0 == HERE {
            ("自動判別してここに解凍", "Auto-detect and extract here")
        } else if self.0 == FOLDER {
            (
                "自動判別してフォルダに解凍",
                "Auto-detect and extract to folder",
            )
        } else if self.0 == OPEN {
            ("アーカイブとして開く", "Open as archive")
        } else if self.0 == ZIP {
            ("ZIPに圧縮", "Compress to ZIP")
        } else if self.0 == SEVEN {
            ("7zに圧縮", "Compress to 7z")
        } else {
            ("FastZIP", "FastZIP")
        };
        let label = if ja { labels.0 } else { labels.1 };
        unsafe { SHStrDupW(&HSTRING::from(label)) }
    }
    fn GetIcon(&self, _: Ref<IShellItemArray>) -> Result<PWSTR> {
        let file = sibling(if self.0 == HERE {
            "extract-here.ico"
        } else if self.0 == FOLDER {
            "extract-folder.ico"
        } else {
            "fastzip.ico"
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
        Ok(if self.0 == ROOT || self.0 == DIR_ROOT {
            ECF_HASSUBCOMMANDS.0 as u32
        } else {
            0
        })
    }
    fn EnumSubCommands(&self) -> Result<IEnumExplorerCommand> {
        let commands = if self.0 == ROOT {
            FILE_COMMANDS
        } else if self.0 == DIR_ROOT {
            DIR_COMMANDS
        } else {
            return Err(E_NOTIMPL.into());
        };
        Ok(CommandEnum::at(commands, 0))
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
                if self.0 == HERE {
                    "here"
                } else if self.0 == FOLDER {
                    "folder"
                } else if self.0 == OPEN {
                    "open"
                } else if self.0 == ZIP {
                    "zip"
                } else if self.0 == SEVEN {
                    "7z"
                } else {
                    return Err(E_NOTIMPL.into());
                },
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

#[implement(IEnumExplorerCommand)]
struct CommandEnum {
    commands: &'static [GUID],
    index: std::cell::Cell<usize>,
}
impl CommandEnum {
    fn at(commands: &'static [GUID], index: usize) -> IEnumExplorerCommand {
        ACTIVE.fetch_add(1, Ordering::SeqCst);
        Self {
            commands,
            index: index.into(),
        }
        .into()
    }
}
impl Drop for CommandEnum {
    fn drop(&mut self) {
        ACTIVE.fetch_sub(1, Ordering::SeqCst);
    }
}
impl IEnumExplorerCommand_Impl for CommandEnum_Impl {
    fn Next(&self, count: u32, out: *mut Option<IExplorerCommand>, fetched: *mut u32) -> HRESULT {
        if out.is_null() || (fetched.is_null() && count != 1) {
            return E_POINTER;
        }
        let start = self.index.get();
        let n = (count as usize).min(self.commands.len() - start);
        for (i, class) in self.commands[start..start + n].iter().enumerate() {
            ACTIVE.fetch_add(1, Ordering::SeqCst);
            unsafe {
                out.add(i).write(Some(Verb(*class).into()));
            }
        }
        self.index.set(start + n);
        if !fetched.is_null() {
            unsafe {
                fetched.write(n as u32);
            }
        }
        if n == count as usize { S_OK } else { S_FALSE }
    }
    fn Skip(&self, count: u32) -> Result<()> {
        let end = self.index.get().saturating_add(count as usize);
        self.index.set(end.min(self.commands.len()));
        if end > self.commands.len() {
            return Err(Error::from_hresult(S_FALSE));
        }
        Ok(())
    }
    fn Reset(&self) -> Result<()> {
        self.index.set(0);
        Ok(())
    }
    fn Clone(&self) -> Result<IEnumExplorerCommand> {
        Ok(CommandEnum::at(self.commands, self.index.get()))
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
    if class != ROOT && class != DIR_ROOT {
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
