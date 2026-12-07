import {
  FolderOpen,
  FileArchive,
  HardDrives,
  ListChecks,
  Gauge,
  TerminalWindow,
  GearSix,
  SidebarSimple,
} from "@phosphor-icons/react";
import { useUIStore } from "../state/uiStore";
import { useTaskStore } from "../state/taskStore";
import { useLogStore } from "../state/logStore";
import { useI18n } from "../hooks/useI18n";
import type { PageKey } from "../types";

interface NavItem {
  key: PageKey;
  labelKey: string;
  shortcut: string;
  Icon: typeof FolderOpen;
}

const PRIMARY_ITEMS: NavItem[] = [
  { key: "explorer", labelKey: "Explorer", shortcut: "Ctrl+1", Icon: FolderOpen },
  { key: "compress", labelKey: "Compress", shortcut: "Ctrl+2", Icon: FileArchive },
  { key: "files", labelKey: "File Manager", shortcut: "Ctrl+3", Icon: HardDrives },
  { key: "tasks", labelKey: "Tasks", shortcut: "Ctrl+4", Icon: ListChecks },
  { key: "benchmark", labelKey: "Benchmark", shortcut: "Ctrl+5", Icon: Gauge },
];

const UTILITY_ITEMS: NavItem[] = [
  { key: "logs", labelKey: "Logs", shortcut: "Ctrl+6", Icon: TerminalWindow },
  { key: "settings", labelKey: "Settings", shortcut: "Ctrl+7", Icon: GearSix },
];

export default function SideNav() {
  const { t } = useI18n();
  const activePage = useUIStore((s) => s.activePage);
  const setPage = useUIStore((s) => s.setPage);
  const collapsed = useUIStore((s) => s.sidebarCollapsed);
  const toggleSidebar = useUIStore((s) => s.toggleSidebar);
  const runningCount = useTaskStore((s) => s.tasks.filter((x) => x.status === "running").length);
  const errorCount = useLogStore((s) => s.logs.filter((x) => x.level === "error").length);

  const renderItem = ({ key, labelKey, shortcut, Icon }: NavItem) => {
    const active = activePage === key;
    const badge = key === "tasks" ? runningCount : key === "logs" ? errorCount : 0;
    const badgeColor =
      key === "logs" && errorCount > 0
        ? "bg-red-500/15 text-red-500"
        : "bg-accent-soft text-accent-fg";

    return (
      <button
        key={key}
        type="button"
        onClick={() => setPage(key)}
        title={`${t(labelKey)} (${shortcut})`}
        className={`group relative w-full flex items-center gap-2.5 rounded-lg transition-colors text-[13px] font-medium ${
          collapsed ? "justify-center h-10 px-0" : "h-9 px-2.5"
        } ${
          active
            ? "bg-accent-soft text-accent-fg"
            : "text-ink-secondary hover:text-ink-primary hover:bg-hover"
        }`}
      >
        {active && (
          <span className="absolute left-0 top-2 bottom-2 w-[3px] rounded-r-full bg-accent" />
        )}
        <Icon size={18} weight={active ? "fill" : "regular"} className="shrink-0" />
        {!collapsed && <span className="truncate flex-1 text-left">{t(labelKey)}</span>}
        {badge > 0 && (
          <span
            className={`${
              collapsed
                ? "absolute top-1 right-1 min-w-[14px] h-[14px] text-[9px] px-1"
                : "text-[11px] px-1.5 py-0.5"
            } rounded-full font-semibold tabular-nums leading-none flex items-center justify-center ${badgeColor}`}
          >
            {badge}
          </span>
        )}
      </button>
    );
  };

  return (
    <aside
      className={`bg-surface border-r border-line-subtle flex flex-col justify-between py-2.5 px-2 shrink-0 transition-[width] duration-150 ${
        collapsed ? "w-[58px]" : "w-[200px]"
      }`}
    >
      <div className="space-y-1">
        {PRIMARY_ITEMS.map(renderItem)}
      </div>

      <div className="space-y-1 pt-2 border-t border-line-subtle">
        {UTILITY_ITEMS.map(renderItem)}
        <button
          type="button"
          onClick={toggleSidebar}
          title={collapsed ? "Expand sidebar" : "Collapse sidebar"}
          className={`w-full flex items-center gap-2.5 rounded-lg text-xs text-ink-muted hover:text-ink-primary hover:bg-hover transition-colors ${
            collapsed ? "justify-center h-9 px-0" : "h-8 px-2.5"
          }`}
        >
          <SidebarSimple size={16} />
          {!collapsed && <span className="truncate">Collapse</span>}
        </button>
      </div>
    </aside>
  );
}
