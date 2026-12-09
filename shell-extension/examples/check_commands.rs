//! Exercise the built DLL and worker through a real IShellItemArray on a Windows runner.
#[cfg(windows)]
fn main() -> windows::core::Result<()> {
    use std::{
        ffi::c_void,
        path::{Path, PathBuf},
        time::{Duration, Instant},
    };
    use windows::{
        Win32::{
            Foundation::*,
            System::{Com::*, LibraryLoader::*},
            UI::Shell::*,
        },
        core::*,
    };
    let args: Vec<_> = std::env::args_os().skip(1).collect();
    assert!(args.len() >= 3);
    let dll = PathBuf::from(&args[0]).canonicalize()?;
    let folder = args[1] == "folder";
    let class = if folder {
        GUID::from_u128(0x4ccc44f3_a578_4563_ae4b_8fbc16bac184)
    } else {
        GUID::from_u128(0x08e1636f_d9bf_4985_aa15_36b8ac0341ea)
    };
    unsafe {
        CoInitializeEx(None, COINIT_APARTMENTTHREADED).ok()?;
        let module = LoadLibraryExW(
            &HSTRING::from(dll.as_os_str()),
            None,
            LOAD_LIBRARY_SEARCH_DLL_LOAD_DIR | LOAD_LIBRARY_SEARCH_SYSTEM32,
        )?;
        let entry = GetProcAddress(module, s!("DllGetClassObject")).ok_or(E_FAIL)?;
        let get_class: unsafe extern "system" fn(
            *const GUID,
            *const GUID,
            *mut *mut c_void,
        ) -> HRESULT = std::mem::transmute(entry);
        let mut ptr = std::ptr::null_mut();
        get_class(
            &GUID::from_u128(0x18c48034_ef6e_4d00_bb58_f6e8a8f7321b),
            &IClassFactory::IID,
            &mut ptr,
        )
        .ok()?;
        let factory = IClassFactory::from_raw(ptr);
        let root: IExplorerCommand = factory.CreateInstance(None)?;
        let children = root.EnumSubCommands()?;
        let mut first = [None, None];
        let mut count = 0;
        children.Next(&mut first, Some(&mut count)).ok()?;
        assert_eq!(count, 2);
        let verb = first[usize::from(folder)].take().unwrap();
        assert_eq!(verb.GetCanonicalName()?, class);
        drop(first);
        drop(children);
        drop(root);
        let ids: Vec<*const Common::ITEMIDLIST> = args[2..]
            .iter()
            .map(|p| ILCreateFromPathW(&HSTRING::from(p.as_os_str())) as *const _)
            .collect();
        assert!(ids.iter().all(|p| !p.is_null()));
        let items = SHCreateShellItemArrayFromIDLists(&ids)?;
        for id in ids {
            ILFree(Some(id));
        }
        let elapsed = |n: usize| -> Result<Duration> {
            let start = Instant::now();
            for _ in 0..n {
                assert_eq!(verb.GetState(&items, false)?, ECS_ENABLED.0 as u32);
                let title = verb.GetTitle(&items)?;
                assert!(!title.as_wide().is_empty());
                CoTaskMemFree(Some(title.0.cast()));
                let icon = verb.GetIcon(&items)?;
                CoTaskMemFree(Some(icon.0.cast()));
            }
            Ok(start.elapsed())
        };
        println!(
            "COM GetState/GetTitle/GetIcon first {:?}, 1000 warm calls {:?}",
            elapsed(1)?,
            elapsed(1000)?
        );
        let icon = verb.GetIcon(&items)?;
        assert!(Path::new(&icon.to_string()?).is_file());
        CoTaskMemFree(Some(icon.0.cast()));
        verb.Invoke(&items, None)?;
        drop(items);
        drop(verb);
        drop(factory);
        FreeLibrary(module)?;
        CoUninitialize();
    }
    Ok(())
}
#[cfg(not(windows))]
fn main() {}
