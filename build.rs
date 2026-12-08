#[cfg(windows)]
fn main() {
    println!("cargo:rerun-if-changed=assets/fastzip.ico");
    if let Err(error) = tauri_winres::WindowsResource::new()
        .set_icon("assets/fastzip.ico")
        .compile_for(&["fastzip-cli", "sfx-stub"])
    {
        println!("cargo:warning=Failed to embed icon resource: {error}");
    }
}

#[cfg(not(windows))]
fn main() {}
