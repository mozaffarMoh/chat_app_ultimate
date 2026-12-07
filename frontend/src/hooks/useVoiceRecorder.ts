import { useCallback, useEffect, useRef, useState } from "react";
import { useElapsed } from "./useElapsed";

export const MAX_RECORDING_SECONDS = 5 * 60;

export interface Recording {
  dataUrl: string;
  duration: number;
}

function pickMimeType(): string | undefined {
  const candidates = ["audio/webm;codecs=opus", "audio/webm", "audio/mp4", "audio/ogg;codecs=opus"];
  return candidates.find((type) => typeof MediaRecorder !== "undefined" && MediaRecorder.isTypeSupported(type));
}

function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result as string);
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(blob);
  });
}

export function useVoiceRecorder() {
  const recorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const [startedAt, setStartedAt] = useState<number | null>(null);
  const elapsed = useElapsed(startedAt);

  const release = useCallback(() => {
    recorderRef.current?.stream.getTracks().forEach((t) => t.stop());
    recorderRef.current = null;
    chunksRef.current = [];
    setStartedAt(null);
  }, []);

  const start = useCallback(async () => {
    if (recorderRef.current) return;
    const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    const mimeType = pickMimeType();
    const recorder = new MediaRecorder(stream, { mimeType, audioBitsPerSecond: 32_000 });
    chunksRef.current = [];
    recorder.ondataavailable = (e) => e.data.size > 0 && chunksRef.current.push(e.data);
    recorder.start(250);
    recorderRef.current = recorder;
    setStartedAt(Date.now());
  }, []);

  /** Stops recording and resolves with the encoded audio. */
  const stop = useCallback(async (): Promise<Recording | null> => {
    const recorder = recorderRef.current;
    if (!recorder || startedAt === null) return null;
    const duration = (Date.now() - startedAt) / 1000;
    const stopped = new Promise<void>((resolve) => (recorder.onstop = () => resolve()));
    recorder.stop();
    await stopped;
    const blob = new Blob(chunksRef.current, { type: recorder.mimeType || "audio/webm" });
    release();
    if (blob.size === 0) return null;
    return { dataUrl: await blobToDataUrl(blob), duration };
  }, [startedAt, release]);

  const cancel = useCallback(() => {
    if (recorderRef.current?.state === "recording") recorderRef.current.stop();
    release();
  }, [release]);

  useEffect(() => release, [release]);

  return { isRecording: startedAt !== null, elapsed, start, stop, cancel };
}
