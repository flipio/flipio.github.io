// D1 queries for the `scores` table. Prepared statements only: values are always bound.

export interface ScoreEntry {
  nickname: string;
  score: number;
  durationMs: number | null;
  createdAt: string;
}

export interface NewScore {
  game: string;
  nickname: string;
  score: number;
  durationMs: number | null;
  /** JSON text, such as the moves of the game. */
  meta: string | null;
  ipHash: string;
}

// Best first: by score in the game's order, then the shorter game (no duration last), then the older entry.
const LIST_SQL = {
  asc: `SELECT nickname, score, duration_ms AS durationMs, created_at AS createdAt
        FROM scores
        WHERE game = ?1
        ORDER BY score ASC, duration_ms IS NULL, duration_ms ASC, created_at ASC, id ASC
        LIMIT ?2`,
  desc: `SELECT nickname, score, duration_ms AS durationMs, created_at AS createdAt
         FROM scores
         WHERE game = ?1
         ORDER BY score DESC, duration_ms IS NULL, duration_ms ASC, created_at ASC, id ASC
         LIMIT ?2`,
} as const;

const INSERT_SQL = `INSERT INTO scores (game, nickname, score, duration_ms, meta, ip_hash)
                    VALUES (?1, ?2, ?3, ?4, ?5, ?6)
                    RETURNING created_at AS createdAt`;

// `created_at` is written in this same format by the column default, so the text comparison is a time comparison.
const RECENT_SQL = `SELECT COUNT(*) AS count
                    FROM scores
                    WHERE ip_hash = ?1 AND created_at > strftime('%Y-%m-%dT%H:%M:%fZ', 'now', '-60 seconds')`;

export async function listScores(
  db: D1Database,
  game: string,
  order: 'asc' | 'desc',
  limit: number,
): Promise<ScoreEntry[]> {
  const { results } = await db.prepare(LIST_SQL[order]).bind(game, limit).all<ScoreEntry>();
  return results;
}

/** Stores a score and returns its creation time. */
export async function insertScore(db: D1Database, row: NewScore): Promise<string> {
  const inserted = await db
    .prepare(INSERT_SQL)
    .bind(row.game, row.nickname, row.score, row.durationMs, row.meta, row.ipHash)
    .first<{ createdAt: string }>();
  if (!inserted) throw new Error('The insert returned no row');
  return inserted.createdAt;
}

/** Scores stored from one address hash in the last 60 seconds. */
export async function recentCount(db: D1Database, ipHash: string): Promise<number> {
  const row = await db.prepare(RECENT_SQL).bind(ipHash).first<{ count: number }>();
  return row?.count ?? 0;
}
