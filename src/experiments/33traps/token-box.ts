// The hand-off between the Turnstile widget's callbacks and a score submission. The widget hands out tokens when it
// likes; a submission asks for one when the player submits. No DOM here, so it is tested on its own.

interface Waiting {
  resolve: (token: string) => void;
  reject: (reason: Error) => void;
}

/** Holds the widget's latest unspent token and gives it to whoever asks, now or when it arrives. */
export class TokenBox {
  #held: string | null = null;
  #waiting: Waiting[] = [];

  /** A fresh token arrived. The first one waiting gets it; with nobody waiting it is held. */
  put(token: string): void {
    const first = this.#waiting.shift();
    if (first) first.resolve(token);
    else this.#held = token;
  }

  /** The held token expired or was spent. */
  clear(): void {
    this.#held = null;
  }

  /** No token can be had right now. Everyone waiting is rejected with `reason`, and nothing is held. */
  fail(reason: Error): void {
    this.#held = null;
    const waiting = this.#waiting;
    this.#waiting = [];
    for (const { reject } of waiting) reject(reason);
  }

  /** The held token, which is then gone, or the next one to arrive. */
  take(): Promise<string> {
    const held = this.#held;
    if (held !== null) {
      this.#held = null;
      return Promise.resolve(held);
    }
    return new Promise((resolve, reject) => {
      this.#waiting.push({ resolve, reject });
    });
  }
}
