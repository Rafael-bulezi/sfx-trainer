CREATE TABLE IF NOT EXISTS ratings (
  id TEXT PRIMARY KEY,
  device_id TEXT NOT NULL,
  session_id TEXT,
  round_no INTEGER,
  score INTEGER NOT NULL,
  verdict TEXT,
  animation TEXT NOT NULL,
  sound TEXT NOT NULL,
  caption TEXT,
  style TEXT,
  flaws TEXT NOT NULL DEFAULT '[]',
  likes TEXT NOT NULL DEFAULT '[]',
  tags_n INTEGER NOT NULL DEFAULT 0,
  note TEXT,
  model_rank INTEGER,
  model_z REAL,
  rated_at TEXT NOT NULL,
  received_at TEXT NOT NULL,
  payload TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_ratings_sound ON ratings (sound);
CREATE INDEX IF NOT EXISTS idx_ratings_animation ON ratings (animation);
CREATE INDEX IF NOT EXISTS idx_ratings_rated_at ON ratings (rated_at);
CREATE INDEX IF NOT EXISTS idx_ratings_session ON ratings (session_id);

CREATE TABLE IF NOT EXISTS reports (
  id TEXT PRIMARY KEY,
  device_id TEXT NOT NULL,
  created_at TEXT NOT NULL,
  received_at TEXT NOT NULL,
  ratings_n INTEGER NOT NULL DEFAULT 0,
  report_json TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_reports_received_at ON reports (received_at);
