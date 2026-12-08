import {
  Folder,
  File,
  FileArchive,
  FileCode,
  FileImage,
  FileAudio,
  FileVideo,
  FileText,
  FilePdf,
} from "@phosphor-icons/react";
import { isArchivePath } from "../lib/format";

const CODE_EXTS = new Set([
  "rs", "ts", "tsx", "js", "jsx", "py", "go", "java", "c", "cpp", "h", "hpp",
  "cs", "json", "toml", "yaml", "yml", "xml", "html", "css", "scss", "sh", "ps1", "bat",
]);
const IMG_EXTS = new Set(["png", "jpg", "jpeg", "gif", "webp", "bmp", "ico", "svg"]);
const AUDIO_EXTS = new Set(["mp3", "wav", "flac", "ogg", "aac", "m4a"]);
const VIDEO_EXTS = new Set(["mp4", "mkv", "mov", "avi", "webm"]);
const TEXT_EXTS = new Set(["txt", "md", "log", "ini", "conf", "cfg", "csv", "tsv"]);

export default function FileIcon({
  name,
  isDir,
  size = 16,
}: {
  name: string;
  isDir: boolean;
  size?: number;
}) {
  if (isDir) {
    return <Folder size={size} weight="duotone" className="text-amber-500 dark:text-amber-400 shrink-0" />;
  }

  if (isArchivePath(name)) {
    return <FileArchive size={size} weight="duotone" className="text-emerald-600 dark:text-emerald-400 shrink-0" />;
  }

  const ext = name.split(".").pop()?.toLowerCase() ?? "";
  if (ext === "pdf") {
    return <FilePdf size={size} weight="duotone" className="text-rose-600 dark:text-rose-400 shrink-0" />;
  }
  if (CODE_EXTS.has(ext)) {
    return <FileCode size={size} weight="duotone" className="text-sky-600 dark:text-sky-400 shrink-0" />;
  }
  if (IMG_EXTS.has(ext)) {
    return <FileImage size={size} weight="duotone" className="text-pink-600 dark:text-pink-400 shrink-0" />;
  }
  if (AUDIO_EXTS.has(ext)) {
    return <FileAudio size={size} weight="duotone" className="text-violet-600 dark:text-violet-400 shrink-0" />;
  }
  if (VIDEO_EXTS.has(ext)) {
    return <FileVideo size={size} weight="duotone" className="text-orange-600 dark:text-orange-400 shrink-0" />;
  }
  if (TEXT_EXTS.has(ext)) {
    return <FileText size={size} weight="duotone" className="text-slate-600 dark:text-slate-300 shrink-0" />;
  }

  return <File size={size} weight="duotone" className="text-ink-muted shrink-0" />;
}
