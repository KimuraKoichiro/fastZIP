import { useEffect, useMemo, useRef, useState } from "react";
import { useVirtualizer } from "@tanstack/react-virtual";
import { Check, Copy, MagnifyingGlass, Trash, X } from "@phosphor-icons/react";
import { useLogStore, type LogLevel } from "../state/logStore";
import { useI18n } from "../hooks/useI18n";
import Switch from "../components/Switch";

const LOG_ROW_HEIGHT = 32;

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

  const levelColor = (level: LogLevel) => {
    if (level === "error") return "text-red-500";
    if (level === "warn") return "text-amber-600 dark:text-amber-400";
    if (level === "success") return "text-emerald-600 dark:text-emerald-400";
    return "text-accent-fg";
  };

  return (
    <div className="flex-1 min-h-0 flex flex-col bg-surface">
      <div className="border-b border-line-subtle px-6 py-4 flex flex-wrap items-center justify-between gap-3 shrink-0">
        <div className="flex items-center gap-5 flex-wrap">
          <h2 className="text-[16px] font-semibold text-ink-primary">{t("Activity Logs")}</h2>
          <div className="flex rounded-full border border-line-subtle bg-elevated p-0.5 text-[13px]">
            {(["all", "info", "success", "warn", "error"] as const).map((lvl) => (
              <button
                key={lvl}
                type="button"
                onClick={() => setLevelFilter(lvl)}
                className={`px-3 py-1 rounded-full font-medium transition-colors duration-150 ${
                  levelFilter === lvl
                    ? "bg-surface text-accent-fg shadow-sm font-semibold"
                    : "text-ink-secondary hover:text-ink-primary"
                }`}
              >
                {t(lvl.charAt(0).toUpperCase() + lvl.slice(1))}
              </button>
            ))}
          </div>
        </div>

        <div className="flex items-center gap-4">
          <div className="relative">
            <MagnifyingGlass
              size={14}
              className="absolute left-3 top-1/2 -translate-y-1/2 text-ink-muted"
            />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={t("Search logs...")}
              className="w-52 pl-8 pr-7 py-1.5 rounded-full bg-elevated border border-line-subtle text-[13px] text-ink-primary placeholder:text-ink-muted focus:outline-none focus:border-accent"
            />
            {search && (
              <button
                type="button"
                onClick={() => setSearch("")}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-ink-muted hover:text-ink-primary"
              >
                <X size={12} />
              </button>
            )}
          </div>

          <div className="inline-flex items-center gap-2 text-[13px] text-ink-secondary">
            <span>{t("Auto-scroll")}</span>
            <Switch checked={autoScroll} onChange={setAutoScroll} ariaLabel={t("Auto-scroll")} />
          </div>

          <button
            type="button"
            onClick={copyAll}
            disabled={filtered.length === 0}
            className="inline-flex items-center gap-1.5 text-[13px] font-medium text-ink-secondary hover:text-ink-primary disabled:opacity-40 transition-colors duration-150"
          >
            {copied ? <Check size={14} className="text-emerald-500" /> : <Copy size={14} />}
            <span>{copied ? t("Copied") : t("Copy All")}</span>
          </button>

          <button
            type="button"
            onClick={clearLogs}
            className="inline-flex items-center gap-1.5 text-[13px] font-medium text-ink-secondary hover:text-red-500 transition-colors duration-150"
          >
            <Trash size={14} />
            <span>{t("Clear")}</span>
          </button>
        </div>
      </div>

      <div className="flex-1 min-h-0 flex flex-col">
        {filtered.length === 0 ? (
          <div className="p-12 text-center text-[14px] text-ink-muted">
            {t("No log entries yet.")}
          </div>
        ) : (
          <div
            ref={containerRef}
            className="flex-1 min-h-0 overflow-auto bg-surface font-mono text-[12.5px]"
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
                    className="flex items-center gap-4 px-6 border-b border-line-subtle hover:bg-hover/50 transition-colors duration-100"
                  >
                    <span className="text-ink-muted shrink-0 tabular-nums">
                      {entry.time.toLocaleTimeString()}
                    </span>
                    <span className={`shrink-0 w-16 font-semibold ${levelColor(entry.level)}`}>
                      {entry.level}
                    </span>
                    <span className="shrink-0 w-20 text-ink-secondary truncate">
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
