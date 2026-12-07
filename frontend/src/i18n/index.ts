import i18n from "i18next";
import { initReactI18next } from "react-i18next";
import ar from "./locales/ar";
import en from "./locales/en";

export const LANGUAGES = {
  en: { label: "English", dir: "ltr" },
  ar: { label: "العربية", dir: "rtl" },
} as const;

export type Language = keyof typeof LANGUAGES;

export const LANGUAGE_STORAGE_KEY = "chatapp.language";

export const isLanguage = (value: unknown): value is Language =>
  typeof value === "string" && Object.hasOwn(LANGUAGES, value);

/** Saved choice first, then the browser's preferred languages, then English. */
function detectLanguage(): Language {
  try {
    const saved = localStorage.getItem(LANGUAGE_STORAGE_KEY);
    if (isLanguage(saved)) return saved;
  } catch {
    // Storage can be unavailable (private mode, blocked cookies).
  }
  const preferred = typeof navigator === "undefined" ? [] : (navigator.languages ?? [navigator.language]);
  for (const tag of preferred) {
    const base = tag?.split("-")[0];
    if (isLanguage(base)) return base;
  }
  return "en";
}

/** Keeps <html lang/dir> in sync so the browser, screen readers and CSS see the right direction. */
function applyToDocument(language: Language) {
  if (typeof document === "undefined") return;
  document.documentElement.lang = language;
  document.documentElement.dir = LANGUAGES[language].dir;
}

void i18n.use(initReactI18next).init({
  resources: { en: { translation: en }, ar: { translation: ar } },
  lng: detectLanguage(),
  fallbackLng: "en",
  supportedLngs: Object.keys(LANGUAGES),
  interpolation: { escapeValue: false }, // React already escapes
});

applyToDocument(i18n.language as Language);
i18n.on("languageChanged", (language) => {
  if (!isLanguage(language)) return;
  applyToDocument(language);
  try {
    localStorage.setItem(LANGUAGE_STORAGE_KEY, language);
  } catch {
    // ignore
  }
});

export const currentLanguage = (): Language => (isLanguage(i18n.language) ? i18n.language : "en");

export default i18n;
