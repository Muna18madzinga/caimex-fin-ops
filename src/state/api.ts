export const STATIC_DEMO = import.meta.env.VITE_STATIC_DEMO === '1';

let accessToken = typeof window === 'undefined' ? '' : window.sessionStorage.getItem('caimex-access-token') ?? '';

export function setAccessToken(value: string) {
  accessToken = value.trim();
  if (typeof window !== 'undefined') {
    if (accessToken) window.sessionStorage.setItem('caimex-access-token', accessToken);
    else window.sessionStorage.removeItem('caimex-access-token');
  }
}

interface RequestOptions {
  method?: 'GET' | 'POST' | 'PUT';
  body?: object;
  signal?: AbortSignal;
}

export async function api<T>(path: string, options: RequestOptions = {}): Promise<T> {
  return requestJson<T>(`/api/v1${path}`, options);
}

export async function requestJson<T>(path: string, options: RequestOptions = {}): Promise<T> {
  const headers = new Headers({ Accept: 'application/json' });
  if (accessToken) headers.set('Authorization', `Bearer ${accessToken}`);
  if (options.body !== undefined) headers.set('Content-Type', 'application/json');
  const response = await fetch(path, {
    method: options.method,
    body: options.body === undefined ? undefined : JSON.stringify(options.body),
    signal: options.signal,
    headers,
  });
  if (!response.ok) {
    const error = await response.json().catch(() => null) as { detail?: unknown } | null;
    if (response.status === 401 && !path.endsWith('/auth/login') && !path.endsWith('/auth/bootstrap')) setAccessToken('');
    throw new Error(typeof error?.detail === 'string' ? error.detail : `Request failed (${response.status}).`);
  }
  return response.json() as Promise<T>;
}

export function errorMessage(error: unknown) {
  return error instanceof Error ? error.message : 'Unexpected service error.';
}
