import { useRef } from "react";
import { Box, Button, Stack, Typography } from "@mui/material";
import { MdPhotoCamera } from "react-icons/md";
import { toast } from "react-toastify";
import { useTranslation } from "react-i18next";
import { imageFileToAvatar } from "../utils/image";
import { UserAvatar } from "./UserAvatar";

interface Props {
  name: string;
  value: string;
  onChange: (dataUrl: string) => void;
}

export function AvatarPicker({ name, value, onChange }: Props) {
  const { t } = useTranslation();
  const inputRef = useRef<HTMLInputElement>(null);

  const handleFile = async (file: File | undefined) => {
    if (!file) return;
    try {
      onChange(await imageFileToAvatar(file));
    } catch (error) {
      toast.error(error instanceof Error ? error.message : t("avatar.couldNotUse"));
    } finally {
      if (inputRef.current) inputRef.current.value = "";
    }
  };

  return (
    <Stack alignItems="center" spacing={1}>
      <Box
        component="button"
        type="button"
        onClick={() => inputRef.current?.click()}
        aria-label={t("avatar.choose")}
        sx={{
          position: "relative",
          p: 0,
          border: 0,
          background: "none",
          borderRadius: "50%",
          cursor: "pointer",
          "&:hover .overlay, &:focus-visible .overlay": { opacity: 1 },
        }}
      >
        {value || name.trim() ? (
          <UserAvatar user={{ username: name || "?", profilePhoto: value }} size={88} />
        ) : (
          <Box sx={{ width: 88, height: 88, borderRadius: "50%", border: "2px dashed", borderColor: "divider", display: "grid", placeItems: "center", color: "text.secondary" }}>
            <MdPhotoCamera size={28} />
          </Box>
        )}
        <Box
          className="overlay"
          sx={{
            position: "absolute",
            inset: 0,
            borderRadius: "50%",
            bgcolor: "rgba(0,0,0,.5)",
            display: "grid",
            placeItems: "center",
            opacity: 0,
            transition: "opacity .2s",
            color: "#fff",
          }}
        >
          <MdPhotoCamera size={26} />
        </Box>
      </Box>
      <input ref={inputRef} type="file" accept="image/*" hidden onChange={(e) => void handleFile(e.target.files?.[0])} />
      {value ? (
        <Button size="small" color="inherit" onClick={() => onChange("")}>
          {t("avatar.remove")}
        </Button>
      ) : (
        <Typography variant="caption" color="text.secondary">
          {t("avatar.addOptional")}
        </Typography>
      )}
    </Stack>
  );
}
