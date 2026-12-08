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
      className="fixed inset-0 z-50 bg-black/50 backdrop-blur-[4px] flex items-center justify-center p-4"
      onClick={onCancel}
    >
      <motion.form
        initial={{ opacity: 0, scale: 0.96, y: 10 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
        onSubmit={submit}
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-sm bezel-outer rounded-[24px] shadow-modal"
      >
        <div className="bezel-inner rounded-[19px] p-6 space-y-4">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <LockKey size={18} weight="duotone" className="text-amber-600 dark:text-amber-400 shrink-0" />
            <div className="min-w-0">
              <h3 className="text-[16px] font-semibold text-ink-primary">{t("Password Required")}</h3>
              <p className="text-[13px] text-ink-secondary truncate" title={archivePath}>
                {basename(archivePath)}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onCancel}
            className="text-ink-muted hover:text-ink-primary p-1 rounded"
          >
            <X size={15} weight="bold" />
          </button>
        </div>

        <div>
          <label className="block text-[13px] font-medium text-ink-secondary mb-1.5">
            {t("Enter archive password")}
          </label>
          <div className="relative">
            <input
              ref={inputRef}
              type={show ? "text" : "password"}
              value={value}
              onChange={(e) => setValue(e.target.value)}
              placeholder={t("Enter archive password")}
              className="w-full pl-3 pr-9 py-2 rounded-lg bg-elevated border border-line-subtle text-[14px] text-ink-primary focus:outline-none focus:border-accent"
            />
            <button
              type="button"
              onClick={() => setShow((v) => !v)}
              className="absolute right-2.5 top-1/2 -translate-y-1/2 text-ink-muted hover:text-ink-primary"
            >
              {show ? <EyeSlash size={15} /> : <Eye size={15} />}
            </button>
          </div>
          {error && <p className="mt-2 text-[13px] text-red-500">{error}</p>}
        </div>

        <div className="flex justify-end gap-2.5 pt-2">
          <button
            type="button"
            onClick={onCancel}
            className="px-4 py-2 rounded-full bg-elevated hover:bg-hover border border-line-subtle text-[13px] font-medium text-ink-secondary hover:text-ink-primary transition-colors duration-150"
          >
            {t("Cancel")}
          </button>
          <button
            type="submit"
            disabled={!value}
            className="px-5 py-2 rounded-full bg-accent hover:bg-accent-hover text-white text-[13px] font-semibold shadow-glow-accent disabled:opacity-50 disabled:shadow-none transition-colors duration-150 active:scale-[0.98]"
          >
            {t("Unlock")}
          </button>
        </div>
        </div>
      </motion.form>
    </div>
  );
}
