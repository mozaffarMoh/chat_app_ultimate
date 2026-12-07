import { useEffect, useState } from "react";
import { Button, Slide } from "@mui/material";
import { MdDownload } from "react-icons/md";
import { useTranslation } from "react-i18next";

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

/** Shows an "Install app" button when the browser offers PWA installation. */
export function InstallPrompt() {
  const { t } = useTranslation();
  const [event, setEvent] = useState<BeforeInstallPromptEvent | null>(null);

  useEffect(() => {
    const handler = (e: Event) => {
      e.preventDefault();
      setEvent(e as BeforeInstallPromptEvent);
    };
    window.addEventListener("beforeinstallprompt", handler);
    return () => window.removeEventListener("beforeinstallprompt", handler);
  }, []);

  const install = async () => {
    if (!event) return;
    await event.prompt();
    await event.userChoice;
    setEvent(null);
  };

  return (
    <Slide in={Boolean(event)} direction="up" mountOnEnter unmountOnExit>
      <Button
        variant="contained"
        startIcon={<MdDownload />}
        onClick={install}
        sx={{ position: "fixed", bottom: 24, right: 24, zIndex: 1300 }}
      >
        {t("installApp")}
      </Button>
    </Slide>
  );
}
