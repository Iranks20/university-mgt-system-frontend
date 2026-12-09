import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  authFetch,
  getAccessToken,
  isTokenFresh,
  refreshAccessToken,
  SESSION_REFRESHED_EVENT,
  tokenExpiresAtMs,
} from '@/lib/session';
import api from '@/lib/api';

function makeToken(expiresInSeconds: number): string {
  const b64 = (value: object) => btoa(JSON.stringify(value)).replace(/=+$/, '');
  const exp = Math.floor(Date.now() / 1000) + expiresInSeconds;
  return `${b64({ alg: 'HS256', typ: 'JWT' })}.${b64({ id: 'u1', exp })}.signature`;
}

function json(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

const refreshedUser = { id: 'u1', email: 'u1@kcu.ac.ug', name: 'User One', role: 'Staff' };

describe('session tokens', () => {
  const fetchMock = vi.fn();

  beforeEach(() => {
    localStorage.clear();
    fetchMock.mockReset();
    vi.stubGlobal('fetch', fetchMock);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('reads the expiry from the token payload', () => {
    const token = makeToken(600);
    const exp = tokenExpiresAtMs(token)!;
    expect(exp).toBeGreaterThan(Date.now() + 590_000);
    expect(tokenExpiresAtMs('not-a-jwt')).toBeNull();
  });

  it('treats a token as stale 30 seconds before it expires', () => {
    expect(isTokenFresh(makeToken(600))).toBe(true);
    expect(isTokenFresh(makeToken(20))).toBe(false);
    expect(isTokenFresh(null)).toBe(false);
    // Unreadable tokens are left for the server to judge.
    expect(isTokenFresh('opaque')).toBe(true);
  });

  it('refreshes with the cookie, stores the new token and user, and announces it', async () => {
    const next = makeToken(900);
    fetchMock.mockResolvedValueOnce(json(200, { data: { token: next, user: refreshedUser, role: 'Staff' } }));
    const listener = vi.fn();
    window.addEventListener(SESSION_REFRESHED_EVENT, listener);

    await expect(refreshAccessToken('old')).resolves.toBe(next);

    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toMatch(/\/auth\/refresh$/);
    expect(init).toMatchObject({ method: 'POST', credentials: 'include' });
    expect(localStorage.getItem('kcu-token')).toBe(next);
    expect(JSON.parse(localStorage.getItem('kcu-user')!)).toMatchObject({ id: 'u1' });
    expect(listener).toHaveBeenCalledTimes(1);
    window.removeEventListener(SESSION_REFRESHED_EVENT, listener);
  });

  it('shares one refresh request between concurrent callers', async () => {
    const next = makeToken(900);
    let resolve!: (r: Response) => void;
    fetchMock.mockReturnValueOnce(new Promise<Response>((r) => (resolve = r)));

    const a = refreshAccessToken('old');
    const b = refreshAccessToken('old');
    resolve(json(200, { data: { token: next, user: refreshedUser } }));

    await expect(Promise.all([a, b])).resolves.toEqual([next, next]);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('uses a fresher token another tab already stored instead of refreshing again', async () => {
    const fromOtherTab = makeToken(900);
    localStorage.setItem('kcu-token', fromOtherTab);
    await expect(refreshAccessToken('the-one-that-failed')).resolves.toBe(fromOtherTab);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('resolves null when the session is over and rejects on server errors', async () => {
    fetchMock.mockResolvedValueOnce(json(401, { code: 'REFRESH_INVALID' }));
    await expect(refreshAccessToken('old')).resolves.toBeNull();

    fetchMock.mockResolvedValueOnce(json(502, {}));
    await expect(refreshAccessToken('old')).rejects.toThrow(/502/);
  });

  it('getAccessToken refreshes a token that is about to expire', async () => {
    localStorage.setItem('kcu-token', makeToken(10));
    const next = makeToken(900);
    fetchMock.mockResolvedValueOnce(json(200, { data: { token: next, user: refreshedUser } }));
    await expect(getAccessToken()).resolves.toBe(next);
  });

  it('getAccessToken keeps the current token when the refresh endpoint is unreachable', async () => {
    const dying = makeToken(10);
    localStorage.setItem('kcu-token', dying);
    fetchMock.mockRejectedValueOnce(new TypeError('Failed to fetch'));
    await expect(getAccessToken()).resolves.toBe(dying);
  });

  it('authFetch retries once with a refreshed token after a 401', async () => {
    const stale = makeToken(600);
    const next = makeToken(900);
    localStorage.setItem('kcu-token', stale);
    fetchMock
      .mockResolvedValueOnce(json(401, { code: 'TOKEN_EXPIRED' }))
      .mockResolvedValueOnce(json(200, { data: { token: next, user: refreshedUser } }))
      .mockResolvedValueOnce(new Response('file-bytes', { status: 200 }));

    const res = await authFetch('/api/v1/reports/1/download');
    expect(res.status).toBe(200);
    expect(fetchMock).toHaveBeenCalledTimes(3);
    const retryHeaders = new Headers(fetchMock.mock.calls[2][1].headers);
    expect(retryHeaders.get('Authorization')).toBe(`Bearer ${next}`);
  });
});

describe('api client and expired sessions', () => {
  const fetchMock = vi.fn();
  const originalLocation = window.location;

  beforeEach(() => {
    localStorage.clear();
    fetchMock.mockReset();
    vi.stubGlobal('fetch', fetchMock);
    Object.defineProperty(window, 'location', {
      configurable: true,
      value: { ...originalLocation, pathname: '/dashboard', href: '/dashboard' },
    });
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    Object.defineProperty(window, 'location', { configurable: true, value: originalLocation });
  });

  it('refreshes and retries a request that failed with 401', async () => {
    localStorage.setItem('kcu-token', makeToken(600));
    const next = makeToken(900);
    fetchMock
      .mockResolvedValueOnce(json(401, { code: 'TOKEN_EXPIRED' }))
      .mockResolvedValueOnce(json(200, { data: { token: next, user: refreshedUser } }))
      .mockResolvedValueOnce(json(200, { data: { ok: true } }));

    await expect(api.get('/students')).resolves.toEqual({ ok: true });
    expect(window.location.href).toBe('/dashboard');
  });

  it('signs out and goes to the login page when the refresh is refused', async () => {
    localStorage.setItem('kcu-token', makeToken(600));
    localStorage.setItem('kcu-user', '{}');
    fetchMock
      .mockResolvedValueOnce(json(401, { code: 'SESSION_REVOKED' }))
      .mockResolvedValueOnce(json(401, { code: 'REFRESH_INVALID' }));

    await expect(api.get('/students')).rejects.toThrow('Unauthorized');
    expect(localStorage.getItem('kcu-token')).toBeNull();
    expect(localStorage.getItem('kcu-user')).toBeNull();
    expect(window.location.href).toBe('/login');
  });

  it('keeps the session when the server cannot be reached during a refresh', async () => {
    localStorage.setItem('kcu-token', makeToken(600));
    fetchMock
      .mockResolvedValueOnce(json(401, { code: 'TOKEN_EXPIRED' }))
      .mockRejectedValueOnce(new TypeError('Failed to fetch'));

    await expect(api.get('/students')).rejects.toThrow(/Could not reach the server/);
    expect(localStorage.getItem('kcu-token')).not.toBeNull();
  });

  it('does not refresh on a wrong password at sign-in and shows the server message', async () => {
    fetchMock.mockResolvedValueOnce(
      json(401, { code: 'INVALID_CREDENTIALS', message: 'Incorrect email, student number or password.' })
    );
    await expect(api.post('/auth/login', { email: 'x@kcu.ac.ug', password: 'nope' })).rejects.toMatchObject({
      code: 'INVALID_CREDENTIALS',
      message: 'Incorrect email, student number or password.',
    });
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const headers = fetchMock.mock.calls[0][1].headers as Record<string, string>;
    expect(headers.Authorization).toBeUndefined();
  });
});
