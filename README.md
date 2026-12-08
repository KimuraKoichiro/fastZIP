<div align="center">

<img src="assets/fastzip-icon.svg" width="88" height="88" alt="FastZIP" />

# FastZIP

**A fast, quiet, open-source archive manager — built to stay out of your way.**

[![CI](https://github.com/cccccyccccc/fastZIP/actions/workflows/ci.yml/badge.svg)](https://github.com/cccccyccccc/fastZIP/actions/workflows/ci.yml)
[![Release](https://github.com/cccccyccccc/fastZIP/actions/workflows/release.yml/badge.svg)](https://github.com/cccccyccccc/fastZIP/actions/workflows/release.yml)
[![License: GPL-3.0](https://img.shields.io/badge/License-GPL--3.0-4f5ae6.svg)](LICENSE)
![Platform](https://img.shields.io/badge/Platform-Windows%20%7C%20macOS%20%7C%20Linux-18181b.svg)

[English](README.md) · [简体中文](docs/README_zh.md) · [日本語](docs/README_ja.md) · [한국어](docs/README_ko.md) · [Français](docs/README_fr.md) · [Deutsch](docs/README_de.md) · [Español](docs/README_es.md) · [Italiano](docs/README_it.md) · [Português](docs/README_pt-BR.md) · [Русский](docs/README_ru.md) · [العربية](docs/README_ar.md) · [Türkçe](docs/README_tr.md)

</div>

---

FastZIP is a lightweight, ad-free desktop archiver powered by a native multi-core Rust engine. Open huge archives in an instant, preview files with a tap of the Spacebar, extract cleanly without littering your folders, and pack files at full hardware speed — with zero bloat, zero nag screens, and a calm native interface across **Windows, macOS, and Linux**.

## Why FastZIP?

- **Clean, Focused Workspace** — Two clear modes (**Browse** & **Pack**), no bloated sidebars, no ads, and automatic Light / Dark appearance that matches your system.
- **Full Multi-Core Speed** — Engineered to saturate modern multi-core CPUs and NVMe SSDs across ZIP, 7Z, TAR.ZST, TAR.GZ, TAR.BZ2, TAR.XZ, and TAR.LZ4, for both compression and extraction.
- **Smart Extract (Zero Folder Mess)** — Automatically detects whether an archive already wraps its files in a single folder so your Desktop or Downloads folder never explodes with loose files.
- **Instant Spacebar QuickLook** — Browse archives without extracting to disk. Tap **Space** (or use `↑` / `↓`) to inspect source code, text, images, or binary hex dumps directly in memory, and extract only the files you need.
- **One-Click Garbled Filename Fix** — Switch effortlessly between `Auto`, `UTF-8`, `GBK`, `Shift-JIS`, `EUC-KR`, and `Windows-1251` when opening legacy cross-platform archives.
- **Clean Extract (Skip OS Junk)** — Automatically spots `__MACOSX`, `.DS_Store`, `Thumbs.db`, and `desktop.ini` clutter inside an archive and lets you extract cleanly without them.
- **Everyday Essentials Included** — Password-protected AES encryption (including 7Z filename hiding), split-volume creation & seamless `.001` reading, archive integrity verification, fast `BLAKE3` / `SHA-256` / `CRC-32` checksums, optional Windows Defender AMSI scanning, and a **1-click Windows Explorer right-click menu** toggle in Settings.

## Performance Highlights

FastZIP is built in native Rust from the ground up to make the most of every logical core on your machine:

- **Parallel Everywhere** — Multi-threaded ZIP, 7Z (with native executable filtering), Zstandard, GZIP, BZip2, XZ, and LZ4 compression & decompression — no single-core bottlenecks on large bundles or thousands of small files.
- **Zero-Copy & Streaming I/O** — Reads split volumes (`*.001`, `*.002`, ...) directly without temporary concatenation, pipelines extraction with disk writes, and computes `BLAKE3`, `SHA-256`, and `CRC-32` checksums simultaneously in a single pass.
- **PGO-Optimized Releases** — Official Windows and Linux release binaries are built with Profile-Guided Optimization for peak real-world throughput and instant startup.

## Supported Formats

| Format | Extensions | Compress | Extract | Password / Encryption | Split Volumes |
| :--- | :--- | :---: | :---: | :---: | :---: |
| **ZIP** | `.zip` | Yes | Yes | Yes (AES) | Yes |
| **7-Zip** | `.7z` | Yes | Yes | Yes (AES + filenames) | Yes |
| **Zstandard** | `.tar.zst`, `.tzst`, `.zst` | Yes | Yes | — | — |
| **Gzip** | `.tar.gz`, `.tgz`, `.gz` | Yes | Yes | — | — |
| **Bzip2** | `.tar.bz2`, `.tbz2`, `.bz2` | Yes | Yes | — | — |
| **XZ** | `.tar.xz`, `.txz`, `.xz` | Yes | Yes | — | — |
| **LZ4** | `.tar.lz4`, `.tlz4`, `.lz4` | Yes | Yes | — | — |
| **Tar** | `.tar` | Yes | Yes | — | — |
| **ISO 9660** | `.iso` | No | Yes | — | — |
| **WIM** | `.wim` | No | List | — | — |
| **RAR** | `.rar` | No | Yes¹ | Yes¹ | Yes¹ |

> ¹ RAR extraction uses an existing `unrar` / `rar` executable on your system if installed.

## Download & Quick Start

1. Download the latest installer or portable archive for **Windows**, **macOS**, or **Linux** from [**GitHub Releases**](https://github.com/cccccyccccc/fastZIP/releases).
2. Drag and drop any archive onto the window to inspect or extract, or drop files and folders to pack them.
3. *(Optional on Windows)* Open **Settings (`Ctrl+,`)** and turn on **Windows Context Menu** in one click — no administrator prompt required — to add **Smart Extract** and **Compress with FastZIP** right inside File Explorer.

<details>
<summary>Standalone CLI Quick Reference (<code>fastzip</code> / <code>fastzip-cli</code>)</summary>

FastZIP also ships a fast, zero-GUI command-line binary (`fastzip-cli`) for scripts, servers, and benchmarks:

```bash
# List archive contents (including stdin or legacy codepages)
fastzip-cli list archive.zip
fastzip-cli list legacy.zip --codepage 932

# Smart extract, test integrity, or compute checksums
fastzip-cli extract archive.zip -o ./output
fastzip-cli test archive.7z --password secret
fastzip-cli checksum payload.bin --algo blake3

# Multi-core compress with optional encryption, split volumes, or exclusions
fastzip-cli compress ./folder -o output.zip
fastzip-cli compress ./folder -o output.7z --level maximum --password secret --encrypt-file-names
fastzip-cli compress ./folder -o backup.tar.zst --threads 16

# Built-in hardware codec benchmark & archive diff
fastzip-cli benchmark -o ./results
fastzip-cli diff v1.zip v2.zip
```

</details>

<details>
<summary>Build from Source</summary>

Requires **Rust** (Edition 2024), **Node.js 22+**, and **pnpm 10+**.

```bash
git clone https://github.com/cccccyccccc/fastZIP.git
cd fastZIP

cd frontend && pnpm install --frozen-lockfile && pnpm build && cd ..
cargo build --release --workspace
```

For headless servers or containers (CLI only, no GUI dependencies):

```bash
cargo build --release --no-default-features --bin fastzip-cli
```

</details>

## Contributing & License

- **Changelog:** [CHANGELOG.md](CHANGELOG.md)
- **Contributing:** [CONTRIBUTING.md](CONTRIBUTING.md)
- **Security Policy:** [SECURITY.md](SECURITY.md)
- **License:** [GNU General Public License v3.0](LICENSE)
