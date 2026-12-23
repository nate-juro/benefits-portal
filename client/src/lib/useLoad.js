import { useCallback, useEffect, useState } from 'react';
import { api } from './api.js';

/** Loads `path` and reloads when it changes. A slow answer for an old path is ignored. */
export function useLoad(path) {
  const [state, setState] = useState({ data: null, error: null, loading: true });
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let current = true;
    setState((s) => ({ ...s, loading: true, error: null }));
    api.get(path).then(
      (data) => current && setState({ data, error: null, loading: false }),
      (error) => current && setState({ data: null, error, loading: false }),
    );
    return () => { current = false; };
  }, [path, attempt]);

  const setData = useCallback((data) => setState({ data, error: null, loading: false }), []);
  const reload = useCallback(() => setAttempt((n) => n + 1), []);
  return { ...state, setData, reload };
}
