import { memo } from "react";
import { Badge, Box, ListItemButton, Typography } from "@mui/material";
import { useIsOnline } from "../../socket/SocketContext";
import { useDateFormatter } from "../../i18n/useDateFormatter";
import type { ListUser, User } from "../../types";
import { UserAvatar } from "../UserAvatar";

interface Props {
  user: User | ListUser;
  selected: boolean;
  title?: string;
  subtitle?: string;
  onSelect: (id: string) => void;
}

export const ConversationItem = memo(function ConversationItem({ user, selected, title, subtitle, onSelect }: Props) {
  const dates = useDateFormatter();
  const online = useIsOnline(user._id);
  const unread = "unreadCount" in user ? user.unreadCount : 0;
  const lastAt = "lastMessageAt" in user ? user.lastMessageAt : null;
  const isSelf = Boolean(title);

  return (
    <ListItemButton
      selected={selected}
      onClick={() => onSelect(user._id)}
      data-testid="conversation-item"
      sx={{
        gap: 1.5,
        mx: 1,
        my: 0.25,
        borderRadius: 2,
        "&:not(.Mui-selected):hover": { bgcolor: "chat.surfaceHover" },
      }}
    >
      <UserAvatar user={user} size={46} online={isSelf ? undefined : online} />
      <Box sx={{ flex: 1, minWidth: 0 }}>
        <Box sx={{ display: "flex", alignItems: "baseline", gap: 1 }}>
          <Typography fontWeight={unread ? 700 : 600} noWrap sx={{ flex: 1 }}>
            {title ?? user.username}
          </Typography>
          {lastAt && (
            <Typography variant="caption" color={unread ? "primary.main" : "text.secondary"} sx={{ whiteSpace: "nowrap" }}>
              {dates.listTime(lastAt)}
            </Typography>
          )}
        </Box>
        <Box sx={{ display: "flex", alignItems: "center", gap: 1 }}>
          <Typography variant="body2" color="text.secondary" noWrap sx={{ flex: 1 }}>
            {subtitle ?? user.email}
          </Typography>
          {unread > 0 && (
            <Badge badgeContent={unread} color="primary" max={99} data-testid="unread-badge" sx={{ "& .MuiBadge-badge": { position: "static", transform: "none" } }} />
          )}
        </Box>
      </Box>
    </ListItemButton>
  );
});
