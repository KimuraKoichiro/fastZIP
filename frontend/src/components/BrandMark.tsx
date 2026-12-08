export function BrandMark({ size = 18 }: { size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 20 20"
      fill="none"
      aria-hidden="true"
      className="shrink-0"
    >
      <rect
        x="1.5"
        y="1.5"
        width="17"
        height="17"
        rx="4"
        fill="var(--accent)"
      />
      <path
        d="M6.2 7.2H13.8M7.5 10.1H12.5M8.8 13H11.2"
        stroke="white"
        strokeWidth="1.6"
        strokeLinecap="round"
      />
    </svg>
  );
}
