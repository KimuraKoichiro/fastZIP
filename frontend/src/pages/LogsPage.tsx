import { useEffect, useMemo, useRef, useState } from "react";
import { useVirtualizer } from "@tanstack/react-virtual";
import { Check, Copy, MagnifyingGlass, Trash, X } from "@phosphor-icons/react";
import { useLogStore, type LogLevel } from "../state/logStore";
import { useI18n } from "../hooks/useI18n";
import Switch from "../components/Switch";

const LOG_ROW_HEIGHT = 28;

export default function LogsPage() {
  const { t } = useI18n();
  const logs = useLogStore((s) => s.logs);
  const clearLogs = useLogStore((s) => s.clearLogs);

  const [levelFilter, setLevelFilter] = useState<LogLevel | "all">("all");
  const [search, setSearch] = useState("");
  const [autoScroll, setAutoScroll] = useState(true);
  const [copied, setCopied] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return logs.filter((entry) => {
      if (levelFilter !== "all" && entry.level !== levelFilter) return false;
      if (
        q &&
        !entry.message.toLowerCase().includes(q) &&
        !entry.source.toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [logs, levelFilter, search]);

  const rowVirtualizer = useVirtualizer({
    count: filtered.length,
    getScrollElement: () => containerRef.current,
    estimateSize: () => LOG_ROW_HEIGHT,
    overscan: 20,
  });

  useEffect(() => {
    if (autoScroll && containerRef.current && filtered.length > 0) {
      containerRef.current.scrollTop = containerRef.current.scrollHeight;
    }
  }, [filtered.length, autoScroll]);

  const copyAll = () => {
    const text = filtered
      .map(
        (e) =>
          `${e.time.toISOString()} [${e.level.toUpperCase()}] (${e.source}) ${e.message}`,
      )
      .join("\n");
    navigator.clipboard?.writeText(text).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    });
  };

  const levelBadge = (level: LogLevel) => {
    if (level === "error") return "text-red-500";
    if (level === "warn") return "text-amber-500";
    if (level === "success") return "text-emerald-500";
    return "text-accent-fg";
  };

  return (
    <div className="flex-1 min-h-0 flex flex-col bg-canvas">
      <div className="bg-surface border-b border-line-subtle px-5 py-3 flex flex-wrap items-center justify-between gap-3 shrink-0">
        <div className="flex items-center gap-3 flex-wrap">
          <h2 className="font-display text-sm font-bold text-ink-primary">{t("Activity Logs")}</h2>
          <div className="flex rounded-md border border-line-subtle bg-elevated p-0.5 text-[11px]">
            {(["all", "info", "success", "warn", "error"] as const).map((lvl) => (
              <button
                key={lvl}
                type="button"
                onClick={() => setLevelFilter(lvl)}
                className={`px-2 py-1 rounded-sm font-medium capitalize transition-colors ${
                  levelFilter === lvl
                    ? "bg-surface text-accent-fg shadow-sm"
                    : "text-ink-secondary hover:text-ink-primary"
                }`}
              >
                {t(lvl.charAt(0).toUpperCase() + lvl.slice(1))}
              </button>
            ))}
          </div>
        </div>

        <div className="flex items-center gap-2.5">
          <div className="relative">
            <MagnifyingGlass
              size={13}
              className="absolute left-2.5 top-1/2 -translate-y-1/2 text-ink-muted"
            />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={t("Search logs...")}
              className="w-44 pl-7 pr-6 py-1 rounded-md bg-elevated border border-line-subtle text-xs text-ink-primary placeholder:text-ink-muted focus:outline-none focus:border-accent"
            />
            {search && (
              <button
                type="button"
                onClick={() => setSearch("")}
                className="absolute right-2 top-1/2 -translate-y-1/2 text-ink-muted hover:text-ink-primary"
              >
                <X size={11} />
              </button>
            )}
          </div>

          <div className="inline-flex items-center gap-2 text-xs text-ink-secondary">
            <span>{t("Auto-scroll")}</span>
            <Switch checked={autoScroll} onChange={setAutoScroll} ariaLabel={t("Auto-scroll")} />
          </div>

          <button
            type="button"
            onClick={copyAll}
            disabled={filtered.length === 0}
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-elevated hover:bg-hover border border-line-subtle text-xs text-ink-secondary disabled:opacity-40"
          >
            {copied ? <Check size={12} className="text-emerald-500" /> : <Copy size={12} />}
            <span>{copied ? t("Copied") : t("Copy All")}</span>
          </button>

          <button
            type="button"
            onClick={clearLogs}
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-elevated hover:bg-hover border border-line-subtle text-xs text-ink-secondary hover:text-red-500"
          >
            <Trash size={12} />
            <span>{t("Clear")}</span>
          </button>
        </div>
      </div>

      <div className="flex-1 min-h-0 p-4 flex flex-col">
        {filtered.length === 0 ? (
          <div className="p-10 text-center text-xs text-ink-muted">
            {t("No log entries yet.")}
          </div>
        ) : (
          <div
            ref={containerRef}
            className="flex-1 min-h-0 overflow-auto rounded-lg border border-line-subtle bg-surface font-mono text-xs panel-machined"
          >
            <div
              style={{
                height: `${rowVirtualizer.getTotalSize()}px`,
                width: "100%",
                position: "relative",
              }}
            >
              {rowVirtualizer.getVirtualItems().map((vRow) => {
                const entry = filtered[vRow.index];
                if (!entry) return null;
                return (
                  <div
                    key={entry.id}
                    style={{
                      position: "absolute",
                      top: 0,
                      left: 0,
                      width: "100%",
                      height: `${vRow.size}px`,
                      transform: `translateY(${vRow.start}px)`,
                    }}
                    className="flex items-center gap-3 px-3.5 border-b border-line-subtle hover:bg-hover/60 transition-colors"
                  >
                    <span className="text-ink-muted shrink-0 tabular-nums text-[11px]">
                      {entry.time.toLocaleTimeString()}
                    </span>
                    <span className={`shrink-0 w-16 font-semibold uppercase text-[11px] ${levelBadge(entry.level)}`}>
                      {entry.level}
                    </span>
                    <span className="shrink-0 px-1.5 py-0.5 rounded-sm bg-elevated border border-line-subtle text-[10px] text-ink-muted">
                      {entry.source}
                    </span>
                    <span className="text-ink-primary truncate select-text" title={entry.message}>
                      {entry.message}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
