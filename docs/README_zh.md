<div align="center">

<img src="../assets/fastzip-icon.png" width="96" height="96" alt="FastZIP" />

# FastZIP

**轻巧、纯粹、全核极速的开源解压缩工具。**

[![CI](https://github.com/cccccyccccc/fastZIP/actions/workflows/ci.yml/badge.svg)](https://github.com/cccccyccccc/fastZIP/actions/workflows/ci.yml)
[![Release](https://github.com/cccccyccccc/fastZIP/actions/workflows/release.yml/badge.svg)](https://github.com/cccccyccccc/fastZIP/actions/workflows/release.yml)
[![License: GPL-3.0](https://img.shields.io/badge/License-GPL--3.0-2968f5.svg)](../LICENSE)
![Platform](https://img.shields.io/badge/Platform-Windows%20%7C%20macOS%20%7C%20Linux-18181b.svg)

[English](../README.md) · **简体中文** · [日本語](README_ja.md) · [한국어](README_ko.md) · [Français](README_fr.md) · [Deutsch](README_de.md) · [Español](README_es.md) · [Italiano](README_it.md) · [Português](README_pt-BR.md) · [Русский](README_ru.md) · [العربية](README_ar.md) · [Türkçe](README_tr.md)

</div>

---

FastZIP 是一款无广告、零打扰的桌面压缩与归档工具：界面克制耐看，底层由原生多线程 Rust 引擎驱动。拖入压缩包即可秒开浏览，按空格键免解压直接预览代码和图片，一键智能解压不炸桌面，并且横跨 **Windows / macOS / Linux** 原生运行。

## 核心亮点

- **小而美的极简体验** — 顶栏仅保留 **「浏览」** 与 **「打包」** 两个清晰模式，告别杂乱菜单与弹窗广告，支持跟随系统的纯净浅色与深色模式。
- **全核跑满，极速压解** — 原生多线程充分压榨多核 CPU 与高速 NVMe 固态硬盘带宽，无论打包大型工程还是数千个小文件都能快速完成。
- **智能解压，告别散落一地** — 自动识别单层包裹目录或散装文件，智能决定直接解压还是套壳建目录，桌面和下载文件夹永远整洁。
- **空格键 QuickLook 即时预览** — 无需落地解压即可直接浏览压缩包内部结构；选中文件按 **空格键**（支持 `↑` / `↓` 连续切换）即可在内存中直览文本、代码、图片或十六进制内容，并支持只提取选中的文件。
- **乱码编码一键救场** — 打开老旧或跨区压缩包遇到文件名乱码时，可直接在工具栏一键切换 `自动探测 / UTF-8 / GBK / Shift-JIS / EUC-KR / Win-1251`。
- **纯净解压（自动剔除冗余垃圾）** — 当压缩包内含有 `__MACOSX`、`.DS_Store`、`Thumbs.db`、`desktop.ini` 等系统残留文件时，可一键跳过这些垃圾文件干净解压。
- **日常高频功能一应俱全** — 支持 AES 密码加密（含 7Z 文件名隐藏）、创建与免拼接直读 `*.001` 分卷、压缩包完整性校验、`BLAKE3 / SHA-256 / CRC-32` 单遍高速算哈希、Windows 安全中心（AMSI）扫描，以及设置中 **一键开启 Windows 右键菜单集成**（免管理员权限）。

## 性能特色

FastZIP 为追求极致吞吐而打造：

- **全主流格式多线程加速** — 针对 ZIP、7Z（含可执行文件智能过滤加速）、Zstandard（ZST）、GZIP、BZip2、XZ 与 LZ4 均实现高并发编解码与异步流水线落盘，大型单文件与海量小文件场景同样游刃有余。
- **零临时文件直读与单遍算哈希** — 分卷归档直接跨卷读取，无需先拼接临时文件；一次磁盘顺序读取即可同步算出 `BLAKE3`、`SHA-256` 与 `CRC-32`。
- **Release PGO 深度调优** — Windows 与 Linux 官方发布版启用 Profile-Guided Optimization，冷启动迅捷，大吞吐压榨更彻底。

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

## 下载与上手

1. 前往 [**GitHub Releases**](https://github.com/cccccyccccc/fastZIP/releases) 下载对应 **Windows / macOS / Linux** 的安装包或绿色便携版。
2. 将压缩包拖入窗口即可免解压浏览或智能解压；拖入任意文件/文件夹即可立即打包。
3. *（Windows 用户推荐）* 打开右上角 **设置 (`Ctrl+,`)**，一键开启 **Windows 右键菜单集成**，即可在文件资源管理器右键直接使用 **「用 FastZIP 智能解压」** 与 **「用 FastZIP 压缩」**。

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
