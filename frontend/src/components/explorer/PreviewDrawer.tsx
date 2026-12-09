import { useState } from "react";
import { Check, Copy, Export, WarningCircle, X } from "@phosphor-icons/react";
import { basename, formatBytes } from "../../lib/format";
import { useI18n } from "../../hooks/useI18n";
import FileIcon from "../FileIcon";
import type { EntryPreview } from "../../types";

export default function PreviewDrawer({
  entryPath,
  preview,
  loading,
  error,
  onExtractOne,
  onClose,
}: {
  entryPath: string | null;
  preview: EntryPreview | null;
  loading: boolean;
  error: string;
  onExtractOne: (path: string) => void;
  onClose: () => void;
}) {
  const { t } = useI18n();
  const [copied, setCopied] = useState(false);

  if (!entryPath && !preview && !loading && !error) return null;

  const targetPath = preview?.path ?? entryPath ?? "";

  const copyContent = () => {
    const content = preview?.text_content ?? preview?.hex_dump;
    if (!content) return;
    navigator.clipboard?.writeText(content).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    });
  };

  return (
    <aside className="w-[380px] xl:w-[440px] shrink-0 border-l border-line-subtle bg-canvas flex flex-col min-h-0">
      <div className="h-11 px-4 lark-card-header flex items-center justify-between gap-2.5 shrink-0">
        <div className="flex items-center gap-2 min-w-0">
          <FileIcon name={basename(targetPath)} isDir={false} size={16} />
          <div className="min-w-0">
            <div
              className="text-[12.5px] font-semibold text-lark-indigo truncate"
              title={targetPath}
            >
              {basename(targetPath)}
            </div>
            <div className="text-[11px] text-ink-secondary truncate tabular-nums">
              {preview
                ? `${preview.kind.toUpperCase()} · ${formatBytes(preview.total_size ?? preview.preview_bytes)}${
                    preview.truncated ? ` (${t("Preview truncated")})` : ""
                  }`
                : targetPath}
            </div>
          </div>
        </div>

        <div className="flex items-center gap-1 shrink-0">
          {(preview?.text_content || preview?.hex_dump) && (
            <button
              type="button"
              onClick={copyContent}
              title={t("Copy")}
              className="p-1.5 rounded-[6px] text-ink-secondary hover:text-ink-primary hover:bg-base/60 transition-colors duration-100"
            >
              {copied ? (
                <Check size={14} className="text-lark-teal-deep" />
              ) : (
                <Copy size={14} />
              )}
            </button>
          )}
          {targetPath && (
            <button
              type="button"
              onClick={() => onExtractOne(targetPath)}
              title={t("Extract this file")}
              className="btn-primary inline-flex items-center gap-1 px-2.5 py-1 rounded-[6px] text-[11.5px] font-medium"
            >
              <Export size={12} weight="bold" />
              <span>{t("Extract this file")}</span>
            </button>
          )}
          <button
            type="button"
            onClick={onClose}
            title="Esc"
            className="p-1.5 rounded-[6px] text-ink-secondary hover:text-ink-primary hover:bg-base/60 transition-colors duration-100"
          >
            <X size={14} weight="bold" />
          </button>
        </div>
      </div>

      <div className="flex-1 min-h-0 overflow-auto p-3.5">
        {loading && (
          <div className="space-y-2.5 p-1">
            <div className="h-3.5 w-3/4 rounded bg-hover animate-pulse" />
            <div className="h-3.5 w-full rounded bg-hover animate-pulse" />
            <div className="h-3.5 w-5/6 rounded bg-hover animate-pulse" />
            <div className="h-3.5 w-2/3 rounded bg-hover animate-pulse" />
            <p className="text-[12px] text-ink-muted pt-1">{t("Loading preview...")}</p>
          </div>
        )}

        {!loading && error && (
          <div className="rounded-[8px] border border-[#F54A45]/30 bg-red-500/10 p-3.5 text-[12.5px] text-[#F54A45] flex items-start gap-2">
            <WarningCircle size={15} className="shrink-0 mt-0.5" />
            <span className="break-words">{error}</span>
          </div>
        )}

        {!loading && !error && preview?.kind === "image" && preview.base64_data && (
          <div className="h-full flex items-center justify-center rounded-[8px] border border-line-subtle bg-base p-4">
            <img
              src={`data:${preview.mime_type};base64,${preview.base64_data}`}
              alt={basename(targetPath)}
              className="max-w-full max-h-full object-contain rounded-[6px]"
            />
          </div>
        )}

        {!loading && !error && preview?.kind === "text" && preview.text_content !== null && (
          <pre className="text-[12px] font-mono leading-relaxed text-ink-primary whitespace-pre-wrap break-words bg-base border border-line-subtle rounded-[8px] p-4 select-text">
            {preview.text_content}
          </pre>
        )}

        {!loading && !error && preview?.kind === "binary" && preview.hex_dump && (
          <pre className="text-[11.5px] font-mono leading-relaxed text-ink-secondary whitespace-pre bg-base border border-line-subtle rounded-[8px] p-4 overflow-x-auto select-text">
            {preview.hex_dump}
          </pre>
        )}
      </div>
    </aside>
  );
}
