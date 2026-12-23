import React, { createContext, useContext, useEffect, useState } from 'react';
import {
  api,
  getStoredToken,
  setSessionExpiredHandler,
  setStoredSession,
} from '../api/client';
import { UserProfile } from '../types/models';

interface AuthContextValue {
  user: UserProfile | null;
  initializing: boolean;
  login: (email: string, password: string) => Promise<void>;
  logout: () => void;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<UserProfile | null>(null);
  const [initializing, setInitializing] = useState(true);

  useEffect(() => {
    setSessionExpiredHandler(() => {
      setUser(null);
    });
    return () => setSessionExpiredHandler(null);
  }, []);

  useEffect(() => {
    const token = getStoredToken();
    if (!token) {
      setInitializing(false);
      return;
    }
    api
      .me()
      .then((res) => setUser(res.data))
      .catch(() => {
        setStoredSession(null);
        setUser(null);
      })
      .finally(() => setInitializing(false));
  }, []);

  const login = async (email: string, password: string) => {
    const res = await api.login(email.trim(), password);
    setStoredSession(res.data.access_token, res.data.refresh_token);
    setUser(res.data.user);
  };

  const logout = () => {
    setStoredSession(null);
    setUser(null);
  };

  return (
    <AuthContext.Provider value={{ user, initializing, login, logout }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth harus digunakan di dalam AuthProvider.');
  return ctx;
}
