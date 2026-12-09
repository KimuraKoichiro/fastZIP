#![allow(dead_code, unused_imports)]

#[cfg(target_os = "linux")]
#[global_allocator]
static GLOBAL: mimalloc::MiMalloc = mimalloc::MiMalloc;

#[cfg(windows)]
mod shell_worker;

use std::path::PathBuf;

use anyhow::Result;
use clap::{Parser, Subcommand, ValueEnum};

#[cfg(target_os = "windows")]
#[path = "../amsi.rs"]
mod amsi;
#[path = "../archive/mod.rs"]
mod archive;
#[path = "../benchmark.rs"]
mod benchmark;
#[path = "../encoding.rs"]
mod encoding;
#[path = "../hash.rs"]
mod hash;
#[path = "../serde_helpers.rs"]
mod serde_helpers;
#[path = "../settings.rs"]
mod settings;

use archive::{
    ArchiveFormat, ArchiveService, CompressionFormat, CompressionLevel, CompressionOptions,
    ExtractOptions, OverwriteMode, ZipCompressionMethod, all_supported_formats,
    parse_volume_size_spec, suggested_extract_output_dir,
};
use encoding::FilenameEncoding;

#[derive(Debug, Parser)]
#[command(
    name = "fastzip-cli",
    version,
    about = "A slim native archive CLI without GUI startup overhead",
    long_about = None
)]
struct Cli {
    #[command(subcommand)]
    command: Command,
}

#[derive(Debug, Subcommand)]
enum Command {
    /// 従来の Windows 右クリックメニューをユーザー単位で管理します
    Shell {
        #[arg(value_parser=["install","uninstall","status"])]
        action: String,
    },
    #[cfg(windows)]
    #[command(hide = true)]
    ShellFile {
        #[arg(value_parser=["here","folder"])]
        mode: String,
        path: PathBuf,
    },
    #[cfg(windows)]
    #[command(hide = true)]
    ShellWorker {
        #[arg(value_parser=["here","folder","open","zip","7z"])]
        mode: String,
    },
    /// 実データから形式を判別します
    Detect {
        archive: PathBuf,
        #[arg(long)]
        json: bool,
    },
    Test {
        archive: PathBuf,
        #[arg(long)]
        password: Option<String>,
        #[arg(long, value_enum, value_name = "FORMAT")]
        format: Option<ArchiveFormatArg>,
    },
    List {
        archive: PathBuf,
        #[arg(long)]
        password: Option<String>,
        #[arg(long, value_enum, value_name = "FORMAT")]
        format: Option<ArchiveFormatArg>,
    },
    Extract {
        #[arg(required = true)]
        archive: Vec<PathBuf>,
        /// アーカイブの親ディレクトリに解凍します
        #[arg(long, conflicts_with_all = ["to_folder","output","flat","overwrite","password","scan","format"])]
        here: bool,
        /// アーカイブ名から新しいフォルダを作成して解凍します
        #[arg(long, conflicts_with_all = ["output","flat","overwrite","password","scan","format"])]
        to_folder: bool,
        /// 内部アーカイブを最大4段まで解凍します
        #[arg(long, conflicts_with_all=["output","flat","overwrite","format","password","scan"])]
        recursive: bool,
        /// 標準入力の1行をパスワードとして使います
        #[arg(long, conflicts_with = "password")]
        password_stdin: bool,
        /// 内容を自動判別します（既定）
        #[arg(long)]
        auto: bool,
        #[arg(short, long)]
        output: Option<PathBuf>,
        #[arg(long, value_enum, default_value_t = OverwriteArg::Overwrite)]
        overwrite: OverwriteArg,
        #[arg(long)]
        flat: bool,
        #[arg(long)]
        password: Option<String>,
        #[arg(long, value_enum, value_name = "FORMAT")]
        format: Option<ArchiveFormatArg>,
        #[arg(long, value_name = "CODEPAGE")]
        codepage: Option<String>,
        #[arg(long)]
        scan: bool,
    },
    Compress {
        #[arg(required = true)]
        inputs: Vec<PathBuf>,
        #[arg(short, long)]
        output: PathBuf,
        #[arg(long, value_enum, default_value_t = CompressionLevelArg::Normal)]
        level: CompressionLevelArg,
        #[arg(long, value_enum, default_value_t = ZipMethodArg::Deflate)]
        method: ZipMethodArg,
        #[arg(long, default_value_t = 0)]
        threads: u32,
        #[arg(long)]
        password: Option<String>,
        #[arg(long)]
        encrypt_file_names: bool,
        #[arg(long, value_name = "SIZE")]
        volume_size: Option<String>,
        #[arg(long)]
        preset: Option<String>,
        #[arg(long, value_enum, value_name = "FORMAT")]
        format: Option<ArchiveFormatArg>,
        #[arg(long)]
        sfx: bool,
        #[arg(
            long,
            help = "Enable modern 7Z/XZ filters (ARM64/RISC-V BCJ, 128 MiB Ultra dict; requires 7-Zip >= 23.00)"
        )]
        modern_7z: bool,
    },
    Formats {
        #[arg(long)]
        json: bool,
    },
    Backends,
    #[command(
        visible_alias = "hash",
        about = "ハッシュ値を計算します。MD5・SHA-1 は互換性照合専用です"
    )]
    Checksum {
        #[arg(required = true)]
        files: Vec<PathBuf>,
        #[arg(long, visible_alias="algorithm", value_enum, default_value_t = HashAlgoArg::Sha256)]
        algo: HashAlgoArg,
    },
    Benchmark {
        #[arg(short, long)]
        output: Option<PathBuf>,
    },
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, ValueEnum)]
enum OverwriteArg {
    Overwrite,
    Skip,
    Error,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, ValueEnum)]
enum CompressionLevelArg {
    Fastest,
    Fast,
    Normal,
    Maximum,
    Ultra,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, ValueEnum)]
enum ZipMethodArg {
    Deflate,
    Stored,
    Bzip2,
    Zstd,
    Xz,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, ValueEnum)]
enum ArchiveFormatArg {
    #[value(name = "7z")]
    SevenZip,
    #[value(name = "zip")]
    Zip,
    #[value(name = "tar")]
    Tar,
    #[value(name = "tar.gz")]
    TarGz,
    #[value(name = "tar.bz2")]
    TarBz2,
    #[value(name = "tar.xz")]
    TarXz,
    #[value(name = "tar.zst")]
    TarZst,
    #[value(name = "tar.lz4")]
    TarLz4,
    #[value(name = "gz")]
    Gz,
    #[value(name = "bz2")]
    Bz2,
    #[value(name = "xz")]
    Xz,
    #[value(name = "zst")]
    Zst,
    #[value(name = "lz4")]
    Lz4,
    #[value(name = "rar")]
    Rar,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, ValueEnum)]
enum HashAlgoArg {
    Md5,
    Sha1,
    Sha512,
    #[value(name = "sha256")]
    Sha256,
    #[value(name = "blake3")]
    Blake3,
    #[value(name = "crc32")]
    Crc32,
}

fn main() {
    if let Err(error) = run() {
        eprintln!("error: {error:#}");
        std::process::exit(1);
    }
}

fn run() -> Result<()> {
    let cli = Cli::parse();
    let service = ArchiveService::new();

    match cli.command {
        Command::Shell { action } => {
            if action == "status" {
                println!(
                    "{}",
                    if settings::load_shell_menu_enabled()? {
                        "installed"
                    } else {
                        "unregistered"
                    }
                );
            } else {
                let gui = std::env::current_exe()?.with_file_name("fastzip.exe");
                anyhow::ensure!(
                    action == "uninstall"
                        || (gui.is_file() && gui.with_file_name("fastzip-action.exe").is_file()),
                    "GUI とシェルランチャーを含む配布版が必要です"
                );
                settings::save_shell_menu_enabled(&gui, action == "install", false)?;
            }
        }
        #[cfg(windows)]
        Command::ShellFile { mode, path } => {
            if let Err(error) = shell_worker::extract_file(&path, mode == "folder") {
                shell_worker::show_error(&format!("解凍できませんでした。\n{error:#}"));
                return Err(error);
            }
        }
        #[cfg(windows)]
        Command::ShellWorker { mode } => shell_worker::execute(&mode)?,
        Command::Detect { archive, json } => {
            let inspection = service.inspect_archive(&archive);
            let inspection = match inspection {
                Ok(info) => info,
                Err(error) => {
                    if json {
                        println!(
                            "{}",
                            serde_json::json!({"format":null,"confidence":"unknown","error":error.to_string()})
                        );
                    }
                    return Err(error);
                }
            };
            let format = inspection.format;
            if json {
                let layered = matches!(
                    format,
                    ArchiveFormat::TarGz
                        | ArchiveFormat::TarBz2
                        | ArchiveFormat::TarXz
                        | ArchiveFormat::TarZst
                        | ArchiveFormat::TarLz4
                );
                let evidence = if layered {
                    "stream_signature_and_tar_checksum"
                } else if format == ArchiveFormat::Tar {
                    "tar_checksum"
                } else {
                    "format_signature"
                };
                let cap = archive::capabilities::capability(format, inspection.backend_available);
                println!(
                    "{}",
                    serde_json::json!({"format":format,"extension":format.default_extension(),"outer":if layered {format.default_extension().trim_start_matches(".tar.")}else{format.default_extension().trim_start_matches('.')},
                   "inner":if layered {Some("tar")}else{None},"evidence":evidence,"confidence":if layered || format==ArchiveFormat::Tar {"high"}else{"probable"},
                   "backend":cap.backend,"extract":cap.extract,"auto_extract":cap.auto_extract,"list":cap.list,"encrypted":null,"damaged":null,"error":null})
                );
            } else {
                println!("{format}");
            }
        }
        Command::Test {
            archive,
            password,
            format,
        } => {
            let report = if is_stdin_path(&archive) {
                let fmt = format.ok_or_else(|| {
                    anyhow::anyhow!("--format is required when reading archive from stdin")
                })?;
                service.test_archive_from_stdin(map_archive_format(fmt), password.as_deref())?
            } else {
                service.test_archive_with_password(&archive, password.as_deref())?
            };
            println!("archive: {}", report.archive_path.display());
            println!("format: {}", report.format);
            println!("entries tested: {}", report.entries_tested);
            println!("entries failed: {}", report.entries_failed);
            println!("bytes read: {}", report.bytes_read);
            println!("elapsed: {:?}", report.elapsed);
            if !report.errors.is_empty() {
                println!("errors:");
                for error in &report.errors {
                    println!("  - {error}");
                }
            }
            if report.is_healthy() {
                println!("result: OK");
            } else {
                println!("result: CORRUPT");
                std::process::exit(2);
            }
        }
        Command::List {
            archive,
            password,
            format,
        } => {
            if is_stdin_path(&archive) {
                let fmt = format.ok_or_else(|| {
                    anyhow::anyhow!("--format is required when reading archive from stdin")
                })?;
                let entries = service
                    .list_archive_from_stdin(map_archive_format(fmt), password.as_deref())?;
                println!("archive: <stdin>");
                println!("format: {}", map_archive_format(fmt));
                println!(
                    "{:<48} {:<6} {:>12} {:>12}",
                    "path", "type", "size", "packed"
                );
                println!("{}", "-".repeat(84));
                for entry in entries {
                    println!(
                        "{:<48} {:<6} {:>12} {:>12}",
                        entry.path.display(),
                        if entry.is_dir { "dir" } else { "file" },
                        entry
                            .uncompressed_size
                            .map(|value| value.to_string())
                            .unwrap_or_else(|| "-".to_string()),
                        entry
                            .compressed_size
                            .map(|value| value.to_string())
                            .unwrap_or_else(|| "-".to_string()),
                    );
                }
            } else {
                let inspection = service.inspect_archive(&archive)?;
                let entries = service.list_archive_with_password(&archive, password.as_deref())?;
                println!("archive: {}", archive.display());
                println!("format: {}", inspection.format);
                println!("backend: {}", inspection.backend_label);
                println!("backend status: {}", inspection.backend_detail);
                println!(
                    "{:<48} {:<6} {:>12} {:>12}",
                    "path", "type", "size", "packed"
                );
                println!("{}", "-".repeat(84));
                for entry in entries {
                    println!(
                        "{:<48} {:<6} {:>12} {:>12}",
                        entry.path.display(),
                        if entry.is_dir { "dir" } else { "file" },
                        entry
                            .uncompressed_size
                            .map(|value| value.to_string())
                            .unwrap_or_else(|| "-".to_string()),
                        entry
                            .compressed_size
                            .map(|value| value.to_string())
                            .unwrap_or_else(|| "-".to_string()),
                    );
                }
            }
        }
        Command::Extract {
            archive,
            here,
            to_folder,
            auto: _,
            recursive,
            password_stdin,
            output,
            overwrite,
            flat,
            password,
            format,
            codepage,
            scan,
        } => {
            let password = if password_stdin {
                anyhow::ensure!(
                    !archive.iter().any(|p| is_stdin_path(p)),
                    "アーカイブとパスワードを同時に標準入力から取得できません"
                );
                use std::io::{BufRead, Read};
                let mut line = String::new();
                std::io::stdin().lock().take(8193).read_line(&mut line)?;
                anyhow::ensure!(line.len() <= 8192, "パスワードが長すぎます");
                Some(line.trim_end_matches(['\r', '\n']).to_owned())
            } else {
                password
            };
            let filename_encoding = if (here || to_folder || recursive) && codepage.is_none() {
                FilenameEncoding::Auto
            } else {
                parse_codepage(codepage.as_deref())
            };
            if here || to_folder || recursive {
                use archive::auto_extract::{self, Destination};
                let mode = if here {
                    Destination::Here
                } else {
                    Destination::Folder
                };
                for path in archive {
                    anyhow::ensure!(
                        !is_stdin_path(&path),
                        "このモードにはファイルパスが必要です"
                    );
                    println!(
                        "{}",
                        auto_extract::extract_with_progress(
                            &path,
                            mode,
                            filename_encoding,
                            recursive,
                            password.as_deref(),
                            &mut |_, _, _| Ok(())
                        )?
                        .display()
                    );
                }
                return Ok(());
            }
            anyhow::ensure!(
                archive.len() == 1,
                "複数選択には --here または --to-folder を指定してください"
            );
            let archive = archive.into_iter().next().unwrap();
            if is_stdin_path(&archive) {
                let fmt = format.ok_or_else(|| {
                    anyhow::anyhow!("--format is required when reading archive from stdin")
                })?;
                let output_dir = output.unwrap_or_else(|| PathBuf::from("."));
                let report = service.extract_archive_from_stdin(
                    map_archive_format(fmt),
                    &ExtractOptions {
                        output_dir: output_dir.clone(),
                        overwrite_mode: map_overwrite_mode(overwrite),
                        keep_paths: !flat,
                        password,
                        filename_encoding,
                        scan_files: scan,
                    },
                )?;
                println!("archive: <stdin>");
                println!("output: {}", report.output_dir.display());
                println!("files written: {}", report.files_written);
                println!("directories created: {}", report.directories_created);
            } else {
                let inspection = service.inspect_archive(&archive)?;
                let output_dir = if let Some(output_dir) = output {
                    output_dir
                } else if flat {
                    inspection.suggested_output_dir.clone()
                } else {
                    service
                        .list_archive_with_password(&archive, password.as_deref())
                        .map(|entries| suggested_extract_output_dir(&archive, &entries, true))
                        .unwrap_or_else(|_| inspection.suggested_output_dir.clone())
                };
                let report = service.extract_archive(
                    &archive,
                    &ExtractOptions {
                        output_dir: output_dir.clone(),
                        overwrite_mode: map_overwrite_mode(overwrite),
                        keep_paths: !flat,
                        password,
                        filename_encoding,
                        scan_files: scan,
                    },
                )?;
                println!("archive: {}", archive.display());
                println!("output: {}", report.output_dir.display());
                println!("files written: {}", report.files_written);
                println!("directories created: {}", report.directories_created);
            }
        }
        Command::Compress {
            inputs,
            output,
            level,
            method,
            threads,
            password,
            encrypt_file_names,
            volume_size,
            preset,
            format,
            sfx,
            modern_7z,
        } => {
            let split_volume_size = volume_size
                .as_deref()
                .map(parse_volume_size_spec)
                .transpose()?;
            let (
                mut preset_format,
                mut preset_level,
                mut preset_method,
                mut preset_threads,
                mut preset_encrypt,
            ) = (None, None, None, None, None);
            if let Some(ref preset_name) = preset {
                if let Some(preset_value) = settings::load_preset(preset_name) {
                    match settings::decode_preset_value(&preset_value) {
                        Ok((fmt, lvl, meth, thr, enc)) => {
                            preset_format = Some(fmt);
                            preset_level = Some(lvl);
                            preset_method = Some(meth);
                            preset_threads = Some(thr);
                            preset_encrypt = Some(enc);
                        }
                        Err(e) => {
                            eprintln!("Warning: Failed to decode preset '{preset_name}': {e:#}")
                        }
                    }
                } else {
                    eprintln!("Warning: Preset '{preset_name}' not found");
                }
            }
            let detected_format = if is_stdout_path(&output) {
                format
                    .map(map_compression_format)
                    .or(preset_format)
                    .unwrap_or(CompressionFormat::Zip)
            } else {
                preset_format.unwrap_or_else(|| {
                    format.map(map_compression_format).unwrap_or_else(|| {
                        CompressionFormat::detect(&output).unwrap_or(CompressionFormat::Zip)
                    })
                })
            };
            let resolved_threads = preset_threads
                .unwrap_or_else(|| {
                    if threads == 0 {
                        std::thread::available_parallelism()
                            .map(|n| n.get() as u32)
                            .unwrap_or(4)
                    } else {
                        threads
                    }
                })
                .max(1);
            let options = CompressionOptions {
                format: detected_format,
                level: preset_level.unwrap_or_else(|| map_compression_level(level)),
                zip_method: preset_method.unwrap_or_else(|| map_zip_method(method)),
                thread_count: resolved_threads,
                password,
                encrypt_file_names: preset_encrypt.unwrap_or(encrypt_file_names),
                split_volume_size,
                sfx,
                modern_7z,
            };
            if is_stdout_path(&output) {
                let report = service.compress_to_stdout(&inputs, options)?;
                eprintln!("archive: <stdout>");
                eprintln!("files added: {}", report.files_added);
                eprintln!("directories added: {}", report.directories_added);
                eprintln!("input bytes: {}", report.input_bytes);
                eprintln!("output bytes: {}", report.output_bytes);
            } else {
                let report = service.compress_with_options(&inputs, &output, options)?;
                println!("archive: {}", report.archive_path.display());
                println!("files added: {}", report.files_added);
                println!("directories added: {}", report.directories_added);
                println!("input bytes: {}", report.input_bytes);
                println!("output bytes: {}", report.output_bytes);
            }
        }
        Command::Formats { json } => {
            if json {
                let rar = service
                    .backend_statuses()
                    .iter()
                    .any(|b| b.kind == archive::BackendKind::RarAdapter && b.available);
                let rows = archive::capabilities::FORMATS
                    .iter()
                    .map(|&f| archive::capabilities::capability(f, rar))
                    .collect::<Vec<_>>();
                println!("{}", serde_json::to_string_pretty(&rows)?);
                return Ok(());
            }
            for suffix in all_supported_formats() {
                println!("{suffix}");
            }
        }
        Command::Backends => {
            for backend in service.backend_statuses() {
                println!("backend: {}", backend.label);
                println!("available: {}", backend.available);
                println!("detail: {}", backend.detail);
                println!("formats: {}", backend.formats.join(", "));
                println!();
            }
        }
        Command::Checksum { files, algo } => {
            use hash::{HashAlgorithm, file_checksum};
            let algorithm = match algo {
                HashAlgoArg::Md5 => HashAlgorithm::Md5,
                HashAlgoArg::Sha1 => HashAlgorithm::Sha1,
                HashAlgoArg::Sha512 => HashAlgorithm::Sha512,
                HashAlgoArg::Sha256 => HashAlgorithm::Sha256,
                HashAlgoArg::Blake3 => HashAlgorithm::Blake3,
                HashAlgoArg::Crc32 => HashAlgorithm::Crc32,
            };
            for file in &files {
                match file_checksum(file, algorithm) {
                    Ok(result) => {
                        println!(
                            "{}\n  {:<10} {}\n  {:<10} {} bytes\n  {:<10} {:?}",
                            file.display(),
                            "digest:",
                            result.hex_digest,
                            "size:",
                            result.file_size,
                            "time:",
                            result.elapsed,
                        );
                    }
                    Err(e) => return Err(e.context(file.display().to_string())),
                }
            }
        }
        Command::Benchmark { output } => {
            let out_dir = output.unwrap_or_else(|| PathBuf::from("benchmark_results"));
            let entries = benchmark::run_benchmark(&out_dir)?;
            println!(
                "{:<12} {:<10} {:<12} {:<14} {:<14} {:<12}",
                "format", "level", "input", "output", "ratio", "throughput"
            );
            println!("{}", "-".repeat(82));
            for entry in &entries {
                println!(
                    "{:<12} {:<10} {:<12} {:<14} {:<14.4} {:<10.2} MB/s",
                    format!("{:?}", entry.format),
                    format!("{:?}", entry.level),
                    entry.input_bytes,
                    entry.output_bytes,
                    entry.compression_ratio(),
                    entry.throughput_mbps(),
                );
            }
            println!("\nResults saved to: {}", out_dir.display());
        }
    }

    Ok(())
}

fn map_overwrite_mode(value: OverwriteArg) -> OverwriteMode {
    match value {
        OverwriteArg::Overwrite => OverwriteMode::Overwrite,
        OverwriteArg::Skip => OverwriteMode::Skip,
        OverwriteArg::Error => OverwriteMode::Error,
    }
}

fn map_compression_level(value: CompressionLevelArg) -> CompressionLevel {
    match value {
        CompressionLevelArg::Fastest => CompressionLevel::Fastest,
        CompressionLevelArg::Fast => CompressionLevel::Fast,
        CompressionLevelArg::Normal => CompressionLevel::Normal,
        CompressionLevelArg::Maximum => CompressionLevel::Maximum,
        CompressionLevelArg::Ultra => CompressionLevel::Ultra,
    }
}

fn map_zip_method(value: ZipMethodArg) -> ZipCompressionMethod {
    match value {
        ZipMethodArg::Deflate => ZipCompressionMethod::Deflate,
        ZipMethodArg::Stored => ZipCompressionMethod::Stored,
        ZipMethodArg::Bzip2 => ZipCompressionMethod::Bzip2,
        ZipMethodArg::Zstd => ZipCompressionMethod::Zstd,
        ZipMethodArg::Xz => ZipCompressionMethod::Xz,
    }
}

fn parse_codepage(value: Option<&str>) -> FilenameEncoding {
    value
        .and_then(|code| FilenameEncoding::from_code(code))
        .unwrap_or(FilenameEncoding::Utf8)
}

fn map_archive_format(value: ArchiveFormatArg) -> ArchiveFormat {
    match value {
        ArchiveFormatArg::SevenZip => ArchiveFormat::SevenZip,
        ArchiveFormatArg::Zip => ArchiveFormat::Zip,
        ArchiveFormatArg::Tar => ArchiveFormat::Tar,
        ArchiveFormatArg::TarGz => ArchiveFormat::TarGz,
        ArchiveFormatArg::TarBz2 => ArchiveFormat::TarBz2,
        ArchiveFormatArg::TarXz => ArchiveFormat::TarXz,
        ArchiveFormatArg::TarZst => ArchiveFormat::TarZst,
        ArchiveFormatArg::TarLz4 => ArchiveFormat::TarLz4,
        ArchiveFormatArg::Gz => ArchiveFormat::Gz,
        ArchiveFormatArg::Bz2 => ArchiveFormat::Bz2,
        ArchiveFormatArg::Xz => ArchiveFormat::Xz,
        ArchiveFormatArg::Zst => ArchiveFormat::Zst,
        ArchiveFormatArg::Lz4 => ArchiveFormat::Lz4,
        ArchiveFormatArg::Rar => ArchiveFormat::Rar,
    }
}

fn map_compression_format(value: ArchiveFormatArg) -> CompressionFormat {
    match value {
        ArchiveFormatArg::SevenZip => CompressionFormat::SevenZip,
        ArchiveFormatArg::Zip => CompressionFormat::Zip,
        ArchiveFormatArg::Tar => CompressionFormat::Tar,
        ArchiveFormatArg::TarGz => CompressionFormat::TarGz,
        ArchiveFormatArg::TarBz2 => CompressionFormat::TarBz2,
        ArchiveFormatArg::TarXz => CompressionFormat::TarXz,
        ArchiveFormatArg::TarZst => CompressionFormat::TarZst,
        ArchiveFormatArg::TarLz4 => CompressionFormat::TarLz4,
        ArchiveFormatArg::Gz => CompressionFormat::Gz,
        ArchiveFormatArg::Bz2 => CompressionFormat::Bz2,
        ArchiveFormatArg::Xz => CompressionFormat::Xz,
        ArchiveFormatArg::Zst => CompressionFormat::Zst,
        ArchiveFormatArg::Lz4 => CompressionFormat::Lz4,
        ArchiveFormatArg::Rar => CompressionFormat::Zip,
    }
}

fn is_stdin_path(path: &PathBuf) -> bool {
    path.as_os_str() == "-"
}

fn is_stdout_path(path: &PathBuf) -> bool {
    path.as_os_str() == "-"
}
