import { useEffect } from "react";
import { Alert, Button, Dialog, DialogActions, DialogContent, DialogTitle, Stack, TextField, Typography } from "@mui/material";
import { Controller, useForm, useWatch } from "react-hook-form";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "react-toastify";
import { useTranslation } from "react-i18next";
import { getErrorMessage } from "../api/client";
import { usersApi, type UpdateProfileInput } from "../api/endpoints";
import { useAuth, useCurrentUser } from "../auth/AuthContext";
import { queryKeys } from "../hooks/queryKeys";
import { AvatarPicker } from "./AvatarPicker";
import { PasswordField } from "./PasswordField";

interface FormValues {
  username: string;
  profilePhoto: string;
  currentPassword: string;
  newPassword: string;
}

export function ProfileDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { t } = useTranslation();
  const me = useCurrentUser();
  const { setUser } = useAuth();
  const queryClient = useQueryClient();

  const { control, register, handleSubmit, reset, formState: { errors, isDirty } } = useForm<FormValues>();
  const username = useWatch({ control, name: "username" }) ?? "";
  const newPassword = useWatch({ control, name: "newPassword" });

  useEffect(() => {
    if (open) reset({ username: me.username, profilePhoto: me.profilePhoto, currentPassword: "", newPassword: "" });
  }, [open, me, reset]);

  const mutation = useMutation({
    mutationFn: (input: UpdateProfileInput) => usersApi.updateMe(input),
    onSuccess: (user) => {
      setUser(user);
      queryClient.setQueryData(queryKeys.user(user._id), user);
      toast.success(t("profile.updated"));
      onClose();
    },
  });

  const onSubmit = (values: FormValues) => {
    const input: UpdateProfileInput = {};
    if (values.username.trim() !== me.username) input.username = values.username.trim();
    if (values.profilePhoto !== me.profilePhoto) input.profilePhoto = values.profilePhoto;
    if (values.newPassword) {
      input.currentPassword = values.currentPassword;
      input.newPassword = values.newPassword;
    }
    if (Object.keys(input).length === 0) return onClose();
    mutation.mutate(input);
  };

  return (
    <Dialog open={open} onClose={mutation.isPending ? undefined : onClose} maxWidth="xs" fullWidth>
      <form onSubmit={handleSubmit(onSubmit)} noValidate>
        <DialogTitle>{t("profile.title")}</DialogTitle>
        <DialogContent>
          <Stack spacing={2} sx={{ pt: 1 }}>
            <Controller
              name="profilePhoto"
              control={control}
              render={({ field }) => <AvatarPicker name={username} value={field.value} onChange={field.onChange} />}
            />
            <Typography variant="body2" color="text.secondary" textAlign="center">
              {me.email}
            </Typography>
            <TextField
              label={t("fields.username")}
              {...register("username", { required: t("validation.usernameRequired"), validate: (v) => v.trim().length >= 2 || t("validation.minChars", { count: 2 }) })}
              error={Boolean(errors.username)}
              helperText={errors.username?.message}
            />
            {me.isGoogle ? (
              <Typography variant="body2" color="text.secondary">
                {t("profile.googleManaged")}
              </Typography>
            ) : (
              <>
                <Typography variant="subtitle2" sx={{ pt: 1 }}>{t("profile.changePassword")}</Typography>
                <PasswordField
                  label={t("fields.currentPassword")}
                  autoComplete="current-password"
                  {...register("currentPassword", { validate: (v) => !newPassword || Boolean(v) || t("validation.currentPasswordRequired") })}
                  error={Boolean(errors.currentPassword)}
                  helperText={errors.currentPassword?.message}
                />
                <PasswordField
                  label={t("fields.newPassword")}
                  autoComplete="new-password"
                  {...register("newPassword", { validate: (v) => !v || v.length >= 6 || t("validation.minChars", { count: 6 }) })}
                  error={Boolean(errors.newPassword)}
                  helperText={errors.newPassword?.message}
                />
              </>
            )}
            {mutation.isError && <Alert severity="error">{getErrorMessage(mutation.error)}</Alert>}
          </Stack>
        </DialogContent>
        <DialogActions sx={{ px: 3, pb: 2 }}>
          <Button onClick={onClose} color="inherit" disabled={mutation.isPending}>{t("common.cancel")}</Button>
          <Button type="submit" variant="contained" disabled={mutation.isPending || !isDirty}>
            {mutation.isPending ? t("common.saving") : t("common.save")}
          </Button>
        </DialogActions>
      </form>
    </Dialog>
  );
}
