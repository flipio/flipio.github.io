-- The id of the game ticket a score was saved with. One ticket saves one score: the unique index enforces it.
-- Scores from before tickets have none, and NULLs do not collide.
ALTER TABLE scores ADD COLUMN ticket_id TEXT;
CREATE UNIQUE INDEX scores_ticket ON scores (ticket_id);
