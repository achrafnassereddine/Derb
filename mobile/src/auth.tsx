import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { api, ApiError, clearStoredToken, getStoredToken, setStoredToken } from './api';
import type { User } from './types';

interface AuthContextValue {
  user: User | null;
  isLoading: boolean;
  login: (email: string, password: string) => Promise<void>;
  register: (name: string, email: string, password: string, consent: boolean) => Promise<void>;
  logout: () => Promise<void>;
  deleteAccount: () => Promise<void>;
  refreshUser: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  const refreshUser = useCallback(async () => {
    const token = await getStoredToken();
    if (!token) {
      setUser(null);
      setIsLoading(false);
      return;
    }
    try {
      const current = await api.me();
      setUser(current);
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        await clearStoredToken();
      }
      setUser(null);
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    void refreshUser();
  }, [refreshUser]);

  const login = useCallback(async (email: string, password: string) => {
    const result = await api.login({ email: email.trim().toLowerCase(), password });
    await setStoredToken(result.token);
    setUser(result.user);
  }, []);

  const register = useCallback(
    async (name: string, email: string, password: string, consent: boolean) => {
      const result = await api.register({
        name: name.trim(),
        email: email.trim().toLowerCase(),
        password,
        consent,
      });
      await setStoredToken(result.token);
      setUser(result.user);
    },
    []
  );

  const logout = useCallback(async () => {
    try {
      await api.logout();
    } catch {
      // Proceed with local token cleanup even if the server is unreachable.
    } finally {
      await clearStoredToken();
      setUser(null);
    }
  }, []);

  const deleteAccount = useCallback(async () => {
    await api.deleteAccount();
    await clearStoredToken();
    setUser(null);
  }, []);

  return (
    <AuthContext.Provider
      value={{ user, isLoading, login, register, logout, deleteAccount, refreshUser }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used within AuthProvider');
  }
  return ctx;
}