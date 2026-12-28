# SOUNDFIT CapCut-Parity & Declutter Pass — Gemini Pro Ruthless Bug-Hunt Packet

Paste this into the SyncWorks Gemini Pro thread (`https://gemini.google.com/app/7c76dd72601da2e6`) once the SyncWorks Chrome window (`prof_7dd5e9c01baa`) is un-minimized.

---

## Prompt for Gemini Pro

You are auditing a major local pass on **SOUNDFIT** (`sfx-trainer`, zero-build vanilla UMD web NLE + companion Python/FFmpeg `pipeline/`). Target hardware: Intel Core `i5-6200U`, Intel HD 520 WebGL2, `$0` budget.

### What changed in this pass (all tests `64/64` pass, `library.test.js` `341` sounds pass, `pack.test.js` pass)
1. **`capcut-features.js` (`window.SFX_CAPCUT`)** — pure UMD module:
   - `normalizeCompositing` (`opacity`, 9 `blendMode`s, `flipH`, `flipV`, `blurPx`, 6 `maskShape`s + `maskFeather`)
   - `TRANSITIONS` (10 presets: `fade-black`, `fade-white`, `cross-dissolve`, `zoom-in`, `zoom-out`, `slide-left`, `slide-right`, `wipe-left`, `flash`, `none`) + `evalTransitionAt(localT, clipDurSec, tr)`
   - `SPEED_CURVES` (7 presets: `normal`, `montage`, `hero`, `bullet`, `jump-cut`, `flash-in`, `flash-out`) + `evalSpeedCurve` + `buildSpeedCurveSvgPoints`
   - `CAPTION_STYLES` (6 presets) + `captionBandY` (`0.2..0.85`)
   - `FADE_CURVES` (`linear`, `log`, `s-curve`)
   - `computeAutoDuckGain` + `wordsToSpeechIntervals` (`ducking: { enabled, amountDb, attackS, releaseS }`)
   - `markers` (`addMarker`, `removeMarkerAt`, `findAdjacentMarker`)
   - `createAttributesClipboard` (copy/paste video session attrs)
   - `SHORTCUTS` (`J/K/L`, `S`, `B`, `[` / `]`, `F`, `?`, etc.)
   - `resolveSwarmBadge(activeCount, mode)` — on-demand `0–10` agents (`Swarm · Idle` / `Swarm · N active`)
2. **`video-editor.js`**:
   - Fixed missing `splitSegmentAt(session, timelineTime)` export (previously called by `agent-api` host in `index.html`).
   - Added CapCut-parity fields to `createSession` and `buildEDL` (strictly additive).
   - Updated `drawFrameWithProps` to apply `opacity`, `blendMode`, `flipH/flipV`, `blurPx`, `maskShape`, and `evalTransitionAt` (including wipe clip & overlay veil).
3. **`swarm-overlay.js`**:
   - Default badge reads `Idle` (not `10`) when 0 agents are active; added `hideFloatingPill` and `onStatusChange` callback wired to `#edSwarmHeaderBtn`.
4. **`index.html` (structural declutter + CapCut UI + mobile tabs)**:
   - Merged the 5 workspace mode pills (`Media | Edit | 2.5D Rig | Audio | QA & Deliver`) into the single `52px` `.ed-top` header; removed extra `#edPageBar` row.
   - Framed `#edStageInner` using `aspect-ratio: var(--ed-ar)` over warm-neutral `#ECEAE3` backdrop instead of full-width black letterbox bars.
   - Moved `#edGuidesBar` above `#edViewport` (zero buttons blocking video pixels).
   - Hid duplicate Play button/timecode inside `#editorScreen #sfxTimeline`.
   - Hid floating bottom-right `#swToggleBtn` inside `#editorScreen`; anchored `.sw-panel` below top header.
   - Added 6 collapsible `<details>` sections in `#edInspector` (`Compositing & Mask`, `Transitions`, `Speed Curve`, `Caption Style`, `Audio Polish`, `Markers, Freeze & Attrs`).
   - Added `#edShortcutsModal` (`?`), `#edMobileTabs` (`Stage | Audio | Tools | FX | Swarm`), and beat marker pins on `#edV1Lane`.
   - Extended `SFX_AGENT_API.executeOp` with `set_compositing`, `set_transition`, `set_speed_curve`, `set_caption_style`, `set_ducking`, `add_marker`.
5. **Docs**: `docs/CAPCUT-FULL-FEATURE-MATRIX.md` (~140+ CapCut features mapped to `HAVE / PIPELINE / FUTURE / OUT`).

### Attack these specific high-risk bug classes first (rank P0 / P1 / P2 with exact fixes)
1. **Export vs. Preview parity**: `drawFrameWithProps` clips `maskShape` without feathering (CSS uses `mask-image` radial/linear gradients). Check `wipe-left` + `flipH` transform interaction and `globalCompositeOperation` on opaque black canvas backgrounds.
2. **State & persistence traps**:
   - `edSession.transition = { in: 'fade-black' }` persists in `soundfit-editor-projects-v1`, so reopening at `t=0` renders a solid black `#edTransitionVeil` that looks like a broken video! Should `fade-black` show a subtle badge or only auto-apply during active playback / scrubbing?
   - Are `edSession.markers`, `compositing`, `transition`, `speedCurve`, `ducking`, `capStyle`, `captionBandY`, `pitchSemitones`, `fadeCurve` all restored AND included in `SFX_AGENT_API.captureSnapshot()` / `restoreSnapshot()` so `undoBatch()` rolls them back?
3. **Live audio/playback bugs**:
   - `auto-ducking` (`computeAutoDuckGain`) and `pitchSemitones` and `fadeCurve` are stored/exported to EDL, NOT yet applied live to `SFX_TIMELINE` Web Audio clips during playback/export! How should we wire live preview gain ducking cleanly without breaking timeline keyframe ramps?
   - `speedCurve` mutates `edVideo.playbackRate` in `edTick()`, which drifts audio relative to `SFX_TIMELINE` clips (`timeline.js` runs at `1×` real time!). Audit `edTick` vs `SFX_TIMELINE` sync!
   - `edToggleFreezeFrame()` leaves `#edFreezeCanvas` covering the video even after pressing Play or scrubbing unless toggled off manually!
4. **DOM / Keyboard / Mobile edge cases**:
   - Check `edKeydown`: `B` changed from Split → Drop Marker (could surprise muscle memory). Check `Escape` order (`Shortcuts` modal → `Export` pop → `Media` menu → `Swarm` panel).
   - Check mobile `390×844` `Tools` / `FX` tabs: `#edInspector` displays full height, and switching back to `Stage` — does `edSwarmHeaderBtn` being hidden affect Swarm panel close/re-open on mobile?
   - Check `edApplyCompositingAndTransition`: when `blurPx > 0` and user clears `blurPx` back to `0` while paused, is `blur(...)` cleanly removed on `#edVideo` AND `#edGradeCanvas`?
   - Check `set_compositing`, `set_transition`, `set_speed_curve`, `set_caption_style`, `set_ducking`, `add_marker` in `agent-api.js` `DEFAULT_MUTATING_OPS` + `swarm-overlay.js` `MUTATING_OPS` for human lock enforcement!
   - Check `edV1Lane` marker pin `data-mk-pin` vs parent `.ed-v1-clip` selection click and `edRenderVideoTrack({ scrollOnly: true })` (marker positions after zoom).
5. **Performance & disk hygiene (`i5-6200U`, `~3.7 GB` free on `C:`)**:
   - `edRenderGradeFrame(false)` + `edApplyCompositingAndTransition()` inside `edTick()` on every `requestAnimationFrame` — any layout thrashing (`clipPath` / `maskImage` / `style.filter`) or redundant DOM writes?
