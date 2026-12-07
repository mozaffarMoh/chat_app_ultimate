import { useEffect, useRef, useState, type KeyboardEvent } from "react";
import { Box, CircularProgress, IconButton, InputBase, Tooltip, Typography } from "@mui/material";
import { MdClose, MdDelete, MdEdit, MdMic, MdReply, MdSend } from "react-icons/md";
import { BsEmojiSmile } from "react-icons/bs";
import { useTranslation } from "react-i18next";
import { toast } from "react-toastify";
import { MAX_MESSAGE_LENGTH } from "../../config";
import { MAX_RECORDING_SECONDS, useVoiceRecorder, type Recording } from "../../hooks/useVoiceRecorder";
import { EmojiPickerPopover } from "../EmojiPickerPopover";
import { ReplyQuote } from "./ReplyQuote";
import type { Message } from "../../types";
import { formatDuration } from "../../utils/format";

interface Props {
  editing: Message | null;
  replyingTo: Message | null;
  replyingToName: string;
  onCancelReply: () => void;
  sending: boolean;
  onSendText: (text: string) => Promise<void>;
  onSendAudio: (recording: Recording) => Promise<void>;
  onSaveEdit: (message: Message, text: string) => Promise<void>;
  onCancelEdit: () => void;
}

export function Composer({ editing, replyingTo, replyingToName, onCancelReply, sending, onSendText, onSendAudio, onSaveEdit, onCancelEdit }: Props) {
  const { t } = useTranslation();
  const [text, setText] = useState("");
  const [emojiAnchor, setEmojiAnchor] = useState<HTMLElement | null>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const recorder = useVoiceRecorder();

  // Reset the input whenever editing starts/stops (adjusting state during render, not in an effect).
  const [prevEditing, setPrevEditing] = useState(editing);
  if (editing !== prevEditing) {
    setPrevEditing(editing);
    setText(editing ? editing.message : "");
  }
  useEffect(() => {
    if (editing || replyingTo) inputRef.current?.focus();
  }, [editing, replyingTo]);

  // Auto-send when the recording limit is reached.
  useEffect(() => {
    if (recorder.isRecording && recorder.elapsed >= MAX_RECORDING_SECONDS) void finishRecording();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [recorder.elapsed]);

  const trimmed = text.trim();

  const submit = async () => {
    if (!trimmed || sending) return;
    try {
      if (editing) {
        if (trimmed !== editing.message) await onSaveEdit(editing, trimmed);
        onCancelEdit();
      } else {
        setText("");
        await onSendText(trimmed);
      }
    } catch {
      if (!editing) setText(trimmed); // restore so nothing is lost
    }
  };

  const handleKeyDown = (e: KeyboardEvent) => {
    if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
      e.preventDefault();
      void submit();
    } else if (e.key === "Escape" && editing) {
      onCancelEdit();
    } else if (e.key === "Escape" && replyingTo) {
      onCancelReply();
    }
  };

  const startRecording = async () => {
    try {
      await recorder.start();
    } catch {
      toast.error(t("composer.micDenied"));
    }
  };

  async function finishRecording() {
    const recording = await recorder.stop();
    if (recording && recording.duration >= 0.5) await onSendAudio(recording).catch(() => undefined);
  }

  const insertEmoji = (emoji: string) => {
    const el = inputRef.current;
    const start = el?.selectionStart ?? text.length;
    const end = el?.selectionEnd ?? text.length;
    setText(text.slice(0, start) + emoji + text.slice(end));
    requestAnimationFrame(() => {
      el?.focus();
      el?.setSelectionRange(start + emoji.length, start + emoji.length);
    });
  };

  return (
    <Box sx={{ px: { xs: 1, sm: 2 }, pb: { xs: 1, sm: 2 }, pt: 1 }}>
      {editing && (
        <Box sx={{ display: "flex", alignItems: "center", gap: 1, px: 1.5, py: 0.75, mb: 0.5, borderLeft: 3, borderColor: "primary.main", bgcolor: "chat.surface", borderRadius: 1 }}>
          <MdEdit />
          <Box sx={{ flex: 1, minWidth: 0 }}>
            <Typography variant="caption" color="primary">{t("composer.editing")}</Typography>
            <Typography variant="body2" noWrap color="text.secondary">{editing.message}</Typography>
          </Box>
          <IconButton size="small" onClick={onCancelEdit} aria-label={t("composer.cancelEditing")}>
            <MdClose />
          </IconButton>
        </Box>
      )}

      {replyingTo && !editing && (
        <Box data-testid="reply-preview" sx={{ display: "flex", alignItems: "center", gap: 1, px: 1, py: 0.75, mb: 0.5, bgcolor: "chat.surface", borderRadius: 2 }}>
          <Box sx={{ color: "primary.main", display: "grid", px: 0.5 }}>
            <MdReply size={20} className="flip-rtl" />
          </Box>
          <Box sx={{ flex: 1, minWidth: 0 }}>
            <ReplyQuote
              name={t("composer.replyingTo", { name: replyingToName })}
              text={replyingTo.message}
              isAudio={replyingTo.isAudio}
            />
          </Box>
          <IconButton size="small" onClick={onCancelReply} aria-label={t("composer.cancelReply")}>
            <MdClose />
          </IconButton>
        </Box>
      )}

      <Box sx={{ display: "flex", alignItems: "flex-end", gap: 1, bgcolor: "chat.surface", borderRadius: 3, px: 1, py: 0.5, border: 1, borderColor: "divider" }}>
        {recorder.isRecording ? (
          <>
            <Tooltip title={t("composer.discard")}>
              <IconButton onClick={recorder.cancel} aria-label={t("composer.discardRecording")} color="error">
                <MdDelete />
              </IconButton>
            </Tooltip>
            <Box sx={{ flex: 1, display: "flex", alignItems: "center", gap: 1, alignSelf: "center" }}>
              <Box sx={{ width: 10, height: 10, borderRadius: "50%", bgcolor: "error.main", animation: "blink 1s infinite", "@keyframes blink": { "50%": { opacity: 0.2 } } }} />
              <Typography variant="body2" data-testid="recording-time">
                {t("composer.recording", { time: formatDuration(recorder.elapsed) })}
              </Typography>
            </Box>
            <Tooltip title={t("composer.sendVoice")}>
              <IconButton onClick={() => void finishRecording()} color="primary" aria-label={t("composer.sendVoice")}>
                <MdSend className="flip-rtl" />
              </IconButton>
            </Tooltip>
          </>
        ) : (
          <>
            <Tooltip title={t("composer.emoji")}>
              <IconButton onClick={(e) => setEmojiAnchor(e.currentTarget)} aria-label={t("composer.insertEmoji")}>
                <BsEmojiSmile size={20} />
              </IconButton>
            </Tooltip>
            <InputBase
              inputRef={inputRef}
              value={text}
              onChange={(e) => setText(e.target.value.slice(0, MAX_MESSAGE_LENGTH))}
              onKeyDown={handleKeyDown}
              placeholder={t("composer.placeholder")}
              multiline
              maxRows={6}
              inputProps={{ "aria-label": t("composer.message"), dir: "auto" }}
              sx={{ flex: 1, py: 1, px: 0.5 }}
            />
            {trimmed || editing ? (
              <Tooltip title={editing ? t("common.save") : t("composer.send")}>
                <span>
                  <IconButton color="primary" onClick={() => void submit()} disabled={!trimmed || sending} aria-label={editing ? t("composer.saveEdit") : t("composer.sendMessage")}>
                    {sending ? <CircularProgress size={20} /> : <MdSend className="flip-rtl" />}
                  </IconButton>
                </span>
              </Tooltip>
            ) : (
              <Tooltip title={t("composer.record")}>
                <span>
                  <IconButton onClick={() => void startRecording()} disabled={sending} aria-label={t("composer.record")}>
                    {sending ? <CircularProgress size={20} /> : <MdMic />}
                  </IconButton>
                </span>
              </Tooltip>
            )}
          </>
        )}
      </Box>

      <EmojiPickerPopover anchorEl={emojiAnchor} onClose={() => setEmojiAnchor(null)} onPick={insertEmoji} />
    </Box>
  );
}
