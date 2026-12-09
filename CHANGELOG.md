# Changelog

All notable changes to FastZIP will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

### Added
- **Feishu / Lark Design System UI Overhaul (`frontend/`)** — unified the entire desktop UI under the Feishu/Lark visual grammar (`#3370FF` primary blue, `#00D6B9` cyan/teal, `#133C9A` deep indigo, crisp `#FFFFFF` document sheet on `#F5F6F7` chrome, clipped morning-mist aura, and coherent dark surfaces): replaced stacked drop vessels with a full-bleed hard-edged cover banner and straddling `10px`-rounded brand mark in `ExplorerPage`, redesigned file & recent-archive listings into line-driven Bitable tables (`36px` rows with hover `#row`→checkbox index swap, deep-teal savings badges, and 1-click inline Clean Extract tags), upgraded `TitleBar` to 2px underline view tabs + `@mention` archive capsule, unified all modals/drawers (`SettingsModal`, `ExtractModal`, `HashModal`, `PasswordPromptModal`, `UpdateDialog`, `PreviewDrawer`) with Wathet (`#EBF1FF`) headers and line-separated controls, and stamped the signature tricolor bar in `StatusBar` and the full-bleed `SettingsModal` About card.
- **Engine Pass 4: Parallel Single-File ZIP Chunk Indexing, Strict Parallel GZIP Decode & Async Windows Close Pool (`src/archive/`)** — added standards-compliant ZIP Central Directory chunk-index metadata (`0x5A46`, plus read compatibility with `0x7A42`) across `Fastest`–`Normal` single-file Deflate streams paired with `memmap2::MmapMut` multi-core chunk decoding and parallel integrity verification (reaching ~2.45 GB/s extraction and ~3.08 GB/s verification on 512 MB single files while preserving cross-chunk dictionaries for `Maximum`/`Ultra` and staying 100% compatible with `7-Zip`, `Bandizip`, and Python `zipfile`); added `ParallelGzipReader` using RFC 1952 `FEXTRA` (`FZ`) + empty stored-block boundaries with strict concatenated multi-member guards and CRC32/ISIZE verification; and added Windows `DeferredFileCloser` handle-closing worker pools to decouple NTFS/Defender post-close scanning from extraction writers.
- **Redesigned Fluid-Dragon Brand Icon Suite (`assets/`, `src-tauri/icons/`, `frontend/`)** — replaced the legacy green cube mark with a sculpted, halo-free transparent Eastern Dragon swirl emblem inspired by Microsoft Edge and Lark (Mint-Aqua → Teal → Electric Cyan → Cobalt Blue → Deep Sapphire), updating app PNGs/ICOs, vector favicon, in-app TitleBar mark, README hero, and harmonized UI accent gradients.
- **Minimal Native Utility UI Redesign, Tactile Visual Elevation & Windows Context Menu (`frontend/`, `src/settings.rs`, `src-tauri/`, `README.md`, `docs/README_zh.md`)** — rebuilt the desktop UI into a unified, lightweight Linear/Keka-inspired machined utility (`1000×660` default window, Porcelain Silk Light & Smoked Obsidian Dark glass palettes with `.workspace-sheet` framing, luminous `.btn-primary` / `.btn-secondary` micro-depth, animated `ArchiveStackEmblem` drop vessels, native OS UI font stack + `JetBrains Mono`, streamlined `44px` header with `Browse` / `Pack` modes, single-row archive toolbar with CJK encoding switcher, floating virtualized file rows, animated Spacebar QuickLook drawer with arrow-key live updates, 2×2 Pack format cards, collapsible Advanced options, floating `TaskPill`, centered `SettingsModal` featuring a 1-click HKCU Windows Explorer right-click context menu toggle with `shell-extract`, and rewritten user-first English/Chinese READMEs); removed bloated GUI dashboards (`Compare`, `Benchmark`, `File Manager`, `Tasks`, `Logs`, `ArchiveSunburst`, `CollectShelf`, `StudioArtwork`, and synthetic sounds) while keeping `bench` and `diff` in `fastzip-cli`.
- **Engine Pass 3: 7Z Solid I/O Pool, Parallel Multi-Frame ZSTD & Release PGO (`src/archive/`, `.github/workflows/release.yml`)** — added a decoupled `4–8` thread disk-writer pool to single-solid-block 7Z extraction (`>=32` files) to eliminate NTFS/Defender stalls, added RFC 8878 multi-frame `ParallelZstdWriter` + memory-mapped `ParallelZstdReader` across `.zst`/`.tar.zst` (compatible with standard `zstd -d` and single-frame fallback), and enabled target-scoped PGO (`llvm-profdata`) for native Windows and Linux Release builds.
- **Cross-Platform Unix I/O Hints & Benchmark Suite (`src/archive/native.rs`, `.github/workflows/benchmark.yml`)** — extended `open_file_sequential` to Linux (`posix_fadvise(POSIX_FADV_SEQUENTIAL)`) and macOS (`fcntl(F_RDAHEAD)`), unified `preallocate_file` across Windows (`set_len`), Linux (`fallocate(FALLOC_FL_KEEP_SIZE)` >= 1 MiB), and macOS (`fcntl(F_PREALLOCATE)` >= 1 MiB), and added a manual-trigger cross-platform benchmark workflow across Ubuntu, macOS, and Windows runners.
- **Engine Pass 2: `lzma-turbo` XZ Encoding, NTFS Metadata Zero-Reopen & Pipelined Hashing (`src/archive/`, `src/hash.rs`)** — replaced `xz2` runtime encoding/preview with `lzma-turbo` (`XzWriter` ASM-accelerated multi-block compression + `XzReader`), moved `xz2` to `[dev-dependencies]`, eliminated redundant per-file NTFS metadata/canonicalize calls across 7Z/ZIP/TAR directory walks (`DirEntry::metadata()` reuse + `SevenZArchiveEntry::from_metadata`), added size-adaptive 7Z thread planning, reusable ZIP deflate buffers, a serial fast path for `<= 16 MiB` ZIP integrity tests, and replaced Windows-mmap hashing with double-buffered `FILE_FLAG_SEQUENTIAL_SCAN` pipelines (`SHA-256` / `CRC-32` / `BLAKE3`).
- **Engine Throughput & I/O Overhaul (`src/archive/`)** — migrated 7Z from `sevenz-rust2` to `sevenz-turbo` + `lzma-turbo` (ASM-accelerated LZMA/LZMA2, adaptive multi-core block decode, automatic BCJ2 executable filtering on non-encrypted 7Z archives), added block-parallel XZ decompression (`lzma_turbo::xz::XzParallelReader`), SIMD block-parallel BZip2 decompression (`mibz2::BzReader::parallel`), bidirectional 4 MiB independent-block parallel LZ4 (`ParallelLz4Writer` / `ParallelLz4Reader` with xxHash32 verification), ZSTD `long_distance_matching` + exact `pledged_src_size`, Windows `FILE_FLAG_SEQUENTIAL_SCAN` hints, NTFS `set_len` cluster pre-allocation with 4 MiB writes, pipelined TAR extraction I/O pool, decoupled small-file ZIP writer pool (`>=128` entries), per-thread cached `ZipArchive` fallback (zero repeated central-directory scans), and [`tools/build-pgo.ps1`](tools/build-pgo.ps1) for local PGO release builds.
- **Obsidian / Alabaster Desktop Studio Redesign** — full spatial UI overhaul featuring a seamless full-bleed `bg-surface` studio shell (`Layout`) paired with an integrated `48px` `TitleBar` (`bg-elevated`/`bg-surface` spring-animated navigation pill powered by `motion` and flush window controls) and `bg-canvas/65` `StatusBar`, Finder-inspired Grid/Gallery view mode across Explorer and File Manager, single-wrapper archive Auto-Drill (`explorerStore`), Double-Bezel drop/staging vaults (`Explorer`, `Compress`, `Compare`, `Benchmark`, `Tasks`, modals), and the persistent right-side **Archive Intelligence Dock (`ArchiveIntelligenceDock`)** with composition lens + bloat radar.
- **In-Memory Archive Diff Engine (`src/archive/diff.rs`)** and **Archive Diff Studio (`Compare` tab)** — compare any two archives (including cross-format pairs like `.zip` vs `.7z` or `.tar.gz` vs `.tar.zst`) without disk extraction, with virtualized entry deltas, Dual-Bay staging canvas, and an in-memory line-diff drawer.
- **X-Ray Sunburst Storage Lens & Bloat Radar (`Explorer`)** — interactive multi-ring polar sunburst visualization with Category and Savings Heat color lenses, OS metadata junk detection (`__MACOSX`, `.DS_Store`, `Thumbs.db`), 1-click clean extraction, and Spacebar QuickLook + arrow navigation.
- **Floating Collect Shelf (Across Pages)** — gather files/folders from anywhere in the local File Manager and pack them from any view via the floating bottom dock shelf.
- **Kinetic Compress Studio** — 4 goal-based Intent Recipes (`Universal Share`, `Maximum Vault`, `Warp Backup`, `Clean Code Drop`), a Teenage Engineering-inspired tactile Speed-Size spectrum dial, and progressive disclosure for technical controls.
- **Live Interactive Pareto Frontier Canvas (`Benchmark`)** — computes non-dominated speed vs. space-savings codecs directly from hardware benchmark results and applies any point to Compress Studio in one click.
- **Synthesized Web Audio Tactile Micro-Cues** (`Settings` toggle & `Ctrl+K`) and live radial progress indicator on the top-bar Tasks monitor.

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
