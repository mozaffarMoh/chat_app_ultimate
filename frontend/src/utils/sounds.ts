import sendMessageUrl from "../assets/sounds/sendMessage.mp3";
import receiveMessageUrl from "../assets/sounds/receiveMessage.mp3";
import sendCallUrl from "../assets/sounds/sendCall.mp3";
import receiveCallUrl from "../assets/sounds/receiveCall.mp3";

function oneShot(url: string) {
  return () => {
    const audio = new Audio(url);
    audio.volume = 0.6;
    // Browsers may block autoplay before the first user interaction; that's fine.
    audio.play().catch(() => undefined);
  };
}

function looping(url: string) {
  let audio: HTMLAudioElement | null = null;
  return {
    start() {
      if (audio) return;
      audio = new Audio(url);
      audio.loop = true;
      audio.play().catch(() => undefined);
    },
    stop() {
      audio?.pause();
      audio = null;
    },
  };
}

export const sounds = {
  sendMessage: oneShot(sendMessageUrl),
  receiveMessage: oneShot(receiveMessageUrl),
  outgoingCall: looping(sendCallUrl),
  incomingCall: looping(receiveCallUrl),
};
