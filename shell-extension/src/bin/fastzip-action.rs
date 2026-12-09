//! Classic Explorer verbs invoke this windowless launcher once per selected document.
#![cfg_attr(windows, windows_subsystem = "windows")]
#[cfg(windows)]
fn main() -> std::io::Result<()> {
    use std::os::windows::process::CommandExt;
    let args: Vec<_> = std::env::args_os().skip(1).collect();
    if args.len() != 2 || !(args[0] == "here" || args[0] == "folder") {
        return Err(std::io::Error::other("Invalid FastZIP shell operation"));
    }
    let worker = std::env::current_exe()?.with_file_name("fastzip-cli.exe");
    std::process::Command::new(worker)
        .arg("shell-file")
        .arg(&args[0])
        .arg("--")
        .arg(&args[1])
        .creation_flags(0x08000000)
        .spawn()?;
    Ok(())
}
#[cfg(not(windows))]
fn main() {}
