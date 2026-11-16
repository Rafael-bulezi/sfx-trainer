# Generation prompts for the 26 weeded candidates

The 30 Selection candidates were **not** made by an audio model. They came from
`model/make_owned_sfx.py` — numpy oscillators, filtered noise and hand-written envelopes, no
samples. That method is precise at ticks and noise sweeps (the four kept sounds) and weak at
physical foley (pop, click, key, paper, swipe, hit, riser), which is exactly the set that was
weeded. These prompts exist to re-cut those 26 jobs with a generative model or real recordings.

## Rules for whoever renders them

- Same filename, same job, duration within ±20% of the target so deck timing and the catalogue
  stay valid.
- One event per file. No music, no speech, no long reverb wash, no layered whoosh.
- Dry and close unless the prompt says room. Export 48 kHz mono; the build normalises level.
- Generate 3 variants per prompt, audition on the Selection page, keep the best. Do not touch
  `own-gear-tick`, `own-reveal-scan`, `own-sweep-dark`, `own-tick-glass` — those passed.
- When a generated file replaces a synthesised one, the catalogue `license`, `author` and
  `origin` fields must change to the generator's terms in the same commit; otherwise the
  licence gate reports the wrong provenance.

## Prompts

| File | Target | Prompt |
| --- | --- | --- |
| `own-pop-soft.wav` | 0.22 s | A single soft rounded mouth pop, close-miked, dry with a very short room tail. Gentle and polite, mid pitch, no click and no music. |
| `own-pop-deep.wav` | 0.34 s | One low chesty pop from a small membrane, close-miked, with a short sub thump and almost no tail. Weighty but not booming. |
| `own-click-crisp.wav` | 0.06 s | A very short bright plastic click, one transient, close-miked and completely dry. Like a camera shutter button at high speed, no ring. |
| `own-click-wood.wav` | 0.12 s | A warm wooden click from a light stick on a hollow woodblock, close-miked, small resonant body, dry with a tiny room. Less digital than a UI click. |
| `own-key-thock.wav` | 0.11 s | One deep mechanical keyboard thock from a lubricated switch, close-miked, dry, with a small case resonance. Single keystroke only. |
| `own-key-pair.wav` | 0.26 s | Two quick keyboard thocks, the second slightly lower in pitch, close-miked and dry. Fast typing, no key rattle. |
| `own-switch-toggle.wav` | 0.17 s | A small metal toggle switch flipped twice, press and release, with a tiny spring ring after the second click. Close, dry, mechanical. |
| `own-paper-tap.wav` | 0.15 s | A soft tap on a sheet of paper lying on a table, close-miked, papery and quiet, with no thump. |
| `own-swipe-soft.wav` | 0.50 s | A soft mid-length fabric swipe, hand brushing across cloth, close-miked, smooth rise and fall, no whistle and no tone. |
| `own-swipe-bright.wav` | 0.34 s | A fast bright air swipe, like a light stick cutting through air close to the mic, quick attack, clean stop, no ring. |
| `own-sweep-tape.wav` | 1.15 s | A short tape-saturated sweep, filtered noise rising then falling with wow and flutter, lo-fi and narrow. No music, no tone. |
| `own-sweep-mono.wav` | 0.62 s | A narrow dry noise sweep, mono, centred, quick rise and clean stop. Sits under speech without masking it. |
| `own-reveal-lock.wav` | 0.42 s | A small mechanical latch closing and locking, one solid clack followed by a faint metal ring, close-miked and dry. |
| `own-reveal-holo.wav` | 0.70 s | A high shimmering glassy texture, thin inharmonic partials blooming and fading, airy and quiet, no melody. |
| `own-reveal-pulse.wav` | 0.80 s | Two soft low pulses under a warm noise sweep, close and round, like a device waking up. No beep, no music. |
| `own-reveal-flare.wav` | 0.93 s | A bright noise flare rising into the frame and stopping dead, wide but dry, no pitch and no tail. |
| `own-riser-air.wav` | 1.57 s | A pure air riser, filtered noise sweeping upward for one and a half seconds, wide and smooth, no tone and no music. |
| `own-riser-metal.wav` | 1.99 s | A gritty metal riser, bowed scraped metal rising in pitch and tension for two seconds, raw and close, no music. |
| `own-riser-tape.wav` | 2.05 s | A lo-fi tape riser, saturated noise and hum rising with wow and flutter for two seconds, dull top end, no melody. |
| `own-riser-sub.wav` | 2.17 s | A low sub riser building pressure for two seconds, almost no brightness, smooth swell, no tone change. |
| `own-riser-snap.wav` | 0.97 s | A one-second riser that ends in a hard dry snap on the cut, tension then a single crack, no tail. |
| `own-hit-dry.wav` | 0.50 s | A tight dry impact, a soft mallet on a closed wooden box, close-miked, no room, short decay, sits under speech. |
| `own-hit-room.wav` | 1.10 s | A mid impact in a real room, a heavy object landing on wood, with a natural room tail of about half a second, slightly distant. |
| `own-hit-tape.wav` | 0.90 s | A saturated low impact with tape grit, blunt short tail, close and compressed, no music. |
| `own-hit-low.wav` | 1.50 s | A very low long impact, like a large door closing in a big space, deep body with a long dark tail. |
| `own-hit-click.wav` | 0.36 s | A click-forward impact, hard plastic snapping against glass, bright edge with a short glassy ring, dry. |

## Where to render them

Measured on 2026-10-28, not assumed. Full evidence in `generated/README.md`.

1. **Overchat (works, rate-limited).** The page's widget posts `{prompt, duration}` to
   `https://ai-sound-generator.iskladchikov.workers.dev/`, so the endpoint can be called without a
   browser and without signing in. It answers with a 5.000 s 44.1 kHz stereo WAV (882,078 bytes)
   regardless of the duration asked for. After **11 generations in one hour** it returns
   `HTTP 429` with `retry-after: 3600`; the budget refills hourly. Nothing bounds the total, so a
   long batch just costs wall-clock time. Use `generated/gen_overchat.js` — it reads
   `generated/prompts.json`, skips files already on disk, and sleeps out each 429.
2. **Freesound CC0 (free, no generation).** Best for the physical files — keys, paper, latch,
   toggle, impacts. Real recordings beat any generator at these. Filter licence = CC0, download
   at 48 kHz, trim to the target.
3. **ElevenLabs Sound Effects.** The subscription read on the existing key reports `tier: free`
   with 10,000 characters unused, but `POST /v1/sound-generation` returns 401: the key lacks the
   `sound_generation` permission. Only a new key created in the dashboard fixes that.
4. **Stable Audio Open via its Hugging Face Space.** Currently unusable: the ZeroGPU allowance is
   spent (`180 s requested vs. 170 s left`), resetting 24 h later.

Routes that produce nothing, so do not spend time on them here: **GenSFX**'s GENERATE button is an
affiliate link to `try.elevenlabs.io` — no generation request ever leaves the page; **Adobe
Firefly**'s signed-in free plan reported 0 generations left for the day.

Every prompt above is one generation. Three variants each makes 78 renders; at Overchat's hourly
limit that is roughly seven hours of polling, so render one variant of all 30 first.

## Generator licence check (2026-10-28)

The user asked whether three web generators allow commercial use of their output. What the
sites actually say, read on 2026-10-28:

| service | what its own page claims | what is not stated | usable for the house library? |
|---|---|---|---|
| [Overchat](https://overchat.ai/audio/ai-sound-effect-generator) | landing page advertises commercial use | `/terms` grants no explicit output ownership; it puts responsibility for the prompt on the user | **weak yes** — the claim is marketing copy, not a licence clause |
| [GenSFX](https://gensfx.com/) | landing page advertises commercial use | `/terms` returns **404**; no retrievable terms at all | **no** — an unretrievable terms page is the same problem as the retired creator packs |
| [Adobe Firefly](https://firefly.adobe.com/generate/sound-effects) | "commercially safe"; company states output is safe for commercial use | whether output may be **resold as an asset pack** is asked in Adobe's own community threads and left unanswered; generation is credit-gated ($9.99/2,000, $19.99/4,000) | **conditional** — fine for a reel, unclear for a distributed sound pack |

House rule applied: a site that advertises commercial use but cannot produce terms is the same
category as the 23 retired creator-pack files — inspiration only, never a shippable catalog entry.
So the 26 replacement sounds keep the routes above (Freesound CC0, ElevenLabs free tier, Stable
Audio Open), each of which names the licence at the file level.
