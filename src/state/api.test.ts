import { afterEach, describe, expect, it, vi } from 'vitest';
import { api, setAccessToken } from './api';

afterEach(() => {
  setAccessToken('');
  vi.unstubAllGlobals();
});

describe('API requests', () => {
  it('forwards a session token and serialises the request body', async () => {
    const fetch = vi.fn().mockResolvedValue(Response.json({ state: 'approved' }));
    vi.stubGlobal('fetch', fetch);
    setAccessToken('session');

    await expect(api('/governance/proposals/example/approve', {
      method: 'POST', body: { comment: 'Reviewed' },
    })).resolves.toEqual({ state: 'approved' });

    const [path, request] = fetch.mock.calls[0];
    expect(path).toBe('/api/v1/governance/proposals/example/approve');
    expect(request.headers.get('Authorization')).toBe('Bearer session');
    expect(request.body).toBe('{"comment":"Reviewed"}');
  });

  it('reports service and policy errors', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(Response.json(
      { detail: 'Approval required' }, { status: 409 },
    )));
    await expect(api('/governance/proposals/example/execute')).rejects.toThrow('Approval required');
  });

  it('stores a bearer token for the browser session and clears it after expiry', async () => {
    const values = new Map<string, string>();
    vi.stubGlobal('window', {
      sessionStorage: {
        getItem: (key: string) => values.get(key) ?? null,
        setItem: (key: string, value: string) => values.set(key, value),
        removeItem: (key: string) => values.delete(key),
      },
    });
    setAccessToken('signed-session');
    expect(values.get('caimex-access-token')).toBe('signed-session');
    const fetch = vi.fn().mockResolvedValue(Response.json({ detail: 'Token expired' }, { status: 401 }));
    vi.stubGlobal('fetch', fetch);

    await expect(api('/auth/me')).rejects.toThrow('Token expired');

    expect(values.has('caimex-access-token')).toBe(false);
  });
});
