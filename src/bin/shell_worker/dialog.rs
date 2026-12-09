use anyhow::{Result, ensure};
use std::{
    path::Path,
    time::{Duration, Instant},
};
use windows::{
    Win32::{Security::Credentials::*, System::Com::*, UI::Shell::*},
    core::*,
};

pub struct Progress {
    dialog: Option<IProgressDialog>,
    start: Instant,
    last: Option<Instant>,
    title: HSTRING,
}
impl Progress {
    pub fn new(path: &Path) -> Self {
        Self {
            dialog: None,
            start: Instant::now(),
            last: None,
            title: HSTRING::from(path.as_os_str()),
        }
    }
    pub fn update(&mut self, name: &str, files: usize, bytes: u64) -> Result<()> {
        let elapsed = self.start.elapsed();
        if elapsed < Duration::from_millis(400)
            || self
                .last
                .is_some_and(|t| t.elapsed() < Duration::from_millis(100))
        {
            return Ok(());
        }
        self.last = Some(Instant::now());
        unsafe {
            if self.dialog.is_none() {
                let dlg: IProgressDialog =
                    CoCreateInstance(&CLSID_ProgressDialog, None, CLSCTX_INPROC_SERVER)?;
                dlg.SetTitle(w!("FastZIP — 解凍"))?;
                dlg.StartProgressDialog(
                    None,
                    None,
                    PROGDLG_MARQUEEPROGRESS | PROGDLG_NOTIME,
                    None,
                )?;
                self.dialog = Some(dlg);
            }
            if let Some(dlg) = &self.dialog {
                ensure!(
                    !dlg.HasUserCancelled().as_bool(),
                    "解凍をキャンセルしました"
                );
                dlg.SetLine(1, &self.title, true, None)?;
                dlg.SetLine(2, &HSTRING::from(name), true, None)?;
                dlg.SetLine(
                    3,
                    &HSTRING::from(format!(
                        "{files} 件  ·  {:.1} MiB  ·  {:.1} MiB/s  ·  {} 秒",
                        bytes as f64 / 1048576.,
                        bytes as f64 / 1048576. / elapsed.as_secs_f64(),
                        elapsed.as_secs()
                    )),
                    false,
                    None,
                )?;
            }
        }
        Ok(())
    }
}
impl Drop for Progress {
    fn drop(&mut self) {
        if let Some(dlg) = self.dialog.take() {
            let _ = unsafe { dlg.StopProgressDialog() };
        }
    }
}

pub fn password(path: &Path) -> anyhow::Result<String> {
    let caption = HSTRING::from("FastZIP — パスワード");
    let msg = HSTRING::from(format!(
        "{} の解凍パスワードを入力してください。",
        path.display()
    ));
    let info = CREDUI_INFOW {
        cbSize: std::mem::size_of::<CREDUI_INFOW>() as u32,
        pszCaptionText: PCWSTR(caption.as_ptr()),
        pszMessageText: PCWSTR(msg.as_ptr()),
        ..Default::default()
    };
    let mut user = [0u16; 256];
    user[..7].copy_from_slice(&[70, 97, 115, 116, 90, 73, 80]);
    let mut pass = [0u16; 256];
    let result = unsafe {
        CredUIPromptForCredentialsW(
            Some(&info),
            w!("FastZIP Archive"),
            None,
            0,
            &mut user,
            &mut pass,
            None,
            CREDUI_FLAGS_GENERIC_CREDENTIALS
                | CREDUI_FLAGS_ALWAYS_SHOW_UI
                | CREDUI_FLAGS_DO_NOT_PERSIST
                | CREDUI_FLAGS_KEEP_USERNAME,
        )
    };
    result.ok()?;
    let password =
        String::from_utf16(&pass[..pass.iter().position(|u| *u == 0).unwrap_or(pass.len())])?;
    pass.fill(0);
    Ok(password)
}
