import { useState } from "react";
import { Alert, Button, Link, Stack, TextField } from "@mui/material";
import { Link as RouterLink } from "react-router-dom";
import { useForm } from "react-hook-form";
import { toast } from "react-toastify";
import { useTranslation } from "react-i18next";
import { getErrorMessage } from "../api/client";
import { authApi } from "../api/endpoints";
import { useAuth } from "../auth/AuthContext";
import { AuthLayout } from "../components/AuthLayout";
import { GoogleSignIn } from "../components/GoogleSignIn";
import { PasswordField } from "../components/PasswordField";
import { EMAIL_PATTERN } from "../utils/validation";

interface FormValues {
  email: string;
  password: string;
}

export default function LoginPage() {
  const { t } = useTranslation();
  const { signIn } = useAuth();
  const [error, setError] = useState<string | null>(null);
  const [googleBusy, setGoogleBusy] = useState(false);
  const { register, handleSubmit, formState: { errors, isSubmitting } } = useForm<FormValues>();

  const onSubmit = async ({ email, password }: FormValues) => {
    setError(null);
    try {
      const response = await authApi.login(email.trim(), password);
      toast.success(t("auth.welcomeBack", { name: response.user.username }));
      signIn(response);
    } catch (e) {
      setError(getErrorMessage(e));
    }
  };

  const busy = isSubmitting || googleBusy;

  return (
    <AuthLayout
      title={t("auth.loginTitle")}
      subtitle={t("auth.loginSubtitle")}
      footer={<>{t("auth.newHere")} <Link component={RouterLink} to="/register">{t("auth.createAnAccount")}</Link></>}
    >
      <Stack component="form" spacing={2} onSubmit={handleSubmit(onSubmit)} noValidate>
        <TextField
          label={t("fields.email")}
          type="email"
          autoComplete="email"
          autoFocus
          {...register("email", { required: t("validation.emailRequired"), pattern: { value: EMAIL_PATTERN, message: t("validation.emailInvalid") } })}
          error={Boolean(errors.email)}
          helperText={errors.email?.message}
        />
        <PasswordField
          label={t("fields.password")}
          autoComplete="current-password"
          {...register("password", { required: t("validation.passwordRequired") })}
          error={Boolean(errors.password)}
          helperText={errors.password?.message}
        />
        {error && <Alert severity="error">{error}</Alert>}
        <Button type="submit" variant="contained" size="large" disabled={busy}>
          {isSubmitting ? t("auth.loggingIn") : t("auth.logIn")}
        </Button>
      </Stack>
      <GoogleSignIn onBusyChange={setGoogleBusy} />
    </AuthLayout>
  );
}
