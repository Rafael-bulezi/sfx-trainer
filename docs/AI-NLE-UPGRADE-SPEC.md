# SOUNDFIT AI Video-Editing Studio Upgrade Spec

Saved from collaboration with the Gemini Pro agent on 2026-12-27 (`https://gemini.google.com/app/7c76dd72601da2e6`), grounded in the real local pipeline files under `C:\Users\rafae\Documents\2-Areas\video edting knowledge\`.

## Real Local Contracts

- **Pipeline scripts** (`pipeline/`): `s1_probe.py`, `s1b_frame_mine.py`, `s2_transcribe.py`, `s2b_cut.py`, `s2c_grade.py`, `s2d_punch.py`, `s3_plan.py`, `s3b_ref_select.py`, `s4_compose.py`, `s4b_cinematic.py`, `s4c_remotion_spec.py`, `s6_master.py`, `s7_qc.py`, `lib_sfx.py`, `lib_kinetic_type.py`, `lib_transitions.py`, `lib_silence.py`, `lib_print_grade.py`, `lib_refs.py`.
- **`plan.json`**: `[source, width, height, fps, duration, speech_end, language, hook, hook_has_number, caption_band_y, emphasis_ink, groups[{i, start, end, text, words[{t, start, end}], emphasis, emphasis_word, emphasis_start, numeric}], inserts, cues[{id, beat_id, t, event_t, file, path, role, fader_db, gain_db, reason, origin_verified_real_foley}], sfx_refused, attribution_owed, stats, references]`.
- **`words.json`**: `[source, duration, detected_language, model, silence_cut, segments[], words[{w, start, end, conf, seg, start_original, end_original, timing_basis}]]`.
- **Canonical `lib_sfx.py` roles & targets**: `whoosh` (-12.0), `pop` (-6.5), `click` (-7.0), `impact` (-5.0), `riser` (-5.0), `sting` (-6.5), `bed` (-19.0).
- **Hard rules** (`.agents/rules/video-editing-and-sfx.md`): 300-frame animation contact sheet (~6 fps), strictly 1–2 overlay zones per beat, no clinical/hex copy, real foley only (no `own-*` synthesized chirps in final video SFX), no whooshes under text pops, onset-locked `start = event_t - onset_s`.

## (A) Lossless Round-Trip Contract (`pipeline-bridge.js`)

Pure UMD JS module (zero DOM deps, Node unit-testable):

- Keep original parsed `plan.json` and `words.json` verbatim in memory (`rawPlan`, `rawWords`), never reconstructing from scratch on export.
- Preserve every cue's original metadata bag inside `clip._planCue`, original `cue.path` in `clip._planPath`, original `cue.role` in `clip._planRole`, and derived `onsetSec = Math.max(0, cue.event_t - cue.t)`.
- Never overwrite `cue.path` with browser `assets/sfx/...` or `blob:` URLs; resolve browser audio URLs separately.
- Preserve `planCue`, `planPath`, `planRole`, `onsetSec` across `serializeClip()` / `hydrateClip()` / `snapshotHistory()` / `splitClipAtTime()`.
- On clip drag/move: update both `t = round3(startTime)` and `event_t = round3(startTime + onsetSec)`.
- Map `clip.gainDb` to `fader_db` (and mirror `gain_db`).
- New browser-added clips emit `{ id: 'cue-ui-' + uid, beat_id, t, event_t, file, path, role, fader_db, gain_db, reason: 'manual_studio_edit', origin_verified_real_foley }`.

## (B) Phase 1 — Built Into Existing `sfx-trainer` (No Full Rewrite)

1. **`plan.json` + `words.json` drag-drop / picker loader & lossless exporter**: Auto-detect by keys inside `#edDropZone` and media picker; add **Export plan.json** and **Copy plan.json** to `#edExportPop`.
2. **Word-Level Timeline Ruler (`#tlWordRuler`) + Caption Band Guide**: Optional 28px strip under the time ruler rendering viewport-culled `words[]` pills, highlighting `emphasis_word` and numeric groups, click to seek, double-click to drop onset-locked SFX (`start = w.start - onset_s`), plus a subtle `caption_band_y` guide line over the `#editorScreen` video preview.
3. **Canonical `lib_sfx.py` Role Lanes (opt-in when `plan.json` is active)**: Track 0 `movement`, Track 1 `micro_foley`, Track 2 `impact`, Track 3 `ui` (keeping default 3 generic tracks for legacy sessions and existing tests).
4. **Live Pipeline QA Lint Panel (`QA Lint` tab in `#edInspector` + ruler tick markers)**:
   - `REAL_FOLEY_ONLY` (Error): `origin_verified_real_foley === false` or `/^own-/`.
   - `NO_WHOOSH_ON_TEXT` (Error): movement/whoosh cue within ±0.12s of a text-pop/group onset without an `inserts[]` cut/transition.
   - `ONSET_LOCK_DRIFT` (Warn): `|(event_t - t) - onset_s| > 0.04`.
   - `OVERLAY_ZONE_CAP` (Error): >2 simultaneous overlay zones (`inserts[]` + active `groups[]`).
   - `NO_CLINICAL_COPY` (Warn): hex codes (`/#[0-9a-f]{3,8}\b/i`) or debug tokens (`px`, `fps`, `TODO`, `01 / STEP`) in `groups[].text` / `inserts[]`.
   - `LOUDNESS_HEADROOM` (Warn): `fader_db > -2.0` or >3 cues within 80 ms.
   - Click any issue to seek playhead and select the offending clip.

## (C) Phase 2 — Resolve-Style 5-Page Shell (Deferred Pending Approval)

- Bottom page switcher: `Media | Edit | 2.5D Rig | Audio | QA & Deliver`.
- `Media`: Footage + `words.json` + `plan.json` + RGBA plates bin + 9:16 pupil eye-line overlay (`x=50%`, `y=32–36%`).
- `Edit`: N-1 / N cut-seam split crosshair viewer.
- `2.5D Rig`: Interactive canvas implementing `aslani-style-repo/camera-rigs/aslani-rig-equations.md`.
- `Audio`: Full mixer strips + real-time Voice-vs-SFX RMS delta meter (`-9` to `-4` dB green band).
- `QA & Deliver`: 300-frame (~6 fps) visual contact sheet generator + bundle download + Cloudflare Worker sync.

## (D) Cloudflare Worker D1 `/api/projects` (Deferred Pending Approval)

`migrations/002_projects.sql` (`projects` table with `id`, `title`, `source_name`, `status`, `plan_json`, `words_json`, `lint_summary`, `version`, `updated_by`, timestamps), plus `GET /api/projects`, `GET /api/projects/:id`, `PUT /api/projects/:id` with `expected_version` optimistic concurrency (`409 Conflict`), 5 MB body cap, auth-gated like `/api/reports`, and offline fallback.

## (E) Remaining 3 Live Polish Checks from Gemini Re-Check

1. `corrupt.wav` in `#packDialog`: Already fixed in `8d5be0e` (`importPackFiles` filters via `readDuration`). Add timeout guard to `readDuration` if needed.
2. Mobile Overlay Motion (`390×844`): `select#ovKind` vs `.ov-el-toggle` 22×22px collision — ensure stacked flow clearance at narrow viewports.
3. Light-theme `#goodLabel` contrast: darken light-theme `--green-label` / `#goodLabel` to `#2E7D00` (~5.3:1 on white).
