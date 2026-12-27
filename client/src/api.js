/** Small fetch wrapper: adds the JWT, parses JSON, and turns failures into ApiError. */
const BASE = import.meta.env.VITE_API_URL || '';
const TOKEN_KEY = 'hk_token';

export class ApiError extends Error {
  constructor(message, status = 0, code = 'error') {
    super(message);
    this.status = status;
    this.code = code;
  }
}

let unauthorizedHandler = () => {};
export const onUnauthorized = fn => { unauthorizedHandler = fn; };
export const getToken = () => { try { return localStorage.getItem(TOKEN_KEY); } catch { return null; } };
export const setToken = t => { try { t ? localStorage.setItem(TOKEN_KEY, t) : localStorage.removeItem(TOKEN_KEY); } catch { /* storage blocked */ } };

export async function api(path, { method = 'GET', body, query } = {}) {
  const url = new URL(`${BASE}/api${path}`, window.location.origin);
  Object.entries(query || {}).forEach(([k, v]) => { if (v !== '' && v != null) url.searchParams.set(k, v); });
  const headers = { Accept: 'application/json' };
  const token = getToken();
  if (token) headers.Authorization = `Bearer ${token}`;
  if (body !== undefined) headers['Content-Type'] = 'application/json';

  let res;
  try {
    res = await fetch(url, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) });
  } catch {
    throw new ApiError('Cannot reach the server. Check your connection and try again.', 0, 'network');
  }
  if (res.status === 204) return null;
  let data = null;
  try { data = await res.json(); } catch { /* not JSON */ }
  if (!res.ok) {
    const err = data?.error;
    if (res.status === 401 && token && err?.code === 'unauthenticated') unauthorizedHandler();
    throw new ApiError(err?.message || `Request failed (HTTP ${res.status}).`, res.status, err?.code);
  }
  return data;
}
