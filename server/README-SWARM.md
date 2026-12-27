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

## Option B: Online Cloudflare Durable Object (for Gemini web agent)

`127.0.0.1:8792` is only reachable from your laptop (Antigravity / local Python scripts). For the **Gemini web agent** (or any cloud agent) to drive the live cursors AND light up the purple **"Gemini agent editing..."** banner on the main Home menu:

1. Wire `ProjectRoom` from `server/project-room.draft.js` into `server/worker.js` and `wrangler.toml` (ask before deploying).
2. Add a separate scoped secret: `npx wrangler secret put SWARM_ROOM_KEY` (never share `ADMIN_KEY`).
3. Include `"source": "gemini"` in each `POST /api/room/:projectId/event` payload so the Home menu banner highlights purple as **Gemini agent editing**.
4. Open the app with `?relay=https://sfx-trainer-sync.bulezi-watch7q.workers.dev&project=<job>&key=<roomKey>`.

## Real Pipeline Integration

`s2_transcribe.py`, `s3_plan.py`, `s6_master.py`, and `s7_qc.py` now emit events to `<job>/swarm_events.jsonl` automatically (zero slowdown when offline). Set `SWARM_LIVE=1` to also stream live to `http://127.0.0.1:8792` while a job runs.
