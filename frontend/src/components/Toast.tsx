import { AnimatePresence, motion } from "motion/react";
import { CheckCircle, Info, WarningCircle, X } from "@phosphor-icons/react";
import { useUIStore } from "../state/uiStore";

export default function Toast() {
  const toasts = useUIStore((s) => s.toasts);
  const removeToast = useUIStore((s) => s.removeToast);

  return (
    <div className="fixed bottom-9 right-4 z-50 flex flex-col gap-2 max-w-sm pointer-events-none">
      <AnimatePresence>
        {toasts.map((toast) => {
          const borderStripe =
            toast.kind === "success"
              ? "border-l-[3px] border-l-[#00A28E]"
              : toast.kind === "error"
                ? "border-l-[3px] border-l-[#F54A45]"
                : "border-l-[3px] border-l-accent";

          const icon =
            toast.kind === "success" ? (
              <CheckCircle size={15} weight="fill" className="text-lark-teal-deep shrink-0" />
            ) : toast.kind === "error" ? (
              <WarningCircle size={15} weight="fill" className="text-[#F54A45] shrink-0" />
            ) : (
              <Info size={15} weight="fill" className="text-accent shrink-0" />
            );

          return (
            <motion.div
              key={toast.id}
              initial={{ opacity: 0, y: 10, scale: 0.96 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 6, scale: 0.97 }}
              transition={{ duration: 0.16, ease: [0.22, 1, 0.36, 1] }}
              className={`pointer-events-auto modal-surface rounded-[8px] px-3.5 py-2.5 flex items-center gap-2.5 text-[12.5px] text-ink-primary ${borderStripe}`}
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
                  className="text-[12px] font-semibold text-accent-fg hover:underline shrink-0"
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
      </AnimatePresence>
    </div>
  );
}
