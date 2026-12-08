# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Build and test commands

```powershell
cargo build                  # debug build (workspace: lib + CLI + Tauri)
cargo build --release        # release build
cargo test --workspace       # run all unit tests
cargo fmt -- --check         # verify formatting
cargo bench                  # run criterion benchmarks

# Frontend
cd frontend
pnpm install                 # install deps
pnpm build                   # tsc + vite build
pnpm dev                     # Vite dev server at :1420

# Tauri (runs dev server + native window)
cargo tauri dev              # interactive dev mode (or: cargo run -p fastzip-tauri --no-default-features)
cargo tauri build            # release + platform bundle (or: cargo build --release -p fastzip-tauri; embeds frontend/dist via custom-protocol)

# CLI (slim binary, no GUI deps)
cargo run --bin fastzip-cli -- list <archive>
cargo run --bin fastzip-cli -- extract <archive> -o <dir>
cargo run --bin fastzip-cli -- compress <input> -o <output>

.\run-fastzip.bat            # build release + launch GUI with auto-cleanup
```

The project compiles with Rust edition 2024. Workspace members: `.` (lib + CLI + SFX stub), `src-tauri` (Tauri GUI binary).

## Architecture

FastZIP is an archive extraction/compression tool with a Tauri v2 GUI (React + TypeScript) and a CLI (clap). The core archive logic is cross-platform; the app targets Windows primarily.

### Crate layout

- **`src/lib.rs`** — modules: `archive`, `tauri_commands`, `localization`, `settings`, `encoding`, `hash`, `update`, `benchmark`, `amsi`, `serde_helpers`
- **`src-tauri/`** — Tauri v2 GUI binary (`[[bin]] name = "fastzip"`). Uses `tauri::command` invoke handler. Plugins: dialog, shell.
- **`src/bin/fastzip-cli.rs`** — Slim CLI binary (clap). Reuses `archive/mod.rs` via `#[path]` to avoid linking Tauri.
- **`src/bin/sfx-stub.rs`** — Self-extracting archive stub.
- **`frontend/`** — React 18 + TypeScript + Vite + Tailwind CSS. Zustand state management.

### Tauri commands (`src/tauri_commands/`)

- **`archive_commands.rs`** — `take_launch_intent`, `get_system_info`, `inspect_archive`, `list_archive`, `test_archive`, `diff_archives`, `preview_archive_entry`, `get_suggested_output_dir`, `start_extract`, `start_compress`, `cancel_archive_task`, `get_backend_statuses`. Extract/compress run in `thread::spawn` + emit cumulative `task-progress` (with ETA)/`task-completed` (with report stats)/`task-failed`/`task-canceled` events.
- **`settings_commands.rs`** — Language, theme, autostart, auto-update, `get_app_preferences`/`set_app_preferences`, presets CRUD (`decode_preset_value`), `get_translations`.
- **`hash_commands.rs`** — Async `calculate_checksum`, single-pass `calculate_all_checksums`.
- **`update_commands.rs`** — Async `check_for_updates`.
- **`file_manager_commands.rs`** — Async `list_directory`, `get_file_info`, `get_quick_places`, `stat_paths`, `reveal_in_explorer`, `open_in_default_app`.
- **`benchmark_commands.rs`** — Async `run_benchmark` and cancellable streaming `start_benchmark`.
- **`mod.rs`** — Global `TASK_REGISTRY` (OnceLock<Mutex<HashMap<u64, Arc<AtomicBool>>>>) for cancellation.

### Frontend (`frontend/src/`)

- **Pages**: Explorer (`ExplorerPage` with Finder Grid tiles, Auto-Drill wrapper folders, `ArchiveSunburst` X-Ray view, `ArchiveIntelligenceDock` right inspector, & Spacebar QuickLook), Compress (`CompressPage` with Intent Recipes, `motion` spring Speed-Size dial, & Double-Bezel vault), Compare (`ComparePage` Dual-Bay in-memory Archive Diff Studio), Files (`FileManagerPage` with Grid/List switcher & grouped sidebar), Tasks (`TasksPage`), Benchmark (`BenchmarkPage` with live `ParetoCanvas`), Logs (`LogsPage`), Settings (`SettingsPage`)
- **Components**: Layout (seamless full-bleed `bg-surface` studio shell, pill `CollectShelf` dock), TitleBar (frameless 48px/`h-[48px]` integrated top bar matching inner `bg-elevated`/`bg-surface` segmented pill with spring-animated `motion` indicator, live radial Tasks progress trigger, `data-tauri-drag-region`, flush Windows 11 controls, theme cycle, `Ctrl+K` trigger), StudioArtwork (updated geometric mark & studio graphics), Switch, StatusBar (`bg-canvas/65` integrated footer), CommandPalette, DragDropOverlay, Toast, UpdateDialog, I18nProvider, FileIcon, HashModal, plus `components/explorer/` (`ArchiveIntelligenceDock`, `ArchiveSunburst`, `ExtractModal`, `PasswordPromptModal`, `PreviewDrawer`) and `components/benchmark/` (`ParetoCanvas`)
- **State**: Zustand stores — `uiStore`, `settingsStore`, `taskStore`, `logStore`, `explorerStore`, `compressStore`, `compareStore`
- **Hooks**: `useTauriEvent`, `useI18n`, `useTheme`, `useGlobalTaskEvents`, `useGlobalDragDrop`, `useKeyboardShortcuts`
- **i18n**: Translations loaded at startup via `get_translations` command, cached in React Context (all 12 locales including `zh-CN`)

### Archive pipeline (`src/archive/`)

- **`mod.rs`** — Core types, zero-copy `mmap` + `libdeflater` SIMD parallel ZIP pipelines with per-thread `ZipArchive` cache + decoupled small-file I/O pool (`>=128` entries), NTFS `set_len` pre-allocation, pipelined `extract_tar`, `sevenz-turbo` (ASM LZMA2 + adaptive decode + auto BCJ2 for non-encrypted executables), ZSTD LDM + pledged size, and exclusions.
- **`diff.rs`** — In-memory archive-to-archive structural diff (`ArchiveDiffReport`, cross-format & signed byte deltas).
- **`parallel_stream.rs`** — `ParallelGzipWriter` (`pigz`-style single-member RFC 1952 GZIP), `ParallelBzip2Writer` (`pbzip2`-style multi-stream BZip2), `open_parallel_bzip2_reader` (`mibz2` SIMD decode), and bidirectional `ParallelLz4Writer` / `ParallelLz4Reader` (4 MiB independent blocks + xxHash32).
- **`split_reader.rs`** — Zero-copy `SplitVolumeReader` (`Read + Seek`) over `*.001..NNN` split volumes.
- **`native.rs`** — `NativeBackend` struct, `FILE_FLAG_SEQUENTIAL_SCAN` `open_file_sequential`, `open_parallel_xz_reader_for_path` (`lzma-turbo` `XzParallelReader`), buffered `ArchiveInputReader`, and parallel stream routing across all formats.
- **`rar.rs`** — `RarBackend`. RAR support via external `unrar.exe`/`rar.exe`. Discovery checks `FASTZIP_RAR_TOOL` env var, PATH, and WinRAR install paths.
- **`service.rs`** — `ArchiveService` facade. Routes by `ArchiveFormat` (RAR → RarBackend, everything else → NativeBackend).

### Localization (`src/localization.rs`)

12 supported locales. Detection order: `FASTZIP_LANG` env → settings.ini → `LC_*`/`LANG` env vars → Windows `GetUserDefaultUILanguage`. Translations stored as TSV files in `locales/`. The `translations_for()` function returns a `HashMap<String, String>` for a given locale code (used by the Tauri `get_translations` command).

### Settings (`src/settings.rs`)

Language/theme persisted to `%LOCALAPPDATA%\FastZIP\settings.ini`. Windows autostart via `HKCU\Software\Microsoft\Windows\CurrentVersion\Run\FastZIP`.

### Tooling (`tools/`)

PowerShell scripts for install/uninstall, shell context menu registration, installer building (Inno Setup via `build-installer.ps1`), PGO release compilation (`build-pgo.ps1`), and performance comparison. The installer definition is in `installer/FastZIP.iss`.

## RAR adapter

RAR is isolated from the native Rust pipeline. The backend shells out to `unrar.exe`/`rar.exe`. If no tool is found, RAR operations fail gracefully. Set `FASTZIP_RAR_TOOL` to override discovery.

## Dependencies

- **Compression & Perf**: `zip` (aes-crypto, bzip2, deflate, zstd, xz, lzma, deflate64), `flate2` (zlib-rs), `libdeflater`, `bzip2`, `mibz2`, `xz2` (mt), `tar`, `sevenz-turbo` + `lzma-turbo` (7z ASM r/w, parallel XZ decode, BCJ2), `lz4_flex` + `twox-hash`, `memmap2`, `rayon`, `blake3` (`rayon`), `crc32fast`, `sha2`
- **GUI**: Tauri v2, `tauri-plugin-dialog`, `tauri-plugin-shell`
- **CLI**: `clap` 4.5 with derive
- **Frontend**: React 18, Zustand 5, Tailwind CSS 3, Vite 6
- **Windows**: `windows-sys` 0.61 for AMSI, registry, globalization
- **Dev**: `criterion` (benchmarks), `tempfile` (test fixtures)
