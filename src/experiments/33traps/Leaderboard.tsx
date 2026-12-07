import { useEffect, useId, useState } from 'react';
import { apiConfigured, getScores, SCORES_CHANGED_EVENT, type ScorePage } from './api';
import ScoresDialog from './ScoresDialog';
import ScoresTable from './ScoresTable';
import './game.css';

type View = { status: 'loading' } | { status: 'ready'; page: ScorePage } | { status: 'unavailable' };

/** The top 10 scores, best first, and every score in a dialog when there are more. Reloads when a score is saved. */
export default function Leaderboard() {
  const [view, setView] = useState<View>(apiConfigured ? { status: 'loading' } : { status: 'unavailable' });
  const [open, setOpen] = useState(false);
  const headingId = useId();

  useEffect(() => {
    if (!apiConfigured) return;
    let active = true;
    let latest = 0;
    const load = () => {
      const request = ++latest;
      const settle = (next: View) => {
        if (active && request === latest) setView(next);
      };
      getScores().then(
        (page) => settle({ status: 'ready', page }),
        () => settle({ status: 'unavailable' }),
      );
    };
    load();
    window.addEventListener(SCORES_CHANGED_EVENT, load);
    return () => {
      active = false;
      window.removeEventListener(SCORES_CHANGED_EVENT, load);
    };
  }, []);

  return (
    <section className="fj-leaderboard" aria-labelledby={headingId} aria-busy={view.status === 'loading'}>
      <h2 id={headingId} className="subheading fj-flush">
        Leaderboard
      </h2>
      {view.status === 'loading' && <p className="fj-leaderboard__note">Loading scores…</p>}
      {view.status === 'unavailable' && <p className="fj-leaderboard__note">Leaderboard is unavailable right now.</p>}
      {view.status === 'ready' && view.page.scores.length === 0 && (
        <p className="fj-leaderboard__note">No scores yet.</p>
      )}
      {view.status === 'ready' && view.page.scores.length > 0 && (
        <>
          <ScoresTable scores={view.page.scores} />
          {view.page.total > view.page.scores.length && (
            <button
              type="button"
              className="fj-button fj-button--small fj-leaderboard__all"
              onClick={() => setOpen(true)}
            >
              All {view.page.total} results
            </button>
          )}
        </>
      )}
      {/* Inside the section, so the leaderboard's table rules reach the dialog's table too */}
      {open && <ScoresDialog onClose={() => setOpen(false)} />}
    </section>
  );
}
