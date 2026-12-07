import { Fragment, useEffect, useLayoutEffect, useRef } from "react";
import { Box, Button, CircularProgress, Chip, Typography } from "@mui/material";
import { useTranslation } from "react-i18next";
import { useDateFormatter } from "../../i18n/useDateFormatter";
import type { Message } from "../../types";
import { isDifferentDay } from "../../utils/format";
import { MessageBubble } from "./MessageBubble";

interface Props {
  messages: Message[];
  meId: string;
  isSelfChat: boolean;
  isLoading: boolean;
  hasOlder: boolean;
  isLoadingOlder: boolean;
  onLoadOlder: () => void;
  highlightedId: string | null;
  nameOf: (userId: string) => string;
  onEdit: (message: Message) => void;
  onDelete: (message: Message) => void;
  onReply: (message: Message) => void;
  onReact: (message: Message, emoji: string | null) => void;
  onJumpTo: (messageId: string) => void;
}

export function MessageList({
  messages,
  meId,
  isSelfChat,
  isLoading,
  hasOlder,
  isLoadingOlder,
  onLoadOlder,
  highlightedId,
  nameOf,
  onEdit,
  onDelete,
  onReply,
  onReact,
  onJumpTo,
}: Props) {
  const { t } = useTranslation();
  const dates = useDateFormatter();
  const scrollRef = useRef<HTMLDivElement>(null);
  const prevFirstId = useRef<string | undefined>(undefined);
  const prevLastId = useRef<string | undefined>(undefined);
  const prevScrollHeight = useRef(0);

  // Keep the view anchored: jump to bottom for new messages, preserve position when older ones are prepended.
  useLayoutEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    const firstId = messages[0]?._id;
    const lastId = messages[messages.length - 1]?._id;
    const prepended = prevFirstId.current && firstId !== prevFirstId.current && lastId === prevLastId.current;
    if (prepended) {
      el.scrollTop += el.scrollHeight - prevScrollHeight.current;
    } else if (lastId !== prevLastId.current) {
      el.scrollTop = el.scrollHeight;
    }
    prevFirstId.current = firstId;
    prevLastId.current = lastId;
    prevScrollHeight.current = el.scrollHeight;
  }, [messages]);

  // Bring a highlighted message (e.g. the original of a reply) into view.
  useEffect(() => {
    if (!highlightedId) return;
    const el = scrollRef.current?.querySelector<HTMLElement>(`[data-message-id="${CSS.escape(highlightedId)}"]`);
    el?.scrollIntoView({ block: "center", behavior: "smooth" });
  }, [highlightedId]);

  return (
    <Box ref={scrollRef} data-testid="message-list" sx={{ flex: 1, overflowY: "auto", py: 2 }}>
      {hasOlder && (
        <Box sx={{ display: "flex", justifyContent: "center", mb: 1 }}>
          <Button size="small" onClick={onLoadOlder} disabled={isLoadingOlder} color="inherit">
            {isLoadingOlder ? <CircularProgress size={16} /> : t("chat.loadEarlier")}
          </Button>
        </Box>
      )}

      {isLoading && (
        <Box sx={{ display: "grid", placeItems: "center", height: "100%" }}>
          <CircularProgress size={28} />
        </Box>
      )}

      {!isLoading && messages.length === 0 && (
        <Box sx={{ display: "grid", placeItems: "center", height: "100%", textAlign: "center", px: 3 }}>
          <Typography color="text.secondary">
            {isSelfChat ? t("chat.emptySelf") : t("chat.empty")}
          </Typography>
        </Box>
      )}

      {messages.map((message, i) => {
        const prev = messages[i - 1];
        const showDay = !prev || isDifferentDay(prev.timestamp, message.timestamp);
        return (
          <Fragment key={message._id}>
            {showDay && (
              <Box sx={{ display: "flex", justifyContent: "center", my: 1.5 }}>
                <Chip size="small" label={dates.dayLabel(message.timestamp)} sx={{ bgcolor: "action.hover", color: "text.secondary" }} />
              </Box>
            )}
            <MessageBubble
              message={message}
              meId={meId}
              mine={message.sender === meId}
              showReadState={!isSelfChat}
              highlighted={message._id === highlightedId}
              nameOf={nameOf}
              onEdit={onEdit}
              onDelete={onDelete}
              onReply={onReply}
              onReact={onReact}
              onJumpTo={onJumpTo}
            />
          </Fragment>
        );
      })}
    </Box>
  );
}
