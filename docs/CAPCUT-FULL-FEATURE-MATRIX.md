# CapCut Complete Feature Matrix vs. SOUNDFIT (`sfx-trainer` + Local `pipeline/`)

> **Verification Date:** `2026-12-28`  
> **Target Hardware / Budget:** `$0` budget · Intel Core `i5-6200U` · Intel HD `520` (`ANGLE D3D11`, WebGL2) · `~944 MB` free on `C:`  
> **Design Principle:** Browser = zero-build AI-agent-first **Visual Director Cockpit** (`0–10` on-demand agents); Local Python/FFmpeg (`imageio_ffmpeg v9.0.2` + HyperFrames) = authoritative deterministic renderer & ML engine.

Legend:
- **HAVE** — Already shipped in `sfx-trainer` (`19d3ed9`)
- **BUILDING** — Shipping cleanly in this CapCut-parity pass (`capcut-features.js` + decluttered layout) — **NOW SHIPPED** (local commit)
- **PIPELINE** — Local Python/FFmpeg/Whisper/HyperFrames (`$0`, deterministic, no browser bloat)
- **FUTURE** — Realistic zero-build follow-up (deferred)
- **OUT** — Hardware/license/budget wall on `i5-6200U` / `~944 MB` `C:` / `$0`

---

## 1. Core Timeline & Editing
| CapCut Feature | Status | SOUNDFIT Implementation / Gap Note |
|---|---|---|
| Multi-track timeline (video, audio, captions, SFX) | **HAVE** | `V1` Video, `T1` Captions/Inserts, `WORDS` ruler, 3 legacy / 4 role SFX lanes (`M/F/I/U`) |
| Split / cut / trim in & out (`I`/`O`/`S`/`B`) | **HAVE** | `video-editor.js` segment engine + keyboard shortcuts |
| Ripple delete / remove cut segment | **HAVE** | `edDelSegBtn` recalculates contiguous timeline |
| Undo / Redo history | **HAVE** | `edUndoLedger` + `SFX_AGENT_API.undoBatch`/`redoBatch` |
| Magnetic snap toggle | **HAVE** | `timeline.js` `snapEnabled` |
| Frame-level zoom (`-1f`/`+1f`, up to `2400 px/s`) | **HAVE** | `timeline.js` `1f/2f/5f/10f` 30fps ruler |
| J / K / L shuttle playback | **HAVE** (was BUILDING) | `J` step/back, `K` pause, `L` `1×→1.5×→2×` shuttle |
| Timeline markers / beat markers (`B`, `[`, `]`) | **HAVE** (was BUILDING) | `capcut-features.js` markers + `.edl.json` export |
| Copy / paste clip attributes | **HAVE** (was BUILDING) | Copies `grade + transform + compositing + transition + speedCurve` |
| Freeze frame capture / hold | **HAVE** (was BUILDING) | Grabs exact current video frame as preview overlay / snapshot |
| Track mute / visibility / solo | **HAVE / BUILDING** | Mute/eye toggles exist; adding dedicated Solo support cleanly |
| Detach / extract video audio toggle | **HAVE** | Mute video audio + `audioTracks` separation (`pipeline/s6_master.py` owns authoritative mix) |
| Compound clips / nested timelines | **FUTURE** | Grouping multi-clip stacks into reusable sub-segments |
| Multi-camera editing & sync | **OUT** | Multi-stream HW decode spikes HD 520 shared RAM |
| Transcript-based text cutting | **PIPELINE** | `pipeline/s2_transcribe.py` + `s2b_cut.py` (`words.json` word ruler already live) |
| Auto-cut dead air / silence removal | **PIPELINE** | `pipeline/s2b_cut.py` + `s7_qc.py` `-90 dBFS` silence gate |
| Proxy editing workflow | **OUT** | Local proxy caches risk filling `C:` (`~944 MB` free) |

## 2. Speed & Time Remapping
| CapCut Feature | Status | SOUNDFIT Implementation / Gap Note |
|---|---|---|
| Constant speed (`0.5×` – `2×`) | **HAVE** | `edSpeedRow` + `edSession.playbackRate` + EDL |
| Speed curves / ramping presets (`Montage`, `Hero`, `Bullet`, `Jump Cut`, `Flash In/Out`) | **HAVE** (was BUILDING) | Pure piecewise curve evaluator + inline SVG curve + live preview ramp |
| Custom bezier speed curve editor (drag nodes) | **FUTURE** | Extend SVG node drag editor on top of `evalSpeedCurve` |
| Extreme speed (`0.1×` – `100×`) | **PIPELINE** | FFmpeg `setpts` + `atempo` chaining |
| Optical flow / AI smooth slow-mo | **OUT** | Heavy frame interpolation unavailable in real-time browser on `i5-6200U` |
| Reverse clip playback | **PIPELINE** | FFmpeg `reverse` / `areverse` (browsers cannot smoothly reverse-decode H.264 GOPs) |

## 3. Transform, Masking, Blending & Compositing
| CapCut Feature | Status | SOUNDFIT Implementation / Gap Note |
|---|---|---|
| Scale, Pan X/Y, Rotate | **HAVE** | `normalizeTransform` + live CSS + canvas export + `2.5D Rig` (`A..F × T1..T7`) |
| Flip Horizontal / Vertical (Mirror) | **HAVE** (was BUILDING) | `flipH`, `flipV` live & export canvas |
| Clip Opacity (`0–100%`) | **HAVE** (was BUILDING) | Live CSS + `ctx2d.globalAlpha` export + EDL |
| Blend Modes (`Normal`, `Multiply`, `Screen`, `Overlay`, `Soft Light`, `Hard Light`, `Darken`, `Lighten`, `Difference`) | **HAVE** (was BUILDING) | Live `mix-blend-mode` + `ctx2d.globalCompositeOperation` |
| Shape Masks (`Circle`, `Rounded`, `Split Left`, `Split Right`, `Cinematic 21:9`) + Feather | **HAVE** (was BUILDING) | Pure CSS `clip-path` + SVG/canvas feathering |
| Aspect ratio framing (`Orig`, `9:16`, `1:1`, `16:9`) | **HAVE** | `edAspectBtn` |
| Safe zone / Rule of thirds / Eye-line (`34%`) guides | **HAVE** | `edGuideSafeBtn`, `edGuideGridBtn`, `edGuideCapsBtn` |
| Video Blur (`0–20 px`) | **HAVE** (was BUILDING) | Live blur filter slider for depth/background treatments |
| Chroma Key (Greenscreen) | **FUTURE** | WebGL2 fragment shader pass in `color-grade-gl.js` |
| AI Smart Cutout / Background Removal | **OUT / PIPELINE** | Too heavy in real-time browser; run offline via Python `rembg`/ONNX when needed |
| Custom Pen / Brush masks | **FUTURE** | Interactive SVG path editor |
| Motion tracking (face/object callouts) | **PIPELINE** | OpenCV / MediaPipe offline pass |
| Video stabilization | **PIPELINE** | FFmpeg `vidstabdetect` / `vidstabtransform` |
| Deflicker / Auto-relight / Super-resolution upscale | **OUT** | GPU/cloud ML required (`$0` / no discrete GPU) |
| B-Roll / Picture-in-Picture (PiP) overlay tracks | **PIPELINE / FUTURE** | Local `s4_compose.py` / HyperFrames handles RGBA overlays; browser previews `T1` inserts |

## 4. Transitions, Effects & Filters
| CapCut Feature | Status | SOUNDFIT Implementation / Gap Note |
|---|---|---|
| Transition In / Out (`Fade Black`, `Fade White`, `Cross Dissolve`, `Zoom In/Out`, `Slide L/R`, `Wipe Left`, `Flash`) + Duration | **HAVE** (was BUILDING) | `capcut-features.js` `evalTransitionAt` live preview + export + EDL |
| Glitch / RGB / Kinetic animations | **HAVE (Captions)** | 40+ caption animations in `catalog.json` + HyperFrames `shader-transitions` |
| Film grain & optical vignette | **HAVE** | `color-grade-gl.js` + `s2c_grade.py` + `lib_print_grade.py` |
| Halftone & documentary print bleed | **PIPELINE** | `pipeline/lib_print_grade.py` |
| AR stickers / 3D body effects / trending cloud FX store | **OUT** | Proprietary cloud asset catalog |

## 5. Color Grading & Video Scopes
| CapCut Feature | Status | SOUNDFIT Implementation / Gap Note |
|---|---|---|
| Brightness, Contrast, Saturation, Sepia/Warm | **HAVE** | `normalizeGrade` v2 (CSS fallback + WebGL2) |
| Exposure, Temp, Tint, Shadows, Highlights, Vibrance | **HAVE** | `color-grade-gl.js` GLSL ES 3.00 single pass |
| Lift / Gamma / Gain 3-way color wheels | **HAVE** | `color-grade-gl.js` + `s2c_grade.py` `colorbalance` |
| Tone curves (Monotone Fritsch-Carlson spline) | **HAVE** | `256×1` 1D LUT texture + curve presets + `s2c_grade.py` |
| `.cube` 3D LUT import & mix (`N <= 65`, tetrahedral) | **HAVE** | IndexedDB `luts` store (`ED_MEDIA_DB` v3) + `s2c_grade.py` `lut3d` |
| 7 house looks (`Clean`, `Punch`, `Cinema`, `Teal Film`, `Neutral`, `Vusi Studio`, `Doc Print`) | **HAVE** | Shared presets between browser & `s2c_grade.py` |
| Real-time Video Scopes (`Waveform`, `RGB Parade`, `Vectorscope 123° skin line`, `Histogram`, `p1/p99`) | **HAVE** | `video-scopes.js` (`<= 160×284`, `<= 12 fps`, `0%` CPU collapsed) |
| HSL per-color sliders (8-channel hue/sat/lum) | **FUTURE** | Add 8-band selective HSL block inside `color-grade-gl.js` |
| Auto-Adjust (1-click exposure/WB balance) | **FUTURE** | Derive from `video-scopes.js` `p1`/`p99` & mean RGB |
| Color Match (reference frame matching) | **FUTURE** | Match luminance/color stats from a reference shot |
| Color keyframes | **FUTURE** | Keyframe `videoGrade` snapshots across segments |

## 6. Text, Captions & Graphics
| CapCut Feature | Status | SOUNDFIT Implementation / Gap Note |
|---|---|---|
| Auto-Captions (synchronized word-level) | **PIPELINE / HAVE** | `pipeline/s2_transcribe.py` → `words.json` → `#tlWordRuler` + `#edLiveCaption` |
| Caption style presets (`Bold CapCut`, `Hormozi Pop`, `Editorial Serif`, `Neon Outline`, `Minimal Pill`, `Box Highlight`) | **HAVE** (was BUILDING) | Live styling directly on `#edLiveCaption` + `capStyle` in EDL |
| Caption vertical position (`captionBandY` `20%–85%`) | **HAVE** (was BUILDING) | Live slider updating caption band + preview |
| Emphasis word highlighting | **HAVE** | `--cap-em` highlight driven by `plan.json` `emphasis_word` |
| 40+ kinetic text animations | **HAVE** | `catalog.json` + Caption Trainer preview |
| Text-behind-subject / 3D extruded titles | **PIPELINE** | Handled by HyperFrames / `s4_compose.py` RGBA matte layers |
| Auto-translated subtitles / multilingual captions | **PIPELINE** | Whisper / agent translation pass |
| Template marketplace | **OUT** | Proprietary social template ecosystem |

## 7. Audio Editing, Voice DSP & Sound Design
| CapCut Feature | Status | SOUNDFIT Implementation / Gap Note |
|---|---|---|
| Multi-layer SFX & Music tracks + gain (`-24..+6 dB`) | **HAVE** | `timeline.js` + custom music drag-and-drop |
| Fade In / Fade Out (`0..5000 ms`) | **HAVE** | `timeline.js` + `s6_master.py` `afade` |
| Fade curve shape (`Linear`, `Log`, `S-Curve`) | **HAVE** (was BUILDING) | `fadeCurve` metadata + live envelope selector |
| Volume keyframes (`+◇`) | **HAVE** | `timeline.js` + `s6_master.py` piecewise-linear `volume=...:eval=frame` |
| 9 Voice FX presets (`Clean`, `Harmonious`, `Bass`, `Loud`, `Whisper`, `Distorted`, `Deep`, `Radio`, `Echo`) | **HAVE** | Web Audio DSP + FFmpeg `asoftclip` parity |
| Pitch Shift / Detune (`-12..+12` semitones) | **HAVE** (was BUILDING) | `detune` control + `pitchShift` metadata |
| HPF + 4-band Parametric EQ + live SVG curve | **HAVE** | `voice-dsp.js` + `s6_master.py` `equalizer` |
| Noise Reduction (RNNoise WASM + FFT) | **HAVE (partial WASM)** | `vendor/rnnoise.wasm` (`112 KB`) + soft gate fallback + `s6_master.py` `afftdn` |
| Split-band De-Esser | **HAVE** | `voice-dsp-worklet.js` + `s6_master.py` `deesser` |
| 3-band LR4 Multiband Compressor | **HAVE** | `voice-dsp-worklet.js` + `s6_master.py` `acrossover=order=4th` |
| Room Reverb IRs (`Studio Booth`, `Warm Room`, `Cinematic Hall`) | **HAVE** | Procedural stereo `ConvolverNode` IRs (`0 B` disk) |
| Broadcast Loudness Normalization (`-16.0 LUFS / -1.5 dBTP`) | **HAVE** | 4× oversampled limiter + BS.1770-4 meter + 6-pass `s6_master.py` closed loop |
| Voice-vs-SFX RMS Delta Meter (`-9..-4 dB` green band) | **HAVE** | `evaluateDeltaBadge` in `voice-dsp.js` |
| Auto-Ducking (music dips automatically under voice) | **HAVE** (was BUILDING) | `ducking` toggle/depth wired against `WORDS` speech intervals + EDL export |
| Isolated SFX curation (`341` house + unlimited named batches) | **HAVE** | `selectionScreen` + `ED_MEDIA_DB` v3 (`Rensei — Most Used · 45` live) |
| Beat detection (auto music beat markers) | **FUTURE** | Zero-dep onset energy peak detector over decoded `AudioBuffer` |
| AI Vocal Isolation (stem separation) | **OUT** | Demucs/MDX needs GPU & 80–300 MB models |
| Text-to-Speech / AI Voice cloning | **OUT** | Paid APIs / large TTS models violate `$0` / tight disk |
| Copyright music checker | **OUT** | Proprietary Rights database |

## 8. AI Automation, Multi-Agent Swarm & Workspace
| CapCut Feature | Status | SOUNDFIT Implementation / Gap Note |
|---|---|---|
| On-demand specialist Swarm (`0–10` agents, NOT forced to 10) | **HAVE / BUILDING** | Header pill shows `Idle` / exact active count (`1–10`) + human override locks |
| Programmatic Agent API (`window.SFX_AGENT_API`) | **HAVE** | `soundfit-agent-api/v1` atomic undoable lock-aware ops |
| 6-rule QA Lint (`ONSET_LOCK_DRIFT`, `NO_WHOOSH_ON_TEXT`, etc.) | **HAVE** | `pipeline-bridge.js` live lint panel |
| Single-canvas 300-frame QA contact sheet | **HAVE** | `edBuildSheetBtn` (`0 B` disk) |
| Keyboard shortcuts cheatsheet (`?`) | **HAVE** (was BUILDING) | Accessible modal listing every shortcut |
| Unified header + single transport + light neutral stage | **HAVE** (was BUILDING) | Fixes duplicate Play button, stacked top bars, and floating Swarm overlap |
| Mobile bottom-tab drawer nav (`390×844`) | **HAVE** (was BUILDING) | `Stage | Audio | Tools | FX | Swarm` tabs instead of giant vertical scroll |
| Script-to-Video / AI B-roll / Generative Video (Dreamina) | **PIPELINE / OUT** | Orchestrated externally by agents + HyperFrames; zero cloud spend by default |
| Smart Search (visual/face/object search in bin) | **OUT** | Requires vision embeddings index |
| Cloud team sync & version locking | **FUTURE** | Local draft `server/migrations/0003_projects.sql` ready for D1 deploy |

## 9. Export & Delivery
| CapCut Feature | Status | SOUNDFIT Implementation / Gap Note |
|---|---|---|
| WebM Draft Export (`VP9/VP8 + Opus`) | **HAVE** | `video-editor.js` `exportWebM` |
| Lossless `plan.json` Round-Trip Export | **HAVE** | `pipeline-bridge.js` preserves paths, fades, keyframes, grade, DSP |
| `.edl.json` (`soundfit-video-edl/v1`) + `.mix-summary.md` | **HAVE** | Ready for FFmpeg & AI agents (now adds transitions, blend, mask, speedCurve, ducking, markers, capStyle) |
| Authoritative H.264 MP4 (`-crf 18`, 30fps, `-16 LUFS / -1.5 dBTP`) | **PIPELINE** | `s2c_grade.py` + `s4_compose.py` + `s6_master.py` + `s7_qc.py` |
| 4K / 8K / 120fps / ProRes / HEVC / HDR export | **OUT** | Browser hardware/licensing wall on Windows `i5-6200U` |
| Direct TikTok / YouTube OAuth publishing | **OUT** | Requires paid/verified developer OAuth apps |
