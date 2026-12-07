// Which page a request comes from, and whether that page's origin is in the ALLOWED_ORIGINS variable.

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

/**
 * The origin of the page a request comes from, as far as the browser says. `null` when it does not say.
 * A page cannot set these headers; a program that is not a browser can.
 */
export function callerOrigin(request: Request): string | null {
  // Sent on every cross-origin request and on same-origin POSTs. Sandboxed pages send the literal `null`.
  const origin = request.headers.get('Origin');
  if (origin !== null) return origin === 'null' ? null : origin;

  // A same-origin GET has no `Origin`. Any other value of this header means the page is not the request's own.
  const fetchSite = request.headers.get('Sec-Fetch-Site');
  if (fetchSite !== null) return fetchSite === 'same-origin' ? new URL(request.url).origin : null;

  // Browsers older than `Sec-Fetch-Site`, such as Safari before 16.4, still name the page in `Referer`.
  return refererOrigin(request.headers.get('Referer'));
}

/** The origin of an `http:` or `https:` address, the only kind a page of the site has. `null` for anything else. */
function refererOrigin(referer: string | null): string | null {
  if (!referer) return null;
  let url: URL;
  try {
    url = new URL(referer);
  } catch {
    return null;
  }
  return url.protocol === 'http:' || url.protocol === 'https:' ? url.origin : null;
}
