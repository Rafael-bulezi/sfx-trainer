# Gemini 10-Subagent Bug Hunt — Commit `a170d12`

Source: Gemini (`Sound Effect Trainer Bug Hunt`, 10 parallel tracks S01–S10) auditing `https://sfx-trainer.vercel.app/` (`a170d12`) + local `companion/bridge.js`.

## Fixed & Verified in Follow-Up Commit

### P0 — Critical (6/6 Fixed)
1. **Scene Engine XSS / CSS Injection (`scene-engine.js`)** — Added `safeColor()` (strict hex / `rgb()`/`rgba()` only, preserves scene `accent` via `fallback !== undefined`), `finiteOrNull()` (rejects `null`/`""`/non-finite), clamped `el.size` (`2–40`) and bar/fan dimensions, `hasOwnProperty` on `BACKDROPS`, filtered non-object `cards`, and replaced raw `querySelector` with `Map` lookup on `dataset.seId`.
2. **Companion Bridge Containment (`companion/bridge.js`)** — Default media roots narrowed from 3 levels up (`..`, `..`, `..`) to `Downloads`, `Videos`, repo root (`..`), plus optional `SOUNDFIT_ALLOW_ROOTS` env override.
3. **Pro Voice DSP Silent Bypass (`index.html`)** — Tracked `graph.proDspActive` explicitly and guarded `edApplyLiveVideoVoiceFx()` when Pro DSP is active.
4. **Pro Voice DSP Async Race (`index.html`)** — Added monotonic `edProDspSyncGen` token; deferred `fxInput.disconnect()` until after `await VDSP.createVoiceDspChain()` resolves and disposes stale nodes immediately.
5. **QA Project Lock Bypass in Swarm (`index.html`, `swarm-overlay.js`)** — Gated `edApplySyncPlan`, `onCameraOp`, `onGradeOp`, `onVoiceFxOp`, `onSpeedOp` with `edSession.qaApproved`, passed `isProjectLocked` into `SFX_SWARM.init()`, and re-checked `shouldBlockOp` + `isProjectLocked` immediately before both `applyTimelineOp` commit call sites.
6. **Agent API Lock Bypasses (`agent-api.js`)** — `respectLocks: false` can no longer bypass `isProjectLocked()`, per-op `rawOp.agent === 'HUMAN'` spoofing is ignored (requires `options.trustedHuman === true`), and `sync_plan` blocks when any clip lock is active.

### P1 — High (Fixed in This Pass)
- **`#edDbMeter` default playback & mono right channel (`index.html`)** — Ensured WebAudio graph in `edPlay()` even when `videoVoiceFx === 'none'`, forced stereo speakers mode on `fxOutput`, switched to `Float32Array` `getFloatTimeDomainData()` with `CLIP` detection, cached DOM refs, and reset on `edVideo.seeking`.
- **`#edStyleSpyModal` hardening (`index.html`)** — Wired `Escape`, `trapDialogFocus`, hotkey guard for both modals, `edPendingStyleBlueprint` applied on `edLoadSource`, strict `new URL()` validation (`http:`/`https:` only, hostname+path matching, inline errors), `qaApproved` check, undo snapshot (`emphasisInk` in `captureSnapshot`/`restoreSnapshot`), `edSyncCapcutControlsUi()`, Enter submit, focus restore, and mobile trigger `#edMobStyleSpyBtn` inside `.ed-mob-guides-pop`.
- **`#edGuidesBar` narrow-desktop overflow (`index.html`)** — Added `overflow-x: auto; scrollbar-width: none; flex-wrap: nowrap;`.
- **`companion/bridge.js` hardening** — Added `Access-Control-Allow-Private-Network: true` for HTTPS-to-localhost PNA preflights, `Host` header allowlist, canonical `resolveAllowedPath` (win32-only lowercase, `st.isFile()`, `MEDIA_EXT_RE`), UTF-8 SHA-256 `timingSafeEqual`, clean HTTP `413` body limit, `try/catch` around `new URL()`, JSON-RPC `-32700` parse error, `-32602` invalid params, `202` for notifications, `limit` clamp `[1, 100]`, `FFMPEG_PATH`/`FFPROBE_PATH` + `['python','python3','py']` + `windowsHide: true`.
- **Swarm telemetry & overlay (`index.html`, `swarm-overlay.js`)** — Hoisted `edBridgeAbort`/`edBridgeTimer`, polled every 10s while open + `visibilitychange` refresh, synced `#edSwarmHeaderBtn[aria-expanded]` inside `sfx-swarm-panel`, added segment label & cut-jump update to `edUpdateSwarmPlayhead`, fixed `[data-vfx-pick]` selector, added `rt.replayAbort` + `rt.connectSeq`, cleared ghosts/queues in `resetReplay()` & `disconnect()`, cancelled RAF in `setVisible(false)`, closed `rt.presenceBc` in `destroy()`.
- **Color Grade & Cutaway gating (`index.html`)** — Added `gr.wheels`/`gr.curves` to `grKey`, added `edSaveCurrentProject()` to `set_grade`/`set_lut`, mapped string `p.lut` matching `ED_GRADE_LUTS` without clobbering `next.lut`, toggled `.hidden` on `#edLiveCaption`, and gated `#edLiveInserts` on `!hideCapForScene`.

## Deferred P2 Backlog (Tracked, Non-Blocking)
- `video-editor.js` CSS fallback parity tweaks for `vox-noir` (`exposure` curve, SVG vignette fallback).
- `color-grade-gl.js` monotonic LRU tick, `dispose()`, and `webglcontextrestored` handle reset.
- `swarm-overlay.js` smoothstep/agent-ID seeded `spreadCursors`, DPR 2 trail cap, and queue coalescing.
- `index.html` WCAG AA contrast bump (`--muted`, `.ed-spy-status`), remaining ARIA attributes (`aria-label`/`role="meter"`), and `agent-batch` undo ledger registration.
- `index.html` `QuotaExceededError` LRU pruning / corrupted JSON backup banner & orphaned `lastSourceId` banner.
- `timeline.js` Escape/dialog guard and `:focus-visible` outline restoration on custom range sliders.
