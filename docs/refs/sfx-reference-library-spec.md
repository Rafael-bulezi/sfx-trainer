# SOUNDFIT AI Reference Library Contract (`sfx-ref-library/v1`)

Built to coordinate SOUNDFIT (`tools/sfx-trainer`) with the video editing pipeline (`50758fe8` — Stage 3b `s3b_ref_select.py`, `lib_refs.py`, `lib_sfx.py`) and the documentary animation pipeline (`c9e684b1` — `documentary video style`).

## Why this replaces the old pairing report

AI agents do not train model weights from a quiz summary; instead, agents select sounds the same way `s3b_ref_select.py` selects visuals: by querying a curated **100+ clip library** of short **7–12 second complete-animation reference edits** (`overlay` and full-frame `motion`), matching element + transition circumstance, and reading human-calibrated onset offsets and dB levels.

## 7–12s Settled Split Rule

Long edits (`> 12s`) must never be split mid-animation. `video-stage.js#findSettledSplitPoints()` searches windows (`7.0s..12.0s` from the previous split) for frames with minimal pixel delta (`MAD`) and settled neighbors (`score = max(curMad, prevMad * 0.85, nextMad * 0.85) + localPeak * 0.35 + |t - target| * 0.35`) so every chunk starts and finishes on complete, settled visuals.

## Canonical `sfx-reference-library.json` Schema

```json
{
  "schemaVersion": "sfx-ref-library/v1",
  "targetLibrarySize": 100,
  "exportedAt": "2026-11-17T22:20:00.000Z",
  "summary": {
    "referenceCount": 3,
    "soundedCues": 12,
    "starredCount": 6,
    "binnedCount": 4
  },
  "favorites": {
    "starred": ["assets/sfx/own-click-ui.wav"]
  },
  "negatives": {
    "binned": { "text": [], "overlay": [], "motion": [] },
    "removed": []
  },
  "references": [
    {
      "id": "podcast-connect",
      "stageKey": "overlay",
      "label": "Podcast connections overlay",
      "category": "overlay",
      "spatialMode": "split-50-50",
      "circumstance": "Talking-head with curved dotted connector from portrait avatar to stacked glass cards",
      "durationSec": 7.0,
      "fps": 30,
      "resolution": "1024x1536",
      "suggestedSplits": [],
      "activeVariant": "A",
      "cues": [
        {
          "eventId": "line-draw",
          "label": "Dotted line draws",
          "motionType": "connector",
          "shape": "tube",
          "zone": [108, 646, 692, 1262],
          "circumstanceNote": "An SVG dotted path drawn from the avatar to the glowing dot over 0.95s.",
          "t": 0.75,
          "settle": 1.7,
          "sound": "swoosh-quick.wav",
          "role": "whoosh",
          "path": "tools/sfx-trainer/assets/sfx/swoosh-quick.wav",
          "onset_in_clip_s": 0.14,
          "start_s": 0.61,
          "offsetFromBeatSec": 0.0,
          "offsetFrames": 0,
          "gain_db": -2.0
        }
      ],
      "variants": []
    }
  ]
}
```
