import { create } from "zustand";
import { tauriInvoke } from "../lib/tauri";
import { useCompressStore } from "./compressStore";
import type { AppLocale, AppPreferences, BackendStatus, SystemInfo, ThemeMode } from "../types";

const DEFAULT_PREFERENCES: AppPreferences = {
  smart_extract: true,
  open_after_complete: false,
  default_overwrite: "overwrite",
  default_scan_files: false,
  default_threads: 0,
};

interface SettingsState {
  language: string;
  theme: ThemeMode;
  autoUpdate: boolean;
  autoStart: boolean;
  shellMenuEnabled: boolean;
  locales: AppLocale[];
  preferences: AppPreferences;
  systemInfo: SystemInfo | null;
  backends: BackendStatus[];
  initialized: boolean;
  loading: boolean;

  bootstrapSettings: () => Promise<void>;
  setLanguage: (code: string) => void;
  setTheme: (theme: ThemeMode) => void;
  setAutoUpdate: (enabled: boolean) => void;
  setAutoStart: (enabled: boolean) => void;
  setShellMenuEnabled: (enabled: boolean) => void;
  setPreferences: (prefs: AppPreferences) => void;
  refreshBackends: () => Promise<void>;
}

export const useSettingsStore = create<SettingsState>()((set, get) => ({
  language: "en",
  theme: "system",
  autoUpdate: true,
  autoStart: false,
  shellMenuEnabled: false,
  locales: [],
  preferences: DEFAULT_PREFERENCES,
  systemInfo: null,
  backends: [],
  initialized: false,
  loading: true,

  bootstrapSettings: async () => {
    if (get().initialized) return;
    try {
      const [
        language,
        theme,
        autoUpdate,
        autoStart,
        shellMenuEnabled,
        locales,
        preferences,
        systemInfo,
        backends,
      ] = await Promise.all([
        tauriInvoke<string>("get_language").catch(() => "en"),
        tauriInvoke<string>("get_theme").catch(() => "system"),
        tauriInvoke<boolean>("get_auto_update_enabled").catch(() => true),
        tauriInvoke<boolean>("get_autostart_enabled").catch(() => false),
        tauriInvoke<boolean>("get_shell_menu_enabled").catch(() => false),
        tauriInvoke<AppLocale[]>("get_supported_locales").catch(() => []),
        tauriInvoke<AppPreferences>("get_app_preferences").catch(() => DEFAULT_PREFERENCES),
        tauriInvoke<SystemInfo>("get_system_info").catch(() => null),
        tauriInvoke<BackendStatus[]>("get_backend_statuses").catch(() => []),
      ]);

      const normalizedTheme: ThemeMode =
        theme === "light" || theme === "dark" || theme === "system" ? theme : "system";

      if (preferences.default_threads > 0) {
        useCompressStore.getState().setThreads(preferences.default_threads);
      } else if (systemInfo?.cpu_count) {
        useCompressStore.getState().setThreads(Math.min(32, systemInfo.cpu_count));
      }

      set({
        language,
        theme: normalizedTheme,
        autoUpdate,
        autoStart,
        shellMenuEnabled,
        locales,
        preferences,
        systemInfo,
        backends,
        initialized: true,
        loading: false,
      });
    } catch {
      set({ initialized: true, loading: false });
    }
  },

  setLanguage: (language) => set({ language }),
  setTheme: (theme) => set({ theme }),
  setAutoUpdate: (autoUpdate) => set({ autoUpdate }),
  setAutoStart: (autoStart) => set({ autoStart }),
  setShellMenuEnabled: (shellMenuEnabled) => set({ shellMenuEnabled }),
  setPreferences: (preferences) => set({ preferences }),
  refreshBackends: async () => {
    const backends = await tauriInvoke<BackendStatus[]>("get_backend_statuses").catch(() => []);
    set({ backends });
  },
}));
