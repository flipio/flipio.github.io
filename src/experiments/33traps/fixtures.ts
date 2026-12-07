// Recorded games for the engine and API tests. The tests replay each one to prove it.
import type { Move } from './engine';

/** A perfect game: 31 moves that leave one peg, in the centre. */
export const PERFECT_GAME: readonly Move[] = [
  { from: [1, 3], to: [3, 3] },
  { from: [2, 1], to: [2, 3] },
  { from: [0, 2], to: [2, 2] },
  { from: [0, 4], to: [0, 2] },
  { from: [2, 3], to: [2, 1] },
  { from: [2, 0], to: [2, 2] },
  { from: [2, 4], to: [0, 4] },
  { from: [2, 6], to: [2, 4] },
  { from: [3, 2], to: [1, 2] },
  { from: [0, 2], to: [2, 2] },
  { from: [3, 0], to: [3, 2] },
  { from: [3, 2], to: [1, 2] },
  { from: [3, 4], to: [1, 4] },
  { from: [0, 4], to: [2, 4] },
  { from: [3, 6], to: [3, 4] },
  { from: [3, 4], to: [1, 4] },
  { from: [5, 2], to: [3, 2] },
  { from: [4, 0], to: [4, 2] },
  { from: [4, 2], to: [2, 2] },
  { from: [1, 2], to: [3, 2] },
  { from: [3, 2], to: [3, 4] },
  { from: [4, 4], to: [2, 4] },
  { from: [1, 4], to: [3, 4] },
  { from: [4, 6], to: [4, 4] },
  { from: [4, 3], to: [4, 5] },
  { from: [6, 4], to: [4, 4] },
  { from: [3, 4], to: [5, 4] },
  { from: [6, 2], to: [6, 4] },
  { from: [6, 4], to: [4, 4] },
  { from: [4, 5], to: [4, 3] },
  { from: [5, 3], to: [3, 3] },
];

/** The shortest game that ends: six moves leave 26 pegs and no legal move. */
export const SHORT_GAME: readonly Move[] = [
  { from: [1, 3], to: [3, 3] },
  { from: [4, 3], to: [2, 3] },
  { from: [3, 1], to: [3, 3] },
  { from: [3, 4], to: [3, 2] },
  { from: [3, 6], to: [3, 4] },
  { from: [6, 3], to: [4, 3] },
];
