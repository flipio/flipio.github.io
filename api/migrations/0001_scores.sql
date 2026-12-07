CREATE TABLE scores (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  game        TEXT    NOT NULL,
  nickname    TEXT    NOT NULL,
  score       INTEGER NOT NULL,
  duration_ms INTEGER,
  meta        TEXT,
  ip_hash     TEXT    NOT NULL,
  created_at  TEXT    NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);
CREATE INDEX scores_game_rank ON scores (game, score, duration_ms, created_at);
CREATE INDEX scores_ip_recent ON scores (ip_hash, created_at);
