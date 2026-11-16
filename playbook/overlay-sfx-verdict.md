# Overlay SFX verdict — podcast connections

Built 2026-10-28 by `playbook/build-overlay-verdict.js` from
`catalog.json` v10, the 309-rating report (`playbook/source/report-2026-10-28.json`)
and the 9 timed events of `overlays/podcast-connect`. Reference: 7.0s · 1024x1536 · 30fps,
teardown `analysis/motion-graphics/overlay-reanimation-case.md`.

The ranking is **text evidence, not a gate** — a sound the captions parked stays eligible under motion.
Every fire time below is `event time − measured onset`, so the audible transient lands on the frame.

## The three moments

| Moment | Pick | Evidence | Kind · dur | Onset | Event | Fire |
| --- | --- | --- | --- | --- | --- | --- |
| Circle / avatar bubble | `own-pop-round.wav` | 7.00 · n=1 · fits 1 | punctuation · 0.24s | 0s | 0.25s | 0.250s |
| Dotted line | `own-whoosh-air.wav` | 1.50 · n=2 · fits 0 | transition · 0.775s | 0.08s | 0.75s | 0.670s |
| Client tiles (x3) | `own-prime-tick.wav` | 5.71 · n=7 · fits 3 | punctuation · 0.08s | 0s | 1.70s | 1.700s |

**The circle with the person** — A portrait arrives in a bubble — a rounded 0.24s pop reads as the bubble inflating, and it is owned synthesis.

**The arrow / dotted line** — The draw runs 0.75s to 1.55s; this 0.775s whoosh is audible for almost the whole path and is clean under speech.

**The tiles with client names** — Card tick. 0.08s lands and clears before the next card 0.18s later.

## Shortlists (top 5, same ranking the trainer screen shows)

### The circle with the person · Element pop · 24 eligible

| # | Sound | Mean | n | Fits | Kind | Dur | Onset |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 1 | `own-prime-click.wav` | 8.00 | 1 | 1 | punctuation | 0.11s | 0s |
| 2 | `own-tick-metal.wav` | 8.00 | 1 | 1 | punctuation | 0.16s | 0s |
| 3 | `own-click-ui.wav` | 7.00 | 1 | 1 | punctuation | 0.05s | 0s |
| 4 | `own-click-mech.wav` | 7.00 | 1 | 1 | punctuation | 0.1s | 0s |
| 5 | `own-pop-round.wav` | 7.00 | 1 | 1 | punctuation | 0.24s | 0s |

### The arrow / dotted line · Connector draw · 16 eligible

| # | Sound | Mean | n | Fits | Kind | Dur | Onset |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 1 | `own-swoosh-fast.wav` | 8.00 | 1 | 1 | transition | 0.32s | 0.02s |
| 2 | `own-prime-swipe.wav` | 6.00 | 1 | 0 | transition | 0.419s | 0.025s |
| 3 | `hf-whoosh.wav` | 5.67 | 6 | 3 | transition | 0.575s | 0.09s |
| 4 | `swoosh-quick.wav` | 3.83 | 6 | 0 | transition | 0.75s | 0.16s |
| 5 | `own-whoosh-dark.wav` | 2.00 | 1 | 0 | transition | 0.997s | 0.12s |

### The tiles with client names · Card stack · 37 eligible

| # | Sound | Mean | n | Fits | Kind | Dur | Onset |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 1 | `own-prime-click.wav` | 8.00 | 1 | 1 | punctuation | 0.11s | 0s |
| 2 | `own-tick-metal.wav` | 8.00 | 1 | 1 | punctuation | 0.16s | 0s |
| 3 | `own-click-ui.wav` | 7.00 | 1 | 1 | punctuation | 0.05s | 0s |
| 4 | `own-click-mech.wav` | 7.00 | 1 | 1 | punctuation | 0.1s | 0s |
| 5 | `own-pop-round.wav` | 7.00 | 1 | 1 | punctuation | 0.24s | 0s |

## One sound for the three tiles

Cards land at 1.70s, 1.88s and 2.06s — 0.18s apart. One 0.08s tick carries all three;
three different files would read as three events instead of one stack. The cue sheet
counts distinct sounds, so `own-prime-tick.wav` appears once in `sounds` and three times in `cues`.

## Optional events left open

- `camera-push` (0.00s, under-bed): deliberately unpicked — the overlay lands on the clip, not on a sting.
- `end-dot` (1.55s, accent tick): `own-prime-click.wav` at 1.550s, only if the dot needs to be heard.

## The full graded cue sheet

| Event | t | Pick | Fire | Dur |
| --- | --- | --- | --- | --- |
| camera-push *(optional)* | 0.00s | — | — | — |
| avatar-bubble | 0.25s | `own-pop-round.wav` | 0.250s | 0.24s |
| line-draw | 0.75s | `own-whoosh-air.wav` | 0.670s | 0.775s |
| end-dot *(optional)* | 1.55s | `own-prime-click.wav` | 1.550s | 0.11s |
| card-1 | 1.70s | `own-prime-tick.wav` | 1.700s | 0.08s |
| card-2 | 1.88s | `own-prime-tick.wav` | 1.880s | 0.08s |
| card-3 | 2.06s | `own-prime-tick.wav` | 2.060s | 0.08s |
| build-type | 2.60s | `own-click-mech.wav` | 2.600s | 0.1s |
| better-type | 2.95s | `own-prime-hit.wav` | 2.950s | 0.85s |

Covered: 8 of 9 events · 6 distinct sounds.

## Re-grading

1. Open the trainer → **Open overlay SFX** (`tools/sfx-trainer/index.html`).
2. Click a numbered circle to encase an element (the clip seeks to its settle frame), audition the tiles with
   their play buttons, then drag a tile onto the video — it becomes a small play dot on that element. The
   dot's × clears it; the timeline scrubber and **Play** are the only other controls. A tile's bin control
   opens the bin dialog: tick the modes to ban, or **Remove entirely** to drop the file from every mode and
   add it to the report's delete list.
3. **Report** describes the animation and every sound's element, fire time and length; its **Export →
   Download JSON** carries `overlays.houseCues` in the pipeline schema
   (`id, event, at, role, onset, start, dur, file`).
4. When the picks change here, edit `RECOMMENDED` and rerun:

   `node playbook/build-overlay-verdict.js`

The role map for the mixer is `pipeline/lib_sfx.py` `ROLE_TARGET`
(transition→whoosh, punctuation→click, confirmation→sting, impact→impact, texture→bed).
Gains are the mixer's job; this sheet carries role, not dB.
