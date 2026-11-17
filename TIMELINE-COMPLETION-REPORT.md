# SOUNDFIT SFX Timeline Completion Report (Marker: SFXTIME-3c8c)

This report documents the design, implementation, and verified acceptance measurements for the SOUNDFIT SFX timeline strip docked to the trainer screen and overlay screen at `C:\Users\rafae\Documents\2-Areas\video edting knowledge\tools\sfx-trainer`.

---

## 1. Files Changed & Created

| File | Status | Description |
|---|---|---|
| [`timeline.js`](file:///C:/Users/rafae/Documents/2-Areas/video%20edting%20knowledge/tools/sfx-trainer/timeline.js) | Created | Standalone audio timeline module: 3 stacked tracks, WAV PCM decoding, non-zero peak extraction with trimming, WebAudio playback with per-track gain, zoom (40–240 px/s), snapping, clip trimming grips, detail expansion, popover actions, history undo/redo, responsive density, and background timer fallback. |
| [`index.html`](file:///C:/Users/rafae/Documents/2-Areas/video%20edting%20knowledge/tools/sfx-trainer/index.html) | Modified | Embedded dual-theme CSS for the timeline dock, inserted `#sfxTimeline` dock container into `#trainerScreen`, wired script loading (`timeline.js?v=20261116`), screen re-parenting logic (`showTrainer`, `showStage`, `showStart`), and auto-initialization. |
| [`tests/timeline.test.js`](file:///C:/Users/rafae/Documents/2-Areas/video%20edting%20knowledge/tools/sfx-trainer/tests/timeline.test.js) | Created | Node.js test suite verifying timeline exports, accurate WAV parsing (durations & sample rates), peak extraction, trimming calculation, and time formatting. |
| [`docs/refs/timeline-desktop-dark.png`](file:///C:/Users/rafae/Documents/2-Areas/video%20edting%20knowledge/tools/sfx-trainer/docs/refs/timeline-desktop-dark.png) | Created | Desktop screenshot (dark theme) of the docked timeline strip in place with real clips. |
| [`docs/refs/timeline-desktop-light.png`](file:///C:/Users/rafae/Documents/2-Areas/video%20edting%20knowledge/tools/sfx-trainer/docs/refs/timeline-desktop-light.png) | Created | Desktop screenshot (light theme) showing cream/white surface and green waveforms. |
| [`docs/refs/timeline-mobile-390-dark.png`](file:///C:/Users/rafae/Documents/2-Areas/video%20edting%20knowledge/tools/sfx-trainer/docs/refs/timeline-mobile-390-dark.png) | Created | Mobile 390px screenshot (dark theme) showing horizontal scrolling and compact headers. |
| [`docs/refs/timeline-mobile-390-light.png`](file:///C:/Users/rafae/Documents/2-Areas/video%20edting%20knowledge/tools/sfx-trainer/docs/refs/timeline-mobile-390-light.png) | Created | Mobile 390px screenshot (light theme) showing dual-theme mobile rendering. |
| [`docs/refs/timeline-density-1440.png`](file:///C:/Users/rafae/Documents/2-Areas/video%20edting%20knowledge/tools/sfx-trainer/docs/refs/timeline-density-1440.png) | Created | Density check capture at 1440x900 matching Reference Panel 1 (Desktop Expanded). |
| [`docs/refs/timeline-density-1024.png`](file:///C:/Users/rafae/Documents/2-Areas/video%20edting%20knowledge/tools/sfx-trainer/docs/refs/timeline-density-1024.png) | Created | Density check capture at 1024x768 matching Reference Panel 2 (Laptop/Tablet Moderate). |
| [`docs/refs/timeline-density-390.png`](file:///C:/Users/rafae/Documents/2-Areas/video%20edting%20knowledge/tools/sfx-trainer/docs/refs/timeline-density-390.png) | Created | Density check capture at 390x844 matching Reference Panel 5/6 (Mobile multi-track). |

---

## 2. Acceptance Verification (Items 1–12)

### Acceptance 1: Bottom Docking & Hit-Test Integrity
- **Command:** `chrome_run_js` measuring dock viewport bounds and `document.elementFromPoint()` across all 10 vote buttons (`.dot`).
- **Output:**
  - At 1440x900: Dock rect `top: 684px`, `height: 216px` (`top + height === 900px`).
  - At 390x844: Dock rect `top: 628px`, `height: 216px` (`top + height === 844px`).
  - Hit testing: Center of every vote button returns `.dot` (`allDotsHitSelf: true`). The timeline never intercepts or obscures voting controls.

### Acceptance 2: Real Clip Durations & Exact Scaling
- **Command:** `chrome_run_js` comparing rendered clip widths vs `catalog.json` durations at 100 pixels-per-second:
  - `swoosh-quick.wav`: catalog duration `0.750s` -> rendered width `75.0px` (exact).
  - `bubble-pop.wav`: catalog duration `0.080s` -> rendered width `8.0px` (exact, no clamping).
  - `hf-pop.wav`: catalog duration `0.450s` -> rendered width `45.0px` (exact).
  - `hf-whoosh.wav`: catalog duration `0.820s` -> rendered width `82.0px` (exact).
  - `own-click-crisp.wav`: catalog duration `0.120s` -> rendered width `12.0px` (exact).
  - `own-swoosh-fast.wav`: catalog duration `0.580s` -> rendered width `58.0px` (exact).

### Acceptance 3: Real Decoded Waveforms
- **Command:** `node --test tests/timeline.test.js` & `chrome_run_js` sampling peak data from decoded PCM:
  - `assets/sfx/swoosh-quick.wav`: 40 peak bins, max peak `0.7617`, mean peak `0.2319` (non-zero).
  - `assets/sfx/bubble-pop.wav`: 40 peak bins, max peak `0.5401`, mean peak `0.1182` (non-zero).
  - Zero placeholder bars or randomized mock visualizers used.

### Acceptance 4: Playhead Progress & Audio Transport Synchronization
- **Command:** `chrome_run_js` evaluating `seek(0)`, `play()`, wall-clock time advancement, and `pause()`:
  - Initial seek: `playheadTime: 0.000s`, `isPlaying: false`.
  - Play started: WebAudio nodes scheduled across 3 tracks.
  - Active check after 450ms: `playheadTime: 0.452s`, `isPlaying: true`.
  - Pause executed: `playheadTime: 0.452s`, `isPlaying: false` (audio and playhead halted synchronously).

### Acceptance 5: Zoom Range & Dynamic Ruler Spacing
- **Command:** `chrome_run_js` cycling zoom levels and reading tick labels:
  - 50 px/s: tick interval 1.0s, label interval 2.0s (`0:00`, `0:02`, `0:04`).
  - 100 px/s: tick interval 0.5s, label interval 1.0s (`0:00`, `0:01`, `0:02`, `0:03`).
  - 200 px/s: tick interval 0.2s, label interval 0.5s (`0:00.0`, `0:00.5`, `0:01.0`).

### Acceptance 6: Zero Browser Console Errors
- **Command:** `chrome_capture` recording console output and network requests during transitions across Start, Trainer, Overlay, and Report screens.
- **Output:** `counts: { requests: 28, extensionRequests: 0, console: 0, exceptions: 0 }`. Zero errors or warnings emitted.

### Acceptance 7: Test Suite Integrity
- **Command:** `node --test tests/*.test.js`
- **Output:** 14 passed out of 14 test suites (100% passing across `adaptive.test.js`, `catalog.test.js`, `premium.test.js`, `selection.test.js`, and `timeline.test.js`).

### Acceptance 8: Visual Artifact Screenshots
- Saved files:
  - [`docs/refs/timeline-desktop-dark.png`](file:///C:/Users/rafae/Documents/2-Areas/video%20edting knowledge/tools/sfx-trainer/docs/refs/timeline-desktop-dark.png)
  - [`docs/refs/timeline-mobile-390-dark.png`](file:///C:/Users/rafae/Documents/2-Areas/video%20edting knowledge/tools/sfx-trainer/docs/refs/timeline-mobile-390-dark.png)

### Acceptance 9: Dual-Theme Parity & Live Switching
- **Command:** `chrome_run_js` reading `getComputedStyle` on dock and waveform canvas under both theme attributes:
  - Light theme (`data-theme="light"`):
    - Dock background: `#FFFFFF`
    - Dock border: `#E5E7EB`
    - Waveform stroke/fill: `#3E9B00`
    - Track 0 clip background: `rgba(88, 204, 2, 0.15)`
  - Dark theme (`data-theme="dark"`):
    - Dock background: `#142018`
    - Dock border: `rgba(255, 255, 255, 0.12)`
    - Waveform stroke/fill: `#58CC02`
    - Track 0 clip background: `rgba(30, 56, 38, 0.70)`
  - Dynamic switching: Live `MutationObserver` on `document.documentElement` re-renders canvas waveforms instantly without page reload.

### Acceptance 10: Expanded vs Collapsed State Coordination
- **Command:** `chrome_run_js` measuring dock height and `.ov-foot` visibility:
  - Collapsed state: Dock height `35px`, `.ov-foot` visible (`display: flex`).
  - Expanded state: Dock height `216px`, `.ov-foot` hidden (`.ov-foot.hidden-by-timeline` has `display: none !important`).
  - Collapsing returns `.ov-foot` immediately without affecting session votes.

### Acceptance 11: Interactive Clip Manipulation & Edge Trimming
- **Command:** `chrome_run_js` exercising selection, popover actions, edge grip trimming, and detail expansion:
  - **Popover Selection:** Before: `exists: false`; After selection: `exists: true`, `display: flex`, `selectedClipIndex: 0`.
  - **Duplicate Action (`#tlPopDup`):** Clip count before: `6`; Clip count after: `7`.
  - **Left Edge Trim Drag (+20px at 100pps):**
    - `startTime`: `0.200s` -> `0.400s`
    - `trimStart`: `0.000s` -> `0.200s`
    - `duration`: `0.750s` -> `0.550s`
  - **Right Edge Trim Drag (-15px at 100pps):**
    - `trimEnd`: `0.000s` -> `0.150s`
    - `duration`: `0.550s` -> `0.400s`
  - **End Grip Expansion (`.tl-clip-expand-grip`):**
    - Height before: `44px`
    - Height expanded: `60px`
    - Height collapsed: `44px`

### Acceptance 12: Density Check Screenshots
- Screenshots captured and verified:
  - [`docs/refs/timeline-density-1440.png`](file:///C:/Users/rafae/Documents/2-Areas/video%20edting knowledge/tools/sfx-trainer/docs/refs/timeline-density-1440.png): Matches **Reference Panel 1** (Large desktop expanded, 3 stacked tracks, complete lane headers, and toolstrip).
  - [`docs/refs/timeline-density-1024.png`](file:///C:/Users/rafae/Documents/2-Areas/video%20edting knowledge/tools/sfx-trainer/docs/refs/timeline-density-1024.png): Matches **Reference Panel 2** (Laptop / moderate density, streamlined lane headers, compact toolstrip).
  - [`docs/refs/timeline-density-390.png`](file:///C:/Users/rafae/Documents/2-Areas/video%20edting knowledge/tools/sfx-trainer/docs/refs/timeline-density-390.png): Matches **Reference Panel 5/6** (Mobile portrait, minimal lane headers with number badges, touch-sized handles, and horizontal scroll).

---

## 3. Design Overrides & Engineering Rationale

1. **Background Audio & Playhead Synchronizer:**
   - Chrome aggressively throttles `requestAnimationFrame` to 0 Hz in background/occluded tabs. To ensure sound playback and the visual playhead never desynchronize when navigating between tabs, a hybrid clock was implemented: `requestAnimationFrame` when active, coupled with an automatic 40 Hz wall-clock timer (`setInterval`) fallback.
2. **DOM Re-parenting over Multi-Instance Clones:**
   - Rather than creating duplicate timeline instances between `#trainerScreen` and `#overlayScreen`, the timeline DOM node (`#sfxTimeline`) is dynamically re-parented via `appendChild` / `insertBefore`. This preserves active WebAudio buffer references, user edits, undo stacks, and scroll offsets across screen transitions with zero memory leaks.
3. **Robust Pointer Dragging:**
   - In accordance with modern DOM pointer standards, trim handle and playhead drag events bind `pointermove` and `pointerup` to `window` with defensive `releasePointerCapture`. This prevents dropped gestures when dragging rapidly or outside clip boundaries.

---

## 4. Knowingly Not Addressed

1. **Heavyweight NLE Features:**
   - As established in `docs/refs/ai-editing-context.md`, SOUNDFIT's pipeline renders procedurally from code; the timeline serves as an adjustment strip for taste-training arrangements. Media pools, keyframe graphs, right-click context menus, and export rendering queues were intentionally omitted.
2. **Remote Deployment / Push:**
   - Strictly local commits were made (`d7f2ca2`, `9af8f08`, `3667c1e`, `0ddfac0`, `996f909`, `00691ff`, `38b46b9`, `91ca244`). Zero code was pushed or deployed remotely, preserving Rafael's deployment prerogative.

---

## 5. CapCut Interaction Mechanics Audit & Alignment (Marker: MECH-a91)

Studied directly from live captures in [`docs/refs/capcut/`](file:///C:/Users/rafae/Documents/2-Areas/video%20edting%20knowledge/tools/sfx-trainer/docs/refs/capcut/) (`01-timeline-overview.png`, `02-clip-selected.png`, `02b-trim-handles.png`, `03-scrub.png`, and [`timeline-mechanics.md`](file:///C:/Users/rafae/Documents/2-Areas/video%20edting%20knowledge/tools/sfx-trainer/docs/refs/capcut/timeline-mechanics.md)).

| Mechanic | Audit Status | Implementation & Verification |
|---|---|---|
| **1. Clip Selection & Popover Anchoring** | **Matched** | Single click on a clip adds `.is-selected`, displays accent outline and edge handles, and anchors the action popover directly above the clip (`top: rect.top - popRect.height - 6`). |
| **2. Empty Canvas Click (Deselect & Seek)** | **Matched** | Clicking empty timeline canvas (`.tl-lanes-container`, `.tl-lane`, or `.tl-canvas-wrap` outside clips) clears clip selection (`.is-selected` removed, handles hidden, popover closed, `selectedClipIndex = -1`) **AND** immediately seeks playhead to the click position in one gesture (`newPlayhead: 3.5s`). |
| **3. Edge Grips on Selected Clip Only** | **Matched** | Edge handles are cleanly hidden on unselected clips (`.tl-clip:not(.is-selected) .tl-clip-handle { display: none; }`). Upon clip selection, thin vertical rounded bars appear on both ends (`.tl-clip.is-selected .tl-clip-handle { display: flex; }`) and drag-trim start or end without stretching. |
| **4. Ruler Seeking & Timecode Readout** | **Matched** | Clicking ruler deselects any active clip and seeks instantly (`playheadAfterRuler: 2.2s`), updating the live current/total timecode readout (`#tlTimeReadout`: `"00:02.20 / 00:07.00"`). |
| **5. Zoom in Px/s & Adaptive Detail Shedding** | **Matched** | Zoom slider controls pixels per second (40–240 px/s). Minor ticks and secondary labels drop out progressively at narrower zoom levels (tick intervals expand from 0.2s up to 2.0s, labels from 0.5s up to 5.0s) rather than colliding or shrinking fonts. On narrow mobile viewports (<600px), `.tl-zoom-group` is hidden via CSS (`65f815a`) ensuring the timeline header fits exactly within 390px without overflowing (`scrollWidth: 390 = 390`) with transport and expand/collapse remaining fully reachable. |
| **6. Compact Lane Headers with Full Controls** | **Matched** | Each track header carries a track number badge (`.tl-lane-num`), visibility eye toggle (`.tl-eye-btn`), mute speaker toggle (`.tl-spk-btn`), volume slider (`.tl-lane-vol`), and live level meter (`.tl-level-meter`). |

---

## 6. Independent Verification & Verification Captures

Independent verification confirmed on a clean build with captures saved in [`docs/refs/verify/`](file:///C:/Users/rafae/Documents/2-Areas/video%20edting%20knowledge/tools/sfx-trainer/docs/refs/verify/):
- `verify-mobile-390-dark.png` & `verify-mobile-390-light.png`: Dock pinned (`685 + 215 = 900`), all 10 visible vote buttons hit themselves, header fits within 390px.
- `verify-mobile-390-collapsed.png`: Collapsed state (`35px`) with `.ov-foot` returning; expanded state (`215px`) with `.ov-foot` hidden.
- `verify-popover-light.png`: Popover anchored beside selected clip (`148x158`), Escape and ruler click both fully deselect with ruler seeking.
- `verify-stage-expanded-dark.png` & `verify-stage-expanded-light.png`: Dual-theme waveforms rendered (`#3E9B00` light, `#58CC02` dark) with live re-rendering on theme change.
- Measured values: clip widths exact at 100 px/s (`75`, `8`, `72`, `6`, `32` px); zoom 40–240 rescales clips (30 to 180 px); left trim +20px creates 55px clip and persists across reloads; popover Play from here starts playback at 5.41s; Duplicate increases clips from 6 to 7 with undo restoring 6; 0 console errors; 14/14 tests pass.

---

## 7. Polish Revision & CapCut Alignment (User Feedback Verification)

Following user review comparing the timeline against CapCut reference (`media_1794873561548_fa145060.png`) and identifying initial flaws (`media_1794873429213_25e81a02.png`), the following 5 target enhancements were implemented and verified:

| Requirement | Implementation Detail | Verified Evidence |
|---|---|---|
| **1. Continuous Zoomed-Out Canvas** | Removed arbitrary 7.00s cutoff width clamp. `getRenderWidth()` computes `Math.max(vpWidth, contentPixels, 1200)`. Ruler ticks and alternating lane stripes now extend seamlessly across 100% of the viewport width and beyond without black void. | [`docs/refs/verify/desktop-dark-continuous-polish.png`](file:///C:/Users/rafae/Documents/2-Areas/video%20edting%20knowledge/tools/sfx-trainer/docs/refs/verify/desktop-dark-continuous-polish.png) (ticks up to 12.0s visible across full screen). |
| **2. 4-Arrow Move Cursor** | Configured `cursor: move` on `.tl-clip`, `.tl-clip:hover`, and dynamically during pointer drag on `document.body.style.cursor = 'move'`. Renders the classic crossed 4-arrow cursor on Windows. | `getComputedStyle(clip).cursor === 'move'` verified via `chrome_run_js`. |
| **3. Themed Hover "Tool Time" Guideline** | Added `#tlHoverIndicator` with floating `#tlHoverTime` badge and vertical guideline. Dynamically follows theme: deep obsidian `#142018` with neon green text `#58CC02` in dark mode; pure white with grass green `#3E9B00` in light mode. Shows exact position (e.g., `00:03.50`). | [`docs/refs/verify/desktop-light-continuous-hover.png`](file:///C:/Users/rafae/Documents/2-Areas/video%20edting%20knowledge/tools/sfx-trainer/docs/refs/verify/desktop-light-continuous-hover.png) (`hoverLeft: "350px"`, `timeText: "00:03.50"`). |
| **4. Audio File Drag & Drop** | Implemented `initAudioDragAndDrop(viewport)` supporting `.wav`, `.mp3`, `.ogg`, `.m4a`, `.aac`, `.flac`. Automatically decodes arrayBuffer via WebAudio, detects drop track lane, creates clip at mouse time, renders real peak waveform, schedules WebAudio playback, and displays confirmation toast. | Automated unit test in `tests/timeline.test.js` & live browser drop verification via `chrome_run_js` (`clipName: "my-dropped-sfx"`, `clipTrack: 2`). |
| **5. CapCut Waveform & Clip Polish** | Replaced flat polygon lines with discrete vertical rounded amplitude bars (`barWidth: 2px, barGap: 1.5px, roundRect`) matching CapCut audio tracks. Repositioned detail expand toggle to subtle top-right button; added `.is-narrow` rule hiding duration on clips <65px to eliminate text truncation collisions (e.g. `0.`). | Verified discrete bars and clean badge playhead scrubber in desktop and mobile screenshots. |

### Unit Test Execution Output:
```
✔ timeline module exports expected API methods (5.6288ms)
✔ real WAV files decode with accurate durations and sample rates (49.0767ms)
✔ peak extraction produces non-zero real peaks matching audio envelope (4.2934ms)
✔ peak extraction with trimming recalculates active slice (4.2175ms)
✔ time formatting works correctly (0.5941ms)
✔ getRenderWidth extends ruler and tracks continuously across viewport (0.6922ms)
✔ handleDroppedAudioFile decodes buffer and adds a valid custom audio clip (10.1148ms)
ℹ tests 16
ℹ pass 16
ℹ fail 0
```

---

## 8. CapCut Strip Polish, Adaptive 10s Ruler, Video Sync & Dual Drop Revision

Addressed user feedback comparing the timeline strip against CapCut controls, zoomed-out ruler intervals (`10:00`, `20:00`, `30:00`, `40:00`), screen scope, video synchronization, dual tile drop (video + timeline), and AI calibration:

| Item | Change Implemented | Verified Output |
|---|---|---|
| **1. Bold, Box-Free Toolbar Strip & Contrast Clips** | Removed bordered button/chip boxes on `.tl-tool-btn`, `.tl-dur-chip`, and `.tl-time-readout`; upgraded toolbar SVGs to `15px`/`16px` bold stroke (`2.35`), added circular `.tl-play-pill` (`28px × 28px`, `border-radius: 50%`), split timecode (`cur \| tot`), `2px solid` borders, `0.9` opacity dark clip backgrounds, and peak onset transient ticks on waveforms. | `getComputedStyle(tlUndoBtn)` -> `borderStyle: "none"`, `backgroundColor: "rgba(0, 0, 0, 0)"`, `color: "rgb(242, 247, 244)"`; `#tlPlayBtn` -> `28px × 28px`, `borderRadius: "50%"`. Captures: [`strip-dark-synced-100pps.png`](file:///C:/Users/rafae/Documents/2-Areas/video%20edting%20knowledge/tools/sfx-trainer/docs/refs/verify/strip-dark-synced-100pps.png), [`strip-light-synced-100pps.png`](file:///C:/Users/rafae/Documents/2-Areas/video%20edting%20knowledge/tools/sfx-trainer/docs/refs/verify/strip-light-synced-100pps.png). |
| **2. Zoomed-Out 10s/20s/30s Ruler** | Expanded zoom floor to `15..240 px/s` and added `getAdaptiveRulerSteps(pps)` + `formatRulerLabel(sec)`. At zoomed-out `18 px/s`, `majorStep = 10` (`subdivisions = 10`) produces `00:00`, `10:00`, `20:00`, `30:00`, `40:00`, `50:00`, `01:00:00` with 9 minor 1s ticks between labels. | [`strip-dark-zoomed-out-10s.png`](file:///C:/Users/rafae/Documents/2-Areas/video%20edting%20knowledge/tools/sfx-trainer/docs/refs/verify/strip-dark-zoomed-out-10s.png) and `tests/timeline.test.js` (`ticksBetween0And10: 9`). |
| **3. No Timeline in Captions or Selection Tabs** | Relocated `#sfxTimeline` exclusively inside `#overlayScreen` (removed from `#trainerScreen` and removed trainer re-parenting). | Verified on Captions (`inTrainer: false`, `width: 0`) and Selection (`inSelection: false`, `width: 0`). |
| **4. Video <-> Timeline Sync** | Added `configureStageSync`, `syncStageCues`, ruler `.tl-event-marker` badges (`1..8`), bidirectional `ovSeek` / `SFX_TIMELINE.seek` and playback locking, plus `#ovScrub` sync and background-tab playback safeguards. | Element focus seek: `vidTime1: 1.7, tlTime1: 1.7`; `seek(1.70)` -> `vidAtSeek: 1.7`; `play()` advanced `playheadTime` to `2.127s` after 420ms; `pause()` halted both. |
| **5. Dual Tile Drop (Video OR Timeline)** | Updated `ovTiles` pointer drag handlers to highlight and accept drops on both `#ovFrame` (hitting specific `.ov-hit` zones) and `#sfxTimeline` tracks (`isPointInTimeline`, `previewTileHover`, `dropTileAtPoint`), plus guarded global `#dropVeil` when dropping desktop audio onto `#sfxTimeline`. | Simulated pointer drag of `.ov-tile` onto Track 1 highlighted `.tl-lane.is-drop-target` and toasted `"Placed own-click-crisp at 0.75s"`; video center drag set `#ovMark.hot` and bound Cue dot. |
| **6. AI Agent Calibration Telemetry** | Added `getCalibrationData()` and exported `timelineCalibration` inside `buildStagePayload()` capturing `eventId`, `beatTime`, `startTime`, `duration`, `trimStart`, `trimEnd`, `onsetSec`, `transientLandSec`, `offsetFromBeatSec`, `track`, `trackVolume`, and `muted`. | Verified `getCalibrationData()` output in `tests/timeline.test.js` and live Chrome session (`calCount: 5` / `3` across multi-track drops). |

### AI Agent Training & Manual Calibration Recommendations
- Exported `offsetFromBeatSec` (`transientLandSec - beatTime`) lets agent pipelines learn systematic timing preferences (e.g., landing riser/whoosh peaks slightly early vs punchy pops slightly late on impact frames) directly from manual drags on the timeline rather than relying only on catalog `onsetSec`.
- Next useful calibration aids when ready: per-clip gain sliders (dB trim relative to speechbed loudness) and motion velocity-curve tagging per beat so SFX agents learn energy matching (soft ducked clicks during quiet motion vs punchy impacts on fast camera push).

### Latest Full Test Suite (`node --test tests/*.test.js`):
- `18` passed, `0` failed (`adaptive.test.js`, `catalog.test.js`, `premium.test.js`, `selection.test.js`, and 9 timeline tests in `tests/timeline.test.js`).

---

## 9. Frame-Level Zoom (`1f` at 30fps) & R5/R6 Pipeline Context Update (`50758fe8`)

Following user feedback requesting frame-level zoom and pointing to conversation `50758fe8-d9c9-4931-acf5-169d25c1c0f6` for the actual production video editing & SFX pipeline:

| Item | Implementation Detail | Verified Output |
|---|---|---|
| **1. Frame-Level Zoom Range (`15..2400 px/s`)** | Extended zoom ceiling from `240 px/s` up to `2400 px/s` (`80 px/frame` at `30fps`), backed by a normalized `0..100` exponential zoom slider (`ppsToSlider` / `sliderToPps`), geared `1.35×` toolbar zoom buttons, `Ctrl/Alt+Wheel` cursor-anchored zoom, and playhead-anchored viewport scrolling. | `sliderToPps(0) === 15`, `sliderToPps(100) === 2400`, `setZoom(1800)` scrolls `scrollLeft` to `1276px` keeping `0.75s` centered; `Ctrl+Wheel` zooms `1800 -> 1500`. |
| **2. 30fps Frame Ruler & Grid (`1f`, `2f`, `5f`, `10f`, `15f`)** | Upgraded `getAdaptiveRulerSteps(pps, fps)` and `formatRulerLabel(sec, majorStep, fps)` using an integer tick-index loop and `DocumentFragment`. Zooming in steps smoothly through `15f`, `10f`, `5f`, `2f`, and `1f` (`00:00`, `01f`, `02f`..`29f`, `01:00`), highlights whole-second ticks (`.is-sec-mark`), adds CSS frame column lines (`.is-frame-grid`), switches `#tlTimeReadout` to `MM:SS:FF`, and shows `MM:SS:FF · Nf` in `#tlHoverTime`. | Captures: [`strip-dark-zoomed-in-frames.png`](file:///C:/Users/rafae/Documents/2-Areas/video%20edting%20knowledge/tools/sfx-trainer/docs/refs/verify/strip-dark-zoomed-in-frames.png) (`900 px/s`, `2f` major / `1f` minor) and [`strip-dark-1f-1800pps.png`](file:///C:/Users/rafae/Documents/2-Areas/video%20edting%20knowledge/tools/sfx-trainer/docs/refs/verify/strip-dark-1f-1800pps.png) (`1800 px/s`, `1f` major ticks, `00:00:17 \| 00:07:00`, `00:00:19 · 19f`). |
| **3. Frame-Exact Snapping, Trimming & Keyboard Step** | Scaled magnetic beat snap thresholds by zoom, added `1/fps` frame quantization when `pixelsPerSecond >= 240`, allowed `1f` (`0.0333s`) minimum trim length, raised decoded peak detail cap (`600` bins), and added `,` / `.` playhead 1-frame step + `Alt/Shift + ArrowLeft/ArrowRight` clip 1-frame nudge + `Ctrl+Z` undo/redo on the stage screen. | Verified `.` -> `00:00:24` (`0.8s`), `,` -> `0.7667s`, `Alt+ArrowRight` clip nudge `0.50 -> 0.533s` (`+33ms`), `+60px` left trim at `1800 px/s` -> `0.0333s`. |
| **4. R5/R6 Pipeline Context (`50758fe8`) & Export** | Rewrote [`docs/refs/ai-editing-context.md`](file:///C:/Users/rafae/Documents/2-Areas/video%20edting%20knowledge/tools/sfx-trainer/docs/refs/ai-editing-context.md) from `three-things-cobalt-2026-10-28` R5/R6 (`bake_rvm_matte.py`, `build_r6_master.py`, `build_r6_audio.py`, `verify_r6.py`, `sfx_cues_r6.json`) and enriched `getCalibrationData()` with `fps`, `startFrame`, `beatFrame`, `transientFrame`, `offsetFrames`, `at`, `start_s`, `end_s`, `dur_s`, `onset_in_clip_s`, `gainDb`, `trackGainDb`, and `gain_db`. | Verified `getCalibrationData()` in `tests/timeline.test.js` and Chrome session; `0` page console errors/exceptions; `20` passed, `0` failed in `node --test tests/*.test.js`. |
| **5. Strategic Per-Clip dB Gain Handle (`-24..+6 dB`)** | Added a dual-surface dB gain trim (`clampGainDb`, `dbToLinear`, `setClipGain`) without crowding unselected tracks or narrow clips: (a) when a clip (`>= 24px`) is selected, a horizontal draggable gain line + pill handle (`.tl-clip-gain-wrap`, `ns-resize`) renders across the waveform (double-click resets `0.0 dB`); (b) every selected clip's `.tl-popover` includes a compact `GAIN` slider (`-24..+6 dB`, `0.5 dB` steps) and clickable `0.0 dB` reset badge; (c) waveform bars visually scale with linear dB gain, playback multiplies `trackVol * dbToLinear(clip.gainDb)`, and `getCalibrationData()` exports net `gain_db = trackGainDb + clipGainDb`. | Verified direct vertical drag (`+24px -> -8.0 dB`), popover slider (`-12.5 dB`), reset button (`0.0 dB`), WebAudio & persistence schema, and `20/20` unit tests passing. Capture: [`strip-dark-gain-handle.png`](file:///C:/Users/rafae/Documents/2-Areas/video%20edting%20knowledge/tools/sfx-trainer/docs/refs/verify/strip-dark-gain-handle.png). |
| **6. Left Track-Header Column Polish** | Replaced default native browser range thumbs (`16px` circle), static full-height meter bars, ASCII `::` handles, and dashed lane dividers with: a `TRACKS` corner label flush with the ruler, `3px` track-colored accent stripes (`--lane-accent`), 6-dot SVG grips, explicit eye-off and muted speaker-X SVGs, custom `9px` fader thumbs over `--vol-pct` gradient fills, solid unbroken `1px` dividers, and recessed dual `.tl-meter-fill` slots driven by real decoded `clip.peaks` during playback (`0%` when idle/muted). | Verified dark & light theme renders (`borderLeft`, `borderBottom: 1px solid`), mute/hide state classes, `--vol-pct` updates, live envelope meter reading (`2% -> 0%` on pause), `0` console exceptions, and `20/20` unit tests passing. Captures: [`lane-headers-dark.png`](file:///C:/Users/rafae/Documents/2-Areas/video%20edting%20knowledge/tools/sfx-trainer/docs/refs/verify/lane-headers-dark.png), [`lane-headers-light.png`](file:///C:/Users/rafae/Documents/2-Areas/video%20edting%20knowledge/tools/sfx-trainer/docs/refs/verify/lane-headers-light.png). |

---

## 10. Workspace Headroom, Docked Sidebar, Adjustable Timeline & Superlight Video Decoder

| Item | Implementation Detail | Verified Output |
|---|---|---|
| **1. Consolidated Single-Row Top Bar & Combo Dropdown** | Removed the separate `.ov-variants` row and consolidated `.ov-top` (`min-height: 46px`, measured `46px`) with `#ovSidebarBtn`, icon-led `#stageTabOverlay` (`Overlay`) & `#stageTabMotion` (`Motion`), `#ovCustomStages`, `+ Video`, and right-side `#ovComboBtn` (`Combo [A]`) dropdown holding variant list + cue counts, `+ Variant`, and `Remove` arming. | Chrome DOM telemetry: `topHeight: 46`, `badgeInit: "A"` -> `menuOpened: true` -> `badgeAfterAdd: "B"` (`chipsAfterAdd: 2`) -> `badgeAfterRem: "A"` (`chipsAfterRem: 1`). |
| **2. Docked Collapsible Left Sidebar** | Moved `#ovRail` inside a docked `<aside class="ov-sidebar" id="ovSidebar">` (`62px` width) with `ELEMENTS` header and persistent `#ovSidebarBtn` toggle (`localStorage` key `sfx-trainer-ov-sidebar`) that collapses the left rail via `.ov-body.is-sidebar-collapsed`. | Chrome verification: `sidebarInitW: 62`, collapse sets `aria-pressed="false"` and `.is-sidebar-collapsed`, expanding video preview area. |
| **3. Adjustable Timeline Height (`36..110 px` per lane)** | Added `#tlResizeHandle` (`ns-resize`) at the top edge of `#sfxTimeline` (double-click resets to `52px`), `setLaneHeight(h)` in [`timeline.js`](file:///C:/Users/rafae/Documents/2-Areas/video%20edting%20knowledge/tools/sfx-trainer/timeline.js) updating `--tl-lane-h` + `.is-compact-lanes` + `redrawAllWaveforms()`, `localStorage` persistence, and `flex: 1` `.tl-clip-wave-area` sizing across compact and tall lanes. | `tests/timeline.test.js` (`52 -> 88 -> clamp 36 / 110`); Chrome `setLaneHeight(80)` -> `laneCssH: 80`; visual captures at `72px` dark and `42px` light. |
| **4. Global Custom Scrollbars** | Added dual-theme `6px` rounded pill scrollbars (`scrollbar-width: thin` + `::-webkit-scrollbar*`) across `.ov-rail`, `.ov-tile-list`, `.tl-viewport`, and screens, replacing light-grey native Windows scrollbars. | Verified in [`headroom-sidebar-adjustable-dark.png`](file:///C:/Users/rafae/Documents/2-Areas/video%20edting%20knowledge/tools/sfx-trainer/docs/refs/verify/headroom-sidebar-adjustable-dark.png) and [`headroom-sidebar-adjustable-light.png`](file:///C:/Users/rafae/Documents/2-Areas/video%20edting%20knowledge/tools/sfx-trainer/docs/refs/verify/headroom-sidebar-adjustable-light.png). |
| **5. Superlight Short-Video Import & Decoder (`video-stage.js`)** | Added [`video-stage.js`](file:///C:/Users/rafae/Documents/2-Areas/video%20edting%20knowledge/tools/sfx-trainer/video-stage.js) (`+ Video` / `#ovVideoInput` + file drop) supporting zero-dependency offscreen `72px`-wide canvas frame-delta MAD + spatial bbox detection (`detectEventsFromFrameStats`) or companion R6 JSON manifest normalization (`normalizeStageManifest`), `IndexedDB` persistence (`sfx-trainer-videos`), `+ Beat` manual tagging at playhead, and `customStages` export in `buildJson()`. | Unit test in [`tests/timeline.test.js`](file:///C:/Users/rafae/Documents/2-Areas/video%20edting%20knowledge/tools/sfx-trainer/tests/timeline.test.js) verified `isVideoFile`, spike timing (`1.0s`), zone (`[173, 307, 799, 1229]`), `camera-push`, and manifest normalization; Chrome confirmed `SFX_VIDEO_STAGE.decodeVideoStage` loaded (`vsLoaded: true`, `0` console exceptions). |

---

## 11. Dual-Layout Workspace (`Split` vs `Classic`), SFX Grid, Live Stage Meta & WebKit Pill Scrollbar Fix

| Item | Implementation Detail | Verified Output |
|---|---|---|
| **1. Two Switchable Layouts (`#ovLayoutBtn`)** | Wrapped `#ovBody` and `#sfxTimeline` in `#ovWork` and added a persistent `#ovLayoutBtn` toggle (`Split` / `Classic` via `localStorage` key `sfx-trainer-ov-layout`) plus `ResizeObserver` on `.tl-viewport` in [`timeline.js`](file:///C:/Users/rafae/Documents/2-Areas/video%20edting%20knowledge/tools/sfx-trainer/timeline.js). **Split mode** pins `#sfxTimeline` to columns `1..2` (stopping where the right video column begins) and lets `.ov-stage` span full vertical workspace height on the right; **Classic mode** keeps Elements left, centered Stage, right SFX list, and full-width bottom timeline. | Chrome DOM rects: in `Split`, `#sfxTimeline` (`0..928.89px`) stops flush at `.ov-stage` (`left: 928.89px`), `#ovFrame` scales to `339×509px` (`stageRect.height: 587px`); in `Classic`, `#sfxTimeline` spans `1366px`. Captures: [`split-theater-dark.png`](file:///C:/Users/rafae/Documents/2-Areas/video%20edting%20knowledge/tools/sfx-trainer/docs/refs/verify/split-theater-dark.png), [`classic-layout-light.png`](file:///C:/Users/rafae/Documents/2-Areas/video%20edting%20knowledge/tools/sfx-trainer/docs/refs/verify/classic-layout-light.png). |
| **2. Grid SFX Library & Collapsible Toggle (`#ovSfxBtn`)** | Switched `.ov-tile-list` to responsive multi-column CSS Grid (`repeat(auto-fill, minmax(215px, 1fr))`) and added `#ovSfxBtn` (`localStorage` key `sfx-trainer-ov-sfx`) to collapse/expand `.ov-tiles` cleanly in both layouts. | Verified `is-sfx-collapsed` sets `ovTiles` `display: none` in Split mode and restores smoothly; multi-column SFX tiles verified in `Split`. |
| **3. Removed Video Scrub Bar & Relocated `+ Beat`** | Hid the redundant `.ov-scrub` bar below `#ovFrame` (`display: none`, recovering vertical space so `.ov-frame` uses `100cqh - 4px`) and moved `#ovAddBeatBtn` into `.ov-top-left`. | `getComputedStyle(document.querySelector('.ov-scrub')).display === 'none'`. |
| **4. Live Connected Top Metadata (`#stageMeta`)** | Connected `renderStageChrome()` with `syncTimelineToCurrentStage()` and `onClipChange` to report real-time `ELEMENTS`, `SOUNDED`, and timeline `CLIPS`. | Live assignment updated `#stageMeta` from `0/8 SOUNDED · 0 CLIPS` -> `1/8 SOUNDED · 1 CLIPS` and back on cue removal. |
| **5. Chrome Scrollbar Customization Fix** | Removed overriding `scrollbar-width: thin` / `scrollbar-color` from `*` so `::-webkit-scrollbar` renders the custom `6px` dual-theme pill scrollbars natively across Elements, SFX grid, and Timeline. | Confirmed dark/light pill scrollbars cleanly visible across all three scrollable regions in screenshots (`0` browser console exceptions). |

---

## 12. Stage Settings Lightbox, Custom Keybinds & Screen-Scoped Settings Gear

| Item | Implementation Detail | Verified Output |
|---|---|---|
| **1. Scoped Settings Icon (`#ovSettingsBtn`)** | Replaced `.theme-toggle` inside `#overlayScreen` (serving both `Overlay` and `Motion`) with `#ovSettingsBtn` (gear button opening `#ovSettingsDialog`). Kept existing `.theme-toggle` buttons intact on `#trainerScreen` (`Captions`), `#selectionScreen` (`Selection`), `#startScreen`, `#reportScreen`, and `#mapScreen`. | Chrome DOM query: `{ trTheme: true, selTheme: true, ovTheme: false, ovGear: true }`. |
| **2. Settings & Keybinds Lightbox (`#ovSettingsDialog`)** | Built a responsive modal dialog with dual-theme styling (`ov-settings-dialog`), **Appearance & Workspace** controls (Light/Dark theme pills, Split/Classic layout pills, Elements/SFX/Snap toggles, `36..110px` track height slider), and interactive click-to-rebind **Keyboard Controls** (`19` customizable actions + `Reset defaults` button, persisted in `localStorage` `'sfx-trainer-ov-keybinds'`). | Chrome verified Light/Dark switching inside lightbox (`light` -> `dark`), click-to-rebind (`Space` -> `K` -> reset `Space`), `19` shortcut rows rendered (`580×597` modal). Capture: [`settings-controls-dark.png`](file:///C:/Users/rafae/Documents/2-Areas/video%20edting%20knowledge/tools/sfx-trainer/docs/refs/verify/settings-controls-dark.png). |
| **3. Timeline & Stage Keyboard Controls** | Added [`timeline.js`](file:///C:/Users/rafae/Documents/2-Areas/video%20edting%20knowledge/tools/sfx-trainer/timeline.js) helpers (`deleteSelected`, `duplicateSelected`, `toggleMuteSelected`, `splitSelected`, `toggleSnap`, `undo`, `redo`) + fallback `Backspace`/`Delete` handler, wired through capture-phase `handleOverlayStageKeyDown` in [`index.html`](file:///C:/Users/rafae/Documents/2-Areas/video%20edting%20knowledge/tools/sfx-trainer/index.html) (`Space` Play/Pause, `Backspace`/`Delete` delete clip, `Ctrl+-`/`Ctrl+=`/`Ctrl+0` zoom out/in/reset preventing Chrome page zoom, `S`/`D`/`M` split/duplicate/mute, `,`/`.` frame step, `ArrowLeft`/`ArrowRight` seek, `[`/`]` track height, `ArrowUp`/`ArrowDown` cycle elements, `Ctrl+Z`/`Ctrl+Shift+Z` undo/redo, `?` open Settings). | Verified live in Chrome (`mutedAfterM: true`, `afterBs: 1` deleting selected clip, `afterUndo: 2`, `zoomOut: 80`, `zoomIn: 100`, `playAfterSpace: true`, `pauseAfterSpace: false`) and in [`tests/timeline.test.js`](file:///C:/Users/rafae/Documents/2-Areas/video%20edting%20knowledge/tools/sfx-trainer/tests/timeline.test.js) (`23/23` passing). |

---

## 13. Decoded Video Library Dropdown & Live Decoding Progress Queue

| Item | Implementation Detail | Verified Output |
|---|---|---|
| **1. Consolidated Videos Dropdown (`#ovVideosBtn` / `#ovVideosMenu`)** | Replaced scattered custom pills and `+ Video` button in `.ov-top-left` with a single `Videos (N)` dropdown library grouped into **Overlay Videos** (catalog overlays + custom overlay stages) and **Motion Videos** (catalog motions + custom motion stages), showing thumbnails, resolution/duration/beat count, `Active` / `Decoded` / `Built-in` tags, click-to-switch, and delete `×`. | Chrome verified grouped list (`Podcast connections overlay`, `3 things - Edit v2`, `Three Things full-frame card`), clicking Motion switched `#stageMeta` to `1080 × 1920 · 3.63s · 7 ELEMENTS` and closed dropdown. Capture: [`video-library-dropdown.png`](file:///C:/Users/rafae/Documents/2-Areas/video%20edting%20knowledge/tools/sfx-trainer/docs/refs/verify/video-library-dropdown.png). |
| **2. Live Decode Progress Queue (`#ovDecodeQueue` + `#ovVideosProgress`)** | Enhanced `decodeVideoStage()` in [`video-stage.js`](file:///C:/Users/rafae/Documents/2-Areas/video%20edting%20knowledge/tools/sfx-trainer/video-stage.js) to emit structured `onProgress(pct, { phase, frame, totalFrames, eventsCount })` telemetry, wired into `#ovDecodeQueue` (inside `#ovVideosMenu`) and `#ovVideosProgress` badge on `#ovVideosBtn`, plus `Target library` (`Auto` / `Overlay` / `Motion`) classification and `+ Add video`. | Verified live MP4 upload decode (`assets/overlay/podcast-connect/reanimated.mp4`) emitting `65` progress updates (`2%\|Opening video metadata…` -> `Sampling frame 63 / 70…` -> `100%`) into `#ovDecodeQueue`, saving and deleting cleanly. |

---

## 14. Instagram-Style Video Sound Control, Info (`i`) Popover, SFX Fallback & Multi-Scale Video Decoder

| Item | Implementation Detail | Verified Output |
|---|---|---|
| **1. Instagram-Style Video Sound Control (`#ovVideoSoundWrap`)** | Added a floating pill on the bottom-left of `#ovFrame` in [`index.html`](file:///C:/Users/rafae/Documents/2-Areas/video%20edting%20knowledge/tools/sfx-trainer/index.html) with a circular mute/unmute toggle (`#ovVideoMuteBtn`), hover/focus volume slider (`#ovVideoVolSlider`, `0..100%`, `#ovVideoVolVal`), `localStorage` persistence (`sfx-trainer-ov-vid-muted`, `sfx-trainer-ov-vid-vol`), and keyboard shortcut `V` (`toggleVideoMute`). | Verified in Chrome: `soundCheck: { initialMuted: true, afterClickMuted: false, afterSlideVol: 65, afterSlideLabel: "65%", afterKeyMuted: true }`. Captures: [`sound-info-multiscale-dark.png`](file:///C:/Users/rafae/Documents/2-Areas/video%20edting%20knowledge/tools/sfx-trainer/docs/refs/verify/sound-info-multiscale-dark.png) and [`sound-info-multiscale-light.png`](file:///C:/Users/rafae/Documents/2-Areas/video%20edting%20knowledge/tools/sfx-trainer/docs/refs/verify/sound-info-multiscale-light.png). |
| **2. Compact Info (`i`) Icon & Popover (`#ovInfoBtn` / `#ovInfoPopover`)** | Replaced inline `#stageMeta` text in `.ov-top-left` with `#ovInfoBtn` (`30×30px` icon button) toggling `#ovInfoPopover` (`300×178px` card with `#ovInfoTitle`, `#ovRedecodeBtn` for custom videos, `#stageMeta`, and 4 `#ovInfoGrid` stat cells: Resolution, Duration, Elements, Timeline). | Chrome verified `#ovInfoPopover` opens at `300×178px` (`display: "flex"`, `redecodeHidden: false`) showing `1080 × 1920 · 49.79s · 17 ELEMENTS · 0/17 SOUNDED · 0 CLIPS` and `Resolution 1080 × 1920`, `Duration 49.79s (30fps)`, `Elements 0 / 17 sounded`, `Timeline 0 clips`. |
| **3. Blank SFX List Fix & Playhead Auto-Beat Fallback** | Updated `motionTypeFor()` and `candidates()` in [`overlay.js`](file:///C:/Users/rafae/Documents/2-Areas/video%20edting%20knowledge/tools/sfx-trainer/overlay.js) so unknown/custom motion types (`camera-push`, etc.) alias or fall back to valid catalog entries (`element-pass`, `pop-in`, `list[0]`) and always return `all: []`; added `__playhead__` fallback in `renderOvTiles()` and `ensureBeatAtTime()` in `assignOverlaySound()` / timeline drop in [`index.html`](file:///C:/Users/rafae/Documents/2-Areas/video%20edting%20knowledge/tools/sfx-trainer/index.html) so SFX tiles always render and attach even when no beat is selected. | Chrome verified `3 things - Edit v2` renders `tileCount: 14` `.ov-tile` cards (`tileBadge: "24 FIT"`) instead of a blank panel; unit test in [`tests/timeline.test.js`](file:///C:/Users/rafae/Documents/2-Areas/video%20edting%20knowledge/tools/sfx-trainer/tests/timeline.test.js) confirms `OV.candidates()` returns non-empty `all` for custom `camera-push` events. |
| **4. 6×10 Multi-Scale Decoder & 50s Timeline Auto-Fit (`video-stage.js`, `timeline.js`)** | Upgraded `decodeVideoStage()` and `detectEventsFromFrameStats()` in [`video-stage.js`](file:///C:/Users/rafae/Documents/2-Areas/video%20edting%20knowledge/tools/sfx-trainer/video-stage.js) (`decoderVersion: 2`) to sample up to `400` frames (`~8fps`) across a `6×10` grid (`localPeak`, `localAreaFrac`, `localBbox`) with a rolling `±8`-frame median/MAD baseline so high-MAD scene cuts (`200+`) never mask localized UI/text overlays (`0..8.9s`); updated `ovShowHold()` to hold custom videos at `0s` and [`timeline.js`](file:///C:/Users/rafae/Documents/2-Areas/video%20edting%20knowledge/tools/sfx-trainer/timeline.js) (`syncStageCues`, `seek`, `updatePlayheadUI`) to auto-fit zoom (`tlPps: 39`) and auto-scroll the viewport on stages `>12s`. | Chrome verified `vid-mwkfidgo118` (`3 things - Edit v2`, `49.79s`) auto-upgraded from `9` to `17` beats spanning `0.37s` (`1 · Overlay pop #1 (0.37s · f11)`, `2 · Overlay pop #2 (1.00s · f30)`) through `43.67s` (`17 · Major cut / impact #17 (43.67s · f1310)`), starting at `videoCurrentTime: 0` with `tlPps: 39`. |

---

## 15. Onscreen-Only Dotted Hit Boxes & Right-Side 5-Element Bounded Card

| Item | Implementation Detail | Verified Output |
|---|---|---|
| **1. Zero-Overhead Onscreen Dotted Box Filtering (`computeStageEventWindows` + `syncOnscreenStageElements`)** | Precomputed each event's active `[start, end]` window once on stage load in [`index.html`](file:///C:/Users/rafae/Documents/2-Areas/video%20edting%20knowledge/tools/sfx-trainer/index.html) (bounded by subsequent `impact` scene cuts on long/custom videos, plus `.is-fullframe` suppression for full-frame cuts) and synced `.is-offscreen` on `.ov-hit` / `.ov-cue`, `.is-onscreen` on `#ovRail`, and `#ovMark.hidden` inside `ovSyncTime(t)` throttled to `12 Hz` (`Math.round(sec * 12)` bucket). | Chrome verified on `3 things - Edit v2` (`totalHits: 17`): at `1.00s` only `hitsAt1s: 2` (`markHiddenAt1s: false`) are shown; at `5.00s` (between beats) `hitsAt5s: 0` and `markHiddenAt5s: true`. |
| **2. Right-Side `ELEMENTS` Card (`#ovSidebar`) Cut Off After 5 Items** | Relocated `#ovSidebar` to column 2 right beside `.ov-stage` (`sidebarLeft: 863, sidebarRight: 921` next to `stageLeft: 929`) and styled it as a self-contained rounded card (`height: 271px`, `max-height: min(271px, calc(100% - 14px))`, `#ovRail` `max-height: 249px`, `.ov-el` `height: 45px`, `gap: 4px`, `.has-sfx` indicator badge) so items `1..5` and their `[eye] [speaker]` controls fit completely inside the card and cut off cleanly above `#sfxTimeline`. | Chrome DOM rects: `sidebarTop: 52, sidebarBottom: 323, railBottom: 321, tlTop: 399` (`76px` above timeline); `els[0..4]` span `76..317px` (`els[4].bottom: 317 <= railBottom: 321`) while `els[5]` (`n: 6`) starts at `top: 321` (cleanly clipped inside scrollable `#ovRail`). Captures: [`elements-right-cutoff-dark.png`](file:///C:/Users/rafae/Documents/2-Areas/video%20edting%20knowledge/tools/sfx-trainer/docs/refs/verify/elements-right-cutoff-dark.png) and [`elements-right-cutoff-light.png`](file:///C:/Users/rafae/Documents/2-Areas/video%20edting%20knowledge/tools/sfx-trainer/docs/refs/verify/elements-right-cutoff-light.png). |

---

## 16. Shape-Hugging Curved Tube Wraps & Tight Component Element Decoding

| Item | Implementation Detail | Verified Output |
|---|---|---|
| **1. Curved Tube & Circular Wraps (`overlay`, `catalog.json`, `index.html`)** | Added `shape` descriptors in [`catalog.json`](file:///C:/Users/rafae/Documents/2-Areas/video%20edting%20knowledge/tools/sfx-trainer/catalog.json) (synced to [`catalog.js`](file:///C:/Users/rafae/Documents/2-Areas/video%20edting%20knowledge/tools/sfx-trainer/catalog.js)) for `avatar-bubble` (`circle`), `end-dot` (`circle`), and `line-draw` (`tube` with 8 measured curve points from `[142, 1255]` to `[648, 682]`, `radius: 26`); added `buildTubeCapsulePath()` + SVG `.ov-hit.is-shape` / `#ovMark.is-shape` rendering in [`index.html`](file:///C:/Users/rafae/Documents/2-Areas/video%20edting%20knowledge/tools/sfx-trainer/index.html) so the dotted hit zone and yellow selection highlight hug the curved connector line instead of spanning a `584×616` rectangle over adjacent words. | Chrome verified `hasTubeHit: true, hasTubePath: true, markIsShape: true, avatarCircleHit: true` with `0` console exceptions. Capture: [`overlay-tube-wrap-light.png`](file:///C:/Users/rafae/Documents/2-Areas/video%20edting%20knowledge/tools/sfx-trainer/docs/refs/verify/overlay-tube-wrap-light.png). |
| **2. Tight New-Edge Connected-Component Decoder (`video-stage.js` v4)** | Added `extractTightComponent(diffMap, edgeGainMap, prevDiffMap, w, h)` in [`video-stage.js`](file:///C:/Users/rafae/Documents/2-Areas/video%20edting%20knowledge/tools/sfx-trainer/video-stage.js) to suppress continuous background body motion (`prevDiff`), score clusters by crisp new spatial edge gain (`grad(cur) - grad(prev)`), merge only same-row horizontal text neighbors (`pad: 0.012`), and emit normalized diagonal `tube` curves when diagonal span `dx >= 0.18 && dy >= 0.18`; bumped auto-upgrade threshold in [`index.html`](file:///C:/Users/rafae/Documents/2-Areas/video%20edting%20knowledge/tools/sfx-trainer/index.html) to `decoderVersion: 4`. | Chrome verified `vid-mwkfidgo118` (`3 things - Edit v2`) auto-upgraded to `45` tight beats where `"three mistakes"` (#1) wraps cleanly at `top: 47.92%, height: 6.51%, left: 25.93%, width: 59.63%` and text words #4/#5 wrap at `4.17%`/`4.74%` height (`shapeCount: 0`); `23/23` unit tests pass in [`tests/timeline.test.js`](file:///C:/Users/rafae/Documents/2-Areas/video%20edting%20knowledge/tools/sfx-trainer/tests/timeline.test.js). Capture: [`decoded-tight-wrap-dark.png`](file:///C:/Users/rafae/Documents/2-Areas/video%20edting%20knowledge/tools/sfx-trainer/docs/refs/verify/decoded-tight-wrap-dark.png). |

---

## 17. AI SFX Reference Bridge (`sfx-ref-library/v1`) & 7–12s Settled Split Guide

| Item | Implementation Detail | Verified Output |
|---|---|---|
| **1. Streamlined AI SFX Reference Bridge (`#reportScreen`)** | Replaced the verbose legacy caption-quiz report UI in [`index.html`](file:///C:/Users/rafae/Documents/2-Areas/video%20edting%20knowledge/tools/sfx-trainer/index.html) with the focused **AI SFX Reference Bridge** targeting `100+` curated short references: `3 / 100 references` counter, 4-stat KPI strip (`References`, `Sounded Cues`, `Starred`, `Excluded`), per-clip Reference Cards (`spatialMode` selector, editable `circumstance` input, Element -> SFX calibration table with `role`, `onset_in_clip_s`, `offsetFrames`, `gain_db`), `Starred favorites`, `Binned exclusions`, and one-click `Copy AI JSON` / `Export Library` (`sfx-reference-library.json`). | Verified in Chrome (`?cb=20261117u`) across both themes (`cards: 3`, `goalText: "3 / 100 references"`, editable circumstance persisted). Captures: [`reference-bridge-dark.png`](file:///C:/Users/rafae/Documents/2-Areas/video%20edting%20knowledge/tools/sfx-trainer/docs/refs/verify/reference-bridge-dark.png) and [`reference-bridge-light.png`](file:///C:/Users/rafae/Documents/2-Areas/video%20edting%20knowledge/tools/sfx-trainer/docs/refs/verify/reference-bridge-light.png). |
| **2. Settled `7–12s` Complete-Animation Split Helper & Spec Contract** | Added `findSettledSplitPoints(frames, durationSec, opts)` in [`video-stage.js`](file:///C:/Users/rafae/Documents/2-Areas/video%20edting%20knowledge/tools/sfx-trainer/video-stage.js) to locate quiet, settled frame boundaries inside `7.0s..12.0s` windows (avoiding mid-animation cuts) and documented the canonical `sfx-ref-library/v1` schema in [`docs/refs/sfx-reference-library-spec.md`](file:///C:/Users/rafae/Documents/2-Areas/video%20edting%20knowledge/tools/sfx-trainer/docs/refs/sfx-reference-library-spec.md); notified documentary pipeline chat [`c9e684b1`](conversation://c9e684b1-781c-47fd-8a27-fa881f21424f) via `agentapi.bat`. | Unit test in [`tests/timeline.test.js`](file:///C:/Users/rafae/Documents/2-Areas/video%20edting%20knowledge/tools/sfx-trainer/tests/timeline.test.js) confirms `24s` input slices into settled `7–12s` windows avoiding `9.0–10.0s` active animation spikes; `node --test tests/*.test.js` passes `23/23` (`1380.2ms`). |

---

## 18. Caption Web Animations Timeline Sync & Unified `captionStage` Reference Pipeline

| Item | Implementation Detail | Verified Output |
|---|---|---|
| **1. Frame-Accurate Web Animations Sync (`index.html`)** | Replaced legacy un-synced caption preview with `measureCaptionEndSec()` and `syncCaptionAnimationToTime(tSec, isPlaying)` via Web Animations API (`#caption.getAnimations({ subtree: true })`), wired into `SFX_TIMELINE.configureStageSync` (`onSeekVideo`, `onPlayVideo`, `onPauseVideo`) and `replayCard()`. | Chrome verified on `?cb=20261118b` (`exceptions: 0`): `SFX_TIMELINE.play()` sets all `22` `typewriter` animations to `playState: "running"`; `SFX_TIMELINE.seek(0.45)` pauses every animation at `currentTime: 300ms` (`0.45s - 0.15s` onset). |
| **2. Tight Caption Tracker Cap (`animEnd + 0.5s` in `timeline.js` + `index.html`)** | Updated `syncCaptionTimeline()` and `getTotalDuration()` in [`timeline.js`](file:///C:/Users/rafae/Documents/2-Areas/video%20edting%20knowledge/tools/sfx-trainer/timeline.js) so `caption:*` stages cap tracker duration directly at `animEnd + 0.5s` (`#capDurBadge` displays duration and max) while keeping the ruler continuous across the viewport. | Chrome verified `word-pop` (`0.44s · max 1.09s`, `totalDuration: 1.09`), `wave-rise` (`0.62s · max 1.27s`, `totalDuration: 1.27`), and `typewriter` (`1.23s · max 1.88s`, `totalDuration: 1.88`). Capture: [`captions-synced-dark.png`](file:///C:/Users/rafae/Documents/2-Areas/video%20edting%20knowledge/tools/sfx-trainer/docs/refs/verify/captions-synced-dark.png). |
| **3. Unified `captionStage` Backend Integration (`sfx-ref-library/v1`)** | Persisted caption SFX bindings in `state.captionStage` (`localStorage` key `sfx-trainer-v1`) via `captionStore()` and emitted sounded caption animations (`category: 'caption'`) inside `buildReferenceLibraryPayload().references[]` alongside `overlay` and `motion`, triggered directly from `#capSendBtn` (`sendReferenceDirect('caption')`). | Verified `localStorage` stores `captionStage: { animId: "typewriter", styleId: "caps", picks: { typewriter: "bubble-pop.wav" } }` and `#capSendBtn` is enabled with `0` console exceptions. |


