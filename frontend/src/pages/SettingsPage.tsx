import { useState } from "react";
import { open as openExternal } from "@tauri-apps/plugin-shell";
import {
  ArrowSquareOut,
  ArrowsClockwise,
  CheckCircle,
  Desktop,
  Moon,
  Sun,
  WarningCircle,
} from "@phosphor-icons/react";
import appIcon from "../assets/fastzip-icon.png";
import { useSettingsStore } from "../state/settingsStore";
import { useCompressStore } from "../state/compressStore";
import { useUIStore } from "../state/uiStore";
import { useI18n } from "../hooks/useI18n";
import { tauriInvoke } from "../lib/tauri";
import Switch from "../components/Switch";
import type { AppPreferences, OverwriteMode, ReleaseInfo, ThemeMode } from "../types";

export default function SettingsPage() {
  const { t } = useI18n();
  const addToast = useUIStore((s) => s.addToast);
  const {
    language,
    theme,
    autoUpdate,
    autoStart,
    locales,
    preferences,
    systemInfo,
    backends,
    setLanguage,
    setTheme,
    setAutoUpdate,
    setAutoStart,
    setPreferences,
    refreshBackends,
  } = useSettingsStore();

  const [checkingUpdate, setCheckingUpdate] = useState(false);
  const [updateNote, setUpdateNote] = useState<string>("");

  const changeLanguage = async (code: string) => {
    try {
      await tauriInvoke("set_language", { code });
      setLanguage(code);
      addToast("Language updated", "success");
    } catch (err) {
      addToast(String(err), "error");
    }
  };

  const changeTheme = async (next: ThemeMode) => {
    try {
      await tauriInvoke("set_theme", { theme: next });
      setTheme(next);
    } catch (err) {
      addToast(String(err), "error");
    }
  };

  const setAutoUpdateEnabled = async (next: boolean) => {
    try {
      await tauriInvoke("set_auto_update_enabled", { enabled: next });
      setAutoUpdate(next);
    } catch (err) {
      addToast(String(err), "error");
    }
  };

  const setAutoStartEnabled = async (next: boolean) => {
    try {
      await tauriInvoke("set_autostart_enabled", { enabled: next });
      setAutoStart(next);
      addToast(next ? "Autostart enabled" : "Autostart disabled", "success");
    } catch (err) {
      addToast(String(err), "error");
    }
  };

  const updatePref = async <K extends keyof AppPreferences>(key: K, value: AppPreferences[K]) => {
    const next: AppPreferences = { ...preferences, [key]: value };
    setPreferences(next);
    if (key === "default_threads") {
      const threadsVal = Number(value);
      useCompressStore
        .getState()
        .setThreads(threadsVal > 0 ? threadsVal : (systemInfo?.cpu_count ?? 8));
    }
    try {
      await tauriInvoke("set_app_preferences", { preferences: next });
    } catch (err) {
      addToast(String(err), "error");
    }
  };

  const checkUpdatesNow = async () => {
    setCheckingUpdate(true);
    setUpdateNote("");
    try {
      const info = await tauriInvoke<ReleaseInfo | null>("check_for_updates");
      if (info) {
        setUpdateNote(`v${info.version} available`);
        addToast(`FastZIP v${info.version} is available`, "info", {
          label: t("Download"),
          onClick: () => openExternal(info.download_url).catch(() => {}),
        });
      } else {
        setUpdateNote(t("You are up to date"));
      }
    } catch (err) {
      setUpdateNote(String(err));
    } finally {
      setCheckingUpdate(false);
    }
  };

  const themeOptions: { key: ThemeMode; labelKey: string; Icon: typeof Sun }[] = [
    { key: "light", labelKey: "Light", Icon: Sun },
    { key: "dark", labelKey: "Dark", Icon: Moon },
    { key: "system", labelKey: "System", Icon: Desktop },
  ];

  const cpuCount = systemInfo?.cpu_count ?? 8;

  return (
    <div className="flex-1 min-h-0 overflow-auto bg-canvas p-6">
      <div className="max-w-3xl mx-auto space-y-5">
        <h2 className="font-display text-base font-bold text-ink-primary">{t("Settings")}</h2>

        {/* Appearance & Language */}
        <section className="rounded-lg border border-line-subtle bg-surface p-5 space-y-4 panel-machined">
          <h3 className="text-[11px] font-semibold uppercase tracking-wider text-ink-muted">
            {t("Appearance")}
          </h3>

          <div className="grid grid-cols-3 gap-2.5">
            {themeOptions.map(({ key, labelKey, Icon }) => {
              const active = theme === key;
              return (
                <button
                  key={key}
                  type="button"
                  onClick={() => changeTheme(key)}
                  className={`flex items-center justify-center gap-2 py-2.5 px-3 rounded-md border text-xs font-medium transition-colors ${
                    active
                      ? "border-accent bg-accent-soft text-accent-fg"
                      : "border-line-subtle bg-elevated text-ink-secondary hover:text-ink-primary"
                  }`}
                >
                  <Icon size={15} weight={active ? "fill" : "regular"} />
                  <span>{t(labelKey)}</span>
                </button>
              );
            })}
          </div>

          <div className="pt-3 border-t border-line-subtle flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div>
              <div className="text-xs font-medium text-ink-primary">{t("Interface Language")}</div>
              <div className="text-[11px] text-ink-muted">
                {t("Choose the language used across the dashboard, logs, and actions.")}
              </div>
            </div>
            <select
              value={language}
              onChange={(e) => changeLanguage(e.target.value)}
              className="px-3 py-1.5 rounded-md bg-elevated border border-line-subtle text-xs text-ink-primary focus:outline-none focus:border-accent sm:w-52"
            >
              {locales.map((loc) => (
                <option key={loc.code} value={loc.code}>
                  {loc.name_en} ({loc.name_zh})
                </option>
              ))}
            </select>
          </div>
        </section>

        {/* Workflow Defaults */}
        <section className="rounded-lg border border-line-subtle bg-surface p-5 space-y-3.5 panel-machined">
          <h3 className="text-[11px] font-semibold uppercase tracking-wider text-ink-muted">
            {t("Workflow Defaults")}
          </h3>

          <div className="flex items-center justify-between gap-4">
            <span className="text-xs text-ink-primary">
              {t("Smart Extract (avoid duplicate nested folder)")}
            </span>
            <Switch
              checked={preferences.smart_extract}
              onChange={(checked) => updatePref("smart_extract", checked)}
              ariaLabel={t("Smart Extract (avoid duplicate nested folder)")}
            />
          </div>

          <div className="flex items-center justify-between gap-4">
            <span className="text-xs text-ink-primary">
              {t("Open destination folder on completion")}
            </span>
            <Switch
              checked={preferences.open_after_complete}
              onChange={(checked) => updatePref("open_after_complete", checked)}
              ariaLabel={t("Open destination folder on completion")}
            />
          </div>

          {systemInfo?.amsi_available && (
            <div className="flex items-center justify-between gap-4">
              <span className="text-xs text-ink-primary">
                {t("Scan extracted files with Windows Defender before writing to disk")}
              </span>
              <Switch
                checked={preferences.default_scan_files}
                onChange={(checked) => updatePref("default_scan_files", checked)}
                ariaLabel={t("Scan extracted files with Windows Defender before writing to disk")}
              />
            </div>
          )}

          <div className="flex items-center justify-between gap-4 pt-2 border-t border-line-subtle">
            <span className="text-xs text-ink-primary">{t("Default Overwrite Mode")}</span>
            <select
              value={preferences.default_overwrite}
              onChange={(e) => updatePref("default_overwrite", e.target.value as OverwriteMode)}
              className="px-3 py-1.5 rounded-md bg-elevated border border-line-subtle text-xs text-ink-primary focus:outline-none focus:border-accent sm:w-52"
            >
              <option value="overwrite">{t("Overwrite")}</option>
              <option value="skip">{t("Skip")}</option>
              <option value="error">{t("Error")}</option>
            </select>
          </div>

          <div className="flex items-center justify-between gap-4 pt-2 border-t border-line-subtle">
            <span className="text-xs text-ink-primary">{t("Default Threads")}</span>
            <select
              value={preferences.default_threads}
              onChange={(e) => updatePref("default_threads", Number(e.target.value))}
              className="px-3 py-1.5 rounded-md bg-elevated border border-line-subtle font-mono text-xs text-ink-primary focus:outline-none focus:border-accent sm:w-52"
            >
              <option value={0}>
                {t("Auto (All Cores)")} ({cpuCount}T)
              </option>
              {[1, 2, 4, 8, 16, 32]
                .filter((n) => n <= Math.max(cpuCount, 8))
                .map((n) => (
                  <option key={n} value={n}>
                    {n}T
                  </option>
                ))}
            </select>
          </div>
        </section>

        {/* System Integration */}
        <section className="rounded-lg border border-line-subtle bg-surface p-5 space-y-3.5 panel-machined">
          <h3 className="text-[11px] font-semibold uppercase tracking-wider text-ink-muted">
            {t("System Integration")}
          </h3>

          <div className="flex items-center justify-between gap-4">
            <div>
              <div className="text-xs font-medium text-ink-primary">{t("Start with Windows")}</div>
              <div className="text-[11px] text-ink-muted">
                {t("Launch FastZIP automatically when you sign in to Windows.")}
              </div>
            </div>
            <Switch
              checked={autoStart}
              onChange={setAutoStartEnabled}
              ariaLabel={t("Start with Windows")}
            />
          </div>

          <div className="flex items-center justify-between gap-4 pt-2 border-t border-line-subtle">
            <div>
              <div className="text-xs font-medium text-ink-primary">{t("Auto Update")}</div>
              <div className="text-[11px] text-ink-muted">
                {t("Check for new versions on startup.")}
              </div>
            </div>
            <Switch
              checked={autoUpdate}
              onChange={setAutoUpdateEnabled}
              ariaLabel={t("Auto Update")}
            />
          </div>

          <div className="flex items-center justify-between gap-3 pt-2 border-t border-line-subtle">
            <span className="text-xs font-mono text-ink-secondary">{updateNote}</span>
            <button
              type="button"
              onClick={checkUpdatesNow}
              disabled={checkingUpdate}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-elevated hover:bg-hover border border-line-subtle text-xs font-medium text-ink-primary disabled:opacity-50"
            >
              <ArrowsClockwise size={13} className={checkingUpdate ? "animate-spin" : ""} />
              <span>{checkingUpdate ? t("Checking...") : t("Check for Updates Now")}</span>
            </button>
          </div>
        </section>

        {/* Backends */}
        <section className="rounded-lg border border-line-subtle bg-surface p-5 space-y-3 panel-machined">
          <div className="flex items-center justify-between">
            <h3 className="text-[11px] font-semibold uppercase tracking-wider text-ink-muted">
              {t("Compression Engines")}
            </h3>
            <button
              type="button"
              onClick={() => refreshBackends()}
              className="text-[11px] text-accent-fg hover:underline"
            >
              {t("Refresh")}
            </button>
          </div>

          <div className="space-y-2.5">
            {backends.map((b) => (
              <div
                key={b.kind}
                className="rounded-md border border-line-subtle bg-elevated p-3 space-y-2"
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 text-xs font-semibold text-ink-primary">
                    {b.available ? (
                      <CheckCircle size={15} weight="fill" className="text-emerald-500" />
                    ) : (
                      <WarningCircle size={15} weight="fill" className="text-amber-500" />
                    )}
                    <span>{b.label}</span>
                  </div>
                  <span
                    className={`px-2 py-0.5 rounded-sm font-mono text-[10px] font-semibold ${
                      b.available
                        ? "bg-emerald-500/15 text-emerald-500"
                        : "bg-amber-500/15 text-amber-500"
                    }`}
                  >
                    {b.available ? t("Available") : t("Unavailable")}
                  </span>
                </div>
                <p className="text-[11px] text-ink-secondary">{b.detail}</p>
                <div className="flex flex-wrap gap-1">
                  {b.formats.map((fmt) => (
                    <span
                      key={fmt}
                      className="px-1.5 py-0.5 rounded-sm bg-surface border border-line-subtle font-mono text-[10px] text-ink-muted"
                    >
                      {fmt}
                    </span>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </section>

        {/* About */}
        <section className="rounded-lg border border-line-subtle bg-surface p-5 flex flex-wrap items-center justify-between gap-4 panel-machined">
          <div className="flex items-center gap-3">
            <img src={appIcon} alt="FastZIP" className="w-10 h-10 rounded-md object-contain" />
            <div>
              <div className="font-display text-sm font-bold text-ink-primary">
                FastZIP v{systemInfo?.version ?? "0.3.0"}
              </div>
              <div className="text-xs text-ink-muted">
                Open-source Rust Archive Studio · GPL-3.0
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={() => openExternal("https://github.com/cccccyccccc/fastZIP").catch(() => {})}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-elevated hover:bg-hover border border-line-subtle text-xs font-medium text-ink-primary"
          >
            <span>{t("GitHub Repository")}</span>
            <ArrowSquareOut size={13} />
          </button>
        </section>
      </div>
    </div>
  );
}
