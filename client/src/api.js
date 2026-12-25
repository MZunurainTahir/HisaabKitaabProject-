/** Fetch wrapper with JWT storage (localStorage or sessionStorage) and unified ApiError parsing. */
const BASE = (import.meta.env.VITE_API_URL || '').replace(/\/$/, '');
const TOKEN_KEY = 'hk_token';

export class ApiError extends Error {
  constructor(message, status = 0, code = 'error', details = null) {
    super(message);
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

let unauthorizedHandler = () => {};
export const onUnauthorized = fn => { unauthorizedHandler = fn; };

export const getToken = () => {
  try {
    return localStorage.getItem(TOKEN_KEY) || sessionStorage.getItem(TOKEN_KEY);
  } catch {
    return null;
  }
};

export const setToken = (t, { remember = true } = {}) => {
  try {
    localStorage.removeItem(TOKEN_KEY);
    sessionStorage.removeItem(TOKEN_KEY);
    if (t) {
      (remember ? localStorage : sessionStorage).setItem(TOKEN_KEY, t);
    }
  } catch {
    /* storage blocked */
  }
};

export async function api(path, { method = 'GET', body, query, isForm = false } = {}) {
  const url = new URL(`${BASE}/api${path}`, window.location.origin);
  Object.entries(query || {}).forEach(([k, v]) => {
    if (v !== '' && v != null) url.searchParams.set(k, v);
  });

  const headers = { Accept: 'application/json' };
  const token = getToken();
  if (token) headers.Authorization = `Bearer ${token}`;
  if (body !== undefined && !isForm) headers['Content-Type'] = 'application/json';

  let res;
  try {
    res = await fetch(url, {
      method,
      headers,
      body: body === undefined ? undefined : (isForm ? body : JSON.stringify(body))
    });
  } catch {
    throw new ApiError('Cannot reach the server. Check your connection and try again.', 0, 'network');
  }

  if (res.status === 204) return null;

  let data = null;
  try {
    data = await res.json();
  } catch {
    /* not JSON */
  }

  if (!res.ok) {
    const message = typeof data?.error === 'string'
      ? data.error
      : data?.error?.message || data?.message || `Request failed (HTTP ${res.status}).`;
    const code = data?.code || data?.error?.code || 'error';
    const details = data?.details || data?.error?.details || null;
    if (res.status === 401 && token && code === 'unauthenticated') unauthorizedHandler();
    throw new ApiError(message, res.status, code, details);
  }
  return data;
}

export function apiBaseUrl() {
  return BASE;
}
