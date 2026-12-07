import { alpha, Box, ButtonBase, Typography } from "@mui/material";
import { MdMic } from "react-icons/md";
import { useTranslation } from "react-i18next";

interface Props {
  name: string;
  text: string;
  isAudio: boolean;
  /** Rendered inside my own (accent-colored) bubble. */
  onAccent?: boolean;
  onClick?: () => void;
}

/** The quoted original shown above a reply (in a bubble) and above the composer while replying. */
export function ReplyQuote({ name, text, isAudio, onAccent, onClick }: Props) {
  const { t } = useTranslation();
  const content = (
    <>
      <Typography variant="caption" fontWeight={700} noWrap sx={{ display: "block", color: onAccent ? "inherit" : "primary.main" }}>
        {name}
      </Typography>
      <Typography
        variant="body2"
        dir="auto"
        sx={{ opacity: 0.85, display: "-webkit-box", WebkitLineClamp: 2, WebkitBoxOrient: "vertical", overflow: "hidden", wordBreak: "break-word" }}
      >
        {isAudio ? (
          <Box component="span" sx={{ display: "inline-flex", alignItems: "center", gap: 0.5 }}>
            <MdMic /> {t("message.voiceMessage")}
          </Box>
        ) : (
          text
        )}
      </Typography>
    </>
  );

  const sx = {
    display: "block",
    width: "100%",
    textAlign: "start",
    borderLeft: 3,
    borderColor: onAccent ? "currentColor" : "primary.main",
    borderRadius: 1.5,
    px: 1,
    py: 0.5,
    bgcolor: (theme: import("@mui/material").Theme) =>
      onAccent ? "rgba(0,0,0,.18)" : alpha(theme.palette.primary.main, theme.palette.mode === "dark" ? 0.12 : 0.08),
    minWidth: 0,
  } as const;

  return onClick ? (
    <ButtonBase onClick={onClick} aria-label={t("message.jumpToOriginal")} sx={{ ...sx, mb: 0.5 }}>
      <Box sx={{ minWidth: 0, width: "100%" }}>{content}</Box>
    </ButtonBase>
  ) : (
    <Box sx={sx}>{content}</Box>
  );
}
