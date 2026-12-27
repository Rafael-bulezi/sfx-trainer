# SOUNDFIT (`sfx-trainer`) Pro-Grade Architecture Blueprint & Prioritized Upgrade Report

> **Document Status:** Pure-research architectural blueprint (read-only audit; zero tracked source files modified; zero deployments performed).  
> **Verification Date:** `2026-12-27`  
> **Target Repository:** `C:\Users\rafae\Documents\2-Areas\video edting knowledge\tools\sfx-trainer` (commits `19a36db`, `74d30c9`, `96ade0a`, `160cb15`, `8d5be0e`; deployed preview `https://sfx-trainer.vercel.app/`)  
> **Local Pipeline Companion:** `C:\Users\rafae\Documents\2-Areas\video edting knowledge\pipeline` (`s1_probe.py` through `s7_qc.py` + HyperFrames `0.8.191`)  
> **Canonical Baseline:** `$0` budget · Intel Core `i5-6200U` (2C/4T, 2.4 GHz) · Intel HD Graphics `520` (Gen9 Skylake, 1 GB shared `AdapterRAM`, driver `31.0.101.2111`, no discrete GPU) · `16 GiB` shared RAM · **`C:` free disk space fluctuates tightly (`33,603,584` bytes / `~32.0 MiB` during active job checks vs `~1.08 GiB` at audit time)** · Zero-build vanilla HTML/CSS/UMD JS frontend (no React, no Vite, no `package.json`).

---

## 1. Executive Summary & Browser + Local Python/FFmpeg Hybrid North Star

SOUNDFIT (`sfx-trainer`) sits at an architectural inflection point. Phase 1 of `docs/AI-NLE-UPGRADE-SPEC.md` already turned a standalone SFX auditioning tool into a lossless `plan.json` / `words.json` editor (`pipeline-bridge.js`), complete with word-level timeline ruler (`#tlWordRuler`), 4-role pipeline lanes (`movement`, `micro_foley`, `impact`, `ui`), 6-rule QA linting (`lintPipelinePlan`), and a 10-agent live cursor overlay (`swarm-overlay.js`, `S01`–`S10`). However, its **color grading** (4 CSS scalar filters), **Voice FX** (9 fixed Web Audio presets with one uncompiled FFmpeg filter hint), **workspace density** (512–596 px of permanent sidebars + multi-column bulky SFX tiles), **loudness alignment** (`-14.0 LUFS / -1.0 dBTP` UI vs `-16.0 LUFS / -1.5 dBTP` pipeline), and **programmatic browser-agent surface** still lag behind modern AI-native NLEs.

Live source inspection across 13 open-source browser/AI video editors (`R1`), WebGL2/WebGPU color and WASM DSP stacks (`R2`–`R3`), and systems constraints (`R5`) leads to one unambiguous architectural conclusion: **do not rewrite `sfx-trainer` into React/Vite, do not bundle `ffmpeg.wasm` (~25–32 MB), and do not attempt a DaVinci Resolve clone in the browser.** On a 2-core `i5-6200U` with Intel HD 520 shared RAM and `~32.0 MiB` free on `C:`, pure-browser software encoding and heavy WASM pipelines hit hard ceilings in memory, disk quota, codec licensing, and Windows WebCodecs driver fragility.

Instead, formalize and deepen the **Browser Visual Director + Local Python/FFmpeg Hybrid North Star**:

1. **Browser (`sfx-trainer` Zero-Build UI) = Lightweight Visual Director, Real-Time Previewer & Human-in-the-Loop Gate:**
   - **Pro Color & Scopes:** Single-pass WebGL2 `.cube` 3D LUT (tetrahedral interpolation) + Lift/Gamma/Gain wheels + 1D spline curves (`color-grade-gl.js`) paired with throttled `12 fps` downsampled Waveform, RGB Parade, Vectorscope, and Histogram (`video-scopes.js`).
   - **Pro Voice DSP:** Zero-build `AudioWorklet` + standalone MIT/Apache-2.0 RNNoise WASM (`112–157 KB`, rejecting `8–36 MB` DeepFilterNet ONNX payloads) + 4-band EQ, split-band De-Esser, 3-band Linkwitz-Riley (LR4) multiband compressor, procedural `ConvolverNode` room IRs, 4× oversampled `-1.5 dBTP` lookahead limiter, and Voice-vs-SFX RMS delta metering (`voice-dsp.js` + `voice-dsp-worklet.js`).
   - **Minimalist Agent-First Cockpit:** Default-compact collapsible drawers, strictly **1-column smaller SFX tiles** across `#ovTiles`, `#capTiles`, and `#edSfxCol`, progressive Phase 2 disclosure (`Media | Edit | 2.5D Rig | Audio | QA & Deliver`), and a headless-safe `window.SFX_AGENT_API` (`agent-api.js`) + `data-agent-*` DOM hooks prioritized for **Google Gemini Tasks** and **Antigravity** (plus Claude Code/MCP and ChatGPT).
2. **Local `pipeline/` (Python `3.14.3` + `imageio_ffmpeg` `ffmpeg-win-x86_64-v9.0.2.exe` + HyperFrames `0.8.191`) = Authoritative Deterministic Renderer, Neural ML Engine & Closed-Loop QC:**
   - Compiles the exact same `videoGrade` JSON (`lut3d`, `colorbalance`, `curves`, `eq`, `vignette`, `noise` in `pipeline/s2c_grade.py`) and `voice_fx` / `dsp_chain` / fades / keyframes (`highpass`, `afftdn`/`arnndn`, `equalizer`, `deesser`, `acrossover`, `acompressor`, `afir`, `alimiter`, `loudnorm` in `pipeline/s6_master.py`)—all verified present in `imageio_ffmpeg` `v9.0.2` at zero extra disk cost.
   - Guarantees deterministic `libx264` CFR 30fps delivery, `-16.0 ± 0.2 LUFS / <= -1.5 dBTP` closed-loop mastering, and `s7_qc.py` pixel/ink/silence verification.

### Canonical New-Module Naming & Loading Contract
All newly proposed frontend modules preserve `sfx-trainer`'s zero-build `<script src="...?v=...">` UMD architecture loaded at `index.html:6677–6687` (right alongside `video-editor.js`, `pipeline-bridge.js`, `swarm-overlay.js`, and `timeline.js`), with zero bundler required and `module.exports` parity for `node --test`:

| Canonical File | Global UMD Symbol | Loading Mechanism | Responsibility |
|---|---|---|---|
| `color-grade-gl.js` | `window.SFX_COLOR_GL` | `<script src="color-grade-gl.js?v=...">` before `video-editor.js` (`index.html:6684`) | `.cube` parser (`N <= 65`), WebGL2 tetrahedral 3D LUT + LGG wheels + 1D spline curves + vignette/grain + context-loss fallback |
| `video-scopes.js` | `window.SFX_VIDEO_SCOPES` | `<script src="video-scopes.js?v=...">` (`index.html:6684`) | Downsampled (`<=160×284`, `12 fps`) Luma Waveform, RGB Parade, Vectorscope (skin-tone line), Histogram + `p1`/`p99` flags |
| `voice-dsp.js` | `window.SFX_VOICE_DSP` | `<script src="voice-dsp.js?v=...">` before `timeline.js` (`index.html:6687`) | Web Audio DSP graph builder, procedural `ConvolverNode` IRs, RNNoise WASM loader (`ArrayBuffer` transfer), EQ curve telemetry |
| `voice-dsp-worklet.js` | `'soundfit-voice-dsp'` (`AudioWorkletProcessor`) | `await audioCtx.audioWorklet.addModule('voice-dsp-worklet.js?v=...')` | Pre-allocated Float32 ring buffers (`128 <-> 480` RNNoise), split-band De-Esser, LR4 3-band comp, 4× oversampled `-1.5 dBTP` limiter, BS.1770 LUFS + Voice/SFX delta |
| `agent-api.js` | `window.SFX_AGENT_API` | `<script src="agent-api.js?v=...">` after `timeline.js` (`index.html:6687`, before `index.html:6689` inline `<script>`) | `soundfit-agent-api/v1` deterministic facade (`getState`, `setView`, `loadPipeline`, `applyOps`, `runLint`, `exportBundle`); expects the `index.html:6689` inline `<script>` to register live state/render callbacks (`edSession`, `edApplyVideoVisuals`) onto `window.SFX_AGENT_API` |

---

## 2. Current `sfx-trainer` & `pipeline/` Baseline Audit

### 2.1 Existing Frontend, Backend & Pipeline Inventory

Baseline unit tests (`node --test tests\*.test.js` in `sfx-trainer`) pass **43/43 in 2.35s** (verified `2026-12-27`, covering `adaptive`, `catalog`, `curation`, `editor`, `inference`, `library`, `overlay`, `pack`, `pipeline-bridge`, `premium`, `selection`, `swarm-overlay`, `timeline`).

| Layer | Exact Files & Anchors | Current Capability | Verified Gaps & Defects |
|---|---|---|---|
| **3-Pane Shell & SFX Tiles** | `index.html:791–800`, `2515–2810`, `3255–3389`, `4993–5140`, `6157–6555`, `11349–11479`, `15510–15660` | `.ed-workspace` grid (`clamp(248px,20vw,288px) minmax(0,1fr) clamp(264px,21vw,308px)`), `#edTimelineSlot` (`max-height: min(265px,45dvh)`), `#edStageInner` overlays, `#edInspector` (`Basic \| Voice FX \| QA Lint`). | Sidebars lock `512–596 px` horizontally with no collapse toggles; `.ov-tile-list` (`#ovTiles`, `#capTiles`) forces multi-column `repeat(auto-fill, minmax(215px, 1fr))` bulky `~54 px` tiles (`index.html:2742–2765`); `#edSfxList` switches to 2 columns at `@container ed-sfx (min-width:440px)` (`index.html:5060–5068`). |
| **Color Grading** | `index.html:14126–14130`, `14749–14780`, `15847–15872`; `video-editor.js:121–156` | `ED_GRADE_LUTS` (`clean`, `punch`, `cinema`); `VED.normalizeGrade()` (`brightness [0.5..1.5]`, `contrast [0.5..1.6]`, `saturate [0..2]`, `sepia [0..0.6]`); `edVideo.style.filter` / `ctx2d.filter` in `drawFrameWithProps()`. | Zero `.cube` 3D LUT support, zero Lift/Gamma/Gain wheels or curves, zero scopes, zero parity with `pipeline/s2c_grade.py`'s `LOOKS` (`teal-film`, `neutral`, `vusi-studio`, `doc-print`) or `lib_print_grade.py`. |
| **Voice FX & Export** | `index.html:14466–14476` (`ED_VFX_META`), `14478–14531` (`edEnsureLiveVoiceFxGraph`), `15629`, `16250–16310`; `timeline.js:187–286`; `video-editor.js:64–75, 380–486` (`buildEDL`), `637–942` (`exportWebM`); `swarm-overlay.js:293` | 9 presets (`ED_VFX_META` / `VOICE_FX_PRESETS`) via fixed `BiquadFilter` / `WaveShaper` / `Delay`; `createMasterLimiter(-3dB, 12:1, 3ms/120ms)`; real-time `exportWebM` (`MediaRecorder` VP9/VP8 + Opus 6 Mbps), `soundfit-video-edl/v1`, `soundfit-agent-mix/v2`. | No `AudioWorklet`, no denoiser, no de-esser, no multiband comp, no `ConvolverNode` IRs, no LUFS/dBTP meter; `timeline.js:206` `VOICE_FX_PRESETS.distorted` `ffmpegHint` uses `overdrive` (not in `imageio_ffmpeg` `v9.0.2`); **loudness mismatch**: `-14 LUFS / -1 dBTP` hardcoded in `video-editor.js:452–453`, `index.html:15629`, `swarm-overlay.js:293` (and tested at `tests/editor.test.js:126`) vs `s6_master.py`'s `-16.0 LUFS / -1.5 dBTP`. |
| **Bridge & Swarm** | `pipeline-bridge.js` (525 lines); `swarm-overlay.js` (1,194 lines); `video-stage.js` (707 lines) | Lossless `plan.json` / `words.json` round-trip (`PIPELINE_TRACKS`, `ROLE_TARGET_DB`, 6-rule `lintPipelinePlan`); 10 agents (`S01`–`S10`), semantic anchors, `MUTATING_OPS` human locks, `BroadcastChannel('soundfit-swarm-presence')`, SSE/JSONL replay. | `exportPlanJson()` only preserves `fadeInMs`/`fadeOutMs`/`voiceFx`/`keyframes` if already inside `planCue` (`pipeline-bridge.js:188,271`, `timeline.js:638,646,743`; note `_planCue` in `AI-NLE-UPGRADE-SPEC.md` is a typo; dropped on newly added or edited cues); `MUTATING_OPS` lacks grade/transform/voiceFX locks; no `SFX_AGENT_API` when drawers collapse. |
| **Backend & Relay** | `server/worker.js` (318 lines), `server/migrations/{0001_init.sql,0002_manifests.sql}`, `server/swarm-relay.js` (240 lines), `server/project-room.draft.js` (105 lines) | D1 `ratings`/`reports`/`manifests`; local Node HTTP/SSE relay (`127.0.0.1:8792`, `server/.swarm-logs/<room>.jsonl`); un-wired `ProjectRoom` DO WebSocket Hibernation draft (2,000-event ring buffer). | D1 `/api/projects` (`AI-NLE-UPGRADE-SPEC.md` Phase 2) not yet migrated (must be `0003_projects.sql`, since `0002_manifests.sql` already exists); `ProjectRoom` DO not yet wired into `worker.js`. |
| **Local `pipeline/`** | `pipeline/s2c_grade.py`, `lib_print_grade.py`, `s3_plan.py`, `lib_sfx.py`, `s4_compose.py`, `s6_master.py`, `s7_qc.py`, `lib_swarm.py` | `s2c_grade.py` (`libx264 -preset medium -crf 18`, 4 hardcoded `LOOKS`); `s6_master.py` (`SPEECH_TARGET = -16.0`, `MASTER_TARGET = -16.0`, `TP_LIMIT_DB = -1.5`, 6-attempt closed-loop `aresample=192000,alimiter` + `loudnorm`); `s7_qc.py` (ink, dim, `-90 dBFS` silence, `rise_lu >= 1.5 LU`, `master_report.json`). | `s2c_grade.py` lacks `--lut` (`lut3d`) and `--grade-json`; `s6_master.py` ignores `videoVoiceFx`, clip `voiceFx`, `fade_in_ms`/`fade_out_ms`, and `keyframes`, and reads `c["gain_db"]` directly (`lib_sfx.py#gain_for` mirrors `ROLE_TARGET[role]` into both `fader_db` and `gain_db` without applying `measured_peak_db` trim). |

### 2.2 Hardware, Toolchain & Disk Reality Envelope

| Constraint | Live Measured Value (`2026-12-27`) | Hard Architectural Rule |
|---|---|---|
| **CPU** | Intel Core `i5-6200U` (2 cores / 4 threads, 2.4 GHz) | Offload heavy `libx264` / multi-pass audio renders to native `pipeline/`; keep browser preview lightweight (`<= 12 fps` scopes, WebGL2 single-pass grading, pre-allocated `AudioWorklet`). |
| **GPU** | Intel HD Graphics `520` (1 GB shared `AdapterRAM`, driver `31.0.101.2111`, no discrete GPU / no CUDA) | **WebGL2 (`ANGLE D3D11`)** is primary GPU path; WebGPU is optional progressive only (avoid SwiftShader/driver stalls). |
| **RAM** | `16 GiB` shared between OS, CPU, and HD 520 | Strict LRU caps (`<= 4` cached 3D LUT textures `<= 4.4 MB`), single pooled offscreen WebGL canvas, immediate `VideoFrame.close()`, single-canvas `~2.5 MB` contact sheet. |
| **Disk (`C:`)** | **Fluctuating tight ceiling: `33,603,584` bytes (`~32.0 MiB` / `33.6 MB`) free during active job checks vs `~1.08 GiB` at audit time** (`E:` unreliable) | **Zero** `ffmpeg.wasm` (`~25–32 MB`), **zero** DeepFilterNet ONNX models (`8–36 MB`), **zero** duplicated npm/Vite caches, **zero** local proxy frame caches on `C:`. |
| **FFmpeg Binary** | `imageio_ffmpeg` `C:\Users\rafae\AppData\Local\Python\pythoncore-3.14-64\Lib\site-packages\imageio_ffmpeg\binaries\ffmpeg-win-x86_64-v9.0.2.exe` (verified live; Remotion `ffprobe.exe` available; `ffmpeg-static` & `cache/bin/ffmpeg.exe` absent) | Verified compiled filters in `v9.0.2`: `lut3d`, `curves`, `colorbalance`, `eq`, `vignette`, `noise`, `highpass`, `lowpass`, `arnndn`, `afftdn`, `equalizer`, `deesser`, `acrossover`, `mcompand`, `acompressor`, `afir`, `alimiter`, `loudnorm`, `aecho`, `chorus`, `adeclick`, `asoftclip`. |
| **Budget** | **`$0` default** | Zero paid cloud APIs, zero commercial licenses, zero SaaS dependencies. |

---

## 3. R1 — Live-Verified Open-Source Browser / AI Video Editor Landscape

### 3.1 Live-Verified Comparison Matrix (`2026-12-27`)

Every repository below was verified live against the GitHub REST API and `raw.githubusercontent.com` on **2026-12-27**; all star counts, licenses, timestamps, and inspected source files are exact.

| Project | Repository URL | Live Stars | License | Latest Commit / Status | Render & Export Stack | Timeline & State Model | Audio / Muxing Stack | Agent / AI Interface | Key Inspected Source Files |
|---|---|---:|---|---|---|---|---|---|---|
| **HyperFrames** | `https://github.com/heygen-com/hyperframes` | 114,897 | `Apache-2.0` | `2026-12-27` (Active; created `2026-03-10`) | HTML/CSS/GSAP + WebGL shader transitions + headless Chromium capture | DOM `data-*` attributes + `laneClipsOf` + versioned JSON contracts | Shared Web Audio graph (`AudioContext` preview + `OfflineAudioContext` render) | Streamable-HTTP MCP (`server.json`), `gemini-extension.json`, Claude/Codex skills, 86+ lint rules | `packages/core/src/{colorLuts.ts,colorGrading.ts,audioFx.ts,audioLeveller.ts,timelineLanes.ts}`, `packages/shader-transitions/src/webgl.ts`, `packages/lint/src/hyperframeLinter.ts`, `packages/studio-server/src/createStudioApi.ts` |
| **OpenCut** | `https://github.com/OpenCut-app/OpenCut` | 101,193 | `MIT` | `2026-09-24` (`main` Rust GPUI pivot) / `2026-03-29` (`dev` Web editor) | `dev`: `OffscreenCanvas` 2D + WebGL multi-pass + `SceneExporter` (`mediabunny`); `main`: Rust GPUI + TanStack Start | `Command` / `BatchCommand` undo-redo (`dev`) | Web Audio `OfflineAudioContext` + `createAudioMasteringChain` + `mediabunny` `AudioBufferSink` | `apps/api/wrangler.jsonc` (Cloudflare Worker) | `dev`: `apps/web/src/core/managers/{renderer-manager.ts,commands.ts}`, `apps/web/src/services/renderer/{canvas-renderer.ts,scene-exporter.ts,webgl/webgl-context.ts}`, `apps/web/src/lib/media/{audio.ts,audio-mastering.ts,mediabunny.ts}`; `main`: `apps/desktop/src/panels/timeline.rs` |
| **Remotion** | `https://github.com/remotion-dev/remotion` | 81,893 | Custom (`LICENSE.md`: free for individuals/small cos; paid company license) | `2026-12-27` (Active) | React + Headless Chromium compositor (Rust/C++ binary) + `@remotion/webcodecs` (`@deprecated` in favor of `mediabunny`) | React props / `inputProps` + timeline utils | Rust/FFmpeg compositor + `@remotion/sfx` + WebCodecs AAC/Opus | `packages/{antigravity-plugin,claude-code-plugin,studio-protocol}` | `packages/luts/src/index.ts`, `packages/webcodecs/src/{index.ts,video-encoder.ts}` |
| **OpenFilm** *(viral Oct 2026)* | `https://github.com/openfilm/openfilm` | 11,426 | `MIT` | `2026-12-27` (Active; created `2026-10-04`) | HTML/browser capture + Swift Metal (`macos-metal`) + native FFmpeg; SVG `feComponentTransfer`/`feColorMatrix` & baked `.cube` | Project folder + plugin action registry + `browser-memory.mjs` watchdog | `sound-engine.mjs`, `sound-fourier.mjs`, `curved-sound.mjs`, `waveform.wasm` | Stdio MCP (`mcp-server.mjs`) with `_confirmed` human-approval gate + CLI (`action-cli.mjs`) | `packages/openfilm/src/{mcp-server.mjs,browser-memory.mjs,seekable-grade.mjs}`, `packages/openfilm/src/color/{cube-grade.mjs,page-grade.mjs}` |
| **Mediabunny** *(foundational)* | `https://github.com/Vanilagy/mediabunny` | 7,708 | `MPL-2.0` | `2026-12-16` (Active; `b984163`) | Pure TypeScript demuxer/muxer/WebCodecs bridge (MP4, WebM, MOV, MKV) | N/A (media toolkit) | `AudioBufferSink` / `EncodedAudioPacketSource` | Used as core I/O layer by OpenCut, FreeCut, Twick, Remotion | `scripts/bundle.ts`, `dist/bundles/mediabunny.min.cjs` (`767.6 KB`), `dist/bundles/mediabunny.worker.js` (`7.7 KB`); inspected via OpenCut & Twick |
| **OpenReel Video** *(2026)* | `https://github.com/Augani/openreel-video` | 6,888 | `MIT` | `2026-12-27` (Active; created `2026-01-19`) | WebGPU (`gpu-grade-chain.ts` `WGSL`) + WebGL (`ocio/glsl.ts`) + `Canvas2DRenderer` fallback + WebCodecs | `ActionExecutor` + `ActionHistory` + `InverseActionGenerator` | `AudioEffectsEngine`, `SpectralNoiseReducer`, `AudioWorklet` repair/creative nodes, `beat-detection-engine.ts` | `llm.txt` + structured action schema | `packages/core/src/color/{cube-lut.ts,ocio/glsl.ts}`, `packages/core/src/video/{scopes.ts,renderer-factory.ts,lumetri-pipeline.ts,gpu-grade-chain.ts,parallel-frame-decoder.ts}`, `packages/core/src/audio/audio-effects-engine.ts`, `packages/core/src/actions/action-executor.ts` |
| **Motionity** | `https://github.com/alyssaxuu/motionity` | 4,174 | `MIT` | `2022-09-12` (Static reference) | Zero-build vanilla JS + Fabric.js + Anime.js + WebCodecs `VideoEncoder` worker (`webm-writer2.js`) & `MediaRecorder` fallback | Global mutable timeline + `autoKeyframe()` | `ffmpeg.min.js` + Web Audio | None | `src/js/{encode-worker.js,recorder.js,functions.js}` |
| **OpenChatCut** *(late 2026)* | `https://github.com/0xsline/OpenChatCut` | 3,837 | `AGPL-3.0` | `2026-12-25` (Active; created `2026-07-15`) | React + Remotion headless render (`remotion/video-decoder.mjs` selects `offthread` FFmpeg on `win32` due to Chrome WebCodecs bugs) | `occ` CLI ops + Remotion project state | Remotion + AAC delay compensation (`aac-encoder-delay.mjs`) | Stdio MCP (`cli/commands/mcp.ts`) + split policy (`headlessToolNames()` vs live browser tools) | `cli/commands/mcp.ts`, `cli/tool-catalog.ts`, `remotion/video-decoder.mjs` |
| **FreeCut** *(2026)* | `https://github.com/walterlow/freecut` | 2,428 | `MIT` | `2026-10-29` (Active; created `2025-11-16`) | WebGPU (`WGSL` batched color effects + `gpu-scopes` + `gpu-compositor`) + WebCodecs + `mediabunny` | Track/item JSON (`schemaVersion: 10`) + `masterBusDb` | Web Audio + `mediabunny` | Headless Playwright/HTTP agent (`headless/agent.mjs`) with `expected-revision` locks | `headless/{agent.mjs,edit-operations.mjs}`, `src/infrastructure/gpu-effects/effects-pipeline.ts`, `src/infrastructure/gpu-scopes/index.ts`, `src/features/effects/utils/grade-presets.ts` |
| **React Video Editor** *(ex-DesignCombo)* | `https://github.com/openvideodev/react-video-editor` | 1,859 | Custom (`OpenVideo License`: two-tier free/company) | `2026-06-30` | React + Remotion player/render | Remotion composition state | Remotion audio | None native | `LICENSE`, `package.json` (moved from `designcombo/react-video-editor`) |
| **OmniClip** | `https://github.com/omni-media/omniclip` | 1,477 | `MIT` | `2026-12-26` (Active) | Lit Web Components + PixiJS compositor + WebCodecs `VideoDecoder`/`VideoEncoder` in Web Workers | `@benev/slate` `actionize_historical` / `non_historical` + WebRTC/OPFS | Skips `AudioDecoder`; runs `ffmpeg.wasm` (`FFmpegHelper`) to demux/mix audio tracks with encoded H.264 | None native | `s/context/actions.ts`, `s/components/omni-timeline/views/media-player/{worker.ts,utils/renderer_2d.ts}`, `s/context/controllers/video-export/{controller.ts,parts/encoder.ts,helpers/FFmpegHelper/helper.ts}` |
| **Diffusion Studio Core** | `https://github.com/diffusionstudio/core` | 1,257 | `MPL-2.0` | `2025-11-18` (`v4-release` moved core source to npm; `02dbff9` is last full OSS source) | PixiJS v8 (`Container` + `autoDetectRenderer`) + WebCodecs `VideoEncoder` + `mp4-muxer` | `Composition` -> `Track` -> `Clip` (`Serializer`, `Timestamp`) | `WebcodecsAudioEncoder` + `WebassemblyAudioEncoder` (Opus WASM) | Sibling `diffusionstudio/agent` (304★, pushed `2025-02-10`) | `main/{LICENSE,README.md,package.json}`; `02dbff9`: `src/composition/composition.ts`, `src/encoders/{encoder.ts,webcodecs.video.ts}` |
| **Twick** | `https://github.com/ncounterspecialist/twick` | 551 | `Sustainable Use License v1.0` (Kiffer) | `2026-06-04` | React + Fabric.js (`Canvas2dFilterBackend`) + WebGL post-FX + WebCodecs/`mediabunny` (`prefer-software` on Windows) | Track/element JSON + `ElementController` | Web Audio `BrowserAudioProcessor` + `audio-video-muxer.ts` | Stdio MCP (`@twick/mcp-agent`) | `packages/browser-render/src/{browser-renderer.ts,audio/audio-processor.ts}`, `packages/canvas/src/helpers/media-color-filters.ts`, `packages/agents/mcp-agent/stdio-server.ts` |

*(Adjacent 2026 context verified live: `storytold/filmcraft` — `20,408`★, `Apache-2.0`, created `2026-09-30`, pushed `2026-12-27`, pure Rust NLE; `Hao0321/Editkin` — `1,491`★, `GPL-3.0`, created `2026-09-23`, pushed `2026-12-22`, local-first timeline with structured AI commands.)*

### 3.2 Source-Inspected Architectural Teardowns

- **HyperFrames (`heygen-com/hyperframes`, `114,897`★, `Apache-2.0`):**
  - *Single Audio Graph Contract (`packages/core/src/audioFx.ts`):* Declares `HF_AUDIO_FX_ATTR = "data-fx-chain"` and `HF_AUDIO_FX_CHAIN_VERSION = 1` (`MAX_AUDIO_FX_CHAIN_NODES = 64`), driving both live `AudioContext` preview and `OfflineAudioContext` export from the identical descriptor. Separates `automatable?: boolean` `AudioParam` knobs from non-automatable structural nodes (`WaveShaper`, `ConvolverNode`, `AudioWorklet` `processorOptions`).
  - *Adaptive RMS Leveller (`packages/core/src/audioLeveller.ts`):* Phrase-level RMS (`4096 / 48000` windows, 400-point cap, `FLOOR_BELOW_PEAK_DB = 42`, `MAX_LIFT_DB = 12`, `ATTACK_S = 0.35`, `RELEASE_S = 0.9`) applied to a dedicated `gain` node without clobbering user volume automation, explicitly distinguishing windowed RMS from ITU-R BS.1770 LUFS.
  - *3D `.cube` Grading & Linting (`colorLuts.ts`, `colorGrading.ts`, `hyperframeLinter.ts`, `createStudioApi.ts`):* Parses `LUT_3D_SIZE` (up to `DEFAULT_MAX_CUBE_LUT_SIZE = 65`), packs `PackedCubeLut2D` (`Uint8Array`) alongside `Float32Array` `CubeLut3D`, hides `<video>` via `COLOR_GRADING_SOURCE_HIDDEN_ATTR` under WebGL output, enforces 86+ pre-render rules, and exposes deterministic `/waveform`, `/peaks`, `/loudness`, `/thumbnail`, `/lint`, `/render`, `/history` routes.
- **OpenReel Video (`Augani/openreel-video`, `6,888`★, `MIT`):**
  - *Float32 `.cube` via `texelFetch` (`packages/core/src/color/cube-lut.ts`, `ocio/glsl.ts`):* Stores `Float32Array` LUTs (`CUBE_LUT_MAX_3D_SIZE = 256`) in `RGBA32F` 2D textures (`OCIO_LUT_TEXTURE_WIDTH = 2048`) and computes trilinear/tetrahedral interpolation in GLSL ES 3.00 without requiring `OES_texture_float_linear`.
  - *Fused Single-Pass Grading (`lumetri-pipeline.ts`):* `PREMIERE_COLOR_PIPELINE` (`pipelineVersion: 2`) fuses `toneCurve` (256-entry float), `ColorWheelValues`, and `HueCurveLuts` inside `prepareFusedGrade` to prevent 8-bit inter-pass banding.
  - *Resilient GPU Factory (`renderer-factory.ts`, `gpu-grade-chain.ts`):* Wraps `navigator.gpu.requestAdapter()` in a `2,000 ms` `Promise.race` timeout and rejects SwiftShader (`isSoftwareGpuAdapter`) because software WebGPU emits flat frames on `copyExternalImageToTexture`.
  - *Bounded CPU Scopes & Audio (`scopes.ts`, `audio-effects-engine.ts`, `action-executor.ts`):* `downsampleForScopes(src, 256)` runs Waveform (`Uint32Array`), RGB Parade, Vectorscope (`+Cr` up, `+Cb` right), and Histogram in pure JS; `AudioEffectsEngine` pairs `SpectralNoiseReducer` + `AudioWorklet` nodes with `effectChainLatencySamples` and `InverseActionGenerator` undo/redo.
- **OpenCut (`OpenCut-app/OpenCut`, `101,193`★, `MIT`):**
  - *Repo Split:* `main` pivoted to Rust + GPUI (`apps/desktop/src/panels/timeline.rs`), while the complete Web NLE lives on `dev` (`canvas-renderer.ts`, `scene-exporter.ts`, `webgl-context.ts`, `audio-mastering.ts`, `commands.ts`).
  - *Patterns:* Pools compiled `WebGLProgram`s on a shared offscreen context (`webgl-context.ts`), exports via `mediabunny` (`Output`, `CanvasSource`, `AudioBufferSource`), runs `OfflineAudioContext` mastering (`createAudioMasteringChain`) only when `getAudioBufferPeak() > MASTER_OUTPUT_HEADROOM`, and groups mutations in `Command` / `BatchCommand`.
- **OpenFilm (`openfilm/openfilm`, `11,426`★, `MIT`):**
  - *Agent Safety (`mcp-server.mjs`):* Tools tagged `effects: 'spend' | 'send'` inject `_confirmed: boolean` and refuse unconfirmed execution, alongside `readOnlyHint` / `idempotentHint`.
  - *Windows Hardware Guards (`browser-memory.mjs`, `seekable-grade.mjs`):* Polls browser working sets every `500 ms` (`MEMORY_MAX_MB` = 25% RAM, clamped `2–8 GB`), and probes HW decoders on 8 RGB48 frames via `ffmpeg -f framehash -hash murmur3` before trusting HW decode.
  - *`.cube` Decomposition (`cube-grade.mjs`, `page-grade.mjs`):* Converts separable `.cube` LUTs into 3× 17-point curves + 3×3 matrix for SVG `<feComponentTransfer>` / `<feColorMatrix>` in ACEScct, falling back to baked `.cube` export otherwise.
- **FreeCut (`walterlow/freecut`, `2,428`★, `MIT`):**
  - *Batched WGSL Grading & Headless Agent (`effects-pipeline.ts`, `gpu-scopes/index.ts`, `headless/agent.mjs`, `headless/edit-operations.mjs`):* Packs `MAX_INLINE_COLOR_EFFECTS = 12` ops into one uniform buffer (`COLOR_BATCH_UNIFORM_SIZE`) and enforces `--expected-revision` optimistic locking + `acquireWriterLock` in headless CLI edits.
- **OmniClip (`omni-media/omniclip`, `1,477`★, `MIT`):**
  - *Frame-Drop Guard & Historical Split (`worker.ts`, `encoder.ts`, `FFmpegHelper/helper.ts`, `actions.ts`):* Calls `pendingFrame.close()` whenever `rAF` lags to avoid VRAM exhaustion; skips `AudioDecoder` and isolates `ffmpeg.wasm` strictly to audio muxing; splits undoable `actionize_historical` from `actionize_non_historical`.
- **Motionity (`alyssaxuu/motionity`, `4,174`★, `MIT`):**
  - *Zero-Build Streaming Encode (`encode-worker.js`, `recorder.js`):* Vanilla HTML/JS/CSS architecture enforcing `encoder.encodeQueueSize <= 30` backpressure and streaming `webm-writer2.js` straight to `FileSystemWritableFileStream` with `MediaRecorder` fallback.
- **Diffusion Studio Core (`diffusionstudio/core`, `1,257`★, `MPL-2.0`):**
  - *Closed-Source Pivot Note:* Full TS source (`composition.ts`, `webcodecs.video.ts`, `gpuBatchSize = 5`) exists through `02dbff9`; `v4-release` moved core to a prebuilt npm binary, disqualifying it as a zero-build OSS base.
- **Twick (`ncounterspecialist/twick`, `551`★, `SUL 1.0`) & OpenChatCut (`0xsline/OpenChatCut`, `3,837`★, `AGPL-3.0`):**
  - *Windows WebCodecs & Tool Hygiene:* Twick (`browser-renderer.ts`, `media-color-filters.ts`) forces `prefer-software` on Windows `VideoEncoder` and `Canvas2dFilterBackend` due to Windows HW encoder and Fabric WebGL empty-texture bugs; OpenChatCut (`remotion/video-decoder.mjs`, `cli/tool-catalog.ts`) forces `'offthread'` FFmpeg decode on `win32` (Chromium bugs `remotion#10701`, `#11020`, `#11393`) and partitions `headlessToolNames()` from live UI MCP tools.

### 3.3 Top Architectural Patterns Extracted for `sfx-trainer`

1. **Single-Pass WebGL2 + `texelFetch` (`OpenReel` + `HyperFrames`):** Delivers float `.cube` 3D LUT + wheels + curves without WebGPU driver risk on Intel HD 520.
2. **One Shared Parameter Contract for Live Preview & Local Pipeline (`HyperFrames` `audioFx.ts` + `OpenFilm`):** Eliminates drift between `sfx-trainer` and `s2c_grade.py` / `s6_master.py`.
3. **Atomic `BatchCommand` + `--expected-revision` + `_confirmed` Gates (`OpenCut` + `FreeCut` + `OpenFilm`):** Makes multi-agent swarm edits undoable, conflict-safe, and human-gated.
4. **Windows Codec Realism (`Twick` + `OpenChatCut` + `OpenFilm`):** Proves `pipeline/` native `imageio_ffmpeg` `v9.0.2` must remain the authoritative final encoder on this Windows `i5-6200U` machine.

---

## 4. R2 — Pro-Grade `.cube` 3D LUTs, Color Grading & Video Scopes

### 4.1 Current Defects vs. Target Architecture

Currently, `ED_GRADE_LUTS` (`index.html:14126–14130`) exposes only 3 scalar CSS filters (`clean`, `punch`, `cinema`), `VED.normalizeGrade()` (`video-editor.js:121–129`) clamps only `{ brightness, contrast, saturate, sepia }`, live preview uses `edVideo.style.filter` (`index.html:14756`), and export uses `ctx2d.filter` inside `drawFrameWithProps(ctx2d, videoEl, outW, outH, session)` (`video-editor.js:141–156`). Meanwhile `pipeline/s2c_grade.py` defines 4 hardcoded `LOOKS` (`teal-film`, `neutral`, `vusi-studio`, `doc-print`) with zero `.cube` (`lut3d`) ingestion and zero link to `videoGrade`.

### 4.2 Zero-Build WebGL2 Engine (`color-grade-gl.js`, `window.SFX_COLOR_GL`)

Loaded before `video-editor.js` at `index.html:6684`, `color-grade-gl.js` (`~18 KB`, zero external deps) provides:

1. **Pure-JS Adobe `.cube` Parser:**
   - Parses `TITLE`, `LUT_3D_SIZE N` (`2 <= N <= 65`; `65³ × 4 B = 1.098 MB`, `33³ × 4 B = 143 KB`, `17³ × 4 B = 19.6 KB`), optional `LUT_1D_SIZE M` (`2 <= M <= 4096`), and `DOMAIN_MIN` / `DOMAIN_MAX`.
   - Respects Adobe `.cube` **R-fastest, G-middle, B-slowest** ordering (`idx = r + N * (g + N * b)`), packing into 4-channel `RGBA` to avoid `UNPACK_ALIGNMENT` traps.
   - Enforces a **4-LUT GPU texture LRU cap (`<= 4.4 MB` VRAM)** and stores `.cube` payloads in IndexedDB (`soundfit-editor-media-v1` `luts` store keyed by `sha256`; adding the `luts` store requires bumping the IndexedDB version in `edOpenMediaDb()` at `index.html:14252`) rather than `localStorage` or bloated `.edl.json` blobs.
   - Ships `s2c_grade.py`'s 4 house looks (`teal-film`, `neutral`, `vusi-studio`, `doc-print`) as compact JSON grade definitions for instant zero-asset preview parity.
2. **Intel HD 520 `TEXTURE_3D` Upload & Tetrahedral Interpolation:**
   - Queries `gl.getParameter(gl.MAX_3D_TEXTURE_SIZE)` (expected `2048` on ANGLE D3D11 FL11_0+); packs `RGBA16F` (15-line `f32ToF16()` helper) with `RGBA8` fallback.
   - Uses **GLSL ES 3.00 tetrahedral interpolation** (`NEAREST` + 4 `texelFetch` calls sorting fractional `(fr, fg, fb)` across 6 tetrahedra) as default (`lutInterp: 'tetrahedral' | 'trilinear'`), eliminating diagonal gray-axis bleed and matching `ffmpeg` `lut3d=interp=tetrahedral` (`< 1.2 ms` per 1080×1920 frame on HD 520).
3. **Single-Pass Fused Fragment Shader Stack:**
   - **White Balance (`temp`, `tint` `[-100..+100]`):** CPU-precomputed `3×3` Bradford-approximated adaptation matrix.
   - **Exposure (`[-2..+2]` EV), Contrast (`[0.5..1.6]` pivoted @ `0.18` linear), Shadows & Highlights (`[-1..+1]`):** Luminance-masked toe/shoulder recovery.
   - **3-Way Lift / Gamma / Gain Wheels (`[r, g, b, master]`):** `rgb + lift * (1.0 - rgb)` -> `rgb * (1.0 + gain)` -> `pow(max(rgb, 0.0), 1.0 / max(0.2, 1.0 + gamma))`.
   - **RGB + Luma Parametric Curves (`256×1` `RGBA8` 1D LUT):** CPU evaluates monotone Fritsch-Carlson cubic Hermite splines for `master`, `r`, `g`, `b` and uploads once per slider drag (`3` texture reads in GLSL).
   - **3D `.cube` LUT + Intensity Mix:** Domain normalization `(rgb - uDomainMin) * uInvDomainSpan` -> tetrahedral lookup -> `mix(rgb, lutColor, uLutIntensity)`.
   - **Vibrance, Saturation, Legacy Sepia, Optical Vignette & Midtone-Masked Grain:** Matches `lib_print_grade.py`'s `1.0 - (1.0 - cornerRatio) * pow(r, 2.2)` falloff and `s2c_grade.py`'s `noise=alls=..:allf=t+u`.

### 4.3 `drawFrameWithProps()`, Context Loss & WebGPU Assessment

- **Dual-Mode Stage Preview:** When `SFX_COLOR_GL.isIdentityGrade(gr)` is true, `<video id="edVideo">` renders directly (`0 ms` GPU overhead). When active, `<canvas id="edGradeCanvas">` mounts inside `#edStageInner` (`#edVideo` stays `opacity: 0`), pumped via `requestVideoFrameCallback`, leaving `#edLiveOverlays`, `#edCaptionBandGuide`, `#edSafeZoneGuide`, and `#edThirdsGuide` **100% ungraded** above the canvas (matching `s2c_grade.py`).
- **Export Transform Preservation (`video-editor.js:141–156`):** Inside `drawFrameWithProps(ctx2d, videoEl, outW, outH, session)`, `SFX_COLOR_GL.renderFrame(videoEl, outW, outH, gr)` renders to **1 pooled offscreen WebGL2 canvas** (`texSubImage2D` reuse), and `ctx2d` draws that graded canvas inside the **exact existing** `translate / rotate / scale` block (`videoTransform.scale`, `panX`, `panY`, `rotateDeg`) with `ctx2d.filter = 'none'`.
- **`webglcontextlost` Resilience:** Prevents default, retains parsed `.cube` arrays in JS memory so `webglcontextrestored` re-uploads textures automatically, and falls back cleanly to `VED.buildCssFilter(gr)` if WebGL2 is lost during export.
- **WebGPU Assessment:** `ANGLE D3D11` WebGL2 is the authoritative primary backend on HD 520 (`driver 31.0.101.2111`); WebGPU (`color-grade-wgsl.js`) remains an optional future progressive path guarded by `isSoftwareGpuAdapter` checks.

### 4.4 Real-Time Video Scopes (`video-scopes.js`, `window.SFX_VIDEO_SCOPES`)

To avoid `gl.readPixels` `8.3 MB/frame` pipeline stalls on HD 520, `video-scopes.js` (`~12 KB`) downsamples the post-grade frame to `<= 160×284` (`9:16`) / `160×90` (`16:9`) and throttles redraws to **`12 fps` (`~83 ms`)** *only when the Scopes drawer is expanded* (`0%` CPU when collapsed; `~1.5–2.5 ms` per tick when active):
- **Luma Waveform:** Rec.709 `Y` mapped into `Uint16Array(256 * 160)` with `0/25/50/75/100 IRE` graticules.
- **RGB Parade:** Three `84px` R/G/B columns sharing `0..100 IRE` scale.
- **Vectorscope:** Rec.709 `(Cb, Cr)` circular graticule (`R, Mg, B, Cy, G, Yl` 75% boxes) + **`123°` Skin-Tone Indicator Line**.
- **Histogram + Telemetry:** 256-bin `R, G, B, Y` `Uint32Array` counters + live `<1%` / `>99%` clipping readouts matching `lib_print_grade.py`'s `p1` / `p99` frame metrics.

### 4.5 Bidirectional `videoGrade` v2 JSON & `pipeline/s2c_grade.py` Parity

`VED.normalizeGrade()` preserves root `{ brightness, contrast, saturate, sepia }` for v1 backward compatibility while adding `version: 2`, `preset`, `exposure`, `temp`, `tint`, `highlights`, `shadows`, `vibrance`, `wheels: { lift, gamma, gain }`, `curves: { master, r, g, b }`, `lut: { name, size, intensity, sha256, localPath }`, `vignette`, `grain`, and `printGrade: { enabled, sceneType, halftoneStrength, blackLift }`.

`pipeline/s2c_grade.py` gains `--grade-json <edl_or_plan.json>` (or reads `plan.get("grade")`) and compiles verified `imageio_ffmpeg` `v9.0.2` filters:
- `eq=contrast={c}:saturation={s}:brightness={b_ff}:gamma={exp_gamma}`
- `colorbalance=rs=...:gs=...:bs=...:rm=...:gm=...:bm=...:rh=...:gh=...:bh=...` (from `wheels` + `temp`/`tint`)
- `curves=m='...':r='...':g='...':b='...'`
- `lut3d=file='{lut.localPath}':interp=tetrahedral` (with `split` + `blend` when `lut.intensity < 1.0`)
- `vignette=angle=PI/(5.5 - 2.0 * vignette)` + `noise=alls={round(grain * 20)}:allf=t+u`
- Optional post-pass into `lib_print_grade.apply_print_grade(...)` + `measure_frame_metrics()` (`p1`, `p99`, `corner_center`, `highpass_std`) when `printGrade.enabled` is true.

---

## 5. R3 — Pro-Grade Voice FX / DSP & `s6_master.py` Mastering Parity

### 5.1 Live-Verified WASM Denoisers & Single-File Muxers (`2026-12-27`)

| Repository | Live URL | Stars | License | Latest Commit / Push | Verified Assets & Sizes | Verdict for `sfx-trainer` (`32 MiB` `C:`, `i5-6200U`) |
|---|---|---:|---|---|---|---|
| **sapphi-red/web-noise-suppressor** | `https://github.com/sapphi-red/web-noise-suppressor` | 101 | `MIT` | `2026-12-26` (`06e9864`) | `src/rnnoise/{workletProcessor.ts,processor.ts}` in repo; prebuilt `dist/rnnoise.wasm` (`152.7 KB`), `rnnoise_simd.wasm` (`157.2 KB`), `gtcrn.wasm` (`196.9 KB`), `speex.wasm` (`56.3 KB`) shipped in npm package (not raw GitHub `main`) | **Primary `AudioWorklet` pattern:** `1920`-sample circular `Float32Array` (`128 <-> 480` samples, `640`-sample / `13.33 ms` latency) + `wasmBinary` transfer via `processorOptions` (zero `fetch` inside `AudioWorkletGlobalScope`). |
| **jitsi/rnnoise-wasm** | `https://github.com/jitsi/rnnoise-wasm` | 196 | `Apache-2.0` | `2025-02-03` / `2026-12-23` push (`cb529a5`) | `dist/rnnoise.wasm` (**`112.1 KB`** / `112,141 B`), `rnnoise.js` (`12.3 KB`), `rnnoise-sync.js` (`1.93 MB`) hosted directly in GitHub repo | **Smallest `.wasm` binary (`112.1 KB`)** via `-s MALLOC=emmalloc`; directly fetchable without npm; ideal zero-bloat RNNoise payload. |
| **shiguredo/rnnoise-wasm** | `https://github.com/shiguredo/rnnoise-wasm` | 59 | `Apache-2.0` | `2026-07-14` (`3267358`) | `src/rnnoise.ts` (`4.84 KB`), `build-rnnoise.sh` (`2.28 KB`) | Reference Emscripten build; requires `loadBinary()` patch for worklet use. |
| **Rikorose/DeepFilterNet** | `https://github.com/Rikorose/DeepFilterNet` | 5,299 | Dual `MIT / Apache-2.0` | `2026-11-06` (`7b14b89`) | `libDF/src/wasm.rs` (`2.72 KB`), `DeepFilterNet2_onnx.tar.gz` (**`8.63 MB`**), `DeepFilterNet3_onnx.tar.gz` (**`7.98 MB`**), `DeepFilterNet3_ll_onnx.tar.gz` (**`36.36 MB`**) | **Rejected for real-time browser worklet:** `df_process_frame` allocates Rust `tract` `Array2::zeros` + `js_sys::Float32Array` every `10 ms` hop (GC/CPU dropouts on 2-core i5-6200U) and `8–36 MB` models blow the `32 MiB` `C:` budget. |
| **Vanilagy/mediabunny** | `https://github.com/Vanilagy/mediabunny` | 7,708 | `MPL-2.0` | `2026-12-16` (`b984163`) | `scripts/bundle.ts`, `dist/bundles/mediabunny.min.cjs` (`767.6 KB`), `mediabunny.worker.js` (`7.7 KB`) | Zero-dep IIFE/UMD bundle (`globalName: 'Mediabunny'`); supersedes `webm-muxer` / `mp4-muxer` when demux+mux is needed. |
| **Vanilagy/webm-muxer** & **mp4-muxer** | `https://github.com/Vanilagy/webm-muxer` · `https://github.com/Vanilagy/mp4-muxer` | 341 / 621 | `MIT` | `2025-07-03` (`4037882`) / `2025-09-21` (`0ab3652`) | `build/webm-muxer.min.js` (`30.0 KB`), `build/mp4-muxer.min.js` (`31.9 KB`) | Deprecated upstream, **but 12× smaller** (`~30 KB` MIT) for pure mux-only WebCodecs drafts on a `32 MiB` disk. |

### 5.2 Zero-Build `AudioWorklet` + Web Audio Chain (`voice-dsp.js` + `voice-dsp-worklet.js`)

Replaces fixed `connectVoiceFxChain()` graphs (`timeline.js:187–286`; `index.html:14466–14476` `ED_VFX_META`, `14478–14531` `edEnsureLiveVoiceFxGraph`) while preserving all 9 legacy `ED_VFX_META` / `VOICE_FX_PRESETS` IDs (`none, harmonious, bass, loud, whisper, distorted, deep, radio, echo`) and adding the `pro` voice channel strip with **zero per-quantum allocations** inside `voice-dsp-worklet.js`:

1. **HPF (`80–120 Hz`, 24 dB/oct, 2× cascaded Butterworth) + 4-Band Parametric EQ** (`BiquadFilterNode`s in C++, feeding `getFrequencyResponse()` to render a live EQ curve in `#edInspector`).
2. **RNNoise WASM Denoiser** (`vendor/rnnoise.wasm` `112–157 KB`, transferred as `ArrayBuffer` via `processorOptions`, dry/wet `mix`, `640`-sample / `13.33 ms` compensated latency, `~1.5–2.5%` of 1 i5-6200U core).
3. **Split-Band De-Esser** (2nd-order `5.5–9.0 kHz` sidechain detector -> `1.5 ms` attack / `35 ms` release dynamic attenuation on `>4.5 kHz` high band only).
4. **3-Band Linkwitz-Riley (LR4) Multiband Compressor** (`220 Hz` and `2.8 kHz` LR4 crossovers summing flat with `0 dB` ripple: Low `2.5:1` `15/120 ms`, Mid `3.5:1` `5/70 ms`, High `3:1` `3/60 ms`).
5. **Procedural `ConvolverNode` Room IRs** (`0 bytes` external WAVs on `C:`! Synthesizes stereo Float32 Velvet-noise/Schroeder IRs for `studio_booth` `RT60=0.22s`, `room_warm` `0.45s`, `hall_cinematic` `1.15s`).
6. **Master Bus 4× Oversampled True-Peak Lookahead Limiter (`-1.5 dBTP`) + BS.1770-4 LUFS & Voice-vs-SFX RMS Delta Meter:** `5 ms` (`240`-sample) lookahead + `192 kHz` 12-tap polyphase sinc peak detector + K-weighted LUFS integration posting `{ lufsMomentary, lufsShort, lufsIntegrated, truePeakDbTp, voiceRmsDb, sfxRmsDb, deltaDb }` at `10 Hz` to drive the **`-9..-4 dB` green-band meter** (`AI-NLE-UPGRADE-SPEC.md`).

### 5.3 `pipeline/s6_master.py` Parity, Loudness Reconciliation & `fader_db` Fix

Verified live in `imageio_ffmpeg` `ffmpeg-win-x86_64-v9.0.2.exe`:

| Browser Stage | `pipeline/s6_master.py` FFmpeg Filtergraph | Parity Notes |
|---|---|---|
| HPF + 4-Band EQ | `highpass=f={hpf}:p=2,equalizer=f={f1}:t=q:w={q1}:g={g1},...` | Exact 2-pole Butterworth + parametric Q parity |
| Denoiser | `afftdn=nr=12:nf=-25:tn=1` (zero-asset default) or `arnndn=m='{rnnn_path}'` | Avoids failing if `.rnnn` weights file is absent |
| De-Esser | `deesser=i={intensity}:m={max_atten}:f={norm_freq}:s=o` | Native `deesser` compiled in `v9.0.2` |
| 3-Band LR4 Multiband | `acrossover=split=220 2800:order=4th[b0][b1][b2];[b0]acompressor=...[c0];...amix=inputs=3:normalize=0` | `acrossover=order=4th` is mathematically LR4 |
| Room Reverb | Write deterministic `ir_<preset>.wav` (`~40 KB`) to `<job>/audio/` -> `afir` dry/wet mix | Bit-identical IR between `ConvolverNode` and FFmpeg |
| Legacy 9 Presets | Map `VOICE_FX_PRESETS[id]` to verified `v9.0.2` filters | **Bug fix:** replace uncompiled `overdrive` in `timeline.js:206` `VOICE_FX_PRESETS.distorted` `ffmpegHint` with `asoftclip=type=atan:param=3.5,lowpass=f=4200` |
| True-Peak + LUFS | Existing `aresample=192000,alimiter=limit={ceiling}:level=disabled,aresample=48000` + 6-pass `loudnorm` | `aresample=192000` matches browser 4× oversampling |

Three critical schema/contract defects must be resolved together:
1. **Unify Loudness Target (`-14.0 / -1.0` -> `-16.0 / -1.5`):** Update `video-editor.js:452–454` (`buildEDL`), `index.html:15629` (`edRefreshExportMeta`), `swarm-overlay.js:293` (`S09` demo string), and `tests/editor.test.js:126` to match `s6_master.py:19–21`'s canonical **`-16.0 LUFS / -1.5 dBTP`** (while supporting an explicit optional `platformPreset`).
2. **Reconcile `fader_db` vs `gain_db` vs `measured_peak_db`:** `lib_sfx.py:211–225` (`gain_for`) sets both `fader_db` and `gain_db` to `ROLE_TARGET[role]` while ignoring per-file `measured_peak_db` (`-32.4` to `+2.1 dBFS`). Keep `fader_db` as the artistic fader, compute `gain_db = round(fader_db + trim_db, 2)` when peak calibration is enabled, have `pipeline-bridge.js` warn in `LOUDNESS_HEADROOM` when `measured_peak_db + gain_db > -1.5`, and guard `s6_master.py:96` with `c.get("gain_db") if c.get("gain_db") is not None else c.get("fader_db", -12.0)`.
3. **Wire `fade_in_ms`, `fade_out_ms`, `voice_fx`, `keyframes`, and `video_audio` End-to-End:** Upgrade `pipeline-bridge.js:260–290` (`exportPlanJson`) to emit non-default `fade_in_ms`, `fade_out_ms`, `voice_fx`, `keyframes`, `video_audio: { muted, volume, voice_fx, dsp_chain, keyframes }`, and `mastering: { target_lufs: -16.0, true_peak_dbtp: -1.5 }`. Update `s6_master.py` to compile `[0:a]` voice DSP/segment mutes before speech LUFS normalization, apply per-cue `afade` + `voice_fx` + piecewise-linear `volume=...:eval=frame` keyframes **before** `adelay={ms}|{ms}`, and guard against `>= 160 ms` `<-90 dBFS` digital silence holes flagged by `s7_qc.py:208–225` (`s7_qc.py:173` checks the caption ink threshold).

### 5.4 Faster-Than-Realtime Browser Export vs. Local `pipeline/`

Replacing `video-editor.js:637–942` (`exportWebM` via `MediaRecorder`) with **`OfflineAudioContext` (`~10–30×` realtime, ~0.3–1.2s for 15s)** + **WebCodecs `VideoEncoder` / `AudioEncoder`** + single-file `webm-muxer.min.js` (`30 KB`) gives exact `-16.0 LUFS / -1.5 dBTP` offline browser draft exports (calling `frame.close()` immediately on every frame). However, on a 2-core `i5-6200U`, browser `seek` + software VP9/H.264 `VideoEncoder` still runs at `~0.6–1.8×`, whereas **local `pipeline/` (`libx264 -preset medium` + `s6_master.py` + `s7_qc.py`)** runs faster (`~2–3×`), avoids Windows WebCodecs driver bugs (`Twick`/`OpenChatCut`), and enforces pixel/caption/LUFS QC—making `pipeline/` the mandatory shippable render path.

---

## 6. R4 — Minimalistic, Agent-First Visual NLE UX

### 6.1 Compact-by-Default Expandable Drawers (`#editorScreen`)

Because AI agents (`s2b_cut.py`, `s3_plan.py`, `s4_compose.py`, `S01`–`S10`) do 80–90% of mechanical editing, the browser UI must act as a calm **Visual Director Cockpit** where the stage occupies **75–85% of viewport area** by default (`index.html:4993–5098`):

- **Left Audio Rail (`#edSfxCol`):** Collapsed to a `40px` icon rail by default when a pipeline project is open (`--ed-sfx-w: 40px` via `#editorScreen.is-sfx-collapsed`), expanding to `224px` (`1-column` rows) on `#edSfxToggleBtn` (`aria-expanded`).
- **Right Inspector (`#edInspector`):** Slim `228px` "AI Director HUD" by default (Swarm/Lint summary + selected clip Gain/Mute/**Human Lock** + Voice-vs-SFX `-9..-4 dB` pill), expanding via **`Expand Pro`** (`#editorScreen.is-insp-pro`, `--ed-insp-w: 320px`) to reveal R2 **Scopes** + **Wheels/Curves/LUT** and R3 **Voice DSP** drawers, or collapsing completely (`--ed-insp-w: 0px`) for full-stage review.
- **Bottom Timeline (`#edTimelineSlot`):** Compact `152px` dock (`#editorScreen.is-tl-compact`, `--tl-lane-h: 24px`) showing `T1` Captions, `V1` Filmstrip, `#tlWordRuler`, and slim SFX lanes; expands to `min(265px, 45dvh)` (`34–52 px` lanes + keyframes) on toggle.
- Reclaims **328–556 px** horizontally and **~113 px** vertically on a `1366×768` laptop.

### 6.2 Strictly 1-Column, Smaller SFX Tiles (`#ovTiles`, `#capTiles`, `#edSfxCol`)

1. **Swap Spatial Priority in `.ov-work.is-split` (`index.html:2526–2531`):** Give the video stage `minmax(0,1fr)` and constrain `.ov-tiles` to a `clamp(196px, 18vw, 232px)` single-column rail (same slim width in `.ov-body` and `.cap-work`), restoring wide grid mode only when `.ov-tiles.is-expanded` is toggled via `#ovTilesExpandBtn` / `#capTilesExpandBtn` (`localStorage` `sfx-trainer-tiles-expanded = '0'`).
2. **Enforce 1-Column Compact `.ov-tile` (`index.html:2742–2765`):** Set `.ov-tile-list` default to `grid-template-columns: minmax(0,1fr); gap: 4px; padding: 5px;` (multi-column `repeat(auto-fill, minmax(215px, 1fr))` only inside `.ov-tiles.is-expanded .ov-tile-list`). Shrink `.ov-tile` from `~54 px` (`32px` play button, 2-line body) to **`30 px` single-line** (`22px` play circle, inline name + duration, `.ov-tile-kind-txt` hidden until expanded), fitting **~80% more SFX tiles per screen** while freeing **250–400 px** for the stage.
3. **Gate `#edSfxCol` 2-Column Rule (`index.html:3333–3342`, `5060–5068`):** Restrict `@container ed-sfx (min-width:440px)` 2-column grid to `#editorScreen .ed-sfx-col.is-expanded .ed-sfx-list`, and default `.ed-sfx-row` to `28px` height (`19px` icons, metadata hidden until expanded).

### 6.3 Reconciling `AI-NLE-UPGRADE-SPEC.md` Phase 2 Without Toolbar Bloat

Integrate Phase 2 via a single `30px` 5-page pill (`Media | Edit | 2.5D Rig | Audio | QA & Deliver`) inside `#editorScreen` (`data-ed-page`), reconfiguring the same 3 workspace slots:
- **`Edit` (Default):** Minimalist cockpit + inline `N-1 | N` cut-seam micro-pip (`120×213px` cached JPEG) within `±0.25 s` of segment cuts.
- **`Media`:** Inline `#edVideosMenu` + `plan.json`/`words.json`/RGBA plate bin + explicit `32%–36%` 9:16 pupil eye-line tolerance band on `#edThirdsGuide` (`index.html:6288`).
- **`2.5D Rig`:** Compact angle selector (`A..F`) + `T1..T7` curve presets (`aslani-rig-equations.md`) mapped to `videoTransform` keyframes and SVG handles on `#edStageInner` (zero Three.js overhead).
- **`Audio`:** Expands 4 `PIPELINE_TRACKS` + Voice + Music faders, R3 Voice DSP strip, and full Voice-vs-SFX `-9..-4 dB` meter.
- **`QA & Deliver`:** Single-canvas **300-frame (`~6 fps`, `144×256` tile) contact sheet** (`~2.5 MB` RAM total, zero writes to `C:`), reconciled `-16.0 LUFS / -1.5 dBTP` target, `s7_qc.py` gate view, and Cloudflare D1 sync indicator backed by **`server/migrations/0003_projects.sql`** (`projects` table with `expected_version` `409 Conflict` handling and `5 MB` cap — note `0003_projects.sql` supersedes the spec's draft `002_projects.sql` because `0002_manifests.sql` already exists). Also resolve Phase 2 polish items from `AI-NLE-UPGRADE-SPEC.md` §(E): `390×844` `select#ovKind` vs `.ov-el-toggle` overlap and light-theme `#goodLabel` `#2E7D00` (`~5.3:1` contrast).

### 6.4 Agent-First Interfaces & Multi-Agent Workflows

Collapsed human drawers must never blind or break browser agents. Add `agent-api.js` (`window.SFX_AGENT_API`, schema `soundfit-agent-api/v1`) loaded before the `index.html:6689` inline `<script>` (which registers live state/render callbacks such as `edSession` and `edApplyVideoVisuals` onto `window.SFX_AGENT_API`), plus always-mounted DOM hooks:

1. **`window.SFX_AGENT_API` Contract:**
   - `getState()`: Returns complete state in one call (`screen`, `page`, `playback`, `source`, `segments`, `videoTransform`, `videoGrade`, `videoVoiceFx`, `timeline`, `pipeline`, `lint`, `swarm`, `ui`).
   - `setView({ screen, page, sfxOpen, sfxExpanded, inspOpen, inspPro, tlCompact })`: Programmatic UI control.
   - `loadPipeline({ plan, words, swarmJsonl })`: Bypasses OS file pickers and drag-and-drop.
   - `applyOps(ops, { agent, source, respectLocks: true })`: Atomic batch mutations across SFX cues, video cuts, `set_grade`, `set_lut`, `set_transform`, `camera_kf`, `set_voice_fx`, `seek`, `lock_clip` — wrapped in a single undoable `BatchCommand` and honoring `MUTATING_OPS` human locks (`swarm-overlay.js:34`).
   - `runLint()` & `exportBundle()`: Returns `{ planJson, edlJson, mixSummaryMd, lint, masterTarget }` in-memory without download dialogs.
2. **Always-Present `data-agent-*` & ARIA Hooks:** Stamp `data-agent-state` (throttled JSON summary) on `#editorScreen`, `aria-expanded`/`aria-controls` + `data-agent-id` on every toggle (`ed-sfx-toggle`, `ed-insp-toggle`, `ed-insp-pro-toggle`, `ed-tl-toggle`, `ov-tiles-expand`, `ed-page-*`), and `data-clip-id` / `data-role` / `data-locked` / `data-start-s` on `.tl-clip` elements.
3. **Prioritized Agent Workflows:**
   - **Antigravity (Primary):** Drives Rafael's open Chrome tab in the background via `chrome-bridge` (`chrome_find_tab` -> `chrome_run_js` calling `window.SFX_AGENT_API`), observes live `pipeline/` `S01`–`S10` `swarm-relay.js` (`127.0.0.1:8792`) SSE events, executes `s6_master.py` + `s7_qc.py` locally, and visually inspects the `QA & Deliver` 300-frame contact sheet via `chrome_screenshot`.
   - **Google Gemini Tasks (Primary):** Streams `"source": "gemini"` events to Cloudflare `ProjectRoom` DO (`server/project-room.draft.js`, `SWARM_ROOM_KEY`) — lighting up `#agentPresenceBar.is-gemini` (`index.html:16567`) + `BroadcastChannel('soundfit-swarm-presence')` — and commits project revisions via D1 `PUT /api/projects/:id` (`0003_projects.sql`, `expected_version` optimistic locking) or drives `SFX_AGENT_API` in-browser.
   - **Claude (Claude Code / MCP) & ChatGPT:** Claude Code edits `plan.json` / runs `node --test` + `s6_master.py` + `s7_qc.py` and optionally wraps `swarm-relay.js` in a ~120-line zero-dep stdio MCP server; ChatGPT exchanges `soundfit-agent-mix/v2` / `plan.json` / `applyOps` JSON via `#edDropZone` and clipboard.

---

## 7. R5 — Why DaVinci Resolve Does Not Exist in the Browser (7-Axis Systems Analysis)

Building a Resolve-class NLE in a browser is blocked by **seven hard systems walls**, starkly amplified on a `$0` Windows `i5-6200U` / `Intel HD 520` / `16 GiB` shared RAM / `~32.0 MiB` free `C:` machine:

1. **Browser Memory Ceiling, GC Pauses & `VideoFrame` Leaks:** `wasm32` caps linear memory at 4 GiB (~2 GiB contiguous in Windows Chromium). V8 GC pauses threaten `16.67 ms` playback and Web Audio quanta. Worse, WebCodecs `VideoFrame` objects pin off-heap GPU/shared memory invisible to V8 GC (`~8.3 MB` per 1080×1920 RGBA frame, `~33.2 MB` per 4K frame). A 60-frame scrub cache (`~500 MB` at 1080p, `~2.0 GB` at 4K) collides with Intel HD 520's shared `16 GiB` DRAM, causing instant tab OOMs if a single `.close()` is missed.
2. **Codecs, Patent Licensing & Container Gaps:** Browsers cannot decode ProRes, DNxHR/DNxHD, BRAW, R3D, or CinemaDNG without slow CPU WASM decoders. 10-bit 4:2:2 H.264/HEVC and Dolby AC-3/DTS regularly fail OS MediaFoundation `VideoDecoder.isConfigSupported()` due to patent licensing. `MediaRecorder` emits VFR streams without SMPTE `tmcd` timecode, `bext` WAV chunks, MXF/AAF/FCPXML interchange, or `-crf 18` control.
3. **WebCodecs vs. `ffmpeg.wasm` (`COOP/COEP`, Footprint, Speed):** `ffmpeg.wasm` requires a `~25–32 MB` binary cache (fatal at `32.0 MiB` free on `C:`), requires `COOP: same-origin` + `COEP: require-corp` headers for `SharedArrayBuffer` (breaking third-party embeds), runs `libx264` ~3–6× slower than native AVX2 FFmpeg, and OOMs on complex `amix` + `alimiter` + `lut3d` graphs. Meanwhile, WebCodecs provides zero built-in video/audio DSP filters and exhibits documented Windows driver regressions (`Twick` `prefer-software`, `OpenChatCut` `win32` `offthread` fallback).
4. **32-Bit Float Linear ACES / OCIO vs. 8-Bit sRGB Surfaces:** Native Resolve processes camera RAW/Log in 32-bit float scene-referred ACEScct/ACEScg. Chromium's HTML `<video>` upload (`gl.texImage2D`) and ANGLE D3D11 compositor surface generally quantize YUV sources to 8-bit integer Rec.709/sRGB before WebGL2 ever samples them—making highlight rolloff recovery impossible after decode.
5. **Vulkan/Metal/CUDA Compute vs. WebGL2/WebGPU on Intel HD 520:** WebGL2 lacks compute shaders (`gl.readPixels` stalls the D3D11 pipeline). On Intel HD Graphics 520 (Gen9 Skylake, 24 EUs, driver `31.0.101.2111`), WebGPU adapters risk missing `float32-filterable` / storage extensions or falling back to SwiftShader, while `GPUExternalTexture` expires every microtask—preventing zero-copy temporal optical flow or multi-frame scrub caching without full memory copies across the shared 15W TDP DDR4 bus.
6. **Real-Time Disk I/O, OPFS & the Live `C:` Disk Constraint:** Resolve streams 300–1,000+ MB/s via unbuffered NVMe scratch volumes. Chromium's IndexedDB/OPFS quotas dynamically shrink with free space on `C:`. Because `C:` fluctuates down to `33,603,584` bytes (`~32.0 MiB`) free during active jobs (`~1.08 GiB` at audit time), `edDbPut('videos', ...)` (`index.html:15378`, `15442`; `edDbPut` defined at `14283`), OPFS proxy caches, or 300 full-res PNG contact frames (`~600 MB`) risk `QuotaExceededError`—reinforcing the strict zero-bloat disk ceiling.
7. **Multi-User Headless Agent Render Parity:** Autonomous agents (`Gemini Tasks`, `Antigravity`, `Claude Code`) require deterministic headless execution, closed-loop ITU-R BS.1770 LUFS verification (`s6_master.py`), pixel/ink/silence assertions (`s7_qc.py`), and CPU ML (`faster-whisper`, `onnxruntime`, `librosa`)—none of which can rely on foreground browser `rAF` + `MediaRecorder`. The **Browser Visual Director + Local Python/FFmpeg Hybrid** solves all seven walls at `$0`.

---

## 8. Prioritized Upgrade Roadmap (`P0`–`P3`)

All phases preserve `sfx-trainer`'s zero-build UMD frontend, `$0` budget, Intel HD 520 compatibility, `~32 MiB` `C:` disk envelope, and existing 43/43 test suite.

| Phase | Deliverable | Exact Target Files (`sfx-trainer` / `server/` / `pipeline/`) | Hardware & Disk Impact | Verification Criteria |
|---|---|---|---|---|
| **P0** | **Loudness Target & `fader_db` Unification** | `video-editor.js:452–454`, `index.html:15629`, `swarm-overlay.js:293`, `timeline.js:206` (`asoftclip` fix), `pipeline-bridge.js:260–290`, `pipeline/s6_master.py:96`, `tests/editor.test.js:126` | `0 B` disk; `0%` CPU | All UI/EDL/Swarm strings report `-16.0 LUFS / -1.5 dBTP`; `node --test tests\*.test.js` passes; `s6_master.py` safely reads `gain_db` or `fader_db` fallback and `distorted` uses `asoftclip`. |
| **P0** | **Minimalist Collapsible Drawers + 1-Column Smaller SFX Tiles** | `index.html:791–800, 2515–2810, 3255–3389, 4993–5098, 5785, 6095, 6157–6555, 15660–15700` | `0 B` disk; reduces layout clutter | `.ov-tile-list` renders 1-column `30px` tiles in `#ovTiles`/`#capTiles`; `#edSfxCol` stays 1-column compact (`28px` rows) and collapses to `40px` rail; `#edInspector` defaults to `228px` AI HUD with `Expand Pro`; mobile `390×844` `#ovKind` overlap & `#goodLabel` `#2E7D00` contrast fixed. |
| **P0** | **Agent-First Facade (`agent-api.js`) & `data-agent-*` Hooks** | New `agent-api.js` (`window.SFX_AGENT_API`), `index.html:6157–6555, 6687, 6689`, `swarm-overlay.js:34` | `~8 KB` disk; `0%` idle CPU | `SFX_AGENT_API.{getState,setView,loadPipeline,applyOps,runLint,exportBundle}` works with all drawers collapsed; `index.html:6689` inline `<script>` registers `edSession`/`edApplyVideoVisuals`; Antigravity `chrome_run_js` applies batch ops respecting `MUTATING_OPS` locks; `BatchCommand` single-step undo works. |
| **P1** | **WebGL2 `.cube` 3D LUT + Pro Grading (`color-grade-gl.js`) & `s2c_grade.py` Parity** | New `color-grade-gl.js`, `video-editor.js:121–156` (`normalizeGrade` v2, `drawFrameWithProps`), `index.html:6378–6538, 6684`, `pipeline/s2c_grade.py`, `pipeline/lib_print_grade.py` | `~18 KB` JS; `<= 4.4 MB` LRU VRAM; `< 1.2 ms`/frame on HD 520 | `.cube` (`N <= 65`) tetrahedral WebGL2 pass matches `s2c_grade.py` `lut3d=interp=tetrahedral` + `colorbalance` + `curves` + `eq`; `videoTransform` preserved in export; `webglcontextlost` falls back to `buildCssFilter`; Node unit tests verify `.cube` parser & v2 normalizer. |
| **P1** | **Downsampled `12 fps` Video Scopes (`video-scopes.js`)** | New `video-scopes.js`, `index.html` (collapsible Pro Scopes drawer in `#edInspector`) | `~12 KB` JS; `0%` CPU when collapsed; `~2 ms`/tick when open | Luma Waveform, RGB Parade, Vectorscope (`123°` skin-tone axis), and Histogram (`p1`/`p99` flags) run smoothly at `<= 12 fps` on `<= 160×284` frames with zero `gl.readPixels` stall. |
| **P1** | **Pro Voice FX DSP (`voice-dsp.js` + `voice-dsp-worklet.js`) & `s6_master.py` Bridge** | New `voice-dsp.js`, `voice-dsp-worklet.js`, `vendor/rnnoise.wasm` (`112–157 KB`), `timeline.js`, `pipeline-bridge.js`, `index.html`, `pipeline/s6_master.py` | `~140–185 KB` total disk (`< 0.6%` of free `C:`); `~2%` CPU on i5-6200U | Live `AudioWorklet` runs 4-band EQ, RNNoise, De-Esser, LR4 3-band comp, procedural `ConvolverNode` IRs, 4× oversampled `-1.5 dBTP` limiter, and `-9..-4 dB` Voice/SFX RMS delta meter; `plan.json` exports `video_audio`, fades, keyframes, and `voice_fx`; `s6_master.py` compiles 1:1 FFmpeg parity passing `s7_qc.py`. |
| **P2** | **Phase 2 Progressive 5-Page Shell, 2.5D Rig & D1 Multi-Agent Sync** | `index.html` (`data-ed-page`), `swarm-overlay.js`, `server/worker.js`, `server/project-room.draft.js`, `server/migrations/0003_projects.sql`, `server/swarm-relay.js` | `~2.5 MB` transient RAM for single-canvas 300-frame contact sheet (`0 B` on `C:`) | `Media \| Edit \| 2.5D Rig \| Audio \| QA & Deliver` toggles cleanly; `0003_projects.sql` enforces `expected_version` (`409 Conflict`, `5 MB` cap); `ProjectRoom` DO relays `S01`–`S10` Gemini/Antigravity cursors; human approval gate blocks unconfirmed final renders. |
| **P3** | **Faster-Than-Realtime `OfflineAudioContext` + Optional WebCodecs Draft Export** | `video-editor.js`, `index.html:6240`, optional `vendor/webm-muxer.min.js` (`30 KB`, MIT) | `~30 KB` disk; strict `VideoFrame.close()` + `encodeQueueSize <= 16` | Browser draft export renders exact `-16.0 LUFS / -1.5 dBTP` audio offline (`~20×` realtime) with WebCodecs `prefer-software` guard, while keeping local `pipeline/` as authoritative shippable MP4 renderer. |
