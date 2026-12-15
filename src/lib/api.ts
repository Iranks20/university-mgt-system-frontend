import { PASSWORD_CHANGE_REQUIRED_EVENT } from './auth-events';
import { API_BASE_URL, getAccessToken, redirectToLogin, refreshAccessToken } from './session';

/** Endpoints whose 401 is an answer for the form (wrong password), not an expired session. */
const CREDENTIAL_ENDPOINTS = ['/auth/login', '/auth/change-password', '/auth/refresh'];

interface ApiError {
  message: string;
  code?: string;
  errors?: Record<string, string[]>;
}

class ApiClient {
  private baseURL: string;

  constructor(baseURL: string) {
    this.baseURL = baseURL;
  }

  private async send(url: string, options: RequestInit, token: string | null): Promise<Response> {
    const headers: Record<string, string> = {
      ...(options.headers as Record<string, string>),
    };

    // Don't set Content-Type for FormData - browser will set it with boundary
    if (!(options.body instanceof FormData)) {
      headers['Content-Type'] = 'application/json';
    }

    if (token) {
      headers['Authorization'] = `Bearer ${token}`;
    }

    // credentials: the refresh cookie must reach /auth/* even when the API is on another port in dev.
    return fetch(url, { ...options, headers, credentials: 'include' });
  }

  private async request<T>(
    endpoint: string,
    options: RequestInit = {}
  ): Promise<T> {
    const url = `${this.baseURL}${endpoint}`;
    const isCredentialEndpoint = CREDENTIAL_ENDPOINTS.some((path) => endpoint.startsWith(path));

    const token = isCredentialEndpoint && endpoint.startsWith('/auth/login') ? null : await getAccessToken();
    let response = await this.send(url, options, token);

    // Expired or revoked access token: get a new one with the refresh cookie and retry once.
    if (response.status === 401 && !isCredentialEndpoint) {
      let next: string | null = null;
      try {
        next = await refreshAccessToken(token);
      } catch {
        // Could not reach the refresh endpoint (offline, server restarting): keep the session.
        throw new Error('Could not reach the server. Check your connection and try again.');
      }
      if (next) {
        response = await this.send(url, options, next);
      }
      if (response.status === 401) {
        redirectToLogin();
        throw new Error('Unauthorized');
      }
    }

    if (!response.ok) {
      const errorData: ApiError = await response.json().catch(() => ({
        message: response.statusText,
      }));

      if (
        response.status === 403 &&
        errorData.code === 'PASSWORD_CHANGE_REQUIRED' &&
        typeof window !== 'undefined'
      ) {
        window.dispatchEvent(new Event(PASSWORD_CHANGE_REQUIRED_EVENT));
      }

      const error = new Error(errorData.message || 'Request failed');
      (error as any).code = errorData.code;
      (error as any).errors = errorData.errors;
      throw error;
    }

    const data = await response.json();
    if (data && typeof data === 'object' && 'data' in data && Array.isArray(data.data) && (typeof (data as any).total === 'number' || typeof (data as any).page === 'number')) {
      return data as T;
    }
    return data.data !== undefined ? data.data : data;
  }

  private buildQueryString(params?: Record<string, unknown>): string {
    if (!params) return '';
    const search = new URLSearchParams();
    for (const [key, value] of Object.entries(params)) {
      if (value === undefined || value === null || value === '') continue;
      if (typeof value === 'string' && value === 'undefined') continue;
      search.set(key, String(value));
    }
    const qs = search.toString();
    return qs ? `?${qs}` : '';
  }

  async get<T>(endpoint: string, params?: Record<string, any>): Promise<T> {
    return this.request<T>(endpoint + this.buildQueryString(params), { method: 'GET' });
  }

  async post<T>(endpoint: string, body?: any, options?: RequestInit): Promise<T> {
    const requestBody = body instanceof FormData ? body : (body ? JSON.stringify(body) : undefined);
    return this.request<T>(endpoint, {
      method: 'POST',
      body: requestBody,
      ...options,
    });
  }

  async put<T>(endpoint: string, body?: any): Promise<T> {
    return this.request<T>(endpoint, {
      method: 'PUT',
      body: body ? JSON.stringify(body) : undefined,
    });
  }

  async patch<T>(endpoint: string, body?: any): Promise<T> {
    return this.request<T>(endpoint, {
      method: 'PATCH',
      body: body ? JSON.stringify(body) : undefined,
    });
  }

  async delete<T>(endpoint: string): Promise<T> {
    return this.request<T>(endpoint, { method: 'DELETE' });
  }
}

export const api = new ApiClient(API_BASE_URL);

export function getApiErrorMessage(error: unknown, fallback = 'Request failed'): string {
  if (error instanceof Error && error.message.trim()) {
    return error.message;
  }
  return fallback;
}

export function getApiErrorCode(error: unknown): string | undefined {
  if (error && typeof error === 'object' && 'code' in error) {
    const code = (error as { code?: unknown }).code;
    return typeof code === 'string' ? code : undefined;
  }
  return undefined;
}

export default api;
