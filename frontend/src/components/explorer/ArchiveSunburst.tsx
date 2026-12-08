import { useMemo, useState } from "react";
import { Aperture, ArrowUp, Broom, Export, Eye, Fire, FolderOpen, Palette } from "@phosphor-icons/react";
import { type ArchiveTreeIndex, type VirtualNode } from "../../lib/archiveTree";
import { formatBytes } from "../../lib/format";
import { useI18n } from "../../hooks/useI18n";
import { playLensDrill, playTick } from "../../lib/tactileSound";

type ColorLens = "category" | "heat";

interface SunburstArc {
  id: string;
  node: VirtualNode;
  depth: number;
  startAngle: number;
  endAngle: number;
  size: number;
  packed: number;
  fill: string;
  isOther?: boolean;
}

interface ArchiveSunburstProps {
  treeIndex: ArchiveTreeIndex;
  currentFolder: string;
  onDrillDown: (folder: string) => void;
  onPreviewFile: (entryPath: string) => void;
  onCleanExtract: (keepEntries: string[]) => void;
}

const CODE_EXT = new Set(["rs", "ts", "tsx", "js", "jsx", "py", "go", "c", "cpp", "h", "cs", "java", "css", "html", "json", "toml", "yaml", "yml", "sh", "ps1"]);
const MEDIA_EXT = new Set(["png", "jpg", "jpeg", "gif", "webp", "svg", "ico", "mp4", "mov", "mkv", "mp3", "wav", "flac"]);
const DOC_EXT = new Set(["md", "txt", "pdf", "doc", "docx", "csv", "log", "rtf"]);
const ARCHIVE_EXT = new Set(["zip", "7z", "tar", "gz", "tgz", "bz2", "xz", "zst", "lz4", "rar", "iso", "wim"]);

function extOf(name: string): string {
  const idx = name.lastIndexOf(".");
  return idx >= 0 ? name.slice(idx + 1).toLowerCase() : "";
}

function isJunkPath(fullPath: string): boolean {
  const lower = fullPath.toLowerCase();
  const base = lower.split("/").pop() ?? "";
  return (
    lower.startsWith("__macosx/") ||
    lower.includes("/__macosx/") ||
    base === ".ds_store" ||
    base === "thumbs.db" ||
    base === "desktop.ini"
  );
}

function categoryColor(node: VirtualNode, depth: number): string {
  if (node.isDir) {
    return depth === 0 ? "#1f7a5c" : depth === 1 ? "#2b8a6b" : "#3a9a7a";
  }
  const ext = extOf(node.name);
  if (CODE_EXT.has(ext)) return "#157a5b";
  if (MEDIA_EXT.has(ext)) return "#c46d43";
  if (DOC_EXT.has(ext)) return "#4c6b8a";
  if (ARCHIVE_EXT.has(ext)) return "#7d567c";
  return "#a5853b";
}

function heatColor(uncompressed: number, compressed: number): string {
  if (uncompressed <= 0 || compressed <= 0) return "#6b7d75";
  const savings = Math.max(0, Math.min(1, 1 - compressed / uncompressed));
  if (savings >= 0.65) return "#157a5b"; // High compression savings
  if (savings >= 0.35) return "#2f8f69";
  if (savings >= 0.15) return "#b5892f"; // Moderate
  return "#c45b43"; // Incompressible / bloated
}

function polarToCartesian(cx: number, cy: number, r: number, angleRad: number) {
  return {
    x: cx + r * Math.cos(angleRad),
    y: cy + r * Math.sin(angleRad),
  };
}

function describeArcSector(
  cx: number,
  cy: number,
  rInner: number,
  rOuter: number,
  startAngle: number,
  endAngle: number,
): string {
  const span = Math.min(endAngle - startAngle, Math.PI * 1.999);
  const clampedEnd = startAngle + span;
  const largeArc = span > Math.PI ? 1 : 0;

  const p1 = polarToCartesian(cx, cy, rOuter, startAngle);
  const p2 = polarToCartesian(cx, cy, rOuter, clampedEnd);
  const p3 = polarToCartesian(cx, cy, rInner, clampedEnd);
  const p4 = polarToCartesian(cx, cy, rInner, startAngle);

  return [
    `M ${p1.x.toFixed(2)} ${p1.y.toFixed(2)}`,
    `A ${rOuter} ${rOuter} 0 ${largeArc} 1 ${p2.x.toFixed(2)} ${p2.y.toFixed(2)}`,
    `L ${p3.x.toFixed(2)} ${p3.y.toFixed(2)}`,
    `A ${rInner} ${rInner} 0 ${largeArc} 0 ${p4.x.toFixed(2)} ${p4.y.toFixed(2)}`,
    "Z",
  ].join(" ");
}

export default function ArchiveSunburst({
  treeIndex,
  currentFolder,
  onDrillDown,
  onPreviewFile,
  onCleanExtract,
}: ArchiveSunburstProps) {
  const { t } = useI18n();
  const [lens, setLens] = useState<ColorLens>("category");
  const [hoveredArc, setHoveredArc] = useState<SunburstArc | null>(null);

  const junkStats = useMemo(() => {
    const junkPaths: string[] = [];
    const cleanFilePaths: string[] = [];
    const nestedArchives: VirtualNode[] = [];
    let junkBytes = 0;

    for (const node of treeIndex.flatNodes) {
      if (node.isDir) continue;
      if (isJunkPath(node.fullPath)) {
        junkPaths.push(node.fullPath);
        junkBytes += node.uncompressedSize;
      } else {
        cleanFilePaths.push(node.fullPath);
      }
      if (ARCHIVE_EXT.has(extOf(node.name))) {
        nestedArchives.push(node);
      }
    }
    return { junkPaths, cleanFilePaths, junkBytes, nestedArchives };
  }, [treeIndex]);

  const { arcs, rootSize, rootPacked, topItems } = useMemo(() => {
    const children = [...(treeIndex.byFolder.get(currentFolder) ?? [])].filter(
      (n) => n.uncompressedSize > 0 || n.isDir,
    );
    children.sort((a, b) => b.uncompressedSize - a.uncompressedSize);

    const totalPacked = children.reduce((s, c) => s + c.compressedSize, 0);
    const builtArcs: SunburstArc[] = [];

    const addLevel = (
      nodes: VirtualNode[],
      depth: number,
      startA: number,
      endA: number,
    ) => {
      if (depth > 2 || nodes.length === 0) return;
      const span = endA - startA;
      if (span < 0.04) return;

      const sorted = [...nodes].sort(
        (a, b) => Math.max(b.uncompressedSize, 1) - Math.max(a.uncompressedSize, 1),
      );
      const levelTotal = sorted.reduce((s, n) => s + Math.max(n.uncompressedSize, 1), 0);
      if (levelTotal <= 0) return;

      // Aggregate tiny trailing slices so SVG remains sharp even for 50k files
      const maxSlices = depth === 0 ? 14 : 10;
      const head = sorted.slice(0, maxSlices);
      const tail = sorted.slice(maxSlices);

      const items: { node: VirtualNode; weight: number; packed: number; isOther?: boolean }[] =
        head.map((n) => ({
          node: n,
          weight: Math.max(n.uncompressedSize, 1),
          packed: n.compressedSize,
        }));

      if (tail.length > 0) {
        const tailSize = tail.reduce((s, n) => s + Math.max(n.uncompressedSize, 1), 0);
        const tailPacked = tail.reduce((s, n) => s + n.compressedSize, 0);
        items.push({
          node: {
            name: `${tail.length} ${t("more items")}`,
            fullPath: currentFolder,
            searchKey: "",
            isDir: false,
            uncompressedSize: tailSize,
            compressedSize: tailPacked,
            hasSize: true,
            fileCount: tail.length,
          },
          weight: tailSize,
          packed: tailPacked,
          isOther: true,
        });
      }

      const gap = Math.min(0.014, span / Math.max(items.length * 4, 1));
      const usableSpan = Math.max(0.01, span - gap * items.length);
      let cursor = startA;

      for (const item of items) {
        const sliceSpan = (item.weight / levelTotal) * usableSpan;
        const a0 = cursor;
        const a1 = cursor + sliceSpan;
        cursor = a1 + gap;

        if (sliceSpan < 0.015) continue;

        const fill = item.isOther
          ? "#7c8d85"
          : lens === "category"
            ? categoryColor(item.node, depth)
            : heatColor(item.node.uncompressedSize, item.node.compressedSize);

        builtArcs.push({
          id: `${depth}:${item.node.fullPath}:${item.isOther ? "other" : "node"}`,
          node: item.node,
          depth,
          startAngle: a0,
          endAngle: a1,
          size: item.node.uncompressedSize,
          packed: item.packed,
          fill,
          isOther: item.isOther,
        });

        if (item.node.isDir && !item.isOther && depth < 2) {
          const kids = treeIndex.byFolder.get(item.node.fullPath) ?? [];
          addLevel(kids, depth + 1, a0, a1);
        }
      }
    };

    addLevel(children, 0, -Math.PI / 2, (Math.PI * 3) / 2);

    return {
      arcs: builtArcs,
      rootSize: children.reduce((s, c) => s + c.uncompressedSize, 0),
      rootPacked: totalPacked,
      topItems: children.slice(0, 8),
    };
  }, [treeIndex, currentFolder, lens, t]);

  const rings = [
    { r0: 66, r1: 112 },
    { r0: 117, r1: 158 },
    { r0: 163, r1: 194 },
  ];

  const activeName = hoveredArc
    ? hoveredArc.node.name
    : currentFolder
      ? currentFolder.split("/").pop() ?? currentFolder
      : "/";
  const activeSize = hoveredArc ? hoveredArc.size : rootSize;
  const activePacked = hoveredArc ? hoveredArc.packed : rootPacked;
  const activeSavings =
    activeSize > 0 && activePacked > 0
      ? Math.max(0, Math.round((1 - activePacked / activeSize) * 100))
      : null;

  const parentFolder = currentFolder.includes("/")
    ? currentFolder.slice(0, currentFolder.lastIndexOf("/"))
    : "";

  return (
    <div className="flex-1 min-h-0 overflow-auto bg-surface">
      <div className="max-w-6xl mx-auto px-6 py-6 grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        {/* Left: Interactive Sunburst Canvas */}
        <div className="lg:col-span-7 flex flex-col items-center">
          <div className="w-full flex items-center justify-between mb-3">
            <div className="flex items-center gap-2 text-[13px] text-ink-secondary">
              <Aperture size={15} className="text-accent-fg" />
              <span className="font-medium text-ink-primary">{t("X-Ray Storage Lens")}</span>
              {currentFolder && (
                <button
                  type="button"
                  onClick={() => {
                    playLensDrill();
                    onDrillDown(parentFolder);
                  }}
                  className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-elevated hover:bg-hover text-[12px] text-ink-primary transition-colors duration-150"
                >
                  <ArrowUp size={11} />
                  <span>{t("Up")}</span>
                </button>
              )}
            </div>

            <div className="flex rounded-lg border border-line-subtle bg-elevated p-0.5 text-[12.5px]">
              <button
                type="button"
                onClick={() => {
                  playTick();
                  setLens("category");
                }}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md font-medium transition-colors duration-150 ${
                  lens === "category"
                    ? "bg-surface text-accent-fg shadow-sm font-semibold"
                    : "text-ink-secondary hover:text-ink-primary"
                }`}
              >
                <Palette size={13} />
                <span>{t("Category")}</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  playTick();
                  setLens("heat");
                }}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md font-medium transition-colors duration-150 ${
                  lens === "heat"
                    ? "bg-surface text-accent-fg shadow-sm font-semibold"
                    : "text-ink-secondary hover:text-ink-primary"
                }`}
              >
                <Fire size={13} />
                <span>{t("Savings Heat")}</span>
              </button>
            </div>
          </div>

          <div className="relative w-full max-w-[430px] aspect-square flex items-center justify-center">
            <svg viewBox="0 0 420 420" className="w-full h-full select-none">
              <circle
                cx="210"
                cy="210"
                r="60"
                fill="var(--surface-elevated)"
                stroke="var(--border-subtle)"
                strokeWidth="1.2"
                onClick={() => {
                  if (currentFolder) {
                    playLensDrill();
                    onDrillDown(parentFolder);
                  }
                }}
                className={currentFolder ? "cursor-pointer hover:opacity-90" : ""}
              />

              {arcs.map((arc) => {
                const ring = rings[arc.depth] ?? rings[2];
                const isHovered = hoveredArc?.id === arc.id;
                const d = describeArcSector(
                  210,
                  210,
                  ring.r0,
                  isHovered ? ring.r1 + 5 : ring.r1,
                  arc.startAngle,
                  arc.endAngle,
                );
                return (
                  <path
                    key={arc.id}
                    d={d}
                    fill={arc.fill}
                    fillOpacity={isHovered ? 0.98 : arc.depth === 0 ? 0.88 : arc.depth === 1 ? 0.72 : 0.56}
                    stroke="var(--surface-base)"
                    strokeWidth="1.2"
                    className={`transition-opacity duration-150 ${
                      arc.isOther ? "cursor-default" : "cursor-pointer"
                    }`}
                    onMouseEnter={() => setHoveredArc(arc)}
                    onMouseLeave={() => setHoveredArc(null)}
                    onClick={() => {
                      if (arc.isOther) return;
                      if (arc.node.isDir) {
                        playLensDrill();
                        onDrillDown(arc.node.fullPath);
                      } else {
                        playTick();
                        onPreviewFile(arc.node.fullPath);
                      }
                    }}
                  />
                );
              })}
            </svg>

            {/* Center Telemetry Hub */}
            <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center px-4">
              <div className="max-w-[104px] text-[12px] font-medium text-ink-secondary truncate">
                {activeName}
              </div>
              <div className="text-[16px] font-bold font-display text-ink-primary tabular-nums leading-tight mt-0.5">
                {formatBytes(activeSize)}
              </div>
              <div className="text-[11.5px] text-accent-fg font-medium tabular-nums mt-0.5">
                {activeSavings !== null ? `${activeSavings}% ${t("saved")}` : t("directory")}
              </div>
            </div>
          </div>

          <p className="mt-2 text-[12.5px] text-ink-muted text-center">
            {lens === "category"
              ? t("Click any folder ring to zoom in, or click a file slice to preview in memory.")
              : t("Viridian slices compress tightly; terracotta slices are near-incompressible.")}
          </p>
        </div>

        {/* Right: Ranked Breakdown + OS Junk / Bloat Radar */}
        <div className="lg:col-span-5 space-y-6 divide-y divide-line-subtle">
          <div>
            <div className="flex items-center justify-between mb-3">
              <h2 className="text-[14px] font-semibold text-ink-primary">
                {t("Heaviest Items Here")}
              </h2>
              <span className="text-[12.5px] text-ink-muted tabular-nums">
                {topItems.length} / {treeIndex.byFolder.get(currentFolder)?.length ?? 0}
              </span>
            </div>

            <div className="divide-y divide-line-subtle border-t border-b border-line-subtle">
              {topItems.map((node) => {
                const share =
                  rootSize > 0 ? Math.max(2, Math.round((node.uncompressedSize / rootSize) * 100)) : 0;
                return (
                  <button
                    key={node.fullPath}
                    type="button"
                    onClick={() => {
                      if (node.isDir) {
                        playLensDrill();
                        onDrillDown(node.fullPath);
                      } else {
                        playTick();
                        onPreviewFile(node.fullPath);
                      }
                    }}
                    className="w-full py-2.5 px-2 flex items-center justify-between gap-3 hover:bg-hover/60 text-left transition-colors duration-100"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2 text-[13.5px] font-medium text-ink-primary truncate">
                        {node.isDir ? (
                          <FolderOpen size={14} className="text-accent-fg shrink-0" />
                        ) : (
                          <Eye size={14} className="text-ink-muted shrink-0" />
                        )}
                        <span className="truncate">{node.name}</span>
                      </div>
                      <div className="mt-1.5 h-1 w-full rounded-full bg-elevated overflow-hidden">
                        <div
                          className="h-full rounded-full bg-accent"
                          style={{ width: `${share}%` }}
                        />
                      </div>
                    </div>
                    <div className="text-right shrink-0 tabular-nums">
                      <div className="text-[13px] font-semibold text-ink-primary">
                        {formatBytes(node.uncompressedSize)}
                      </div>
                      <div className="text-[11.5px] text-ink-muted">{share}%</div>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="pt-5 space-y-3">
            <div className="flex items-center gap-2">
              <Broom size={15} className="text-accent-fg" />
              <h2 className="text-[14px] font-semibold text-ink-primary">
                {t("Bloat & Junk Radar")}
              </h2>
            </div>

            {junkStats.junkPaths.length > 0 ? (
              <div className="rounded-xl border border-line-subtle bg-canvas/70 p-3.5 space-y-2.5">
                <p className="text-[13px] text-ink-secondary">
                  {t("Detected OS metadata entries inside this archive:")}{" "}
                  <span className="font-semibold text-ink-primary tabular-nums">
                    {junkStats.junkPaths.length} ({formatBytes(junkStats.junkBytes)})
                  </span>
                </p>
                <div className="text-[12px] font-mono text-ink-muted truncate">
                  {junkStats.junkPaths.slice(0, 3).join(", ")}
                </div>
                {junkStats.cleanFilePaths.length > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      playTick();
                      onCleanExtract(junkStats.cleanFilePaths);
                    }}
                    className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-lg bg-accent hover:bg-accent-hover text-white text-[12.5px] font-semibold transition-colors duration-150"
                  >
                    <Export size={13} weight="bold" />
                    <span>{t("Clean Extract (Skip Junk)")}</span>
                  </button>
                )}
              </div>
            ) : (
              <p className="text-[13px] text-ink-secondary">
                {t("No macOS resource forks or Windows thumbnail caches detected.")}
              </p>
            )}

            {junkStats.nestedArchives.length > 0 && (
              <p className="text-[12.5px] text-ink-muted tabular-nums">
                {t("Nested archives inside")}: {junkStats.nestedArchives.length} (
                {junkStats.nestedArchives
                  .slice(0, 2)
                  .map((n) => n.name)
                  .join(", ")}
                )
              </p>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
