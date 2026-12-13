export const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:4000/api';
const TOKEN_KEY = 'ops_token';
const REFRESH_KEY = 'ops_refresh';

export class ApiError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.status = status;
  }
}

export function getToken(): string | null {
  if (typeof window === 'undefined') return null;
  return window.localStorage.getItem(TOKEN_KEY);
}

export function setToken(token: string | null) {
  if (typeof window === 'undefined') return;
  if (token) window.localStorage.setItem(TOKEN_KEY, token);
  else window.localStorage.removeItem(TOKEN_KEY);
}

export function getRefreshToken(): string | null {
  if (typeof window === 'undefined') return null;
  return window.localStorage.getItem(REFRESH_KEY);
}

export function setRefreshToken(token: string | null) {
  if (typeof window === 'undefined') return;
  if (token) window.localStorage.setItem(REFRESH_KEY, token);
  else window.localStorage.removeItem(REFRESH_KEY);
}

export function setTokens(accessToken: string | null, refreshToken: string | null) {
  setToken(accessToken);
  setRefreshToken(refreshToken);
}

/** One shared refresh at a time, so parallel 401s do not each rotate the token. */
let refreshing: Promise<boolean> | null = null;

async function refreshAccessToken(): Promise<boolean> {
  const startedWith = getRefreshToken();
  if (!startedWith) return false;
  if (!refreshing) {
    refreshing = (async () => {
      try {
        const res = await fetch(API_URL + '/auth/refresh', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ refreshToken: startedWith }),
          credentials: 'include',
        });
        if (!res.ok) {
          // Another tab may have rotated the token while this request was in flight.
          const now = getRefreshToken();
          return !!now && now !== startedWith;
        }
        const data = await res.json();
        const now = getRefreshToken();
        if (now && now !== startedWith && now !== data.refreshToken) return true;
        setTokens(data.accessToken, data.refreshToken);
        return true;
      } catch {
        return false;
      } finally {
        refreshing = null;
      }
    })();
  }
  return refreshing;
}

/** Builds a query string, skipping empty values. Returns '' when there are none. */
export function qs(params: Record<string, string | number | boolean | undefined | null>): string {
  const entries = Object.entries(params).filter(([, v]) => v !== undefined && v !== null && v !== '' && v !== false);
  if (entries.length === 0) return '';
  return '?' + new URLSearchParams(entries.map(([k, v]) => [k, String(v)])).toString();
}

interface RequestOptions {
  method?: 'GET' | 'POST' | 'PATCH' | 'PUT' | 'DELETE';
  body?: unknown;
  form?: FormData;
}

async function send(path: string, opts: RequestOptions): Promise<Response> {
  const headers: Record<string, string> = {};
  const token = getToken();
  if (token) headers.Authorization = `Bearer ${token}`;
  let body: BodyInit | undefined;
  if (opts.form) {
    body = opts.form;
  } else if (opts.body !== undefined) {
    headers['Content-Type'] = 'application/json';
    body = JSON.stringify(opts.body);
  }
  const method = opts.method ?? (body ? 'POST' : 'GET');
  try {
    return await fetch(API_URL + path, { method, headers, body, cache: 'no-store', credentials: 'include' });
  } catch {
    throw new ApiError('Cannot reach the server. Check that the API is running.', 0);
  }
}

async function request(path: string, opts: RequestOptions): Promise<Response> {
  let res = await send(path, opts);
  // The access token lasts 15 minutes: refresh it silently and retry once.
  const skipsRefresh = path.startsWith('/auth/login') || path.startsWith('/auth/refresh') || path.startsWith('/auth/logout');
  if (res.status === 401 && !skipsRefresh && typeof window !== 'undefined') {
    if (await refreshAccessToken()) {
      res = await send(path, opts);
    } else {
      setTokens(null, null);
      window.dispatchEvent(new Event('ops:unauthorized'));
    }
  }
  if (!res.ok) {
    let message = res.statusText || 'Request failed';
    try {
      const data = await res.json();
      const m = data?.message;
      message = Array.isArray(m) ? m.join(', ') : m || message;
    } catch {
      /* non-JSON error body */
    }
    throw new ApiError(message, res.status);
  }
  return res;
}

/** JSON request helper. Throws ApiError with the server's message on failure. */
export async function api<T = any>(path: string, opts: RequestOptions = {}): Promise<T> {
  const res = await request(path, opts);
  if (res.status === 204) return undefined as T;
  const type = res.headers.get('content-type') || '';
  return (type.includes('application/json') ? res.json() : res.text()) as Promise<T>;
}

/** Fetches a file with the auth header and opens or saves it. Needed because plain links cannot send the token. */
export async function openBlob(path: string, filename?: string, mode: 'open' | 'save' = 'open') {
  const res = await request(path, {});
  const blob = await res.blob();
  const url = URL.createObjectURL(blob);
  if (mode === 'save' || filename) {
    const a = document.createElement('a');
    a.href = url;
    a.download = filename || 'download';
    document.body.appendChild(a);
    a.click();
    a.remove();
  } else {
    window.open(url, '_blank', 'noopener');
  }
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}
