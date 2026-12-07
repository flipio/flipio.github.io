import { describe, expect, it } from 'vitest';
import { TokenBox } from './token-box';

/** Whether `promise` has settled by the time queued promise callbacks have run. */
async function settled(promise: Promise<unknown>): Promise<boolean> {
  let done = false;
  promise.then(
    () => (done = true),
    () => (done = true),
  );
  await new Promise((resolve) => setTimeout(resolve, 0));
  return done;
}

describe('TokenBox', () => {
  it('gives out a token put before it is asked for', async () => {
    const box = new TokenBox();
    box.put('a');

    expect(await box.take()).toBe('a');
  });

  it('gives a token to whoever asked before it arrived', async () => {
    const box = new TokenBox();
    const taken = box.take();
    expect(await settled(taken)).toBe(false);

    box.put('a');
    expect(await taken).toBe('a');
  });

  it('gives each token out once: a second take waits for the next put', async () => {
    const box = new TokenBox();
    box.put('a');
    expect(await box.take()).toBe('a');

    const second = box.take();
    expect(await settled(second)).toBe(false);
    box.put('b');
    expect(await second).toBe('b');
  });

  it('keeps the newer of two tokens put', async () => {
    const box = new TokenBox();
    box.put('a');
    box.put('b');

    expect(await box.take()).toBe('b');
    expect(await settled(box.take())).toBe(false);
  });

  it('drops the held token on clear', async () => {
    const box = new TokenBox();
    box.put('a');
    box.clear();

    const taken = box.take();
    expect(await settled(taken)).toBe(false);
    box.put('b');
    expect(await taken).toBe('b');
  });

  it('rejects whoever waits on fail, and works again after it', async () => {
    const box = new TokenBox();
    const reason = new Error('The browser check did not pass. Try again.');
    const first = box.take();
    const second = box.take();
    box.fail(reason);

    await expect(first).rejects.toBe(reason);
    await expect(second).rejects.toBe(reason);

    box.put('a');
    expect(await box.take()).toBe('a');
  });

  it('holds nothing after fail', async () => {
    const box = new TokenBox();
    box.put('a');
    box.fail(new Error('No token.'));

    expect(await settled(box.take())).toBe(false);
  });
});
