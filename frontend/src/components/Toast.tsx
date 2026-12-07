import { CheckCircle, Info, WarningCircle, X } from "@phosphor-icons/react";
import { useUIStore } from "../state/uiStore";

export default function Toast() {
  const toasts = useUIStore((s) => s.toasts);
  const removeToast = useUIStore((s) => s.removeToast);

  if (toasts.length === 0) return null;

  return (
    <div className="fixed bottom-10 right-4 z-50 flex flex-col gap-2 max-w-sm">
      {toasts.map((toast) => {
        const icon =
          toast.kind === "success" ? (
            <CheckCircle size={17} weight="fill" className="text-emerald-500 shrink-0" />
          ) : toast.kind === "error" ? (
            <WarningCircle size={17} weight="fill" className="text-red-500 shrink-0" />
          ) : (
            <Info size={17} weight="fill" className="text-accent shrink-0" />
          );

        return (
          <div
            key={toast.id}
            className="flex items-center gap-2.5 bg-surface border border-line-strong rounded-lg px-3.5 py-2.5 shadow-modal text-xs text-ink-primary"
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
                className="px-2 py-1 rounded bg-accent-soft text-accent-fg font-medium hover:opacity-90 shrink-0"
              >
                {toast.action.label}
              </button>
            )}
            <button
              type="button"
              onClick={() => removeToast(toast.id)}
              aria-label="Dismiss"
              className="text-ink-muted hover:text-ink-primary shrink-0"
            >
              <X size={13} weight="bold" />
            </button>
          </div>
        );
      })}
    </div>
  );
}
