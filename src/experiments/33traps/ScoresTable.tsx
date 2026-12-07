import type { ScoreEntry } from './api';

/** Rank, nickname and score, one row per entry. The leaderboard and the dialog with every score both use it. */
export default function ScoresTable({ scores }: { scores: readonly ScoreEntry[] }) {
  return (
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
        {scores.map((entry) => (
          <tr key={entry.rank}>
            <td className="fj-leaderboard__rank">{entry.rank}</td>
            <td className="fj-leaderboard__name">{entry.nickname}</td>
            <td className="fj-leaderboard__num">{entry.score}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}
