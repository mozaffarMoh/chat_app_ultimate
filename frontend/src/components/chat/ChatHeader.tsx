import { useState } from "react";
import { Box, IconButton, ListItemIcon, Menu, MenuItem, Skeleton, Tooltip, Typography } from "@mui/material";
import { MdArrowBack, MdCall, MdMoreVert, MdPersonRemove, MdVideocam } from "react-icons/md";
import { useTranslation } from "react-i18next";
import { useCall } from "../../calls/CallContext";
import { useIsOnline } from "../../socket/SocketContext";
import type { User } from "../../types";
import { UserAvatar } from "../UserAvatar";

interface Props {
  partner: User | undefined;
  isSelfChat: boolean;
  showBack: boolean;
  onBack: () => void;
  onRemoveFriend: () => void;
}

export function ChatHeader({ partner, isSelfChat, showBack, onBack, onRemoveFriend }: Props) {
  const [menuAnchor, setMenuAnchor] = useState<HTMLElement | null>(null);
  const { t } = useTranslation();
  const online = useIsOnline(partner?._id);
  const { startCall, state } = useCall();
  const canCall = partner && !isSelfChat && state.phase === "idle";

  const call = (type: "audio" | "video") =>
    partner && void startCall({ id: partner._id, name: partner.username, profilePhoto: partner.profilePhoto }, type);

  return (
    <Box sx={{ display: "flex", alignItems: "center", gap: 1.5, px: { xs: 1, sm: 2 }, py: 1.25, borderBottom: 1, borderColor: "divider", minHeight: 64 }}>
      {showBack && (
        <IconButton onClick={onBack} aria-label={t("chat.back")}>
          <MdArrowBack className="flip-rtl" />
        </IconButton>
      )}
      {partner ? (
        <>
          <UserAvatar user={partner} size={40} online={isSelfChat ? undefined : online} />
          <Box sx={{ flex: 1, minWidth: 0 }}>
            <Typography fontWeight={600} noWrap data-testid="chat-title">
              {isSelfChat ? t("sidebar.savedMessages") : partner.username}
            </Typography>
            <Typography variant="caption" color={online && !isSelfChat ? "success.main" : "text.secondary"} noWrap component="div">
              {isSelfChat ? t("chat.onlyYou") : online ? t("chat.online") : partner.email}
            </Typography>
          </Box>
        </>
      ) : (
        <Box sx={{ flex: 1, display: "flex", gap: 1.5, alignItems: "center" }}>
          <Skeleton variant="circular" width={40} height={40} />
          <Skeleton width={140} />
        </Box>
      )}
      {!isSelfChat && (
        <>
          <Tooltip title={t("chat.voiceCall")}>
            <span>
              <IconButton onClick={() => call("audio")} disabled={!canCall} aria-label={t("chat.voiceCall")}>
                <MdCall />
              </IconButton>
            </span>
          </Tooltip>
          <Tooltip title={t("chat.videoCall")}>
            <span>
              <IconButton onClick={() => call("video")} disabled={!canCall} aria-label={t("chat.videoCall")}>
                <MdVideocam />
              </IconButton>
            </span>
          </Tooltip>
          <IconButton onClick={(e) => setMenuAnchor(e.currentTarget)} disabled={!partner} aria-label={t("sidebar.menu")}>
            <MdMoreVert />
          </IconButton>
          <Menu anchorEl={menuAnchor} open={Boolean(menuAnchor)} onClose={() => setMenuAnchor(null)}>
            <MenuItem
              onClick={() => {
                setMenuAnchor(null);
                onRemoveFriend();
              }}
              sx={{ color: "error.main" }}
            >
              <ListItemIcon sx={{ color: "inherit" }}><MdPersonRemove /></ListItemIcon>
              {t("friends.remove")}
            </MenuItem>
          </Menu>
        </>
      )}
    </Box>
  );
}
