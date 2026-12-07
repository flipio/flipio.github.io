import { describe, expect, it } from 'vitest';
import { redirects, toRedirectsFile } from './redirects';

describe('toRedirectsFile', () => {
  it('writes a source with a trailing slash twice, with and without it', () => {
    expect(toRedirectsFile({ '/resume/': '/cv/' })).toBe('/resume/ /cv/ 301\n/resume /cv/ 301\n');
  });

  it('writes other sources once, in the order of the map', () => {
    expect(toRedirectsFile({ '/old.html': '/new/', '/': '/home/' })).toBe('/old.html /new/ 301\n/ /home/ 301\n');
  });

  it('ends every line in 301 and the file in one newline', () => {
    const file = toRedirectsFile(redirects);
    expect(file.endsWith('301\n')).toBe(true);
    expect(file.endsWith('\n\n')).toBe(false);
    for (const line of file.slice(0, -1).split('\n')) expect(line).toMatch(/^\S+ \S+ 301$/);
  });

  it('writes 14 lines for the site, two per redirect', () => {
    expect(toRedirectsFile(redirects).slice(0, -1).split('\n')).toHaveLength(14);
  });
});
