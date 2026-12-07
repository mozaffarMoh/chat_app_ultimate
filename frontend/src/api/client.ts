import axios, { AxiosError } from "axios";
import { API_URL } from "../config";
import { tokenStorage } from "../auth/tokenStorage";
import i18n from "../i18n";

export const api = axios.create({
  baseURL: API_URL,
  headers: { "Content-Type": "application/json" },
});

api.interceptors.request.use((config) => {
  const token = tokenStorage.get();
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});

type UnauthorizedListener = () => void;
const unauthorizedListeners = new Set<UnauthorizedListener>();

/** Subscribe to "session is no longer valid" (401 from an authenticated request). */
export function onUnauthorized(listener: UnauthorizedListener) {
  unauthorizedListeners.add(listener);
  return () => {
    unauthorizedListeners.delete(listener);
  };
}

api.interceptors.response.use(
  (response) => response,
  (error: AxiosError) => {
    const hadToken = Boolean(error.config?.headers?.Authorization);
    if (error.response?.status === 401 && hadToken) {
      unauthorizedListeners.forEach((listener) => listener());
    }
    return Promise.reject(error);
  },
);

/** Turn any thrown value into a message that is safe to show to the user. */
export function getErrorMessage(error: unknown, fallback = i18n.t("errors.generic")): string {
  if (axios.isAxiosError(error)) {
    if (!error.response) return i18n.t("errors.network");
    const data = error.response.data as { message?: unknown } | string | undefined;
    if (typeof data === "string" && data) return data;
    if (data && typeof data === "object" && typeof data.message === "string") return data.message;
    if (error.response.status === 413) return i18n.t("errors.tooLarge");
    if (error.response.status >= 500) return i18n.t("errors.server");
  }
  if (error instanceof Error && error.message) return error.message;
  return fallback;
}
