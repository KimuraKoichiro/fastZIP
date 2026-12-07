import { createContext, useContext } from "react";
import { useSettingsStore } from "../state/settingsStore";

export const I18nContext = createContext<Record<string, string>>({});

export function useI18n() {
  const translations = useContext(I18nContext);
  const language = useSettingsStore((s) => s.language);

  return {
    t: (key: string, fallback?: string): string => {
      return translations[key] || fallback || key;
    },
    language,
  };
}
