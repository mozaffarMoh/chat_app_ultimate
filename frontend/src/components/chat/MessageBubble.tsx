import { memo, useRef, useState } from "react";
import { Box, Divider, IconButton, ListItemIcon, Menu, MenuItem, Popover, Tooltip, Typography } from "@mui/material";
import { MdDelete, MdDone, MdDoneAll, MdEdit, MdMoreVert, MdReply } from "react-icons/md";
import { BsEmojiSmile } from "react-icons/bs";
import { useTranslation } from "react-i18next";
import { useDateFormatter } from "../../i18n/useDateFormatter";
import type { Message } from "../../types";
import { EmojiPickerPopover } from "../EmojiPickerPopover";
import { AudioMessage } from "./AudioMessage";
import { ReactionBar } from "./ReactionBar";
import { ReactionChips } from "./ReactionChips";
import { ReplyQuote } from "./ReplyQuote";

interface Props {
  message: Message;
  meId: string;
  mine: boolean;
  showReadState: boolean;
  highlighted: boolean;
  /** Display name for a user id ("You" for me). */
  nameOf: (userId: string) => string;
  onEdit: (message: Message) => void;
  onDelete: (message: Message) => void;
  onReply: (message: Message) => void;
  onReact: (message: Message, emoji: string | null) => void;
  onJumpTo: (messageId: string) => void;
}

export const MessageBubble = memo(function MessageBubble({
  message,
  meId,
  mine,
  showReadState,
  highlighted,
  nameOf,
  onEdit,
  onDelete,
  onReply,
  onReact,
  onJumpTo,
}: Props) {
  const { t } = useTranslation();
  const dates = useDateFormatter();
  const bubbleRef = useRef<HTMLDivElement>(null);
  const [menuAnchor, setMenuAnchor] = useState<HTMLElement | null>(null);
  const [reactAnchor, setReactAnchor] = useState<HTMLElement | null>(null);
  const [pickerAnchor, setPickerAnchor] = useState<HTMLElement | null>(null);

  const myReaction = message.reactions.find((r) => r.user === meId)?.emoji ?? null;

  const closeAll = () => {
    setMenuAnchor(null);
    setReactAnchor(null);
  };
  /** Same emoji again removes it; a different one replaces it. */
  const toggleReaction = (emoji: string) => {
    closeAll();
    setPickerAnchor(null);
    onReact(message, myReaction === emoji ? null : emoji);
  };
  // Anchor the full picker to the bubble: the "+" button that opened it disappears with its menu.
  const openPicker = () => {
    setPickerAnchor(bubbleRef.current);
    closeAll();
  };
  const run = (action: (m: Message) => void) => () => {
    closeAll();
    action(message);
  };

  const actionButtonSx = { color: "text.secondary", p: 0.75 } as const;

  return (
    <Box
      data-testid="message"
      data-message-id={message._id}
      data-mine={mine}
      sx={{
        display: "flex",
        flexDirection: mine ? "row-reverse" : "row",
        alignItems: "center",
        gap: 0.5,
        px: { xs: 1.5, sm: 3 },
        py: 0.25,
        mb: message.reactions.length ? 0.5 : 0,
        transition: "background-color .6s",
        bgcolor: highlighted ? "action.selected" : "transparent",
        "&:hover .msg-actions, & .msg-actions:focus-within": { opacity: 1 },
      }}
    >
      <Box sx={{ maxWidth: { xs: "82%", md: "65%" }, minWidth: 0, display: "flex", flexDirection: "column" }}>
        <Box
          ref={bubbleRef}
          onContextMenu={(e) => {
            e.preventDefault();
            setMenuAnchor(e.currentTarget);
          }}
          sx={{
            px: 1.5,
            pt: 0.75,
            pb: 0.5,
            borderRadius: 2.5,
            borderBottomRightRadius: mine ? 6 : undefined,
            borderBottomLeftRadius: mine ? undefined : 6,
            bgcolor: mine ? "chat.bubbleMine" : "chat.bubbleTheirs",
            color: mine ? "chat.bubbleMineText" : "text.primary",
            boxShadow: (theme) => (theme.palette.mode === "dark" ? "0 1px 2px rgba(0,0,0,.25)" : "0 1px 2px rgba(15,17,23,.12)"),
            minWidth: 0,
          }}
        >
          {message.replyTo && (
            <ReplyQuote
              name={nameOf(message.replyTo.sender)}
              text={message.replyTo.message}
              isAudio={message.replyTo.isAudio}
              onAccent={mine}
              onClick={() => onJumpTo(message.replyTo!._id)}
            />
          )}
          {message.isAudio ? (
            <AudioMessage src={message.message} duration={message.duration} mine={mine} />
          ) : (
            <Typography variant="body2" dir="auto" sx={{ whiteSpace: "pre-wrap", wordBreak: "break-word", lineHeight: 1.45 }}>
              {message.message}
            </Typography>
          )}
          <Box sx={{ display: "flex", alignItems: "center", justifyContent: "flex-end", gap: 0.5, mt: 0.25, opacity: 0.7 }}>
            {message.editedAt && <Typography variant="caption">{t("message.edited")}</Typography>}
            <Typography variant="caption" sx={{ whiteSpace: "nowrap" }}>{dates.messageTime(message.timestamp)}</Typography>
            {mine && showReadState && (message.read ? <MdDoneAll size={14} aria-label={t("message.read")} /> : <MdDone size={14} aria-label={t("message.sent")} />)}
          </Box>
        </Box>
        <ReactionChips reactions={message.reactions} meId={meId} mine={mine} nameOf={nameOf} onToggle={toggleReaction} />
      </Box>

      {/* Hover actions on desktop; on touch screens only the menu button shows (the menu has everything). */}
      <Box className="msg-actions" sx={{ display: "flex", flexDirection: mine ? "row-reverse" : "row", opacity: { xs: 1, md: 0 }, transition: "opacity .15s", flexShrink: 0 }}>
        <Tooltip title={t("message.react")}>
          <IconButton size="small" aria-label={t("message.react")} onClick={(e) => setReactAnchor(e.currentTarget)} sx={{ ...actionButtonSx, display: { xs: "none", md: "inline-flex" } }}>
            <BsEmojiSmile size={16} />
          </IconButton>
        </Tooltip>
        <Tooltip title={t("message.reply")}>
          <IconButton size="small" aria-label={t("message.reply")} onClick={() => onReply(message)} sx={{ ...actionButtonSx, display: { xs: "none", md: "inline-flex" } }}>
            <MdReply className="flip-rtl" />
          </IconButton>
        </Tooltip>
        <IconButton size="small" aria-label={t("message.options")} onClick={(e) => setMenuAnchor(e.currentTarget)} sx={actionButtonSx}>
          <MdMoreVert />
        </IconButton>
      </Box>

      <Popover
        open={Boolean(reactAnchor)}
        anchorEl={reactAnchor}
        onClose={() => setReactAnchor(null)}
        anchorOrigin={{ vertical: "top", horizontal: "center" }}
        transformOrigin={{ vertical: "bottom", horizontal: "center" }}
        slotProps={{ paper: { sx: { borderRadius: 6 } } }}
      >
        <ReactionBar selected={myReaction} onPick={toggleReaction} onMore={openPicker} />
      </Popover>

      <Menu anchorEl={menuAnchor} open={Boolean(menuAnchor)} onClose={() => setMenuAnchor(null)}>
        <ReactionBar selected={myReaction} onPick={toggleReaction} onMore={openPicker} />
        <Divider />
        <MenuItem onClick={run(onReply)}>
          <ListItemIcon><MdReply className="flip-rtl" /></ListItemIcon>
          {t("message.reply")}
        </MenuItem>
        {mine && !message.isAudio && (
          <MenuItem onClick={run(onEdit)}>
            <ListItemIcon><MdEdit /></ListItemIcon>
            {t("message.edit")}
          </MenuItem>
        )}
        {mine && (
          <MenuItem onClick={run(onDelete)} sx={{ color: "error.main" }}>
            <ListItemIcon sx={{ color: "inherit" }}><MdDelete /></ListItemIcon>
            {t("message.delete")}
          </MenuItem>
        )}
      </Menu>

      <EmojiPickerPopover
        anchorEl={pickerAnchor}
        onClose={() => setPickerAnchor(null)}
        onPick={toggleReaction}
        anchorOrigin={{ vertical: "top", horizontal: "center" }}
        transformOrigin={{ vertical: "bottom", horizontal: "center" }}
      />
    </Box>
  );
});
