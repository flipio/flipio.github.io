// The games the API keeps scores for. Each one checks a submission and computes its score,
// so a client can only send what happened, never the result.
import { isFinished, pegsLeft, replay, type Move, type Pos } from '../../src/experiments/33traps/engine';

export type Validation =
  | {
      ok: true;
      score: number;
      durationMs: number | null;
      meta: unknown;
      /** The least time, in ms, a person needs to play what was sent. */
      minPlayMs: number;
    }
  | { ok: false; error: string };

export interface GameRules {
  /** `asc`: lower scores rank first. */
  order: 'asc' | 'desc';
  validate(body: unknown): Validation;
}

const MAX_DURATION_MS = 86_400_000;
/** The least time a person needs for one move: a move is two clicks or key presses. */
const MIN_MS_PER_MOVE = 300;
const MAX_MOVES = 31;
const BOARD_SIZE = 7;

const invalid = (error: string): Validation => ({ ok: false, error });

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

/** `durationMs` is optional. When sent it is a whole number of milliseconds, at most a day. */
function readDuration(body: Record<string, unknown>): { ok: true; value: number | null } | { ok: false } {
  const value = body.durationMs;
  if (value === undefined || value === null) return { ok: true, value: null };
  if (typeof value === 'number' && Number.isInteger(value) && value >= 0 && value <= MAX_DURATION_MS) {
    return { ok: true, value };
  }
  return { ok: false };
}

function readPos(value: unknown): Pos | null {
  if (!Array.isArray(value) || value.length !== 2) return null;
  const [row, col] = value as unknown[];
  const inGrid = (n: unknown): n is number => typeof n === 'number' && Number.isInteger(n) && n >= 0 && n < BOARD_SIZE;
  return inGrid(row) && inGrid(col) ? [row, col] : null;
}

/** A move as `{ from: [row, col], to: [row, col] }`, copied so nothing else from the body is kept. */
function readMove(value: unknown): Move | null {
  if (!isRecord(value)) return null;
  const from = readPos(value.from);
  const to = readPos(value.to);
  return from && to ? { from, to } : null;
}

const thirtyThreeTraps: GameRules = {
  order: 'asc',
  validate(body) {
    if (!isRecord(body)) return invalid('The body must be a JSON object.');

    const { moves } = body;
    if (!Array.isArray(moves) || moves.length < 1 || moves.length > MAX_MOVES) {
      return invalid(`moves must be a list of 1 to ${MAX_MOVES} moves.`);
    }
    const parsed: Move[] = [];
    for (const [index, value] of moves.entries()) {
      const move = readMove(value);
      if (!move) return invalid(`moves[${index}] must look like { "from": [row, col], "to": [row, col] }.`);
      parsed.push(move);
    }

    const result = replay(parsed);
    if (!result.ok) return invalid(`moves[${result.at}] is not a legal move.`);
    if (!isFinished(result.board)) return invalid('The game is not finished: legal moves remain.');

    const duration = readDuration(body);
    if (!duration.ok) return invalid(`durationMs must be a whole number from 0 to ${MAX_DURATION_MS}.`);

    return {
      ok: true,
      score: pegsLeft(result.board),
      durationMs: duration.value,
      meta: parsed,
      minPlayMs: parsed.length * MIN_MS_PER_MOVE,
    };
  },
};

export const games: Record<string, GameRules> = {
  '33traps': thirtyThreeTraps,
};

/** The rules for `name`, or `undefined`. Only the games' own keys count, never `constructor` and the like. */
export function getGame(name: string): GameRules | undefined {
  return Object.hasOwn(games, name) ? games[name] : undefined;
}
