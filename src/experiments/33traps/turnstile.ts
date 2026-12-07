// Cloudflare Turnstile, the browser check on the score form. The widget runs while the form is on screen and hands
// out tokens that the API has Cloudflare confirm. It shows itself only when Cloudflare needs the player to do
// something. See https://developers.cloudflare.com/turnstile/get-started/client-side-rendering/
import { useCallback, useEffect, useRef, useState, type RefObject } from 'react';
import { TokenBox } from './token-box';

/** Cloudflare requires the script to be loaded from this address, never a copy. */
const SCRIPT_SRC = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';

const CHECK_FAILED = 'The browser check did not pass. Try again.';
const UNSUPPORTED = 'This browser cannot run the check that guards the leaderboard.';
const LOAD_FAILED =
  'The browser check could not load. If something blocks challenges.cloudflare.com, allow it and try again.';
/** For a submission still waiting when the form goes away. Nobody sees it. */
const STOPPED = 'The browser check stopped.';

/** The options of `turnstile.render` this form uses. */
interface RenderOptions {
  sitekey: string;
  theme: 'light' | 'dark';
  size: 'compact';
  appearance: 'interaction-only';
  'response-field': boolean;
  callback: (token: string) => void;
  'expired-callback': () => void;
  'error-callback': (code: string) => boolean;
  'timeout-callback': () => void;
  'unsupported-callback': () => void;
  'before-interactive-callback': () => void;
  'after-interactive-callback': () => void;
}

/** The part of Cloudflare's `window.turnstile` this file uses. */
interface TurnstileApi {
  /** Draws a widget in `container` and returns its id. */
  render(container: HTMLElement, options: RenderOptions): string | null | undefined;
  /** Asks the widget for a new token. */
  reset(widgetId: string): void;
  /** Takes the widget away. No callback runs after it. */
  remove(widgetId: string): void;
}

const loadedApi = (): TurnstileApi | undefined => (window as Window & { turnstile?: TurnstileApi }).turnstile;

let loading: Promise<TurnstileApi> | null = null;

/** Loads Cloudflare's script once and resolves with `window.turnstile`. A failed load can be tried again. */
export function loadTurnstile(): Promise<TurnstileApi> {
  loading ??= new Promise<TurnstileApi>((resolve, reject) => {
    const ready = loadedApi();
    if (ready) {
      resolve(ready);
      return;
    }
    const script = document.createElement('script');
    script.src = SCRIPT_SRC;
    script.async = true;
    // A failed load leaves nothing behind, so the next call starts over.
    const forget = (reason: string) => {
      script.remove();
      loading = null;
      reject(new Error(reason));
    };
    script.addEventListener('load', () => {
      const api = loadedApi();
      if (api) resolve(api);
      else forget('The Turnstile script loaded without window.turnstile.');
    });
    script.addEventListener('error', () => forget('The Turnstile script did not load.'));
    document.head.append(script);
  });
  return loading;
}

export interface BrowserCheck {
  /** Goes on the element the widget is drawn in. */
  container: RefObject<HTMLDivElement | null>;
  /** True while the widget is asking the player to do something. */
  asking: boolean;
  /** A token for one submission. Rejects with an `Error` whose message is fit to show to the player. */
  token(): Promise<string>;
  /** Asks the widget for a new token, after a submission that spent, or may have spent, the last one. */
  renew(): void;
}

/** One widget in one element, from mount to unmount. */
interface Widget {
  token(): Promise<string>;
  renew(): void;
  close(): void;
}

/** Loads the script and draws the widget in `element` at once. Tokens wait in a box until a submission takes one. */
function startWidget(element: HTMLDivElement, siteKey: string, setAsking: (asking: boolean) => void): Widget {
  const box = new TokenBox();
  let api: TurnstileApi | null = null;
  let widgetId: string | null = null;
  let closed = false;
  let unsupported = false;
  /** The load and the render under way, or done. Forgotten when they fail, so the next `token()` tries again. */
  let starting: Promise<void> | null = null;
  /** The widget's last attempt failed and no token has come since, so a submission must not wait for its retry. */
  let lastFailed = false;

  const reset = () => {
    if (api && widgetId !== null) api.reset(widgetId);
  };

  const options = (): RenderOptions => ({
    sitekey: siteKey,
    // The page's theme when the widget is drawn. Switching it later does not restyle the widget.
    theme: document.documentElement.dataset.theme === 'dark' ? 'dark' : 'light',
    // 150 by 140: the 300px sizes do not fit the result box.
    size: 'compact',
    appearance: 'interaction-only',
    'response-field': false,
    callback: (token) => {
      lastFailed = false;
      box.put(token);
    },
    'expired-callback': () => box.clear(),
    'error-callback': () => {
      lastFailed = true;
      box.fail(new Error(CHECK_FAILED));
      // Handled here: the widget tries again by itself, and a submission that comes first starts that attempt at once.
      return true;
    },
    'timeout-callback': () => {
      box.fail(new Error(CHECK_FAILED));
      reset();
    },
    'unsupported-callback': () => {
      unsupported = true;
      box.fail(new Error(UNSUPPORTED));
    },
    'before-interactive-callback': () => setAsking(true),
    'after-interactive-callback': () => setAsking(false),
  });

  const start = (): Promise<void> => {
    starting ??= loadTurnstile()
      .then((loaded) => {
        // A script that finishes loading after the form went away draws nothing.
        if (closed) return;
        api = loaded;
        widgetId = loaded.render(element, options()) ?? null;
        if (widgetId === null) throw new Error('The Turnstile widget did not render.');
      })
      .catch((error: unknown) => {
        starting = null;
        throw error;
      });
    return starting;
  };

  // Start at once, so the token is usually there by the time the player submits. A failure here is reported to
  // the first `token()` call, which tries again.
  start().catch(() => {});

  return {
    async token() {
      if (closed) throw new Error(STOPPED);
      if (unsupported) throw new Error(UNSUPPORTED);
      try {
        await start();
      } catch {
        throw new Error(LOAD_FAILED);
      }
      if (closed) throw new Error(STOPPED);
      if (unsupported) throw new Error(UNSUPPORTED);
      const taken = box.take();
      // After a failed attempt the widget waits several seconds before its own retry. Start a new attempt now, so
      // the submission gets a token or the error at once. Taken first, so even an answer the reset gives at once
      // reaches it.
      if (lastFailed) {
        lastFailed = false;
        reset();
      }
      return taken;
    },
    renew() {
      if (closed) return;
      lastFailed = false;
      box.clear();
      reset();
    },
    close() {
      closed = true;
      box.fail(new Error(STOPPED));
      if (api && widgetId !== null) api.remove(widgetId);
      widgetId = null;
    },
  };
}

/** Runs the widget for `siteKey` in `container` for as long as the calling component is mounted. */
export function useTurnstile(siteKey: string): BrowserCheck {
  const container = useRef<HTMLDivElement | null>(null);
  const widget = useRef<Widget | null>(null);
  const [asking, setAsking] = useState(false);

  useEffect(() => {
    const element = container.current;
    if (!element) return;
    let mounted = true;
    const current = startWidget(element, siteKey, (next) => {
      if (mounted) setAsking(next);
    });
    widget.current = current;
    return () => {
      mounted = false;
      current.close();
      if (widget.current === current) widget.current = null;
    };
  }, [siteKey]);

  const token = useCallback(
    (): Promise<string> => widget.current?.token() ?? Promise.reject(new Error(STOPPED)),
    [],
  );
  const renew = useCallback(() => widget.current?.renew(), []);

  return { container, asking, token, renew };
}
