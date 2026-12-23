import { render } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import App from '../src/App.jsx';
import { AuthProvider } from '../src/lib/auth.jsx';

export const users = {
  applicant: { id: 'u1', fullName: 'Alex Rivera', role: 'applicant' },
  caseworker: { id: 'u2', fullName: 'Dana Whitfield', role: 'caseworker' },
};

/** Answers fetch() from a map such as { 'GET /cases': data }. A value can be [status, data]. */
export function mockApi(routes) {
  const calls = [];
  globalThis.fetch = jest.fn(async (url, { method, body, headers }) => {
    const path = url.replace('/api', '').split('?')[0];
    calls.push({ method, path, body: body && JSON.parse(body), headers });
    const answer = routes[`${method} ${path}`];
    const [status, data] = Array.isArray(answer) ? answer
      : answer === undefined ? [404, { error: { message: 'Not mocked' } }] : [200, answer];
    return { ok: status < 400, status, json: async () => data };
  });
  return calls;
}

export const session = (role, idleMinutes = 15) => ({ user: users[role], csrfToken: 'csrf-123', idleMinutes });

export const openApp = (path) => render(
  <MemoryRouter initialEntries={[path]}><AuthProvider><App /></AuthProvider></MemoryRouter>);
