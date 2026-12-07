import type { ReactNode } from "react";
import {
  Box,
  Button,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  Stack,
  ToggleButton,
  ToggleButtonGroup,
  Tooltip,
  Typography,
} from "@mui/material";
import { MdCheck, MdDarkMode, MdLightMode, MdSettingsBrightness } from "react-icons/md";
import { useTranslation } from "react-i18next";
import { LANGUAGES, type Language } from "../i18n";
import { ACCENTS, type Accent } from "../theme";
import { usePreferences, type ThemeMode } from "./PreferencesContext";

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <Box component="section" aria-label={title}>
      <Typography variant="subtitle2" color="text.secondary" sx={{ mb: 1 }}>
        {title}
      </Typography>
      {children}
    </Box>
  );
}

export function SettingsDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { t } = useTranslation();
  const { language, setLanguage, themeMode, setThemeMode, accent, setAccent, resolvedMode } = usePreferences();

  const modes: { value: ThemeMode; label: string; icon: ReactNode }[] = [
    { value: "system", label: t("settings.themeSystem"), icon: <MdSettingsBrightness /> },
    { value: "light", label: t("settings.themeLight"), icon: <MdLightMode /> },
    { value: "dark", label: t("settings.themeDark"), icon: <MdDarkMode /> },
  ];

  return (
    <Dialog open={open} onClose={onClose} maxWidth="xs" fullWidth>
      <DialogTitle>{t("settings.title")}</DialogTitle>
      <DialogContent>
        <Stack spacing={3} sx={{ pt: 0.5 }}>
          <Section title={t("settings.language")}>
            <ToggleButtonGroup
              exclusive
              fullWidth
              size="small"
              value={language}
              onChange={(_, value: Language | null) => value && setLanguage(value)}
              aria-label={t("settings.language")}
            >
              {(Object.keys(LANGUAGES) as Language[]).map((code) => (
                <ToggleButton key={code} value={code} lang={code}>
                  {LANGUAGES[code].label}
                </ToggleButton>
              ))}
            </ToggleButtonGroup>
          </Section>

          <Section title={t("settings.theme")}>
            <ToggleButtonGroup
              exclusive
              fullWidth
              size="small"
              value={themeMode}
              onChange={(_, value: ThemeMode | null) => value && setThemeMode(value)}
              aria-label={t("settings.theme")}
            >
              {modes.map((m) => (
                <ToggleButton key={m.value} value={m.value} sx={{ gap: 1 }}>
                  {m.icon}
                  {m.label}
                </ToggleButton>
              ))}
            </ToggleButtonGroup>
          </Section>

          <Section title={t("settings.accent")}>
            <Stack direction="row" spacing={1.5} role="radiogroup" aria-label={t("settings.accent")}>
              {(Object.keys(ACCENTS) as Accent[]).map((name) => {
                const selected = name === accent;
                const label = t(`settings.accents.${name}`);
                return (
                  <Tooltip key={name} title={label}>
                    <Box
                      component="button"
                      type="button"
                      role="radio"
                      aria-checked={selected}
                      aria-label={label}
                      onClick={() => setAccent(name)}
                      sx={{
                        width: 36,
                        height: 36,
                        borderRadius: "50%",
                        border: 0,
                        cursor: "pointer",
                        display: "grid",
                        placeItems: "center",
                        color: "#fff",
                        bgcolor: ACCENTS[name][resolvedMode],
                        outline: selected ? 2 : 0,
                        outlineColor: ACCENTS[name][resolvedMode],
                        outlineOffset: 3,
                        transition: "transform .15s",
                        "&:hover": { transform: "scale(1.08)" },
                        "&:focus-visible": { outline: 2, outlineColor: "text.primary", outlineOffset: 3 },
                      }}
                    >
                      {selected && <MdCheck size={20} />}
                    </Box>
                  </Tooltip>
                );
              })}
            </Stack>
          </Section>
        </Stack>
      </DialogContent>
      <DialogActions sx={{ px: 3, pb: 2 }}>
        <Button onClick={onClose} variant="contained">
          {t("common.done")}
        </Button>
      </DialogActions>
    </Dialog>
  );
}
