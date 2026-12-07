// The old site's addresses and where they live now. astro.config.ts gives them to Astro (dev server and
// HTML fallback pages) and writes them to dist/_redirects, which Cloudflare answers with real 301s.

export const redirects: Record<string, string> = {
  '/comparing-arrays-in-js/': '/blog/comparing-arrays-in-js/',
  '/logging-log-rotate-in-nodejs/': '/blog/logging-log-rotate-in-nodejs/',
  '/sorting-array-of-objects-by-template/': '/blog/sorting-array-of-objects-by-template/',
  '/dive-into-typescript-decorators/': '/blog/dive-into-typescript-decorators/',
  '/tags/': '/blog/',
  '/resume/': '/cv/',
  '/33traps/': '/experiments/33traps/',
};

/**
 * The rules in Cloudflare's `_redirects` format, `<from> <to> 301`, one line each and in the map's order.
 * A source ending in `/` also gets a line without the slash, so `/resume` reaches `/cv/` in one hop.
 */
export function toRedirectsFile(map: Record<string, string>): string {
  const lines: string[] = [];
  for (const [from, to] of Object.entries(map)) {
    lines.push(`${from} ${to} 301`);
    if (from.length > 1 && from.endsWith('/')) lines.push(`${from.slice(0, -1)} ${to} 301`);
  }
  return lines.map((line) => `${line}\n`).join('');
}
