import { useEffect, useRef, useState } from "react";
import { motion } from "motion/react";
import { Eye, EyeSlash, LockKey, X } from "@phosphor-icons/react";
import { basename } from "../../lib/format";
import { useI18n } from "../../hooks/useI18n";

export default function PasswordPromptModal({
  archivePath,
  error,
  onSubmit,
  onCancel,
}: {
  archivePath: string;
  error: string;
  onSubmit: (password: string) => void;
  onCancel: () => void;
}) {
  const { t } = useI18n();
  const [value, setValue] = useState("");
  const [show, setShow] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    setTimeout(() => inputRef.current?.focus(), 20);
  }, []);

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!value) return;
    onSubmit(value);
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/40 dark:bg-black/60 backdrop-blur-[6px] flex items-center justify-center p-4"
      onClick={onCancel}
    >
      <motion.form
        initial={{ opacity: 0, scale: 0.97, y: 8 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        transition={{ duration: 0.16, ease: [0.22, 1, 0.36, 1] }}
        onSubmit={submit}
        onClick={(e) => e.stopPropagation()}
        className="modal-surface w-full max-w-sm p-5 space-y-4"
      >
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-lg bg-amber-500/10 text-amber-600 dark:text-amber-400 flex items-center justify-center shrink-0">
              <LockKey size={17} weight="duotone" />
            </div>
            <div className="min-w-0">
              <h3 className="text-[15px] font-semibold text-ink-primary">{t("Password Required")}</h3>
              <p className="text-[12px] text-ink-secondary truncate" title={archivePath}>
                {basename(archivePath)}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onCancel}
            className="text-ink-muted hover:text-ink-primary p-1 rounded-lg hover:bg-hover transition-colors duration-100"
          >
            <X size={15} weight="bold" />
          </button>
        </div>

        <div>
          <label className="block text-[12.5px] font-medium text-ink-secondary mb-1.5">
            {t("Enter archive password")}
          </label>
          <div className="relative">
            <input
              ref={inputRef}
              type={show ? "text" : "password"}
              value={value}
              onChange={(e) => setValue(e.target.value)}
              placeholder={t("Enter archive password")}
              className="w-full pl-3 pr-9 py-1.5 rounded-lg bg-subtle border border-line-subtle text-[13px] text-ink-primary focus:outline-none focus:border-accent focus:ring-2 focus:ring-accent/15"
            />
            <button
              type="button"
              onClick={() => setShow((v) => !v)}
              className="absolute right-2.5 top-1/2 -translate-y-1/2 text-ink-muted hover:text-ink-primary"
            >
              {show ? <EyeSlash size={14} /> : <Eye size={14} />}
            </button>
          </div>
          {error && <p className="mt-2 text-[12px] text-red-500">{error}</p>}
        </div>

        <div className="flex justify-end gap-2 pt-1">
          <button
            type="button"
            onClick={onCancel}
            className="btn-secondary px-3.5 py-1.5 rounded-lg text-[12.5px] font-medium"
          >
            {t("Cancel")}
          </button>
          <button
            type="submit"
            disabled={!value}
            className="btn-primary px-4 py-1.5 rounded-lg text-[12.5px] font-medium"
          >
            {t("Unlock")}
          </button>
        </div>
      </motion.form>
    </div>
  );
}
