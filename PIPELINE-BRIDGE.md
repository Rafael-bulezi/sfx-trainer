# SFX trainer → pipeline bridge

Measured 2026-10-28 against the live sync database, `catalog.json` v10, the built
playbook, and the render stages. Sections 1–4 are measurements; §5 marks what is
built and what is still a proposal.

## 1. What the trainer holds right now

| measure | value | source |
|---|---|---|
| ratings in D1 | **358** | `GET /api/summary`, 2026-10-28T12:38Z |
| pair rows | 339 | same response, `byPair` |
| devices / sounds / reports | 7 / 62 / 4 | same response |
| last rating | 2026-10-28T10:22:46Z | same response |
| last report posted | 2026-10-28T12:36:21Z | `GET /api/reports` |
| map built from | **309 taps, report 2026-10-28** | `playbook/state.json` |
| catalog | 71 sounds, 34 animations, 24 captions, 6 styles, 1 overlay, 1 motion | `catalog.json` v10 |
| selection candidates | 30, six families of five | `candidate: true` in `catalog.json` |

The map now matches the newest full report. Of the four posted reports, only the
2026-10-28 export carries ratings (309); the other three are empty session
heartbeats, so `pull.js --reports` skips them and the map does not fall back to
zero.

Most pair rows are n=1: only one pair has n>=3. The map's own caveat is right —
this is documented taste, not a model. It can choose a family and a default; it
cannot prove a file.

## 2. What is already connected

- **Evidence chain:** app ratings → Worker/D1 → `server/pull.js` →
  `playbook/refresh.js` → `build-map.js` (report Markdown → `text-sfx-map.json/md`).
  `refresh.js` runs the whole chain, gates it, and records the build in
  `playbook/state.json`. The map is quoted in the pipeline docs.
- **Overlay cue map:** `playbook/build-overlay-verdict.js` writes
  `playbook/overlay-cues.json` from the newest report (309 taps), and its shape is
  almost the pipeline's own cue array (`at`, `onset`, `start`, `dur`, `file`).
- **Timing law:** `overlay.js#cueSheet` computes `playAt = t - onsetSec`, the same
  onset-lock rule the pipeline uses (`lib_sfx` + the mix builders). The two systems
  agree on how a cue is placed.
- **Level law:** the app carries `role` per sound; the pipeline maps roles to
  Joseph's fader table (`lib_sfx.ROLE_TARGET`).
- **Selection curation:** the app's Selection page (report `version: 7`) writes
  `curation` — every candidate with `keep` / `weed` / `open` plus path, group and
  note. **Send picks** posts the report to `/api/report`; a download is only the
  offline fallback. `playbook/curation.js` reads the newest report (or a
  `selection-*.json` export) and `build-map.js --curation` excludes weeded sounds
  from every pick, backup, test and proven pair, and `refresh.js` fails if a weeded
  sound reaches a recommendation. Current decision (2026-10-28): **4 kept, 26 weeded**.
- **Imported packs stay outside the chain.** The upload icon in the trainer header (files,
  folder, or a drag-anywhere drop; up to 60 audio files) loads a visitor's own library,
  classified by filename into the same kinds and selection groups. The pack lives only in
  that browser's IndexedDB, plays from blob URLs, and records paths as
  `pack://<pack-id>/<file>`. While it is active the app refuses the network by design:
  `flushRatings`, `scheduleSync` and `sendReport` bail, **Send picks** downloads instead of
  posting, and the report carries `library: {kind: "imported"}`. Nothing a visitor grades can
  reach D1, `refresh.js`, the map or a recommendation. House ratings are parked in
  `state.houseRatings` while a pack is loaded and restored by **House pack**.

## 3. What is not connected

1. **Selection.** `pipeline/s3_plan.py#plan_cues` calls `brain.pick(slot)` — a
   slot round-robin over the sfx brain. Nothing in `pipeline/` reads
   `text-sfx-map.json` or `overlay-cues.json`. The editor's ear never reaches the
   render.
2. **Library identity.** Three libraries with different files:
   - house render library `assets/sfx/` — 33 files, slot ids (`t01_pop`, `w07_short`)
   - trainer graded library — 71 files (`own-pop-soft.wav`, `hf-pop.wav`)
   - sfx brain — 53 files, by slot
   Filename overlap: house↔trainer **0**, brain↔trainer **8**. The map's winning
   file ids cannot be opened by the current mixer.
3. **Cue contract drift.** `assets/sfx/colour-cues.json` carries `gain`;
   `overlay-cues.json` carries `role` and no gain; both mix builders hard-code
   `assets/sfx/{FAMILY}` paths. So the overlay cue map cannot be fed to them.
4. **Coverage.** The catalog grades 1 overlay and 1 full-frame motion. The colour
   beat, the HouseCut cards and the card variants we actually ship are not in it.

## 4. The licence problem that shapes the design

Catalog licence counts after the 2026-10-28 retirement: **63 original synthesis
(owned)**, 5 Pixabay, 2 CC BY, 1 CC0, and **0 undocumented**. The 23 creator-pack
sounds whose terms were never written down now sit in `assets/sfx/_retired/` and
are inspiration only, not shippable.

That retirement removed the top-scoring files (ess-camera-shutter 6.9, ks-mouse-click
6.7, dz-camera-flash 6.5, sh-click-short 6.5, sh-hover 6.2). Their **roles** survive
in the 30 owned candidates, which were synthesised to answer the same jobs. The
licensed survivors that still carry evidence are hf-pop (Pixabay, now 3.7 mean over
6 taps — the new taps cut it down) and bell-ding (CC0, 6.0 over 16 taps).

So the map's **verdicts** (this animation wants a click, not a texture) remain usable
now; its **file ids** mostly point at retired files. The bridge has to carry both:
a taste verdict plus a licence-gated file choice.

## 5. Integration: what is built, what remains

### 5.1 Refresh the evidence (one command, gated) — **built 2026-10-28**

`node playbook/refresh.js` runs the whole chain:

1. `server/pull.js --reports 10` pulls ratings/reports/manifests and downloads the
   newest ten report bodies. Every body is archived as
   `playbook/source/report-<date>-<report-id>.json`; the day canonical
   `report-<date>.json` is only replaced when the new body is not smaller, so a
   two-rating follow-up can no longer overwrite a 309-tap evidence base (the admin
   key stays inside `.dev.vars`, never printed; empty session reports are skipped),
2. `build-report-md.js` converts the report to the Markdown the map parses,
3. `build-map.js` writes `text-sfx-map.json/md` with curation applied from the
   newest report carrying picks, then `build-overlay-verdict.js` and
   `build-typography-verdict.js` rebuild their verdicts from the same report,
4. `playbook/state.json` records taps, pairs, live pairs, per-animation coverage,
   licence counts, the curation block, the previous map and tap delta, and a sha256
   for every output,
5. **fails** if taps dropped (`--allow-smaller` overrides), the report schema
   changed, a recommended sound left the catalog or lost its licence, a retired
   sound reached a pick, a weeded sound reached a recommendation, a cue file is
   missing, or an output no longer matches the report it claims.

Offline: `--no-pull` uses the newest local report; `--report <file>` pins one.
Built state: 309 taps, 300 pairs (117 from shippable sounds), 33 usable pairs,
29/34 animations rated, 37/71 sounds rated, 24 retired evidence, curation 4 kept /
26 weeded, gates passed.

The job's Sound record then cites the map sha and tap count, not "the map".

### 5.2 Ask the map when planning cues

New `pipeline/lib_sfx_select.py`, used by `s3_plan`:

- each planned event carries an animation or motion type (`mask-up`, `word-rise`,
  `pop-in`, `connector`, ...),
- selector order: map pick (8+ with fits) → map backup (7) → kept selection
  candidate of the same kind/role → house file of the same **kind/role** → current
  slot round-robin,
- licence gate: only `own-*`, Pixabay, CC0 and credited CC BY are selectable for
  a delivered mix; undocumented-licence sounds can inform the role but not the file,
- every cue records `evidence: {source, animation, mean, n, fits, licence}` and
  `fallback: true|false`.

`s7_qc` can then print "12 cues: 9 map-backed, 3 fallback" instead of asserting
sound design happened. This is the step that changes a render.

### 5.3 One cue schema

`{at, eventId, sound, file, role, gainDb, onsetSec, startSec, durSec, evidence}`
as a JSON schema plus a validator test; make `build_colour_mix.py`,
`build_house_mix.py` and the overlay exporter emit/read it. Then a cue map for any
composition — overlay, full-frame card, colour beat — is interchangeable, and the
trainer can write it directly.

### 5.4 Grade what we actually build

Add the compositions we ship to the catalog as `motion`/`overlays` entries with
event tables (`id`, `t`, `motionType`, `zone`):
colour beat (31.73–43.95), HouseCut paper cards, three-things card variants. The
app's new variant rounds then grade alternates per event, and `overlay.js#cueSheet`
emits the cue map. That is the full-frame loop the app was built for.

### 5.5 Record it in the job

The README's Minimum job record "Sound" row gets the map version, the tap count
and the map-backed/fallback split. A render that used fallbacks is still shippable;
a render that claims evidence it did not have is not.

## 6. What the bridge should not do

- No live Worker call at render time — a pulled snapshot in the repo, refreshed
  deliberately, keeps renders offline and reproducible.
- No single tap overriding the house level table or the pass order.
- No shipping a sound whose licence is undocumented, however well it scored.
- No auto-adding every graded file to `assets/sfx/`; the render library stays
  curated and licence-checked.

## 7. Recommended first build

5.1 + 5.2 together: refresh chain and a selector that records its evidence.
That is three small files and one test, and it turns the 358 taps into decisions
the next render can be held to. 5.3–5.5 follow once the first job has run through
it.
