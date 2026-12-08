<div align="center">

<img src="../assets/fastzip-icon.svg" width="96" height="96" alt="FastZIP" />

# FastZIP

**基于 Rust 原生并行引擎打造的高性能压缩软件，提供现代化桌面端工作室与轻量级 CLI。**

[![CI](https://github.com/cccccyccccc/fastZIP/actions/workflows/ci.yml/badge.svg)](https://github.com/cccccyccccc/fastZIP/actions/workflows/ci.yml)
[![Release](https://github.com/cccccyccccc/fastZIP/actions/workflows/release.yml/badge.svg)](https://github.com/cccccyccccc/fastZIP/actions/workflows/release.yml)
[![License: GPL-3.0](https://img.shields.io/badge/License-GPL--3.0-0f6b50.svg)](../LICENSE)
![Rust](https://img.shields.io/badge/Rust-Edition%202024-1b2a24.svg)
![Platform](https://img.shields.io/badge/Platform-Windows%20%7C%20Linux%20%7C%20macOS-1b2a24.svg)

[English](../README.md) · **简体中文** · [日本語](README_ja.md) · [한국어](README_ko.md) · [Français](README_fr.md) · [Deutsch](README_de.md) · [Español](README_es.md) · [Italiano](README_it.md) · [Português](README_pt-BR.md) · [Русский](README_ru.md) · [العربية](README_ar.md) · [Türkçe](README_tr.md)

</div>

---

FastZIP 将多线程 Rust 原生压缩核心与 Tauri v2 桌面工作区结合为单一应用。无需解压即可在内存中极速浏览与预览归档、调用全部逻辑核心进行完整性校验、在内置基准实验室测算各编码器吞吐量，或通过零 GUI 开销的独立 `fastzip-cli` 执行自动化脚本任务。

## 核心特性

- **原生多线程并行压缩 / 解压引擎**
  - **零拷贝 `mmap` + `libdeflater` SIMD ZIP 流水线**：内置线程级中央目录缓存、NTFS 空间预分配（`set_len`）、`FILE_FLAG_SEQUENTIAL_SCAN` 顺序预读提示以及海量小文件独立 I/O 落盘线程池
  - **7-Zip Turbo（`sevenz-turbo` ASM 内核）+ 自动 BCJ2**：集成 7-Zip 原生汇编/参考内核的 LZMA/LZMA2 编解码与自适应多核分块解压，非加密可执行文件自动启用 BCJ2 过滤器
  - **全流式并行编码与并行解压**：`pigz` 风格并行 GZIP、`pbzip2` 风格多流并行 BZip2 + **`mibz2`** AVX2 SIMD 块并行 BZip2 解压、**`lzma-turbo`** 块并行 XZ 解压（`XzParallelReader`）、**`ParallelLz4Writer` / `ParallelLz4Reader`** 4 MiB 独立块并行 LZ4、多线程 Zstandard（`zstdmt` + 大文件 LDM），结合环形缓冲流水线化 TAR 落盘
  - **零拷贝分卷归档读取**：`SplitVolumeReader` 直接跨越 `*.001`..`NNN` 分卷随机读取，无需临时拼接大文件
- **桌面工作室界面（Tauri v2 + React）**
  - **Obsidian / Alabaster 一体化桌面工作室**：全贴合无缝顶栏与分段胶囊导航（`motion` 弹性滑块）、`Ctrl+K` 命令面板、`Bricolage Grotesque` + `JetBrains Mono` 自托管字体
  - **X 光旭日透视图与右侧归档体检坞**：基于 `@tanstack/react-virtual` 高帧率渲染十万级条目，提供树形 / 网格 / 平铺 / X 光旭日四视图、单层套壳压缩包自动钻取、系统垃圾雷达与一键纯净解压、空格键 QuickLook 快速预览及内存预览抽屉
  - **归档差异对比工作台（`Compare`）**：免落盘跨格式对比任意两个归档版本（如 `.zip` 与 `.7z`），实时呈现条目增删改与文本行级差异
  - **跨目录悬浮暂存托盘与场景配方**：支持在文件管理器多目录收集文件悬浮打包，内置 4 组意图配方、速度-体积物理刻度盘与高级参数渐进展开
  - **本地文件管理与单遍多算法哈希校验**：单次读取并发计算 `BLAKE3`（`rayon` 多线程）、`SHA-256` 与 `CRC-32`
  - **性能基准实验室与实时帕累托前沿图**：支持全核与单核（`1T`）在 4 / 8 / 16 MB 载荷下实测全编解码器，交互式绘制帕累托最优前沿曲线并一键应用配方到压缩工坊，支持导出 CSV / JSON
- **安全防护、编码与系统集成**
  - 可选集成 **Windows AMSI** 反恶意软件扫描，在写入磁盘前完成校验
  - 自动识别非 UTF-8 历史归档文件名编码（Shift-JIS、GBK、EUC-KR、Windows-1251）
  - 支持 AES 加密 ZIP/7z（含 7z 文件名与头部加密）、独立 `.exe` 自解压构建（SFX）、Windows 右键资源管理器菜单及 12 种语言本地化

## 格式支持

| 格式 | 扩展名 | 压缩 | 解压 | 加密 | 分卷 | 多线程加速 |
| :--- | :--- | :---: | :---: | :---: | :---: | :---: |
| **ZIP** | `.zip` | 是 | 是 | AES | 是 | 是（`mmap` + `libdeflater` + 异步写池） |
| **7-Zip** | `.7z` | 是 | 是 | AES（含文件名） | 是 | 是（`sevenz-turbo` ASM + BCJ2） |
| **Zstandard / Tar.Zst** | `.zst`, `.tar.zst`, `.tzst` | 是 | 是 | — | — | 是（`zstdmt` + LDM） |
| **Gzip / Tar.Gz** | `.gz`, `.tar.gz`, `.tgz` | 是 | 是 | — | — | 是（`zlib-rs` / 并行流） |
| **Bzip2 / Tar.Bz2** | `.bz2`, `.tar.bz2`, `.tbz2` | 是 | 是 | — | — | 是（多流压缩 + `mibz2` SIMD 解压） |
| **XZ / Tar.Xz** | `.xz`, `.tar.xz`, `.txz` | 是 | 是 | — | — | 是（`xz2` MT + `lzma-turbo` 并行解压） |
| **LZ4 / Tar.Lz4** | `.lz4`, `.tar.lz4`, `.tlz4` | 是 | 是 | — | — | 是（4 MiB 独立块双向并行） |
| **Tar** | `.tar` | 是 | 是 | — | — | — |
| **ISO 9660** | `.iso` | 否 | 是 | — | — | — |
| **WIM** | `.wim` | 否 | 仅列出 | — | — | — |
| **RAR** | `.rar` | 否 | 是¹ | 支持密码 | 多卷支持¹ | 外部适配器 |

> ¹ RAR 解压通过外部 `unrar.exe` / `rar.exe` 执行，支持环境变量 `FASTZIP_RAR_TOOL`、`PATH` 及默认安装路径自动探测。

## 安装与构建

### 预编译安装包

前往 [GitHub Releases](https://github.com/cccccyccccc/fastZIP/releases) 下载 Windows / Linux / macOS 便携包或 Windows Inno Setup 安装程序。

### 从源码构建

需要 Rust 工具链（Edition 2024）、Node.js 22+ 与 pnpm 10+。

```powershell
git clone https://github.com/cccccyccccc/fastZIP.git
cd fastZIP

# 1. 构建前端资源（将打包嵌入桌面端二进制）
cd frontend && pnpm install --frozen-lockfile && pnpm build && cd ..

# 2. 构建全工作区目标（桌面端 + 精简 CLI + 自解压存根）
cargo build --release --workspace
```

编译产物位于 `target/release/`：
- `fastzip` / `fastzip.exe` — 桌面端 GUI + 完整 CLI
- `fastzip-cli` / `fastzip-cli.exe` — 无 GUI 依赖的精简 CLI
- `sfx-stub` / `sfx-stub.exe` — 自解压存根可执行文件

## CLI 常用命令

```powershell
# 查看压缩包内容（支持标准输入流 - 与代码页指定）
fastzip list archive.zip
fastzip list archive.rar --password secret
fastzip list - < bundle.tar.gz --format tar.gz

# 解压（智能目录、扁平化、代码页或 AMSI 扫描）
fastzip extract archive.zip -o ./output
fastzip extract archive.7z --flat --password secret
fastzip extract legacy.zip --codepage 936
fastzip extract download.zip --scan

# 压缩（多线程、7z 文件名加密、分卷、自解压）
fastzip compress ./folder -o output.zip
fastzip compress ./folder -o output.7z --level maximum --password secret --encrypt-file-names
fastzip compress ./folder -o output.tar.zst --threads 16
fastzip compress ./folder -o output.zip --volume 100M
fastzip compress ./folder -o installer.exe --sfx

# 完整性校验、多算法哈希与基准测试
fastzip test archive.zip
fastzip checksum payload.bin --algo blake3
fastzip benchmark -o ./results
fastzip formats
fastzip backends
```

## 相关文档与开源协议

- [更新日志（CHANGELOG）](../CHANGELOG.md)
- [贡献指南（CONTRIBUTING）](../CONTRIBUTING.md)
- [安全策略（SECURITY）](../SECURITY.md)
- 开源协议：[GNU General Public License v3.0](../LICENSE)
