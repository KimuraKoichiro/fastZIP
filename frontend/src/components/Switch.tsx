export default function Switch({
  checked,
  onChange,
  disabled = false,
  ariaLabel,
}: {
  checked: boolean;
  onChange: (next: boolean) => void;
  disabled?: boolean;
  ariaLabel?: string;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={ariaLabel}
      disabled={disabled}
      onClick={() => !disabled && onChange(!checked)}
      className={`relative inline-flex h-[18px] w-[32px] shrink-0 items-center rounded-full border transition-[background-color,border-color] duration-150 ease-native focus:outline-none focus-visible:ring-2 focus-visible:ring-accent/40 disabled:opacity-40 disabled:cursor-not-allowed ${
        checked
          ? "bg-accent border-accent"
          : "bg-hover border-line-strong hover:border-ink-muted"
      }`}
    >
      <span
        className={`pointer-events-none inline-block h-[12px] w-[12px] transform rounded-full bg-white shadow-xs transition-transform duration-150 ease-native ${
          checked ? "translate-x-[16px]" : "translate-x-[2px]"
        }`}
      />
    </button>
  );
}
