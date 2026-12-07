const RTC_CONFIG: RTCConfiguration = {
  iceServers: [{ urls: ["stun:stun.l.google.com:19302", "stun:stun1.l.google.com:19302"] }],
};

/** Signals are exchanged as a single SDP once ICE gathering finishes (no trickle ICE). */
export type Signal = RTCSessionDescriptionInit;

function waitForIceGathering(pc: RTCPeerConnection, timeoutMs = 1500): Promise<void> {
  if (pc.iceGatheringState === "complete") return Promise.resolve();
  return new Promise((resolve) => {
    const done = () => {
      pc.removeEventListener("icegatheringstatechange", check);
      clearTimeout(timer);
      resolve();
    };
    const check = () => pc.iceGatheringState === "complete" && done();
    const timer = setTimeout(done, timeoutMs);
    pc.addEventListener("icegatheringstatechange", check);
  });
}

export function createPeer(localStream: MediaStream, onRemoteStream: (stream: MediaStream) => void, onFailed: () => void) {
  const pc = new RTCPeerConnection(RTC_CONFIG);
  localStream.getTracks().forEach((track) => pc.addTrack(track, localStream));
  pc.ontrack = (event) => onRemoteStream(event.streams[0] ?? new MediaStream([event.track]));
  pc.onconnectionstatechange = () => {
    if (pc.connectionState === "failed") onFailed();
  };
  return pc;
}

export async function createOffer(pc: RTCPeerConnection): Promise<Signal> {
  await pc.setLocalDescription(await pc.createOffer());
  await waitForIceGathering(pc);
  return pc.localDescription!.toJSON();
}

export async function createAnswer(pc: RTCPeerConnection, offer: Signal): Promise<Signal> {
  await pc.setRemoteDescription(offer);
  await pc.setLocalDescription(await pc.createAnswer());
  await waitForIceGathering(pc);
  return pc.localDescription!.toJSON();
}

export function getCallMedia(video: boolean) {
  return navigator.mediaDevices.getUserMedia({ audio: true, video });
}

export function stopStream(stream: MediaStream | null) {
  stream?.getTracks().forEach((track) => track.stop());
}
