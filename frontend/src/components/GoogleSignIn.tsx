import { Box, Divider } from "@mui/material";
import { GoogleLogin, GoogleOAuthProvider } from "@react-oauth/google";
import { toast } from "react-toastify";
import { useTranslation } from "react-i18next";
import { getErrorMessage } from "../api/client";
import { authApi } from "../api/endpoints";
import { useAuth } from "../auth/AuthContext";
import { GOOGLE_CLIENT_ID } from "../config";
import { usePreferences } from "../preferences/PreferencesContext";

export function GoogleSignIn({ onBusyChange }: { onBusyChange?: (busy: boolean) => void }) {
  const { t } = useTranslation();
  const { resolvedMode, language } = usePreferences();
  const { signIn } = useAuth();

  const handleCredential = async (credential: string | undefined) => {
    if (!credential) return;
    onBusyChange?.(true);
    try {
      const response = await authApi.google(credential);
      toast.success(response.created ? t("auth.googleCreated") : t("auth.googleSignedIn"));
      signIn(response);
    } catch (error) {
      toast.error(getErrorMessage(error));
      onBusyChange?.(false);
    }
  };

  if (!GOOGLE_CLIENT_ID) return null;

  return (
    <GoogleOAuthProvider key={language} clientId={GOOGLE_CLIENT_ID} locale={language}>
      <Divider sx={{ my: 2.5, color: "text.secondary", fontSize: 13 }}>{t("common.or")}</Divider>
      <Box sx={{ display: "flex", justifyContent: "center" }}>
        <GoogleLogin
          theme={resolvedMode === "dark" ? "filled_black" : "outline"}
          shape="pill"
          onSuccess={(r) => void handleCredential(r.credential)}
          onError={() => toast.error(t("auth.googleFailed"))}
        />
      </Box>
    </GoogleOAuthProvider>
  );
}
