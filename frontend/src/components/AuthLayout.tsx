import type { ReactNode } from "react";
import { Box, Paper, Typography, useTheme } from "@mui/material";
import { Link as RouterLink } from "react-router-dom";
import { QuickPreferences } from "../preferences/QuickPreferences";
import { heroBackground } from "../theme";
import { BrandMark } from "./BrandMark";

interface Props {
  title: string;
  subtitle: string;
  children: ReactNode;
  footer: ReactNode;
}

export function AuthLayout({ title, subtitle, children, footer }: Props) {
  const theme = useTheme();
  return (
    <Box
      sx={{
        minHeight: "100dvh",
        display: "grid",
        placeItems: "center",
        p: 2,
        position: "relative",
        background: heroBackground(theme.palette.mode, theme.palette.primary.main, theme.palette.secondary.main),
      }}
    >
      <Box sx={{ position: "absolute", top: 12, right: 12 }}>
        <QuickPreferences />
      </Box>
      <Paper elevation={0} sx={{ width: "100%", maxWidth: 420, p: { xs: 3, sm: 4 }, borderRadius: "20px", border: 1, borderColor: "divider" }}>
        <Box component={RouterLink} to="/welcome" sx={{ display: "inline-flex", mb: 3, color: "inherit", textDecoration: "none" }}>
          <BrandMark />
        </Box>
        <Typography variant="h5" fontWeight={700}>{title}</Typography>
        <Typography color="text.secondary" sx={{ mb: 3 }}>{subtitle}</Typography>
        {children}
        <Typography variant="body2" color="text.secondary" textAlign="center" sx={{ mt: 3 }}>
          {footer}
        </Typography>
      </Paper>
    </Box>
  );
}
