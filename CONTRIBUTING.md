# Contributing to FastZIP

Thank you for helping improve FastZIP.

## Development Prerequisites

- **Rust toolchain** (Edition 2024, latest stable via `rustup`)
- **Node.js 22+** and **pnpm 10+**
- **Windows:** MSVC build tools and WebView2 runtime (bundled on Windows 10/11)
- **Linux (Ubuntu/Debian) GUI deps:**
  ```bash
  sudo apt-get install -y libwebkit2gtk-4.1-dev libxdo-dev \
    libxcb-render0-dev libxcb-shape0-dev libxcb-xfixes0-dev \
    libxkbcommon-dev libwayland-dev libx11-dev libudev-dev
  ```

## Local Workflow

```powershell
# 1. Build frontend assets first (Tauri embeds frontend/dist in release & tests)
cd frontend
pnpm install --frozen-lockfile
pnpm build
cd ..

# 2. Format & test all workspace crates
cargo fmt -- --check
cargo test --workspace

# 3. Run desktop app in development mode
cargo tauri dev

# Or run the slim CLI directly
cargo run --no-default-features --bin fastzip-cli -- --help
```

## Pull Request Checklist

1. Keep `cargo fmt -- --check` clean.
2. Ensure `cd frontend && pnpm build` and `cargo test --workspace` pass cleanly without warnings on your target platform.
3. Keep cross-platform compatibility in mind (`cfg(windows)` / Unix paths; `fastzip-cli` should compile with `--no-default-features`).
4. Update `README.md`, `CHANGELOG.md`, or `locales/*.tsv` if your change affects user-facing commands, UI copy, or supported formats.
