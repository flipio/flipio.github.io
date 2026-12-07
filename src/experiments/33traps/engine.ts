// 33 Traps: peg solitaire on the English 33-hole board.
// One rules implementation for the browser and the scores API, so it has no imports.

export type Cell = 'peg' | 'empty' | null; // null: not part of the board
export type Board = readonly (readonly Cell[])[]; // 7 x 7
export type Pos = readonly [row: number, col: number];
export type Move = { from: Pos; to: Pos };

const SIZE = 7;

// The layout of GAME_MATRIX in the Vue app: 1 a peg, 2 the empty centre, 0 not part of the board.
const LAYOUT: readonly (readonly (0 | 1 | 2)[])[] = [
  [0, 0, 1, 1, 1, 0, 0],
  [0, 0, 1, 1, 1, 0, 0],
  [1, 1, 1, 1, 1, 1, 1],
  [1, 1, 1, 2, 1, 1, 1],
  [1, 1, 1, 1, 1, 1, 1],
  [0, 0, 1, 1, 1, 0, 0],
  [0, 0, 1, 1, 1, 0, 0],
];

const STEPS: readonly Pos[] = [
  [-2, 0],
  [2, 0],
  [0, -2],
  [0, 2],
];

/** The starting position: 32 pegs around an empty centre. */
export function initialBoard(): Board {
  return LAYOUT.map((row) => row.map((value): Cell => (value === 1 ? 'peg' : value === 2 ? 'empty' : null)));
}

const inRange = (value: number): boolean => Number.isInteger(value) && value >= 0 && value < SIZE;

/** The cell at `pos`, or `undefined` when `pos` is outside the 7 x 7 grid. */
function cellAt(board: Board, [row, col]: Pos): Cell | undefined {
  if (!inRange(row) || !inRange(col)) return undefined;
  return board[row]?.[col];
}

/** The position a move jumps over: a straight line of exactly two steps. `null` for any other move. */
export function jumped({ from, to }: Move): Pos | null {
  const [fromRow, fromCol] = from;
  const [toRow, toCol] = to;
  if (fromRow === toRow && Math.abs(toCol - fromCol) === 2) return [fromRow, Math.min(fromCol, toCol) + 1];
  if (fromCol === toCol && Math.abs(toRow - fromRow) === 2) return [Math.min(fromRow, toRow) + 1, fromCol];
  return null;
}

/** A peg jumps over a neighbouring peg into the empty hole straight behind it. */
export function isLegal(board: Board, move: Move): boolean {
  const over = jumped(move);
  return (
    over !== null &&
    cellAt(board, move.from) === 'peg' &&
    cellAt(board, over) === 'peg' &&
    cellAt(board, move.to) === 'empty'
  );
}

/** The board after `move`, as a new board. Throws on an illegal move. */
export function applyMove(board: Board, move: Move): Board {
  const over = jumped(move);
  if (over === null || !isLegal(board, move)) {
    throw new Error(`Illegal move from ${move.from.join(',')} to ${move.to.join(',')}`);
  }
  const next = board.map((row) => [...row]);
  const set = ([row, col]: Pos, cell: Cell): void => {
    const cells = next[row];
    if (cells) cells[col] = cell;
  };
  set(move.from, 'empty');
  set(over, 'empty');
  set(move.to, 'peg');
  return next;
}

/** Every legal move, in board order (row, then column, then up, down, left, right). */
export function legalMoves(board: Board): Move[] {
  const moves: Move[] = [];
  board.forEach((cells, row) => {
    cells.forEach((cell, col) => {
      if (cell !== 'peg') return;
      for (const [dRow, dCol] of STEPS) {
        const move: Move = { from: [row, col], to: [row + dRow, col + dCol] };
        if (isLegal(board, move)) moves.push(move);
      }
    });
  });
  return moves;
}

/** The score: pegs still on the board. Lower is better; 1 is a perfect game. */
export function pegsLeft(board: Board): number {
  return board.reduce((count, cells) => count + cells.filter((cell) => cell === 'peg').length, 0);
}

/** The game is over when no legal move remains. */
export function isFinished(board: Board): boolean {
  return legalMoves(board).length === 0;
}

/** Plays `moves` from the starting position. Reports the index of the first illegal move. */
export function replay(moves: readonly Move[]): { ok: true; board: Board } | { ok: false; at: number } {
  let board = initialBoard();
  for (const [at, move] of moves.entries()) {
    if (!isLegal(board, move)) return { ok: false, at };
    board = applyMove(board, move);
  }
  return { ok: true, board };
}
