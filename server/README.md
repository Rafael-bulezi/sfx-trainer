# SFX trainer sync

Cloudflare Worker + D1. The trainer posts each rated pair and each session report here; the admin endpoints return the raw evidence for the next playbook pass.

Worker: `https://sfx-trainer-sync.bulezi-watch7q.workers.dev`
Database: `sfx-trainer` (D1, WEUR)

## Endpoints

| Method | Path | Auth | Purpose |
| --- | --- | --- | --- |
| GET | `/api/health` | none | Liveness |
| POST | `/api/ratings` | none | Batch ratings, deduped by rating `id` |
| POST | `/api/report` | none | Upsert the device report JSON by `reportId` |
| POST | `/api/manifest` | none | Upsert the compact pack manifest by `manifestId` |
| GET | `/api/summary` | none | Aggregate means, fits, strikes, tags; no notes |
| GET | `/api/ratings?limit=10000&since=ISO` | Bearer admin | Raw rating payloads |
| GET | `/api/reports?limit=100` | Bearer admin | Report metadata |
| GET | `/api/reports?id=...` | Bearer admin | One full report |
| GET | `/api/manifests?limit=100` | Bearer admin | Manifest metadata |
| GET | `/api/manifests?id=...` | Bearer admin | One full manifest |

The admin key lives in `server/.dev.vars` locally and in the Worker secret `ADMIN_KEY`. Neither is served to the browser.

## App behaviour

- Ratings are written to localStorage first, then queued to `/api/ratings` in batches of 100. A rating is marked sent only after the Worker confirms it; replays are safe because the D1 id is the primary key.
- **Send report** posts the compact pack manifest first, then the full report. Both are upserted by one stable ID per device, so repeated sends do not create duplicate rows. The manifest is small enough to land even if a growing report outgrows the 1 MB report limit.
- Offline writes stay on the device and retry on the next rating, app load, or `online` event.
- Catalog v10 carries 71 sounds, 34 animations, 24 captions, and 6 typography styles. Every rating payload includes caption, animation, and style refs plus the audio path.
- Thirty of those sounds are selection candidates in six families of five (pop, mechanical, connector, reveal, riser, hit). They carry `candidate: true` and a `selectionGroup`, and the home screen's Selection page grades them keep/weed; weeded sounds drop out of later decks.
- Ten sounds are hidden by rule before rating: every riser and reverse swell, plus whooshes at 1.5 s or longer. They stay in the catalog and report but never enter a deck, leaving 61 in the deck pool. Of the 71, 59 carry a text-capable role (48 core, 11 fast) and 12 are never offered for text.
- Decks shrink while evidence is missing: the first deck after new sounds is a sweep of every unrated sound, once each; the next is a 40-card breadth round (10 sounds × 4 animations); the next is a 20-card depth round (5 sounds × 4 animations); after that rounds return to 60 cards (10 × 6) with fresh and lightly rated sounds prioritized.

## Deploy

```bash
npx wrangler d1 migrations apply sfx-trainer --remote --config server/wrangler.toml
npx wrangler deploy --config server/wrangler.toml
```

## Retrieve

```bash
node server/pull.js
```

Writes `playbook/community/ratings-YYYY-MM-DD.json`, `summary-YYYY-MM-DD.json`, `reports-YYYY-MM-DD.json`, and `manifests-YYYY-MM-DD.json`. Use the ratings file as the new report source for `playbook/build-map.js` after converting it to the report format, or read it directly for sound/pair/tag aggregates.

A direct read:

```bash
export KEY="$(sed -n 's/^ADMIN_KEY=//p' server/.dev.vars)"
curl -s "https://sfx-trainer-sync.bulezi-watch7q.workers.dev/api/ratings?limit=10" \
  -H "Authorization: Bearer $KEY"
```
