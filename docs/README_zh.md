<div align="center">

<img src="../assets/fastzip-icon.png" width="96" height="96" alt="FastZIP" />

# FastZIP

**轻巧、纯粹、全核极速的开源解压缩工具。**

[![CI](https://github.com/cccccyccccc/fastZIP/actions/workflows/ci.yml/badge.svg)](https://github.com/cccccyccccc/fastZIP/actions/workflows/ci.yml)
[![Release](https://github.com/cccccyccccc/fastZIP/actions/workflows/release.yml/badge.svg)](https://github.com/cccccyccccc/fastZIP/actions/workflows/release.yml)
[![License: GPL-3.0](https://img.shields.io/badge/License-GPL--3.0-2968f5.svg)](../LICENSE)
![Platform](https://img.shields.io/badge/Platform-Windows%20%7C%20macOS%20%7C%20Linux-18181b.svg)

[**下载最新版**](https://github.com/cccccyccccc/fastZIP/releases) · [性能实测](#性能实测) · [支持格式](#支持格式)

[English](../README.md) · **简体中文** · [日本語](README_ja.md) · [한국어](README_ko.md) · [Français](README_fr.md) · [Deutsch](README_de.md) · [Español](README_es.md) · [Italiano](README_it.md) · [Português](README_pt-BR.md) · [Русский](README_ru.md) · [العربية](README_ar.md) · [Türkçe](README_tr.md)

</div>

---

FastZIP 是一款无广告、零打扰的桌面压缩与归档工具：界面克制耐看，底层由原生多线程 Rust 引擎驱动。拖入压缩包即可秒开浏览，按空格键免解压直接预览代码和图片，一键智能解压不炸桌面，并且横跨 **Windows / macOS / Linux** 原生运行。

| 单大文件 ZIP 解压峰值 | ZIP 完整性校验峰值 | 对比 Bandizip（512 MB ZIP 解压） | 对比 7-Zip（512 MB ZIP 解压） |
| :---: | :---: | :---: | :---: |
| **`2,448.6 MB/s`** | **`3,080.2 MB/s`** | **快 `4.21×`** | **快 `5.48×`** |

<sub>实测平台：Windows 11 · AMD Ryzen 9 7940HX（16 核 32 线程）· NVMe 固态硬盘，完整落盘并校验文件数（`fastzip-cli 0.3.0`）。完整数据见下方表格。</sub>

---

## 核心亮点

- **小而美的双模式工作台** — 顶栏仅保留 **「浏览」** 与 **「打包」** 两个清晰模式，告别杂乱菜单与弹窗广告，支持跟随系统的纯净浅色与深色玻璃质感界面。
- **全核跑满，全格式并行加速** — ZIP、7Z（含可执行文件智能过滤）、Zstandard、GZIP、BZip2、XZ 与 LZ4 全线支持多线程编解码，甚至针对单个大体积 `.zip` 与 `.gz` 文件也能多核分块并发压解。
- **智能解压，告别散落一地** — 自动识别单层包裹目录或散装文件，智能决定直接解压还是套壳建目录，桌面和下载文件夹永远整洁。
- **空格键 QuickLook 即时预览** — 无需落地解压即可直接浏览压缩包内部结构；选中文件按 **空格键**（支持 `↑` / `↓` 实时切换）即可在内存中直览代码、文本、图片或十六进制内容，并支持只提取选中的文件。
- **乱码编码一键救场** — 打开老旧或跨区压缩包遇到文件名乱码时，直接在工具栏一键切换 `自动探测 / UTF-8 / GBK / Shift-JIS / EUC-KR / Win-1251`。
- **纯净解压（自动剔除冗余垃圾）** — 自动识别 `__MACOSX`、`.DS_Store`、`Thumbs.db`、`desktop.ini` 等系统残留文件，勾选即可干净跳过。
- **日常高频功能一应俱全** — 支持 AES 密码加密（含 7Z 文件名隐藏）、创建与免拼接直读 `*.001` 分卷、压缩包完整性校验、`BLAKE3 / SHA-256 / CRC-32` 单遍高速算哈希、Windows 安全中心（AMSI）扫描，以及设置中 **一键开启 Windows 右键菜单集成**（免管理员权限）。

---

## 性能实测

### 1. 桌面主力工作站对比（`Windows 11 · AMD Ryzen 9 7940HX 16C/32T · NVMe`）

默认均衡压缩档位同台实测（`fastzip --level normal` vs `Bandizip 7.19 -l:5` vs `7-Zip 21.07 -mx=5 -mmt=on`），全程真实写盘并校验文件数量：

| 测试场景 | 测试项目 | FastZIP | Bandizip 7.19 | 7-Zip 21.07 | 领先倍率 |
| :--- | :--- | ---: | ---: | ---: | :--- |
| **512 MB 单大日志** | ZIP 解压 | **209.1 ms** (`2,448.6 MB/s`) | 880.0 ms (`581.8 MB/s`) | 1,146.7 ms (`446.5 MB/s`) | **4.21×** Bandizip · **5.48×** 7-Zip |
| **128 MB 单大日志** | ZIP 压缩 | **255.8 ms** (`500.5 MB/s`) | 403.7 ms (`317.1 MB/s`) | 9,209.7 ms (`13.9 MB/s`) | **1.58×** Bandizip · **36.0×** 7-Zip |
| **128 MB 单大日志** | ZIP 解压 | **111.8 ms** (`1,144.9 MB/s`) | 340.6 ms (`375.8 MB/s`) | 387.5 ms (`330.4 MB/s`) | **3.05×** Bandizip · **3.47×** 7-Zip |
| **混合工程**（62.87 MB, 322 文件） | ZIP 压缩 | **218.2 ms** (`288.2 MB/s`) | 424.0 ms (`148.3 MB/s`) | 953.9 ms (`65.9 MB/s`) | **1.94×** Bandizip · **4.37×** 7-Zip |
| **混合工程**（62.87 MB, 322 文件） | ZIP 解压 | **153.9 ms** (`408.6 MB/s`) | 492.5 ms (`127.7 MB/s`) | 442.3 ms (`142.1 MB/s`) | **3.20×** Bandizip · **2.87×** 7-Zip |
| **混合工程**（62.87 MB, 322 文件） | 7Z 压缩 | **2,752.0 ms** (`22.8 MB/s`) | 4,250.1 ms (`14.8 MB/s`) | 3,105.3 ms (`20.2 MB/s`) | **1.54×** Bandizip · **1.13×** 7-Zip |
| **混合工程**（62.87 MB, 322 文件） | 7Z 解压 | **335.9 ms** (`187.2 MB/s`) | 558.2 ms (`112.6 MB/s`) | 482.9 ms (`130.2 MB/s`) | **1.66×** Bandizip · **1.44×** 7-Zip |
| **2,000 小文件**（8.21 MB） | ZIP 压缩 | **132.2 ms** (`62.1 MB/s`) | 389.3 ms (`21.1 MB/s`) | 299.5 ms (`27.4 MB/s`) | **2.94×** Bandizip · **2.27×** 7-Zip |
| **2,000 小文件**（8.21 MB） | ZIP 解压 | **585.1 ms** (`14.0 MB/s`) | 1,316.3 ms (`6.2 MB/s`) | 1,784.6 ms (`4.6 MB/s`) | **2.25×** Bandizip · **3.05×** 7-Zip |
| **2,000 小文件**（8.21 MB） | 7Z 压缩 | **217.2 ms** (`37.8 MB/s`) | 323.3 ms (`25.4 MB/s`) | 273.2 ms (`30.1 MB/s`) | **1.49×** Bandizip · **1.26×** 7-Zip |
| **2,000 小文件**（8.21 MB） | 7Z 解压 | **632.2 ms** (`13.0 MB/s`) | 1,293.4 ms (`6.3 MB/s`) | 1,532.3 ms (`5.4 MB/s`) | **2.05×** Bandizip · **2.42×** 7-Zip |

### 2. 流式现代格式、高压缩率编码与哈希校验（同台主机）

| 测试场景 | 格式 / 算法 | 压缩 / 计算耗时 | 解压 / 校验耗时 | 对比 7-Zip 21.07 |
| :--- | :--- | ---: | ---: | :--- |
| **512 MB 单大日志** | `ZIP`（含校验） | 782.2 ms (`654.6 MB/s`) | **166.2 ms (`3,080.2 MB/s`)** 校验 | — |
| **512 MB 单大日志** | `GZ`（单成员并行） | 700.2 ms (`731.2 MB/s`) | **505.8 ms (`1,012.3 MB/s`)** 解压 · **315.3 ms (`1,623.9 MB/s`)** 校验 | — |
| **512 MB 单大日志** | `ZST`（多帧并行） | 755.8 ms (`677.5 MB/s`, 5.46%) | **339.3 ms (`1,509.0 MB/s`)** | — |
| **512 MB 单大日志** | `LZ4`（并行分块） | **386.5 ms (`1,324.8 MB/s`)** | 453.8 ms (`1,128.2 MB/s`) | — |
| **128 MB 单大日志** | `BZ2` | 1,227.0 ms (`104.3 MB/s`) | **237.5 ms (`538.9 MB/s`)** | 压缩 **1.74×** · 解压 **4.90×** |
| **128 MB 单大日志** | `XZ` | 5,208.9 ms (`24.6 MB/s`) | **169.8 ms (`753.8 MB/s`)** | 压缩 **3.21×** · 解压 **1.65×** |
| **128 MB 单大日志** | `BLAKE3` / `SHA-256` / `CRC-32` | **92.7 ms** / **137.2 ms** / **76.0 ms** | — | `SHA-256` 比 7-Zip (`152.3 ms`) 快 **1.11×** |
| **混合工程**（322 文件） | `TAR.LZ4` / `TAR.ZST` / `TAR.GZ` | 137.2 / 289.2 / 155.5 ms | **175.6 / 192.9 / 186.9 ms** | — |

### 3. 三平台 GitHub Actions CI 对比汇总（`Linux` · `macOS` · `Windows`）

数据取自 GitHub Actions 公开基准流水线 [`48220774504`](https://github.com/cccccyccccc/fastZIP/actions/runs/48220774504)（提交 `08b57b6` vs 运行环境自带 `7z`）：

| 测试场景 | 项目 | Linux x86_64 (4 核) | macOS arm64 (3 核) | Windows AMD64 (4 核) |
| :--- | :--- | ---: | ---: | ---: |
| **混合工程**（~60 MB, 322 文件） | ZIP 压缩 | **296.9 MB/s** (`5.05×` 7z) | **279.9 MB/s** (`3.49×` 7z) | **322.0 MB/s** (`4.73×` 7z) |
| **混合工程**（~60 MB, 322 文件） | ZIP 解压 | **864.5 MB/s** (`2.56×` 7z) | **627.0 MB/s** (`3.10×` 7z) | **457.7 MB/s** (`3.05×` 7z) |
| **混合工程**（~60 MB, 322 文件） | `TAR.ZST` / `TAR.GZ` 解压 | **1,245.6** / **1,043.3 MB/s** | **754.2** / **690.5 MB/s** | **394.4** / **337.3 MB/s** |
| **128 MB 单大日志** | ZIP 解压 | **1,675.1 MB/s** | 582.5 MB/s | **1,776.3 MB/s** |
| **128 MB 单大日志** | `ZST` / `LZ4` / `GZ` 解压 | **1,491.4 / 1,430.9 / 1,304.5 MB/s** | **2,059.9 / 1,171.8 / 936.2 MB/s** | **1,488.0 / 1,370.4 / 1,280.4 MB/s** |
| **128 MB 单大日志** | `XZ` 压缩 | **12.5 MB/s** (`3.43×` 7z) | **10.1 MB/s** (`2.39×` 7z) | **10.9 MB/s** (`3.81×` 7z) |
| **128 MB 单大日志** | `BZ2` 解压 | **518.8 MB/s** (`4.80×` 7z) | **265.1 MB/s** (`1.94×` 7z) | **636.3 MB/s** (`5.44×` 7z) |
| **2,000 小文件**（8.21 MB） | ZIP 解压 | **50.8 ms** (`2.44×` 7z) | **197.5 ms** (`1.83×` 7z) | **496.1 ms** (`7.95×` 7z) |
| **2,000 小文件**（8.21 MB） | 7Z 解压 | **92.6 ms** (`1.09×` 7z) | **165.9 ms** (`1.81×` 7z) | **911.6 ms** (`1.81×` 7z) |

<details>
<summary>展开查看三平台完整 CI 原始数据（Linux / Windows / macOS · Run 48220774504）</summary>

#### Linux（`x86_64`，4 逻辑核心 · `/usr/bin/7z`）

- 语料：混合工程 `61.32 MB`（322 文件）、单大文件 `128.00 MB`、小文件集 `8.21 MB`（2,000 文件）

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

#### Windows（`Server 2025 AMD64`，4 逻辑核心 · `7z.exe`）

- 语料：混合工程 `62.99 MB`（322 文件）、单大文件 `128.00 MB`、小文件集 `8.21 MB`（2,000 文件）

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

#### macOS（`Apple Silicon arm64`，3 逻辑核心 · `/opt/homebrew/bin/7z`）

- 语料：混合工程 `57.18 MB`（322 文件）、单大文件 `128.00 MB`、小文件集 `8.21 MB`（2,000 文件）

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

**测试方法与复现：** 所有项目均先运行 1 次无计时预热，再取 3 次（大于 1.2 秒的重负载取 2 次）的中位数，且全部落盘并核对解压文件数；所有工具均采用默认均衡档位（`fastzip --level normal`、`7z -mx=5 -mmt=on`、`bz -l:5`）。内置硬件压测命令：`fastzip-cli benchmark`；完整三平台 CI 脚本见 [`benchmark.yml`](../.github/workflows/benchmark.yml)。

---

## 支持格式

| 格式 | 扩展名 | 压缩 | 解压 | 密码 / 加密 | 分卷 |
| :--- | :--- | :---: | :---: | :---: | :---: |
| **ZIP** | `.zip` | 支持 | 支持 | 支持 (AES) | 支持 |
| **7-Zip** | `.7z` | 支持 | 支持 | 支持 (AES 含文件名) | 支持 |
| **Zstandard** | `.tar.zst`, `.tzst`, `.zst` | 支持 | 支持 | — | — |
| **Gzip** | `.tar.gz`, `.tgz`, `.gz` | 支持 | 支持 | — | — |
| **Bzip2** | `.tar.bz2`, `.tbz2`, `.bz2` | 支持 | 支持 | — | — |
| **XZ** | `.tar.xz`, `.txz`, `.xz` | 支持 | 支持 | — | — |
| **LZ4** | `.tar.lz4`, `.tlz4`, `.lz4` | 支持 | 支持 | — | — |
| **Tar** | `.tar` | 支持 | 支持 | — | — |
| **ISO 9660** | `.iso` | — | 支持 | — | — |
| **WIM** | `.wim` | — | 仅查看 | — | — |
| **RAR** | `.rar` | — | 支持¹ | 支持¹ | 支持¹ |

> ¹ RAR 解压需本机已安装官方 `unrar` / `rar` 工具。

---

## 下载与上手

1. 前往 [**GitHub Releases**](https://github.com/cccccyccccc/fastZIP/releases) 下载对应 **Windows / macOS / Linux** 的安装包或绿色便携版。
2. 将压缩包拖入窗口即可免解压浏览或智能解压；拖入任意文件/文件夹即可立即打包。
3. *（Windows 用户推荐）* 打开右上角 **设置 (`Ctrl+,`)**，一键开启 **Windows 右键菜单集成**，即可在文件资源管理器右键直接使用 **「用 FastZIP 智能解压」** 与 **「用 FastZIP 压缩」**。

| 快捷键 | 功能 |
| :--- | :--- |
| `Space` | 开启 / 关闭 QuickLook 预览 |
| `↑` / `↓` | 上下切换条目（已开启预览时实时联动更新） |
| `Ctrl+K` | 打开命令面板 |
| `Ctrl+,` | 打开设置 |

<details>
<summary>命令行工具速览（<code>fastzip-cli</code>）</summary>

如需在终端、服务器或自动化脚本中使用，可直接使用零 GUI 依赖的 `fastzip-cli`：

```bash
# 查看压缩包内容（支持指定代码页）
fastzip-cli list archive.zip
fastzip-cli list legacy.zip --codepage 936

# 智能解压、完整性校验与文件哈希
fastzip-cli extract archive.zip -o ./output
fastzip-cli test archive.7z --password secret
fastzip-cli checksum payload.bin --algo blake3

# 多核压缩（支持加密、7Z 文件名加密与分卷）
fastzip-cli compress ./folder -o output.zip
fastzip-cli compress ./folder -o output.7z --level maximum --password secret --encrypt-file-names
fastzip-cli compress ./folder -o backup.tar.zst --threads 16

# 基准测试与归档版本对比
fastzip-cli benchmark -o ./results
fastzip-cli diff v1.zip v2.zip
```

</details>

<details>
<summary>从源码自行编译</summary>

需要安装 **Rust**（Edition 2024）、**Node.js 22+** 与 **pnpm 10+**。

```bash
git clone https://github.com/cccccyccccc/fastZIP.git
cd fastZIP

cd frontend && pnpm install --frozen-lockfile && pnpm build && cd ..
cargo build --release --workspace
```

如仅需无界面版命令行工具（适用于无桌面环境的服务器/容器）：

```bash
cargo build --release --no-default-features --bin fastzip-cli
```

</details>

## 参与贡献与开源协议

- [更新日志（CHANGELOG）](../CHANGELOG.md)
- [贡献指南（CONTRIBUTING）](../CONTRIBUTING.md)
- [安全策略（SECURITY）](../SECURITY.md)
- 开源协议：[GNU General Public License v3.0](../LICENSE)
