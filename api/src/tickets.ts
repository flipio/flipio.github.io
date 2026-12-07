// Game tickets. The page asks for one when a game starts and sends it with the score. A ticket is the time it was
// issued and a random id, signed by the Worker for one game, so it cannot be made up, and nothing is stored when it
// is issued. The id is stored with the score the ticket saves, which is how one ticket saves one score.

export interface Ticket {
  /** 32 hex characters, random. Stored with the score the ticket saves. */
  id: string;
  /** When the ticket was issued, in ms since the epoch. */
  issuedAt: number;
}

// `<issuedAt>.<id>.<signature>`: 13 decimal digits, 32 and 64 lower-case hex characters. Nothing else, not even
// white space around it.
const TICKET_FORMAT = /^(\d{13})\.([0-9a-f]{32})\.([0-9a-f]{64})$/;
const ID_BYTES = 16;

const toHex = (bytes: Uint8Array): string => [...bytes].map((byte) => byte.toString(16).padStart(2, '0')).join('');

/** Bytes from lower-case hex text the format has already checked. */
function fromHex(hex: string): Uint8Array<ArrayBuffer> {
  const bytes = new Uint8Array(hex.length / 2);
  for (let index = 0; index < bytes.length; index += 1) {
    bytes[index] = parseInt(hex.slice(index * 2, index * 2 + 2), 16);
  }
  return bytes;
}

function hmacKey(secret: string): Promise<CryptoKey> {
  return crypto.subtle.importKey('raw', new TextEncoder().encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, [
    'sign',
    'verify',
  ]);
}

/** What the signature covers. The game is not written in the ticket: it is bound by the signature alone. */
const signedText = (game: string, issuedAt: string, id: string): Uint8Array =>
  new TextEncoder().encode(`${game}:${issuedAt}:${id}`);

/** A ticket for one game of `game`, issued at `now`. */
export async function issueTicket(secret: string, game: string, now: number): Promise<string> {
  const issuedAt = String(Math.floor(now)).padStart(13, '0');
  if (!/^\d{13}$/.test(issuedAt)) throw new RangeError('now must be ms since the epoch, at most 13 digits.');
  const id = toHex(crypto.getRandomValues(new Uint8Array(ID_BYTES)));
  const signature = await crypto.subtle.sign('HMAC', await hmacKey(secret), signedText(game, issuedAt, id));
  return `${issuedAt}.${id}.${toHex(new Uint8Array(signature))}`;
}

/** The ticket's contents when `secret` signed it for `game`. `null` for anything else. */
export async function readTicket(secret: string, game: string, ticket: string): Promise<Ticket | null> {
  const match = TICKET_FORMAT.exec(ticket);
  if (!match) return null;
  const [, issuedAt = '', id = '', signature = ''] = match;
  try {
    // `verify` compares in constant time, so the reply's timing says nothing about how close a forgery came.
    const valid = await crypto.subtle.verify(
      'HMAC',
      await hmacKey(secret),
      fromHex(signature),
      signedText(game, issuedAt, id),
    );
    return valid ? { id, issuedAt: Number(issuedAt) } : null;
  } catch {
    return null;
  }
}
