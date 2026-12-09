import type { ArchiveFormat, CompressionFormat, CompressionLevel, ZipCompressionMethod } from "../types";

export const ARCHIVE_EXTENSIONS = [
  "zip",
  "7z",
  "rar",
  "tar",
  "tar.gz",
  "tgz",
  "tar.bz2",
  "tbz2",
  "tar.xz",
  "txz",
  "tar.zst",
  "tzst",
  "tar.lz4",
  "tlz4",
  "gz",
  "bz2",
  "xz",
  "zst",
  "zstd",
  "lz4",
  "iso",
  "wim",
  "cpio",
];

const FORMAT_LABELS: Record<ArchiveFormat, string> = {
  seven_zip: "7Z",
  zip: "ZIP",
  tar: "TAR",
  tar_gz: "TAR.GZ",
  tar_bz2: "TAR.BZ2",
  tar_xz: "TAR.XZ",
  tar_zst: "TAR.ZST",
  tar_lz4: "TAR.LZ4",
  gz: "GZ",
  bz2: "BZ2",
  xz: "XZ",
  zst: "ZST",
  lz4: "LZ4",
  rar: "RAR",
  wim: "WIM",
  iso: "ISO",
  cpio: "CPIO",
};

const FORMAT_EXTENSIONS: Record<CompressionFormat, string> = {
  zip: ".zip",
  seven_zip: ".7z",
  tar: ".tar",
  tar_gz: ".tar.gz",
  tar_bz2: ".tar.bz2",
  tar_xz: ".tar.xz",
  tar_zst: ".tar.zst",
  tar_lz4: ".tar.lz4",
  gz: ".gz",
  bz2: ".bz2",
  xz: ".xz",
  zst: ".zst",
  lz4: ".lz4",
};

export function formatLabel(fmt: ArchiveFormat | CompressionFormat): string {
  return FORMAT_LABELS[fmt] ?? fmt.toUpperCase();
}

export function formatExtension(fmt: CompressionFormat): string {
  return FORMAT_EXTENSIONS[fmt] ?? ".zip";
}

export function levelLabel(level: CompressionLevel): string {
  return level.charAt(0).toUpperCase() + level.slice(1);
}

export function zipMethodLabel(method: ZipCompressionMethod): string {
  if (method === "stored") return "Store";
  if (method === "zstd") return "Zstandard";
  if (method === "bzip2") return "BZip2";
  if (method === "xz") return "XZ";
  return "Deflate";
}

export function formatBytes(bytes: number | null | undefined): string {
  if (bytes == null || !Number.isFinite(bytes)) return "-";
  if (bytes === 0) return "0 B";
  const units = ["B", "KB", "MB", "GB", "TB"];
  let value = bytes;
  let idx = 0;
  while (value >= 1024 && idx < units.length - 1) {
    value /= 1024;
    idx += 1;
  }
  return `${idx === 0 ? value : value.toFixed(value >= 100 ? 0 : value >= 10 ? 1 : 2)} ${units[idx]}`;
}

export function formatDuration(secs: number): string {
  if (!Number.isFinite(secs) || secs < 0) return "0s";
  if (secs < 1) return `${Math.round(secs * 1000)} ms`;
  if (secs < 60) return `${secs.toFixed(1)}s`;
  const m = Math.floor(secs / 60);
  const s = Math.floor(secs % 60);
  if (m < 60) return `${m}m ${s}s`;
  const h = Math.floor(m / 60);
  return `${h}h ${m % 60}m`;
}

export function formatEta(etaSecs: number | null | undefined): string {
  if (etaSecs == null || !Number.isFinite(etaSecs) || etaSecs <= 0) return "";
  return `~${formatDuration(etaSecs)}`;
}

export function formatRatio(packed: number | null | undefined, raw: number | null | undefined): string {
  if (packed == null || raw == null || raw <= 0) return "-";
  return `${((packed / raw) * 100).toFixed(1)}%`;
}

export function formatDate(unixSecs: number): string {
  if (!unixSecs) return "-";
  return new Date(unixSecs * 1000).toLocaleString(undefined, {
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export function basename(p: string): string {
  const normalized = p.replace(/[\\/]+$/, "");
  const parts = normalized.split(/[\\/]/);
  return parts[parts.length - 1] || p;
}

export function dirname(p: string): string {
  const normalized = p.replace(/[\\/]+$/, "");
  const lastSep = Math.max(normalized.lastIndexOf("/"), normalized.lastIndexOf("\\"));
  if (lastSep <= 0) return normalized;
  // Keep Windows drive root like "C:\"
  if (lastSep === 2 && normalized[1] === ":") {
    return normalized.slice(0, 3);
  }
  return normalized.slice(0, lastSep);
}

export function joinPath(dir: string, name: string): string {
  if (!dir) return name;
  const sep = dir.includes("\\") && !dir.includes("/") ? "\\" : "/";
  const cleanDir = dir.replace(/[\\/]+$/, "");
  return `${cleanDir}${sep}${name}`;
}

export function isArchivePath(path: string): boolean {
  const lower = path.toLowerCase();
  // Support split volumes like foo.zip.001
  const clean = /\.\d{3,}$/.test(lower) ? lower.replace(/\.\d{3,}$/, "") : lower;
  return ARCHIVE_EXTENSIONS.some((ext) => clean.endsWith(`.${ext}`));
}

export function isSingleFileStreamFormat(fmt: CompressionFormat): boolean {
  return fmt === "gz" || fmt === "bz2" || fmt === "xz" || fmt === "zst" || fmt === "lz4";
}

export function formatSupportsPassword(fmt: CompressionFormat): boolean {
  return fmt === "zip" || fmt === "seven_zip";
}

export function formatSupportsThreads(fmt: CompressionFormat): boolean {
  return (
    fmt === "zip" ||
    fmt === "seven_zip" ||
    fmt === "tar_gz" ||
    fmt === "gz" ||
    fmt === "tar_bz2" ||
    fmt === "bz2" ||
    fmt === "tar_xz" ||
    fmt === "xz" ||
    fmt === "zst" ||
    fmt === "tar_zst" ||
    fmt === "lz4" ||
    fmt === "tar_lz4"
  );
}

export function suggestArchiveOutputPath(
  sources: { path: string; is_dir: boolean }[],
  fmt: CompressionFormat,
): string {
  if (sources.length === 0) return "";
  const first = sources[0];
  const ext = formatExtension(fmt);
  const parent = dirname(first.path);
  if (sources.length === 1) {
    const base = basename(first.path);
    const stem = first.is_dir ? base : base.replace(/\.[^.]+$/, "") || base;
    return joinPath(parent, `${stem}${ext}`);
  }
  const parentName = basename(parent) || "archive";
  return joinPath(parent, `${parentName}${ext}`);
}

export function replaceArchiveExtension(currentPath: string, fmt: CompressionFormat): string {
  if (!currentPath) return "";
  const ext = formatExtension(fmt);
  const allExts = Object.values(FORMAT_EXTENSIONS).sort((a, b) => b.length - a.length);
  const lower = currentPath.toLowerCase();
  for (const known of allExts) {
    if (lower.endsWith(known)) {
      return currentPath.slice(0, currentPath.length - known.length) + ext;
    }
  }
  if (lower.endsWith(".exe")) {
    return currentPath.slice(0, currentPath.length - 4) + ext;
  }
  return `${currentPath}${ext}`;
}
