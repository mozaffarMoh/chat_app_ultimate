import { Box, Typography } from "@mui/material";
import { MdChatBubble } from "react-icons/md";

export function BrandMark({ size = 28 }: { size?: number }) {
  return (
    <Box sx={{ display: "flex", alignItems: "center", gap: 1 }}>
      <Box sx={{ width: size + 8, height: size + 8, borderRadius: 2, display: "grid", placeItems: "center", background: (t) => `linear-gradient(135deg, ${t.palette.primary.main}, ${t.palette.secondary.main})`, color: "#fff" }}>
        <MdChatBubble size={size * 0.7} />
      </Box>
      <Typography fontWeight={700} fontSize={size * 0.7}>ChatApp</Typography>
    </Box>
  );
}
