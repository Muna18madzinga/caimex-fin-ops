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
    expect(request.headers.get('x-caimex-token')).toBe('session');
    expect(request.body).toBe('{"comment":"Reviewed"}');
  });

  it('reports service and policy errors', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(Response.json(
      { detail: 'Approval required' }, { status: 409 },
    )));
    await expect(api('/governance/proposals/example/execute')).rejects.toThrow('Approval required');
  });
});
