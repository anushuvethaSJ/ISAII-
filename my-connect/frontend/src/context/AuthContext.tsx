"use client";

import React, { createContext, useContext, useState, useEffect } from "react";
import { useRouter, usePathname } from "next/navigation";
import { User, UserRole, LoginCredentials, AuthResponse } from "@/types/auth";
import { ApiClient } from "@/lib/api";

interface AuthContextType {
  user: User | null;
  token: string | null;
  isLoading: boolean;
  isAuthenticated: boolean;
  login: (credentials: LoginCredentials) => Promise<void>;
  logout: () => Promise<void>;
  hasRole: (roles: UserRole | UserRole[]) => boolean;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [token, setToken] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const router = useRouter();
  const pathname = usePathname();

  // Rehydrate session from storage on mount
  useEffect(() => {
    const initializeAuth = async () => {
      try {
        const storedToken = localStorage.getItem("myconnect_token");
        const storedUser = localStorage.getItem("myconnect_user");

        if (storedToken) {
          setToken(storedToken);
          if (storedUser) {
            setUser(JSON.parse(storedUser));
          }

          try {
            const freshUser = await ApiClient.me();
            setUser(freshUser);
            localStorage.setItem("myconnect_user", JSON.stringify(freshUser));
          } catch {
            // Token invalid, expired, or account deactivated -> clear session
            setUser(null);
            setToken(null);
            localStorage.removeItem("myconnect_token");
            localStorage.removeItem("myconnect_user");
          }
        }
      } catch (err) {
        console.error("Auth rehydration error:", err);
      } finally {
        setIsLoading(false);
      }
    };

    initializeAuth();
  }, []);

  const login = async (credentials: LoginCredentials) => {
    setIsLoading(true);
    try {
      const authData: AuthResponse = await ApiClient.login(credentials);

      setToken(authData.token);
      setUser(authData.user);

      localStorage.setItem("myconnect_token", authData.token);
      localStorage.setItem("myconnect_user", JSON.stringify(authData.user));

      // Redirect immediately to respective role dashboard
      router.push(authData.user.dashboard_url);
    } finally {
      setIsLoading(false);
    }
  };

  const logout = async () => {
    setIsLoading(true);
    try {
      await ApiClient.logout();
    } finally {
      setUser(null);
      setToken(null);
      localStorage.removeItem("myconnect_token");
      localStorage.removeItem("myconnect_user");
      setIsLoading(false);
      router.push("/login");
    }
  };

  const hasRole = (roles: UserRole | UserRole[]): boolean => {
    if (!user) return false;
    const allowed = Array.isArray(roles) ? roles : [roles];
    return allowed.includes(user.role);
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        token,
        isLoading,
        isAuthenticated: !!user && !!token,
        login,
        logout,
        hasRole,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextType {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error("useAuth must be used within an AuthProvider");
  }
  return context;
}
