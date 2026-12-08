export function FastZipMark({ size = 22 }: { size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      aria-hidden="true"
      className="shrink-0"
    >
      <rect
        x="1"
        y="1"
        width="22"
        height="22"
        rx="5.5"
        fill="var(--surface-elevated)"
        stroke="var(--border-strong)"
        strokeWidth="1"
      />
      <polygon
        points="12,4.5 18.2,8 12,11.5 5.8,8"
        fill="var(--accent)"
      />
      <polygon
        points="5.8,8 12,11.5 12,12.8 5.8,9.3"
        fill="var(--accent-hover)"
      />
      <polygon
        points="12,11.5 18.2,8 18.2,9.3 12,12.8"
        fill="var(--accent)"
        fillOpacity="0.72"
      />
      <polygon
        points="5.8,10.7 11.4,13.9 11.4,19.5 5.8,16.3"
        fill="var(--surface-base)"
        stroke="currentColor"
        strokeWidth="1.1"
        strokeLinejoin="round"
      />
      <polygon
        points="12.6,13.9 18.2,10.7 18.2,16.3 12.6,19.5"
        fill="var(--surface-elevated)"
        stroke="currentColor"
        strokeWidth="1.1"
        strokeLinejoin="round"
      />
      <line
        x1="12"
        y1="14.2"
        x2="12"
        y2="19"
        stroke="var(--accent-fg)"
        strokeWidth="1.2"
        strokeLinecap="round"
      />
    </svg>
  );
}

export function ArchivePrismGraphic({
  active = false,
  className = "",
}: {
  active?: boolean;
  className?: string;
}) {
  return (
    <svg
      viewBox="0 0 420 196"
      fill="none"
      aria-hidden="true"
      className={className}
    >
      <defs>
        <linearGradient id="fz-beam" x1="88" y1="98" x2="296" y2="98" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="var(--accent)" stopOpacity="0.02" />
          <stop offset="55%" stopColor="var(--accent)" stopOpacity="0.18" />
          <stop offset="100%" stopColor="var(--accent)" stopOpacity="0.03" />
        </linearGradient>
      </defs>

      {/* Plinth baseline */}
      <line
        x1="28"
        y1="170"
        x2="392"
        y2="170"
        stroke="var(--border-subtle)"
        strokeWidth="1"
      />

      {/* Converging field funnel */}
      <polygon points="88,42 268,78 268,120 88,154" fill="url(#fz-beam)" />
      <line
        x1="96"
        y1="44"
        x2="262"
        y2="78"
        stroke="var(--border-subtle)"
        strokeDasharray="3 4"
        strokeWidth="1"
      />
      <line
        x1="96"
        y1="152"
        x2="262"
        y2="120"
        stroke="var(--border-subtle)"
        strokeDasharray="3 4"
        strokeWidth="1"
      />

      {/* Left cascading planar source sheets */}
      <g
        className={`transition-transform duration-300 ease-studio ${
          active ? "translate-x-2" : "group-hover:translate-x-2"
        }`}
      >
        <g transform="translate(34, 42)">
          <polygon
            points="0,12 46,0 56,82 10,94"
            fill="var(--surface-base)"
            stroke="var(--border-strong)"
            strokeWidth="1.1"
          />
          <line x1="12" y1="24" x2="38" y2="17" stroke="var(--border-strong)" strokeWidth="1" />
          <line x1="14" y1="36" x2="40" y2="29" stroke="var(--border-subtle)" strokeWidth="1" />
          <line x1="16" y1="48" x2="35" y2="43" stroke="var(--border-subtle)" strokeWidth="1" />
        </g>

        <g transform="translate(66, 36)">
          <polygon
            points="0,12 46,0 56,84 10,96"
            fill="var(--surface-elevated)"
            stroke="var(--border-strong)"
            strokeWidth="1.1"
          />
          <line x1="12" y1="26" x2="38" y2="19" stroke="var(--accent)" strokeWidth="1.4" />
          <line x1="14" y1="38" x2="40" y2="31" stroke="var(--border-subtle)" strokeWidth="1" />
          <line x1="16" y1="50" x2="36" y2="45" stroke="var(--border-subtle)" strokeWidth="1" />
        </g>

        <g transform="translate(98, 46)">
          <polygon
            points="0,12 46,0 56,80 10,92"
            fill="var(--surface-base)"
            stroke="var(--accent)"
            strokeWidth="1.35"
          />
          <line x1="12" y1="24" x2="38" y2="17" stroke="var(--accent)" strokeWidth="1.5" />
          <line x1="14" y1="36" x2="40" y2="29" stroke="var(--border-strong)" strokeWidth="1" />
          <line x1="16" y1="48" x2="37" y2="42" stroke="var(--border-subtle)" strokeWidth="1" />
        </g>
      </g>

      {/* Center calibration aperture */}
      <g transform="translate(216, 98)">
        <ellipse
          cx="0"
          cy="0"
          rx="16"
          ry="44"
          fill="var(--surface-base)"
          fillOpacity="0.65"
          stroke="var(--accent)"
          strokeWidth="1.5"
        />
        <ellipse
          cx="0"
          cy="0"
          rx="9"
          ry="28"
          stroke="var(--border-strong)"
          strokeWidth="1"
          strokeDasharray="2 3"
        />
        <line x1="-26" y1="0" x2="26" y2="0" stroke="var(--accent)" strokeWidth="1.3" />
      </g>

      {/* Right sealed precision archive cube */}
      <g
        transform="translate(286, 46)"
        className={`transition-transform duration-300 ease-studio ${
          active ? "-translate-x-2" : "group-hover:-translate-x-2"
        }`}
      >
        {/* Soft shadow */}
        <polygon points="48,118 96,98 48,78 0,98" fill="var(--border-subtle)" />
        {/* Top facet */}
        <polygon
          points="48,6 92,28 48,50 4,28"
          fill="var(--accent)"
          stroke="var(--accent)"
          strokeWidth="1.2"
          strokeLinejoin="round"
        />
        {/* Left facet */}
        <polygon
          points="4,28 48,50 48,104 4,82"
          fill="var(--surface-base)"
          stroke="var(--border-strong)"
          strokeWidth="1.2"
          strokeLinejoin="round"
        />
        {/* Right facet */}
        <polygon
          points="48,50 92,28 92,82 48,104"
          fill="var(--surface-elevated)"
          stroke="var(--border-strong)"
          strokeWidth="1.2"
          strokeLinejoin="round"
        />
        {/* Fold detail on top facet */}
        <line
          x1="26"
          y1="17"
          x2="70"
          y2="39"
          stroke="var(--surface-base)"
          strokeWidth="1.4"
          strokeOpacity="0.85"
        />
        <line x1="18" y1="54" x2="36" y2="63" stroke="var(--accent)" strokeWidth="1.6" />
        <line x1="60" y1="62" x2="78" y2="53" stroke="var(--border-strong)" strokeWidth="1.1" />
      </g>
    </svg>
  );
}

export function StagingFolioGraphic({ className = "" }: { className?: string }) {
  return (
    <svg viewBox="0 0 220 116" fill="none" aria-hidden="true" className={className}>
      <line x1="20" y1="100" x2="200" y2="100" stroke="var(--border-subtle)" strokeWidth="1" />
      <polygon
        points="42,74 110,48 178,74 110,98"
        fill="var(--surface-elevated)"
        stroke="var(--border-strong)"
        strokeWidth="1.1"
        strokeLinejoin="round"
      />
      <polygon
        points="42,56 110,30 178,56 110,80"
        fill="var(--surface-base)"
        stroke="var(--border-strong)"
        strokeWidth="1.1"
        strokeLinejoin="round"
      />
      <polygon
        points="42,38 110,12 178,38 110,62"
        fill="var(--accent-soft)"
        stroke="var(--accent)"
        strokeWidth="1.4"
        strokeLinejoin="round"
      />
      <line x1="94" y1="31" x2="126" y2="43" stroke="var(--accent)" strokeWidth="1.5" />
    </svg>
  );
}

export function BenchmarkCurveGraphic({ className = "" }: { className?: string }) {
  const points = [
    { x: 96, y: 50, label: "LZ4", accent: true },
    { x: 162, y: 70, label: "ZST", accent: true },
    { x: 214, y: 92, label: "ZIP", accent: false },
    { x: 256, y: 114, label: "GZ", accent: false },
    { x: 312, y: 146, label: "BZ2", accent: false },
    { x: 356, y: 162, label: "XZ", accent: false },
    { x: 384, y: 170, label: "7Z", accent: true },
  ];

  return (
    <svg viewBox="0 0 430 224" fill="none" aria-hidden="true" className={className}>
      <defs>
        <linearGradient id="fz-curve-fill" x1="0" y1="30" x2="0" y2="188" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="var(--accent)" stopOpacity="0.16" />
          <stop offset="100%" stopColor="var(--accent)" stopOpacity="0.0" />
        </linearGradient>
      </defs>

      {/* Grid hairlines */}
      <line x1="48" y1="54" x2="404" y2="54" stroke="var(--border-subtle)" strokeWidth="1" />
      <line x1="48" y1="100" x2="404" y2="100" stroke="var(--border-subtle)" strokeWidth="1" />
      <line x1="48" y1="146" x2="404" y2="146" stroke="var(--border-subtle)" strokeWidth="1" />

      {/* Axes */}
      <line x1="48" y1="24" x2="48" y2="188" stroke="var(--border-strong)" strokeWidth="1.2" />
      <line x1="48" y1="188" x2="404" y2="188" stroke="var(--border-strong)" strokeWidth="1.2" />

      {/* Shaded envelope under Pareto frontier */}
      <path
        d="M96 50 C 150 62, 224 98, 384 170 L 384 188 L 96 188 Z"
        fill="url(#fz-curve-fill)"
      />

      {/* Frontier curve */}
      <path
        d="M96 50 C 150 62, 224 98, 384 170"
        stroke="var(--accent)"
        strokeWidth="2"
        strokeLinecap="round"
      />

      {/* Codec points */}
      {points.map((pt) => (
        <g key={pt.label}>
          <circle
            cx={pt.x}
            cy={pt.y}
            r={pt.accent ? 4.5 : 3.5}
            fill={pt.accent ? "var(--accent)" : "var(--surface-base)"}
            stroke="var(--accent)"
            strokeWidth="1.6"
          />
          <text
            x={pt.x + 8}
            y={pt.y - 6}
            fill="var(--text-primary)"
            fontSize="11.5"
            fontFamily="JetBrains Mono Variable, monospace"
            fontWeight={pt.accent ? "700" : "500"}
          >
            {pt.label}
          </text>
        </g>
      ))}

      {/* Clean axis labels */}
      <text
        x="48"
        y="16"
        fill="var(--text-muted)"
        fontSize="11.5"
        fontFamily="Bricolage Grotesque Variable, sans-serif"
      >
        Throughput
      </text>
      <text
        x="404"
        y="208"
        textAnchor="end"
        fill="var(--text-muted)"
        fontSize="11.5"
        fontFamily="Bricolage Grotesque Variable, sans-serif"
      >
        Compression ratio
      </text>
    </svg>
  );
}

export function QueueHorizonGraphic({ className = "" }: { className?: string }) {
  return (
    <svg viewBox="0 0 220 88" fill="none" aria-hidden="true" className={className}>
      <line x1="20" y1="22" x2="200" y2="22" stroke="var(--border-subtle)" strokeWidth="2" strokeLinecap="round" />
      <line x1="20" y1="22" x2="144" y2="22" stroke="var(--accent)" strokeWidth="2.5" strokeLinecap="round" />
      <line x1="20" y1="44" x2="200" y2="44" stroke="var(--border-subtle)" strokeWidth="2" strokeLinecap="round" />
      <line x1="20" y1="44" x2="96" y2="44" stroke="var(--border-strong)" strokeWidth="2.5" strokeLinecap="round" />
      <line x1="20" y1="66" x2="200" y2="66" stroke="var(--border-subtle)" strokeWidth="2" strokeLinecap="round" />
      <line x1="20" y1="66" x2="168" y2="66" stroke="var(--accent)" strokeWidth="2.5" strokeOpacity="0.65" strokeLinecap="round" />
    </svg>
  );
}
