'use client';

import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { api } from './api';
import { PublicUser } from './types';

const TOKEN_KEY = 'krikbuzz_auth_token';
const USER_KEY = 'krikbuzz_auth_user';

interface AuthContextValue {
  user: PublicUser | null;
  token: string | null;
  loading: boolean;
  login: (email: string, password: string, remember?: boolean) => Promise<PublicUser>;
  signup: (name: string, email: string, password: string) => Promise<PublicUser>;
  updateUser: (nextUser: PublicUser) => void;
  logout: () => void;
}

const AuthContext = createContext<AuthContextValue | null>(null);

function readStored() {
  const localToken = localStorage.getItem(TOKEN_KEY);
  const localUser = localStorage.getItem(USER_KEY);
  if (localToken && localUser) {
    return { token: localToken, user: JSON.parse(localUser) as PublicUser, store: localStorage };
  }
  const sessToken = sessionStorage.getItem(TOKEN_KEY);
  const sessUser = sessionStorage.getItem(USER_KEY);
  if (sessToken && sessUser) {
    return { token: sessToken, user: JSON.parse(sessUser) as PublicUser, store: sessionStorage };
  }
  return null;
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<PublicUser | null>(null);
  const [token, setToken] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    try {
      const saved = readStored();
      if (saved) {
        setToken(saved.token);
        setUser(saved.user);
        api
          .me(saved.token)
          .then((res) => {
            setUser(res.user);
            saved.store.setItem(USER_KEY, JSON.stringify(res.user));
          })
          .catch(() => {
            setToken(null);
            setUser(null);
            localStorage.removeItem(TOKEN_KEY);
            localStorage.removeItem(USER_KEY);
            sessionStorage.removeItem(TOKEN_KEY);
            sessionStorage.removeItem(USER_KEY);
          })
          .finally(() => setLoading(false));
        return;
      }
    } catch {
      // Ignore storage errors
    }
    setLoading(false);
  }, []);

  const persist = useCallback((nextToken: string, nextUser: PublicUser, remember = true) => {
    setToken(nextToken);
    setUser(nextUser);
    try {
      localStorage.removeItem(TOKEN_KEY);
      localStorage.removeItem(USER_KEY);
      sessionStorage.removeItem(TOKEN_KEY);
      sessionStorage.removeItem(USER_KEY);
      const target = remember ? localStorage : sessionStorage;
      target.setItem(TOKEN_KEY, nextToken);
      target.setItem(USER_KEY, JSON.stringify(nextUser));
    } catch {
      // Ignore storage errors
    }
  }, []);

  const login = useCallback(
    async (email: string, password: string, remember = true) => {
      const res = await api.login({ email, password });
      persist(res.token, res.user, remember);
      return res.user;
    },
    [persist]
  );

  const signup = useCallback(
    async (name: string, email: string, password: string) => {
      const res = await api.signup({ name, email, password });
      persist(res.token, res.user, true);
      return res.user;
    },
    [persist]
  );

  const updateUser = useCallback((nextUser: PublicUser) => {
    setUser(nextUser);
    try {
      if (localStorage.getItem(TOKEN_KEY)) {
        localStorage.setItem(USER_KEY, JSON.stringify(nextUser));
      } else if (sessionStorage.getItem(TOKEN_KEY)) {
        sessionStorage.setItem(USER_KEY, JSON.stringify(nextUser));
      }
    } catch {
      // Ignore
    }
  }, []);

  const logout = useCallback(() => {
    setToken(null);
    setUser(null);
    try {
      localStorage.removeItem(TOKEN_KEY);
      localStorage.removeItem(USER_KEY);
      sessionStorage.removeItem(TOKEN_KEY);
      sessionStorage.removeItem(USER_KEY);
    } catch {
      // Ignore
    }
  }, []);

  return (
    <AuthContext.Provider value={{ user, token, loading, login, signup, updateUser, logout }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
