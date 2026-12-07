import { describe, expect, it } from 'vitest';
import { callerOrigin, isAllowedOrigin } from './origins';

// A list with both kinds of entry: exact origins, and hosts allowed on any port
const ALLOWED =
  'https://filipjelic.com,https://www.filipjelic.com,https://flipio.github.io,http://localhost:*,http://127.0.0.1:*';

describe('isAllowedOrigin', () => {
  it('allows the local dev server on any port', () => {
    expect(isAllowedOrigin('http://localhost:4321', ALLOWED)).toBe(true);
    expect(isAllowedOrigin('http://localhost:4322', ALLOWED)).toBe(true);
    expect(isAllowedOrigin('http://127.0.0.1:4330', ALLOWED)).toBe(true);
  });

  it.each([
    ['no port', 'http://localhost'],
    ['an empty port', 'http://localhost:'],
    ['a port that is not a number', 'http://localhost:12ab'],
    ['a host that only starts like the port', 'http://localhost:4321.evil.com'],
    ['a host that only starts like localhost', 'http://localhost.evil.com:4321'],
    ['another scheme', 'https://localhost:4321'],
    ['another host', 'http://evil.com'],
    ['the wildcard itself', 'http://localhost:*'],
  ])('refuses an any-port entry with %s', (_name, origin) => {
    expect(isAllowedOrigin(origin, ALLOWED)).toBe(false);
  });

  it('matches every other entry exactly', () => {
    expect(isAllowedOrigin('https://filipjelic.com', ALLOWED)).toBe(true);
    expect(isAllowedOrigin('https://www.filipjelic.com', ALLOWED)).toBe(true);
    expect(isAllowedOrigin('https://flipio.github.io', ALLOWED)).toBe(true);
    expect(isAllowedOrigin('https://filipjelic.com:8443', ALLOWED)).toBe(false);
    expect(isAllowedOrigin('https://filipjelic.com.evil.com', ALLOWED)).toBe(false);
    expect(isAllowedOrigin('http://filipjelic.com', ALLOWED)).toBe(false);
  });

  it('ignores spaces and empty entries in the list', () => {
    expect(isAllowedOrigin('https://filipjelic.com', ' https://filipjelic.com , ,http://localhost:* ')).toBe(true);
    expect(isAllowedOrigin('http://localhost:4321', ' https://filipjelic.com , ,http://localhost:* ')).toBe(true);
    expect(isAllowedOrigin('', ',,')).toBe(false);
  });

  it('allows nothing when the list is empty or missing', () => {
    expect(isAllowedOrigin('https://filipjelic.com', '')).toBe(false);
    expect(isAllowedOrigin('https://filipjelic.com', undefined)).toBe(false);
    expect(isAllowedOrigin('http://localhost:4321', undefined)).toBe(false);
  });
});

describe('callerOrigin', () => {
  const SITE = 'https://filipjelic.com';
  const PAGE = `${SITE}/experiments/33traps/`;

  /** A request to the scores API at `url` with these headers and no others. */
  const request = (headers: Record<string, string>, url = `${SITE}/api/scores/33traps`) =>
    new Request(url, { headers });

  it('takes the Origin header', () => {
    expect(callerOrigin(request({ Origin: SITE }))).toBe(SITE);
    expect(callerOrigin(request({ Origin: 'https://evil.example' }))).toBe('https://evil.example');
  });

  it('takes the Origin header over a contradicting Sec-Fetch-Site and Referer', () => {
    const headers = { Origin: 'https://evil.example', 'Sec-Fetch-Site': 'same-origin', Referer: PAGE };
    expect(callerOrigin(request(headers))).toBe('https://evil.example');
  });

  it('gives null for Origin: null, whatever else is sent', () => {
    expect(callerOrigin(request({ Origin: 'null' }))).toBeNull();
    expect(callerOrigin(request({ Origin: 'null', 'Sec-Fetch-Site': 'same-origin', Referer: PAGE }))).toBeNull();
  });

  it('takes the origin of the request itself for Sec-Fetch-Site: same-origin', () => {
    expect(callerOrigin(request({ 'Sec-Fetch-Site': 'same-origin' }))).toBe(SITE);
    expect(callerOrigin(request({ 'Sec-Fetch-Site': 'same-origin' }, 'http://127.0.0.1:8791/api/scores/33traps'))).toBe(
      'http://127.0.0.1:8791',
    );
  });

  it.each(['none', 'cross-site', 'same-site'])('gives null for Sec-Fetch-Site: %s', (site) => {
    expect(callerOrigin(request({ 'Sec-Fetch-Site': site }))).toBeNull();
  });

  it('gives null for a Sec-Fetch-Site other than same-origin even with a Referer from the site', () => {
    expect(callerOrigin(request({ 'Sec-Fetch-Site': 'cross-site', Referer: PAGE }))).toBeNull();
    expect(callerOrigin(request({ 'Sec-Fetch-Site': 'none', Referer: PAGE }))).toBeNull();
  });

  it('takes only the origin of a Referer, without its path and query', () => {
    expect(callerOrigin(request({ Referer: `${PAGE}?page=2#scores` }))).toBe(SITE);
    expect(callerOrigin(request({ Referer: 'http://127.0.0.1:8791/experiments/33traps/' }))).toBe(
      'http://127.0.0.1:8791',
    );
  });

  it.each([
    ['not a URL', 'not a url'],
    ['a scheme other than http and https', 'ftp://filipjelic.com/'],
    ['an opaque origin', 'about:blank'],
  ])('gives null for a Referer that is %s', (_name, referer) => {
    expect(callerOrigin(request({ Referer: referer }))).toBeNull();
  });

  it('gives null without any of these headers', () => {
    expect(callerOrigin(request({}))).toBeNull();
  });
});
