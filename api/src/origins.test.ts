import { describe, expect, it } from 'vitest';
import { isAllowedOrigin } from './origins';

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
