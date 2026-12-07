import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { CssBaseline, ThemeProvider, useMediaQuery, type PaletteMode } from "@mui/material";
import createCache from "@emotion/cache";
import { CacheProvider } from "@emotion/react";
import { prefixer } from "stylis";
import rtlPlugin from "stylis-plugin-rtl";
import { useTranslation } from "react-i18next";
import { LANGUAGES, isLanguage, type Language } from "../i18n";
import { ACCENTS, BACKGROUNDS, DEFAULT_ACCENT, createAppTheme, type Accent } from "../theme";

export type ThemeMode = "system" | PaletteMode;

interface StoredPreferences {
  themeMode: ThemeMode;
  accent: Accent;
}

interface PreferencesContextValue extends StoredPreferences {
  /** The mode actually in use ("system" resolved against the OS setting). */
  resolvedMode: PaletteMode;
  language: Language;
  setThemeMode: (mode: ThemeMode) => void;
  setAccent: (accent: Accent) => void;
  setLanguage: (language: Language) => void;
}

export const PREFERENCES_STORAGE_KEY = "chatapp.preferences";
const DEFAULTS: StoredPreferences = { themeMode: "system", accent: DEFAULT_ACCENT };
const THEME_MODES: readonly ThemeMode[] = ["system", "light", "dark"];

function loadPreferences(): StoredPreferences {
  try {
    const raw = JSON.parse(localStorage.getItem(PREFERENCES_STORAGE_KEY) ?? "{}") as Partial<StoredPreferences>;
    return {
      themeMode: THEME_MODES.includes(raw.themeMode as ThemeMode) ? (raw.themeMode as ThemeMode) : DEFAULTS.themeMode,
      accent: raw.accent && Object.hasOwn(ACCENTS, raw.accent) ? raw.accent : DEFAULTS.accent,
    };
  } catch {
    return DEFAULTS;
  }
}

// One Emotion cache per direction; the RTL one mirrors left/right, margins, paddings, etc.
const caches = {
  ltr: createCache({ key: "mui" }),
  rtl: createCache({ key: "muirtl", stylisPlugins: [prefixer, rtlPlugin] }),
};

const PreferencesContext = createContext<PreferencesContextValue | null>(null);

/** Owns theme + language preferences and provides the matching MUI theme (incl. RTL). */
export function PreferencesProvider({ children }: { children: ReactNode }) {
  const { i18n } = useTranslation();
  const [prefs, setPrefs] = useState(loadPreferences);
  const prefersDark = useMediaQuery("(prefers-color-scheme: dark)", { noSsr: true });

  const language: Language = isLanguage(i18n.language) ? i18n.language : "en";
  const direction = LANGUAGES[language].dir;
  const resolvedMode: PaletteMode = prefs.themeMode === "system" ? (prefersDark ? "dark" : "light") : prefs.themeMode;

  useEffect(() => {
    try {
      localStorage.setItem(PREFERENCES_STORAGE_KEY, JSON.stringify(prefs));
    } catch {
      // ignore
    }
  }, [prefs]);

  // Keep browser chrome (address bar, form controls) in step with the theme.
  useEffect(() => {
    const root = document.documentElement;
    root.dataset.colorScheme = resolvedMode;
    root.style.colorScheme = resolvedMode;
    document.querySelector('meta[name="theme-color"]')?.setAttribute("content", BACKGROUNDS[resolvedMode]);
  }, [resolvedMode]);

  const theme = useMemo(
    () => createAppTheme({ mode: resolvedMode, accent: prefs.accent, direction }),
    [resolvedMode, prefs.accent, direction],
  );

  const setThemeMode = useCallback((themeMode: ThemeMode) => setPrefs((p) => ({ ...p, themeMode })), []);
  const setAccent = useCallback((accent: Accent) => setPrefs((p) => ({ ...p, accent })), []);
  const setLanguage = useCallback((next: Language) => void i18n.changeLanguage(next), [i18n]);

  const value = useMemo(
    () => ({ ...prefs, resolvedMode, language, setThemeMode, setAccent, setLanguage }),
    [prefs, resolvedMode, language, setThemeMode, setAccent, setLanguage],
  );

  return (
    <PreferencesContext.Provider value={value}>
      <CacheProvider value={caches[direction]}>
        <ThemeProvider theme={theme}>
          <CssBaseline enableColorScheme />
          {children}
        </ThemeProvider>
      </CacheProvider>
    </PreferencesContext.Provider>
  );
}

export function usePreferences() {
  const context = useContext(PreferencesContext);
  if (!context) throw new Error("usePreferences must be used inside <PreferencesProvider>");
  return context;
}
