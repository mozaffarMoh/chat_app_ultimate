import { Box, ButtonBase, Tooltip, Typography } from "@mui/material";
import { useTranslation } from "react-i18next";
import { groupReactions } from "../../hooks/messageCache";
import type { Reaction } from "../../types";

interface Props {
  reactions: Reaction[];
  meId: string;
  mine: boolean;
  nameOf: (userId: string) => string;
  /** Tapping a chip toggles my reaction to that emoji. */
  onToggle: (emoji: string) => void;
}

export function ReactionChips({ reactions, meId, mine, nameOf, onToggle }: Props) {
  const { t } = useTranslation();
  if (reactions.length === 0) return null;

  return (
    <Box
      data-testid="reactions"
      sx={{ display: "flex", flexWrap: "wrap", gap: 0.5, justifyContent: mine ? "flex-end" : "flex-start", mt: -0.5, px: 0.5, position: "relative", zIndex: 1 }}
    >
      {groupReactions(reactions).map(({ emoji, users }) => {
        const includesMe = users.includes(meId);
        const names = users.map(nameOf).join(", ");
        return (
          <Tooltip key={emoji} title={names}>
            <ButtonBase
              onClick={() => onToggle(emoji)}
              aria-label={t("message.reactionLabel", { emoji, names })}
              aria-pressed={includesMe}
              sx={{
                gap: 0.5,
                px: 0.75,
                py: 0.125,
                borderRadius: 5,
                fontSize: 15,
                lineHeight: 1.5,
                bgcolor: "background.paper",
                border: 1,
                borderColor: includesMe ? "primary.main" : "divider",
                boxShadow: 1,
                "&:hover": { borderColor: "primary.main" },
              }}
            >
              <span>{emoji}</span>
              {users.length > 1 && (
                <Typography component="span" variant="caption" color="text.secondary" fontWeight={600}>
                  {users.length}
                </Typography>
              )}
            </ButtonBase>
          </Tooltip>
        );
      })}
    </Box>
  );
}
