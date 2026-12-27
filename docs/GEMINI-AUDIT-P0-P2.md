# SOUNDFIT (`sfx-trainer`) Major Audit Brief — Passes P0, P1 & P2

Paste this into the Gemini Pro thread (`https://gemini.google.com/app/7c76dd72601da2e6`) once its Chrome window is restored/visible.

## Baseline & Constraints
- **Zero-build vanilla HTML/CSS/UMD JS**, `$0` budget, Intel `i5-6200U` / HD Graphics `520` (`ANGLE D3D11`, WebGL2 `max3dSize: 2048`, `hasHalfFloat: true`), `C:` free disk `3,445.8 MB` (`~3.4 GB`).
- **Commits ahead of `origin/master` (`8d5be0e`)**: `160cb15` (Phase 1 bridge), `96ade0a` (10-agent swarm), `74d30c9` (apply ops + presence), `19a36db` (3-col NLE), `37f09bf` (P0), `89f9177` (P1), plus P2 commit (HEAD).
- **Local `pipeline/` files updated (outside `sfx-trainer` repo)**: `pipeline/s2c_grade.py`, `pipeline/s6_master.py` (`asoftclip=type=atan:param=2.5` caught live against `imageio_ffmpeg v9.0.2`, ceiling `[0.01 - 3]`).

## Changes Delivered
1. **P0 (`37f09bf`)**:
   - Loudness unified `-14.0 / -1.0` -> **`-16.0 LUFS / -1.5 dBTP`** across `video-editor.js`, `index.html`, `swarm-overlay.js`, `tests/editor.test.js`.
   - `timeline.js`: replaced uncompiled `overdrive` with `asoftclip=type=atan:param=2.5,lowpass=f=4200`; stamped `data-clip-id`, `data-role`, `data-locked`, `data-start-s` on `.tl-clip`.
   - `pipeline-bridge.js`: round-trips `fade_in_ms`, `fade_out_ms`, `voice_fx`, `keyframes`, `video_audio`, `grade`, `mastering` (`-16.0 / -1.5`).
   - `swarm-overlay.js`: expanded `MUTATING_OPS` (`set_fade`, `set_voice_fx`, `set_grade`, `set_lut`, `set_transform`, `camera_kf`, `set_speed`); synced `data-locked`; exported `isLocked`/`getLocks`.
   - Minimalist collapsible drawers (`40px` SFX rail -> `224px` -> expanded 2-col; `228px` AI HUD -> `320px` Pro -> `0px` hidden; `184px` compact dock) + **1-column `30px` Overlay/Caption tiles** (with `⊞` expand toggle in `localStorage`).
   - New `agent-api.js` (`window.SFX_AGENT_API`, `soundfit-agent-api/v1`) with atomic `applyOps`/`undoBatch`/`redoBatch` respecting human locks even with drawers collapsed.
2. **P1 (`89f9177`)**:
   - New `color-grade-gl.js`: Adobe `.cube` parser (`N <= 65`, R-fastest, `DOMAIN_MIN/MAX`), `RGBA16F` 3D LUT texture LRU (`<= 4` LUTs), GLSL ES 3.00 tetrahedral interpolation (`texelFetch`), Fritsch-Carlson spline curves (`256×1`), Bradford-approx WB, Lift/Gamma/Gain wheels, vignette/grain, 7 house looks (`clean`, `punch`, `cinema`, `teal-film`, `neutral`, `vusi-studio`, `doc-print`), `webglcontextlost` recovery + CSS fallback.
   - New `video-scopes.js`: `<= 160×284`, `<= 12 fps` throttled Waveform / RGB Parade / Vectorscope (`123°` skin line) / Histogram + `p1`/`p99` flags (`0%` CPU when collapsed).
   - `video-editor.js`: `normalizeGrade()` v2 preserving v1 root keys; pooled WebGL2 draw inside existing transform block.
   - `index.html`: IndexedDB `ED_MEDIA_DB` bumped `1 -> 2` (`luts` store with hydration), Pro Grading UI & Scopes drawer inside `Expand Pro`.
   - `pipeline/s2c_grade.py`: `--grade-json`, `--lut`, `--dry-run`, `utf-8-sig` Windows BOM safe, verified live with `imageio_ffmpeg v9.0.2` (`RC: 0`).
3. **P2 (HEAD)**:
   - `vendor/rnnoise.wasm`: `112,141 B` (`jitsi/rnnoise-wasm` Apache-2.0, magic `00 61 73 6D`, SHA256 `677147B9248AEDC0A00DE79DC090D1ECEAD37C08C8BB773A790DA16109D2C487`).
   - `voice-dsp-worklet.js` (`soundfit-voice-dsp`): pre-allocated circular `1920`-sample ring buffer, split-band De-Esser, 3-band LR4 multiband comp (`220 Hz` / `2.8 kHz`), 4× oversampled `-1.5 dBTP` lookahead limiter, K-weighted BS.1770-4 LUFS + RMS telemetry @ `10 Hz`. *(Note: RNNoise WASM binary is instantiated, while full Emscripten symbol binding for live `rnnoise_process_frame` falls back cleanly to soft floor gate pending symbol audit.)*
   - `voice-dsp.js`: HPF + 4-band EQ + live SVG curve + procedural stereo room IRs (`studio_booth`, `room_warm`, `hall_cinematic`, `0 B` external WAVs) + FFmpeg parity compiler + Voice/SFX `-9..-4 dB` delta badge.
   - `pipeline/s6_master.py`: compiles `video_audio.dsp_chain`, `voice_fx`, per-cue `afade`, `keyframes` (`volume=...:eval=frame`) before `adelay`, `--dry-run`; verified live with `imageio_ffmpeg v9.0.2` (`RC: 0`).
   - 5-page switcher (`Media | Edit | 2.5D Rig | Audio | QA & Deliver`), `A..F` × `T1..T7` rig presets, single-canvas 300-frame contact sheet (`0 B` disk), full-width split Overlay timeline (`1346 / 1366 px`).
   - Local-only Cloudflare D1 draft: `server/migrations/0003_projects.sql` (`5 MB` cap).

## Verification Run
- `node --test tests/*.test.js` -> **53/53 pass** (`1.59s`)
- `node --check voice-dsp-worklet.js` -> exit `0`
- `node tests/library.test.js` -> **341 sounds pass**
- `node tests/pack.test.js` -> **pass**
- `py_compile` + live `imageio_ffmpeg v9.0.2` tests on `s2c_grade.py` and `s6_master.py` -> **RC 0**
- Chrome screenshots verified: `p2-edit-compact.png`, `p2-audio-dsp.png`, `p2-pro-grade.png`, `p2-overlay-1col.png`, `p2-mobile-overlay.png`.

## Audit Questions (Be Blunt)
1. **Top 5 real bugs or race conditions** across `agent-api.js`, `color-grade-gl.js`, `voice-dsp-worklet.js`, `s2c_grade.py`, and `s6_master.py` (especially: RNNoise Emscripten export binding, `undoBatch` vs editor `edUndoLedger` desync, `edBuildSheetBtn` concurrent seeks, `data-locked` persistence across `timeline.js` re-renders, `s6_master.py` missing `cue["duration"]` fallback for `fade_out_ms`).
2. **Exact fixes** ranked by severity before pushing `origin/master` and deploying Vercel + Cloudflare D1 `0003_projects.sql`.
3. **Color & DSP parity gaps** between browser shaders/worklets and `s2c_grade.py`/`s6_master.py` (e.g., `curves` spline vs FFmpeg linear knot interpolation, `vignette` formula, `deesser` parameter scaling).
