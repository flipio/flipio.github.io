// Scores API, answered for the site's own pages only. Every other path is the static site's.
// - GET /api/scores/:game: the leaderboard. POST /api/scores/:game: saves a score.
// - POST /api/tickets/:game: a ticket for a game that has just started, and the Turnstile widget's site key.
// Saving a score needs that game's ticket, old enough for the moves sent and used once, and a token from the
// Turnstile widget that Cloudflare vouches for.
import { getGame } from './games';
import { callerOrigin, isAllowedOrigin } from './origins';
import { insertScore, listScores, recentCount } from './scores';
import { issueTicket, readTicket } from './tickets';
import { verifyTurnstile } from './turnstile';

export interface Env {
  /** The static site in `dist/`. */
  ASSETS: Fetcher;
  DB: D1Database;
  /** The page origins the API answers, comma-separated. `http://localhost:*` allows any port. Unset allows nothing. */
  ALLOWED_ORIGINS?: string;
  /** Secret mixed into the hash of the caller's address. */
  IP_SALT?: string;
  /** Secret that signs game tickets. Unset or empty, no score is saved. */
  TICKET_SECRET?: string;
  /** The Turnstile widget's public key, handed to the page with each ticket. Unset or empty, no score is saved. */
  TURNSTILE_SITE_KEY?: string;
  /** The Turnstile widget's secret key. Unset or empty, no score is saved. */
  TURNSTILE_SECRET?: string;
}

/** What saving a score needs, from `Env`. */
interface SavingSettings {
  ticketSecret: string;
  turnstileSiteKey: string;
  turnstileSecret: string;
}

type Handler = (request: Request, env: Env, game: string) => Promise<Response>;

interface Route {
  /** The path, with the game's name as its one group. */
  path: RegExp;
  /** What the route answers, by method. `OPTIONS`, the preflight, is answered on every route. */
  handlers: ReadonlyMap<string, Handler>;
}

const MAX_BODY_BYTES = 8 * 1024;
const DEFAULT_LIMIT = 20;
const MAX_LIMIT = 50;
/** Far past any real leaderboard, and small enough to keep the parameter to seven digits. */
const MAX_OFFSET = 1_000_000;
const MAX_NICKNAME = 20;
/** Scores one address may store per 60 seconds. */
const RATE_LIMIT = 5;
/** A ticket older than this saves no score. */
const MAX_TICKET_AGE_MS = 86_400_000;
/** The longest token Turnstile gives out. */
const MAX_TURNSTILE_TOKEN = 2048;
const DEV_SALT = 'filipjelic-api-development-salt';
const FOREIGN_CALLER = "This API only answers the site's own pages.";
const NOT_SET_UP = 'Saving scores is not set up.';

const SCORES_PATH = /^\/api\/scores\/([^/]+)\/?$/;
const TICKETS_PATH = /^\/api\/tickets\/([^/]+)\/?$/;
// C0 and C1 control characters, and the bidirectional controls that can reorder the text around a name.
const CONTROL_CHARS = /[\p{Cc}\u202A-\u202E\u2066-\u2069]/gu;

let warnedAboutSalt = false;
let warnedAboutSaving = false;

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

/**
 * The request's `Origin` when it is allowed, otherwise `null`. Only that header earns `Access-Control-Allow-Origin`:
 * a request let in by `Sec-Fetch-Site` or `Referer` is same-origin and needs none.
 */
function allowedOrigin(request: Request, env: Env): string | null {
  const origin = request.headers.get('Origin');
  return origin && isAllowedOrigin(origin, env.ALLOWED_ORIGINS) ? origin : null;
}

function withCors(response: Response, origin: string | null): Response {
  response.headers.append('Vary', 'Origin');
  if (origin) response.headers.set('Access-Control-Allow-Origin', origin);
  return response;
}

/** The answer to a preflight for a route that answers `methods`. */
function preflight(origin: string | null, methods: string): Response {
  const response = new Response(null, { status: 204 });
  if (origin) {
    response.headers.set('Access-Control-Allow-Methods', methods);
    response.headers.set('Access-Control-Allow-Headers', 'Content-Type');
    response.headers.set('Access-Control-Max-Age', '86400');
  }
  return response;
}

function readLimit(url: URL): number | null {
  const raw = url.searchParams.get('limit');
  if (raw === null) return DEFAULT_LIMIT;
  if (!/^\d{1,2}$/.test(raw)) return null;
  const limit = Number(raw);
  return limit >= 1 && limit <= MAX_LIMIT ? limit : null;
}

/** Rows to skip from the top. No `offset` means 0; anything but a whole number up to `MAX_OFFSET` is `null`. */
function readOffset(url: URL): number | null {
  const raw = url.searchParams.get('offset');
  if (raw === null) return 0;
  if (!/^\d{1,7}$/.test(raw)) return null;
  const offset = Number(raw);
  return offset <= MAX_OFFSET ? offset : null;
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

/** The three settings saving a score needs, or `null` when any is unset or empty. There is no fallback for any. */
function savingSettings(env: Env): SavingSettings | null {
  const { TICKET_SECRET: ticketSecret, TURNSTILE_SITE_KEY: turnstileSiteKey, TURNSTILE_SECRET: turnstileSecret } = env;
  if (ticketSecret && turnstileSiteKey && turnstileSecret) return { ticketSecret, turnstileSiteKey, turnstileSecret };
  if (!warnedAboutSaving) {
    // Names only: the values are secrets.
    const missing = Object.entries({
      TICKET_SECRET: ticketSecret,
      TURNSTILE_SITE_KEY: turnstileSiteKey,
      TURNSTILE_SECRET: turnstileSecret,
    })
      .filter(([, value]) => !value)
      .map(([name]) => name);
    console.warn(`Saving scores is off until these are set: ${missing.join(', ')}. See README.md, "Deployment".`);
    warnedAboutSaving = true;
  }
  return null;
}

async function hashAddress(address: string, salt: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(`${salt}:${address}`));
  return [...new Uint8Array(digest)].map((byte) => byte.toString(16).padStart(2, '0')).join('');
}

async function getScores(request: Request, env: Env, game: string): Promise<Response> {
  const rules = getGame(game);
  if (!rules) return fail(404, 'Unknown game.');
  const url = new URL(request.url);
  const limit = readLimit(url);
  if (limit === null) return fail(400, `limit must be a whole number from 1 to ${MAX_LIMIT}.`);
  const offset = readOffset(url);
  if (offset === null) return fail(400, `offset must be a whole number from 0 to ${MAX_OFFSET}.`);

  // An offset past the end is not an error: the page is empty and `total` says where the end is.
  const { entries, total } = await listScores(env.DB, game, rules.order, limit, offset);
  return json({ data: entries.map((row, index) => ({ rank: offset + index + 1, ...row })), total });
}

/** A ticket for a game that has just started, and the key of the widget the page runs before saving its score. */
async function postTicket(_request: Request, env: Env, game: string): Promise<Response> {
  if (!getGame(game)) return fail(404, 'Unknown game.');
  const settings = savingSettings(env);
  if (!settings) return fail(503, NOT_SET_UP);

  // Nothing is stored: the signature proves the ticket is the Worker's, and the score it saves stores its id.
  const ticket = await issueTicket(settings.ticketSecret, game, Date.now());
  return json({ data: { ticket, siteKey: settings.turnstileSiteKey } }, 201);
}

async function postScore(request: Request, env: Env, game: string): Promise<Response> {
  const rules = getGame(game);
  if (!rules) return fail(404, 'Unknown game.');
  const settings = savingSettings(env);
  if (!settings) return fail(503, NOT_SET_UP);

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

  const fields = body as Record<string, unknown>;
  const nickname = readNickname(fields.nickname);
  if (nickname === null) return fail(400, `nickname must be 1 to ${MAX_NICKNAME} characters.`);

  const result = rules.validate(body);
  if (!result.ok) return fail(400, result.error);

  const ticket =
    typeof fields.ticket === 'string' ? await readTicket(settings.ticketSecret, game, fields.ticket) : null;
  if (ticket === null) return fail(400, 'ticket is missing or not valid.');
  // The ticket was issued at the game's first move, so a person cannot have played the moves sent in less time.
  const ticketAge = Date.now() - ticket.issuedAt;
  if (ticketAge < result.minPlayMs) return fail(400, 'Too soon after the game started. Try again in a few seconds.');
  if (ticketAge > MAX_TICKET_AGE_MS) {
    return fail(400, 'This game was started more than a day ago. Play again to save a score.');
  }

  const { turnstileToken } = fields;
  if (typeof turnstileToken !== 'string' || turnstileToken.length < 1 || turnstileToken.length > MAX_TURNSTILE_TOKEN) {
    return fail(400, 'turnstileToken is missing.');
  }

  const address = request.headers.get('CF-Connecting-IP');
  const ipHash = await hashAddress(address ?? 'unknown', ipSalt(env));
  if ((await recentCount(env.DB, ipHash)) >= RATE_LIMIT) {
    return fail(429, 'Too many scores from your address. Try again in a minute.', { 'Retry-After': '60' });
  }

  // Last before the insert: a token validates once, so Cloudflare is asked only when everything else is in order.
  const verdict = await verifyTurnstile(settings.turnstileSecret, turnstileToken, address);
  if (verdict === 'failed') return fail(403, 'The browser check failed. Try again.');
  if (verdict === 'unavailable') return fail(503, 'The browser check is unavailable. Try again.');

  const createdAt = await insertScore(env.DB, {
    game,
    nickname,
    score: result.score,
    durationMs: result.durationMs,
    meta: result.meta === undefined ? null : JSON.stringify(result.meta),
    ipHash,
    ticketId: ticket.id,
  });
  if (createdAt === null) return fail(409, "This game's score is already saved.");
  return json({ data: { nickname, score: result.score, durationMs: result.durationMs, createdAt } }, 201);
}

const ROUTES: readonly Route[] = [
  {
    path: SCORES_PATH,
    handlers: new Map([
      ['GET', getScores],
      ['POST', postScore],
    ]),
  },
  { path: TICKETS_PATH, handlers: new Map([['POST', postTicket]]) },
];

async function handle(request: Request, env: Env, origin: string | null): Promise<Response> {
  const { pathname } = new URL(request.url);
  for (const { path, handlers } of ROUTES) {
    const game = path.exec(pathname)?.[1];
    if (game === undefined) continue;

    const methods = [...handlers.keys(), 'OPTIONS'].join(', ');
    if (request.method === 'OPTIONS') return preflight(origin, methods);
    const handler = handlers.get(request.method);
    if (!handler) return fail(405, `Method ${request.method} is not allowed.`, { Allow: methods });
    return handler(request, env, game);
  }
  return fail(404, 'Not found.');
}

export default {
  async fetch(request, env): Promise<Response> {
    const { pathname } = new URL(request.url);
    // Only /api is the Worker's. Static files never run it, but an unmatched path can still arrive here.
    if (pathname !== '/api' && !pathname.startsWith('/api/')) return env.ASSETS.fetch(request);

    // Only the site's own pages get an answer, whatever the method. Nothing else runs for anyone else.
    const caller = callerOrigin(request);
    if (caller === null || !isAllowedOrigin(caller, env.ALLOWED_ORIGINS)) {
      return withCors(fail(403, FOREIGN_CALLER), null);
    }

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
