import { describe, expect, it, vi } from 'vitest';
import worker, { type Env } from './index';

const ORIGIN = 'http://localhost:4321';

/** An `Env` whose static site answers every request with the same marker response. */
function stubEnv() {
  const marker = new Response('static site');
  const assetsFetch = vi.fn(async (_request: Request) => marker);
  const env: Env = {
    ASSETS: { fetch: assetsFetch } as unknown as Fetcher,
    // Not reached by these requests.
    DB: {} as D1Database,
    ALLOWED_ORIGINS: 'http://localhost:*,http://127.0.0.1:*',
  };
  return { env, assetsFetch, marker };
}

async function call(env: Env, path: string, init: RequestInit<IncomingRequestCfProperties> = {}) {
  const request = new Request<unknown, IncomingRequestCfProperties>(`https://filipjelic.com${path}`, init);
  return { request, response: await worker.fetch(request, env) };
}

describe('worker fetch', () => {
  it.each(['/blog/nope/', '/scores/33traps'])('hands %s to the static site unchanged', async (path) => {
    const { env, assetsFetch, marker } = stubEnv();
    const { request, response } = await call(env, path, { headers: { Origin: ORIGIN } });

    expect(assetsFetch).toHaveBeenCalledTimes(1);
    expect(assetsFetch.mock.calls[0]?.[0]).toBe(request);
    expect(response).toBe(marker);
    expect(response.headers.get('Access-Control-Allow-Origin')).toBeNull();
    expect(response.headers.get('Vary')).toBeNull();
  });

  it('answers an unknown path under /api itself', async () => {
    const { env, assetsFetch } = stubEnv();
    const { response } = await call(env, '/api/nope');

    expect(response.status).toBe(404);
    expect(await response.json()).toEqual({ error: 'Not found.' });
    expect(assetsFetch).not.toHaveBeenCalled();
  });

  it('refuses an unknown game', async () => {
    const { env } = stubEnv();
    const { response } = await call(env, '/api/scores/unknown-game');

    expect(response.status).toBe(404);
    expect(await response.json()).toEqual({ error: 'Unknown game.' });
  });

  it('answers a preflight from an allowed origin', async () => {
    const { env } = stubEnv();
    const { response } = await call(env, '/api/scores/33traps', { method: 'OPTIONS', headers: { Origin: ORIGIN } });

    expect(response.status).toBe(204);
    expect(response.headers.get('Access-Control-Allow-Origin')).toBe(ORIGIN);
  });

  it('refuses other methods with an Allow header', async () => {
    const { env } = stubEnv();
    const { response } = await call(env, '/api/scores/33traps', { method: 'DELETE' });

    expect(response.status).toBe(405);
    expect(response.headers.get('Allow')).toBe('GET, POST, OPTIONS');
  });
});
