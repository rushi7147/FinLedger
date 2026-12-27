import { createContext, useContext, useState, useEffect, useCallback } from 'react';
import api from '../services/api';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);

  const applyTheme = useCallback((theme) => {
    if (theme === 'dark') {
      document.documentElement.classList.add('dark');
    } else {
      document.documentElement.classList.remove('dark');
    }
  }, []);

  const loadUser = useCallback(async () => {
    const token = localStorage.getItem('finledger_token');
    if (!token) {
      setLoading(false);
      applyTheme('light');
      return;
    }
    try {
      const { data } = await api.get('/auth/me');
      setUser(data.user);
      applyTheme(data.user.theme || 'light');
    } catch {
      localStorage.removeItem('finledger_token');
      setUser(null);
      applyTheme('light');
    } finally {
      setLoading(false);
    }
  }, [applyTheme]);

  useEffect(() => {
    loadUser();
  }, [loadUser]);

  const login = async (email, password) => {
    const { data } = await api.post('/auth/login', { email, password });
    localStorage.setItem('finledger_token', data.token);
    setUser(data.user);
    applyTheme(data.user.theme || 'light');
    return data.user;
  };

  const register = async (name, email, password) => {
    const { data } = await api.post('/auth/register', { name, email, password });
    localStorage.setItem('finledger_token', data.token);
    setUser(data.user);
    applyTheme(data.user.theme || 'light');
    return data.user;
  };

  const logout = async () => {
    try {
      await api.post('/auth/logout');
    } catch {
      // ignore
    }
    localStorage.removeItem('finledger_token');
    setUser(null);
    applyTheme('light');
  };

  const updateUser = (updated) => {
    setUser(updated);
    if (updated?.theme) applyTheme(updated.theme);
  };

  return (
    <AuthContext.Provider value={{ user, loading, login, register, logout, updateUser, refreshUser: loadUser }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
