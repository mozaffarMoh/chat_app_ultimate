import { IconButton, Stack } from "@mui/material";
import { FaFacebook, FaGithub, FaInstagram, FaLinkedin } from "react-icons/fa";
import { SiGmail } from "react-icons/si";

const LINKS = [
  { label: "GitHub", href: "https://github.com/mozaffarMoh", icon: <FaGithub /> },
  { label: "LinkedIn", href: "https://www.linkedin.com/in/mozaffar-mohammad-76291021b/", icon: <FaLinkedin /> },
  { label: "Email", href: "https://mail.google.com/mail/?view=cm&fs=1&to=ferawwwess@gmail.com", icon: <SiGmail /> },
  { label: "Facebook", href: "https://www.facebook.com/feras.mohammad.7965", icon: <FaFacebook /> },
  { label: "Instagram", href: "https://www.instagram.com/feras.mohammad123/", icon: <FaInstagram /> },
];

export function SocialLinks() {
  return (
    <Stack direction="row" spacing={0.5}>
      {LINKS.map((link) => (
        <IconButton key={link.label} component="a" href={link.href} target="_blank" rel="noopener noreferrer" aria-label={link.label} size="small" sx={{ color: "text.secondary", "&:hover": { color: "text.primary" } }}>
          {link.icon}
        </IconButton>
      ))}
    </Stack>
  );
}
