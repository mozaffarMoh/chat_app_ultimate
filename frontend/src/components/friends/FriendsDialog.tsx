import { useState, type ReactNode } from "react";
import {
  Badge,
  Box,
  Button,
  CircularProgress,
  Dialog,
  DialogContent,
  DialogTitle,
  IconButton,
  InputAdornment,
  List,
  ListItem,
  Stack,
  Tab,
  Tabs,
  TextField,
  Tooltip,
  Typography,
  useMediaQuery,
  useTheme,
} from "@mui/material";
import { MdCheck, MdClose, MdPersonAdd, MdSearch } from "react-icons/md";
import { useNavigate } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { toast } from "react-toastify";
import { getErrorMessage } from "../../api/client";
import { useDebouncedValue } from "../../hooks/useDebouncedValue";
import {
  isSearchable,
  useAcceptFriendRequest,
  useFriendRequests,
  useRemoveFriendRequest,
  useSendFriendRequest,
  useUserSearch,
} from "../../hooks/useFriends";
import type { FriendRequest, Profile, SearchResult } from "../../types";
import { UserAvatar } from "../UserAvatar";

export type FriendsTab = "add" | "requests";

interface Props {
  open: boolean;
  onClose: () => void;
  initialTab?: FriendsTab;
  initialQuery?: string;
}

function PersonRow({ user, children }: { user: Profile; children: ReactNode }) {
  return (
    <ListItem data-testid="person-row" disableGutters sx={{ gap: 1.5, py: 1 }}>
      <UserAvatar user={user} size={42} />
      <Typography fontWeight={600} noWrap sx={{ flex: 1, minWidth: 0 }}>
        {user.username}
      </Typography>
      <Stack direction="row" spacing={1} sx={{ flexShrink: 0 }}>
        {children}
      </Stack>
    </ListItem>
  );
}

/** Find people and manage friend requests. Mount it only while open so its state resets. */
export function FriendsDialog({ open, onClose, initialTab = "add", initialQuery = "" }: Props) {
  const { t } = useTranslation();
  const theme = useTheme();
  const fullScreen = useMediaQuery(theme.breakpoints.down("sm"));
  const navigate = useNavigate();

  const [tab, setTab] = useState<FriendsTab>(initialTab);
  const [query, setQuery] = useState(initialQuery);
  const debounced = useDebouncedValue(query.trim());

  const search = useUserSearch(debounced);
  const requests = useFriendRequests();
  const send = useSendFriendRequest();
  const accept = useAcceptFriendRequest();
  const removeRequest = useRemoveFriendRequest();

  const incomingCount = requests.data?.incoming.length ?? 0;
  const onError = (error: unknown) => toast.error(getErrorMessage(error));

  const openChat = (userId: string) => {
    onClose();
    navigate(`/chat/${userId}`);
  };

  const sendTo = (user: Profile) =>
    send.mutate(user._id, {
      onSuccess: (result) => {
        if (result.status === "accepted") toast.success(t("friends.nowFriends", { name: user.username }));
      },
      onError,
    });
  const acceptRequest = (requestId: string, user: Profile) =>
    accept.mutate(requestId, { onSuccess: () => toast.success(t("friends.nowFriends", { name: user.username })), onError });
  const dropRequest = (requestId: string) => removeRequest.mutate(requestId, { onError });

  const busy = (id: string | null) =>
    Boolean(id) && [send.variables, accept.variables, removeRequest.variables].includes(id!) &&
    (send.isPending || accept.isPending || removeRequest.isPending);

  const resultActions = (u: SearchResult) => {
    switch (u.relationship) {
      case "friend":
        return <Button size="small" variant="outlined" onClick={() => openChat(u._id)}>{t("friends.message")}</Button>;
      case "outgoing":
        return (
          <Tooltip title={t("friends.cancelRequest")}>
            <span>
              <Button size="small" variant="outlined" color="inherit" disabled={busy(u.requestId)} onClick={() => dropRequest(u.requestId!)} aria-label={t("friends.cancelRequest")}>
                {t("friends.requested")}
              </Button>
            </span>
          </Tooltip>
        );
      case "incoming":
        return (
          <>
            <Button size="small" variant="contained" disabled={busy(u.requestId)} onClick={() => acceptRequest(u.requestId!, u)}>{t("friends.accept")}</Button>
            <Button size="small" color="inherit" disabled={busy(u.requestId)} onClick={() => dropRequest(u.requestId!)}>{t("friends.decline")}</Button>
          </>
        );
      default:
        return (
          <Button size="small" variant="contained" startIcon={<MdPersonAdd />} disabled={busy(u._id)} onClick={() => sendTo(u)} sx={{ gap: 0.5, "& .MuiButton-startIcon": { mx: 0 } }}>
            {t("friends.add")}
          </Button>
        );
    }
  };

  const requestList = (items: FriendRequest[], kind: "incoming" | "outgoing") =>
    items.map((r) => (
      <PersonRow key={r._id} user={r.user}>
        {kind === "incoming" ? (
          <>
            <IconButton color="primary" disabled={busy(r._id)} onClick={() => acceptRequest(r._id, r.user)} aria-label={`${t("friends.accept")} ${r.user.username}`} sx={{ bgcolor: "action.hover" }}>
              <MdCheck />
            </IconButton>
            <IconButton disabled={busy(r._id)} onClick={() => dropRequest(r._id)} aria-label={`${t("friends.decline")} ${r.user.username}`} sx={{ bgcolor: "action.hover" }}>
              <MdClose />
            </IconButton>
          </>
        ) : (
          <Button size="small" color="inherit" disabled={busy(r._id)} onClick={() => dropRequest(r._id)}>
            {t("friends.cancelRequest")}
          </Button>
        )}
      </PersonRow>
    ));

  return (
    <Dialog open={open} onClose={onClose} maxWidth="xs" fullWidth fullScreen={fullScreen} PaperProps={{ sx: { minHeight: { sm: 520 } } }}>
      <DialogTitle sx={{ display: "flex", alignItems: "center", pb: 0 }}>
        <Box sx={{ flex: 1 }}>{t("friends.title")}</Box>
        <IconButton onClick={onClose} aria-label={t("common.done")} edge="end">
          <MdClose />
        </IconButton>
      </DialogTitle>
      <Tabs value={tab} onChange={(_, v: FriendsTab) => setTab(v)} variant="fullWidth" sx={{ px: 2, borderBottom: 1, borderColor: "divider" }}>
        <Tab value="add" label={t("friends.addTab")} />
        <Tab
          value="requests"
          label={
            <Badge badgeContent={incomingCount} color="error" sx={{ "& .MuiBadge-badge": { right: -14 } }}>
              {t("friends.requestsTab")}
            </Badge>
          }
        />
      </Tabs>
      <DialogContent sx={{ pt: 2 }}>
        {tab === "add" ? (
          <>
            <TextField
              autoFocus
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={t("friends.searchPlaceholder")}
              inputProps={{ "aria-label": t("friends.searchLabel") }}
              InputProps={{
                startAdornment: (
                  <InputAdornment position="start">
                    <MdSearch />
                  </InputAdornment>
                ),
                endAdornment: search.isFetching ? <CircularProgress size={18} /> : undefined,
                sx: { borderRadius: 3 },
              }}
            />
            {!isSearchable(debounced) ? (
              <Typography variant="body2" color="text.secondary" sx={{ mt: 2 }}>
                {t("friends.searchHint")}
              </Typography>
            ) : search.isError ? (
              <Typography color="error" variant="body2" sx={{ mt: 2 }}>{getErrorMessage(search.error)}</Typography>
            ) : search.data?.length === 0 ? (
              <Typography variant="body2" color="text.secondary" sx={{ mt: 2 }}>
                {t("friends.noResults", { query: debounced })}
              </Typography>
            ) : (
              <List>
                {search.data?.map((u) => (
                  <PersonRow key={u._id} user={u}>{resultActions(u)}</PersonRow>
                ))}
              </List>
            )}
          </>
        ) : requests.isPending ? (
          <Box sx={{ display: "grid", placeItems: "center", py: 4 }}><CircularProgress size={24} /></Box>
        ) : !requests.data || (requests.data.incoming.length === 0 && requests.data.outgoing.length === 0) ? (
          <Typography variant="body2" color="text.secondary" sx={{ py: 2, textAlign: "center" }}>
            {t("friends.noRequests")}
          </Typography>
        ) : (
          <>
            {requests.data.incoming.length > 0 && (
              <>
                <Typography variant="subtitle2" color="text.secondary">{t("friends.incoming")}</Typography>
                <List aria-label={t("friends.incoming")}>{requestList(requests.data.incoming, "incoming")}</List>
              </>
            )}
            {requests.data.outgoing.length > 0 && (
              <>
                <Typography variant="subtitle2" color="text.secondary" sx={{ mt: 1 }}>{t("friends.outgoing")}</Typography>
                <List aria-label={t("friends.outgoing")}>{requestList(requests.data.outgoing, "outgoing")}</List>
              </>
            )}
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}
