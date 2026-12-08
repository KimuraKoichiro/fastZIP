<div align="center">

<img src="assets/fastzip-icon.svg" width="96" height="96" alt="FastZIP" />

# FastZIP

**Fast, native Rust archive tool with a desktop studio UI and slim scripting CLI.**

[![CI](https://github.com/cccccyccccc/fastZIP/actions/workflows/ci.yml/badge.svg)](https://github.com/cccccyccccc/fastZIP/actions/workflows/ci.yml)
[![Release](https://github.com/cccccyccccc/fastZIP/actions/workflows/release.yml/badge.svg)](https://github.com/cccccyccccc/fastZIP/actions/workflows/release.yml)
[![License: GPL-3.0](https://img.shields.io/badge/License-GPL--3.0-0f6b50.svg)](LICENSE)
![Rust](https://img.shields.io/badge/Rust-Edition%202024-1b2a24.svg)
![Platform](https://img.shields.io/badge/Platform-Windows%20%7C%20Linux%20%7C%20macOS-1b2a24.svg)

[English](README.md) · [简体中文](docs/README_zh.md) · [日本語](docs/README_ja.md) · [한국어](docs/README_ko.md) · [Français](docs/README_fr.md) · [Deutsch](docs/README_de.md) · [Español](docs/README_es.md) · [Italiano](docs/README_it.md) · [Português](docs/README_pt-BR.md) · [Русский](docs/README_ru.md) · [العربية](docs/README_ar.md) · [Türkçe](docs/README_tr.md)

</div>

---

FastZIP pairs a multi-threaded Rust compression pipeline with a lightweight Tauri v2 desktop workspace. Inspect archives without extracting to disk, verify integrity across all logical cores, benchmark codecs on your hardware, or run automated workflows from the standalone `fastzip-cli` binary.

## Highlights

- **Parallel Compression & Extraction Engine**
  - **Zero-copy `mmap` + `libdeflater` SIMD ZIP** pipeline with per-thread central-directory caching, NTFS pre-allocation (`set_len`), `FILE_FLAG_SEQUENTIAL_SCAN`, and decoupled small-file I/O pools for parallel extraction and verification
  - **7-Zip Turbo (`sevenz-turbo`) + Auto BCJ2**: 7-Zip ASM/reference-ported LZMA/LZMA2 codec with adaptive multi-core block decoding and automatic BCJ2 filtering on non-encrypted executable binaries
  - **Parallel Stream Codecs across compression & decompression**: `pigz`-style Parallel GZIP (RFC 1952 single-member streams), `pbzip2`-style Parallel BZip2 write + **`mibz2`** SIMD block-parallel BZip2 read, **`lzma-turbo`** block-parallel XZ decode (`XzParallelReader`), **`ParallelLz4Writer` / `ParallelLz4Reader`** 4 MiB independent-block parallel LZ4, and multi-threaded Zstandard (`zstdmt` + LDM for large archives) with pipelined TAR I/O extraction
  - **Zero-copy Split Volumes** (`*.001`..`NNN`) via `SplitVolumeReader` (`Read + Seek`) without temporary file concatenation
- **Desktop Studio Workspace (Tauri v2 + React)**
  - **Obsidian / Alabaster Studio UI** with integrated seamless surface chrome (`48px` frameless title bar, `motion` spring pill switcher, `Ctrl+K` Command Palette, and self-hosted `Bricolage Grotesque` & `JetBrains Mono` variable fonts)
  - **X-Ray Sunburst Lens & Explorer Intelligence Dock** (`@tanstack/react-virtual`) with tree/grid/flat/xray views, automatic single-wrapper drill-down, OS-junk Bloat Radar with 1-click Clean Extract, Spacebar QuickLook, and an in-memory Preview Drawer
  - **Archive Diff Studio (`Compare`)** to diff any two archives (even cross-format `.zip` vs `.7z`) in memory with signed size deltas and inline line diffs
  - **Floating Collect Shelf & Intent Compress Studio** with cross-folder staging, 4 goal-oriented recipes (`Universal Share`, `Maximum Vault`, `Warp Backup`, `Clean Code Drop`), tactile Speed-Size dial, and progressive disclosure
  - **Local File Manager & Single-Pass Checksums** computing `BLAKE3` (`rayon`), `SHA-256`, and `CRC-32` simultaneously in one read pass
  - **Speed Lab Benchmark & Live Pareto Canvas** comparing All-Core vs. Single-Core (`1T`) throughput across 4 / 8 / 16 MB payloads with an interactive Pareto frontier chart (1-click apply to Compress) plus CSV & JSON export
- **Security, Encoding & OS Integration**
  - Optional **Windows AMSI** malware scanning before extracted files hit disk
  - Automatic non-UTF-8 ZIP filename detection (`chardetng` + `encoding_rs`: Shift-JIS, GBK, EUC-KR, Windows-1251)
  - AES encryption for ZIP and 7z (including 7z header/filename encryption), Self-Extracting `.exe` (SFX) builder, Windows Explorer context menus, and 12 UI languages

## Supported Formats

| Format | Extensions | Compress | Extract | Encryption | Split Volumes | Multi-Threaded |
| :--- | :--- | :---: | :---: | :---: | :---: | :---: |
| **ZIP** | `.zip` | Yes | Yes | AES | Yes | Yes (`mmap` + `libdeflater` + I/O pool) |
| **7-Zip** | `.7z` | Yes | Yes | AES (+ filenames) | Yes | Yes (`sevenz-turbo` ASM + BCJ2) |
| **Zstandard / Tar.Zst** | `.zst`, `.tar.zst`, `.tzst` | Yes | Yes | — | — | Yes (`zstdmt` + LDM) |
| **Gzip / Tar.Gz** | `.gz`, `.tar.gz`, `.tgz` | Yes | Yes | — | — | Yes (`zlib-rs` / parallel streams) |
| **Bzip2 / Tar.Bz2** | `.bz2`, `.tar.bz2`, `.tbz2` | Yes | Yes | — | — | Yes (`pbzip2` + `mibz2` SIMD decode) |
| **XZ / Tar.Xz** | `.xz`, `.tar.xz`, `.txz` | Yes | Yes | — | — | Yes (`xz2` MT + `lzma-turbo` decode) |
| **LZ4 / Tar.Lz4** | `.lz4`, `.tar.lz4`, `.tlz4` | Yes | Yes | — | — | Yes (parallel 4 MiB blocks) |
| **Tar** | `.tar` | Yes | Yes | — | — | — |
| **ISO 9660** | `.iso` | No | Yes | — | — | — |
| **WIM** | `.wim` | No | List only | — | — | — |
| **RAR** | `.rar` | No | Yes¹ | Password supported | Multi-volume¹ | External adapter |

> ¹ RAR support delegates to an external `unrar.exe` / `rar.exe` discovered via `FASTZIP_RAR_TOOL`, `PATH`, or standard install locations.

## Installation

### Prebuilt Releases

Download portable archives (`fastzip` GUI + `fastzip-cli`) or the Windows Inno Setup installer from [GitHub Releases](https://github.com/cccccyccccc/fastZIP/releases).

<details>
<summary>Windows &amp; Linux helper installers in tools/</summary>

- **Windows (install + shell context menu & file associations):**
  ```powershell
  .\tools\install-fastzip-windows.ps1
  ```
- **Linux (desktop entry + app icon):**
  ```bash
  ./tools/install-fastzip-linux.sh
  ```

</details>

### Build from Source

**Prerequisites:** [Rust toolchain](https://rustup.rs/) (Edition 2024), [Node.js 22+](https://nodejs.org/), and [pnpm 10+](https://pnpm.io/) (Linux builds also require system WebKit2GTK dev headers; see [CONTRIBUTING.md](CONTRIBUTING.md)).

```powershell
git clone https://github.com/cccccyccccc/fastZIP.git
cd fastZIP

# 1. Build frontend assets (embedded into Tauri binary)
cd frontend && pnpm install --frozen-lockfile && pnpm build && cd ..

# 2. Build all workspace crates (GUI + slim CLI + SFX stub)
cargo build --release --workspace
```

Compiled outputs in `target/release/`:

- `fastzip` / `fastzip.exe` — Tauri v2 desktop application + full CLI
- `fastzip-cli` / `fastzip-cli.exe` — Slim CLI-only binary (zero GUI dependencies)
- `sfx-stub` / `sfx-stub.exe` — Standalone self-extracting archive stub

<details>
<summary>Build CLI only (headless / Linux cross-compilation)</summary>

```bash
cargo build --release --no-default-features --bin fastzip-cli
```

</details>

## CLI Reference

Both `fastzip` and `fastzip-cli` expose the same command interface:

```powershell
# Inspect archives (including stdin pipe and codepage override)
fastzip list archive.zip
fastzip list archive.rar --password secret
fastzip list - < bundle.tar.gz --format tar.gz

# Extract with optional wrapper elimination, codepage, or AMSI scan
fastzip extract archive.zip -o ./output
fastzip extract archive.7z --flat --password secret
fastzip extract legacy.zip --codepage 932
fastzip extract download.zip --scan

# Compress directories & files (threads, split volumes, SFX, encrypted 7z)
fastzip compress ./folder -o output.zip
fastzip compress ./folder -o output.7z --level maximum --password secret --encrypt-file-names
fastzip compress ./folder -o output.tar.zst --threads 16
fastzip compress ./folder -o output.zip --volume 100M
fastzip compress ./folder -o installer.exe --sfx

# Verify archive CRC-32 / integrity without writing files
fastzip test archive.zip
fastzip test archive.7z --password secret

# Checksums & local benchmarking
fastzip checksum payload.bin --algo blake3
fastzip checksum payload.bin --algo sha256
fastzip benchmark -o ./results

# Capabilities & environment inspection
fastzip formats
fastzip backends
```

## Speed Lab & Benchmarking

From the GUI **Benchmark** tab (or `fastzip benchmark`), you can profile compression throughput (MB/s), wall time, and ratio across codecs under both **All-Core** and **Single-Core (`1T`)** constraints on 4 MB, 8 MB, or 16 MB compressible and incompressible payloads, then export structured **CSV** or **JSON** reports.

For apples-to-apples comparisons against installed tools on Windows (such as 7-Zip):

```powershell
.\tools\zip_compare.ps1
.\tools\zip_perf.ps1
```

## Architecture

```text
fastZIP/
├── src/
│   ├── archive/
│   │   ├── mod.rs             # Core types, mmap + libdeflater SIMD ZIP pipeline, exclusions
│   │   ├── native.rs          # Sequential-scan I/O & parallel stream routing across all formats
│   │   ├── parallel_stream.rs # ParallelGzipWriter, ParallelBzip2Writer, mibz2 & ParallelLz4 codecs
│   │   ├── split_reader.rs    # Zero-copy Read + Seek adapter over *.001..NNN volumes
│   │   ├── preview.rs         # In-memory entry preview (text, images, binary hex)
│   │   ├── test.rs            # Multi-threaded mmap archive integrity verifier
│   │   ├── iso.rs / wim.rs    # ISO 9660 extractor & WIM inspector
│   │   ├── rar.rs             # External unrar.exe / rar.exe adapter
│   │   ├── sfx.rs             # Self-extracting binary assembler
│   │   └── service.rs         # Unified format routing facade
│   ├── tauri_commands/        # Async IPC handlers & cancellable task registry
│   ├── bin/                   # fastzip-cli and sfx-stub binaries
│   ├── amsi.rs                # Windows AMSI integration
│   ├── benchmark.rs           # Multi-codec throughput benchmark suite
│   ├── encoding.rs            # Non-UTF-8 filename detection & transcoding
│   ├── hash.rs                # Concurrent mmap + Rayon BLAKE3, SHA-256 & CRC-32
│   ├── localization.rs        # 12-locale catalog loader
│   ├── settings.rs            # Section-preserving INI persistence & presets
│   └── update.rs              # GitHub release update check
├── src-tauri/                 # Tauri v2 shell, launch-arg parser & capabilities
├── frontend/                  # React 18, TypeScript, Tailwind CSS, TanStack Virtual & Zustand
├── locales/                   # Translation catalogs (*.tsv across 12 languages)
├── assets/                    # Vector mark (fastzip-icon.svg), PNG, ICO & .desktop entry
├── installer/                 # Inno Setup multi-language Windows installer script
└── tools/                     # Shell registration, install & perf benchmark scripts
```

## Contributing, Security & License

- **Contributing:** See [CONTRIBUTING.md](CONTRIBUTING.md) for local setup, formatting/test checks, and PR guidelines.
- **Changelog:** Track release highlights in [CHANGELOG.md](CHANGELOG.md).
- **Security:** Report vulnerabilities via [SECURITY.md](SECURITY.md).
- **License:** Distributed under the [GNU General Public License v3.0](LICENSE).
