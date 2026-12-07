import { useEffect, useId, useState } from 'react';
import { apiConfigured, getScores, SCORES_CHANGED_EVENT, type ScoreEntry } from './api';
import './game.css';

type View = { status: 'loading' } | { status: 'ready'; scores: ScoreEntry[] } | { status: 'unavailable' };

/** The top 20 scores, best first. Reloads when a score is saved. */
export default function Leaderboard() {
  const [view, setView] = useState<View>(apiConfigured ? { status: 'loading' } : { status: 'unavailable' });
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
        (scores) => settle({ status: 'ready', scores }),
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
      {view.status === 'ready' && view.scores.length === 0 && <p className="fj-leaderboard__note">No scores yet.</p>}
      {view.status === 'ready' && view.scores.length > 0 && (
        <table className="fj-leaderboard__table">
          <thead>
            <tr>
              <th scope="col">Rank</th>
              <th scope="col">Nickname</th>
              <th scope="col" className="fj-leaderboard__num">
                Score
              </th>
            </tr>
          </thead>
          <tbody>
            {view.scores.map((entry) => (
              <tr key={entry.rank}>
                <td className="fj-leaderboard__rank">{entry.rank}</td>
                <td className="fj-leaderboard__name">{entry.nickname}</td>
                <td className="fj-leaderboard__num">{entry.score}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </section>
  );
}
