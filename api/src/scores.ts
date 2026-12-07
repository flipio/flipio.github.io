// D1 queries for the `scores` table. Prepared statements only: values are always bound.

export interface ScoreEntry {
  nickname: string;
  score: number;
  durationMs: number | null;
  createdAt: string;
}

/** One page of the leaderboard, and how many scores the game has in all. */
export interface ScorePage {
  entries: ScoreEntry[];
  total: number;
}

export interface NewScore {
  game: string;
  nickname: string;
  score: number;
  durationMs: number | null;
  /** JSON text, such as the moves of the game. */
  meta: string | null;
  ipHash: string;
  /** The id of the game ticket the score is saved with. */
  ticketId: string;
}

// Best first: by score in the game's order, then the shorter game (no duration last), then the older entry.
const LIST_SQL = {
  asc: `SELECT nickname, score, duration_ms AS durationMs, created_at AS createdAt
        FROM scores
        WHERE game = ?1
        ORDER BY score ASC, duration_ms IS NULL, duration_ms ASC, created_at ASC, id ASC
        LIMIT ?2 OFFSET ?3`,
  desc: `SELECT nickname, score, duration_ms AS durationMs, created_at AS createdAt
         FROM scores
         WHERE game = ?1
         ORDER BY score DESC, duration_ms IS NULL, duration_ms ASC, created_at ASC, id ASC
         LIMIT ?2 OFFSET ?3`,
} as const;

const COUNT_SQL = `SELECT COUNT(*) AS total FROM scores WHERE game = ?1`;

// A ticket that has already saved a score inserts nothing, and so returns no row.
const INSERT_SQL = `INSERT INTO scores (game, nickname, score, duration_ms, meta, ip_hash, ticket_id)
                    VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7)
                    ON CONFLICT (ticket_id) DO NOTHING
                    RETURNING created_at AS createdAt`;

// `created_at` is written in this same format by the column default, so the text comparison is a time comparison.
const RECENT_SQL = `SELECT COUNT(*) AS count
                    FROM scores
                    WHERE ip_hash = ?1 AND created_at > strftime('%Y-%m-%dT%H:%M:%fZ', 'now', '-60 seconds')`;

/** One page of scores, best first, with the game's total. The list and the count come from one round trip. */
export async function listScores(
  db: D1Database,
  game: string,
  order: 'asc' | 'desc',
  limit: number,
  offset: number,
): Promise<ScorePage> {
  const [list, count] = await db.batch([
    db.prepare(LIST_SQL[order]).bind(game, limit, offset),
    db.prepare(COUNT_SQL).bind(game),
  ]);
  const entries = (list?.results ?? []) as ScoreEntry[];
  const countRow = count?.results[0] as { total: number } | undefined;
  return { entries, total: countRow?.total ?? 0 };
}

/** Stores a score and returns its creation time, or `null` when its ticket has already saved a score. */
export async function insertScore(db: D1Database, row: NewScore): Promise<string | null> {
  const inserted = await db
    .prepare(INSERT_SQL)
    .bind(row.game, row.nickname, row.score, row.durationMs, row.meta, row.ipHash, row.ticketId)
    .first<{ createdAt: string }>();
  return inserted?.createdAt ?? null;
}

/** Scores stored from one address hash in the last 60 seconds. */
export async function recentCount(db: D1Database, ipHash: string): Promise<number> {
  const row = await db.prepare(RECENT_SQL).bind(ipHash).first<{ count: number }>();
  return row?.count ?? 0;
}
