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
    <div className="w-[420px] xl:w-[480px] shrink-0 border-l border-line-subtle bg-surface flex flex-col min-h-0">
      {/* Header */}
      <div className="px-3.5 py-2.5 border-b border-line-subtle flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <FileIcon name={basename(targetPath)} isDir={false} size={17} />
          <div className="min-w-0">
            <div className="text-xs font-display font-semibold text-ink-primary truncate" title={targetPath}>
              {basename(targetPath)}
            </div>
            <div className="text-[11px] text-ink-muted truncate font-mono">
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
              className="p-1.5 rounded-md text-ink-secondary hover:text-ink-primary hover:bg-hover transition-colors"
            >
              {copied ? <Check size={14} className="text-emerald-500" /> : <Copy size={14} />}
            </button>
          )}
          {targetPath && (
            <button
              type="button"
              onClick={() => onExtractOne(targetPath)}
              title={t("Extract this file")}
              className="inline-flex items-center gap-1 px-2 py-1 rounded-md bg-accent-soft text-accent-fg text-[11px] font-medium hover:opacity-90"
            >
              <Export size={13} />
              <span>{t("Extract this file")}</span>
            </button>
          )}
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-md text-ink-muted hover:text-ink-primary hover:bg-hover"
          >
            <X size={14} weight="bold" />
          </button>
        </div>
      </div>

      {/* Body */}
      <div className="flex-1 min-h-0 overflow-auto p-3.5 bg-canvas">
        {loading && (
          <div className="space-y-2">
            <div className="h-4 w-3/4 rounded bg-elevated animate-pulse" />
            <div className="h-4 w-full rounded bg-elevated animate-pulse" />
            <div className="h-4 w-5/6 rounded bg-elevated animate-pulse" />
            <div className="h-4 w-2/3 rounded bg-elevated animate-pulse" />
            <p className="text-xs text-ink-muted pt-2">{t("Loading preview...")}</p>
          </div>
        )}

        {!loading && error && (
          <div className="rounded-lg border border-red-500/30 bg-red-500/10 p-3 text-xs text-red-500 flex items-start gap-2">
            <WarningCircle size={16} className="shrink-0 mt-0.5" />
            <span className="break-words">{error}</span>
          </div>
        )}

        {!loading && !error && preview?.kind === "image" && preview.base64_data && (
          <div className="h-full flex items-center justify-center rounded-lg border border-line-subtle bg-surface p-4">
            <img
              src={`data:${preview.mime_type};base64,${preview.base64_data}`}
              alt={basename(targetPath)}
              className="max-w-full max-h-full object-contain rounded"
            />
          </div>
        )}

        {!loading && !error && preview?.kind === "text" && preview.text_content !== null && (
          <pre className="text-xs font-mono leading-relaxed text-ink-primary whitespace-pre-wrap break-words bg-surface border border-line-subtle rounded-lg p-3 select-text">
            {preview.text_content}
          </pre>
        )}

        {!loading && !error && preview?.kind === "binary" && preview.hex_dump && (
          <pre className="text-[11px] font-mono leading-relaxed text-ink-secondary whitespace-pre bg-surface border border-line-subtle rounded-lg p-3 overflow-x-auto select-text">
            {preview.hex_dump}
          </pre>
        )}
      </div>
    </div>
  );
}
