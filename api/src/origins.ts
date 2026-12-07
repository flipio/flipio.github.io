// Which browser origins may call the API, from the ALLOWED_ORIGINS variable.

/** Ports as browsers write them in an `Origin` header: digits only, never empty. */
const PORT = /^\d{1,5}$/;

/**
 * Whether `origin` is allowed by `allowed`, a comma-separated list of origins.
 * An entry ending in `:*`, such as `http://localhost:*`, allows that scheme and host on any numeric port,
 * so the site's dev server works on whichever port it gets. Every other entry must match exactly.
 * An empty or missing list allows nothing.
 */
export function isAllowedOrigin(origin: string, allowed: string | undefined): boolean {
  if (!allowed) return false;
  return allowed
    .split(',')
    .map((entry) => entry.trim())
    .filter((entry) => entry !== '')
    .some((entry) => matches(entry, origin));
}

function matches(entry: string, origin: string): boolean {
  if (!entry.endsWith(':*')) return origin === entry;
  const prefix = entry.slice(0, -1); // keeps the colon: `http://localhost:`
  return origin.startsWith(prefix) && PORT.test(origin.slice(prefix.length));
}
