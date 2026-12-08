import { useEffect, useState } from "react";
import { motion } from "motion/react";
import { Check, CheckCircle, Copy, WarningCircle, X } from "@phosphor-icons/react";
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
      className="fixed inset-0 z-50 bg-black/50 backdrop-blur-[4px] flex items-center justify-center p-4"
      onClick={onClose}
    >
      <motion.div
        initial={{ opacity: 0, scale: 0.96, y: 10 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
        className="w-full max-w-lg bezel-outer rounded-[24px] shadow-modal"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="bezel-inner rounded-[19px] p-6 space-y-5">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <h3 className="text-[16px] font-semibold text-ink-primary">{t("Checksum Verifier")}</h3>
            <p className="text-[13px] text-ink-secondary truncate mt-0.5 tabular-nums" title={filePath}>
              {basename(filePath)}
              {results[0] ? ` (${formatBytes(results[0].file_size)})` : ""}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="text-ink-muted hover:text-ink-primary p-1 rounded transition-colors duration-150"
          >
            <X size={16} weight="bold" />
          </button>
        </div>

        {loading && (
          <div className="space-y-3 py-2">
            <div className="h-12 rounded-lg bg-elevated animate-pulse" />
            <div className="h-12 rounded-lg bg-elevated animate-pulse" />
            <div className="h-12 rounded-lg bg-elevated animate-pulse" />
          </div>
        )}

        {error && (
          <div className="p-3 rounded-lg bg-red-500/10 border border-red-500/30 text-[13px] text-red-500">
            {error}
          </div>
        )}

        {!loading && !error && (
          <div className="space-y-4">
            <div className="divide-y divide-line-subtle border-y border-line-subtle">
              {results.map((r) => {
                const isMatch = matchedAlgo === r.algorithm;
                return (
                  <div
                    key={r.algorithm}
                    className={`py-3 transition-colors duration-150 ${
                      isMatch ? "bg-accent-soft px-2.5 -mx-2.5 rounded-md" : ""
                    }`}
                  >
                    <div className="flex items-center justify-between mb-1">
                      <span className="text-[13px] font-semibold text-ink-secondary">
                        {r.algorithm.toUpperCase()}
                      </span>
                      <div className="flex items-center gap-3">
                        <span className="text-[12px] text-ink-muted tabular-nums">
                          {formatDuration(r.elapsed)}
                        </span>
                        <button
                          type="button"
                          onClick={() => copyDigest(r.algorithm, r.hex_digest)}
                          className="inline-flex items-center gap-1 text-[13px] font-medium text-accent-fg hover:underline"
                        >
                          {copiedAlgo === r.algorithm ? (
                            <>
                              <Check size={13} weight="bold" />
                              <span>{t("Copied")}</span>
                            </>
                          ) : (
                            <>
                              <Copy size={13} />
                              <span>{t("Copy")}</span>
                            </>
                          )}
                        </button>
                      </div>
                    </div>
                    <code className="block font-mono text-[12px] text-ink-primary break-all select-text">
                      {r.hex_digest}
                    </code>
                  </div>
                );
              })}
            </div>

            <div>
              <input
                type="text"
                value={expected}
                onChange={(e) => setExpected(e.target.value)}
                placeholder={t("Verify against expected hash...")}
                className="w-full px-3 py-2 rounded-lg bg-elevated border border-line-subtle text-[13px] font-mono text-ink-primary placeholder:text-ink-muted focus:outline-none focus:border-accent"
              />
              {normalizedExpected && (
                <div
                  className={`mt-2.5 flex items-center gap-1.5 text-[13px] font-medium ${
                    matchedAlgo ? "text-emerald-600 dark:text-emerald-400" : "text-red-500"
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
      </motion.div>
    </div>
  );
}
