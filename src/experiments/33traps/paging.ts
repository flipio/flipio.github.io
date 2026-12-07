// Paging of the leaderboard, shared by the list on the page and the dialog with every score.

/** Scores on one page: the list on the page and each page of the dialog. */
export const PAGE_SIZE = 10;

/** How many pages `total` scores make. Never less than one. */
export function pageCount(total: number, size: number = PAGE_SIZE): number {
  return Math.max(1, Math.ceil(total / size));
}
