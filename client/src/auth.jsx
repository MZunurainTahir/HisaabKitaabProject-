import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { api, getToken, onUnauthorized, setToken } from './api.js';

const AuthContext = createContext(null);
export const useAuth = () => useContext(AuthContext);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [ready, setReady] = useState(!getToken());
  const [authError, setAuthError] = useState('');
  const [theme, setThemeState] = useState(() => {
    try { return localStorage.getItem('hk_theme') || 'light'; } catch { return 'light'; }
  });

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    try { localStorage.setItem('hk_theme', theme); } catch { /* ignore */ }
  }, [theme]);

  const setTheme = useCallback(next => {
    setThemeState(next);
    if (getToken()) {
      api('/auth/profile', { method: 'PATCH', body: { theme: next } }).catch(() => {});
    }
  }, []);

  const logout = useCallback(() => {
    setToken(null);
    setUser(null);
  }, []);

  const verify = useCallback(() => {
    if (!getToken()) {
      setReady(true);
      return;
    }
    setAuthError('');
    setReady(false);
    api('/auth/me')
      .then(r => {
        setUser(r.user);
        if (r.user?.theme) setThemeState(r.user.theme);
      })
      .catch(err => {
        if (err.status === 401) setToken(null);
        else setAuthError(err.message);
      })
      .finally(() => setReady(true));
  }, []);

  useEffect(() => {
    onUnauthorized(logout);
    verify();
  }, [logout, verify]);

  const value = useMemo(() => ({
    user,
    ready,
    logout,
    authError,
    retry: verify,
    theme,
    setTheme,
    setUser,
    async login(payload) {
      const r = await api('/auth/login', { method: 'POST', body: payload });
      setToken(r.token, { remember: !!payload.rememberMe });
      setUser(r.user);
      if (r.user?.theme) setThemeState(r.user.theme);
      return r.user;
    },
    async register(payload) {
      const r = await api('/auth/register', { method: 'POST', body: payload });
      setToken(r.token, { remember: true });
      setUser(r.user);
      return r.user;
    }
  }), [user, ready, logout, authError, verify, theme, setTheme]);

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
