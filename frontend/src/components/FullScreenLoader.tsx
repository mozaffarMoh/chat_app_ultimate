import { Box, CircularProgress } from "@mui/material";
import { useTranslation } from "react-i18next";

export function FullScreenLoader() {
  const { t } = useTranslation();
  return (
    <Box sx={{ height: "100dvh", display: "grid", placeItems: "center" }} role="progressbar" aria-label={t("common.loading")}>
      <CircularProgress />
    </Box>
  );
}
