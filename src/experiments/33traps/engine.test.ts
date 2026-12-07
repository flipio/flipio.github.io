import { describe, expect, it } from 'vitest';
import {
  applyMove,
  initialBoard,
  isFinished,
  isLegal,
  jumped,
  legalMoves,
  pegsLeft,
  replay,
  type Board,
  type Cell,
  type Move,
  type Pos,
} from './engine';
import { PERFECT_GAME, SHORT_GAME } from './fixtures';

const move = (from: Pos, to: Pos): Move => ({ from, to });

/** The starting board with the listed holes emptied and the listed holes filled. */
function boardWith({ empty = [], peg = [] }: { empty?: Pos[]; peg?: Pos[] }): Board {
  const cells: Cell[][] = initialBoard().map((row) => [...row]);
  const set = ([row, col]: Pos, cell: Cell) => {
    const cellsRow = cells[row];
    if (!cellsRow || cellsRow[col] === null) throw new Error(`${row},${col} is not on the board`);
    cellsRow[col] = cell;
  };
  empty.forEach((pos) => set(pos, 'empty'));
  peg.forEach((pos) => set(pos, 'peg'));
  return cells;
}

describe('initialBoard', () => {
  const board = initialBoard();

  it('is the 33-hole cross on a 7 x 7 grid', () => {
    expect(board).toHaveLength(7);
    board.forEach((row) => expect(row).toHaveLength(7));
    expect(board.flat().filter((cell) => cell !== null)).toHaveLength(33);
    expect(board[0]?.[0]).toBeNull();
    expect(board[1]?.[5]).toBeNull();
    expect(board[6]?.[6]).toBeNull();
  });

  it('has 32 pegs and an empty centre', () => {
    expect(pegsLeft(board)).toBe(32);
    expect(board[3]?.[3]).toBe('empty');
  });

  it('has exactly four legal moves, all into the centre', () => {
    expect(legalMoves(board)).toEqual([
      move([1, 3], [3, 3]),
      move([3, 1], [3, 3]),
      move([3, 5], [3, 3]),
      move([5, 3], [3, 3]),
    ]);
    expect(isFinished(board)).toBe(false);
  });

  it('returns a fresh board each time', () => {
    expect(initialBoard()).not.toBe(initialBoard());
    expect(initialBoard()).toEqual(initialBoard());
  });
});

describe('jumped', () => {
  it('is the hole between two holes in a straight line', () => {
    expect(jumped(move([3, 1], [3, 3]))).toEqual([3, 2]);
    expect(jumped(move([3, 5], [3, 3]))).toEqual([3, 4]);
    expect(jumped(move([1, 3], [3, 3]))).toEqual([2, 3]);
    expect(jumped(move([5, 3], [3, 3]))).toEqual([4, 3]);
  });

  it('is null for anything but a straight jump of two', () => {
    expect(jumped(move([3, 3], [3, 3]))).toBeNull();
    expect(jumped(move([3, 2], [3, 3]))).toBeNull();
    expect(jumped(move([3, 0], [3, 3]))).toBeNull();
    expect(jumped(move([2, 2], [4, 4]))).toBeNull();
  });
});

describe('isLegal', () => {
  const start = initialBoard();

  it('accepts a peg jumping a peg into an empty hole', () => {
    expect(isLegal(start, move([3, 1], [3, 3]))).toBe(true);
    expect(isLegal(start, move([1, 3], [3, 3]))).toBe(true);
  });

  it('rejects a diagonal jump', () => {
    const board = boardWith({ empty: [[2, 2]], peg: [[3, 3]] });
    expect(isLegal(board, move([4, 4], [2, 2]))).toBe(false);
  });

  it('rejects a move of distance 1 or 3', () => {
    expect(isLegal(start, move([3, 2], [3, 3]))).toBe(false);
    expect(isLegal(start, move([3, 0], [3, 3]))).toBe(false);
    expect(isLegal(start, move([0, 3], [3, 3]))).toBe(false);
  });

  it('rejects a jump over an empty hole', () => {
    const board = boardWith({ empty: [[3, 4], [3, 5]], peg: [[3, 3]] });
    expect(isLegal(board, move([3, 3], [3, 5]))).toBe(false);
    expect(isLegal(board, move([3, 6], [3, 4]))).toBe(false);
  });

  it('rejects a jump onto a peg', () => {
    expect(isLegal(start, move([3, 0], [3, 2]))).toBe(false);
    expect(isLegal(start, move([0, 3], [2, 3]))).toBe(false);
  });

  it('rejects a jump off the board', () => {
    // Into a corner of the grid that is not part of the cross
    expect(isLegal(start, move([3, 1], [1, 1]))).toBe(false);
    // Out of the grid
    expect(isLegal(start, move([3, 1], [3, -1]))).toBe(false);
    expect(isLegal(start, move([3, 5], [3, 7]))).toBe(false);
    expect(isLegal(start, move([1, 3], [-1, 3]))).toBe(false);
    // From outside the cross, and between holes
    expect(isLegal(boardWith({ empty: [[2, 0]] }), move([0, 0], [2, 0]))).toBe(false);
    expect(isLegal(start, move([3, 1.5], [3, 3.5]))).toBe(false);
  });

  it('rejects a jump from a hole without a peg', () => {
    const board = boardWith({ empty: [[3, 5]] });
    expect(isLegal(board, move([3, 5], [3, 3]))).toBe(false);
  });
});

describe('applyMove', () => {
  it('moves the peg and removes the one it jumped', () => {
    const board = applyMove(initialBoard(), move([3, 1], [3, 3]));
    expect(board[3]?.slice(0, 4)).toEqual(['peg', 'empty', 'empty', 'peg']);
    expect(pegsLeft(board)).toBe(31);
  });

  it('does not mutate its input', () => {
    const board = initialBoard();
    const before = JSON.stringify(board);
    const after = applyMove(board, move([5, 3], [3, 3]));
    expect(JSON.stringify(board)).toBe(before);
    expect(after).not.toBe(board);
    expect(after[3]).not.toBe(board[3]);
  });

  it('throws on an illegal move', () => {
    expect(() => applyMove(initialBoard(), move([3, 2], [3, 3]))).toThrow(/Illegal move/);
  });
});

describe('replay', () => {
  it('plays the recorded perfect game to one peg in the centre, with no move left', () => {
    expect(PERFECT_GAME).toHaveLength(31);
    const result = replay(PERFECT_GAME);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(pegsLeft(result.board)).toBe(1);
    expect(result.board[3]?.[3]).toBe('peg');
    expect(isFinished(result.board)).toBe(true);
  });

  it('plays the recorded short game to a finished board with 26 pegs', () => {
    const result = replay(SHORT_GAME);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(pegsLeft(result.board)).toBe(26);
    expect(isFinished(result.board)).toBe(true);
  });

  it('is not finished part way through', () => {
    const result = replay(PERFECT_GAME.slice(0, 10));
    expect(result.ok && isFinished(result.board)).toBe(false);
  });

  it('returns the starting board for no moves', () => {
    expect(replay([])).toEqual({ ok: true, board: initialBoard() });
  });

  it('reports the index of the first illegal move', () => {
    expect(replay([move([3, 2], [3, 3])])).toEqual({ ok: false, at: 0 });

    const broken = [...PERFECT_GAME];
    broken[5] = move([0, 0], [0, 2]);
    broken[9] = move([3, 3], [3, 3]);
    expect(replay(broken)).toEqual({ ok: false, at: 5 });

    // Playing the first move twice: the second time its peg is gone.
    expect(replay([PERFECT_GAME[0]!, PERFECT_GAME[0]!])).toEqual({ ok: false, at: 1 });
  });
});
