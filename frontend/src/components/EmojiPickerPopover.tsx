import { lazy, Suspense } from "react";
import { Box, CircularProgress, Popover, type PopoverOrigin } from "@mui/material";
import { Theme } from "emoji-picker-react";
import { useTranslation } from "react-i18next";
import { usePreferences } from "../preferences/PreferencesContext";

const EmojiPicker = lazy(() => import("emoji-picker-react"));

interface Props {
  anchorEl: HTMLElement | null;
  onClose: () => void;
  onPick: (emoji: string) => void;
  anchorOrigin?: PopoverOrigin;
  transformOrigin?: PopoverOrigin;
}

/** The full emoji picker (lazy-loaded) in a popover, themed and translated. */
export function EmojiPickerPopover({
  anchorEl,
  onClose,
  onPick,
  anchorOrigin = { vertical: "top", horizontal: "left" },
  transformOrigin = { vertical: "bottom", horizontal: "left" },
}: Props) {
  const { t } = useTranslation();
  const { resolvedMode } = usePreferences();
  return (
    <Popover open={Boolean(anchorEl)} anchorEl={anchorEl} onClose={onClose} anchorOrigin={anchorOrigin} transformOrigin={transformOrigin}>
      <Suspense fallback={<Box sx={{ p: 4 }}><CircularProgress size={24} /></Box>}>
        <EmojiPicker
          theme={resolvedMode === "dark" ? Theme.DARK : Theme.LIGHT}
          searchPlaceholder={t("composer.searchEmoji")}
          lazyLoadEmojis
          onEmojiClick={(e) => onPick(e.emoji)}
        />
      </Suspense>
    </Popover>
  );
}
