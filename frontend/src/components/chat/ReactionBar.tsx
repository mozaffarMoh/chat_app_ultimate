import { Box, IconButton, Tooltip } from "@mui/material";
import { MdAdd } from "react-icons/md";
import { useTranslation } from "react-i18next";
import { QUICK_REACTIONS } from "../../config";


interface Props {
  /** My current reaction, highlighted. */
  selected: string | null;
  onPick: (emoji: string) => void;
  onMore: () => void;
}

/** A row of one-tap reactions plus a button for the full picker. */
export function ReactionBar({ selected, onPick, onMore }: Props) {
  const { t } = useTranslation();
  return (
    <Box role="toolbar" aria-label={t("message.react")} sx={{ display: "flex", alignItems: "center", gap: 0.25, px: 0.75, py: 0.5 }}>
      {QUICK_REACTIONS.map((emoji) => (
        <IconButton
          key={emoji}
          size="small"
          onClick={() => onPick(emoji)}
          aria-label={t("message.reactWith", { emoji })}
          aria-pressed={selected === emoji}
          sx={{
            fontSize: 22,
            width: 38,
            height: 38,
            bgcolor: selected === emoji ? "action.selected" : undefined,
            transition: "transform .12s",
            "&:hover": { transform: "scale(1.2)" },
          }}
        >
          {emoji}
        </IconButton>
      ))}
      <Tooltip title={t("message.moreReactions")}>
        <IconButton size="small" onClick={onMore} aria-label={t("message.moreReactions")} sx={{ bgcolor: "action.hover", ml: 0.25 }}>
          <MdAdd />
        </IconButton>
      </Tooltip>
    </Box>
  );
}
