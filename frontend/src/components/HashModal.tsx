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
      className="fixed inset-0 z-50 bg-black/35 dark:bg-black/55 backdrop-blur-[2px] flex items-center justify-center p-4"
      onClick={onClose}
    >
      <motion.div
        initial={{ opacity: 0, scale: 0.97, y: 8 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        transition={{ duration: 0.16, ease: [0.22, 1, 0.36, 1] }}
        className="modal-surface w-full max-w-lg flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-5 py-3 lark-card-header flex items-center justify-between gap-3">
          <div className="min-w-0">
            <h3 className="text-[14.5px] font-semibold tracking-[-0.015em] text-lark-indigo">
              {t("Checksum Verifier")}
            </h3>
            <p className="text-[11.5px] text-ink-secondary truncate mt-0.5 tabular-nums" title={filePath}>
              {basename(filePath)}
              {results[0] ? ` (${formatBytes(results[0].file_size)})` : ""}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="text-ink-secondary hover:text-ink-primary p-1 rounded-[6px] hover:bg-base/60 transition-colors duration-100"
          >
            <X size={15} weight="bold" />
          </button>
        </div>

        <div className="p-5 space-y-4 max-h-[75vh] overflow-y-auto">
          {loading && (
            <div className="space-y-2.5 py-1">
              <div className="h-12 rounded-[8px] bg-subtle animate-pulse" />
              <div className="h-12 rounded-[8px] bg-subtle animate-pulse" />
              <div className="h-12 rounded-[8px] bg-subtle animate-pulse" />
            </div>
          )}

          {error && (
            <div className="p-3 rounded-[8px] bg-red-500/10 border border-[#F54A45]/30 text-[12.5px] text-[#F54A45]">
              {error}
            </div>
          )}

          {!loading && !error && (
            <div className="space-y-3.5">
              <p className="text-xs text-ink-secondary">{t("Use MD5 and SHA-1 only for compatibility checks.")}</p>
              <div className="rounded-[8px] border border-line-subtle divide-y divide-line-soft overflow-hidden bg-base">
                {results.map((r) => {
                  const isMatch = matchedAlgo === r.algorithm;
                  return (
                    <div
                      key={r.algorithm}
                      className={`px-3.5 py-2.5 transition-colors duration-100 ${
                        isMatch ? "bg-lark-teal-soft" : ""
                      }`}
                    >
                      <div className="flex items-center justify-between mb-1">
                        <span className="lark-tag lark-tag-neutral uppercase font-semibold">
                          {r.algorithm}
                        </span>
                        <div className="flex items-center gap-3">
                          <span className="text-[11px] text-ink-muted tabular-nums">
                            {formatDuration(r.elapsed)}
                          </span>
                          <button
                            type="button"
                            onClick={() => copyDigest(r.algorithm, r.hex_digest)}
                            className="inline-flex items-center gap-1 text-[11.5px] font-medium text-accent-fg hover:underline"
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
                      <code className="block font-mono text-[11.5px] text-ink-primary break-all select-text">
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
                  className="w-full px-3 py-2 rounded-[6px] bg-base border border-line-subtle text-[12px] font-mono text-ink-primary placeholder:text-ink-muted focus:outline-none focus:border-accent"
                />
                {normalizedExpected && (
                  <div
                    className={`mt-2 flex items-center gap-1.5 text-[12.5px] font-medium ${
                      matchedAlgo ? "text-lark-teal-deep" : "text-[#F54A45]"
                    }`}
                  >
                    {matchedAlgo ? (
                      <>
                        <CheckCircle size={14} weight="fill" />
                        <span>
                          {t("Match")} ({matchedAlgo.toUpperCase()})
                        </span>
                      </>
                    ) : (
                      <>
                        <WarningCircle size={14} weight="fill" />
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
