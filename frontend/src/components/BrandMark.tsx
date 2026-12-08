import fastzipIcon from "../assets/fastzip-icon.png";

export function BrandMark({ size = 20 }: { size?: number }) {
  return (
    <img
      src={fastzipIcon}
      width={size}
      height={size}
      alt="FastZIP"
      draggable={false}
      className="shrink-0 object-contain select-none"
    />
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
    <div className="relative w-16 h-16 mx-auto flex items-center justify-center select-none pointer-events-none">
      {/* Subtle Edge/Lark teal-cyan-cobalt ambient aura */}
      <div
        className={`absolute inset-1 rounded-2xl bg-gradient-to-br from-[#00D6B9]/25 via-[#18C3FB]/20 to-[#2968F5]/25 blur-lg transition-opacity duration-300 ${
          active ? "opacity-100" : "opacity-65 group-hover:opacity-100"
        }`}
      />

      {/* Back card */}
      <div
        className={`absolute w-11 h-11 rounded-xl bg-subtle border border-line-strong/70 shadow-xs transition-transform duration-300 ease-native ${
          active
            ? "-translate-x-2.5 -translate-y-1.5 -rotate-12"
            : "group-hover:-translate-x-2.5 group-hover:-translate-y-1.5 group-hover:-rotate-12 -translate-x-1 -rotate-6"
        }`}
      />

      {/* Middle card */}
      <div
        className={`absolute w-11 h-11 rounded-xl bg-base border border-line-strong/80 shadow-xs transition-transform duration-300 ease-native ${
          active
            ? "translate-x-2.5 -translate-y-1 rotate-12"
            : "group-hover:translate-x-2.5 group-hover:-translate-y-1 group-hover:rotate-12 translate-x-1 rotate-6"
        }`}
      />

      {/* Front luminous glass sheet */}
      <div
        className={`relative w-12 h-12 rounded-2xl bg-base border border-line-strong shadow-thumb flex items-center justify-center transition-transform duration-300 ease-native ${
          active ? "-translate-y-1 scale-105" : "group-hover:-translate-y-1 group-hover:scale-105"
        }`}
      >
        {variant === "browse" ? (
          <img
            src={fastzipIcon}
            width={34}
            height={34}
            alt=""
            draggable={false}
            className="object-contain"
          />
        ) : (
          <div className="w-8 h-8 rounded-xl bg-gradient-to-br from-[#00D6B9]/15 via-[#18C3FB]/15 to-[#2968F5]/20 text-accent-fg flex items-center justify-center">
            <svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden="true">
              <path
                d="M8 2.5V13.5M2.5 8H13.5"
                stroke="currentColor"
                strokeWidth="1.9"
                strokeLinecap="round"
              />
            </svg>
          </div>
        )}
      </div>
    </div>
  );
}
