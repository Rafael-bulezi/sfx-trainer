# SOUNDFIT AI Swarm Cursors

Watch up to **10 specialist subagents (`S01`–`S10`)** move color-coded cursors across the `#editorScreen` timeline, word ruler, 9:16 preview, and QA Lint panel using **semantic anchors** (never raw pixels).

## Option A: $0 Local Relay (active right now)

1. Start the relay (no packages needed):
   ```bash
   node server/swarm-relay.js
   ```
   Defaults to `http://127.0.0.1:8792` and writes JSONL logs to `server/.swarm-logs/<projectId>.jsonl`.
2. Open the editor with query params (or click **Swarm → Live**):
   ```
   http://127.0.0.1:8781/?project=job-1&relay=http://127.0.0.1:8792
   ```
3. Emit events from Python or any subagent using `pipeline/lib_swarm.py`:
   ```python
   from lib_swarm import emit_swarm_event
   emit_swarm_event("S08", {"surface": "timeline", "time": 2.42, "track": 1},
                    op="add_cue", status="Locking cloth snap", project_id="job-1")
   ```
4. If a subagent lacks network access, it still appends to `swarm_events.jsonl` — click **Swarm → JSONL** (or drop the `.jsonl` file) to replay all 10 agents at `1×` / `2×` / `5×`.

## Option B: Online Cloudflare Durable Object (draft, not yet deployed)

See `server/project-room.draft.js`. Before deploying, add a separate `SWARM_ROOM_KEY` secret (do not hand out `ADMIN_KEY`) and confirm your Cloudflare Workers plan supports SQLite-backed Durable Objects.
