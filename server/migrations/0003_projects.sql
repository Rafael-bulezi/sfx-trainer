-- Cloudflare D1 migration 0003: multi-agent project snapshots with optimistic locking.
-- Drafted locally for P2 parity; review and apply with `wrangler d1 migrations apply` when ready.
-- Note: supersedes AI-NLE-UPGRADE-SPEC.md draft name 002_projects.sql (0002_manifests.sql already exists).

CREATE TABLE IF NOT EXISTS projects (
  id TEXT PRIMARY KEY,
  owner TEXT NOT NULL DEFAULT 'local',
  title TEXT NOT NULL DEFAULT 'Untitled Project',
  version INTEGER NOT NULL DEFAULT 1,
  plan_json TEXT,
  edl_json TEXT,
  size_bytes INTEGER NOT NULL DEFAULT 0 CHECK (size_bytes <= 5242880),
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  updated_by TEXT NOT NULL DEFAULT 'human'
);

CREATE INDEX IF NOT EXISTS idx_projects_updated_at ON projects(updated_at DESC);
