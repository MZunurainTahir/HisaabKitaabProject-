import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { api, getToken, onUnauthorized, setToken } from './api.js';

const AuthContext = createContext(null);
export const useAuth = () => useContext(AuthContext);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [ready, setReady] = useState(!getToken()); // if there is a stored token we first verify it
  const [authError, setAuthError] = useState('');

  const logout = useCallback(() => { setToken(null); setUser(null); }, []);

  const verify = useCallback(() => {
    if (!getToken()) return;
    setAuthError('');
    setReady(false);
    api('/auth/me')
      .then(r => setUser(r.user))
      .catch(err => {
        // Only an expired/invalid token logs the user out; a network problem keeps the token and offers Retry.
        if (err.status === 401) setToken(null);
        else setAuthError(err.message);
      })
      .finally(() => setReady(true));
  }, []);

  useEffect(() => { onUnauthorized(logout); verify(); }, [logout, verify]);

  const value = useMemo(() => ({
    user, ready, logout, authError, retry: verify,
    async login(username, password) {
      const r = await api('/auth/login', { method: 'POST', body: { username, password } });
      setToken(r.token); setUser(r.user);
    },
    async register(username, displayName, password) {
      const r = await api('/auth/register', { method: 'POST', body: { username, displayName, password } });
      setToken(r.token); setUser(r.user);
    }
  }), [user, ready, logout, authError, verify]);

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
