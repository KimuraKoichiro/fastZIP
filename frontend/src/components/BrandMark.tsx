import { FileArchive } from "@phosphor-icons/react";

export function BrandMark({ size = 20 }: { size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 22 22"
      fill="none"
      aria-hidden="true"
      className="shrink-0"
    >
      <defs>
        <linearGradient id="fz-jewel" x1="2" y1="2" x2="20" y2="20" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="var(--accent-light)" />
          <stop offset="100%" stopColor="var(--accent)" />
        </linearGradient>
      </defs>
      <rect x="1.5" y="1.5" width="19" height="19" rx="5.5" fill="url(#fz-jewel)" />
      <rect
        x="2"
        y="2"
        width="18"
        height="18"
        rx="5"
        stroke="white"
        strokeOpacity="0.28"
        strokeWidth="1"
      />
      <path
        d="M6.8 7.5H15.2M8.3 11H13.7M9.8 14.5H12.2"
        stroke="white"
        strokeWidth="1.75"
        strokeLinecap="round"
      />
    </svg>
  );
}

export function ArchiveStackEmblem({
  active = false,
  variant = "browse",
}: {
  active?: boolean;
  variant?: "browse" | "pack";
}) {
  return (
    <div className="relative w-14 h-14 mx-auto flex items-center justify-center select-none pointer-events-none">
      {/* Soft ambient aura behind stack */}
      <div
        className={`absolute inset-1 rounded-2xl bg-accent-soft blur-md transition-opacity duration-300 ${
          active ? "opacity-100" : "opacity-60 group-hover:opacity-100"
        }`}
      />

      {/* Back card */}
      <div
        className={`absolute w-10 h-10 rounded-xl bg-subtle border border-line-strong/70 shadow-xs transition-transform duration-300 ease-native ${
          active
            ? "-translate-x-2 -translate-y-1.5 -rotate-12"
            : "group-hover:-translate-x-2 group-hover:-translate-y-1.5 group-hover:-rotate-12 -translate-x-1 -rotate-6"
        }`}
      />

      {/* Middle card */}
      <div
        className={`absolute w-10 h-10 rounded-xl bg-base border border-line-strong/80 shadow-xs transition-transform duration-300 ease-native ${
          active
            ? "translate-x-2 -translate-y-1 rotate-12"
            : "group-hover:translate-x-2 group-hover:-translate-y-1 group-hover:rotate-12 translate-x-1 rotate-6"
        }`}
      />

      {/* Front luminous glass sheet */}
      <div
        className={`relative w-11 h-11 rounded-xl bg-base border border-line-strong shadow-thumb flex items-center justify-center transition-transform duration-300 ease-native ${
          active ? "-translate-y-1 scale-105" : "group-hover:-translate-y-1 group-hover:scale-105"
        }`}
      >
        <div className="w-7 h-7 rounded-lg bg-accent-soft text-accent-fg flex items-center justify-center">
          {variant === "browse" ? (
            <FileArchive size={17} weight="duotone" />
          ) : (
            <svg width="15" height="15" viewBox="0 0 16 16" fill="none" aria-hidden="true">
              <path
                d="M8 2.5V13.5M2.5 8H13.5"
                stroke="currentColor"
                strokeWidth="1.8"
                strokeLinecap="round"
              />
            </svg>
          )}
        </div>
      </div>
    </div>
  );
}
