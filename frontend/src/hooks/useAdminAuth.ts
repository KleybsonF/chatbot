import { useCallback, useEffect, useState } from 'react';
import { api, getStoredAdminToken, setStoredAdminToken } from '../services/api';

export interface AdminSessionUser {
  sub?: string;
  id?: string;
  email: string;
  name: string;
  role: 'admin';
}

export function useAdminAuth() {
  const [user, setUser] = useState<AdminSessionUser | null>(null);
  const [isChecking, setIsChecking] = useState(true);

  useEffect(() => {
    const token = getStoredAdminToken();
    if (!token) {
      setIsChecking(false);
      return;
    }

    api
      .me()
      .then((res) => setUser(res.user))
      .catch(() => {
        setStoredAdminToken(null);
        setUser(null);
      })
      .finally(() => setIsChecking(false));
  }, []);

  const login = useCallback(async (email: string, password: string) => {
    const res = await api.login(email, password);
    setStoredAdminToken(res.token);
    setUser(res.user);
    return res.user;
  }, []);

  const logout = useCallback(() => {
    setStoredAdminToken(null);
    setUser(null);
  }, []);

  return { user, isChecking, isAuthenticated: Boolean(user), login, logout };
}
