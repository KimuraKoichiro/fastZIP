import { motion } from "motion/react";
import { CheckCircle, Info, WarningCircle, X } from "@phosphor-icons/react";
import { useUIStore } from "../state/uiStore";

export default function Toast() {
  const toasts = useUIStore((s) => s.toasts);
  const removeToast = useUIStore((s) => s.removeToast);

  if (toasts.length === 0) return null;

  return (
    <div className="fixed bottom-10 right-5 z-50 flex flex-col gap-2 max-w-sm">
      {toasts.map((toast) => {
        const icon =
          toast.kind === "success" ? (
            <CheckCircle size={17} weight="fill" className="text-emerald-600 dark:text-emerald-400 shrink-0" />
          ) : toast.kind === "error" ? (
            <WarningCircle size={17} weight="fill" className="text-red-500 shrink-0" />
          ) : (
            <Info size={17} weight="fill" className="text-accent shrink-0" />
          );

        return (
          <motion.div
            key={toast.id}
            initial={{ opacity: 0, y: 10, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
            className="flex items-center gap-3 bg-surface/95 backdrop-blur-md border border-line-strong rounded-2xl px-4 py-3 shadow-modal text-[13px] text-ink-primary"
          >
            {icon}
            <span className="flex-1 leading-snug break-words">{toast.message}</span>
            {toast.action && (
              <button
                type="button"
                onClick={() => {
                  toast.action?.onClick();
                  removeToast(toast.id);
                }}
                className="text-[13px] font-semibold text-accent-fg hover:underline shrink-0"
              >
                {toast.action.label}
              </button>
            )}
            <button
              type="button"
              onClick={() => removeToast(toast.id)}
              aria-label="Dismiss"
              className="text-ink-muted hover:text-ink-primary shrink-0 transition-colors duration-150"
            >
              <X size={14} weight="bold" />
            </button>
          </motion.div>
        );
      })}
    </div>
  );
}
