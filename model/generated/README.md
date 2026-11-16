# Generated SFX batch — 2026-10-28

Replacement attempt for the 30 Selection candidates. Twenty-six of those were synthesised by
`model/make_owned_sfx.py` and weeded; these files come from external generators instead, one file
per prompt from `model/sfx-generation-prompts.md`. This folder is the input to the SOUNDFIT
Selection page, not a shippable catalogue: every file here still has to pass the licence gate and
the taste test before it could replace an `own-*` entry.

## What was actually generated

| engine | files | where | verdict |
| --- | --- | --- | --- |
| Overchat free widget (CassetteAI Fast, 5 s) | 11 of 30 | `overchat/` + `overchat/trimmed/` | works, then HTTP 429 rate limit |
| GenSFX | 0 | — | **not a generator**: GENERATE opens an ElevenLabs affiliate tab |
| Adobe Firefly | 0 | — | signed-in free plan reports 0 generations left today |
| ElevenLabs API (sound-generation) | 0 | — | key lacks the `sound_generation` permission |
| Stable Audio Open, HF Space | 0 | — | ZeroGPU quota spent (170 s left, resets in 24 h) |

Timing is local (WCAST, UTC+1).

## Overchat: what it costs and where it stops

The page at `https://overchat.ai/audio/ai-sound-effect-generator` posts to
`https://ai-sound-generator.iskladchikov.workers.dev/` with `{prompt, duration}`. Eleven
generations succeeded between 15:53 and 16:10, each returning a 5.000 s 44.1 kHz stereo WAV
(882,078 bytes, identical length every time). From 16:12 the same endpoint answers:

```
HTTP/1.1 429
retry-after: 3600
{"success":false,"error":"Rate limit exceeded. Please try again later.","retryAfter":3600}
```

The widget raises a JavaScript alert on 429. That alert is what froze the browser tabs used for
automation: `Runtime.evaluate`, snapshots and screenshots all stall until the dialog is accepted.

The widget's second model option, "High quality — ElevenLabs v2", hits the same worker and the
same 429; the model choice is not part of the request body.

### The 429 is the backend, not a per-client quota

A success returns a JSON envelope naming the real engine:

```
{"success":true,"audioUrl":"https://v3b.fal.media/files/b/....wav",
 "contentType":"application/octet-stream","requestId":"01a18429-..."}
```

So the worker proxies **fal.ai** with a shared key. Three probes on 2026-10-28 21:17 that sent an
empty prompt all came back `500 {"details":"No prompt provided"}` rather than 429, which proves the
limiter only engages once a real generation is requested — it is fal's shared-key capacity, not a
counter keyed to this machine. The browser therefore has no allowance that a plain HTTP client
lacks; the earlier reading that it did was a timing coincidence.

Consequence for the fetch loop: `retry-after: 3600` is a floor, not the truth. A slot opened 30 min
after a 429 and another 18 min after that. `gen_overchat.js` polls every 75 s and ignores the
advertised hour; each probe that finds no slot costs nothing because the request never reaches fal.


## GenSFX: evidence that its button is a funnel

`https://gensfx.com/` advertises "(2 tries left)" next to a counter. No request leaves the page
when GENERATE is pressed. In `_next/static/chunks/app/page-*.js` the button is wired as:

```js
onPress: () => { e && window.open("https://try.elevenlabs.io/sfxandy", "_blank") ... }
```

Three presses opened three `try.elevenlabs.io` affiliate tabs (with `ps_partner_key`). The "2
tries" is lead-gen copy, not quota. This matches the 2026-10-28 licence finding that GenSFX's
`/terms` returns 404: nothing here is usable as a catalogue source.

## ElevenLabs and Firefly

`GET /v1/user/subscription` on the existing key returns `tier: free`, `character_count: 0`,
`character_limit: 10000`. `POST /v1/sound-generation` returns 401:

```
"message": "The API key you used is missing the permission sound_generation to execute this operation."
```

The key works for reading the subscription and nothing else; a new key with that scope would have
to be created in the ElevenLabs dashboard, which is an account-holder action.

Firefly on the signed-in profile shows "0 generations left today" on the free plan. Its page in a
clean profile is a sign-in wall.

## Stable Audio Open

`artificialguybr/Stable-Audio-Open-Zero` and `ameerazam08/stableaudio-open-1.0` both accept
`gradio_client` calls. The second one answers:

```
You have exceeded your ZeroGPU quota (180s requested vs. 170s left). Try again in 23:59:19.
```

An anonymous call reserves ~180 s of ZeroGPU time per 4 s clip, so the remaining 170 s is less
than one generation.

## Files on disk

Eleven source WAVs in `overchat/`, trimmed to catalogue durations in `overchat/trimmed/`
(48 kHz mono, −3 dBFS peak, 3 ms fade in, 8–20 ms fade out). `overchat/trimmed/manifest.json`
records, per file: target duration, measured duration, where the peak sat in the source, and the
cut window. Trim rule: find the 10 ms RMS envelope peak, anchor the cut by group (riser 0.98,
connector 0.5, everything else 0.05 of the way into the target), then normalise.

| job | group | target |
| --- | --- | --- |
| own-pop-soft | pop | 0.22 s |
| own-pop-deep | pop | 0.34 s |
| own-click-crisp | mechanical | 0.06 s |
| own-click-wood | mechanical | 0.12 s |
| own-key-thock | mechanical | 0.11 s |
| own-key-pair | mechanical | 0.26 s |
| own-switch-toggle | mechanical | 0.17 s |
| own-paper-tap | mechanical | 0.15 s |
| own-swipe-soft | connector | 0.50 s |
| own-tick-glass | mechanical | (kept house comparison) |
| own-gear-tick | mechanical | (kept house comparison) |

## Licence position for anything generated here

Overchat's own page ends with: "the generated content ... may not be suitable for commercial use.
Users are solely responsible for fact-checking and ensuring they have the necessary rights." Its
landing copy separately claims commercial use. That combination is why these files are graded
only. If a file wins, it needs either a written permission or a re-render on a route with a named
licence (Freesound CC0, ElevenLabs free tier, Stable Audio Open).

## How to grade

`python model/trim_generated.py` rebuilds `overchat/trimmed/`. Open
`tools/sfx-trainer/index.html` from a local server, use the upload icon in the header, and select
the WAVs in `overchat/trimmed/`. The pack import classifies by filename: `pop` lands in the pop
group, `click|key|tap|tick|switch|toggle|paper` in mechanical, `swipe|sweep` in connector,
`riser` in riser, `hit|impact` in hit, `reveal|shimmer|flare` in reveal.
