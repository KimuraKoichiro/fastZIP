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

/**
 * Feishu / Lark signature 24x3px tricolor bar (#3370FF · #00D6B9 · #133C9A).
 */
export function LarkTricolorBar({ className = "" }: { className?: string }) {
  return (
    <span
      aria-hidden="true"
      className={`inline-flex h-[3px] w-6 rounded-full overflow-hidden shrink-0 ${className}`}
    >
      <span className="flex-1 bg-[#3370FF]" />
      <span className="flex-1 bg-[#00D6B9]" />
      <span className="flex-1 bg-[#133C9A] dark:bg-[#85ACFF]" />
    </span>
  );
}

/**
 * Clipped ambient morning-mist aura backdrop (strictly pointer-events-none & layout-neutral).
 */
export function LarkAuraBackdrop({ variant = "shell" }: { variant?: "shell" | "cover" }) {
  if (variant === "cover") {
    return (
      <div
        aria-hidden="true"
        className="absolute inset-0 overflow-hidden pointer-events-none select-none"
      >
        <div
          className="absolute -top-[35%] -right-[8%] w-[58%] h-[155%] opacity-55 dark:opacity-35"
          style={{
            borderRadius: "62% 38% 55% 45% / 48% 58% 42% 52%",
            background:
              "radial-gradient(circle at 45% 45%, rgba(0, 214, 185, 0.28) 0%, rgba(0, 214, 185, 0) 70%)",
          }}
        />
        <div
          className="absolute -bottom-[45%] left-[12%] w-[52%] h-[145%] opacity-55 dark:opacity-35"
          style={{
            borderRadius: "44% 56% 38% 62% / 56% 42% 58% 44%",
            background:
              "radial-gradient(circle at 50% 50%, rgba(51, 112, 255, 0.24) 0%, rgba(51, 112, 255, 0) 72%)",
          }}
        />
      </div>
    );
  }

  return (
    <div
      aria-hidden="true"
      className="absolute inset-0 overflow-hidden pointer-events-none select-none"
    >
      <div
        className="absolute -top-[18%] left-[18%] w-[36%] h-[34%] opacity-70 dark:opacity-45"
        style={{
          borderRadius: "58% 42% 64% 36% / 46% 54% 46% 54%",
          background:
            "radial-gradient(circle at 50% 40%, rgba(0, 214, 185, 0.08) 0%, transparent 70%)",
        }}
      />
      <div
        className="absolute -top-[20%] right-[14%] w-[40%] h-[36%] opacity-75 dark:opacity-50"
        style={{
          borderRadius: "42% 58% 36% 64% / 54% 46% 54% 46%",
          background:
            "radial-gradient(circle at 50% 40%, rgba(51, 112, 255, 0.09) 0%, transparent 72%)",
        }}
      />
    </div>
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
    <div
      className={`relative w-12 h-12 mx-auto rounded-[10px] bg-base border flex items-center justify-center transition-colors duration-150 select-none pointer-events-none ${
        active
          ? "border-accent bg-accent-soft"
          : "border-line-subtle group-hover:border-line-strong"
      }`}
    >
      {variant === "browse" ? (
        <img
          src={fastzipIcon}
          width={30}
          height={30}
          alt=""
          draggable={false}
          className="object-contain"
        />
      ) : (
        <div className="w-7 h-7 rounded-[7px] bg-accent-soft text-accent-fg flex items-center justify-center">
          <svg width="15" height="15" viewBox="0 0 16 16" fill="none" aria-hidden="true">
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
  );
}
