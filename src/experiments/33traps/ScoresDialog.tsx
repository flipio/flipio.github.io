import { useEffect, useId, useRef, useState, type MouseEvent } from 'react';
import { getScores, type ScoreEntry } from './api';
import { pageCount } from './paging';
import ScoresTable from './ScoresTable';

interface ScoresDialogProps {
  /** Called once the dialog has closed, by any of its ways out. */
  onClose: () => void;
}

/**
 * Every score, ten a page, in a modal dialog. The native element brings the focus trap, Escape, the inert page
 * and the return of focus. Mounted on open, so it always starts at page 1 with fresh data.
 */
export default function ScoresDialog({ onClose }: ScoresDialogProps) {
  const dialog = useRef<HTMLDialogElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const headingId = useId();
  const [page, setPage] = useState(1);
  const [status, setStatus] = useState<'loading' | 'ready' | 'failed'>('loading');
  // The rows on show. They stay while the next page loads, and go away when a load fails.
  const [rows, setRows] = useState<ScoreEntry[] | null>(null);
  // `null` until the first reply.
  const [total, setTotal] = useState<number | null>(null);
  // Bumped by "Try again", to load the same page once more.
  const [attempt, setAttempt] = useState(0);

  const pages = total === null ? 1 : pageCount(total);

  // React runs effects twice in development: open only if not open yet, since a second showModal() throws.
  useEffect(() => {
    const element = dialog.current;
    if (element && !element.open) element.showModal();
  }, []);

  useEffect(() => {
    let current = true;
    getScores(page).then(
      (next) => {
        if (!current) return;
        setTotal(next.total);
        const last = pageCount(next.total);
        // Scores went away since the page was counted: show the last page there is.
        if (next.scores.length === 0 && page > last) {
          setPage(last);
          return;
        }
        setRows(next.scores);
        setStatus('ready');
      },
      () => {
        if (!current) return;
        setRows(null);
        setStatus('failed');
      },
    );
    // A reply for a page the user has already left is ignored.
    return () => {
      current = false;
    };
  }, [page, attempt]);

  const goTo = (next: number) => {
    if (next < 1 || next > pages) return;
    setStatus('loading');
    setPage(next);
  };

  // "Try again" goes away as soon as it is used. Focus moves to the heading so it is never left on the page body,
  // and Tab carries on to "Close".
  const retry = () => {
    heading.current?.focus();
    setStatus('loading');
    setAttempt((count) => count + 1);
  };

  // The panel fills the dialog, so only a click on the backdrop has the dialog itself as its target.
  const onDialogClick = (event: MouseEvent<HTMLDialogElement>) => {
    if (event.target === event.currentTarget) event.currentTarget.close();
  };

  // The same words as the button that opened the dialog. The total lives here, so the footer stays on one line.
  const title = total === null || total === 0 ? 'All results' : total === 1 ? '1 result' : `All ${total} results`;
  const summary = total === null ? `Page ${page}` : `Page ${page} of ${pages}`;

  // Escape, "Close" and the backdrop all end in the close event, the one place `onClose` is called.
  return (
    <dialog ref={dialog} className="fj-dialog" aria-labelledby={headingId} onClose={onClose} onClick={onDialogClick}>
      <div className="fj-dialog__panel">
        <header className="fj-dialog__head">
          <h2 ref={heading} id={headingId} className="subheading fj-flush" tabIndex={-1}>
            {title}
          </h2>
          <button
            type="button"
            className="fj-button fj-button--ghost fj-button--small"
            onClick={() => dialog.current?.close()}
          >
            Close
          </button>
        </header>
        <div className="fj-dialog__body" aria-busy={status === 'loading'}>
          {/* At least one full page tall, so the footer stays put between pages and notes */}
          <div className="fj-dialog__page">
            {status === 'failed' ? (
              <>
                <p className="fj-leaderboard__note">Could not load the results.</p>
                <button type="button" className="fj-button fj-button--small fj-dialog__retry" onClick={retry}>
                  Try again
                </button>
              </>
            ) : rows === null ? (
              <p className="fj-leaderboard__note">Loading results…</p>
            ) : rows.length === 0 ? (
              <p className="fj-leaderboard__note">No scores yet.</p>
            ) : (
              <ScoresTable scores={rows} />
            )}
          </div>
        </div>
        <footer className="fj-dialog__foot">
          {/* aria-disabled, not disabled, so focus stays on the button on the first and the last page */}
          <button
            type="button"
            className="fj-button fj-button--small"
            aria-disabled={page <= 1}
            onClick={() => goTo(page - 1)}
          >
            Previous
          </button>
          <p className="label fj-flush" aria-live="polite">
            {summary}
          </p>
          <button
            type="button"
            className="fj-button fj-button--small"
            aria-disabled={page >= pages}
            onClick={() => goTo(page + 1)}
          >
            Next
          </button>
        </footer>
      </div>
    </dialog>
  );
}
