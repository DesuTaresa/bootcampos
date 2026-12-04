"use client";

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
} from "react";
import { apiGet, apiPost, ApiClientError } from "@/lib/api";
import { AuthUser, RoleType } from "@/types/api";

interface AuthContextValue {
  user: AuthUser | null;
  isLoading: boolean;
  error: string | null;
  refreshUser: () => Promise<AuthUser | null>;
  logout: () => Promise<void>;
  hasRole: (...roles: RoleType[]) => boolean;
  getDefaultDashboardPath: (targetUser?: AuthUser | null) => string;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

export function getDashboardPathForRoles(roles: RoleType[]): string {
  if (roles.includes("SUPER_ADMIN") || roles.includes("ADMIN")) {
    return "/admin";
  }
  if (roles.includes("TRAINER")) {
    return "/trainer";
  }
  if (roles.includes("STUDENT")) {
    return "/student";
  }
  return "/";
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const refreshUser = useCallback(async (): Promise<AuthUser | null> => {
    setIsLoading(true);
    setError(null);
    try {
      const res = await apiGet<{ user: AuthUser }>("/api/auth/me");
      setUser(res.data.user);
      return res.data.user;
    } catch (err) {
      if (err instanceof ApiClientError && err.status === 401) {
        setUser(null);
        return null;
      }
      setUser(null);
      if (err instanceof Error) {
        setError(err.message);
      }
      return null;
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    void refreshUser();
  }, [refreshUser]);

  const logout = useCallback(async () => {
    try {
      await apiPost("/api/auth/logout");
    } finally {
      setUser(null);
    }
  }, []);

  const hasRole = useCallback(
    (...roles: RoleType[]) => {
      if (!user) return false;
      if (user.roles.includes("SUPER_ADMIN")) return true;
      return roles.some((r) => user.roles.includes(r));
    },
    [user]
  );

  const getDefaultDashboardPath = useCallback(
    (targetUser?: AuthUser | null) => {
      const u = targetUser ?? user;
      if (!u) return "/login";
      return getDashboardPathForRoles(u.roles);
    },
    [user]
  );

  return (
    <AuthContext.Provider
      value={{
        user,
        isLoading,
        error,
        refreshUser,
        logout,
        hasRole,
        getDefaultDashboardPath,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error("useAuth must be used within an AuthProvider");
  }
  return ctx;
}
