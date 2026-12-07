import { useEffect, useRef, useState } from "react";
import {
  Badge,
  Box,
  Button,
  CircularProgress,
  Divider,
  IconButton,
  InputAdornment,
  List,
  ListItemIcon,
  Menu,
  MenuItem,
  TextField,
  Tooltip,
  Typography,
} from "@mui/material";
import { MdClose, MdDeleteForever, MdLogout, MdMoreVert, MdPerson, MdPersonAdd, MdSearch, MdSettings } from "react-icons/md";
import { toast } from "react-toastify";
import { useTranslation } from "react-i18next";
import { getErrorMessage } from "../../api/client";
import { usersApi } from "../../api/endpoints";
import { useAuth, useCurrentUser } from "../../auth/AuthContext";
import { useDebouncedValue } from "../../hooks/useDebouncedValue";
import { useFriendRequests } from "../../hooks/useFriends";
import { useUsers } from "../../hooks/useUsers";
import { useSocket } from "../../socket/SocketContext";
import { SettingsDialog } from "../../preferences/SettingsDialog";
import { ConfirmDialog } from "../ConfirmDialog";
import { FriendsDialog, type FriendsTab } from "../friends/FriendsDialog";
import { ProfileDialog } from "../ProfileDialog";
import { UserAvatar } from "../UserAvatar";
import { ConversationItem } from "./ConversationItem";

interface Props {
  selectedId: string | null;
  onSelect: (id: string) => void;
}

export function Sidebar({ selectedId, onSelect }: Props) {
  const { t } = useTranslation();
  const me = useCurrentUser();
  const { signOut } = useAuth();
  const { connected } = useSocket();
  const [search, setSearch] = useState("");
  const debouncedSearch = useDebouncedValue(search.trim());
  const users = useUsers(debouncedSearch);

  const [menuAnchor, setMenuAnchor] = useState<HTMLElement | null>(null);
  const [profileOpen, setProfileOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [friendsDialog, setFriendsDialog] = useState<{ tab: FriendsTab; query: string } | null>(null);
  const incomingRequests = useFriendRequests().data?.incoming.length ?? 0;
  const openFriends = (query = "") => setFriendsDialog({ tab: incomingRequests > 0 && !query ? "requests" : "add", query });
  const [confirm, setConfirm] = useState<"logout" | "delete" | null>(null);
  const [busy, setBusy] = useState(false);

  // Infinite scroll
  const sentinelRef = useRef<HTMLDivElement>(null);
  const { hasNextPage, isFetchingNextPage, fetchNextPage } = users;
  useEffect(() => {
    const el = sentinelRef.current;
    if (!el || !hasNextPage) return;
    const observer = new IntersectionObserver((entries) => {
      if (entries[0]?.isIntersecting && !isFetchingNextPage) void fetchNextPage();
    });
    observer.observe(el);
    return () => observer.disconnect();
  }, [hasNextPage, isFetchingNextPage, fetchNextPage]);

  const handleConfirm = async () => {
    setBusy(true);
    try {
      if (confirm === "delete") {
        await usersApi.deleteMe();
        toast.success(t("sidebar.accountDeleted"));
        await signOut({ callServer: false });
      } else {
        await signOut();
      }
    } catch (error) {
      toast.error(getErrorMessage(error));
      setBusy(false);
    }
  };

  const showSelf = !debouncedSearch || me.username.toLowerCase().startsWith(debouncedSearch.toLowerCase());
  const list = users.data?.users ?? [];

  return (
    <Box component="aside" sx={{ height: "100%", display: "flex", flexDirection: "column", bgcolor: "chat.sidebar", borderRight: 1, borderColor: "divider" }}>
      {/* Header */}
      <Box sx={{ display: "flex", alignItems: "center", gap: 1.5, px: 2, py: 1.5, minHeight: 64 }}>
        <Box
          component="button"
          onClick={() => setProfileOpen(true)}
          aria-label={t("sidebar.editProfile")}
          sx={{ display: "flex", alignItems: "center", gap: 1.5, flex: 1, minWidth: 0, bgcolor: "transparent", border: 0, color: "inherit", cursor: "pointer", p: 0, textAlign: "left", font: "inherit" }}
        >
          <UserAvatar user={me} size={40} />
          <Box sx={{ minWidth: 0 }}>
            <Typography fontWeight={600} noWrap data-testid="me-name">
              {me.username}
            </Typography>
            <Typography variant="caption" color={connected ? "success.main" : "text.secondary"}>
              {connected ? t("sidebar.connected") : t("sidebar.connecting")}
            </Typography>
          </Box>
        </Box>
        <Tooltip title={t("friends.open")}>
          <IconButton onClick={() => openFriends()} aria-label={t("friends.open")}>
            <Badge badgeContent={incomingRequests} color="error" data-testid="requests-badge">
              <MdPersonAdd />
            </Badge>
          </IconButton>
        </Tooltip>
        <Tooltip title={t("sidebar.menu")}>
          <IconButton onClick={(e) => setMenuAnchor(e.currentTarget)} aria-label={t("sidebar.accountMenu")}>
            <MdMoreVert />
          </IconButton>
        </Tooltip>
        <Menu anchorEl={menuAnchor} open={Boolean(menuAnchor)} onClose={() => setMenuAnchor(null)}>
          <MenuItem onClick={() => { setMenuAnchor(null); setProfileOpen(true); }}>
            <ListItemIcon><MdPerson /></ListItemIcon>{t("sidebar.editProfile")}
          </MenuItem>
          <MenuItem onClick={() => { setMenuAnchor(null); setSettingsOpen(true); }}>
            <ListItemIcon><MdSettings /></ListItemIcon>{t("sidebar.settings")}
          </MenuItem>
          <MenuItem onClick={() => { setMenuAnchor(null); setConfirm("logout"); }}>
            <ListItemIcon><MdLogout className="flip-rtl" /></ListItemIcon>{t("sidebar.logOut")}
          </MenuItem>
          <Divider />
          <MenuItem onClick={() => { setMenuAnchor(null); setConfirm("delete"); }} sx={{ color: "error.main" }}>
            <ListItemIcon sx={{ color: "inherit" }}><MdDeleteForever /></ListItemIcon>{t("sidebar.deleteAccount")}
          </MenuItem>
        </Menu>
      </Box>

      {/* Search */}
      <Box sx={{ px: 2, pb: 1 }}>
        <TextField
          placeholder={t("sidebar.searchPeople")}
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          inputProps={{ "aria-label": t("sidebar.searchPeople") }}
          InputProps={{
            startAdornment: (
              <InputAdornment position="start">
                <MdSearch />
              </InputAdornment>
            ),
            endAdornment: search && (
              <InputAdornment position="end">
                <IconButton size="small" onClick={() => setSearch("")} aria-label={t("sidebar.clearSearch")}>
                  <MdClose />
                </IconButton>
              </InputAdornment>
            ),
            sx: { borderRadius: 3, bgcolor: "chat.surface" },
          }}
        />
      </Box>

      {/* List */}
      <List sx={{ flex: 1, overflowY: "auto", py: 0 }} aria-label={t("sidebar.conversations")}>
        {showSelf && (
          <ConversationItem user={me} selected={selectedId === me._id} title={t("sidebar.savedMessages")} subtitle={t("sidebar.notesToYourself")} onSelect={onSelect} />
        )}
        {list.map((user) => (
          <ConversationItem key={user._id} user={user} selected={selectedId === user._id} onSelect={onSelect} />
        ))}
        {users.isPending && (
          <Box sx={{ display: "flex", justifyContent: "center", py: 3 }}>
            <CircularProgress size={24} />
          </Box>
        )}
        {users.isError && (
          <Typography color="error" variant="body2" sx={{ px: 3, py: 2 }}>
            {getErrorMessage(users.error)}
          </Typography>
        )}
        {users.isSuccess && list.length === 0 && (
          <Box sx={{ px: 3, py: 2, textAlign: "center" }}>
            <Typography color="text.secondary" variant="body2" sx={{ mb: 1.5 }}>
              {debouncedSearch ? t("sidebar.noResults", { query: debouncedSearch }) : t("friends.noFriends")}
            </Typography>
            <Button variant="outlined" size="small" startIcon={<MdPersonAdd />} onClick={() => openFriends(debouncedSearch)} sx={{ gap: 0.5, "& .MuiButton-startIcon": { mx: 0 } }}>
              {t("friends.findPeople")}
            </Button>
          </Box>
        )}
        <div ref={sentinelRef} />
        {isFetchingNextPage && (
          <Box sx={{ display: "flex", justifyContent: "center", py: 2 }}>
            <CircularProgress size={20} />
          </Box>
        )}
      </List>

      <ProfileDialog open={profileOpen} onClose={() => setProfileOpen(false)} />
      <SettingsDialog open={settingsOpen} onClose={() => setSettingsOpen(false)} />
      {friendsDialog && (
        <FriendsDialog open initialTab={friendsDialog.tab} initialQuery={friendsDialog.query} onClose={() => setFriendsDialog(null)} />
      )}
      <ConfirmDialog
        open={confirm !== null}
        title={confirm === "delete" ? t("sidebar.deleteConfirm") : t("sidebar.logOutConfirm")}
        description={confirm === "delete" ? t("sidebar.deleteDescription") : undefined}
        confirmLabel={confirm === "delete" ? t("sidebar.deleteAccount") : t("sidebar.logOut")}
        destructive={confirm === "delete"}
        loading={busy}
        onConfirm={() => void handleConfirm()}
        onClose={() => setConfirm(null)}
      />
    </Box>
  );
}
