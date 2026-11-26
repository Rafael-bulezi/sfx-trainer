# Why this app edits the way it does

Primary source: Antigravity conversation `50758fe8-d9c9-4931-acf5-169d25c1c0f6` (`three-things-cobalt-2026-10-28` R5/R6 rebuild & `/learn` proposal, verified against workspace scripts and outputs 2026-11-17). Earlier context notes also drew from `c9e684b1-781c-47fd-8a27-fa881f21424f` ("short-style reverse-engineer") and `9c918878-c105-4d5e-8a12-9110d3994082` ("Reviewing Joseph Style Brief").

## The video & SFX pipeline (`50758fe8-d9c9-4931-acf5-169d25c1c0f6`)

The owner does not cut finished reels by hand in Premiere or CapCut. Instead, Python compositing and DSP scripts assemble the `1080x1920 @ 30fps` (`bt709`, `48 kHz` stereo AAC) master from timed word transcripts (`words.json`), raw cut footage (`base_cut.mp4`, e.g. `1,507` frames / `50.23s`), and visual style specs:

1. **30fps RVM Temporal Matte (`r5/bake_rvm_matte.py` -> `r5/cache/rvm_pha.mp4`):** Streams every frame sequentially through `rvm_mobilenetv3_fp32.onnx` at `540x960`, followed by `1.5 px` alpha choke, `2.5 px` feather, and edge blue-spill decontamination so behind-speaker typography cleanly tucks behind hair and hand motion without frozen PNG seams.
2. **3-Plane Stage Compositor (`r6/build_r6_master.py`):** Renders condensed variable display type (`archivo.ttf`), behind-head numerals/headlines (Plane 1, `>= 80%` unobstructed visibility), the RVM speaker cutout (Plane 2), and foreground text/3D frosted glass props (Plane 3) using 3-frame 1D directional motion blur + `easeOutExpo` settles (`19` crisp camera hard cuts + `6` tight `5`-frame transitions), keeping 1–2 overlay zones per beat with zero clinical copy or swatch hex labels.
3. **300-Frame Animation Contact Sheet & Audit (`r6/verify_r6.py`):** Decodes `300` evenly spaced frames (~6 fps) into `contact_sheet_300_r6.jpg` annotated with frame indices, timestamps, and `[role]` SFX tags, alongside quantitative motion/palette metrics (`audit_metrics_r6.json`) and shuffled opaque blind-judge checks.
4. **Real-Foley Onset-Locked Audio Engine (`r6/build_r6_audio.py` -> `r6/sfx_cues_r6.json`):**
   - Strictly real recorded foley (`kenyset`, `harrisonniap`, Freesound `sfx-library/downloads`, and `assets/sfx/`): zero procedural DSP chirps, zero multi-second Mixkit loops, zero cues `> 0.80s`, and `0.00%` `> 4.5 kHz` HF fizz.
   - Each cue is family-filtered (`pop` 130–3500 Hz, `whoosh` 58–2200 Hz with 480 Hz speech pocket carved, `hit` 34–1200 Hz, `riser` 65–2600 Hz), peak-detected on 5 ms RMS windows (`onset_in_clip_s`), and placed so its acoustic transient lands on the visual anchor frame (`start_s = at - onset_in_clip_s`).
   - Recorded schema per cue in `sfx_cues_r6.json`: `idx`, `at`, `role`, `gain_db`, `speed`, `start_s`, `end_s`, `dur_s`, `onset_in_clip_s`, `attack_ms`, `centroid_hz`, `sub_pct`, `hi_pct`, `anchor`, `material`, `source_file`.
   - Master broadcast chain targets `-15.50 LUFS` integrated loudness and `-1.50 dBFS` true peak ceiling (`lookahead_limit`), layering EQ'd dialogue (`-280 Hz` de-mud, `+2.2 kHz` presence, `-6.8 kHz` de-ess) over a low-passed (`<= 380–420 Hz`) voice-ducked sub-bed.

## What that means for SOUNDFIT & this timeline

While the visual render pipeline is automated in Python, sound selection and micro-timing ("where does the acoustic transient feel right against the visual frame?") remain hard for AI agents to judge by numbers alone. SOUNDFIT provides:

- **Taste curation & stage pairing** (Captions, Overlay motion, Full frame motion, Selection) that tells future AI builds which real foley files work vs fail.
- **A light, frame-accurate SFX timeline dock** (`15..2400 px/s`, down to individual `30fps` `1f` frames) scoped only to stage videos (`Overlay motion` and `Full frame motion`) — never shown on Captions or Selection.
- **Direct R6-compatible calibration export (`timelineCalibration` via `getCalibrationData()`):** Manual placement, trimming, and lane gain tweaks export exact `start_s`, `end_s`, `dur_s`, `at`, `onset_in_clip_s`, `gain_db`, `offsetFromBeatSec`, and `30fps` frame indices (`startFrame`, `beatFrame`, `transientFrame`, `offsetFrames`) so agents can learn systematic human timing and level offsets instead of guessing blindly.
- **Not a full NLE:** No media pool, no video compositing tracks, no keyframes, no export render queue. CapCut (`docs/refs/capcut/timeline-mechanics.md`) is studied purely for interaction feel (clip selection, trim handles, popover, cursor-anchored frame zoom, magnetic snapping, readable adaptive ruler).

## Keeping the web app superlight while decoding short videos (`video-stage.js`)

Heavy vision and audio pipelines (`r5/bake_rvm_matte.py`, OCR, object segmentation, ffmpeg scene analysis) stay in local Python scripts where ONNX/OpenCV belong, never bundled into browser WASM or CDN packages. In the browser, `+ Video` (`video-stage.js`) supports two fast, zero-dependency modes:

1. **AI-decoded companion JSON + short video drop:** Drop an `.mp4`/`.webm`/`.mov` together with a `.json` cue manifest (`sfx_cues_r6.json` or `events: [...]`). SOUNDFIT normalizes every anchor, timestamp, and zone directly onto the stage and timeline.
2. **Stand-alone client pixel-delta decoder:** When only a short video is dropped, `decodeVideoStage()` samples frames onto a tiny `72 px`-wide offscreen `<canvas>`, measures frame-to-frame luminance delta (`MAD`) + changed-pixel bounding boxes (`detectEventsFromFrameStats`), detects camera cuts vs. localized UI motion spikes offline in a couple seconds, persists the stage in local `IndexedDB` (`sfx-trainer-videos`), and lets the user refine timing with `+ Beat` at any playhead position.
