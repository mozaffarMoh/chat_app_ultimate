import { useCallback, useEffect, useRef, useState } from "react";
import { Box, Button, Typography } from "@mui/material";
import { toast } from "react-toastify";
import { isAxiosError } from "axios";
import { useTranslation } from "react-i18next";
import { getErrorMessage } from "../../api/client";
import { useCurrentUser } from "../../auth/AuthContext";
import { flattenMessages } from "../../hooks/messageCache";
import { useConversation, useDeleteMessage, useEditMessage, useReactToMessage, useSendMessage } from "../../hooks/useConversation";
import { useUnfriend } from "../../hooks/useFriends";
import { useUser } from "../../hooks/useUsers";
import type { Recording } from "../../hooks/useVoiceRecorder";
import type { Message } from "../../types";
import { sounds } from "../../utils/sounds";
import { ConfirmDialog } from "../ConfirmDialog";
import { ChatHeader } from "./ChatHeader";
import { Composer } from "./Composer";
import { MessageList } from "./MessageList";

interface Props {
  partnerId: string;
  showBack: boolean;
  onBack: () => void;
}

export function ChatPanel({ partnerId, showBack, onBack }: Props) {
  const { t } = useTranslation();
  const me = useCurrentUser();
  const isSelfChat = partnerId === me._id;
  const partnerQuery = useUser(isSelfChat ? undefined : partnerId);
  const partner = isSelfChat ? me : partnerQuery.data;

  const conversation = useConversation(partnerId);
  const send = useSendMessage(partnerId);
  const edit = useEditMessage(partnerId);
  const remove = useDeleteMessage(partnerId);
  const react = useReactToMessage(partnerId);
  const unfriend = useUnfriend();
  const [confirmUnfriend, setConfirmUnfriend] = useState(false);

  const [editing, setEditing] = useState<Message | null>(null);
  const [replyingTo, setReplyingTo] = useState<Message | null>(null);
  const [deleting, setDeleting] = useState<Message | null>(null);
  const [highlightedId, setHighlightedId] = useState<string | null>(null);

  const partnerName = partner?.username ?? "";
  const nameOf = useCallback((userId: string) => (userId === me._id ? t("message.you") : partnerName), [me._id, partnerName, t]);

  const reportError = (error: unknown) => {
    toast.error(getErrorMessage(error));
    throw error;
  };

  const sendText = async (text: string) => {
    await send.mutateAsync({ text, replyTo: replyingTo?._id }).catch(reportError);
    setReplyingTo(null);
    sounds.sendMessage();
  };

  const sendAudio = async ({ dataUrl, duration }: Recording) => {
    await send.mutateAsync({ audio: dataUrl, duration, replyTo: replyingTo?._id }).catch(reportError);
    setReplyingTo(null);
    sounds.sendMessage();
  };

  const saveEdit = async (message: Message, text: string) => {
    await edit.mutateAsync({ id: message._id, text }).catch(reportError);
  };

  const confirmDelete = async () => {
    if (!deleting) return;
    try {
      await remove.mutateAsync(deleting._id);
      if (editing?._id === deleting._id) setEditing(null);
      if (replyingTo?._id === deleting._id) setReplyingTo(null);
      setDeleting(null);
    } catch (error) {
      toast.error(getErrorMessage(error));
    }
  };

  // Editing and replying are mutually exclusive.
  const onEdit = useCallback((m: Message) => {
    setReplyingTo(null);
    setEditing(m);
  }, []);
  const onReply = useCallback((m: Message) => {
    setEditing(null);
    setReplyingTo(m);
  }, []);
  const onDelete = useCallback((m: Message) => setDeleting(m), []);

  const { mutate: mutateReaction } = react;
  const onReact = useCallback(
    (m: Message, emoji: string | null) =>
      mutateReaction({ id: m._id, emoji }, { onError: (error) => toast.error(getErrorMessage(error)) }),
    [mutateReaction],
  );

  // Jump to a quoted message, loading older pages until it is found.
  const { messages, hasOlder, loadOlder } = conversation;
  const latest = useRef({ messages, hasOlder, loadOlder });
  useEffect(() => {
    latest.current = { messages, hasOlder, loadOlder };
  });
  const highlightTimer = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(highlightTimer.current), []);
  const jumpTo = useCallback(
    async (id: string) => {
      let { messages: loaded, hasOlder: more } = latest.current;
      for (let i = 0; !loaded.some((m) => m._id === id) && more && i < 20; i++) {
        const result = await latest.current.loadOlder();
        loaded = flattenMessages(result.data);
        more = result.hasNextPage;
      }
      if (!loaded.some((m) => m._id === id)) {
        toast.info(t("message.originalUnavailable"));
        return;
      }
      setHighlightedId(id);
      clearTimeout(highlightTimer.current);
      highlightTimer.current = setTimeout(() => setHighlightedId(null), 1600);
    },
    [t],
  );
  const onJumpTo = useCallback((id: string) => void jumpTo(id), [jumpTo]);

  const removeFriend = async () => {
    try {
      await unfriend.mutateAsync(partnerId);
      toast.info(t("friends.removed", { name: partnerName }));
      setConfirmUnfriend(false);
      onBack();
    } catch (error) {
      toast.error(getErrorMessage(error));
    }
  };

  if (partnerQuery.isError) {
    const status = isAxiosError(partnerQuery.error) ? partnerQuery.error.response?.status : undefined;
    return (
      <Box sx={{ flex: 1, display: "grid", placeItems: "center", textAlign: "center", p: 3 }}>
        <div>
          <Typography gutterBottom data-testid="chat-unavailable">
            {status === 403 ? t("friends.notFriends") : status === 404 ? t("chat.userNotFound") : getErrorMessage(partnerQuery.error)}
          </Typography>
          <Button onClick={onBack}>{t("chat.back")}</Button>
        </div>
      </Box>
    );
  }

  return (
    <Box sx={{ flex: 1, display: "flex", flexDirection: "column", minWidth: 0, height: "100%" }}>
      <ChatHeader partner={partner} isSelfChat={isSelfChat} showBack={showBack} onBack={onBack} onRemoveFriend={() => setConfirmUnfriend(true)} />
      {conversation.isError ? (
        <Box sx={{ flex: 1, display: "grid", placeItems: "center", textAlign: "center" }}>
          <div>
            <Typography gutterBottom>{getErrorMessage(conversation.error)}</Typography>
            <Button onClick={() => void conversation.refetch()}>{t("common.tryAgain")}</Button>
          </div>
        </Box>
      ) : (
        <MessageList
          messages={conversation.messages}
          meId={me._id}
          isSelfChat={isSelfChat}
          isLoading={conversation.isLoading}
          hasOlder={conversation.hasOlder}
          isLoadingOlder={conversation.isLoadingOlder}
          onLoadOlder={() => void conversation.loadOlder()}
          highlightedId={highlightedId}
          nameOf={nameOf}
          onEdit={onEdit}
          onDelete={onDelete}
          onReply={onReply}
          onReact={onReact}
          onJumpTo={onJumpTo}
        />
      )}
      <Composer
        key={partnerId}
        editing={editing}
        replyingTo={replyingTo}
        replyingToName={replyingTo ? nameOf(replyingTo.sender) : ""}
        onCancelReply={() => setReplyingTo(null)}
        sending={send.isPending || edit.isPending}
        onSendText={sendText}
        onSendAudio={sendAudio}
        onSaveEdit={saveEdit}
        onCancelEdit={() => setEditing(null)}
      />
      <ConfirmDialog
        open={Boolean(deleting)}
        title={t("chat.deleteTitle")}
        description={t("chat.deleteDescription")}
        confirmLabel={t("common.delete")}
        destructive
        loading={remove.isPending}
        onConfirm={() => void confirmDelete()}
        onClose={() => setDeleting(null)}
      />
      <ConfirmDialog
        open={confirmUnfriend}
        title={t("friends.removeConfirm", { name: partnerName })}
        description={t("friends.removeDescription")}
        confirmLabel={t("friends.remove")}
        destructive
        loading={unfriend.isPending}
        onConfirm={() => void removeFriend()}
        onClose={() => setConfirmUnfriend(false)}
      />
    </Box>
  );
}
