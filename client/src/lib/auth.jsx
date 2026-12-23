import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { api, setApiListeners, setCsrfToken } from './api.js';

const AuthContext = createContext(null);
export const useAuth = () => useContext(AuthContext);
export const homeFor = (user) => (user.role === 'caseworker' ? '/cases' : '/applications');

export function AuthProvider({ children }) {
  const [state, setState] = useState({ loading: true, user: null, idleMinutes: 15, ended: false });
  const [lastActivity, setLastActivity] = useState(() => Date.now());

  const start = useCallback((session) => {
    setCsrfToken(session.csrfToken);
    setLastActivity(Date.now());
    setState({ loading: false, user: session.user, idleMinutes: session.idleMinutes, ended: false });
  }, []);

  const end = useCallback((ended) => {
    setCsrfToken(null);
    setState((s) => ({ ...s, loading: false, user: null, ended }));
  }, []);

  useEffect(() => {
    setApiListeners({ onSignedOut: () => end(true), onActivity: () => setLastActivity(Date.now()) });
    api.get('/auth/me').then(start, () => end(false));
  }, [start, end]);

  const value = useMemo(() => ({
    ...state,
    lastActivity,
    signIn: async (input) => start(await api.post('/auth/login', input)),
    register: async (input) => start(await api.post('/auth/register', input)),
    stayActive: () => api.get('/auth/me').catch(() => end(true)),
    signOut: async (ended = false) => {
      try { await api.post('/auth/logout'); } catch { /* the session may already be gone */ }
      end(ended);
    },
  }), [state, lastActivity, start, end]);

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
