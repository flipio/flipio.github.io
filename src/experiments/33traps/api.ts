// Client for the scores API. The site finds it through PUBLIC_API_BASE, set at build time.
// Without it the game still plays; the leaderboard says it is unavailable and no score is offered.
import type { Move } from './engine';

export interface ScoreEntry {
  rank: number;
  nickname: string;
  score: number;
  durationMs: number | null;
  createdAt: string;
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
}

/** Fired on `window` after a score is saved, so the leaderboard can reload. */
export const SCORES_CHANGED_EVENT = 'fj:33traps-scores-changed';

const GAME = '33traps';
const LEADERBOARD_SIZE = 20;
const TIMEOUT_MS = 10_000;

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

async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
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
    throw new ScoresApiError('The leaderboard sent an unexpected reply.', response.status);
  }
  return body.data as T;
}

/** The top of the leaderboard, best first. */
export function getScores(): Promise<ScoreEntry[]> {
  return request<ScoreEntry[]>(`/scores/${GAME}?limit=${LEADERBOARD_SIZE}`);
}

/** Sends a finished game. The API replays the moves and computes the score itself. */
export async function submitScore({ nickname, moves, durationMs }: ScoreSubmission): Promise<SavedScore> {
  const saved = await request<SavedScore>(`/scores/${GAME}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(durationMs === null ? { nickname, moves } : { nickname, moves, durationMs }),
  });
  window.dispatchEvent(new Event(SCORES_CHANGED_EVENT));
  return saved;
}
