import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { PERFECT_GAME } from '../../src/experiments/33traps/fixtures';
import worker, { type Env } from './index';
import { issueTicket, readTicket } from './tickets';

/** The site, and production's `ALLOWED_ORIGINS`. Test requests go to its address. */
const SITE = 'https://filipjelic.com';
const FOREIGN = 'https://evil.example';
/** The list local runs take from `.dev.vars`. */
const LOCAL_ORIGINS = 'http://localhost:*,http://127.0.0.1:*';
const REFUSED = { error: "This API only answers the site's own pages." };
const OFFSET_ERROR = { error: 'offset must be a whole number from 0 to 1000000.' };
const NOT_SET_UP = { error: 'Saving scores is not set up.' };
const BAD_TICKET = { error: 'ticket is missing or not valid.' };
const NO_TOKEN = { error: 'turnstileToken is missing.' };

/** What saving a score needs, as the stub's `Env` has it. */
const SETTINGS = {
  TICKET_SECRET: 'test-ticket-secret',
  TURNSTILE_SITE_KEY: 'test-site-key',
  TURNSTILE_SECRET: 'test-turnstile-secret',
} as const;
type Setting = keyof typeof SETTINGS;
const SETTING_NAMES = Object.keys(SETTINGS) as Setting[];

/** The clock when a test starts, and when the tickets the tests make were issued. */
const T = Date.UTC(2026, 11, 7, 9, 0, 0);
/** The creation time the fake database gives an inserted score. */
const CREATED_AT = '2026-12-07T09:00:09.300Z';
/** The token Turnstile's test site keys give out. */
const TOKEN = 'XXXX.DUMMY.TOKEN.XXXX';
/** The caller's address, as Cloudflare passes it on. */
const ADDRESS = '203.0.113.7';
const SITEVERIFY_URL = 'https://challenges.cloudflare.com/turnstile/v0/siteverify';

const entry = (nickname: string, score: number) => ({
  nickname,
  score,
  durationMs: 60_000,
  createdAt: '2026-12-07T09:00:00.000Z',
});

interface BoundStatement {
  sql: string;
  args: unknown[];
  first(): Promise<unknown>;
}

const isCount = ({ sql }: BoundStatement): boolean => sql.includes('COUNT(*)');
const isInsert = ({ sql }: BoundStatement): boolean => sql.includes('INSERT INTO');

interface StubOptions {
  rows?: ReturnType<typeof entry>[];
  total?: number;
  /** Scores stored from the caller's address in the last minute. */
  recent?: number;
  /** The insert returns no row, as it does for a ticket that has already saved a score. */
  ticketUsed?: boolean;
}

/**
 * An `Env` whose static site answers every request with the same marker response, and whose database answers
 * the scores list with `rows` and the count with `total`, the recent-scores count with `recent`, and the insert
 * with `CREATED_AT`, or with no row when `ticketUsed`. Every bound statement is recorded in `bound`.
 * `ALLOWED_ORIGINS` is production's list, and the three settings saving needs have test values.
 */
function stubEnv({ rows = [], total = 0, recent = 0, ticketUsed = false }: StubOptions = {}) {
  const marker = new Response('static site');
  const assetsFetch = vi.fn(async (_request: Request) => marker);
  const bound: BoundStatement[] = [];
  const batch = vi.fn(async (statements: BoundStatement[]) =>
    statements.map((statement) => ({ results: isCount(statement) ? [{ total }] : rows })),
  );
  const prepare = vi.fn((sql: string) => ({
    bind: (...args: unknown[]): BoundStatement => {
      const statement: BoundStatement = {
        sql,
        args,
        // Only the recent-scores count and the insert use `first()`.
        first: async () => (isInsert(statement) ? (ticketUsed ? null : { createdAt: CREATED_AT }) : { count: recent }),
      };
      bound.push(statement);
      return statement;
    },
  }));
  const db = { prepare, batch };
  const env: Env = {
    ASSETS: { fetch: assetsFetch } as unknown as Fetcher,
    DB: db as unknown as D1Database,
    ALLOWED_ORIGINS: SITE,
    ...SETTINGS,
  };
  return { env, assetsFetch, marker, bound, batch, prepare };
}

/** Stubs the global `fetch`, which only siteverify uses, to answer with `reply` as JSON, or to throw `reply`. */
function stubSiteverify(reply: unknown) {
  const fetchMock = vi.fn(async (_input: RequestInfo | URL, _init?: RequestInit) => {
    if (reply instanceof Error) throw reply;
    return Response.json(reply);
  });
  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
}

let siteverify: ReturnType<typeof stubSiteverify>;

// No test reaches the network, and the clock stands still, so ticket ages are exact.
beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(T);
  siteverify = stubSiteverify({ success: true, 'error-codes': [], hostname: 'example.com' });
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

/**
 * A request to `path` on the site's address, or to `path` itself when it is a full URL. It says it comes from the
 * site's own page, `Origin: https://filipjelic.com`, unless `origin` names another one or is `null` for no `Origin`.
 */
async function call(
  env: Env,
  path: string,
  init: RequestInit<IncomingRequestCfProperties> = {},
  { origin = SITE }: { origin?: string | null } = {},
) {
  const headers = new Headers(init.headers);
  if (origin !== null) headers.set('Origin', origin);
  const request = new Request<unknown, IncomingRequestCfProperties>(new URL(path, SITE).href, { ...init, headers });
  return { request, response: await worker.fetch(request, env) };
}

/** The gate's answer: `403`, no CORS header, and the headers every reply has. */
async function expectRefused(response: Response) {
  expect(response.status).toBe(403);
  expect(await response.json()).toEqual(REFUSED);
  expect(response.headers.get('Access-Control-Allow-Origin')).toBeNull();
  expect(response.headers.get('Cache-Control')).toBe('no-store');
  expect(response.headers.get('Vary')).toBe('Origin');
}

describe('worker fetch', () => {
  it.each([
    ['/blog/nope/', FOREIGN],
    ['/scores/33traps', FOREIGN],
    ['/blog/nope/', null],
    ['/scores/33traps', null],
  ])('hands %s to the static site unchanged, from origin %s', async (path, origin) => {
    const { env, assetsFetch, marker } = stubEnv();
    const { request, response } = await call(env, path, {}, { origin });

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
    const { response } = await call(env, '/api/scores/33traps', { method: 'OPTIONS' });

    expect(response.status).toBe(204);
    expect(response.headers.get('Access-Control-Allow-Origin')).toBe(SITE);
    expect(response.headers.get('Access-Control-Allow-Methods')).toBe('GET, POST, OPTIONS');
  });

  it('refuses other methods with an Allow header', async () => {
    const { env } = stubEnv();
    const { response } = await call(env, '/api/scores/33traps', { method: 'DELETE' });

    expect(response.status).toBe(405);
    expect(response.headers.get('Allow')).toBe('GET, POST, OPTIONS');
  });
});

describe('GET /api/scores/:game', () => {
  it('answers the top of the leaderboard with the total', async () => {
    const { env, bound, batch } = stubEnv({ rows: [entry('Ana', 1), entry('Ben', 2)], total: 25 });
    const { response } = await call(env, '/api/scores/33traps');

    expect(response.status).toBe(200);
    expect(batch).toHaveBeenCalledTimes(1);
    expect(bound.find((statement) => !isCount(statement))?.args).toEqual(['33traps', 20, 0]);
    expect(bound.find(isCount)?.args).toEqual(['33traps']);
    expect(await response.json()).toEqual({
      data: [
        { rank: 1, ...entry('Ana', 1) },
        { rank: 2, ...entry('Ben', 2) },
      ],
      total: 25,
    });
  });

  it('counts ranks from the offset', async () => {
    const { env, bound } = stubEnv({ rows: [entry('Cleo', 4), entry('Dan', 5)], total: 25 });
    const { response } = await call(env, '/api/scores/33traps?limit=10&offset=20');
    const body = (await response.json()) as { data: { rank: number }[]; total: number };

    expect(response.status).toBe(200);
    expect(bound.find((statement) => !isCount(statement))?.args).toEqual(['33traps', 10, 20]);
    expect(body.data.map(({ rank }) => rank)).toEqual([21, 22]);
    expect(body.total).toBe(25);
  });

  it('answers an empty page with the real total for an offset past the end', async () => {
    const { env } = stubEnv({ rows: [], total: 25 });
    const { response } = await call(env, '/api/scores/33traps?offset=30');

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ data: [], total: 25 });
  });

  it.each(['-1', '1.5', 'abc', '', '1000001', '10000001'])('refuses offset=%j', async (offset) => {
    const { env, batch } = stubEnv();
    const { response } = await call(env, `/api/scores/33traps?offset=${offset}`);

    expect(response.status).toBe(400);
    expect(await response.json()).toEqual(OFFSET_ERROR);
    expect(batch).not.toHaveBeenCalled();
  });
});

describe('origin gate', () => {
  const PATH = '/api/scores/33traps';

  it('answers a page that sends the site as its Origin, with the CORS header', async () => {
    const { env } = stubEnv();
    const { response } = await call(env, PATH);

    expect(response.status).toBe(200);
    expect(response.headers.get('Access-Control-Allow-Origin')).toBe(SITE);
  });

  it('answers a same-origin GET, without the CORS header', async () => {
    const { env } = stubEnv();
    const { response } = await call(env, PATH, { headers: { 'Sec-Fetch-Site': 'same-origin' } }, { origin: null });

    expect(response.status).toBe(200);
    expect(response.headers.get('Access-Control-Allow-Origin')).toBeNull();
  });

  it('answers a browser without Sec-Fetch-Site by the Referer', async () => {
    const { env } = stubEnv();
    const referer = `${SITE}/experiments/33traps/`;
    const { response } = await call(env, PATH, { headers: { Referer: referer } }, { origin: null });

    expect(response.status).toBe(200);
    expect(response.headers.get('Access-Control-Allow-Origin')).toBeNull();
  });

  it('refuses a request that does not say where it comes from, without touching the database', async () => {
    const { env, batch, prepare } = stubEnv();
    const { response } = await call(env, PATH, {}, { origin: null });

    await expectRefused(response);
    expect(batch).not.toHaveBeenCalled();
    expect(prepare).not.toHaveBeenCalled();
  });

  it.each(['none', 'cross-site', 'same-site'])('refuses Sec-Fetch-Site: %s', async (site) => {
    const { env, batch } = stubEnv();
    const { response } = await call(env, PATH, { headers: { 'Sec-Fetch-Site': site } }, { origin: null });

    await expectRefused(response);
    expect(batch).not.toHaveBeenCalled();
  });

  it('refuses a cross-site request even with a Referer from the site', async () => {
    const { env } = stubEnv();
    const headers = { 'Sec-Fetch-Site': 'cross-site', Referer: `${SITE}/experiments/33traps/` };
    const { response } = await call(env, PATH, { headers }, { origin: null });

    await expectRefused(response);
  });

  it('refuses a Referer from another site', async () => {
    const { env } = stubEnv();
    const { response } = await call(env, PATH, { headers: { Referer: `${FOREIGN}/` } }, { origin: null });

    await expectRefused(response);
  });

  it.each([FOREIGN, 'http://localhost:4321', 'https://www.filipjelic.com', 'http://filipjelic.com', 'null'])(
    'refuses Origin: %s',
    async (origin) => {
      const { env, batch } = stubEnv();
      const { response } = await call(env, PATH, {}, { origin });

      await expectRefused(response);
      expect(batch).not.toHaveBeenCalled();
    },
  );

  it('refuses a valid score from a request that does not say where it comes from, before any statement', async () => {
    const { env, prepare } = stubEnv();
    const init = {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ nickname: 'Ana', moves: PERFECT_GAME, durationMs: 60_000 }),
    };
    const { response } = await call(env, PATH, init, { origin: null });

    await expectRefused(response);
    expect(prepare).not.toHaveBeenCalled();
  });

  it('refuses a preflight from another site', async () => {
    const { env } = stubEnv();
    const { response } = await call(env, PATH, { method: 'OPTIONS' }, { origin: FOREIGN });

    await expectRefused(response);
    expect(response.headers.get('Access-Control-Allow-Methods')).toBeNull();
  });

  it('refuses a same-origin request on an address that is not the site', async () => {
    const { env } = stubEnv();
    const url = `https://other.example${PATH}`;
    const { response } = await call(env, url, { headers: { 'Sec-Fetch-Site': 'same-origin' } }, { origin: null });

    await expectRefused(response);
  });

  it('refuses the site itself when ALLOWED_ORIGINS is unset', async () => {
    const { env } = stubEnv();
    delete env.ALLOWED_ORIGINS;
    const { response } = await call(env, PATH);

    await expectRefused(response);
  });

  it('answers the local dev server with the local list', async () => {
    const { env } = stubEnv();
    env.ALLOWED_ORIGINS = LOCAL_ORIGINS;
    const { response } = await call(env, PATH, {}, { origin: 'http://localhost:4321' });

    expect(response.status).toBe(200);
    expect(response.headers.get('Access-Control-Allow-Origin')).toBe('http://localhost:4321');
  });
});

describe('POST /api/tickets/:game', () => {
  const PATH = '/api/tickets/33traps';

  it('issues a signed ticket for the game, with the site key, without touching the database', async () => {
    const { env, prepare } = stubEnv();
    const { response } = await call(env, PATH, { method: 'POST' });
    const body = (await response.json()) as { data: { ticket: string; siteKey: string } };

    expect(response.status).toBe(201);
    expect(response.headers.get('Access-Control-Allow-Origin')).toBe(SITE);
    expect(body.data.siteKey).toBe(SETTINGS.TURNSTILE_SITE_KEY);
    expect(await readTicket(SETTINGS.TICKET_SECRET, '33traps', body.data.ticket)).toEqual({
      id: expect.stringMatching(/^[0-9a-f]{32}$/),
      issuedAt: T,
    });
    expect(prepare).not.toHaveBeenCalled();
    expect(siteverify).not.toHaveBeenCalled();
  });

  it('accepts a trailing slash', async () => {
    const { env } = stubEnv();
    const { response } = await call(env, `${PATH}/`, { method: 'POST' });

    expect(response.status).toBe(201);
  });

  it('refuses an unknown game', async () => {
    const { env } = stubEnv();
    const { response } = await call(env, '/api/tickets/unknown-game', { method: 'POST' });

    expect(response.status).toBe(404);
    expect(await response.json()).toEqual({ error: 'Unknown game.' });
  });

  it('refuses GET with its own Allow header', async () => {
    const { env } = stubEnv();
    const { response } = await call(env, PATH);

    expect(response.status).toBe(405);
    expect(response.headers.get('Allow')).toBe('POST, OPTIONS');
  });

  it('answers a preflight from the site with its own methods', async () => {
    const { env } = stubEnv();
    const { response } = await call(env, PATH, { method: 'OPTIONS' });

    expect(response.status).toBe(204);
    expect(response.headers.get('Access-Control-Allow-Origin')).toBe(SITE);
    expect(response.headers.get('Access-Control-Allow-Methods')).toBe('POST, OPTIONS');
  });

  it.each(SETTING_NAMES.flatMap((name) => [[name, 'unset'] as const, [name, 'empty'] as const]))(
    'issues no ticket when %s is %s',
    async (name, how) => {
      vi.spyOn(console, 'warn').mockImplementation(() => {});
      const { env } = stubEnv();
      if (how === 'unset') delete env[name];
      else env[name] = '';
      const { response } = await call(env, PATH, { method: 'POST' });

      expect(response.status).toBe(503);
      expect(await response.json()).toEqual(NOT_SET_UP);
    },
  );

  it('refuses a request that does not say where it comes from', async () => {
    const { env, prepare } = stubEnv();
    const { response } = await call(env, PATH, { method: 'POST' }, { origin: null });

    await expectRefused(response);
    expect(prepare).not.toHaveBeenCalled();
  });
});

describe('POST /api/scores/:game', () => {
  const PATH = '/api/scores/33traps';
  /** The least time `PERFECT_GAME` takes: 31 moves at 300 ms. */
  const MIN_PLAY_MS = 9_300;
  const DAY_MS = 86_400_000;

  /** A body that saves `PERFECT_GAME` with a ticket issued at `T` and the test token. `undefined` drops a field. */
  async function scoreBody(fields: Record<string, unknown> = {}) {
    return {
      nickname: 'Ana',
      moves: PERFECT_GAME,
      durationMs: 60_000,
      ticket: await issueTicket(SETTINGS.TICKET_SECRET, '33traps', T),
      turnstileToken: TOKEN,
      ...fields,
    };
  }

  /** Posts `body` from the caller's address with the clock at `at`. */
  function save(env: Env, body: unknown, at = T + MIN_PLAY_MS) {
    vi.setSystemTime(at);
    return call(env, PATH, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'CF-Connecting-IP': ADDRESS },
      body: JSON.stringify(body),
    });
  }

  const SAVED = { data: { nickname: 'Ana', score: 1, durationMs: 60_000, createdAt: CREATED_AT } };

  it('saves a score with a ticket old enough for the moves and a token Cloudflare vouches for', async () => {
    const { env, bound } = stubEnv();
    const body = await scoreBody();
    const { response } = await save(env, body);

    expect(response.status).toBe(201);
    expect(await response.json()).toEqual(SAVED);

    expect(siteverify).toHaveBeenCalledTimes(1);
    const [url, init] = siteverify.mock.calls[0]!;
    expect(String(url)).toBe(SITEVERIFY_URL);
    expect(JSON.parse(String(init?.body))).toEqual({
      secret: SETTINGS.TURNSTILE_SECRET,
      response: TOKEN,
      remoteip: ADDRESS,
    });

    const ticket = await readTicket(SETTINGS.TICKET_SECRET, '33traps', body.ticket);
    const inserts = bound.filter(isInsert);
    expect(inserts).toHaveLength(1);
    expect(inserts[0]?.args.at(-1)).toBe(ticket?.id);
  });

  it('refuses a ticket younger than the moves need, before asking Cloudflare or the database', async () => {
    const { env, prepare } = stubEnv();
    const { response } = await save(env, await scoreBody(), T + MIN_PLAY_MS - 1);

    expect(response.status).toBe(400);
    expect(await response.json()).toEqual({ error: 'Too soon after the game started. Try again in a few seconds.' });
    expect(siteverify).not.toHaveBeenCalled();
    expect(prepare).not.toHaveBeenCalled();
  });

  it('saves with a ticket exactly a day old, and refuses one a millisecond older', async () => {
    const { env } = stubEnv();
    const { response: dayOld } = await save(env, await scoreBody(), T + DAY_MS);
    expect(dayOld.status).toBe(201);

    const { response: tooOld } = await save(env, await scoreBody(), T + DAY_MS + 1);
    expect(tooOld.status).toBe(400);
    expect(await tooOld.json()).toEqual({
      error: 'This game was started more than a day ago. Play again to save a score.',
    });
  });

  it.each<[string, () => Promise<unknown>]>([
    ['missing', async () => undefined],
    ['a number', async () => 12_345],
    ['garbage', async () => 'not-a-ticket'],
    ['signed with another secret', () => issueTicket('another-secret', '33traps', T)],
    ['signed for another game', () => issueTicket(SETTINGS.TICKET_SECRET, 'another-game', T)],
  ])('refuses a ticket that is %s', async (_name, makeTicket) => {
    const { env, prepare } = stubEnv();
    const { response } = await save(env, await scoreBody({ ticket: await makeTicket() }));

    expect(response.status).toBe(400);
    expect(await response.json()).toEqual(BAD_TICKET);
    expect(siteverify).not.toHaveBeenCalled();
    expect(prepare).not.toHaveBeenCalled();
  });

  it.each<[string, unknown]>([
    ['missing', undefined],
    ['empty', ''],
    ['a number', 12_345],
    ['2049 characters long', 'x'.repeat(2049)],
  ])('refuses a token that is %s', async (_name, turnstileToken) => {
    const { env } = stubEnv();
    const { response } = await save(env, await scoreBody({ turnstileToken }));

    expect(response.status).toBe(400);
    expect(await response.json()).toEqual(NO_TOKEN);
    expect(siteverify).not.toHaveBeenCalled();
  });

  it('takes a token of 2048 characters', async () => {
    const { env } = stubEnv();
    const { response } = await save(env, await scoreBody({ turnstileToken: 'x'.repeat(2048) }));

    expect(response.status).toBe(201);
  });

  it('refuses a bad nickname with a good ticket and token, as before', async () => {
    const { env } = stubEnv();
    const { response } = await save(env, await scoreBody({ nickname: '   ' }));

    expect(response.status).toBe(400);
    expect(await response.json()).toEqual({ error: 'nickname must be 1 to 20 characters.' });
    expect(siteverify).not.toHaveBeenCalled();
  });

  it('refuses an illegal move with a good ticket and token, as before', async () => {
    const { env } = stubEnv();
    const moves = [...PERFECT_GAME];
    moves[3] = { from: [3, 2], to: [3, 3] };
    const { response } = await save(env, await scoreBody({ moves }));

    expect(response.status).toBe(400);
    expect(await response.json()).toEqual({ error: 'moves[3] is not a legal move.' });
    expect(siteverify).not.toHaveBeenCalled();
  });

  it('refuses a sixth score in a minute without asking Cloudflare', async () => {
    const { env, bound } = stubEnv({ recent: 5 });
    const { response } = await save(env, await scoreBody());

    expect(response.status).toBe(429);
    expect(siteverify).not.toHaveBeenCalled();
    expect(bound.some(isInsert)).toBe(false);
  });

  it('refuses a token Cloudflare does not vouch for, and stores nothing', async () => {
    siteverify = stubSiteverify({ success: false, 'error-codes': ['invalid-input-response'] });
    const { env, bound } = stubEnv();
    const { response } = await save(env, await scoreBody());

    expect(response.status).toBe(403);
    expect(await response.json()).toEqual({ error: 'The browser check failed. Try again.' });
    expect(siteverify).toHaveBeenCalledTimes(1);
    expect(bound.some(isInsert)).toBe(false);
  });

  it('stores nothing when Cloudflare cannot be asked', async () => {
    siteverify = stubSiteverify(new TypeError('Network connection lost.'));
    const { env, bound } = stubEnv();
    const { response } = await save(env, await scoreBody());

    expect(response.status).toBe(503);
    expect(await response.json()).toEqual({ error: 'The browser check is unavailable. Try again.' });
    expect(bound.some(isInsert)).toBe(false);
  });

  it('refuses a second score with the same ticket', async () => {
    const { env } = stubEnv({ ticketUsed: true });
    const { response } = await save(env, await scoreBody());

    expect(response.status).toBe(409);
    expect(await response.json()).toEqual({ error: "This game's score is already saved." });
  });

  it.each(SETTING_NAMES)('saves nothing, and asks nothing, when %s is unset', async (name) => {
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    const { env, prepare } = stubEnv();
    delete env[name];
    const { response } = await save(env, await scoreBody());

    expect(response.status).toBe(503);
    expect(await response.json()).toEqual(NOT_SET_UP);
    expect(prepare).not.toHaveBeenCalled();
    expect(siteverify).not.toHaveBeenCalled();
  });
});
