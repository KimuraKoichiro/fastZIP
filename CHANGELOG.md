# Changelog

All notable changes to FastZIP will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [0.3.0] - 2026-12-08

### Added
- Parallelized ZIP extraction/compression and integrity verification using memory-mapped I/O (`memmap2`) + `libdeflater` SIMD codecs.
- `ParallelGzipWriter` (`pigz`-style single-member RFC 1952 GZIP) and `ParallelBzip2Writer` (`pbzip2`-style multi-stream BZip2) across `.tar.gz`, `.gz`, `.tar.bz2`, and `.bz2`.
- Zero-copy `SplitVolumeReader` (`Read + Seek`) for `*.001`..`NNN` multi-volume `.zip` and `.7z` archives without temporary file concatenation.
- Single-pass multi-algorithm checksum calculation (`BLAKE3` with `rayon`, `SHA-256`, `CRC-32`).
- Streamlined Tauri v2 desktop workspace (`fastzip.exe`) with Mineral Paper Light and Deep Pine-Ink Dark themes, `Bricolage Grotesque` & `JetBrains Mono` self-hosted variable fonts, `Ctrl+K` Command Palette, `@tanstack/react-virtual` virtualized file & log tables, in-memory Preview Drawer (text, images, hex), Local File Manager, Task Queue, and Speed Lab Benchmark (All-Core vs. Single-Core across 4 / 8 / 16 MB payloads with CSV/JSON export).
- Redesigned vector application mark (`assets/fastzip-icon.svg`), multi-resolution `.ico`, PNG icons, and browser favicon.
- Repository governance docs (`CHANGELOG.md`, `CONTRIBUTING.md`, `SECURITY.md`) and GitHub Issue / PR templates.

### Changed
- Consolidated Tauri backend IPC into modular command modules under `src/tauri_commands/`.
- Enabled `custom-protocol` by default in `src-tauri` so release binaries embed `frontend/dist` reliably.
- Rewrote `README.md` and `docs/README_zh.md`; updated localized docs to drop stale screenshot links and reference the new vector mark.

### Fixed
- Replaced `unsafe` non-UTF-8 string conversion in the GBK ZIP test (`src/archive/native.rs`) with byte-level header patching so tests pass reliably on Linux and macOS CI runners.
- Moved `windows-sys` under `[target.'cfg(windows)'.dependencies]` to eliminate unused-dependency warnings on Unix targets.
- Fixed Windows installer artifact download and `/DReleaseDir` argument in `.github/workflows/release.yml`.
- Added `cargo:rerun-if-changed` directives for app icon assets in `src-tauri/build.rs` and hardened multi-platform release asset packaging + SHA-256 checksums.

## [0.2.1] - 2026-05-04

### Fixed
- Fixed release workflow to target `-p fastzip-tauri` cleanly.
- Improved cross-compilation setup (`tauri` optional feature) and `fastzip-cli` packaging.

## [0.2.0] - 2026-05-04

### Added
- Multi-format support (ZIP, 7z, Tar, Tar.Gz/Bz2/Xz/Zst/Lz4, Gz/Bz2/Xz/Zst/Lz4), ISO 9660 extraction, WIM listing, external RAR support.
- Self-extracting archive builder (`sfx-stub`), Windows AMSI malware scanning, automatic non-UTF-8 codepage detection, and 12-language localization.

## [0.1.0] - 2026-05-03

### Added
- Initial release with native Rust compression/extraction and cross-platform CLI.
