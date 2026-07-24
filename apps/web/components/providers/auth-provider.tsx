"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import { api, getErrorMessage, unwrapData } from "@/lib/api";
import {
  clearSession,
  getAccessToken,
  getStoredUser,
  setSession,
} from "@/lib/auth-storage";
import type { AuthTokens, User } from "@/lib/types";

interface AuthContextValue {
  user: User | null;
  token: string | null;
  ready: boolean;
  login: (email: string, password: string) => Promise<User>;
  register: (input: {
    businessName: string;
    firstName: string;
    lastName: string;
    email: string;
    password: string;
  }) => Promise<User>;
  logout: () => void;
  refreshMe: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [token, setToken] = useState<string | null>(null);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    const storedToken = getAccessToken();
    const storedUser = getStoredUser();
    setToken(storedToken);
    setUser(storedUser);
    setReady(true);
  }, []);

  const applySession = useCallback((accessToken: string, nextUser: User) => {
    setSession(accessToken, nextUser);
    setToken(accessToken);
    setUser(nextUser);
  }, []);

  const login = useCallback(
    async (email: string, password: string) => {
      const { data } = await api.post<AuthTokens | { success: true; data: AuthTokens }>(
        "/auth/login",
        { email, password },
      );
      const tokens = unwrapData(data);
      applySession(tokens.accessToken, tokens.user);
      return tokens.user;
    },
    [applySession],
  );

  const register = useCallback(
    async (input: {
      businessName: string;
      firstName: string;
      lastName: string;
      email: string;
      password: string;
    }) => {
      const { data } = await api.post<
        AuthTokens | { success: true; data: AuthTokens }
      >("/auth/register", input);
      const tokens = unwrapData(data);
      applySession(tokens.accessToken, tokens.user);
      return tokens.user;
    },
    [applySession],
  );

  const logout = useCallback(() => {
    clearSession();
    setToken(null);
    setUser(null);
  }, []);

  const refreshMe = useCallback(async () => {
    if (!getAccessToken()) return;
    try {
      const { data } = await api.get<User | { success: true; data: User }>(
        "/auth/me",
      );
      const me = unwrapData(data);
      const currentToken = getAccessToken();
      if (currentToken) {
        applySession(currentToken, me);
      }
    } catch (error) {
      console.warn(getErrorMessage(error));
      logout();
    }
  }, [applySession, logout]);

  const value = useMemo(
    () => ({ user, token, ready, login, register, logout, refreshMe }),
    [user, token, ready, login, register, logout, refreshMe],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used within AuthProvider");
  return ctx;
}
