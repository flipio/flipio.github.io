// Cloudflare Turnstile: asks Cloudflare whether a token from the widget on the score form is genuine.
// A token validates once, so this is asked only when everything else about a score is in order.

const SITEVERIFY_URL = 'https://challenges.cloudflare.com/turnstile/v0/siteverify';
const TIMEOUT_MS = 5000;
/** Codes that say nothing about the token: Cloudflare could not decide, or the Worker's secret is missing or wrong. */
const NO_VERDICT_CODES = new Set(['internal-error', 'missing-input-secret', 'invalid-input-secret']);
const SECRET_CODES = new Set(['missing-input-secret', 'invalid-input-secret']);

/** `passed`: Cloudflare vouches for the token. `failed`: it does not. `unavailable`: no verdict could be had. */
export type TurnstileVerdict = 'passed' | 'failed' | 'unavailable';

/** Asks Cloudflare about `token`. Never throws, and never logs the secret or the token. */
export async function verifyTurnstile(
  secret: string,
  token: string,
  remoteIp: string | null,
): Promise<TurnstileVerdict> {
  const body: Record<string, string> = { secret, response: token };
  if (remoteIp !== null) body.remoteip = remoteIp;

  let reply: unknown;
  try {
    const response = await fetch(SITEVERIFY_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    reply = await response.json();
  } catch {
    // No answer in time, no connection, or a reply that is not JSON.
    return 'unavailable';
  }

  if (typeof reply !== 'object' || reply === null) return 'unavailable';
  const { success, 'error-codes': errorCodes } = reply as { success?: unknown; 'error-codes'?: unknown };
  if (typeof success !== 'boolean') return 'unavailable';
  if (success) return 'passed';

  const codes: string[] = Array.isArray(errorCodes)
    ? errorCodes.filter((code: unknown): code is string => typeof code === 'string')
    : [];
  if (codes.some((code) => SECRET_CODES.has(code))) {
    console.error('Turnstile refused the secret: TURNSTILE_SECRET is missing or wrong.');
  }
  return codes.some((code) => NO_VERDICT_CODES.has(code)) ? 'unavailable' : 'failed';
}
