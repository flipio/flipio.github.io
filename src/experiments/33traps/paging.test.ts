import { describe, expect, it } from 'vitest';
import { pageCount, PAGE_SIZE } from './paging';

describe('pageCount', () => {
  it('pages ten scores at a time', () => {
    expect(PAGE_SIZE).toBe(10);
  });

  it.each([
    [0, 1],
    [1, 1],
    [10, 1],
    [11, 2],
    [20, 2],
    [21, 3],
  ])('%i scores make %i page(s)', (total, pages) => {
    expect(pageCount(total)).toBe(pages);
  });
});
