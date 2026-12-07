import { describe, expect, it } from 'vitest';
import { issueTicket, readTicket } from './tickets';

const SECRET = 'test-ticket-secret';
const GAME = '33traps';
const NOW = Date.UTC(2026, 11, 7, 9, 0, 0);

/** `ticket` with the character at `index` swapped for another one the format also allows there. */
function changeAt(ticket: string, index: number): string {
  const replacement = ticket[index] === '0' ? '1' : '0';
  return `${ticket.slice(0, index)}${replacement}${ticket.slice(index + 1)}`;
}

describe('tickets', () => {
  it('reads a ticket back with the time it was issued and a random id', async () => {
    const ticket = await issueTicket(SECRET, GAME, NOW);

    expect(ticket).toMatch(/^\d{13}\.[0-9a-f]{32}\.[0-9a-f]{64}$/);
    expect(ticket).toHaveLength(111);
    const read = await readTicket(SECRET, GAME, ticket);
    expect(read).toEqual({ id: expect.stringMatching(/^[0-9a-f]{32}$/), issuedAt: NOW });
    expect(read?.id).toBe(ticket.split('.')[1]);
  });

  it('issues a different ticket each time, even at the same instant', async () => {
    const first = await issueTicket(SECRET, GAME, NOW);
    const second = await issueTicket(SECRET, GAME, NOW);

    expect(first).not.toBe(second);
    expect((await readTicket(SECRET, GAME, first))?.id).not.toBe((await readTicket(SECRET, GAME, second))?.id);
  });

  it('refuses a ticket signed for another game', async () => {
    const ticket = await issueTicket(SECRET, GAME, NOW);

    expect(await readTicket(SECRET, 'another-game', ticket)).toBeNull();
  });

  it('refuses a ticket signed with another secret', async () => {
    const ticket = await issueTicket('another-secret', GAME, NOW);

    expect(await readTicket(SECRET, GAME, ticket)).toBeNull();
  });

  it.each([
    ['the time', 5],
    ['the id', 20],
    ['the signature', 100],
  ])('refuses a ticket with one character of %s changed', async (_part, index) => {
    const ticket = await issueTicket(SECRET, GAME, NOW);
    const changed = changeAt(ticket, index);

    expect(changed).not.toBe(ticket);
    expect(changed).toMatch(/^\d{13}\.[0-9a-f]{32}\.[0-9a-f]{64}$/);
    expect(await readTicket(SECRET, GAME, changed)).toBeNull();
  });

  it('refuses upper-case hex', async () => {
    const ticket = await issueTicket(SECRET, GAME, NOW);
    const upper = ticket.toUpperCase();

    expect(upper).not.toBe(ticket);
    expect(await readTicket(SECRET, GAME, upper)).toBeNull();
  });

  it.each<[string, (ticket: string) => string]>([
    ['an empty string', () => ''],
    ['600 characters', (ticket) => ticket.repeat(6).slice(0, 600)],
    ['a fourth part', (ticket) => `${ticket}.abc`],
    ['leading white space', (ticket) => ` ${ticket}`],
    ['trailing white space', (ticket) => `${ticket} `],
    ['a trailing newline', (ticket) => `${ticket}\n`],
  ])('refuses %s', async (_name, mangle) => {
    const ticket = await issueTicket(SECRET, GAME, NOW);

    expect(await readTicket(SECRET, GAME, mangle(ticket))).toBeNull();
  });
});
