let csrfToken = null;
let onSignedOut = () => {};
let onActivity = () => {};

export const setCsrfToken = (token) => { csrfToken = token; };
export const setApiListeners = (listeners) => {
  onSignedOut = listeners.onSignedOut;
  onActivity = listeners.onActivity;
};

export class ApiError extends Error {
  constructor(status, { message, fields, code } = {}) {
    super(message || 'We could not reach the server. Check your connection and try again.');
    this.status = status;
    this.code = code;
    this.fields = fields || {};
  }
}

async function request(method, path, body) {
  let response;
  try {
    response = await fetch(`/api${path}`, {
      method,
      credentials: 'same-origin',
      headers: {
        ...(body !== undefined && { 'Content-Type': 'application/json' }),
        ...(csrfToken && method !== 'GET' && { 'X-CSRF-Token': csrfToken }),
      },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  } catch {
    throw new ApiError(0);
  }
  const data = response.status === 204 ? null : await response.json().catch(() => null);
  if (response.ok) {
    onActivity(); // the server just reset its idle timer, so reset ours
    return data;
  }
  // A 401 on any path but the auth ones means the session ended while the person was working.
  if (response.status === 401 && !path.startsWith('/auth/')) onSignedOut();
  throw new ApiError(response.status, data?.error);
}

export const api = {
  get: (path) => request('GET', path),
  post: (path, body) => request('POST', path, body),
  put: (path, body) => request('PUT', path, body),
};
