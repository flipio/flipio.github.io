import { describe, expect, it } from 'vitest';
import { PERFECT_GAME, SHORT_GAME } from '../../src/experiments/33traps/fixtures';
import { games, getGame } from './games';

const rules = games['33traps']!;

describe('getGame', () => {
  it('finds a known game', () => {
    expect(getGame('33traps')).toBe(rules);
  });

  it('ignores unknown names and inherited object keys', () => {
    expect(getGame('unknown')).toBeUndefined();
    expect(getGame('constructor')).toBeUndefined();
    expect(getGame('__proto__')).toBeUndefined();
    expect(getGame('toString')).toBeUndefined();
  });
});

describe('33traps validate', () => {
  it('ranks lower scores first', () => {
    expect(rules.order).toBe('asc');
  });

  it('accepts a finished legal game and scores it by the pegs left', () => {
    const result = rules.validate({ nickname: 'Filip', moves: PERFECT_GAME, durationMs: 93_000 });
    expect(result).toEqual({ ok: true, score: 1, durationMs: 93_000, meta: PERFECT_GAME, minPlayMs: 9_300 });
  });

  it('accepts a game that ended early, without a duration', () => {
    expect(rules.validate({ moves: SHORT_GAME })).toEqual({
      ok: true,
      score: 26,
      durationMs: null,
      meta: SHORT_GAME,
      minPlayMs: 1_800,
    });
    expect(rules.validate({ moves: SHORT_GAME, durationMs: null })).toMatchObject({ ok: true, durationMs: null });
  });

  it('accepts durations at both ends of the range', () => {
    expect(rules.validate({ moves: SHORT_GAME, durationMs: 0 })).toMatchObject({ ok: true, durationMs: 0 });
    expect(rules.validate({ moves: SHORT_GAME, durationMs: 86_400_000 })).toMatchObject({
      ok: true,
      durationMs: 86_400_000,
    });
  });

  it('keeps only the moves in meta, not other fields sent with them', () => {
    const moves = SHORT_GAME.map((move) => ({ ...move, note: 'extra' }));
    expect(rules.validate({ moves })).toMatchObject({ ok: true, meta: SHORT_GAME });
  });

  it('rejects an unfinished game', () => {
    const result = rules.validate({ moves: PERFECT_GAME.slice(0, 30) });
    expect(result).toEqual({ ok: false, error: expect.stringMatching(/not finished/) });
    expect(rules.validate({ moves: SHORT_GAME.slice(0, 5) }).ok).toBe(false);
  });

  it('rejects an illegal sequence and names the first illegal move', () => {
    const moves = [...PERFECT_GAME];
    moves[3] = { from: [3, 2], to: [3, 3] };
    expect(rules.validate({ moves })).toEqual({ ok: false, error: 'moves[3] is not a legal move.' });

    // A finished board reached by repeating a move is still illegal.
    expect(rules.validate({ moves: [...SHORT_GAME, SHORT_GAME[0]] }).ok).toBe(false);
  });

  it.each([
    ['null', null],
    ['an array', [PERFECT_GAME]],
    ['a string', 'moves'],
    ['no moves', { nickname: 'Filip' }],
    ['moves that are not a list', { moves: 'up' }],
    ['an empty move list', { moves: [] }],
    ['more than 31 moves', { moves: [...PERFECT_GAME, PERFECT_GAME[0]] }],
    ['a move without a target', { moves: [{ from: [1, 3] }] }],
    ['a position with one coordinate', { moves: [{ from: [1], to: [3, 3] }] }],
    ['a position with three coordinates', { moves: [{ from: [1, 3, 0], to: [3, 3] }] }],
    ['a coordinate that is text', { moves: [{ from: ['1', 3], to: [3, 3] }] }],
    ['a coordinate that is not whole', { moves: [{ from: [1.5, 3], to: [3, 3] }] }],
    ['a coordinate outside the grid', { moves: [{ from: [1, 3], to: [3, 7] }] }],
    ['a negative coordinate', { moves: [{ from: [-1, 3], to: [1, 3] }] }],
    ['a move that is a list', { moves: [[[1, 3], [3, 3]]] }],
  ])('rejects a malformed body: %s', (_name, body) => {
    expect(rules.validate(body)).toEqual({ ok: false, error: expect.any(String) });
  });

  it.each([
    ['negative', -1],
    ['over a day', 86_400_001],
    ['not whole', 1500.5],
    ['text', '1500'],
    ['a boolean', true],
  ])('rejects a duration that is %s', (_name, durationMs) => {
    expect(rules.validate({ moves: PERFECT_GAME, durationMs })).toEqual({
      ok: false,
      error: expect.stringMatching(/durationMs/),
    });
  });
});
