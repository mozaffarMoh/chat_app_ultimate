import { Avatar, Badge, keyframes } from "@mui/material";
import { useTranslation } from "react-i18next";
import { avatarColor, initials } from "../utils/avatar";

const pulseRing = keyframes`
  0% { box-shadow: 0 0 0 0 rgba(109,124,255,.55); }
  70% { box-shadow: 0 0 0 22px rgba(109,124,255,0); }
  100% { box-shadow: 0 0 0 0 rgba(109,124,255,0); }
`;


interface Props {
  user: { username: string; profilePhoto?: string };
  size?: number;
  online?: boolean;
  pulse?: boolean;
}

export function UserAvatar({ user, size = 44, online, pulse }: Props) {
  const { t } = useTranslation();
  const avatar = (
    <Avatar
      src={user.profilePhoto || undefined}
      alt={user.username}
      imgProps={{ referrerPolicy: "no-referrer", loading: "lazy" }}
      sx={{
        width: size,
        height: size,
        fontSize: size * 0.38,
        fontWeight: 600,
        bgcolor: avatarColor(user.username),
        color: "#fff",
        animation: pulse ? `${pulseRing} 1.8s infinite` : undefined,
      }}
    >
      {initials(user.username)}
    </Avatar>
  );
  if (online === undefined) return avatar;
  return (
    <Badge
      overlap="circular"
      anchorOrigin={{ vertical: "bottom", horizontal: "right" }}
      variant="dot"
      invisible={!online}
      aria-label={online ? t("chat.online") : undefined}
      sx={{
        "& .MuiBadge-dot": {
          bgcolor: "chat.online",
          width: size * 0.28,
          height: size * 0.28,
          borderRadius: "50%",
          border: 2,
          borderColor: "chat.sidebar",
        },
      }}
    >
      {avatar}
    </Badge>
  );
}
