export type PageKey =
  | "explorer"
  | "compress"
  | "compare"
  | "files"
  | "tasks"
  | "benchmark"
  | "logs"
  | "settings";

export type ArchiveFormat =
  | "seven_zip"
  | "zip"
  | "tar"
  | "tar_gz"
  | "tar_bz2"
  | "tar_xz"
  | "gz"
  | "bz2"
  | "xz"
  | "zst"
  | "tar_zst"
  | "lz4"
  | "tar_lz4"
  | "rar"
  | "wim"
  | "iso";

export type BackendKind = "native" | "rar_adapter";

export type CompressionFormat =
  | "seven_zip"
  | "zip"
  | "tar"
  | "tar_gz"
  | "tar_bz2"
  | "tar_xz"
  | "gz"
  | "bz2"
  | "xz"
  | "zst"
  | "tar_zst"
  | "lz4"
  | "tar_lz4";

export type CompressionLevel = "fastest" | "fast" | "normal" | "maximum" | "ultra";

export type ZipCompressionMethod = "deflate" | "stored" | "bzip2" | "zstd" | "xz";

export type OverwriteMode = "overwrite" | "skip" | "error";

export type FilenameEncoding =
  | "utf8"
  | "auto"
  | "shift_jis"
  | "gbk"
  | "euc_kr"
  | "windows1251";

export type HashAlgorithm = "crc32" | "sha256" | "blake3";

export type ThemeMode = "light" | "dark" | "system";

export interface ArchiveEntry {
  path: string;
  is_dir: boolean;
  uncompressed_size: number | null;
  compressed_size: number | null;
}

export interface ArchiveInspection {
  archive_path: string;
  format: ArchiveFormat;
  backend_kind: BackendKind;
  backend_label: string;
  backend_available: boolean;
  backend_detail: string;
  suggested_output_dir: string;
}

export interface BackendStatus {
  kind: BackendKind;
  label: string;
  available: boolean;
  detail: string;
  formats: string[];
}

export type PreviewKind = "text" | "image" | "binary";

export interface EntryPreview {
  path: string;
  total_size: number | null;
  preview_bytes: number;
  truncated: boolean;
  kind: PreviewKind;
  mime_type: string;
  text_content: string | null;
  base64_data: string | null;
  hex_dump: string | null;
}

export interface ExtractRequest {
  path: string;
  output_dir: string | null;
  overwrite_mode: OverwriteMode;
  keep_paths: boolean;
  password: string | null;
  filename_encoding: FilenameEncoding;
  scan_files: boolean;
  selected_entries: string[] | null;
  smart_extract: boolean;
  known_total_bytes?: number | null;
}

export interface CompressionOptions {
  format: CompressionFormat;
  level: CompressionLevel;
  zip_method: ZipCompressionMethod;
  thread_count: number;
  password: string | null;
  encrypt_file_names: boolean;
  split_volume_size: number | null;
  sfx: boolean;
}

export interface CompressRequest {
  sources: string[];
  output_path: string;
  options: CompressionOptions;
  excluded_paths?: string[];
  exclude_patterns?: string[];
}

export interface TestReport {
  archive_path: string;
  format: ArchiveFormat;
  entries_tested: number;
  entries_failed: number;
  bytes_read: number;
  elapsed: number;
  errors: string[];
}

export interface ChecksumResult {
  algorithm: HashAlgorithm;
  hex_digest: string;
  file_size: number;
  elapsed: number;
}

export type DataKind = "compressible" | "incompressible";

export interface BenchmarkEntry {
  format: CompressionFormat;
  level: CompressionLevel;
  data_kind: DataKind;
  input_bytes: number;
  output_bytes: number;
  elapsed: number;
}

export type ArchiveDiffKind = "added" | "removed" | "modified" | "unchanged";

export interface ArchiveDiffEntry {
  path: string;
  is_dir: boolean;
  kind: ArchiveDiffKind;
  left_size: number | null;
  right_size: number | null;
  left_packed: number | null;
  right_packed: number | null;
  size_delta: number;
}

export interface ArchiveDiffReport {
  left_path: string;
  right_path: string;
  left_format: ArchiveFormat;
  right_format: ArchiveFormat;
  left_total_size: number;
  right_total_size: number;
  left_total_packed: number;
  right_total_packed: number;
  added_count: number;
  removed_count: number;
  modified_count: number;
  unchanged_count: number;
  entries: ArchiveDiffEntry[];
}

export interface BenchmarkProgressEvent {
  task_id: number;
  completed: number;
  total: number;
  entry: BenchmarkEntry;
}

export interface BenchmarkCompletedEvent {
  task_id: number;
  entries: BenchmarkEntry[];
}

export interface BenchmarkFailedEvent {
  task_id: number;
  error: string;
}

export interface BenchmarkCanceledEvent {
  task_id: number;
}

export interface ReleaseInfo {
  version: string;
  download_url: string;
  body: string;
}

export interface FileInfo {
  path: string;
  name: string;
  is_dir: boolean;
  is_hidden: boolean;
  is_archive: boolean;
  size: number;
  modified_secs: number;
}

export interface QuickPlace {
  label: string;
  path: string;
  kind: "drive" | "home" | "desktop" | "downloads" | "documents";
}

export interface PathStat {
  path: string;
  name: string;
  is_dir: boolean;
  size: number;
  file_count: number;
}

export interface AppPreferences {
  smart_extract: boolean;
  open_after_complete: boolean;
  default_overwrite: OverwriteMode;
  default_scan_files: boolean;
  default_threads: number;
}

export interface SystemInfo {
  cpu_count: number;
  os: string;
  version: string;
  sfx_available: boolean;
  amsi_available: boolean;
  engine_features?: string[];
}

export type LaunchIntent =
  | { kind: "open_archive"; path: string }
  | { kind: "compress"; sources: string[]; format: CompressionFormat | null };

export interface DecodedPreset {
  format: CompressionFormat;
  level: CompressionLevel;
  zip_method: ZipCompressionMethod;
  thread_count: number;
  encrypt_file_names: boolean;
}

export interface TaskProgressEvent {
  task_id: number;
  bytes_processed: number;
  total_bytes: number;
  elapsed: number;
  speed_mbps: number;
  eta_secs: number | null;
}

export interface TaskCompletedEvent {
  task_id: number;
  output_path: string;
  files_processed: number;
  directories_created: number;
  input_bytes: number;
  output_bytes: number;
  elapsed: number;
}

export interface TaskFailedEvent {
  task_id: number;
  error: string;
}

export interface TaskCanceledEvent {
  task_id: number;
}

export interface AppLocale {
  code: string;
  name_en: string;
  name_zh: string;
}
