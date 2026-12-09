//! Shared description of archive operations offered by the configured backend.
use super::{ArchiveFormat as F, CompressionFormat as C};
use serde::Serialize;

#[derive(Serialize)]
pub struct Capability {
    pub format: F,
    pub extension: &'static str,
    pub detect: bool,
    pub compress: bool,
    pub extract: bool,
    pub auto_extract: bool,
    pub list: bool,
    pub integrity_test: bool,
    pub encrypt: bool,
    pub encrypt_names: bool,
    pub split_output: bool,
    pub compression_threads: bool,
    pub backend: &'static str,
    pub limitation: Option<&'static str>,
}

pub const FORMATS: &[F] = &[
    F::Zip,
    F::SevenZip,
    F::Tar,
    F::TarGz,
    F::TarBz2,
    F::TarXz,
    F::TarZst,
    F::TarLz4,
    F::Gz,
    F::Bz2,
    F::Xz,
    F::Zst,
    F::Lz4,
    F::Cpio,
    F::Iso,
    F::Wim,
    F::Rar,
];

pub fn capability(format: F, rar_available: bool) -> Capability {
    let codec = match format {
        F::Zip => Some(C::Zip),
        F::SevenZip => Some(C::SevenZip),
        F::Tar => Some(C::Tar),
        F::TarGz => Some(C::TarGz),
        F::TarBz2 => Some(C::TarBz2),
        F::TarXz => Some(C::TarXz),
        F::TarZst => Some(C::TarZst),
        F::TarLz4 => Some(C::TarLz4),
        F::Gz => Some(C::Gz),
        F::Bz2 => Some(C::Bz2),
        F::Xz => Some(C::Xz),
        F::Zst => Some(C::Zst),
        F::Lz4 => Some(C::Lz4),
        F::Cpio | F::Iso | F::Wim | F::Rar => None,
    };
    let available = format != F::Rar || rar_available;
    Capability {
        format,
        extension: format.default_extension(),
        detect: true,
        compress: codec.is_some(),
        extract: format != F::Wim && available,
        auto_extract: codec.is_some() || format == F::Cpio,
        list: available,
        integrity_test: available && !matches!(format, F::Iso | F::Wim),
        encrypt: codec.is_some_and(C::supports_password_encryption),
        encrypt_names: codec.is_some_and(C::supports_encrypt_file_names),
        split_output: codec.is_some(),
        compression_threads: codec.is_some_and(C::supports_thread_count),
        backend: if format == F::Rar {
            "rar_adapter"
        } else {
            "native"
        },
        limitation: match format {
            F::Cpio => Some("SVR4 newc/crc の通常ファイルとディレクトリ。解凍は自動モードのみ"),
            F::Wim => Some("イメージのメタデータ閲覧のみ"),
            F::Rar => Some("信頼済みの外部 RAR アダプターが必要"),
            F::Iso => Some("新しい自動解凍モードは未対応"),
            _ => None,
        },
    }
}
