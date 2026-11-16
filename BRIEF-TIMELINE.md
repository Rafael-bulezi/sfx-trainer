# Brief: add a sound-effects timeline to SOUNDFIT

Marker: SFXTIME-3c8. You are the design and technical lead. Everything below that
reads like a suggestion is yours to override with a better call; the acceptance
list is the part that has to be true when you finish.

## The product

`C:\Users\rafae\Documents\2-Areas\video edting knowledge\tools\sfx-trainer` is
SOUNDFIT, a sound-effects taste trainer, live at https://sfx-trainer.vercel.app/.
The owner likes this app as it is and does not want it redesigned. What it is
missing is a timeline: he asked for "an SFX timeline below, like a video editing
timeline but more colourful and modern, not like CapCut".

A reference frame for the look is at `docs/refs/timeline-style-reference.png`:
an editor strip with a time ruler, a rounded waveform clip, a playhead and a
transport row. That image is now superseded by
`docs/refs/timeline-cinematic-reference.png`, which is the target: the same
screen at six widths, and the timeline changes density rather than shrinking.
Study all six panels before you design anything.

What that reference actually contains, so there is no ambiguity:

- A timeline header row: undo, redo, a razor (split), an add, a total-duration
  readout, a snap magnet, a zoom-out / zoom slider / zoom-in group, and an
  expand toggle at the far right.
- Three tracks on desktop, each with a lane header holding the track number, an
  eye toggle, a speaker toggle and a small volume slider, and a thin level
  meter at the end of that header.
- Clips are rounded rectangles with a visible waveform inside, a small label
  chip at the left, and one accent colour per track: green, teal-blue, violet.
  Clips overlap across lanes where the arrangement overlaps in time.
- A ruler with a label per second and minor ticks between them, a playhead that
  is a full-height line with a square handle sitting on the ruler, and a
  scrubber on the stage progress bar above it.
- Below the strip, a bottom action row: Hide all, Mute all, Report, and a green
  Play button.
- Density by width: large desktop expanded (three tracks, stacked clips),
  laptop moderate, small laptop compact, tablet a single track, mobile portrait
  a minimal single lane, mobile multiple layers. On the narrow ones the lane
  header collapses to just the number and the transport stays usable.

The reference happens to be dark, but this app has a light theme and a dark
theme and the strip has to look native in both. It follows the theme, it is not
a permanent black band: in light theme it is a cream/white surface with the
app's border and shadow language and green waveform fills; in dark theme it
becomes the charcoal strip in the reference. Same structure, proportions and
density rules in both themes, only the tokens change.

## What the app is today

- One file, `index.html` (~352 kB, ~8.4k lines, inline CSS + JS), plus
  `catalog.js`, `inference.js`, `adaptive.js`, `fit-scores.js`, `overlay.js`,
  `pack.js`. No build step, no framework, no CDN calls. Keep it that way.
- Screens, all `<main class="screen">` siblings, toggled with `.hidden`:
  `#startScreen`, `#trainerScreen` (60 head-to-head sound pairs on a caption /
  overlay / motion stage), `#reportScreen`, `#selectionScreen`, `#mapScreen`,
  `#overlayScreen`.
- `catalog.json` holds 71 sounds under `sounds`, keyed by id. Each entry has
  `path` (`assets/sfx/<name>.wav`), `label`, `kind`, `kindLabel`, `role`,
  `note`, `duration` in seconds, `origin`, `license`, `neighbors` (cosine
  matches), `onsetSec`. There are 72 wav files in `assets/sfx`.
- Audio is WebAudio: `initAudio()` (~line 4335) decodes each clip into a cache,
  `playAudio()` (~5801) plays one, `soundSrc(name)` (~4115) resolves the path.
- State lives in `localStorage['sfx-trainer-v1']` (version 1: `ratings`,
  `board.good/bad`, `bins`, `overlay`, `motion`, `session`, `pack`,
  `curation`, `stars`, `removed`). Theme is `localStorage['sfx-trainer-theme']`
  on `<html data-theme>`. An existing user's saved state must still load.
- Layout: `body { overflow: hidden }` and `.screen { min-height: 100dvh }`, so
  the app never scrolls. A docked bar has to reserve its own space; it must not
  float over the vote buttons.
- Tests: `tests/*.test.js` (node). Run them before you claim anything passes.
- Serve it for browser checks with `python -m http.server 8777` from the repo
  root; it is a plain static site.

## What the timeline has to do

Build a real, working timeline, not a mockup.

1. Docked at the bottom of the trainer screen, and visible on the overlay
   screen too if it fits. Collapsible, so the trainer is never cramped.
2. Clips are real sounds from `catalog.json`, laid out by their real
   durations. No placeholder bars, no invented times.
3. Waveforms are decoded from the actual wav files (WebAudio peaks), drawn as
   the rounded, filled shape in the reference. No faked or random bars.
4. A time ruler with real labels, a playhead that moves during playback, and a
   transport that actually plays the clips in order, audibly, in sync with the
   playhead. Pause stops the sound.
5. Zoom in/out changes pixels-per-second and shifts the scale labels with it.
6. Where the clips come from is your call, but it has to be honest: for
   example the pair currently being judged, the sounds the owner rated good, or
   a small starter arrangement he can rearrange. Dragging clips along the lane
   would be the thing that makes it feel like an editor; if you add it, keep
   the arrangement in localStorage so it survives a reload.
7. Theme-native in both themes from the same tokens the rest of the app uses,
   with SOUNDFIT's green as the accent. Light theme: light surface, light ruler,
   dark lane separators, green waveform. Dark theme: the charcoal strip from
   the reference. Same geometry in both. It should look like it belongs on the
   same page, not pasted in, and switching theme must not require a reload.
8. Two states, and the app reacts to them. Collapsed: a single compact row with
   the ruler, the clips and a play control, hugging the bottom. Expanded: the
   full editor from the reference, with the header row and the lane headers.
   When it expands, the app's bottom action row (Hide all, Mute all, Report,
   Play) hides so the editor gets that space; when it collapses, the action row
   comes back. Do not show both rows at once.
9. Clips are editable in the hand, the way an editor expects. Selected clip:
   a visible selection state. Edge handles: small grip dots on both edges -
   drag to trim, with the waveform redrawing against the trim. An end grip at
   the right edge that expands and de-expands that clip's detail.
10. Selecting a clip opens a small popover anchored next to it, not a modal:
    play from here, duplicate, mute, delete, and whatever trim or fade controls
    fit in a compact menu. Clicking elsewhere or pressing Escape closes it.
    Keep it to the things this app can actually do; no menus full of dead
    commands.
11. Study how CapCut's timeline behaves before you design the interactions:
    selection, trim handles, the popover that appears beside a selected clip,
    snapping, ruler readability, zoom anchoring. Reference screenshots and the
    written mechanics study live in `docs/refs/capcut/` (read
    `timeline-mechanics.md` there first). Borrow the feel, not the feature
    list: this pipeline edits by generating and rendering from code, the
    timeline only adjusts the result. Read `docs/refs/ai-editing-context.md`
    for why, in the owner's own pipeline terms.
12. Whatever the strip knows - which clip sits where, how long, muted or not,
    track order - is written back to state that a build can read later, and it
    survives a reload.
13. Mobile at 390 px: horizontally scrollable lane, usable transport, nothing
    overlapping, density as in the mobile panels of the reference.

## Non-negotiables

- Every number and every waveform on that strip comes from the catalog or the
  decoded audio. Nothing invented.
- Existing screens and the 60-pair session keep working exactly as they do now;
  old saved state still loads.
- Offline-first: no new dependencies, no CDN, no external fonts.
- Nothing is pushed, deployed or published. Local commits only; the owner
  deploys.
- Small, separately committed steps. Runs here die to connection timeouts.

## Acceptance: prove each with a command and its output

1. At 1440x900 and at 390x844, the dock is pinned to the viewport bottom at
   scroll 0 and at the end of the page, and `document.elementFromPoint()` at
   the centre of the main vote buttons still returns that button (not the dock).
2. Clip widths and ruler labels match the clips' real durations; print the
   measured values next to the catalog values.
3. Waveform data is non-zero and derived from the decoded buffer; show the
   peak count and a couple of sampled peak values.
4. Pressing Play produces progress: playhead time advances, audio is scheduled,
   Pause halts both; include the observed timings.
5. Zoom changes the reported pixels-per-second and the visible label range.
6. Browser console: zero errors on every screen.
7. `node --test tests` (or whatever the existing tests need) still passes.
8. A screenshot at desktop and one at 390 px, saved under `docs/refs/`, showing
   the strip in place with real clips.
9. Theme check: screenshot the strip in light and in dark, name the computed
   colours of the strip surface and the waveform in each, and show that
   switching the theme live changes them without a reload.
10. State check: expand the timeline and show that the action row is gone, and
    that collapsing brings it back; report the measured height of the strip in
    both states.
11. Clip check: select a clip, show the popover, use one action from it, trim a
    clip with an edge grip, and use the end grip to expand and collapse it.
    Report the before and after values of whatever state changed.
12. Density check: screenshot the strip at 1440, 1024 and 390 and name which
    reference panel each one matches.

Finish by reporting: files changed, the commands and output behind each
numbered item, where you overrode this brief and why, and what is knowingly not
done.
