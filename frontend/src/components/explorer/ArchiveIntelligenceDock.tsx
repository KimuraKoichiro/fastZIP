import { useMemo, useState } from "react";
import { Aperture, Broom, Export, FolderOpen, Sparkle } from "@phosphor-icons/react";
import { type ArchiveTreeIndex, type VirtualNode } from "../../lib/archiveTree";
import { formatBytes } from "../../lib/format";
import { useI18n } from "../../hooks/useI18n";
import { playLensDrill, playTick } from "../../lib/tactileSound";

export type CategoryFilterKey = "all" | "code" | "media" | "docs" | "archives" | "other";

interface ArchiveIntelligenceDockProps {
  treeIndex: ArchiveTreeIndex;
  currentFolder: string;
  activeCategory: CategoryFilterKey;
  onSelectCategory: (cat: CategoryFilterKey) => void;
  onDrillDown: (folder: string) => void;
  onPreviewFile: (entryPath: string) => void;
  onExpandXRay: () => void;
  onCleanExtract: (keepEntries: string[]) => void;
}

const CODE_EXT = new Set([
  "rs", "ts", "tsx", "js", "jsx", "py", "go", "c", "cpp", "h", "cs", "java",
  "css", "html", "json", "toml", "yaml", "yml", "sh", "ps1", "sql",
]);
const MEDIA_EXT = new Set([
  "png", "jpg", "jpeg", "gif", "webp", "svg", "ico", "mp4", "mov", "mkv", "mp3", "wav", "flac",
]);
const DOC_EXT = new Set(["md", "txt", "pdf", "doc", "docx", "csv", "log", "rtf"]);
const ARCHIVE_EXT = new Set(["zip", "7z", "tar", "gz", "tgz", "bz2", "xz", "zst", "lz4", "rar", "iso", "wim"]);

export function classifyCategory(name: string): Exclude<CategoryFilterKey, "all"> {
  const ext = name.split(".").pop()?.toLowerCase() ?? "";
  if (CODE_EXT.has(ext)) return "code";
  if (MEDIA_EXT.has(ext)) return "media";
  if (DOC_EXT.has(ext)) return "docs";
  if (ARCHIVE_EXT.has(ext)) return "archives";
  return "other";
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

const CATEGORY_META: {
  key: Exclude<CategoryFilterKey, "all">;
  labelKey: string;
  color: string;
}[] = [
  { key: "code", labelKey: "Code", color: "#38bdf8" },
  { key: "media", labelKey: "Media", color: "#fb7185" },
  { key: "docs", labelKey: "Documents", color: "#94a3b8" },
  { key: "archives", labelKey: "Archives", color: "#10b981" },
  { key: "other", labelKey: "Data", color: "#f59e0b" },
];

function describeMiniArc(
  cx: number,
  cy: number,
  rInner: number,
  rOuter: number,
  startAngle: number,
  endAngle: number,
): string {
  const span = Math.min(endAngle - startAngle, Math.PI * 1.999);
  const end = startAngle + span;
  const large = span > Math.PI ? 1 : 0;
  const x1 = cx + rOuter * Math.cos(startAngle);
  const y1 = cy + rOuter * Math.sin(startAngle);
  const x2 = cx + rOuter * Math.cos(end);
  const y2 = cy + rOuter * Math.sin(end);
  const x3 = cx + rInner * Math.cos(end);
  const y3 = cy + rInner * Math.sin(end);
  const x4 = cx + rInner * Math.cos(startAngle);
  const y4 = cy + rInner * Math.sin(startAngle);
  return `M ${x1.toFixed(1)} ${y1.toFixed(1)} A ${rOuter} ${rOuter} 0 ${large} 1 ${x2.toFixed(1)} ${y2.toFixed(1)} L ${x3.toFixed(1)} ${y3.toFixed(1)} A ${rInner} ${rInner} 0 ${large} 0 ${x4.toFixed(1)} ${y4.toFixed(1)} Z`;
}

export default function ArchiveIntelligenceDock({
  treeIndex,
  currentFolder,
  activeCategory,
  onSelectCategory,
  onDrillDown,
  onPreviewFile,
  onExpandXRay,
  onCleanExtract,
}: ArchiveIntelligenceDockProps) {
  const { t } = useI18n();
  const [hoveredNode, setHoveredNode] = useState<VirtualNode | null>(null);

  const { slices, folderTotal, categoryBreakdown, junkPaths, cleanPaths, junkBytes } =
    useMemo(() => {
      const folderChildren = [...(treeIndex.byFolder.get(currentFolder) ?? [])].filter(
        (n) => n.uncompressedSize > 0 || n.isDir,
      );
      folderChildren.sort((a, b) => b.uncompressedSize - a.uncompressedSize);

      const total = folderChildren.reduce((s, n) => s + Math.max(n.uncompressedSize, 1), 0);
      const top = folderChildren.slice(0, 10);
      const palette = ["#10b981", "#38bdf8", "#f59e0b", "#fb7185", "#a78bfa", "#34d399", "#60a5fa", "#fbbf24"];
      const built: { node: VirtualNode; a0: number; a1: number; color: string }[] = [];
      const gap = 0.025;
      const usable = Math.max(0.2, Math.PI * 2 - gap * top.length);
      let cursor = -Math.PI / 2;

      top.forEach((node, idx) => {
        const w = Math.max(node.uncompressedSize, 1);
        const span = total > 0 ? (w / total) * usable : usable / Math.max(1, top.length);
        if (span > 0.03) {
          built.push({
            node,
            a0: cursor,
            a1: cursor + span,
            color: palette[idx % palette.length],
          });
        }
        cursor += span + gap;
      });

      const prefix = currentFolder ? `${currentFolder}/` : "";
      const cats: Record<Exclude<CategoryFilterKey, "all">, { bytes: number; count: number }> = {
        code: { bytes: 0, count: 0 },
        media: { bytes: 0, count: 0 },
        docs: { bytes: 0, count: 0 },
        archives: { bytes: 0, count: 0 },
        other: { bytes: 0, count: 0 },
      };
      const junk: string[] = [];
      const clean: string[] = [];
      let jBytes = 0;

      for (const node of treeIndex.flatNodes) {
        if (node.isDir) continue;
        if (isJunkPath(node.fullPath)) {
          junk.push(node.fullPath);
          jBytes += node.uncompressedSize;
        } else {
          clean.push(node.fullPath);
        }
        if (!currentFolder || node.fullPath.startsWith(prefix)) {
          const c = classifyCategory(node.name);
          cats[c].bytes += node.uncompressedSize;
          cats[c].count += 1;
        }
      }

      return {
        slices: built,
        folderTotal: folderChildren.reduce((s, n) => s + n.uncompressedSize, 0),
        categoryBreakdown: cats,
        junkPaths: junk,
        cleanPaths: clean,
        junkBytes: jBytes,
      };
    }, [treeIndex, currentFolder]);

  const catTotalBytes = Object.values(categoryBreakdown).reduce((s, v) => s + v.bytes, 0);
  const savingsPct =
    treeIndex.totalUncompressed > 0
      ? Math.max(0, Math.round((1 - treeIndex.totalCompressed / treeIndex.totalUncompressed) * 100))
      : 0;

  return (
    <aside className="w-[300px] xl:w-[330px] shrink-0 border-l border-line-subtle bg-canvas/55 overflow-y-auto p-4 space-y-4 hidden lg:flex lg:flex-col">
      {/* Mini Interactive Sunburst Ring inside Double-Bezel */}
      <div className="bezel-outer">
        <div className="bezel-inner p-3.5 space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-[12.5px] font-semibold text-ink-primary flex items-center gap-1.5">
              <Aperture size={14} className="text-accent-fg" />
              <span>{t("Space Breakdown")}</span>
            </span>
            <button
              type="button"
              onClick={() => {
                playTick();
                onExpandXRay();
              }}
              className="text-[12px] font-medium text-accent-fg hover:underline"
            >
              {t("Expand X-Ray")}
            </button>
          </div>

          <div className="relative w-44 h-44 mx-auto flex items-center justify-center">
            <svg viewBox="0 0 180 180" className="w-full h-full select-none">
              <circle
                cx="90"
                cy="90"
                r="40"
                fill="var(--surface-elevated)"
                stroke="var(--border-subtle)"
                strokeWidth="1"
              />
              {slices.map((sl) => {
                const active = hoveredNode?.fullPath === sl.node.fullPath;
                return (
                  <path
                    key={sl.node.fullPath}
                    d={describeMiniArc(90, 90, 46, active ? 82 : 77, sl.a0, sl.a1)}
                    fill={sl.color}
                    fillOpacity={active ? 1 : 0.84}
                    className="cursor-pointer transition-opacity duration-150"
                    onMouseEnter={() => setHoveredNode(sl.node)}
                    onMouseLeave={() => setHoveredNode(null)}
                    onClick={() => {
                      if (sl.node.isDir) {
                        playLensDrill();
                        onDrillDown(sl.node.fullPath);
                      } else {
                        playTick();
                        onPreviewFile(sl.node.fullPath);
                      }
                    }}
                  />
                );
              })}
            </svg>

            <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center px-3">
              <span className="max-w-[74px] text-[11px] text-ink-secondary truncate">
                {hoveredNode ? hoveredNode.name : currentFolder ? currentFolder.split("/").pop() : "/"}
              </span>
              <span className="text-[13.5px] font-bold font-display text-ink-primary tabular-nums">
                {formatBytes(hoveredNode ? hoveredNode.uncompressedSize : folderTotal)}
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* File-Type Composition Filter Bar */}
      <div className="bezel-outer">
        <div className="bezel-inner p-3.5 space-y-3">
          <div className="flex items-center justify-between text-[12.5px]">
            <span className="font-semibold text-ink-primary">{t("Composition")}</span>
            {activeCategory !== "all" && (
              <button
                type="button"
                onClick={() => {
                  playTick();
                  onSelectCategory("all");
                }}
                className="text-[11.5px] text-accent-fg hover:underline"
              >
                {t("All")}
              </button>
            )}
          </div>

          <div className="h-2 w-full rounded-full bg-elevated overflow-hidden flex gap-0.5">
            {CATEGORY_META.map((cat) => {
              const bytes = categoryBreakdown[cat.key].bytes;
              const pct = catTotalBytes > 0 ? (bytes / catTotalBytes) * 100 : 0;
              if (pct < 1) return null;
              return (
                <div
                  key={cat.key}
                  style={{ width: `${pct}%`, backgroundColor: cat.color }}
                  className="h-full rounded-full"
                  title={`${t(cat.labelKey)}: ${formatBytes(bytes)}`}
                />
              );
            })}
          </div>

          <div className="flex flex-wrap gap-1.5">
            {CATEGORY_META.map((cat) => {
              const info = categoryBreakdown[cat.key];
              if (info.count === 0) return null;
              const selected = activeCategory === cat.key;
              return (
                <button
                  key={cat.key}
                  type="button"
                  onClick={() => {
                    playTick();
                    onSelectCategory(selected ? "all" : cat.key);
                  }}
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11.5px] border transition-colors duration-150 tabular-nums ${
                    selected
                      ? "border-accent bg-accent-soft text-accent-fg font-semibold"
                      : "border-line-subtle bg-elevated hover:bg-hover text-ink-secondary hover:text-ink-primary"
                  }`}
                >
                  <span
                    className="w-2 h-2 rounded-full shrink-0"
                    style={{ backgroundColor: cat.color }}
                  />
                  <span>{t(cat.labelKey)}</span>
                  <span className="text-ink-muted">{info.count}</span>
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Savings Gauge & Bloat Radar */}
      <div className="bezel-outer">
        <div className="bezel-inner p-3.5 space-y-2.5 text-[12.5px]">
          <div className="flex items-center justify-between">
            <span className="font-semibold text-ink-primary flex items-center gap-1.5">
              <Sparkle size={13} className="text-accent-fg" />
              <span>{t("Efficiency")}</span>
            </span>
            <span className="font-semibold text-accent-fg tabular-nums">{savingsPct}%</span>
          </div>

          <div className="flex items-center justify-between text-[12px] text-ink-secondary tabular-nums">
            <span>{formatBytes(treeIndex.totalUncompressed)}</span>
            <span>→ {formatBytes(treeIndex.totalCompressed)}</span>
          </div>

          {junkPaths.length > 0 ? (
            <div className="pt-2 border-t border-line-subtle space-y-2">
              <div className="flex items-center justify-between text-amber-500">
                <span className="inline-flex items-center gap-1 font-medium">
                  <Broom size={13} />
                  <span>{t("OS Junk Found")}</span>
                </span>
                <span className="tabular-nums">
                  {junkPaths.length} ({formatBytes(junkBytes)})
                </span>
              </div>
              {cleanPaths.length > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    playTick();
                    onCleanExtract(cleanPaths);
                  }}
                  className="w-full inline-flex items-center justify-center gap-1.5 py-1.5 rounded-lg bg-accent hover:bg-accent-hover text-white text-[12px] font-semibold transition-colors duration-150"
                >
                  <Export size={12} weight="bold" />
                  <span>{t("Clean Extract (Skip Junk)")}</span>
                </button>
              )}
            </div>
          ) : (
            <div className="pt-2 border-t border-line-subtle flex items-center gap-1.5 text-[12px] text-ink-muted">
              <FolderOpen size={13} />
              <span>{t("Clean archive, zero OS metadata")}</span>
            </div>
          )}
        </div>
      </div>
    </aside>
  );
}
