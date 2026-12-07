import { afterEach, describe, expect, it, vi } from 'vitest';
import { verifyTurnstile } from './turnstile';

const SECRET = 'test-turnstile-secret';
const TOKEN = 'test-turnstile-token';
const SITEVERIFY_URL = 'https://challenges.cloudflare.com/turnstile/v0/siteverify';

/** Stubs the global `fetch` to answer with `reply` as JSON, or with `reply` itself when it is a `Response`. */
function stubFetch(reply: unknown) {
  const fetchMock = vi.fn(async (_input: RequestInfo | URL, _init?: RequestInit) =>
    reply instanceof Response ? reply : Response.json(reply),
  );
  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
}

/** The URL and options of the one call `fetchMock` received. */
function onlyCall(fetchMock: ReturnType<typeof stubFetch>) {
  expect(fetchMock).toHaveBeenCalledTimes(1);
  const [input, init] = fetchMock.mock.calls[0]!;
  return { url: String(input), init: init ?? {} };
}

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('verifyTurnstile', () => {
  it('posts the secret, the token and the address to siteverify as JSON, with a timeout', async () => {
    const fetchMock = stubFetch({ success: true });
    await verifyTurnstile(SECRET, TOKEN, '203.0.113.7');

    const { url, init } = onlyCall(fetchMock);
    expect(url).toBe(SITEVERIFY_URL);
    expect(init.method).toBe('POST');
    expect(new Headers(init.headers).get('Content-Type')).toBe('application/json');
    expect(JSON.parse(String(init.body))).toEqual({ secret: SECRET, response: TOKEN, remoteip: '203.0.113.7' });
    expect(init.signal).toBeInstanceOf(AbortSignal);
  });

  it('leaves the address out when there is none', async () => {
    const fetchMock = stubFetch({ success: true });
    await verifyTurnstile(SECRET, TOKEN, null);

    const { init } = onlyCall(fetchMock);
    expect(JSON.parse(String(init.body))).toEqual({ secret: SECRET, response: TOKEN });
  });

  it('passes a token Cloudflare vouches for', async () => {
    stubFetch({ success: true, 'error-codes': [], challenge_ts: '2026-12-07T09:00:00.000Z', hostname: 'example.com' });

    expect(await verifyTurnstile(SECRET, TOKEN, null)).toBe('passed');
  });

  it.each([
    ['an invalid token', { success: false, 'error-codes': ['invalid-input-response'] }],
    ['a token used before or too old', { success: false, 'error-codes': ['timeout-or-duplicate'] }],
    ['no token', { success: false, 'error-codes': ['missing-input-response'] }],
    ['a bad request', { success: false, 'error-codes': ['bad-request'] }],
    ['no codes at all', { success: false }],
  ])('fails %s', async (_name, reply) => {
    const errors = vi.spyOn(console, 'error').mockImplementation(() => {});
    stubFetch(reply);

    expect(await verifyTurnstile(SECRET, TOKEN, null)).toBe('failed');
    expect(errors).not.toHaveBeenCalled();
  });

  it('has no verdict when the request throws', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => {
        throw new TypeError('Network connection lost.');
      }),
    );

    expect(await verifyTurnstile(SECRET, TOKEN, null)).toBe('unavailable');
  });

  it('has no verdict when the reply is not JSON', async () => {
    stubFetch(new Response('<html>Bad gateway</html>', { status: 502 }));

    expect(await verifyTurnstile(SECRET, TOKEN, null)).toBe('unavailable');
  });

  it.each([
    ['success is missing', {}],
    ['success is text', { success: 'true' }],
    ['the reply is a list', [true]],
    ['the reply is null', null],
  ])('has no verdict when %s', async (_name, reply) => {
    stubFetch(reply);

    expect(await verifyTurnstile(SECRET, TOKEN, null)).toBe('unavailable');
  });

  it('has no verdict when Cloudflare had an internal error', async () => {
    const errors = vi.spyOn(console, 'error').mockImplementation(() => {});
    stubFetch({ success: false, 'error-codes': ['internal-error'] });

    expect(await verifyTurnstile(SECRET, TOKEN, null)).toBe('unavailable');
    expect(errors).not.toHaveBeenCalled();
  });

  it.each(['missing-input-secret', 'invalid-input-secret'])(
    'has no verdict, and says the secret is wrong, on %s',
    async (code) => {
      const errors = vi.spyOn(console, 'error').mockImplementation(() => {});
      stubFetch({ success: false, 'error-codes': [code] });

      expect(await verifyTurnstile(SECRET, TOKEN, null)).toBe('unavailable');
      expect(errors).toHaveBeenCalledTimes(1);
      const logged = errors.mock.calls.flat().map(String).join(' ');
      expect(logged).toContain('TURNSTILE_SECRET');
      expect(logged).not.toContain(SECRET);
      expect(logged).not.toContain(TOKEN);
    },
  );
});
