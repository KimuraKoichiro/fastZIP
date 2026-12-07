import { useEffect, useState } from "react";
import { Check, CheckCircle, Copy, Fingerprint, WarningCircle, X } from "@phosphor-icons/react";
import { tauriInvoke } from "../lib/tauri";
import { basename, formatBytes, formatDuration } from "../lib/format";
import { useI18n } from "../hooks/useI18n";
import type { ChecksumResult } from "../types";

export default function HashModal({
  filePath,
  onClose,
}: {
  filePath: string;
  onClose: () => void;
}) {
  const { t } = useI18n();
  const [results, setResults] = useState<ChecksumResult[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [expected, setExpected] = useState("");
  const [copiedAlgo, setCopiedAlgo] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError("");
    tauriInvoke<ChecksumResult[]>("calculate_all_checksums", { path: filePath })
      .then((res) => {
        if (active) {
          setResults(res);
          setLoading(false);
        }
      })
      .catch((err) => {
        if (active) {
          setError(err instanceof Error ? err.message : String(err));
          setLoading(false);
        }
      });
    return () => {
      active = false;
    };
  }, [filePath]);

  const normalizedExpected = expected.trim().toLowerCase();
  const matchedAlgo = normalizedExpected
    ? results.find((r) => r.hex_digest.toLowerCase() === normalizedExpected)?.algorithm ?? null
    : null;

  const copyDigest = (algo: string, hex: string) => {
    navigator.clipboard?.writeText(hex).then(() => {
      setCopiedAlgo(algo);
      setTimeout(() => setCopiedAlgo(null), 1500);
    });
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/60 backdrop-blur-[2px] flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-lg bg-surface border border-line-strong rounded-lg shadow-modal p-5 panel-machined"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3 mb-4">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-lg bg-accent-soft text-accent-fg flex items-center justify-center shrink-0">
              <Fingerprint size={18} weight="duotone" />
            </div>
            <div className="min-w-0">
              <h3 className="text-sm font-semibold text-ink-primary">{t("Checksum Verifier")}</h3>
              <p className="text-xs text-ink-secondary truncate" title={filePath}>
                {basename(filePath)}
                {results[0] ? ` · ${formatBytes(results[0].file_size)}` : ""}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="text-ink-muted hover:text-ink-primary p-1 rounded"
          >
            <X size={15} weight="bold" />
          </button>
        </div>

        {loading && (
          <div className="space-y-2 py-4">
            <div className="h-10 rounded-lg bg-elevated animate-pulse" />
            <div className="h-10 rounded-lg bg-elevated animate-pulse" />
            <div className="h-10 rounded-lg bg-elevated animate-pulse" />
          </div>
        )}

        {error && (
          <div className="p-3 rounded-lg bg-red-500/10 border border-red-500/30 text-xs text-red-500">
            {error}
          </div>
        )}

        {!loading && !error && (
          <div className="space-y-3">
            <div className="space-y-2">
              {results.map((r) => {
                const isMatch = matchedAlgo === r.algorithm;
                return (
                  <div
                    key={r.algorithm}
                    className={`rounded-lg border p-2.5 transition-colors ${
                      isMatch
                        ? "border-emerald-500/60 bg-emerald-500/10"
                        : "border-line-subtle bg-elevated"
                    }`}
                  >
                    <div className="flex items-center justify-between mb-1">
                      <span className="text-[11px] font-semibold uppercase tracking-wide text-ink-secondary">
                        {r.algorithm}
                      </span>
                      <div className="flex items-center gap-2">
                        <span className="text-[10px] font-mono text-ink-muted tabular-nums">
                          {formatDuration(r.elapsed)}
                        </span>
                        <button
                          type="button"
                          onClick={() => copyDigest(r.algorithm, r.hex_digest)}
                          className="inline-flex items-center gap-1 text-[11px] text-accent-fg hover:underline"
                        >
                          {copiedAlgo === r.algorithm ? (
                            <>
                              <Check size={12} weight="bold" />
                              <span>{t("Copied")}</span>
                            </>
                          ) : (
                            <>
                              <Copy size={12} />
                              <span>{t("Copy")}</span>
                            </>
                          )}
                        </button>
                      </div>
                    </div>
                    <code className="block font-mono text-xs text-ink-primary break-all select-text">
                      {r.hex_digest}
                    </code>
                  </div>
                );
              })}
            </div>

            <div className="pt-2 border-t border-line-subtle">
              <input
                type="text"
                value={expected}
                onChange={(e) => setExpected(e.target.value)}
                placeholder={t("Verify against expected hash...")}
                className="w-full px-3 py-2 rounded-lg bg-elevated border border-line-subtle text-xs font-mono text-ink-primary placeholder:text-ink-muted focus:outline-none focus:border-accent"
              />
              {normalizedExpected && (
                <div
                  className={`mt-2 flex items-center gap-1.5 text-xs font-medium ${
                    matchedAlgo ? "text-emerald-500" : "text-red-500"
                  }`}
                >
                  {matchedAlgo ? (
                    <>
                      <CheckCircle size={15} weight="fill" />
                      <span>
                        {t("Match")} ({matchedAlgo.toUpperCase()})
                      </span>
                    </>
                  ) : (
                    <>
                      <WarningCircle size={15} weight="fill" />
                      <span>{t("Mismatch")}</span>
                    </>
                  )}
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
