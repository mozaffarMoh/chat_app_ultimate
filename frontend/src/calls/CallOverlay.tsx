import { useEffect, useRef } from "react";
import { Box, Fab, Stack, Tooltip, Typography } from "@mui/material";
import { MdCall, MdCallEnd, MdMic, MdMicOff, MdVideocam, MdVideocamOff } from "react-icons/md";
import { useTranslation } from "react-i18next";
import { UserAvatar } from "../components/UserAvatar";
import { useElapsed } from "../hooks/useElapsed";
import { formatDuration } from "../utils/format";
import { useCall } from "./CallContext";

function StreamView({ stream, muted, mirrored, sx }: { stream: MediaStream | null; muted?: boolean; mirrored?: boolean; sx?: object }) {
  const ref = useRef<HTMLVideoElement>(null);
  useEffect(() => {
    if (ref.current) ref.current.srcObject = stream;
  }, [stream]);
  return (
    <Box
      component="video"
      ref={ref}
      autoPlay
      playsInline
      muted={muted}
      sx={{ objectFit: "cover", transform: mirrored ? "scaleX(-1)" : undefined, ...sx }}
    />
  );
}

function RemoteAudio({ stream }: { stream: MediaStream | null }) {
  const ref = useRef<HTMLAudioElement>(null);
  useEffect(() => {
    if (ref.current) ref.current.srcObject = stream;
  }, [stream]);
  return <audio ref={ref} autoPlay data-testid="remote-audio" />;
}

export function CallOverlay() {
  const { t } = useTranslation();
  const { state, acceptCall, endCall, toggleMute, toggleCamera } = useCall();
  const { phase, type, peer, localStream, remoteStream, startedAt, muted, cameraOff } = state;
  const elapsed = useElapsed(startedAt);
  const isVideo = type === "video";
  const showRemoteVideo = isVideo && phase === "active" && remoteStream;

  const status =
    phase === "outgoing"
      ? t("call.calling")
      : phase === "incoming"
        ? t(isVideo ? "call.incomingVideo" : "call.incomingVoice")
        : phase === "connecting"
          ? t("call.connecting")
          : formatDuration(elapsed);

  return (
    <Box
      role="dialog"
      aria-label={t("call.dialog")}
      sx={{
        position: "fixed",
        inset: 0,
        zIndex: (t) => t.zIndex.modal + 1,
        bgcolor: "#0b0d12",
        color: "#fff",
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        justifyContent: "center",
      }}
    >
      {showRemoteVideo ? (
        <StreamView stream={remoteStream} sx={{ position: "absolute", inset: 0, width: "100%", height: "100%" }} />
      ) : (
        <RemoteAudio stream={remoteStream} />
      )}

      {showRemoteVideo && (
        <Box sx={{ position: "absolute", left: 0, right: 0, bottom: 0, height: 260, background: "linear-gradient(transparent, rgba(0,0,0,.75))", pointerEvents: "none" }} />
      )}

      {isVideo && localStream && phase !== "incoming" && (
        <StreamView
          stream={localStream}
          muted
          mirrored
          sx={{
            position: "absolute",
            right: 16,
            top: 16,
            width: { xs: 110, sm: 200 },
            aspectRatio: "3 / 4",
            borderRadius: 3,
            boxShadow: 6,
            zIndex: 2,
            bgcolor: "#000",
            opacity: cameraOff ? 0.3 : 1,
          }}
        />
      )}

      <Stack
        alignItems="center"
        spacing={1.5}
        sx={{ zIndex: 1, mt: showRemoteVideo ? "auto" : 0, mb: showRemoteVideo ? 2 : 0, textShadow: "0 1px 6px rgba(0,0,0,.6)" }}
      >
        {!showRemoteVideo && peer && (
          <UserAvatar user={{ username: peer.name, profilePhoto: peer.profilePhoto }} size={112} pulse={phase !== "active"} />
        )}
        <Typography variant="h5" fontWeight={600}>
          {peer?.name}
        </Typography>
        <Typography sx={{ color: "rgba(255,255,255,.7)" }} data-testid="call-status">
          {status}
        </Typography>
      </Stack>

      <Stack direction="row" spacing={3} sx={{ zIndex: 1, position: showRemoteVideo ? "static" : "absolute", bottom: 48, mb: showRemoteVideo ? 5 : 0 }}>
        {phase === "incoming" ? (
          <>
            <Tooltip title={t("call.decline")}>
              <Fab color="error" onClick={endCall} aria-label={t("call.declineCall")}>
                <MdCallEnd size={28} />
              </Fab>
            </Tooltip>
            <Tooltip title={t("call.accept")}>
              <Fab color="success" onClick={() => void acceptCall()} aria-label={t("call.acceptCall")}>
                <MdCall size={28} />
              </Fab>
            </Tooltip>
          </>
        ) : (
          <>
            <Tooltip title={muted ? t("call.unmute") : t("call.mute")}>
              <Fab onClick={toggleMute} aria-label={muted ? t("call.unmute") : t("call.mute")} sx={{ bgcolor: muted ? "#fff" : "rgba(255,255,255,.12)", color: muted ? "#000" : "#fff" }}>
                {muted ? <MdMicOff size={26} /> : <MdMic size={26} />}
              </Fab>
            </Tooltip>
            {isVideo && (
              <Tooltip title={cameraOff ? t("call.cameraOn") : t("call.cameraOff")}>
                <Fab onClick={toggleCamera} aria-label={t("call.toggleCamera")} sx={{ bgcolor: cameraOff ? "#fff" : "rgba(255,255,255,.12)", color: cameraOff ? "#000" : "#fff" }}>
                  {cameraOff ? <MdVideocamOff size={26} /> : <MdVideocam size={26} />}
                </Fab>
              </Tooltip>
            )}
            <Tooltip title={t("call.hangUp")}>
              <Fab color="error" onClick={endCall} aria-label={t("call.hangUp")}>
                <MdCallEnd size={28} />
              </Fab>
            </Tooltip>
          </>
        )}
      </Stack>
    </Box>
  );
}
