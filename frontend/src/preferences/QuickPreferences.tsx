import { Button, IconButton, Stack, Tooltip } from "@mui/material";
import { MdDarkMode, MdLanguage, MdLightMode } from "react-icons/md";
import { useTranslation } from "react-i18next";
import { LANGUAGES } from "../i18n";
import { usePreferences } from "./PreferencesContext";

/** Compact language + light/dark switch for screens shown before sign-in. */
export function QuickPreferences() {
  const { t } = useTranslation();
  const { language, setLanguage, resolvedMode, setThemeMode } = usePreferences();
  const other = language === "ar" ? "en" : "ar";

  return (
    <Stack direction="row" spacing={0.5} alignItems="center">
      <Button
        color="inherit"
        size="small"
        startIcon={<MdLanguage />}
        onClick={() => setLanguage(other)}
        lang={other}
        aria-label={t("settings.switchLanguage")}
        sx={{ gap: 0.5, "& .MuiButton-startIcon": { mx: 0 } }}
      >
        {LANGUAGES[other].label}
      </Button>
      <Tooltip title={t("settings.toggleTheme")}>
        <IconButton
          color="inherit"
          onClick={() => setThemeMode(resolvedMode === "dark" ? "light" : "dark")}
          aria-label={t("settings.toggleTheme")}
        >
          {resolvedMode === "dark" ? <MdLightMode /> : <MdDarkMode />}
        </IconButton>
      </Tooltip>
    </Stack>
  );
}
