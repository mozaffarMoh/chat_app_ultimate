import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { onUnauthorized } from "../api/client";
import { authApi } from "../api/endpoints";
import type { AuthResponse, User } from "../types";
import { tokenStorage } from "./tokenStorage";

type AuthStatus = "loading" | "authenticated" | "guest";

interface AuthContextValue {
  status: AuthStatus;
  user: User | null;
  token: string | null;
  signIn: (response: AuthResponse) => void;
  signOut: (options?: { callServer?: boolean }) => Promise<void>;
  setUser: (user: User) => void;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const queryClient = useQueryClient();
  const [token, setToken] = useState<string | null>(() => tokenStorage.get());
  const [user, setUser] = useState<User | null>(null);
  const [status, setStatus] = useState<AuthStatus>(() => (tokenStorage.get() ? "loading" : "guest"));

  const clearSession = useCallback(() => {
    tokenStorage.clear();
    setToken(null);
    setUser(null);
    setStatus("guest");
    queryClient.clear();
  }, [queryClient]);

  // Validate a stored token once on startup.
  useEffect(() => {
    if (!token || user) return;
    let cancelled = false;
    authApi
      .me()
      .then((me) => {
        if (cancelled) return;
        setUser(me);
        setStatus("authenticated");
      })
      .catch(() => {
        if (!cancelled) clearSession();
      });
    return () => {
      cancelled = true;
    };
  }, [token, user, clearSession]);

  useEffect(() => onUnauthorized(clearSession), [clearSession]);

  const signIn = useCallback((response: AuthResponse) => {
    tokenStorage.set(response.token);
    setToken(response.token);
    setUser(response.user);
    setStatus("authenticated");
  }, []);

  const signOut = useCallback(
    async ({ callServer = true } = {}) => {
      if (callServer) {
        try {
          await authApi.logout();
        } catch {
          // The local session is cleared regardless.
        }
      }
      clearSession();
    },
    [clearSession],
  );

  const value = useMemo(
    () => ({ status, user, token, signIn, signOut, setUser }),
    [status, user, token, signIn, signOut],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) throw new Error("useAuth must be used inside <AuthProvider>");
  return context;
}

/** For components that only render when signed in. */
export function useCurrentUser(): User {
  const { user } = useAuth();
  if (!user) throw new Error("useCurrentUser used without an authenticated user");
  return user;
}
