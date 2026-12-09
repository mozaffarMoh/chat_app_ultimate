import { Box, Button, Container, Stack, Typography, useTheme } from "@mui/material";
import { Link as RouterLink } from "react-router-dom";
import { MdCall, MdChat, MdMic, MdVideocam } from "react-icons/md";
import { useTranslation } from "react-i18next";
import startImage from "../assets/images/start-page.png";
import { BrandMark } from "../components/BrandMark";
import { QuickPreferences } from "../preferences/QuickPreferences";
import { heroBackground } from "../theme";

const FEATURES = [
  { icon: <MdChat />, key: "messaging" },
  { icon: <MdMic />, key: "voiceMessages" },
  { icon: <MdCall />, key: "voiceCalls" },
  { icon: <MdVideocam />, key: "videoCalls" },
] as const;

export default function WelcomePage() {
  const { t } = useTranslation();
  const theme = useTheme();
  const gradientText = `linear-gradient(90deg, ${theme.palette.primary.main}, ${theme.palette.secondary.main})`;
  return (
    <Box
      sx={{
        minHeight: "100dvh",
        display: "flex",
        flexDirection: "column",
        background: heroBackground(
          theme.palette.mode,
          theme.palette.primary.main,
          theme.palette.secondary.main,
        ),
      }}
    >
      <Container
        maxWidth="lg"
        sx={{ py: 3, display: "flex", alignItems: "center", justifyContent: "space-between" }}
      >
        <BrandMark />
        <QuickPreferences />
      </Container>
      <Container maxWidth="lg" sx={{ flex: 1, display: "flex", alignItems: "center", py: 4 }}>
        <Stack direction={{ xs: "column", md: "row" }} spacing={6} alignItems="center">
          <Box sx={{ flex: 1 }}>
            <Typography
              variant="h2"
              fontWeight={800}
              sx={{ fontSize: { xs: 38, md: 56 }, lineHeight: 1.1, mb: 2 }}
            >
              {t("welcome.titleStart")}{" "}
              <Box
                component="span"
                sx={{ background: gradientText, WebkitBackgroundClip: "text", color: "transparent" }}
              >
                {t("welcome.titleHighlight")}
              </Box>
              {t("welcome.titleEnd")}
            </Typography>
            <Typography color="text.secondary" sx={{ fontSize: 18, mb: 4, maxWidth: 520 }}>
              {t("welcome.subtitle")}
            </Typography>
            <Stack direction="row" spacing={2} sx={{ mb: 4 }}>
              <Button component={RouterLink} to="/register" variant="contained" size="large">
                {t("welcome.getStarted")}
              </Button>
              <Button component={RouterLink} to="/login" variant="outlined" size="large">
                {t("welcome.logIn")}
              </Button>
            </Stack>
            <Stack direction="row" flexWrap="wrap" gap={1.5}>
              {FEATURES.map((f) => (
                <Stack
                  key={f.key}
                  direction="row"
                  spacing={1}
                  alignItems="center"
                  sx={{
                    px: 1.5,
                    py: 0.75,
                    borderRadius: 5,
                    bgcolor: "action.hover",
                    color: "text.secondary",
                    fontSize: 14,
                  }}
                >
                  {f.icon}
                  <span>{t(`welcome.features.${f.key}`)}</span>
                </Stack>
              ))}
            </Stack>
          </Box>
          <Box
            component="img"
            src={startImage}
            alt=""
            sx={{
              flex: 1,
              width: "100%",
              maxWidth: 520,
              display: { xs: "none", sm: "block" },
              borderRadius: "20px",
              boxShadow:
                theme.palette.mode === "dark"
                  ? "0 30px 80px rgba(0,0,0,.45)"
                  : "0 30px 80px rgba(15,17,23,.18)",
            }}
          />
        </Stack>
      </Container>
      <Container maxWidth="lg" sx={{ py: 3, display: "flex", justifyContent: "center" }}>
        <Typography variant="body2" color="text.secondary">
          {t("welcome.footer", { year: new Date().getFullYear() })}{" "}
          <span style={{ fontWeight: 600 }}>{t("welcome.author")}</span>
        </Typography>
      </Container>
    </Box>
  );
}
