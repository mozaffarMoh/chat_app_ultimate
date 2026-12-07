import type { PaletteMode } from "@mui/material";
import { alpha, createTheme, type Direction } from "@mui/material/styles";

/** App-specific colors that MUI's palette has no slot for. Read them in `sx` as e.g. `bgcolor: "chat.surface"`. */
export interface ChatPalette {
  sidebar: string;
  surface: string;
  surfaceHover: string;
  bubbleMine: string;
  bubbleMineText: string;
  bubbleTheirs: string;
  online: string;
}

declare module "@mui/material/styles" {
  interface Palette {
    chat: ChatPalette;
  }
  interface PaletteOptions {
    chat?: ChatPalette;
  }
}

/**
 * Accent colors. `dark`/`light` are the primary color per mode (chosen for contrast on that mode's
 * background); `bubble` is the background of my own messages and always carries white text.
 */
export const ACCENTS = {
  indigo: { dark: "#6d7cff", light: "#4f5bd5", bubble: "#4f5bd5" },
  teal: { dark: "#2dd4bf", light: "#0d9488", bubble: "#0f766e" },
  violet: { dark: "#a78bfa", light: "#7c3aed", bubble: "#6d28d9" },
  rose: { dark: "#fb7185", light: "#e11d48", bubble: "#be123c" },
  amber: { dark: "#fbbf24", light: "#d97706", bubble: "#b45309" },
} as const;

export type Accent = keyof typeof ACCENTS;
export const DEFAULT_ACCENT: Accent = "indigo";

export const BACKGROUNDS: Record<PaletteMode, string> = { dark: "#0f1117", light: "#f4f5f9" };

const FONT_FAMILY = '"Inter", "Noto Sans Arabic", system-ui, -apple-system, "Segoe UI", Roboto, sans-serif';

interface ThemeOptions {
  mode: PaletteMode;
  accent: Accent;
  direction: Direction;
}

export function createAppTheme({ mode, accent, direction }: ThemeOptions) {
  const dark = mode === "dark";
  const colors = ACCENTS[accent];
  const primary = dark ? colors.dark : colors.light;
  const scrollbar = dark ? "rgba(255,255,255,0.15)" : "rgba(0,0,0,0.18)";

  return createTheme({
    direction,
    palette: {
      mode,
      primary: { main: primary },
      secondary: { main: dark ? "#2dd4bf" : "#0d9488" },
      error: { main: dark ? "#f87171" : "#dc2626" },
      success: { main: dark ? "#34d399" : "#059669" },
      background: dark ? { default: BACKGROUNDS.dark, paper: "#171a23" } : { default: BACKGROUNDS.light, paper: "#ffffff" },
      divider: dark ? "rgba(255,255,255,0.08)" : "rgba(15,17,23,0.09)",
      text: dark ? { primary: "#e7e9f0", secondary: "#9aa0b4" } : { primary: "#1a1d29", secondary: "#5f6578" },
      chat: dark
        ? {
            sidebar: "#141720",
            surface: "#1b1f2a",
            surfaceHover: "#222735",
            bubbleMine: colors.bubble,
            bubbleMineText: "#ffffff",
            bubbleTheirs: "#232838",
            online: "#34d399",
          }
        : {
            sidebar: "#ffffff",
            surface: "#eef0f5",
            surfaceHover: "#e6e9f0",
            bubbleMine: colors.bubble,
            bubbleMineText: "#ffffff",
            bubbleTheirs: "#ffffff",
            online: "#10b981",
          },
    },
    shape: { borderRadius: 12 },
    typography: {
      fontFamily: FONT_FAMILY,
      button: { textTransform: "none", fontWeight: 600 },
    },
    components: {
      MuiCssBaseline: {
        styleOverrides: {
          "*": { scrollbarWidth: "thin", scrollbarColor: `${scrollbar} transparent` },
          "*::-webkit-scrollbar": { width: 6, height: 6 },
          "*::-webkit-scrollbar-thumb": { background: scrollbar, borderRadius: 6 },
          "*::-webkit-scrollbar-track": { background: "transparent" },
          // Directional icons (back arrow, send) point the other way in right-to-left layouts.
          '[dir="rtl"] .flip-rtl': { transform: "scaleX(-1)" },
        },
      },
      MuiButton: { defaultProps: { disableElevation: true } },
      MuiPaper: { styleOverrides: { root: { backgroundImage: "none" } } },
      MuiTooltip: { defaultProps: { arrow: true } },
      MuiTextField: { defaultProps: { size: "small", fullWidth: true } },
      MuiListItemButton: {
        styleOverrides: {
          root: ({ theme }) => ({
            "&.Mui-selected": { backgroundColor: alpha(theme.palette.primary.main, 0.16) },
            "&.Mui-selected:hover": { backgroundColor: alpha(theme.palette.primary.main, 0.22) },
          }),
        },
      },
    },
  });
}

/** Soft page background used by the welcome and auth screens. */
export const heroBackground = (mode: PaletteMode, primary: string, secondary: string) =>
  `radial-gradient(1200px 700px at 0% 0%, ${alpha(primary, mode === "dark" ? 0.22 : 0.14)}, transparent), ` +
  `radial-gradient(900px 600px at 100% 100%, ${alpha(secondary, mode === "dark" ? 0.14 : 0.1)}, transparent), ` +
  BACKGROUNDS[mode];
