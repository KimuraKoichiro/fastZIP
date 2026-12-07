# FastZIP

[English](README.md) | [简体中文](docs/README_zh.md) | [日本語](docs/README_ja.md) | [한국어](docs/README_ko.md) | [Français](docs/README_fr.md) | [Deutsch](docs/README_de.md) | [Español](docs/README_es.md) | [Italiano](docs/README_it.md) | [Português](docs/README_pt-BR.md) | [Русский](docs/README_ru.md) | [العربية](docs/README_ar.md) | [Türkçe](docs/README_tr.md)

<img src="assets/fastzip-icon.png" width="64" height="64" align="right">

A native Rust archive tool with GUI and CLI. Compress, extract, test, and benchmark — all in one binary with no external dependencies for common formats.

## Features

- **Archive Explorer & In-Memory Preview** — Browse virtual folder trees or flat entry lists in virtualized high-FPS tables, inspect text/code, images, and binary hex dumps without extracting to disk, and run selective or smart extraction
- **High-Throughput Compression Engine** — Zero-copy `mmap` + `libdeflater` SIMD ZIP extraction/verification, multi-threaded Deflate ZIP & LZMA2 7z, `pigz`-style parallel GZIP (`tar.gz`/`gz`), `pbzip2`-style multi-stream BZip2 (`tar.bz2`/`bz2`), and `zstdmt` across all logical cores
- **Botanical Archival Studio UI** — Frameless 56px (`h-14`) top editorial navigation bar with zero left sidebar, Mineral Paper Light & Deep Pine-Ink Dark themes, self-hosted Bricolage Grotesque & JetBrains Mono variable fonts, theme-reactive vector studio artwork, `@tanstack/react-virtual` virtualization, and `Ctrl+K` Command Palette
- **Archive testing** — multi-threaded `mmap` CRC32 integrity verification across entries without extracting
- **Performance benchmark (Speed Lab)** — Compare All-Core vs. Single-Core (`1T`) throughput and compression ratio across codecs on 4/8/16 MB payloads with CSV/JSON export
- **Local File Manager & Hash Verifier** — Browse drives and quick places, compute `SHA-256` / `BLAKE3` (`rayon`) / `CRC-32` concurrently in a single pass, and verify against expected digests
- **Self-extracting archives** — wrap any archive into a standalone `.exe` (SFX)
- **AMSI malware scanning** — optional Windows Antimalware Scan Interface integration for extracted files
- **Split volumes** — create and zero-copy read multi-volume archives (`.zip`, `.7z`) without temp file concatenation
- **Password protection** — AES-encrypted ZIP and 7z archives
- **Codepage handling** — automatic encoding detection for non-UTF-8 filenames (Shift-JIS, GBK, EUC-KR, Windows-1251)
- **Pipe support** — read/write archives from stdin/stdout (`-`)
- **Compression presets** — save and reuse compression settings
- **WIM / ISO read-only** — list files inside WIM and browse/extract ISO 9660 images
- **Windows shell integration** — right-click context menu for compress/extract and double-click archive launch
- **Localization** — 12 languages (English, Simplified Chinese, Japanese, Korean, French, German, Spanish, Italian, Portuguese, Russian, Arabic, Turkish) with Light/Dark/System themes and `Ctrl+K` Command Palette

## Format support

| Format | Extension | Compress | Extract |
|--------|-----------|----------|---------|
| ZIP | `.zip` | Yes | Yes |
| 7-Zip | `.7z` | Yes | Yes |
| Tar | `.tar` | Yes | Yes |
| Tar + Gzip | `.tar.gz` `.tgz` | Yes | Yes |
| Tar + Bzip2 | `.tar.bz2` `.tbz2` | Yes | Yes |
| Tar + XZ | `.tar.xz` `.txz` | Yes | Yes |
| Tar + Zstd | `.tar.zst` `.tzst` | Yes | Yes |
| Tar + LZ4 | `.tar.lz4` `.tlz4` | Yes | Yes |
| Gzip | `.gz` | Yes | Yes |
| Bzip2 | `.bz2` | Yes | Yes |
| XZ | `.xz` | Yes | Yes |
| Zstd | `.zst` | Yes | Yes |
| LZ4 | `.lz4` | Yes | Yes |
| RAR | `.rar` | No | Yes (via external `unrar.exe`) |
| WIM | `.wim` | No | List only |
| ISO 9660 | `.iso` | No | Yes |

## CLI usage

The main binary includes both GUI and CLI. Use subcommands to access CLI functions.

### Inspect archives

```powershell
fastzip list archive.zip
fastzip list archive.rar --password secret
fastzip list - < archive.tar.gz --format tar.gz
```

### Extract archives

```powershell
fastzip extract archive.zip -o ./output
fastzip extract archive.7z --flat --password secret
fastzip extract archive.zip --scan          # AMSI scan extracted files
fastzip extract archive.zip --codepage 932  # Shift-JIS filenames
```

### Compress files

```powershell
fastzip compress ./folder -o output.zip
fastzip compress ./folder -o output.7z --level maximum
fastzip compress ./folder -o output.zip --sfx            # self-extracting
fastzip compress ./folder -o output.zip --volume 100M    # split volumes
fastzip compress ./folder -o output.7z --password secret --encrypt-file-names
fastzip compress ./folder -o output.tar.zst --threads 4
```

### Test archive integrity

```powershell
fastzip test archive.zip
fastzip test archive.7z --password secret
```

### Hash / checksum

```powershell
fastzip checksum file.dat --algo sha256
fastzip checksum file.dat --algo blake3
fastzip checksum file.dat --algo crc32
```

### Benchmark

```powershell
fastzip benchmark -o ./results
```

### Other commands

```powershell
fastzip formats              # list supported extensions
fastzip backends             # show backend availability
```

A slim CLI-only binary (`fastzip-cli.exe`) is also included for scripting — it skips GUI startup overhead entirely.

## Performance benchmark

FastZIP includes a CLI benchmark that tests every format (ZIP, 7z, TarGz, TarBz2, TarXz, TarZst, TarLz4, Gz, Bz2, Xz, Zst, LZ4) across three compression levels (Fastest, Normal, Maximum) on both compressible and incompressible 1 MB data sets. Results include compression ratio and throughput in MB/s.

```powershell
fastzip benchmark -o ./results
```

The benchmark produces a directory of compressed archives along with console output showing:

| Metric | Description |
|--------|-------------|
| Compression Ratio | output_size / input_size (lower is better) |
| Throughput (MB/s) | input data processed per second (higher is better) |
| Elapsed Time | wall-clock duration per format/level combination |

### Comparison with other tools

To compare FastZIP against 7-Zip and other installed tools, use the comparison scripts in `tools/`:

```powershell
# Windows PowerShell
.\tools\zip_compare.ps1     # Compare ZIP compression performance
.\tools\zip_perf.ps1        # Detailed ZIP performance profiling
```

These scripts run identical workloads across multiple tools and report speed, ratio, and time differences.

## Screenshots

![FastZIP main window](images/app.png)

## Build from source

Requirements: Rust toolchain (edition 2024), Windows 10+.

```powershell
git clone https://github.com/cccccyccccc/fastZIP.git
cd fastZIP
cd frontend && pnpm install && pnpm build && cd ..
cargo build --release --workspace
```

The build produces three binaries in `target/release/`:
- `fastzip.exe` — main Tauri v2 desktop GUI
- `fastzip-cli.exe` — slim CLI only
- `sfx-stub.exe` — self-extracting archive stub

## Architecture

```
src/
  archive/
    mod.rs          — shared types, mmap SIMD ZIP, compression/extraction pipeline, exclusions
    native.rs       — native Rust backend (ZIP, 7z, tar.*, gz, bz2, xz, zst, lz4)
    parallel_stream.rs — pigz-style parallel GZIP and pbzip2 multi-stream BZip2 writers
    split_reader.rs — zero-copy Seek + Read adapter over split *.001..NNN volumes
    preview.rs      — in-memory archive entry preview (text, image, hex)
    rar.rs          — RAR adapter (external unrar.exe)
    service.rs      — backend routing facade
    sfx.rs          — self-extracting archive builder
    test.rs         — parallel mmap archive integrity testing
    iso.rs          — ISO 9660 reader/extractor
    wim.rs          — WIM metadata reader
  tauri_commands/
    archive_commands.rs      — async inspect/list/test/preview/extract/compress + launch intent
    benchmark_commands.rs    — streaming benchmark runner with thread/payload config & cancellation
    file_manager_commands.rs — directory browsing, quick places, parallel stat_paths, shell reveal
    hash_commands.rs         — async single-pass SHA-256 / BLAKE3 / CRC32
    settings_commands.rs     — theme, language, presets, preferences, i18n catalogs
    update_commands.rs       — async GitHub release check
  bin/
    fastzip-cli.rs  — slim CLI binary
    sfx-stub.rs     — SFX stub binary
  amsi.rs         — Windows AMSI integration
  benchmark.rs    — compression benchmark suite
  hash.rs         — mmap + Rayon BLAKE3 / concurrent SHA-256 / CRC32 checksums
  encoding.rs     — codepage detection and conversion
  localization.rs — 12-language localization
  settings.rs     — section-preserving INI settings, preferences & presets
src-tauri/        — Tauri v2 desktop shell, launch arg parser & capabilities
frontend/         — React 18 + TS + Tailwind + TanStack Virtual + Zustand + @fontsource-variable fonts
```

## License

GPL-3.0
