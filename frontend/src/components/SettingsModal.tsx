import { useState } from "react";
import { motion } from "motion/react";
import { open as openExternal } from "@tauri-apps/plugin-shell";
import {
  ArrowSquareOut,
  ArrowsClockwise,
  Desktop,
  Moon,
  Sun,
  X,
} from "@phosphor-icons/react";
import { BrandMark, LarkAuraBackdrop, LarkTricolorBar } from "./BrandMark";
import { useSettingsStore } from "../state/settingsStore";
import { useCompressStore } from "../state/compressStore";
import { useUIStore } from "../state/uiStore";
import { useI18n } from "../hooks/useI18n";
import { tauriInvoke } from "../lib/tauri";
import Switch from "./Switch";
import type { AppPreferences, OverwriteMode, ReleaseInfo, ThemeMode } from "../types";

export default function SettingsModal() {
  const { t } = useI18n();
  const isOpen = useUIStore((s) => s.settingsOpen);
  const setOpen = useUIStore((s) => s.setSettingsOpen);
  const addToast = useUIStore((s) => s.addToast);

  const {
    language,
    theme,
    autoUpdate,
    autoStart,
    shellMenuEnabled,
    locales,
    preferences,
    systemInfo,
    backends,
    setLanguage,
    setTheme,
    setAutoUpdate,
    setAutoStart,
    setShellMenuEnabled,
    setPreferences,
  } = useSettingsStore();

  const [checkingUpdate, setCheckingUpdate] = useState(false);
  const [updateNote, setUpdateNote] = useState("");
  const [togglingShellMenu, setTogglingShellMenu] = useState(false);

  if (!isOpen) return null;

  const changeLanguage = async (code: string) => {
    try {
      await tauriInvoke("set_language", { code });
      setLanguage(code);
      addToast(t("Language updated"), "success");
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
      addToast(next ? t("Autostart enabled") : t("Autostart disabled"), "success");
    } catch (err) {
      addToast(String(err), "error");
    }
  };

  const toggleShellMenu = async (next: boolean) => {
    setTogglingShellMenu(true);
    try {
      await tauriInvoke("set_shell_menu_enabled", { enabled: next });
      setShellMenuEnabled(next);
      addToast(
        next ? t("Windows context menu registered") : t("Windows context menu removed"),
        "success",
      );
    } catch (err) {
      addToast(String(err), "error");
    } finally {
      setTogglingShellMenu(false);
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
        setUpdateNote(`v${info.version}`);
        addToast(`FastZIP v${info.version}`, "info", {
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
    <div
      className="fixed inset-0 z-50 bg-black/35 dark:bg-black/55 backdrop-blur-[2px] flex items-center justify-center p-4"
      onClick={() => setOpen(false)}
    >
      <motion.div
        initial={{ opacity: 0, scale: 0.97, y: 8 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        transition={{ duration: 0.16, ease: [0.22, 1, 0.36, 1] }}
        onClick={(e) => e.stopPropagation()}
        className="modal-surface w-full max-w-[508px] max-h-[84vh] flex flex-col"
      >
        {/* Wathet Message Card Header */}
        <div className="h-11 px-5 lark-card-header flex items-center justify-between shrink-0">
          <h2 className="text-[14.5px] font-semibold tracking-[-0.015em] text-lark-indigo">
            {t("Settings")}
          </h2>
          <button
            type="button"
            onClick={() => setOpen(false)}
            aria-label={t("Close")}
            className="p-1 rounded-[6px] text-ink-secondary hover:text-ink-primary hover:bg-base/60 transition-colors duration-100"
          >
            <X size={15} weight="bold" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 min-h-0 overflow-y-auto px-5 py-4 space-y-5">
          {/* Appearance & Language */}
          <section className="space-y-2">
            <h3 className="text-[11.5px] font-semibold text-ink-muted tracking-wide">
              {t("Appearance")}
            </h3>

            <div className="border-y border-line-soft divide-y divide-line-soft">
              <div className="py-2.5">
                <div className="grid grid-cols-3 rounded-[8px] border border-line-subtle bg-subtle p-[3px] gap-0.5">
                  {themeOptions.map(({ key, labelKey, Icon }) => {
                    const active = theme === key;
                    return (
                      <button
                        key={key}
                        type="button"
                        onClick={() => changeTheme(key)}
                        className={`flex items-center justify-center gap-1.5 py-1.5 px-2.5 rounded-[5px] text-[12.5px] transition-colors duration-100 ${
                          active
                            ? "bg-base text-accent-fg font-semibold shadow-xs border border-line-subtle"
                            : "text-ink-secondary font-medium hover:text-ink-primary"
                        }`}
                      >
                        <Icon size={14} weight={active ? "fill" : "regular"} />
                        <span>{t(labelKey)}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="py-3 flex items-center justify-between gap-4">
                <span className="text-[13px] text-ink-primary">{t("Interface Language")}</span>
                <select
                  value={language}
                  onChange={(e) => changeLanguage(e.target.value)}
                  className="w-48 px-2.5 py-1.5 rounded-[6px] bg-base border border-line-subtle text-[12.5px] text-ink-primary focus:outline-none focus:border-accent"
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

          {/* Workflow & Performance */}
          <section className="space-y-2">
            <h3 className="text-[11.5px] font-semibold text-ink-muted tracking-wide">
              {t("Workflow Defaults")}
            </h3>

            <div className="border-y border-line-soft divide-y divide-line-soft">
              <div className="py-3 flex items-center justify-between gap-4">
                <span className="text-[13px] text-ink-primary">
                  {t("Smart Extract (avoid duplicate nested folder)")}
                </span>
                <Switch
                  checked={preferences.smart_extract}
                  onChange={(checked) => updatePref("smart_extract", checked)}
                  ariaLabel={t("Smart Extract (avoid duplicate nested folder)")}
                />
              </div>

              <div className="py-3 flex items-center justify-between gap-4">
                <span className="text-[13px] text-ink-primary">
                  {t("Open destination folder on completion")}
                </span>
                <Switch
                  checked={preferences.open_after_complete}
                  onChange={(checked) => updatePref("open_after_complete", checked)}
                  ariaLabel={t("Open destination folder on completion")}
                />
              </div>

              {systemInfo?.amsi_available && (
                <div className="py-3 flex items-center justify-between gap-4">
                  <span className="text-[13px] text-ink-primary">
                    {t("Scan extracted files with Windows Defender before writing to disk")}
                  </span>
                  <Switch
                    checked={preferences.default_scan_files}
                    onChange={(checked) => updatePref("default_scan_files", checked)}
                    ariaLabel={t("Scan extracted files with Windows Defender before writing to disk")}
                  />
                </div>
              )}

              <div className="py-3 flex items-center justify-between gap-4">
                <span className="text-[13px] text-ink-primary">{t("Default Overwrite Mode")}</span>
                <select
                  value={preferences.default_overwrite}
                  onChange={(e) => updatePref("default_overwrite", e.target.value as OverwriteMode)}
                  className="w-48 px-2.5 py-1.5 rounded-[6px] bg-base border border-line-subtle text-[12.5px] text-ink-primary focus:outline-none focus:border-accent"
                >
                  <option value="overwrite">{t("Overwrite")}</option>
                  <option value="skip">{t("Skip")}</option>
                  <option value="error">{t("Error")}</option>
                </select>
              </div>

              <div className="py-3 flex items-center justify-between gap-4">
                <span className="text-[13px] text-ink-primary">{t("Default Threads")}</span>
                <select
                  value={preferences.default_threads}
                  onChange={(e) => updatePref("default_threads", Number(e.target.value))}
                  className="w-48 px-2.5 py-1.5 rounded-[6px] bg-base border border-line-subtle text-[12.5px] text-ink-primary tabular-nums focus:outline-none focus:border-accent"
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
            </div>
          </section>

          {/* System Integration */}
          <section className="space-y-2">
            <h3 className="text-[11.5px] font-semibold text-ink-muted tracking-wide">
              {t("System Integration")}
            </h3>

            <div className="border-y border-line-soft divide-y divide-line-soft">
              {systemInfo?.os === "windows" && (
                <>
                  <div className="py-3 flex items-center justify-between gap-4">
                    <div>
                      <div className="text-[13px] font-medium text-ink-primary">
                        {t("Windows Context Menu")}
                      </div>
                      <div className="text-[11.5px] text-ink-muted mt-0.5">
                        {t("Add Smart Extract and Compress actions to Windows Explorer right-click menu.")}
                      </div>
                    </div>
                    <Switch
                      checked={shellMenuEnabled}
                      disabled={togglingShellMenu}
                      onChange={toggleShellMenu}
                      ariaLabel={t("Windows Context Menu")}
                    />
                  </div>

                  <div className="py-3 flex items-center justify-between gap-4">
                    <div>
                      <div className="text-[13px] text-ink-primary">{t("Start with Windows")}</div>
                      <div className="text-[11.5px] text-ink-muted mt-0.5">
                        {t("Launch FastZIP automatically when you sign in to Windows.")}
                      </div>
                    </div>
                    <Switch
                      checked={autoStart}
                      onChange={setAutoStartEnabled}
                      ariaLabel={t("Start with Windows")}
                    />
                  </div>
                </>
              )}

              <div className="py-3 flex items-center justify-between gap-4">
                <div>
                  <div className="text-[13px] text-ink-primary">{t("Auto Update")}</div>
                  <div className="text-[11.5px] text-ink-muted mt-0.5">
                    {t("Check for new versions on startup.")}
                  </div>
                </div>
                <Switch
                  checked={autoUpdate}
                  onChange={setAutoUpdateEnabled}
                  ariaLabel={t("Auto Update")}
                />
              </div>

              <div className="py-2.5 flex items-center justify-between gap-3">
                <button
                  type="button"
                  onClick={checkUpdatesNow}
                  disabled={checkingUpdate}
                  className="btn-secondary inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[6px] text-[12.5px] font-medium"
                >
                  <ArrowsClockwise size={13} className={checkingUpdate ? "animate-spin" : ""} />
                  <span>{checkingUpdate ? t("Checking...") : t("Check Now")}</span>
                </button>
                {updateNote && (
                  <span className="text-[12px] text-ink-secondary tabular-nums">{updateNote}</span>
                )}
              </div>
            </div>
          </section>

          {/* About: Full-Bleed Hard-Edged Cover Card (Feishu v3.1) */}
          <section className="rounded-[10px] border border-line-subtle overflow-hidden bg-base">
            <div className="relative h-11 lark-cover">
              <LarkAuraBackdrop variant="cover" />
              <div className="relative z-10 h-full px-4 flex items-center justify-end">
                <LarkTricolorBar />
              </div>
            </div>
            <div className="px-4 pb-3.5 flex items-end justify-between gap-3">
              <div className="flex items-end gap-3 min-w-0">
                <div className="-mt-5 relative z-10 w-10 h-10 rounded-[10px] bg-base ring-[3px] ring-base border border-line-subtle flex items-center justify-center shrink-0">
                  <BrandMark size={26} />
                </div>
                <div className="min-w-0 pt-2">
                  <div className="text-[13px] font-semibold text-ink-primary tabular-nums">
                    FastZIP v{systemInfo?.version ?? "0.3.0"}
                  </div>
                  <div className="text-[11px] text-ink-muted truncate">
                    {backends.map((b) => b.label).join(" · ") || "Native Rust Engine"}
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={() => openExternal("https://github.com/cccccyccccc/fastZIP").catch(() => {})}
                className="btn-secondary inline-flex items-center gap-1.5 px-3 py-1 rounded-[6px] text-[12px] font-medium text-ink-primary shrink-0"
              >
                <span>GitHub</span>
                <ArrowSquareOut size={12} />
              </button>
            </div>
          </section>
        </div>
      </motion.div>
    </div>
  );
}
