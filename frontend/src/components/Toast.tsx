import { motion } from "motion/react";
import { CheckCircle, Info, WarningCircle, X } from "@phosphor-icons/react";
import { useUIStore } from "../state/uiStore";

export default function Toast() {
  const toasts = useUIStore((s) => s.toasts);
  const removeToast = useUIStore((s) => s.removeToast);

  if (toasts.length === 0) return null;

  return (
    <div className="fixed bottom-9 right-4 z-50 flex flex-col gap-2 max-w-sm">
      {toasts.map((toast) => {
        const icon =
          toast.kind === "success" ? (
            <CheckCircle size={15} weight="fill" className="text-emerald-600 dark:text-emerald-400 shrink-0" />
          ) : toast.kind === "error" ? (
            <WarningCircle size={15} weight="fill" className="text-red-500 shrink-0" />
          ) : (
            <Info size={15} weight="fill" className="text-accent shrink-0" />
          );

        return (
          <motion.div
            key={toast.id}
            initial={{ opacity: 0, y: 8, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            transition={{ duration: 0.15, ease: [0.22, 1, 0.36, 1] }}
            className="flex items-center gap-2.5 bg-base/95 backdrop-blur-md border border-line-strong rounded-lg px-3.5 py-2.5 shadow-modal text-[12.5px] text-ink-primary"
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
                className="text-[12px] font-medium text-accent-fg hover:underline shrink-0"
              >
                {toast.action.label}
              </button>
            )}
            <button
              type="button"
              onClick={() => removeToast(toast.id)}
              aria-label="Dismiss"
              className="text-ink-muted hover:text-ink-primary shrink-0 transition-colors duration-100"
            >
              <X size={13} weight="bold" />
            </button>
          </motion.div>
        );
      })}
    </div>
  );
}
