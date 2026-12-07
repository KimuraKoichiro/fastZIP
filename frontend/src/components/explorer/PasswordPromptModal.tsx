import { useEffect, useRef, useState } from "react";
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
      className="fixed inset-0 z-50 bg-black/60 backdrop-blur-[2px] flex items-center justify-center p-4"
      onClick={onCancel}
    >
      <form
        onSubmit={submit}
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-sm bg-surface border border-line-strong rounded-lg shadow-modal p-5 panel-machined"
      >
        <div className="flex items-start justify-between gap-3 mb-4">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-amber-500/15 text-amber-500 flex items-center justify-center">
              <LockKey size={18} weight="duotone" />
            </div>
            <div>
              <h3 className="text-sm font-semibold text-ink-primary">{t("Password Required")}</h3>
              <p className="text-xs text-ink-secondary truncate max-w-[230px]" title={archivePath}>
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

        <label className="block text-xs font-medium text-ink-secondary mb-1.5">
          {t("Enter archive password")}
        </label>
        <div className="relative">
          <input
            ref={inputRef}
            type={show ? "text" : "password"}
            value={value}
            onChange={(e) => setValue(e.target.value)}
            placeholder={t("Enter archive password")}
            className="w-full pl-3 pr-9 py-2 rounded-lg bg-elevated border border-line-subtle text-sm text-ink-primary focus:outline-none focus:border-accent"
          />
          <button
            type="button"
            onClick={() => setShow((v) => !v)}
            className="absolute right-2.5 top-1/2 -translate-y-1/2 text-ink-muted hover:text-ink-primary"
          >
            {show ? <EyeSlash size={15} /> : <Eye size={15} />}
          </button>
        </div>

        {error && <p className="mt-2 text-xs text-red-500">{error}</p>}

        <div className="flex justify-end gap-2 mt-4">
          <button
            type="button"
            onClick={onCancel}
            className="px-3.5 py-1.5 rounded-lg border border-line-subtle text-xs font-medium text-ink-secondary hover:bg-hover transition-colors"
          >
            {t("Cancel")}
          </button>
          <button
            type="submit"
            disabled={!value}
            className="px-4 py-1.5 rounded-lg bg-accent hover:bg-accent-hover text-white text-xs font-medium disabled:opacity-50 transition-colors active:scale-[0.98]"
          >
            {t("Unlock")}
          </button>
        </div>
      </form>
    </div>
  );
}
