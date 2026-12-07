// Scores API: GET and POST /api/scores/:game. Every other path is the static site's.
import { getGame } from './games';
import { isAllowedOrigin } from './origins';
import { insertScore, listScores, recentCount } from './scores';

export interface Env {
  /** The static site in `dist/`. */
  ASSETS: Fetcher;
  DB: D1Database;
  /** Origins allowed to call the API from a browser, comma-separated. `http://localhost:*` allows any port. */
  ALLOWED_ORIGINS?: string;
  /** Secret mixed into the hash of the caller's address. */
  IP_SALT?: string;
}

const MAX_BODY_BYTES = 8 * 1024;
const DEFAULT_LIMIT = 20;
const MAX_LIMIT = 50;
const MAX_NICKNAME = 20;
/** Scores one address may store per 60 seconds. */
const RATE_LIMIT = 5;
const DEV_SALT = 'filipjelic-api-development-salt';
const ALLOWED_METHODS = 'GET, POST, OPTIONS';

const SCORES_PATH = /^\/api\/scores\/([^/]+)\/?$/;
// C0 and C1 control characters, and the bidirectional controls that can reorder the text around a name.
const CONTROL_CHARS = /[\p{Cc}\u202A-\u202E\u2066-\u2069]/gu;

let warnedAboutSalt = false;

class HttpError extends Error {
  readonly status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

function json(body: unknown, status = 200, headers: Record<string, string> = {}): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', ...headers },
  });
}

const fail = (status: number, error: string, headers: Record<string, string> = {}): Response =>
  json({ error }, status, headers);

/** The request's `Origin` when it is allowed, otherwise `null`. */
function allowedOrigin(request: Request, env: Env): string | null {
  const origin = request.headers.get('Origin');
  return origin && isAllowedOrigin(origin, env.ALLOWED_ORIGINS) ? origin : null;
}

function withCors(response: Response, origin: string | null): Response {
  response.headers.append('Vary', 'Origin');
  if (origin) response.headers.set('Access-Control-Allow-Origin', origin);
  return response;
}

function preflight(origin: string | null): Response {
  const response = new Response(null, { status: 204 });
  if (origin) {
    response.headers.set('Access-Control-Allow-Methods', ALLOWED_METHODS);
    response.headers.set('Access-Control-Allow-Headers', 'Content-Type');
    response.headers.set('Access-Control-Max-Age', '86400');
  }
  return response;
}

/** The game named in a scores path, `/api/scores/:game`. `null` for any other path. */
function gameFromPath(pathname: string): string | null {
  return SCORES_PATH.exec(pathname)?.[1] ?? null;
}

function readLimit(url: URL): number | null {
  const raw = url.searchParams.get('limit');
  if (raw === null) return DEFAULT_LIMIT;
  if (!/^\d{1,2}$/.test(raw)) return null;
  const limit = Number(raw);
  return limit >= 1 && limit <= MAX_LIMIT ? limit : null;
}

/** The body as text, refusing anything over `MAX_BODY_BYTES` without reading it all. */
async function readBody(request: Request): Promise<string> {
  const tooLarge = new HttpError(413, 'The body must be at most 8 KB.');
  if (Number(request.headers.get('Content-Length') ?? 0) > MAX_BODY_BYTES) throw tooLarge;
  if (!request.body) return '';

  const reader = request.body.getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > MAX_BODY_BYTES) {
      await reader.cancel();
      throw tooLarge;
    }
    chunks.push(value);
  }
  const bytes = new Uint8Array(size);
  let offset = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return new TextDecoder().decode(bytes);
}

/** Trimmed, without control characters, 1 to 20 characters long. `null` otherwise. */
function readNickname(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const nickname = value.replace(CONTROL_CHARS, '').trim();
  const length = [...nickname].length;
  return length >= 1 && length <= MAX_NICKNAME ? nickname : null;
}

function ipSalt(env: Env): string {
  if (env.IP_SALT) return env.IP_SALT;
  if (!warnedAboutSalt) {
    console.warn('IP_SALT is not set: using the fixed development salt. Set it with `wrangler secret put IP_SALT`.');
    warnedAboutSalt = true;
  }
  return DEV_SALT;
}

async function hashAddress(address: string, salt: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(`${salt}:${address}`));
  return [...new Uint8Array(digest)].map((byte) => byte.toString(16).padStart(2, '0')).join('');
}

async function getScores(request: Request, env: Env, game: string): Promise<Response> {
  const rules = getGame(game);
  if (!rules) return fail(404, 'Unknown game.');
  const limit = readLimit(new URL(request.url));
  if (limit === null) return fail(400, `limit must be a whole number from 1 to ${MAX_LIMIT}.`);

  const rows = await listScores(env.DB, game, rules.order, limit);
  return json({ data: rows.map((row, index) => ({ rank: index + 1, ...row })) });
}

async function postScore(request: Request, env: Env, game: string): Promise<Response> {
  const rules = getGame(game);
  if (!rules) return fail(404, 'Unknown game.');

  let body: unknown;
  try {
    body = JSON.parse(await readBody(request));
  } catch (error) {
    if (error instanceof HttpError) throw error;
    return fail(400, 'The body must be JSON.');
  }
  if (typeof body !== 'object' || body === null || Array.isArray(body)) {
    return fail(400, 'The body must be a JSON object.');
  }

  const nickname = readNickname((body as Record<string, unknown>).nickname);
  if (nickname === null) return fail(400, `nickname must be 1 to ${MAX_NICKNAME} characters.`);

  const result = rules.validate(body);
  if (!result.ok) return fail(400, result.error);

  const ipHash = await hashAddress(request.headers.get('CF-Connecting-IP') ?? 'unknown', ipSalt(env));
  if ((await recentCount(env.DB, ipHash)) >= RATE_LIMIT) {
    return fail(429, 'Too many scores from your address. Try again in a minute.', { 'Retry-After': '60' });
  }

  const createdAt = await insertScore(env.DB, {
    game,
    nickname,
    score: result.score,
    durationMs: result.durationMs,
    meta: result.meta === undefined ? null : JSON.stringify(result.meta),
    ipHash,
  });
  return json({ data: { nickname, score: result.score, durationMs: result.durationMs, createdAt } }, 201);
}

async function handle(request: Request, env: Env, origin: string | null): Promise<Response> {
  const game = gameFromPath(new URL(request.url).pathname);
  if (game === null) return fail(404, 'Not found.');

  switch (request.method) {
    case 'OPTIONS':
      return preflight(origin);
    case 'GET':
      return getScores(request, env, game);
    case 'POST':
      return postScore(request, env, game);
    default:
      return fail(405, `Method ${request.method} is not allowed.`, { Allow: ALLOWED_METHODS });
  }
}

export default {
  async fetch(request, env): Promise<Response> {
    const { pathname } = new URL(request.url);
    // Only /api is the Worker's. Static files never run it, but an unmatched path can still arrive here.
    if (pathname !== '/api' && !pathname.startsWith('/api/')) return env.ASSETS.fetch(request);

    const origin = allowedOrigin(request, env);
    let response: Response;
    try {
      response = await handle(request, env, origin);
    } catch (error) {
      if (error instanceof HttpError) {
        response = fail(error.status, error.message);
      } else {
        console.error(error);
        response = fail(500, 'Something went wrong.');
      }
    }
    return withCors(response, origin);
  },
} satisfies ExportedHandler<Env>;
