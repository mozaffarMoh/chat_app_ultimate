import { createContext, useCallback, useContext, useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { toast } from "react-toastify";
import i18n from "../i18n";
import { useSocket } from "../socket/SocketContext";
import { sounds } from "../utils/sounds";
import type { CallType } from "../types";
import { createAnswer, createOffer, createPeer, getCallMedia, stopStream, type Signal } from "./webrtc";
import { CallOverlay } from "./CallOverlay";

export interface CallPeer {
  id: string;
  name: string;
  profilePhoto: string;
}

export type CallPhase = "idle" | "outgoing" | "incoming" | "connecting" | "active";

export interface CallState {
  phase: CallPhase;
  type: CallType;
  peer: CallPeer | null;
  localStream: MediaStream | null;
  remoteStream: MediaStream | null;
  startedAt: number | null;
  muted: boolean;
  cameraOff: boolean;
}

interface CallContextValue {
  state: CallState;
  startCall: (peer: CallPeer, type: CallType) => Promise<void>;
  acceptCall: () => Promise<void>;
  endCall: () => void;
  toggleMute: () => void;
  toggleCamera: () => void;
}

const initialState: CallState = {
  phase: "idle",
  type: "audio",
  peer: null,
  localStream: null,
  remoteStream: null,
  startedAt: null,
  muted: false,
  cameraOff: false,
};

const CallContext = createContext<CallContextValue | null>(null);

interface IncomingPayload {
  from: string;
  name: string;
  profilePhoto?: string;
  type: CallType;
  signal: Signal;
}

function mediaErrorMessage(error: unknown) {
  if (error instanceof DOMException && error.name === "NotAllowedError")
    return i18n.t("call.permissionDenied");
  if (error instanceof DOMException && error.name === "NotFoundError")
    return i18n.t("call.noDevice");
  return i18n.t("call.couldNotStart");
}

export function CallProvider({ children }: { children: ReactNode }) {
  const { socket } = useSocket();
  const [state, setState] = useState<CallState>(initialState);
  const stateRef = useRef(state);
  useLayoutEffect(() => {
    stateRef.current = state;
  }, [state]);
  const pcRef = useRef<RTCPeerConnection | null>(null);
  const pendingOfferRef = useRef<Signal | null>(null);

  const cleanup = useCallback(() => {
    sounds.outgoingCall.stop();
    sounds.incomingCall.stop();
    pcRef.current?.close();
    pcRef.current = null;
    pendingOfferRef.current = null;
    stopStream(stateRef.current.localStream);
    setState(initialState);
  }, []);

  const endCall = useCallback(() => {
    const peer = stateRef.current.peer;
    if (peer) socket?.emit("call:end", { to: peer.id });
    cleanup();
  }, [socket, cleanup]);

  const onRemoteStream = useCallback(
    (remoteStream: MediaStream) => setState((s) => ({ ...s, remoteStream })),
    [],
  );

  const onConnectionFailed = useCallback(() => {
    toast.error(i18n.t("call.connectionLost"));
    endCall();
  }, [endCall]);

  const startCall = useCallback(
    async (peer: CallPeer, type: CallType) => {
      if (!socket || stateRef.current.phase !== "idle") return;
      let localStream: MediaStream;
      try {
        localStream = await getCallMedia(type === "video");
      } catch (error) {
        toast.error(mediaErrorMessage(error));
        return;
      }
      setState({ ...initialState, phase: "outgoing", type, peer, localStream });
      sounds.outgoingCall.start();
      const pc = createPeer(localStream, onRemoteStream, onConnectionFailed);
      pcRef.current = pc;
      const signal = await createOffer(pc);
      if (pcRef.current !== pc) return; // cancelled while gathering ICE
      socket.emit("call:start", { to: peer.id, type, signal });
    },
    [socket, onRemoteStream, onConnectionFailed],
  );

  const acceptCall = useCallback(async () => {
    const { phase, peer, type } = stateRef.current;
    const offer = pendingOfferRef.current;
    if (!socket || phase !== "incoming" || !peer || !offer) return;
    sounds.incomingCall.stop();
    let localStream: MediaStream;
    try {
      localStream = await getCallMedia(type === "video");
    } catch (error) {
      toast.error(mediaErrorMessage(error));
      endCall();
      return;
    }
    setState((s) => ({ ...s, phase: "connecting", localStream }));
    const pc = createPeer(localStream, onRemoteStream, onConnectionFailed);
    pcRef.current = pc;
    const signal = await createAnswer(pc, offer);
    if (pcRef.current !== pc) return;
    socket.emit("call:answer", { to: peer.id, signal });
    setState((s) => ({ ...s, phase: "active", startedAt: Date.now() }));
  }, [socket, endCall, onRemoteStream, onConnectionFailed]);

  useEffect(() => {
    if (!socket) return;

    const handleIncoming = (payload: IncomingPayload) => {
      if (stateRef.current.phase !== "idle") {
        socket.emit("call:end", { to: payload.from }); // busy
        return;
      }
      pendingOfferRef.current = payload.signal;
      setState({
        ...initialState,
        phase: "incoming",
        type: payload.type,
        peer: { id: payload.from, name: payload.name, profilePhoto: payload.profilePhoto ?? "" },
      });
      sounds.incomingCall.start();
    };

    const handleAccepted = async ({ from, signal }: { from: string; signal: Signal }) => {
      const pc = pcRef.current;
      if (!pc || stateRef.current.peer?.id !== from) return;
      sounds.outgoingCall.stop();
      await pc.setRemoteDescription(signal);
      setState((s) => ({ ...s, phase: "active", startedAt: Date.now() }));
    };

    const handleEnded = ({ from }: { from: string }) => {
      const { peer, phase } = stateRef.current;
      if (peer?.id !== from) return;
      if (phase === "outgoing") toast.info(i18n.t("call.unavailable", { name: peer.name }));
      else if (phase === "incoming") toast.info(i18n.t("call.missed", { name: peer.name }));
      else toast.info(i18n.t("call.ended"));
      cleanup();
    };

    socket.on("call:incoming", handleIncoming);
    socket.on("call:accepted", handleAccepted);
    socket.on("call:ended", handleEnded);
    return () => {
      socket.off("call:incoming", handleIncoming);
      socket.off("call:accepted", handleAccepted);
      socket.off("call:ended", handleEnded);
    };
  }, [socket, cleanup]);

  // Hang up if the tab is closed mid-call; always release media on unmount.
  useEffect(() => {
    const onUnload = () => stateRef.current.phase !== "idle" && endCall();
    window.addEventListener("beforeunload", onUnload);
    return () => window.removeEventListener("beforeunload", onUnload);
  }, [endCall]);
  useEffect(() => cleanup, [cleanup]);

  const toggleMute = useCallback(() => {
    setState((s) => {
      s.localStream?.getAudioTracks().forEach((t) => (t.enabled = s.muted));
      return { ...s, muted: !s.muted };
    });
  }, []);

  const toggleCamera = useCallback(() => {
    setState((s) => {
      s.localStream?.getVideoTracks().forEach((t) => (t.enabled = s.cameraOff));
      return { ...s, cameraOff: !s.cameraOff };
    });
  }, []);

  const value = useMemo(
    () => ({ state, startCall, acceptCall, endCall, toggleMute, toggleCamera }),
    [state, startCall, acceptCall, endCall, toggleMute, toggleCamera],
  );

  return (
    <CallContext.Provider value={value}>
      {children}
      {state.phase !== "idle" && <CallOverlay />}
    </CallContext.Provider>
  );
}

export function useCall() {
  const context = useContext(CallContext);
  if (!context) throw new Error("useCall must be used inside <CallProvider>");
  return context;
}
