// Client for the scores API. The site finds it through PUBLIC_API_BASE, set at build time.
// Without it the game still plays; the leaderboard says it is unavailable and no score is offered.
import type { Move } from './engine';
import { PAGE_SIZE } from './paging';

export interface ScoreEntry {
  rank: number;
  nickname: string;
  score: number;
  durationMs: number | null;
  createdAt: string;
}

/** One page of the leaderboard, and how many scores there are in all. */
export interface ScorePage {
  scores: ScoreEntry[];
  total: number;
}

export interface SavedScore {
  nickname: string;
  score: number;
  durationMs: number | null;
  createdAt: string;
}

export interface ScoreSubmission {
  nickname: string;
  moves: readonly Move[];
  durationMs: number | null;
  /** The game's ticket, from `startGame`. */
  ticket: string;
  /** A token from the Turnstile widget, good for one submission. */
  turnstileToken: string;
}

/** What saving one game's score needs from the API. */
export interface GameTicket {
  ticket: string;
  /** The public key of the Turnstile widget to run before submitting. */
  siteKey: string;
}

/** Fired on `window` after a score is saved, so the leaderboard can reload. */
export const SCORES_CHANGED_EVENT = 'fj:33traps-scores-changed';

const GAME = '33traps';
const TIMEOUT_MS = 10_000;
const UNEXPECTED_REPLY = 'The leaderboard sent an unexpected reply.';

const configuredBase: unknown = import.meta.env.PUBLIC_API_BASE;
const base = typeof configuredBase === 'string' ? configuredBase.trim().replace(/\/+$/, '') : '';

export const apiConfigured = base !== '';

/** A failed request. `message` is fit to show to the player. */
export class ScoresApiError extends Error {
  readonly status: number | null;
  constructor(message: string, status: number | null = null) {
    super(message);
    this.name = 'ScoresApiError';
    this.status = status;
  }
}

/** A successful reply's body: `data`, and anything the API sends beside it, such as `total`. */
interface Reply {
  data: unknown;
  [field: string]: unknown;
}

async function request(path: string, init: RequestInit = {}): Promise<Reply> {
  if (!apiConfigured) throw new ScoresApiError('The scores API is not configured.');

  let response: Response;
  try {
    response = await fetch(`${base}${path}`, { ...init, signal: AbortSignal.timeout(TIMEOUT_MS) });
  } catch {
    throw new ScoresApiError('Could not reach the leaderboard. Try again.');
  }

  const body: unknown = await response.json().catch(() => null);
  if (!response.ok) {
    const error = typeof body === 'object' && body !== null && 'error' in body ? body.error : null;
    const message =
      response.status === 429
        ? 'Too many scores in a minute. Wait a moment and try again.'
        : typeof error === 'string' && response.status < 500
          ? error
          : 'Something went wrong on the leaderboard. Try again.';
    throw new ScoresApiError(message, response.status);
  }
  if (typeof body !== 'object' || body === null || !('data' in body)) {
    throw new ScoresApiError(UNEXPECTED_REPLY, response.status);
  }
  return body as Reply;
}

/** One page of the leaderboard, best first, counted from 1, with the number of all scores. */
export async function getScores(page = 1): Promise<ScorePage> {
  const { data, total } = await request(`/scores/${GAME}?limit=${PAGE_SIZE}&offset=${(page - 1) * PAGE_SIZE}`);
  if (!Array.isArray(data) || typeof total !== 'number' || !Number.isInteger(total) || total < 0) {
    throw new ScoresApiError(UNEXPECTED_REPLY);
  }
  return { scores: data as ScoreEntry[], total };
}

const isFilledText = (value: unknown): value is string => typeof value === 'string' && value !== '';

/** Asks for the ticket of a game that has just started. */
export async function startGame(): Promise<GameTicket> {
  const { data } = await request(`/tickets/${GAME}`, { method: 'POST' });
  const { ticket, siteKey } = (typeof data === 'object' && data !== null ? data : {}) as Record<string, unknown>;
  if (!isFilledText(ticket) || !isFilledText(siteKey)) throw new ScoresApiError(UNEXPECTED_REPLY);
  return { ticket, siteKey };
}

/** Sends a finished game. The API replays the moves and computes the score itself. */
export async function submitScore({
  nickname,
  moves,
  durationMs,
  ticket,
  turnstileToken,
}: ScoreSubmission): Promise<SavedScore> {
  const { data } = await request(`/scores/${GAME}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(
      durationMs === null
        ? { nickname, moves, ticket, turnstileToken }
        : { nickname, moves, durationMs, ticket, turnstileToken },
    ),
  });
  window.dispatchEvent(new Event(SCORES_CHANGED_EVENT));
  return data as SavedScore;
}
