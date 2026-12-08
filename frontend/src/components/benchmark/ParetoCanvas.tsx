import { useMemo, useState } from "react";
import { ArrowRight } from "@phosphor-icons/react";
import { formatBytes, formatDuration, formatLabel, levelLabel } from "../../lib/format";
import { useI18n } from "../../hooks/useI18n";
import { playTick } from "../../lib/tactileSound";
import type { CompressionFormat, CompressionLevel, DataKind } from "../../types";

export interface ParetoPoint {
  format: CompressionFormat;
  level: CompressionLevel;
  data_kind: DataKind;
  input_bytes: number;
  output_bytes: number;
  elapsed: number;
  ratio: number;
  speedMbps: number;
}

interface ParetoCanvasProps {
  rows: ParetoPoint[];
  onApplyRecipe: (format: CompressionFormat, level: CompressionLevel) => void;
}

export default function ParetoCanvas({ rows, onApplyRecipe }: ParetoCanvasProps) {
  const { t } = useI18n();
  const [selectedIdx, setSelectedIdx] = useState<number | null>(null);
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);

  const W = 720;
  const H = 228;
  const PAD_L = 54;
  const PAD_R = 26;
  const PAD_T = 22;
  const PAD_B = 34;

  const { plotted, frontierPath } = useMemo(() => {
    if (rows.length === 0) return { plotted: [], frontierPath: "" };

    const maxSpeed = Math.max(10, ...rows.map((r) => r.speedMbps)) * 1.08;
    const pts = rows.map((row, idx) => {
      const savedPct = Math.max(0, Math.min(100, (1 - row.ratio) * 100));
      const x = PAD_L + (savedPct / 100) * (W - PAD_L - PAD_R);
      const y = H - PAD_B - (row.speedMbps / maxSpeed) * (H - PAD_T - PAD_B);
      return { idx, row, savedPct, x, y, onFrontier: false };
    });

    // Pareto frontier: highest throughput for any given space savings (non-dominated in savedPct vs speedMbps)
    const bySavedDesc = [...pts].sort(
      (a, b) => b.savedPct - a.savedPct || b.row.speedMbps - a.row.speedMbps,
    );
    const frontier: typeof pts = [];
    let bestSpeedSoFar = -1;
    for (const p of bySavedDesc) {
      if (p.row.speedMbps > bestSpeedSoFar) {
        p.onFrontier = true;
        frontier.push(p);
        bestSpeedSoFar = p.row.speedMbps;
      }
    }
    frontier.sort((a, b) => a.x - b.x);
    const pathD =
      frontier.length >= 2
        ? frontier.map((p, i) => `${i === 0 ? "M" : "L"} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join(" ")
        : "";

    return { plotted: pts, frontierPath: pathD };
  }, [rows]);

  if (plotted.length < 2) return null;

  const activeIdx = hoveredIdx ?? selectedIdx;
  const active = activeIdx !== null ? plotted.find((p) => p.idx === activeIdx) ?? null : null;

  return (
    <div className="border-b border-line-subtle pb-5 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="text-[14px] font-semibold text-ink-primary">
            {t("Live Pareto Frontier")}
          </h3>
          <p className="text-[12.5px] text-ink-secondary">
            {t("Points on the viridian ridge achieve maximum speed for their compression savings. Click any point to apply.")}
          </p>
        </div>

        {active && (
          <div className="flex items-center gap-3 text-[12.5px] tabular-nums">
            <span className="font-medium text-ink-primary">
              {formatLabel(active.row.format)} ({levelLabel(active.row.level)})
            </span>
            <span className="text-accent-fg font-semibold">
              {active.row.speedMbps.toFixed(1)} MB/s
            </span>
            <span className="text-ink-secondary">
              {active.savedPct.toFixed(1)}% {t("saved")} ({formatBytes(active.row.output_bytes)},{" "}
              {formatDuration(active.row.elapsed)})
            </span>
            {selectedIdx === active.idx && (
              <button
                type="button"
                onClick={() => {
                  playTick();
                  onApplyRecipe(active.row.format, active.row.level);
                }}
                className="inline-flex items-center gap-1.5 px-3 py-1 rounded-lg bg-accent hover:bg-accent-hover text-white font-semibold transition-colors duration-150"
              >
                <span>{t("Use Recipe in Compress")}</span>
                <ArrowRight size={12} weight="bold" />
              </button>
            )}
          </div>
        )}
      </div>

      <svg viewBox={`0 0 ${W} ${H}`} className="w-full h-56 select-none overflow-visible">
        {/* Horizontal Grid Hairlines */}
        {[0.25, 0.5, 0.75, 1].map((f) => {
          const y = PAD_T + (1 - f) * (H - PAD_T - PAD_B);
          return (
            <line
              key={f}
              x1={PAD_L}
              y1={y}
              x2={W - PAD_R}
              y2={y}
              stroke="var(--border-subtle)"
              strokeWidth="1"
            />
          );
        })}

        {/* Axes */}
        <line x1={PAD_L} y1={PAD_T} x2={PAD_L} y2={H - PAD_B} stroke="var(--border-strong)" strokeWidth="1.2" />
        <line x1={PAD_L} y1={H - PAD_B} x2={W - PAD_R} y2={H - PAD_B} stroke="var(--border-strong)" strokeWidth="1.2" />

        <text
          x={PAD_L}
          y={13}
          fill="var(--text-muted)"
          fontSize="11"
          fontFamily="Bricolage Grotesque Variable, sans-serif"
        >
          {t("Throughput (MB/s)")}
        </text>
        <text
          x={W - PAD_R}
          y={H - 8}
          textAnchor="end"
          fill="var(--text-muted)"
          fontSize="11"
          fontFamily="Bricolage Grotesque Variable, sans-serif"
        >
          {t("Space Saved (%)")}
        </text>

        {/* Crosshair on active point */}
        {active && (
          <>
            <line
              x1={active.x}
              y1={PAD_T}
              x2={active.x}
              y2={H - PAD_B}
              stroke="var(--accent)"
              strokeOpacity="0.32"
              strokeDasharray="3 3"
              strokeWidth="1"
            />
            <line
              x1={PAD_L}
              y1={active.y}
              x2={W - PAD_R}
              y2={active.y}
              stroke="var(--accent)"
              strokeOpacity="0.32"
              strokeDasharray="3 3"
              strokeWidth="1"
            />
          </>
        )}

        {/* Pareto Ridge Line */}
        {frontierPath && (
          <path
            d={frontierPath}
            fill="none"
            stroke="var(--accent)"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeOpacity="0.85"
          />
        )}

        {/* Codec Scatter Points */}
        {plotted.map((pt) => {
          const isActive = activeIdx === pt.idx;
          return (
            <g
              key={`${pt.idx}:${pt.row.format}:${pt.row.level}`}
              className="cursor-pointer"
              onMouseEnter={() => setHoveredIdx(pt.idx)}
              onMouseLeave={() => setHoveredIdx(null)}
              onClick={() => {
                playTick();
                setSelectedIdx(pt.idx);
              }}
            >
              <circle
                cx={pt.x}
                cy={pt.y}
                r={isActive ? 7 : pt.onFrontier ? 5 : 3.5}
                fill={pt.onFrontier || isActive ? "var(--accent)" : "var(--surface-elevated)"}
                stroke={isActive ? "var(--text-primary)" : "var(--accent)"}
                strokeWidth={isActive ? 2 : 1.3}
              />
              {(pt.onFrontier || isActive) && (
                <text
                  x={pt.x + 8}
                  y={pt.y - 6}
                  fill="var(--text-primary)"
                  fontSize="10.5"
                  fontFamily="JetBrains Mono Variable, monospace"
                  fontWeight={isActive ? "700" : "500"}
                >
                  {formatLabel(pt.row.format)}
                </text>
              )}
            </g>
          );
        })}
      </svg>
    </div>
  );
}
