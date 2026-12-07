import { useState } from "react";
import { Alert, Button, Link, Stack, TextField } from "@mui/material";
import { Link as RouterLink } from "react-router-dom";
import { Controller, useForm, useWatch } from "react-hook-form";
import { toast } from "react-toastify";
import { useTranslation } from "react-i18next";
import { getErrorMessage } from "../api/client";
import { authApi } from "../api/endpoints";
import { useAuth } from "../auth/AuthContext";
import { AuthLayout } from "../components/AuthLayout";
import { AvatarPicker } from "../components/AvatarPicker";
import { GoogleSignIn } from "../components/GoogleSignIn";
import { PasswordField } from "../components/PasswordField";
import { EMAIL_PATTERN } from "../utils/validation";

interface FormValues {
  username: string;
  email: string;
  password: string;
  profilePhoto: string;
}

export default function RegisterPage() {
  const { t } = useTranslation();
  const { signIn } = useAuth();
  const [error, setError] = useState<string | null>(null);
  const [googleBusy, setGoogleBusy] = useState(false);
  const { control, register, handleSubmit, formState: { errors, isSubmitting } } = useForm<FormValues>({
    defaultValues: { username: "", email: "", password: "", profilePhoto: "" },
  });
  const username = useWatch({ control, name: "username" });

  const onSubmit = async (values: FormValues) => {
    setError(null);
    try {
      const response = await authApi.register({
        username: values.username.trim(),
        email: values.email.trim(),
        password: values.password,
        profilePhoto: values.profilePhoto || undefined,
      });
      toast.success(t("auth.accountReady"));
      signIn(response);
    } catch (e) {
      setError(getErrorMessage(e));
    }
  };

  const busy = isSubmitting || googleBusy;

  return (
    <AuthLayout
      title={t("auth.registerTitle")}
      subtitle={t("auth.registerSubtitle")}
      footer={<>{t("auth.haveAccount")} <Link component={RouterLink} to="/login">{t("auth.logIn")}</Link></>}
    >
      <Stack component="form" spacing={2} onSubmit={handleSubmit(onSubmit)} noValidate>
        <Controller
          name="profilePhoto"
          control={control}
          render={({ field }) => <AvatarPicker name={username} value={field.value} onChange={field.onChange} />}
        />
        <TextField
          label={t("fields.username")}
          autoComplete="nickname"
          {...register("username", { required: t("validation.usernameRequired"), validate: (v) => v.trim().length >= 2 || t("validation.minChars", { count: 2 }) })}
          error={Boolean(errors.username)}
          helperText={errors.username?.message}
        />
        <TextField
          label={t("fields.email")}
          type="email"
          autoComplete="email"
          {...register("email", { required: t("validation.emailRequired"), pattern: { value: EMAIL_PATTERN, message: t("validation.emailInvalid") } })}
          error={Boolean(errors.email)}
          helperText={errors.email?.message}
        />
        <PasswordField
          label={t("fields.password")}
          autoComplete="new-password"
          {...register("password", { required: t("validation.passwordRequired"), minLength: { value: 6, message: t("validation.minChars", { count: 6 }) } })}
          error={Boolean(errors.password)}
          helperText={errors.password?.message}
        />
        {error && <Alert severity="error">{error}</Alert>}
        <Button type="submit" variant="contained" size="large" disabled={busy}>
          {isSubmitting ? t("auth.creatingAccount") : t("auth.createAccount")}
        </Button>
      </Stack>
      <GoogleSignIn onBusyChange={setGoogleBusy} />
    </AuthLayout>
  );
}
