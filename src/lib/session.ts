/**
 * Session tokens.
 *
 * The access token is short-lived (15 minutes by default) and kept in localStorage so every request can
 * send it as `Authorization: Bearer`. The refresh token lives in an httpOnly cookie that scripts cannot
 * read; `POST /auth/refresh` exchanges it for a new access token. Every authenticated request goes
 * through `getAccessToken()` (refreshes shortly before expiry) and retries once after a 401.
 */

export const API_BASE_URL = (import.meta.env.VITE_API_BASE_URL || '/api/v1').replace(/\/$/, '');

export const TOKEN_KEY = 'kcu-token';
const USER_KEY = 'kcu-user';
const ROLE_KEY = 'kcu-role';
const AUTHENTICATED_KEY = 'kcu-authenticated';

/** Fired on window after a refresh, with `{ token, user }` as detail, so the auth context can update. */
export const SESSION_REFRESHED_EVENT = 'kcu:session-refreshed';

/** Refresh this long before the access token expires, so a request never leaves with a dying token. */
const EXPIRY_MARGIN_MS = 30_000;

export function getStoredToken(): string | null {
  if (typeof window === 'undefined') return null;
  return localStorage.getItem(TOKEN_KEY);
}

export function clearStoredSession(): void {
  if (typeof window === 'undefined') return;
  localStorage.removeItem(TOKEN_KEY);
  localStorage.removeItem(USER_KEY);
  localStorage.removeItem(ROLE_KEY);
  localStorage.removeItem(AUTHENTICATED_KEY);
}

export function redirectToLogin(): void {
  if (typeof window === 'undefined') return;
  clearStoredSession();
  if (window.location.pathname !== '/login') window.location.href = '/login';
}

/** The token's `exp` in milliseconds, or null when it cannot be read (then the server decides). */
export function tokenExpiresAtMs(token: string): number | null {
  try {
    const payload = token.split('.')[1];
    if (!payload) return null;
    const json = atob(payload.replace(/-/g, '+').replace(/_/g, '/'));
    const exp = (JSON.parse(json) as { exp?: unknown }).exp;
    return typeof exp === 'number' ? exp * 1000 : null;
  } catch {
    return null;
  }
}

export function isTokenFresh(token: string | null, now = Date.now()): token is string {
  if (!token) return false;
  const exp = tokenExpiresAtMs(token);
  return exp === null || exp - now > EXPIRY_MARGIN_MS;
}

let inflight: Promise<string | null> | null = null;

/**
 * Get a new access token with the refresh cookie. Resolves null when the session is over (sign in again);
 * rejects on network or server errors, which should not sign the user out.
 *
 * Concurrent callers share one request. `staleToken` is the token that just failed: if another tab has
 * already stored a newer one (tabs share localStorage), that one is used without a round trip.
 */
export function refreshAccessToken(staleToken?: string | null): Promise<string | null> {
  const current = getStoredToken();
  if (current && current !== staleToken && isTokenFresh(current)) {
    return Promise.resolve(current);
  }
  if (inflight) return inflight;

  inflight = (async () => {
    const response = await fetch(`${API_BASE_URL}/auth/refresh`, {
      method: 'POST',
      credentials: 'include',
    });
    if (response.status === 401 || response.status === 403 || response.status === 404) {
      return null;
    }
    if (!response.ok) {
      throw new Error(`Session refresh failed (${response.status})`);
    }
    const body = await response.json();
    const data = body?.data ?? body;
    const token: string | undefined = data?.token;
    if (!token) return null;
    localStorage.setItem(TOKEN_KEY, token);
    if (data.user) {
      localStorage.setItem(USER_KEY, JSON.stringify(data.user));
      localStorage.setItem(ROLE_KEY, data.user.role ?? data.role ?? '');
    }
    window.dispatchEvent(new CustomEvent(SESSION_REFRESHED_EVENT, { detail: { token, user: data.user } }));
    return token;
  })().finally(() => {
    inflight = null;
  });

  return inflight;
}

/** The access token to send now, refreshed first when it is about to expire. */
export async function getAccessToken(): Promise<string | null> {
  const token = getStoredToken();
  if (!token || isTokenFresh(token)) return token;
  try {
    return (await refreshAccessToken(token)) ?? token;
  } catch {
    // Offline or server error: send what we have and let the server answer.
    return token;
  }
}

/**
 * `fetch` for authenticated endpoints that the JSON client does not cover (file downloads, uploads,
 * blobs). Adds the bearer token, refreshes and retries once on 401, and sends the user to sign-in when
 * the session is over.
 */
export async function authFetch(input: string, init: RequestInit = {}): Promise<Response> {
  const send = (token: string | null) => {
    const headers = new Headers(init.headers);
    if (token) headers.set('Authorization', `Bearer ${token}`);
    return fetch(input, { ...init, headers, credentials: 'include' });
  };

  const token = await getAccessToken();
  const response = await send(token);
  if (response.status !== 401 || !token) return response;

  let next: string | null = null;
  try {
    next = await refreshAccessToken(token);
  } catch {
    return response;
  }
  if (!next) {
    redirectToLogin();
    return response;
  }
  return send(next);
}
