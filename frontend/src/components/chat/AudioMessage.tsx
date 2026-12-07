import { useEffect, useRef, useState } from "react";
import { alpha, Box, IconButton, Slider, Typography } from "@mui/material";
import { MdPause, MdPlayArrow } from "react-icons/md";
import { useTranslation } from "react-i18next";
import { formatDuration } from "../../utils/format";

interface Props {
  src: string;
  duration: number;
  mine: boolean;
}

export function AudioMessage({ src, duration, mine }: Props) {
  const { t } = useTranslation();
  const audioRef = useRef<HTMLAudioElement>(null);
  const [playing, setPlaying] = useState(false);
  const [current, setCurrent] = useState(0);
  const total = duration > 0 ? duration : 0;

  useEffect(() => {
    const audio = audioRef.current;
    if (!audio) return;
    const onTime = () => setCurrent(audio.currentTime);
    const onEnd = () => {
      setPlaying(false);
      setCurrent(0);
    };
    const onPause = () => setPlaying(false);
    const onPlay = () => setPlaying(true);
    audio.addEventListener("timeupdate", onTime);
    audio.addEventListener("ended", onEnd);
    audio.addEventListener("pause", onPause);
    audio.addEventListener("play", onPlay);
    return () => {
      audio.removeEventListener("timeupdate", onTime);
      audio.removeEventListener("ended", onEnd);
      audio.removeEventListener("pause", onPause);
      audio.removeEventListener("play", onPlay);
    };
  }, []);

  const toggle = () => {
    const audio = audioRef.current;
    if (!audio) return;
    if (audio.paused) void audio.play();
    else audio.pause();
  };

  const accent = mine ? "chat.bubbleMineText" : "primary.main";

  return (
    <Box sx={{ display: "flex", alignItems: "center", gap: 1, minWidth: 200, maxWidth: 280 }}>
      <audio ref={audioRef} src={src} preload="metadata" />
      <IconButton
        onClick={toggle}
        aria-label={playing ? t("message.pause") : t("message.play")}
        size="small"
        sx={(theme) => {
          const base = mine ? theme.palette.chat.bubbleMineText : theme.palette.primary.main;
          return { bgcolor: alpha(base, mine ? 0.2 : 0.16), color: base, "&:hover": { bgcolor: alpha(base, mine ? 0.3 : 0.26) } };
        }}
      >
        {playing ? <MdPause size={22} /> : <MdPlayArrow size={22} />}
      </IconButton>
      <Slider
        size="small"
        aria-label={t("message.position")}
        value={total ? Math.min(current, total) : 0}
        max={total || 1}
        step={0.1}
        onChange={(_, value) => {
          if (audioRef.current) audioRef.current.currentTime = value as number;
          setCurrent(value as number);
        }}
        sx={{ color: accent, flex: 1, "& .MuiSlider-thumb": { width: 10, height: 10 } }}
      />
      <Typography variant="caption" dir="ltr" sx={{ opacity: 0.8, minWidth: 36, textAlign: "right" }}>
        {formatDuration(playing || current > 0 ? current : total)}
      </Typography>
    </Box>
  );
}
