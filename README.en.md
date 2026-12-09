# FastZIP Next Generation

This fork adds content-based archive detection and two extraction destinations. Run `fastzip-cli extract UPDATE --here` to unpack alongside the input, or use `--to-folder` to reserve a new numbered folder on collision. Both preserve the original and all member directories. The new modes require an output filesystem with hard-link support. Use `fastzip-cli formats --json` for current capabilities.

Preview downloads belong to [this fork](https://github.com/KimuraKoichiro/fastZIP/releases). Windows 11 Explorer and RustWindowsMenu desktop interaction await verification. The upstream documentation and its historical benchmarks follow.

<div align="center">

<img src="assets/fastzip-icon.png" width="96" height="96" alt="FastZIP" />

# FastZIP

**A fast, quiet, open-source archive manager — built to stay out of your way.**

[![CI](https://github.com/cccccyccccc/fastZIP/actions/workflows/ci.yml/badge.svg)](https://github.com/cccccyccccc/fastZIP/actions/workflows/ci.yml)
[![Release](https://github.com/cccccyccccc/fastZIP/actions/workflows/release.yml/badge.svg)](https://github.com/cccccyccccc/fastZIP/actions/workflows/release.yml)
[![License: GPL-3.0](https://img.shields.io/badge/License-GPL--3.0-2968f5.svg)](LICENSE)
![Platform](https://img.shields.io/badge/Platform-Windows%20%7C%20macOS%20%7C%20Linux-18181b.svg)

[**Download Latest Release**](https://github.com/cccccyccccc/fastZIP/releases) · [Benchmarks](#benchmarks) · [Supported Formats](#supported-formats)

[English](README.md) · [简体中文](docs/README_zh.md) · [日本語](docs/README_ja.md) · [한국어](docs/README_ko.md) · [Français](docs/README_fr.md) · [Deutsch](docs/README_de.md) · [Español](docs/README_es.md) · [Italiano](docs/README_it.md) · [Português](docs/README_pt-BR.md) · [Русский](docs/README_ru.md) · [العربية](docs/README_ar.md) · [Türkçe](docs/README_tr.md)

</div>

---

FastZIP is a lightweight, ad-free desktop archiver powered by a native multi-core Rust engine. Open huge archives in an instant, preview files with a tap of the Spacebar, extract cleanly without littering your folders, and compress at full hardware speed — with zero bloat, zero nag screens, and a calm native interface across **Windows, macOS, and Linux**.

| Peak Single-File ZIP Extract | Peak ZIP Integrity Test | vs. Bandizip (512 MB ZIP Extract) | vs. 7-Zip (512 MB ZIP Extract) |
| :---: | :---: | :---: | :---: |
| **`2,448.6 MB/s`** | **`3,080.2 MB/s`** | **`4.21×` faster** | **`5.48×` faster** |

<sub>Measured on Windows 11 · AMD Ryzen 9 7940HX (16C/32T) · NVMe, full disk extraction (`fastzip-cli 0.3.0`). See full tables below.</sub>

---

## Why FastZIP?

- **Minimal Two-Mode Workspace** — Only **Browse** & **Pack** in the header, zero cluttered sidebars, zero ads, and automatic Light / Dark glass appearance matching your OS.
- **Full Multi-Core Speed Everywhere** — Parallel compression, decompression, and integrity checking across ZIP, 7Z (with native x86 executable filtering), Zstandard, GZIP, BZip2, XZ, and LZ4 — even for single large `.zip` and `.gz` files.
- **Smart Extract (Zero Folder Mess)** — Automatically detects whether an archive wraps its contents in a single root folder so your Desktop or Downloads folder never explodes with loose files.
- **Instant Spacebar QuickLook** — Inspect source code, text, images, or binary hex dumps directly in memory (navigate live with `↑` / `↓`), and extract only the files you want.
- **One-Click Garbled Filename Fix** — Switch effortlessly between `Auto`, `UTF-8`, `GBK`, `Shift-JIS`, `EUC-KR`, and `Windows-1251` when opening cross-region archives.
- **Clean Extract (Skip OS Junk)** — Automatically spots `__MACOSX`, `.DS_Store`, `Thumbs.db`, and `desktop.ini` clutter and skips them on extraction.
- **Everyday Essentials Included** — Password-protected AES encryption (including 7Z filename hiding), split-volume creation & seamless `*.001` reading without temp copies, integrity testing, fast single-pass `BLAKE3` / `SHA-256` / `CRC-32` checksums, optional Windows Defender AMSI scanning, and a **1-click Windows Explorer right-click menu** toggle in Settings.

---

## Benchmarks

### 1. Desktop Workstation (`Windows 11 · AMD Ryzen 9 7940HX 16C/32T · NVMe`)

Head-to-head comparison at balanced default levels (`fastzip --level normal`, `Bandizip 7.19 -l:5`, `7-Zip 21.07 -mx=5 -mmt=on`) with full disk I/O and extracted file verification:

| Workload | Task | FastZIP | Bandizip 7.19 | 7-Zip 21.07 | Speedup |
| :--- | :--- | ---: | ---: | ---: | :--- |
| **512 MB Single Log** | ZIP Extract | **209.1 ms** (`2,448.6 MB/s`) | 880.0 ms (`581.8 MB/s`) | 1,146.7 ms (`446.5 MB/s`) | **4.21×** Bandizip · **5.48×** 7-Zip |
| **128 MB Single Log** | ZIP Compress | **255.8 ms** (`500.5 MB/s`) | 403.7 ms (`317.1 MB/s`) | 9,209.7 ms (`13.9 MB/s`) | **1.58×** Bandizip · **36.0×** 7-Zip |
| **128 MB Single Log** | ZIP Extract | **111.8 ms** (`1,144.9 MB/s`) | 340.6 ms (`375.8 MB/s`) | 387.5 ms (`330.4 MB/s`) | **3.05×** Bandizip · **3.47×** 7-Zip |
| **Mixed Project** (62.87 MB, 322 files) | ZIP Compress | **218.2 ms** (`288.2 MB/s`) | 424.0 ms (`148.3 MB/s`) | 953.9 ms (`65.9 MB/s`) | **1.94×** Bandizip · **4.37×** 7-Zip |
| **Mixed Project** (62.87 MB, 322 files) | ZIP Extract | **153.9 ms** (`408.6 MB/s`) | 492.5 ms (`127.7 MB/s`) | 442.3 ms (`142.1 MB/s`) | **3.20×** Bandizip · **2.87×** 7-Zip |
| **Mixed Project** (62.87 MB, 322 files) | 7Z Compress | **2,752.0 ms** (`22.8 MB/s`) | 4,250.1 ms (`14.8 MB/s`) | 3,105.3 ms (`20.2 MB/s`) | **1.54×** Bandizip · **1.13×** 7-Zip |
| **Mixed Project** (62.87 MB, 322 files) | 7Z Extract | **335.9 ms** (`187.2 MB/s`) | 558.2 ms (`112.6 MB/s`) | 482.9 ms (`130.2 MB/s`) | **1.66×** Bandizip · **1.44×** 7-Zip |
| **2,000 Small Files** (8.21 MB) | ZIP Compress | **132.2 ms** (`62.1 MB/s`) | 389.3 ms (`21.1 MB/s`) | 299.5 ms (`27.4 MB/s`) | **2.94×** Bandizip · **2.27×** 7-Zip |
| **2,000 Small Files** (8.21 MB) | ZIP Extract | **585.1 ms** (`14.0 MB/s`) | 1,316.3 ms (`6.2 MB/s`) | 1,784.6 ms (`4.6 MB/s`) | **2.25×** Bandizip · **3.05×** 7-Zip |
| **2,000 Small Files** (8.21 MB) | 7Z Compress | **217.2 ms** (`37.8 MB/s`) | 323.3 ms (`25.4 MB/s`) | 273.2 ms (`30.1 MB/s`) | **1.49×** Bandizip · **1.26×** 7-Zip |
| **2,000 Small Files** (8.21 MB) | 7Z Extract | **632.2 ms** (`13.0 MB/s`) | 1,293.4 ms (`6.3 MB/s`) | 1,532.3 ms (`5.4 MB/s`) | **2.05×** Bandizip · **2.42×** 7-Zip |

### 2. Streaming Formats, High-Ratio Codecs & Checksums (Same Workstation)

| Workload | Format / Algorithm | Compress / Hash | Extract / Test | vs. 7-Zip 21.07 |
| :--- | :--- | ---: | ---: | :--- |
| **512 MB Single Log** | `ZIP` (`test` verify) | 782.2 ms (`654.6 MB/s`) | **166.2 ms (`3,080.2 MB/s`)** | — |
| **512 MB Single Log** | `GZ` (parallel single-member) | 700.2 ms (`731.2 MB/s`) | **505.8 ms (`1,012.3 MB/s`)** extract · **315.3 ms (`1,623.9 MB/s`)** test | — |
| **512 MB Single Log** | `ZST` (multi-frame parallel) | 755.8 ms (`677.5 MB/s`, 5.46%) | **339.3 ms (`1,509.0 MB/s`)** | — |
| **512 MB Single Log** | `LZ4` (parallel blocks) | **386.5 ms (`1,324.8 MB/s`)** | 453.8 ms (`1,128.2 MB/s`) | — |
| **128 MB Single Log** | `BZ2` | 1,227.0 ms (`104.3 MB/s`) | **237.5 ms (`538.9 MB/s`)** | **1.74×** compress · **4.90×** extract |
| **128 MB Single Log** | `XZ` | 5,208.9 ms (`24.6 MB/s`) | **169.8 ms (`753.8 MB/s`)** | **3.21×** compress · **1.65×** extract |
| **128 MB Single Log** | `BLAKE3` / `SHA-256` / `CRC-32` | **92.7 ms** / **137.2 ms** / **76.0 ms** | — | `SHA-256`: **1.11×** faster than 7-Zip (`152.3 ms`) |
| **Mixed Project** (322 files) | `TAR.LZ4` / `TAR.ZST` / `TAR.GZ` | 137.2 / 289.2 / 155.5 ms | **175.6 / 192.9 / 186.9 ms** | — |

### 3. Cross-Platform CI Summary (`Linux` · `macOS` · `Windows`)

Verified in GitHub Actions workflow run [`48220774504`](https://github.com/cccccyccccc/fastZIP/actions/runs/48220774504) (`fastzip-cli` at `08b57b6` vs system `7z`):

| Workload | Case | Linux x86_64 (4C) | macOS arm64 (3C) | Windows AMD64 (4C) |
| :--- | :--- | ---: | ---: | ---: |
| **Mixed Project** (~60 MB, 322 files) | ZIP Compress | **296.9 MB/s** (`5.05×` 7z) | **279.9 MB/s** (`3.49×` 7z) | **322.0 MB/s** (`4.73×` 7z) |
| **Mixed Project** (~60 MB, 322 files) | ZIP Extract | **864.5 MB/s** (`2.56×` 7z) | **627.0 MB/s** (`3.10×` 7z) | **457.7 MB/s** (`3.05×` 7z) |
| **Mixed Project** (~60 MB, 322 files) | `TAR.ZST` / `TAR.GZ` Extract | **1,245.6** / **1,043.3 MB/s** | **754.2** / **690.5 MB/s** | **394.4** / **337.3 MB/s** |
| **128 MB Single Log** | ZIP Extract | **1,675.1 MB/s** | 582.5 MB/s | **1,776.3 MB/s** |
| **128 MB Single Log** | `ZST` / `LZ4` / `GZ` Extract | **1,491.4 / 1,430.9 / 1,304.5 MB/s** | **2,059.9 / 1,171.8 / 936.2 MB/s** | **1,488.0 / 1,370.4 / 1,280.4 MB/s** |
| **128 MB Single Log** | `XZ` Compress | **12.5 MB/s** (`3.43×` 7z) | **10.1 MB/s** (`2.39×` 7z) | **10.9 MB/s** (`3.81×` 7z) |
| **128 MB Single Log** | `BZ2` Extract | **518.8 MB/s** (`4.80×` 7z) | **265.1 MB/s** (`1.94×` 7z) | **636.3 MB/s** (`5.44×` 7z) |
| **2,000 Small Files** (8.21 MB) | ZIP Extract | **50.8 ms** (`2.44×` 7z) | **197.5 ms** (`1.83×` 7z) | **496.1 ms** (`7.95×` 7z) |
| **2,000 Small Files** (8.21 MB) | 7Z Extract | **92.6 ms** (`1.09×` 7z) | **165.9 ms** (`1.81×` 7z) | **911.6 ms** (`1.81×` 7z) |

<details>
<summary>Full Raw CI Tables (Linux, Windows, macOS — GitHub Actions Run 48220774504)</summary>

#### Linux (`x86_64`, 4 logical cores · `/usr/bin/7z`)

- Corpora: mixed `61.32 MB` (322 files), single `128.00 MB`, small `8.21 MB` (2,000 files)

| Scenario | Case | Tool | Median (ms) | Throughput (MB/s) | Output |
| :--- | :--- | :--- | ---: | ---: | :--- |
| S1 | ZIP compress | `fastzip` | 206.5 | 296.9 | 11.22 MB (18.29%) |
| S1 | ZIP extract | `fastzip` | 70.9 | 864.5 | — |
| S1 | 7Z compress | `fastzip` | 2969.4 | 20.7 | 7.63 MB (12.45%) |
| S1 | 7Z extract | `fastzip` | 257.6 | 238.0 | — |
| S1 | TAR.GZ compress | `fastzip` | 189.8 | 323.1 | 11.54 MB (18.82%) |
| S1 | TAR.GZ extract | `fastzip` | 58.8 | 1043.3 | — |
| S1 | TAR.LZ4 compress | `fastzip` | 58.9 | 1040.9 | 14.13 MB (23.05%) |
| S1 | TAR.LZ4 extract | `fastzip` | 53.6 | 1144.0 | — |
| S1 | TAR.ZST compress | `fastzip` | 246.8 | 248.5 | 9.15 MB (14.92%) |
| S1 | TAR.ZST extract | `fastzip` | 49.2 | 1245.6 | — |
| S1 | TAR.BZ2 compress | `fastzip` | 1830.2 | 33.5 | 10.13 MB (16.51%) |
| S1 | TAR.BZ2 extract | `fastzip` | 123.9 | 495.1 | — |
| S1 | TAR.XZ compress | `fastzip` | 4097.6 | 15.0 | 7.72 MB (12.59%) |
| S1 | TAR.XZ extract | `fastzip` | 204.4 | 300.0 | — |
| S1 | ZIP test | `fastzip` | 40.7 | 1505.8 | — |
| S1 | ZIP compress | `7z` | 1043.4 | 58.8 | 10.94 MB (17.84%) |
| S1 | ZIP extract | `7z` | 181.9 | 337.1 | — |
| S1 | 7Z compress | `7z` | 3692.9 | 16.6 | 5.09 MB (8.30%) |
| S1 | 7Z extract | `7z` | 244.1 | 251.2 | — |
| S2 | ZIP compress | `fastzip` | 576.9 | 221.9 | 29.45 MB (23.00%) |
| S2 | ZIP extract | `fastzip` | 76.4 | 1675.1 | — |
| S2 | GZ compress | `fastzip` | 611.7 | 209.3 | 29.45 MB (23.01%) |
| S2 | GZ extract | `fastzip` | 98.1 | 1304.5 | — |
| S2 | BZ2 compress | `fastzip` | 2997.1 | 42.7 | 20.69 MB (16.16%) |
| S2 | BZ2 extract | `fastzip` | 246.7 | 518.8 | — |
| S2 | XZ compress | `fastzip` | 10221.2 | 12.5 | 2.86 MB (2.23%) |
| S2 | XZ extract | `fastzip` | 172.3 | 742.9 | — |
| S2 | LZ4 compress | `fastzip` | 136.8 | 935.4 | 42.40 MB (33.13%) |
| S2 | LZ4 extract | `fastzip` | 89.5 | 1430.9 | — |
| S2 | ZST compress | `fastzip` | 419.6 | 305.1 | 7.04 MB (5.50%) |
| S2 | ZST extract | `fastzip` | 85.8 | 1491.4 | — |
| S2 | Checksum BLAKE3 | `fastzip` | 66.8 | 1916.5 | — |
| S2 | Checksum SHA256 | `fastzip` | 88.1 | 1452.8 | — |
| S2 | Checksum CRC32 | `fastzip` | 52.5 | 2437.8 | — |
| S2 | XZ compress | `7z` | 35096.4 | 3.6 | 1.76 MB (1.38%) |
| S2 | XZ extract | `7z` | 408.1 | 313.7 | — |
| S2 | BZ2 compress | `7z` | 3394.5 | 37.7 | 20.04 MB (15.66%) |
| S2 | BZ2 extract | `7z` | 1183.3 | 108.2 | — |
| S2 | Checksum SHA256 | `7z` | 99.4 | 1287.2 | — |
| S3 | ZIP compress | `fastzip` | 45.6 | 180.2 | 1.03 MB (12.57%) |
| S3 | ZIP extract | `fastzip` | 50.8 | 161.5 | — |
| S3 | 7Z compress | `fastzip` | 87.2 | 94.2 | 0.11 MB (1.28%) |
| S3 | 7Z extract | `fastzip` | 92.6 | 88.7 | — |
| S3 | TAR.GZ compress | `fastzip` | 34.4 | 238.8 | 0.28 MB (3.43%) |
| S3 | TAR.GZ extract | `fastzip` | 87.5 | 93.8 | — |
| S3 | ZIP test | `fastzip` | 6.6 | 1249.0 | — |
| S3 | ZIP compress | `7z` | 167.2 | 49.1 | 1.14 MB (13.90%) |
| S3 | ZIP extract | `7z` | 124.1 | 66.2 | — |
| S3 | 7Z compress | `7z` | 171.4 | 47.9 | 0.10 MB (1.26%) |
| S3 | 7Z extract | `7z` | 101.1 | 81.3 | — |

#### Windows (`Server 2025 AMD64`, 4 logical cores · `7z.exe`)

- Corpora: mixed `62.99 MB` (322 files), single `128.00 MB`, small `8.21 MB` (2,000 files)

| Scenario | Case | Tool | Median (ms) | Throughput (MB/s) | Output |
| :--- | :--- | :--- | ---: | ---: | :--- |
| S1 | ZIP compress | `fastzip` | 195.6 | 322.0 | 11.27 MB (17.89%) |
| S1 | ZIP extract | `fastzip` | 137.6 | 457.7 | — |
| S1 | 7Z compress | `fastzip` | 3294.9 | 19.1 | 7.36 MB (11.68%) |
| S1 | 7Z extract | `fastzip` | 245.7 | 256.4 | — |
| S1 | TAR.GZ compress | `fastzip` | 164.9 | 382.1 | 11.65 MB (18.49%) |
| S1 | TAR.GZ extract | `fastzip` | 186.8 | 337.3 | — |
| S1 | TAR.LZ4 compress | `fastzip` | 72.1 | 873.7 | 14.28 MB (22.66%) |
| S1 | TAR.LZ4 extract | `fastzip` | 242.6 | 259.7 | — |
| S1 | TAR.ZST compress | `fastzip` | 232.4 | 271.0 | 9.21 MB (14.62%) |
| S1 | TAR.ZST extract | `fastzip` | 159.7 | 394.4 | — |
| S1 | TAR.BZ2 compress | `fastzip` | 1689.7 | 37.3 | 10.29 MB (16.34%) |
| S1 | TAR.BZ2 extract | `fastzip` | 257.8 | 244.3 | — |
| S1 | TAR.XZ compress | `fastzip` | 4346.7 | 14.5 | 7.74 MB (12.29%) |
| S1 | TAR.XZ extract | `fastzip` | 328.4 | 191.8 | — |
| S1 | ZIP test | `fastzip` | 48.1 | 1309.3 | — |
| S1 | ZIP compress | `7z` | 924.6 | 68.1 | 11.04 MB (17.52%) |
| S1 | ZIP extract | `7z` | 419.5 | 150.2 | — |
| S1 | 7Z compress | `7z` | 3384.3 | 18.6 | 5.01 MB (7.95%) |
| S1 | 7Z extract | `7z` | 456.0 | 138.2 | — |
| S2 | ZIP compress | `fastzip` | 533.2 | 240.1 | 29.45 MB (23.00%) |
| S2 | ZIP extract | `fastzip` | 72.1 | 1776.3 | — |
| S2 | GZ compress | `fastzip` | 513.2 | 249.4 | 29.45 MB (23.01%) |
| S2 | GZ extract | `fastzip` | 100.0 | 1280.4 | — |
| S2 | BZ2 compress | `fastzip` | 2385.0 | 53.7 | 20.69 MB (16.16%) |
| S2 | BZ2 extract | `fastzip` | 201.2 | 636.3 | — |
| S2 | XZ compress | `fastzip` | 11733.7 | 10.9 | 2.86 MB (2.23%) |
| S2 | XZ extract | `fastzip` | 150.3 | 851.9 | — |
| S2 | LZ4 compress | `fastzip` | 105.7 | 1210.6 | 42.40 MB (33.13%) |
| S2 | LZ4 extract | `fastzip` | 93.4 | 1370.4 | — |
| S2 | ZST compress | `fastzip` | 419.4 | 305.2 | 7.04 MB (5.50%) |
| S2 | ZST extract | `fastzip` | 86.0 | 1488.0 | — |
| S2 | Checksum BLAKE3 | `fastzip` | 40.2 | 3186.5 | — |
| S2 | Checksum SHA256 | `fastzip` | 86.8 | 1475.2 | — |
| S2 | Checksum CRC32 | `fastzip` | 31.1 | 4117.9 | — |
| S2 | XZ compress | `7z` | 44680.9 | 2.9 | 1.76 MB (1.38%) |
| S2 | XZ extract | `7z` | 384.0 | 333.3 | — |
| S2 | BZ2 compress | `7z` | 3102.7 | 41.3 | 20.04 MB (15.66%) |
| S2 | BZ2 extract | `7z` | 1093.6 | 117.0 | — |
| S2 | Checksum SHA256 | `7z` | 144.5 | 886.0 | — |
| S3 | ZIP compress | `fastzip` | 66.3 | 123.9 | 1.03 MB (12.57%) |
| S3 | ZIP extract | `fastzip` | 496.1 | 16.6 | — |
| S3 | 7Z compress | `fastzip` | 139.2 | 59.0 | 0.10 MB (1.25%) |
| S3 | 7Z extract | `fastzip` | 911.6 | 9.0 | — |
| S3 | TAR.GZ compress | `fastzip` | 75.2 | 109.2 | 0.28 MB (3.43%) |
| S3 | TAR.GZ extract | `fastzip` | 2449.2 | 3.4 | — |
| S3 | ZIP test | `fastzip` | 16.7 | 491.1 | — |
| S3 | ZIP compress | `7z` | 184.0 | 44.6 | 1.14 MB (13.90%) |
| S3 | ZIP extract | `7z` | 3941.5 | 2.1 | — |
| S3 | 7Z compress | `7z` | 280.6 | 29.3 | 0.10 MB (1.23%) |
| S3 | 7Z extract | `7z` | 1653.9 | 5.0 | — |

#### macOS (`Apple Silicon arm64`, 3 logical cores · `/opt/homebrew/bin/7z`)

- Corpora: mixed `57.18 MB` (322 files), single `128.00 MB`, small `8.21 MB` (2,000 files)

| Scenario | Case | Tool | Median (ms) | Throughput (MB/s) | Output |
| :--- | :--- | :--- | ---: | ---: | :--- |
| S1 | ZIP compress | `fastzip` | 204.3 | 279.9 | 9.95 MB (17.39%) |
| S1 | ZIP extract | `fastzip` | 91.2 | 627.0 | — |
| S1 | 7Z compress | `fastzip` | 2798.6 | 20.4 | 4.33 MB (7.56%) |
| S1 | 7Z extract | `fastzip` | 195.3 | 292.7 | — |
| S1 | TAR.GZ compress | `fastzip` | 151.5 | 377.4 | 10.30 MB (18.01%) |
| S1 | TAR.GZ extract | `fastzip` | 82.8 | 690.5 | — |
| S1 | TAR.LZ4 compress | `fastzip` | 55.3 | 1034.6 | 12.23 MB (21.39%) |
| S1 | TAR.LZ4 extract | `fastzip` | 90.0 | 635.4 | — |
| S1 | TAR.ZST compress | `fastzip` | 196.5 | 291.0 | 8.02 MB (14.02%) |
| S1 | TAR.ZST extract | `fastzip` | 75.8 | 754.2 | — |
| S1 | TAR.BZ2 compress | `fastzip` | 1938.4 | 29.5 | 9.00 MB (15.74%) |
| S1 | TAR.BZ2 extract | `fastzip` | 217.6 | 262.8 | — |
| S1 | TAR.XZ compress | `fastzip` | 3553.7 | 16.1 | 4.33 MB (7.57%) |
| S1 | TAR.XZ extract | `fastzip` | 166.1 | 344.2 | — |
| S1 | ZIP test | `fastzip` | 34.6 | 1650.4 | — |
| S1 | ZIP compress | `7z` | 713.3 | 80.2 | 9.75 MB (17.05%) |
| S1 | ZIP extract | `7z` | 282.3 | 202.5 | — |
| S1 | 7Z compress | `7z` | 4063.6 | 14.1 | 4.32 MB (7.56%) |
| S1 | 7Z extract | `7z` | 345.1 | 165.7 | — |
| S2 | ZIP compress | `fastzip` | 577.2 | 221.8 | 29.45 MB (23.00%) |
| S2 | ZIP extract | `fastzip` | 219.7 | 582.5 | — |
| S2 | GZ compress | `fastzip` | 588.8 | 217.4 | 29.45 MB (23.01%) |
| S2 | GZ extract | `fastzip` | 136.7 | 936.2 | — |
| S2 | BZ2 compress | `fastzip` | 2781.2 | 46.0 | 20.69 MB (16.16%) |
| S2 | BZ2 extract | `fastzip` | 482.8 | 265.1 | — |
| S2 | XZ compress | `fastzip` | 12698.7 | 10.1 | 2.86 MB (2.23%) |
| S2 | XZ extract | `fastzip` | 266.6 | 480.1 | — |
| S2 | LZ4 compress | `fastzip` | 104.5 | 1224.8 | 42.40 MB (33.13%) |
| S2 | LZ4 extract | `fastzip` | 109.2 | 1171.8 | — |
| S2 | ZST compress | `fastzip` | 344.1 | 372.0 | 7.04 MB (5.50%) |
| S2 | ZST extract | `fastzip` | 62.1 | 2059.9 | — |
| S2 | Checksum BLAKE3 | `fastzip` | 65.5 | 1952.8 | — |
| S2 | Checksum SHA256 | `fastzip` | 87.1 | 1468.9 | — |
| S2 | Checksum CRC32 | `fastzip` | 32.7 | 3909.1 | — |
| S2 | XZ compress | `7z` | 30344.2 | 4.2 | 1.68 MB (1.31%) |
| S2 | XZ extract | `7z` | 517.7 | 247.2 | — |
| S2 | BZ2 compress | `7z` | 4443.2 | 28.8 | 20.04 MB (15.66%) |
| S2 | BZ2 extract | `7z` | 937.9 | 136.5 | — |
| S2 | Checksum SHA256 | `7z` | 510.5 | 250.7 | — |
| S3 | ZIP compress | `fastzip` | 60.8 | 135.1 | 1.03 MB (12.57%) |
| S3 | ZIP extract | `fastzip` | 197.5 | 41.6 | — |
| S3 | 7Z compress | `fastzip` | 113.8 | 72.2 | 0.11 MB (1.35%) |
| S3 | 7Z extract | `fastzip` | 165.9 | 49.5 | — |
| S3 | TAR.GZ compress | `fastzip` | 49.7 | 165.1 | 0.28 MB (3.43%) |
| S3 | TAR.GZ extract | `fastzip` | 144.2 | 57.0 | — |
| S3 | ZIP test | `fastzip` | 8.4 | 980.0 | — |
| S3 | ZIP compress | `7z` | 145.2 | 56.6 | 1.14 MB (13.90%) |
| S3 | ZIP extract | `7z` | 362.3 | 22.7 | — |
| S3 | 7Z compress | `7z` | 312.8 | 26.3 | 0.10 MB (1.21%) |
| S3 | 7Z extract | `7z` | 300.3 | 27.4 | — |

</details>

**Methodology & Reproducibility:** Every run performs 1 untimed warmup followed by median of 3 timed runs (or 2 runs for slower `>1.2 s` codecs) writing real files to disk and verifying extracted file counts. All tools use balanced default levels (`fastzip --level normal`, `7z -mx=5 -mmt=on`, `bz -l:5`). Built-in hardware codec benchmark: `fastzip-cli benchmark`. Full CI script: [`.github/workflows/benchmark.yml`](.github/workflows/benchmark.yml).

---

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

---

## Download & Quick Start

1. Download the latest installer or portable archive for **Windows**, **macOS**, or **Linux** from [**GitHub Releases**](https://github.com/cccccyccccc/fastZIP/releases).
2. Drag and drop any archive onto the window to inspect or extract, or drop files and folders to pack them.
3. *(Optional on Windows)* Open **Settings (`Ctrl+,`)** and enable **Windows Context Menu** in one click — no administrator prompt required — to add **Smart Extract** and **Compress with FastZIP** directly in File Explorer.

| Shortcut | Action |
| :--- | :--- |
| `Space` | Open / close QuickLook preview |
| `↑` / `↓` | Move selection (updates open QuickLook live) |
| `Ctrl+K` | Open Command Palette |
| `Ctrl+,` | Open Settings |

<details>
<summary>Standalone CLI Quick Reference (<code>fastzip-cli</code>)</summary>

FastZIP also ships a fast, zero-GUI command-line binary (`fastzip-cli`) for scripts, servers, and benchmarks:

```bash
# List archive contents (including legacy codepages)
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
