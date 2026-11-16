CREATE TABLE IF NOT EXISTS manifests (
  id TEXT PRIMARY KEY,
  device_id TEXT NOT NULL,
  generated_at TEXT NOT NULL,
  received_at TEXT NOT NULL,
  pack_n INTEGER NOT NULL DEFAULT 0,
  manifest_json TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_manifests_received_at ON manifests (received_at);
