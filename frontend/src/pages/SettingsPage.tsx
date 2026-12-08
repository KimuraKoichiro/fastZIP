import { useState } from "react";
import { open as openExternal } from "@tauri-apps/plugin-shell";
import {
  ArrowSquareOut,
  ArrowsClockwise,
  Desktop,
  Moon,
  Sun,
} from "@phosphor-icons/react";
import { FastZipMark } from "../components/StudioArtwork";
import { useSettingsStore } from "../state/settingsStore";
import { useCompressStore } from "../state/compressStore";
import { useUIStore } from "../state/uiStore";
import { useI18n } from "../hooks/useI18n";
import { tauriInvoke } from "../lib/tauri";
import { isSoundEnabled, setSoundEnabled, playTick } from "../lib/tactileSound";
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
  const [soundCues, setSoundCues] = useState(() => isSoundEnabled());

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
    <div className="flex-1 min-h-0 overflow-auto bg-surface">
      <div className="max-w-2xl mx-auto px-8 py-10 space-y-9">
        <h2 className="font-display text-[24px] font-bold tracking-[-0.025em] text-ink-primary">
          {t("Settings")}
        </h2>

        {/* Appearance & Language */}
        <section className="bezel-outer rounded-[22px]">
          <div className="bezel-inner rounded-[17px] p-6 space-y-5">
          <h3 className="text-[16px] font-semibold text-ink-primary">{t("Appearance")}</h3>

          <div className="grid grid-cols-3 rounded-full border border-line-subtle bg-elevated p-0.5 gap-0.5">
            {themeOptions.map(({ key, labelKey, Icon }) => {
              const active = theme === key;
              return (
                <button
                  key={key}
                  type="button"
                  onClick={() => changeTheme(key)}
                  className={`flex items-center justify-center gap-2 py-2 px-3 rounded-full text-[13px] font-medium transition-colors duration-150 ${
                    active
                      ? "bg-surface text-accent-fg shadow-sm font-semibold"
                      : "text-ink-secondary hover:text-ink-primary"
                  }`}
                >
                  <Icon size={15} weight={active ? "fill" : "regular"} />
                  <span>{t(labelKey)}</span>
                </button>
              );
            })}
          </div>

          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-1">
            <div>
              <div className="text-[14px] font-medium text-ink-primary">
                {t("Interface Language")}
              </div>
              <div className="text-[13px] text-ink-secondary">
                {t("Choose the language used across the dashboard, logs, and actions.")}
              </div>
            </div>
            <select
              value={language}
              onChange={(e) => changeLanguage(e.target.value)}
              className="px-3.5 py-2 rounded-xl bg-elevated border border-line-subtle text-[13px] text-ink-primary focus:outline-none focus:border-accent sm:w-56 shrink-0"
            >
              {locales.map((loc) => (
                <option key={loc.code} value={loc.code}>
                  {loc.name_en} ({loc.name_zh})
                </option>
              ))}
            </select>
          </div>
          </div>
        </section>

        {/* Workflow Defaults */}
        <section className="rounded-2xl border border-line-subtle bg-elevated/35 p-6 space-y-4">
          <h3 className="text-[16px] font-semibold text-ink-primary">{t("Workflow Defaults")}</h3>

          <div className="flex items-center justify-between gap-4 py-1">
            <span className="text-[14px] text-ink-primary">
              {t("Smart Extract (avoid duplicate nested folder)")}
            </span>
            <Switch
              checked={preferences.smart_extract}
              onChange={(checked) => updatePref("smart_extract", checked)}
              ariaLabel={t("Smart Extract (avoid duplicate nested folder)")}
            />
          </div>

          <div className="flex items-center justify-between gap-4 py-1">
            <span className="text-[14px] text-ink-primary">
              {t("Open destination folder on completion")}
            </span>
            <Switch
              checked={preferences.open_after_complete}
              onChange={(checked) => updatePref("open_after_complete", checked)}
              ariaLabel={t("Open destination folder on completion")}
            />
          </div>

          {systemInfo?.amsi_available && (
            <div className="flex items-center justify-between gap-4 py-1">
              <span className="text-[14px] text-ink-primary">
                {t("Scan extracted files with Windows Defender before writing to disk")}
              </span>
              <Switch
                checked={preferences.default_scan_files}
                onChange={(checked) => updatePref("default_scan_files", checked)}
                ariaLabel={t("Scan extracted files with Windows Defender before writing to disk")}
              />
            </div>
          )}

          <div className="flex items-center justify-between gap-4 py-1">
            <span className="text-[14px] text-ink-primary">
              {t("Tactile interface sound cues")}
            </span>
            <Switch
              checked={soundCues}
              onChange={(checked) => {
                setSoundCues(checked);
                setSoundEnabled(checked);
                if (checked) playTick();
              }}
              ariaLabel={t("Tactile interface sound cues")}
            />
          </div>

          <div className="flex items-center justify-between gap-4 pt-2">
            <span className="text-[14px] text-ink-primary">{t("Default Overwrite Mode")}</span>
            <select
              value={preferences.default_overwrite}
              onChange={(e) => updatePref("default_overwrite", e.target.value as OverwriteMode)}
              className="px-3 py-2 rounded-lg bg-elevated border border-line-subtle text-[13px] text-ink-primary focus:outline-none focus:border-accent sm:w-56"
            >
              <option value="overwrite">{t("Overwrite")}</option>
              <option value="skip">{t("Skip")}</option>
              <option value="error">{t("Error")}</option>
            </select>
          </div>

          <div className="flex items-center justify-between gap-4 pt-1">
            <span className="text-[14px] text-ink-primary">{t("Default Threads")}</span>
            <select
              value={preferences.default_threads}
              onChange={(e) => updatePref("default_threads", Number(e.target.value))}
              className="px-3 py-2 rounded-lg bg-elevated border border-line-subtle text-[13px] text-ink-primary tabular-nums focus:outline-none focus:border-accent sm:w-56"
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
        <section className="rounded-2xl border border-line-subtle bg-elevated/35 p-6 space-y-4">
          <h3 className="text-[16px] font-semibold text-ink-primary">{t("System Integration")}</h3>

          <div className="flex items-center justify-between gap-4 py-1">
            <div>
              <div className="text-[14px] font-medium text-ink-primary">{t("Start with Windows")}</div>
              <div className="text-[13px] text-ink-secondary">
                {t("Launch FastZIP automatically when you sign in to Windows.")}
              </div>
            </div>
            <Switch
              checked={autoStart}
              onChange={setAutoStartEnabled}
              ariaLabel={t("Start with Windows")}
            />
          </div>

          <div className="flex items-center justify-between gap-4 py-1">
            <div>
              <div className="text-[14px] font-medium text-ink-primary">{t("Auto Update")}</div>
              <div className="text-[13px] text-ink-secondary">
                {t("Check for new versions on startup.")}
              </div>
            </div>
            <Switch
              checked={autoUpdate}
              onChange={setAutoUpdateEnabled}
              ariaLabel={t("Auto Update")}
            />
          </div>

          <div className="flex items-center justify-between gap-3 pt-2">
            <span className="text-[13px] text-ink-secondary tabular-nums">{updateNote}</span>
            <button
              type="button"
              onClick={checkUpdatesNow}
              disabled={checkingUpdate}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-elevated hover:bg-hover border border-line-subtle text-[13px] font-medium text-ink-primary disabled:opacity-50 transition-colors duration-150"
            >
              <ArrowsClockwise size={14} className={checkingUpdate ? "animate-spin" : ""} />
              <span>{checkingUpdate ? t("Checking...") : t("Check for Updates Now")}</span>
            </button>
          </div>
        </section>

        {/* Compression Engines */}
        <section className="rounded-2xl border border-line-subtle bg-elevated/35 p-6 space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-[16px] font-semibold text-ink-primary">
              {t("Compression Engines")}
            </h3>
            <button
              type="button"
              onClick={() => refreshBackends()}
              className="text-[13px] font-medium text-accent-fg hover:underline"
            >
              {t("Refresh")}
            </button>
          </div>

          <div className="divide-y divide-line-subtle border-t border-line-subtle">
            {backends.map((b) => (
              <div key={b.kind} className="py-4 space-y-1.5">
                <div className="flex items-center justify-between gap-3">
                  <span className="text-[14px] font-semibold text-ink-primary">{b.label}</span>
                  <span
                    className={`text-[13px] font-medium ${
                      b.available
                        ? "text-emerald-700 dark:text-emerald-400"
                        : "text-amber-600 dark:text-amber-400"
                    }`}
                  >
                    {b.available ? t("Available") : t("Unavailable")}
                  </span>
                </div>
                <p className="text-[13px] text-ink-secondary">{b.detail}</p>
                <p className="text-[13px] text-ink-muted leading-relaxed">
                  {b.formats.join(", ")}
                </p>
              </div>
            ))}
          </div>
        </section>

        {/* About */}
        <section className="rounded-2xl border border-line-subtle bg-elevated/35 p-6 flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3 text-ink-primary">
            <FastZipMark size={28} />
            <div>
              <div className="font-display text-[15px] font-bold">
                FastZIP v{systemInfo?.version ?? "0.3.0"}
              </div>
              <div className="text-[13px] text-ink-secondary">
                Open-source Rust archive studio, GPL-3.0
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={() => openExternal("https://github.com/cccccyccccc/fastZIP").catch(() => {})}
            className="inline-flex items-center gap-1.5 text-[13px] font-medium text-accent-fg hover:underline"
          >
            <span>{t("GitHub Repository")}</span>
            <ArrowSquareOut size={14} />
          </button>
        </section>
      </div>
    </div>
  );
}
