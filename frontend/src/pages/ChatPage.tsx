import { useCallback } from "react";
import { Box, Typography, useMediaQuery, useTheme } from "@mui/material";
import { useMatch, useNavigate } from "react-router-dom";
import { MdForum } from "react-icons/md";
import { useTranslation } from "react-i18next";
import { ChatPanel } from "../components/chat/ChatPanel";
import { Sidebar } from "../components/sidebar/Sidebar";

export default function ChatPage() {
  const { t } = useTranslation();
  const theme = useTheme();
  const isMobile = useMediaQuery(theme.breakpoints.down("md"));
  const navigate = useNavigate();
  const selectedId = useMatch("/chat/:userId")?.params.userId ?? null;

  const select = useCallback((id: string) => navigate(`/chat/${id}`), [navigate]);
  const back = useCallback(() => navigate("/"), [navigate]);

  const showSidebar = !isMobile || !selectedId;
  const showChat = !isMobile || Boolean(selectedId);

  return (
    <Box sx={{ height: "100dvh", display: "flex", overflow: "hidden" }}>
      {showSidebar && (
        <Box sx={{ width: { xs: "100%", md: 360 }, flexShrink: 0 }}>
          <Sidebar selectedId={selectedId} onSelect={select} />
        </Box>
      )}
      {showChat &&
        (selectedId ? (
          <ChatPanel key={selectedId} partnerId={selectedId} showBack={isMobile} onBack={back} />
        ) : (
          <Box sx={{ flex: 1, display: "grid", placeItems: "center", textAlign: "center", color: "text.secondary", p: 3 }}>
            <div>
              <MdForum size={64} style={{ opacity: 0.4 }} />
              <Typography variant="h6" color="text.primary" sx={{ mt: 1 }}>{t("chat.selectConversation")}</Typography>
              <Typography>{t("chat.selectConversationHint")}</Typography>
            </div>
          </Box>
        ))}
    </Box>
  );
}
