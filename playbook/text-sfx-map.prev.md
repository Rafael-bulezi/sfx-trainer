# Text to SFX map

Built 2026-10-28 from the 2026-10-28 trainer report: 309 taps, 107 fits, 69 not-for-text, 1:13:39, mean 4.5/10, 25 notes.

One rater. Most animation/sound pairs are n=1, so treat this as documented taste, not a statistical model. Every score keeps its audio path and catalog reference in `text-sfx-map.json`.

Source: `source/report-2026-10-28.md` · sha256 `e70ebefdc48a6e4326b75dbaa61cef99a3757620cbd97c28227378813abbd4e7`

Licence gate: 71 of 71 catalog sounds may be recommended (5 pixabay, 2 cc by, 1 cc0, 63 original synthesis).

24 sounds rated in this report are no longer in the catalog. Their scores appear at the end as retired evidence only; they are excluded from every pick, backup, test and proven pair.

Selection curation: 30 candidates, 4 kept, 26 weeded (source `source/report-2026-10-28-rep-mvs38ybds2setb.json`, updated 2026-10-28). A weeded sound is excluded from every pick, backup, test and proven pair, even if it scored well.

## How to use it

1. Find the animation.
2. Use a **pick** (8+ with IT FITS). If there is none, use a **backup** (7 with IT FITS).
3. Use **test** only when deliberately experimenting. A fit at 4-6 is not a recommendation.
4. Read the notes: several wins are tied to a specific caption.

## Quick pick

| Animation | First call | Second | Avoid | Evidence |
| --- | --- | --- | --- | --- |
| Word-by-word pop | hf-click 9 | - | swoosh-quick 2 | 4 pairs |
| Typewriter | none yet | - | own-key-type 3 | 3 pairs |
| Slam | hf-whoosh 8 | bell-ding 7 | hf-riser 1 | 4 pairs |
| Karaoke sweep | own-pop-round 7 | - | none | 3 pairs |
| Mask slide-up | bell-ding 8 | hf-chime 7 | none | 3 pairs |
| Elastic bounce | hf-click 9 | - | none | 3 pairs |
| Blur in | hf-click 9 | own-tick-metal 8 | swoosh-quick 4 | 3 pairs |
| Split open | bell-ding 8 | own-prime-click 8 | none | 3 pairs |
| Flip down | bubble-pop 7 | own-prime-tick 7 | hf-pop 1 | 7 pairs |
| Tracking in | hf-chime 8 | bell-ding 7 | own-bell-clean 3 | 3 pairs |
| Letter flip | none yet | - | hf-pop 4 | 10 pairs |
| Marker swipe | bell-ding 8 | hf-chime 8 | bubble-pop 4 | 9 pairs |
| Underline draw | none yet | - | hf-whoosh 4 | 3 pairs |
| Stack drop | bell-ding 7 | - | hf-chime 4 | 3 pairs |
| Glitch cut | bell-ding 8 | hf-chime 8 | own-whoosh-dark 2 | 3 pairs |
| Wipe down | bell-ding 8 | own-swoosh-fast 8 | hf-riser 1 | 4 pairs |
| Word rise | own-prime-tick 8 | bubble-pop 7 | own-shutter-cam 3 | 7 pairs |
| Side slide | bell-ding 8 | hf-whoosh 8 | hf-riser 1 | 4 pairs |
| Letter drop | none yet | - | bell-ding 2 | 4 pairs |
| Zoom punch | own-click-mech 7 | - | none | 1 pair |
| Tilt in | bell-ding 7 | own-click-ui 7 | hf-whoosh 2 | 4 pairs |
| Shutter wipe | none yet | - | own-prime-tick 3 | 7 pairs |
| Swing in | own-prime-tick 8 | - | own-shutter-cam 4 | 7 pairs |
| Chroma sweep | none yet | - | none | 1 pair |
| Text scramble | none yet | - | hf-click 3.5 | 3 pairs |
| Neon flicker | none yet | - | own-bubble-pop 2 | 1 pair |
| Gradient sweep | none yet | - | bell-ding 3 | 3 pairs |
| Elastic pop | none yet | - | none | hypothesis |
| Hard shadow drop | none yet | - | none | hypothesis |
| Wave rise | none yet | - | none | hypothesis |
| Marquee scroll | none yet | - | none | retired evidence only |
| RGB glitch | none yet | - | hf-click 3 | 3 pairs |
| Counter roll | none yet | - | none | hypothesis |
| Sticker pop | none yet | - | bell-ding 3 | 4 pairs |

## Rules, re-checked on this report

- **NOT RATED THIS PASS** — Typewriter and letter flip are their own family. A typed texture wins there and collapses on instant reveals.
  sh-text-layers: typewriter 10, letter-flip 9, best instant reveal not rated on this pass. Evidence cites sounds that are no longer shippable.
- **HELD** — Instant mask, tracking, stack and glitch reveals take a click or a hover, not a texture.
  mask-up ks-mouse-click.wav 9 · tracking-in ks-mouse-click.wav 9 · stack-drop ks-mouse-click.wav 9 · glitch sh-hover.wav 10 Evidence cites sounds that are no longer shippable.
- **HELD** — Bounce, word-pop and blur-in are click and pop territory.
  bounce ks-sharp-pop.wav 10 · word-pop ess-message-tone.wav 9 · blur-in hf-click.wav 9 Evidence cites sounds that are no longer shippable.
- **BROKEN** — bell-ding and dz-camera-flash behave like all-rounders: no animation below 7.
  bell-ding.wav: min 1, mean 6.0, 16 pairs · dz-camera-flash.wav: min 2, mean 6.5, 12 pairs Evidence cites sounds that are no longer shippable.
- **HELD** — Risers, whooshes and movement sweeteners do not sit under text.
  13 motion sounds, 10 taps, mean 1.9, 1 fits against the rest at mean 4.7.
- **HELD** — A fit at 4-6 is not a recommendation. Only 7+ with a fit is usable, 8+ is a pick.
  usable pairs (7+ with a fit) 33, mid fits held back (4-6) 1.
- **HELD** — Match the envelope to the rhythm. A textured typing layer and a dry click do not trade places.
  sh-text-layers on typewriter 10 vs hf-click on typewriter 2; hf-click on word-pop 9. Evidence cites sounds that are no longer shippable.
- **HELD** — sp-error is conditional on copy: it wins where the text signals a warning.
  sp-error: 10 pairs, best sp-error.wav 8 on word-pop, 5 fits. Evidence cites sounds that are no longer shippable.

## Animation map

### Word-by-word pop — narrow

4 taps · 1 fit · mean 5.5 · ref `catalog.json#animations/word-pop`

| Tier | Sound | Score | Taps | Why it worked | Audio |
| --- | --- | --- | --- | --- | --- |
| Pick | hf-click | 9 | 1 | no flaw tagged | `assets/sfx/hf-click.wav` |

Test only: own-bubble-pop 6; own-glitch-digital 5 — distracting.

Avoid: swoosh-quick 2 — too slow.

Retired, excluded from picks: ess-message-tone 9; ks-sharp-pop 9; ks-bright-notification 8; sp-error 8; sh-interface-open 7; sh-text-layers 3; hf-glitch-1 1; hf-impact-bass-1 1.

Note: "the drop at the end has a weird mix of another sound, albeit it is low but still kills the vibes" — own-bubble-pop, cap-23 (“STOP DOING THIS EVERY TIME”).

### Typewriter — narrow

3 taps · 0 fits · mean 2.7 · ref `catalog.json#animations/typewriter`

| Tier | Sound | Score | Taps | Why it worked | Audio |
| --- | --- | --- | --- | --- | --- |
| none | - | - | - | No sound reached 7 with a fit | - |

Avoid: own-key-type 3; swoosh-quick 3 — wrong mood; hf-click 2 — too slow.

Retired, excluded from picks: sh-text-layers 10; ess-message-tone 2; ks-bright-notification 2; ks-sharp-pop 2; sh-interface-open 2; ess-cinematic-impact 1; hf-glitch-1 1; hf-impact-bass-1 1; sp-error 1.

Note: "horrible humor" — ess-message-tone, cap-09 (“YOU'RE DOING IT BACKWARDS”).

### Slam — narrow

4 taps · 2 fits · mean 5.3 · ref `catalog.json#animations/slam`

| Tier | Sound | Score | Taps | Why it worked | Audio |
| --- | --- | --- | --- | --- | --- |
| Pick | hf-whoosh | 8 | 1 | matches mood | `assets/sfx/hf-whoosh.wav` |
| Backup | bell-ding | 7 | 1 | no flaw tagged | `assets/sfx/bell-ding.wav` |

Test only: own-pop-tight 5 — too generic, too cartoony.

Avoid: hf-riser 1.

Retired, excluded from picks: ess-camera-shutter 10; ks-mouse-click 9; sh-hover 9; dz-camera-flash 7; sh-digital 2; dz-hard-camera-riser 1; ess-metallic-riser 1.

Note: "this is a riser which does not fit. most text." — ess-metallic-riser, cap-08 (“3 THINGS NOBODY TELLS YOU”).
Note: "good, but might be abit distracting, this sfx is mostly used when presenting like a flashy transition." — dz-camera-flash, cap-09 (“YOU'RE DOING IT BACKWARDS”).

### Karaoke sweep — narrow

3 taps · 1 fit · mean 5.7 · ref `catalog.json#animations/karaoke`

| Tier | Sound | Score | Taps | Why it worked | Audio |
| --- | --- | --- | --- | --- | --- |
| Backup | own-pop-round | 7 | 1 | no flaw tagged | `assets/sfx/own-pop-round.wav` |

No 8+ pick yet. The ceiling is 7/10; use these as backups and keep testing.

Test only: hf-click 5; swoosh-quick 5 — wrong mood.

Retired, excluded from picks: ess-message-tone 7; ks-bright-notification 7; sh-interface-open 7; sp-error 7; hf-impact-bass-1 5; ks-sharp-pop 3; sh-text-layers 2; hf-glitch-1 1.

Note: "there is no feeling of an image a text popping" — ks-sharp-pop, cap-01 (“THIS CHANGED EVERYTHING”).
Note: "abit cartonny and distracting but overall abit good." — own-pop-round, cap-19 (“IT'S NOT THE TOOL”).

### Mask slide-up — narrow

3 taps · 2 fits · mean 6.7 · ref `catalog.json#animations/mask-up`

| Tier | Sound | Score | Taps | Why it worked | Audio |
| --- | --- | --- | --- | --- | --- |
| Pick | bell-ding | 8 | 1 | matches mood | `assets/sfx/bell-ding.wav` |
| Backup | hf-chime | 7 | 1 | clean + short, adds impact | `assets/sfx/hf-chime.wav` |

Test only: own-tap-soft 5 — too generic, wrong mood.

Retired, excluded from picks: ks-mouse-click 9; dz-camera-flash 8; ks-whoosh-velocity 5; sh-hover 5; dz-movement-sweetener 2; ess-mac-typing 1; ess-reverse-crash 1; sp-dark-gravel-hit 1.

Note: "could work on another text really." — sh-hover, cap-03 (“NOBODY TALKS ABOUT THIS”).
Note: "typewriter for instant text, no no." — ess-mac-typing, cap-08 (“3 THINGS NOBODY TELLS YOU”).

### Elastic bounce — narrow

3 taps · 1 fit · mean 7.0 · ref `catalog.json#animations/bounce`

| Tier | Sound | Score | Taps | Why it worked | Audio |
| --- | --- | --- | --- | --- | --- |
| Pick | hf-click | 9 | 1 | clean + short, rewatchable, matches mood | `assets/sfx/hf-click.wav` |

Test only: own-message-tone 6 — too cartoony; swoosh-quick 6.

Retired, excluded from picks: ks-sharp-pop 10; ess-message-tone 8; ks-bright-notification 8; sh-interface-open 8; sp-error 8; sh-text-layers 2; hf-glitch-1 1; hf-impact-bass-1 1.

Note: "if there is like a feeling of a warning or error and we want to put a text that conveys that, this combo might be suitable." — sp-error, cap-08 (“3 THINGS NOBODY TELLS YOU”).

### Blur in — narrow

3 taps · 2 fits · mean 7.0 · ref `catalog.json#animations/blur-in`

| Tier | Sound | Score | Taps | Why it worked | Audio |
| --- | --- | --- | --- | --- | --- |
| Pick | hf-click | 9 | 1 | matches mood | `assets/sfx/hf-click.wav` |
| Pick | own-tick-metal | 8 | 1 | matches mood, adds impact, makes text pop | `assets/sfx/own-tick-metal.wav` |

Avoid: swoosh-quick 4 — distracting.

Retired, excluded from picks: ks-bright-notification 9; sh-interface-open 9; ess-message-tone 8; ks-sharp-pop 8; sp-error 8; hf-impact-bass-1 2; sh-text-layers 2; hf-glitch-1 1.


### Split open — narrow

3 taps · 2 fits · mean 7.0 · ref `catalog.json#animations/split-open`

| Tier | Sound | Score | Taps | Why it worked | Audio |
| --- | --- | --- | --- | --- | --- |
| Pick | bell-ding | 8 | 1 | clean + short | `assets/sfx/bell-ding.wav` |
| Pick | own-prime-click | 8 | 1 | adds impact, matches mood, right timing | `assets/sfx/own-prime-click.wav` |

Test only: hf-chime 5 — too slow.

Retired, excluded from picks: sh-hover 9; dz-camera-flash 8; ks-mouse-click 8; ks-whoosh-velocity 7; ess-mac-typing 2; ess-reverse-crash 2; dz-movement-sweetener 1; sp-dark-gravel-hit 1.

Note: "another riser." — sp-dark-gravel-hit, cap-03 (“NOBODY TALKS ABOUT THIS”).

### Flip down — narrow

7 taps · 2 fits · mean 4.0 · ref `catalog.json#animations/flip-down`

| Tier | Sound | Score | Taps | Why it worked | Audio |
| --- | --- | --- | --- | --- | --- |
| Backup | bubble-pop | 7 | 1 | adds impact | `assets/sfx/bubble-pop.wav` |
| Backup | own-prime-tick | 7 | 1 | no flaw tagged | `assets/sfx/own-prime-tick.wav` |

No 8+ pick yet. The ceiling is 7/10; use these as backups and keep testing.

Test only: own-chime-bright 6 — too cartoony; own-shutter-cam 5.

Avoid: hf-pop 1; own-glitch-static 1 — distracting; own-shimmer-air 1 — too slow.

Retired, excluded from picks: sh-click-short 8; sh-interface-open 3; ks-flipcard 1.5.


### Tracking in — narrow

3 taps · 2 fits · mean 6.0 · ref `catalog.json#animations/tracking-in`

| Tier | Sound | Score | Taps | Why it worked | Audio |
| --- | --- | --- | --- | --- | --- |
| Pick | hf-chime | 8 | 1 | matches mood | `assets/sfx/hf-chime.wav` |
| Backup | bell-ding | 7 | 1 | makes text pop | `assets/sfx/bell-ding.wav` |

Avoid: own-bell-clean 3.

Retired, excluded from picks: ks-mouse-click 9; sh-hover 9; dz-camera-flash 7; sp-dark-gravel-hit 6; ks-whoosh-velocity 5; ess-mac-typing 4; dz-movement-sweetener 2; ess-reverse-crash 1.

Note: "sfx for a riser reallly not for text." — ess-reverse-crash, cap-10 (“THIS TOOK 10 SECONDS”).

### Letter flip — narrow

10 taps · 0 fits · mean 3.4 · ref `catalog.json#animations/letter-flip`

| Tier | Sound | Score | Taps | Why it worked | Audio |
| --- | --- | --- | --- | --- | --- |
| none | - | - | - | No sound reached 7 with a fit | - |

Test only: own-impact-sub 6 — too slow; own-prime-tick 6; bubble-pop 5.

Avoid: hf-pop 4 — too slow; hf-click 3 — too slow; own-chime-bright 3 — too long; swoosh-quick 3 — too long; own-whoosh-air 2; own-glitch-static 1; own-shutter-cam 1.

Retired, excluded from picks: sh-click-short 9; sh-text-layers 9; sh-interface-open 5; sp-error 5; ks-bright-notification 3; ks-sharp-pop 3; ks-flipcard 2; ess-message-tone 1; hf-glitch-1 1; hf-impact-bass-1 1.

Note: "could be just abit slower by the tiniest of bits." — sh-interface-open, cap-10 (“THIS TOOK 10 SECONDS”).

### Marker swipe — narrow

9 taps · 2 fits · mean 3.9 · ref `catalog.json#animations/marker-swipe`

| Tier | Sound | Score | Taps | Why it worked | Audio |
| --- | --- | --- | --- | --- | --- |
| Pick | bell-ding | 8 | 1 | no flaw tagged | `assets/sfx/bell-ding.wav` |
| Pick | hf-chime | 8 | 1 | clean + short, premium feel | `assets/sfx/hf-chime.wav` |

Test only: own-prime-tick 5.

Avoid: bubble-pop 4; own-impact-snap 3 — too harsh, wrong mood, distracting; hf-pop 2 — wrong mood; own-chime-bright 2; own-shutter-cam 2 — distracting, too long, too slow; own-glitch-static 1.

Retired, excluded from picks: sh-click-short 9; dz-camera-flash 7; sh-hover 6; ks-mouse-click 5; ks-whoosh-velocity 5; sh-interface-open 2.5; ess-reverse-crash 2; dz-movement-sweetener 1; ess-mac-typing 1; ks-flipcard 1; sp-dark-gravel-hit 1.

Note: "this is for a cut, risers are poor sfx for text." — ess-reverse-crash, cap-11 (“SAVE THIS ONE”).
Note: "riser again, not fit for text." — sp-dark-gravel-hit, cap-11 (“SAVE THIS ONE”).
Note: "horrible sfx, delete it." — dz-movement-sweetener, cap-01 (“THIS CHANGED EVERYTHING”).

### Underline draw — narrow

3 taps · 0 fits · mean 3.7 · ref `catalog.json#animations/underline-draw`

| Tier | Sound | Score | Taps | Why it worked | Audio |
| --- | --- | --- | --- | --- | --- |
| none | - | - | - | No sound reached 7 with a fit | - |

Test only: bell-ding 6.

Avoid: hf-whoosh 4; hf-riser 1 — distracting, too slow, too loud.

Retired, excluded from picks: ks-confirm-tap 7; ks-mouse-click 6; ess-camera-shutter 4; dz-camera-flash 3; sh-hover 3; dz-hard-camera-riser 1; ess-metallic-riser 1; sh-digital 1.

Note: "risers dont reallt fit." — ess-metallic-riser, cap-22 (“THE FIX TAKES 5 MINUTES”).

### Stack drop — narrow

3 taps · 1 fit · mean 4.7 · ref `catalog.json#animations/stack-drop`

| Tier | Sound | Score | Taps | Why it worked | Audio |
| --- | --- | --- | --- | --- | --- |
| Backup | bell-ding | 7 | 1 | clean + short, premium feel | `assets/sfx/bell-ding.wav` |

No 8+ pick yet. The ceiling is 7/10; use these as backups and keep testing.

Avoid: hf-chime 4 — too slow; own-prime-impact 3.

Retired, excluded from picks: ks-mouse-click 9; dz-camera-flash 8; sh-hover 8; ks-whoosh-velocity 7; dz-movement-sweetener 5; ess-mac-typing 1; ess-reverse-crash 1; sp-dark-gravel-hit 1.

Note: "first half of the sfx was alright but there is alot of distractions really." — dz-movement-sweetener, cap-07 (“HERE'S THE FIX”).
Note: "good sfx for a riser" — sp-dark-gravel-hit, cap-09 (“YOU'RE DOING IT BACKWARDS”).
Note: "again typewriter does not go well with instant text at all." — ess-mac-typing, cap-09 (“YOU'RE DOING IT BACKWARDS”).
Note: "riser on instant text" — ess-reverse-crash, cap-10 (“THIS TOOK 10 SECONDS”).

### Glitch cut — narrow

3 taps · 2 fits · mean 6.0 · ref `catalog.json#animations/glitch`

| Tier | Sound | Score | Taps | Why it worked | Audio |
| --- | --- | --- | --- | --- | --- |
| Pick | bell-ding | 8 | 1 | right loudness | `assets/sfx/bell-ding.wav` |
| Pick | hf-chime | 8 | 1 | clean + short | `assets/sfx/hf-chime.wav` |

Avoid: own-whoosh-dark 2 — too slow, wrong mood, too long.

Retired, excluded from picks: sh-hover 10; ks-mouse-click 9; dz-camera-flash 8; ks-whoosh-velocity 6; sp-dark-gravel-hit 4; dz-movement-sweetener 2; ess-mac-typing 1; ess-reverse-crash 1.

Note: "again another riser" — ess-reverse-crash, cap-02 (“WAIT FOR IT”).
Note: "typewriter for an instant text animation does not match at all." — ess-mac-typing, cap-12 (“THE LAST ONE IS FREE”).
Note: "could fit if it was abit faster, maybe 20% faster" — sp-dark-gravel-hit, cap-12 (“THE LAST ONE IS FREE”).

### Wipe down — strong

4 taps · 3 fits · mean 6.0 · ref `catalog.json#animations/wipe-down`

| Tier | Sound | Score | Taps | Why it worked | Audio |
| --- | --- | --- | --- | --- | --- |
| Pick | bell-ding | 8 | 1 | no flaw tagged | `assets/sfx/bell-ding.wav` |
| Pick | own-swoosh-fast | 8 | 1 | no flaw tagged | `assets/sfx/own-swoosh-fast.wav` |
| Backup | hf-whoosh | 7 | 1 | no flaw tagged | `assets/sfx/hf-whoosh.wav` |

Avoid: hf-riser 1 — too slow.

Retired, excluded from picks: ess-camera-shutter 10; ks-mouse-click 9; sh-hover 7; dz-camera-flash 5; sh-digital 4; dz-hard-camera-riser 1; ess-metallic-riser 1.

Note: "matches, but not really a premium sfx for typography." — bell-ding, cap-07 (“HERE'S THE FIX”).

### Word rise — strong

8 taps · 4 fits · mean 5.6 · ref `catalog.json#animations/word-rise`

| Tier | Sound | Score | Taps | Why it worked | Audio |
| --- | --- | --- | --- | --- | --- |
| Pick | own-prime-tick | 8 | 1 | right loudness, matches mood, clean + short | `assets/sfx/own-prime-tick.wav` |
| Backup | bubble-pop | 7 | 1 | adds impact | `assets/sfx/bubble-pop.wav` |
| Backup | hf-pop | 7 | 1 | no flaw tagged | `assets/sfx/hf-pop.wav` |
| Backup | own-chime-bright | 7 | 1 | no flaw tagged | `assets/sfx/own-chime-bright.wav` |

Test only: own-impact-metal 6 — distracting.

Avoid: own-shutter-cam 3; own-glitch-static 1.

Retired, excluded from picks: sh-click-short 10; sh-interface-open 7; ks-flipcard 1.


### Side slide — narrow

4 taps · 2 fits · mean 5.8 · ref `catalog.json#animations/slide-sides`

| Tier | Sound | Score | Taps | Why it worked | Audio |
| --- | --- | --- | --- | --- | --- |
| Pick | bell-ding | 8 | 1 | no flaw tagged | `assets/sfx/bell-ding.wav` |
| Pick | hf-whoosh | 8 | 1 | no flaw tagged | `assets/sfx/hf-whoosh.wav` |

Test only: own-prime-hit 6 — distracting.

Avoid: hf-riser 1.

Retired, excluded from picks: dz-camera-flash 9; ess-camera-shutter 9; ks-mouse-click 9; sh-hover 9; sh-digital 8; dz-hard-camera-riser 1; ess-metallic-riser 1.


### Letter drop — narrow

4 taps · 0 fits · mean 2.5 · ref `catalog.json#animations/letter-drop`

| Tier | Sound | Score | Taps | Why it worked | Audio |
| --- | --- | --- | --- | --- | --- |
| none | - | - | - | No sound reached 7 with a fit | - |

Test only: hf-whoosh 5 — too slow, distracting.

Avoid: bell-ding 2 — too slow, distracting; own-prime-bell 2 — too long, too slow; hf-riser 1 — too slow.

Retired, excluded from picks: ess-camera-shutter 7; sh-digital 3; dz-camera-flash 2; ks-mouse-click 2; sh-hover 2; dz-hard-camera-riser 1; ess-metallic-riser 1.


### Zoom punch — narrow

1 taps · 1 fit · mean 7.0 · ref `catalog.json#animations/zoom-punch`

| Tier | Sound | Score | Taps | Why it worked | Audio |
| --- | --- | --- | --- | --- | --- |
| Backup | own-click-mech | 7 | 1 | no flaw tagged | `assets/sfx/own-click-mech.wav` |

No 8+ pick yet. The ceiling is 7/10; use these as backups and keep testing.


### Tilt in — narrow

4 taps · 2 fits · mean 4.3 · ref `catalog.json#animations/tilt-in`

| Tier | Sound | Score | Taps | Why it worked | Audio |
| --- | --- | --- | --- | --- | --- |
| Backup | bell-ding | 7 | 1 | no flaw tagged | `assets/sfx/bell-ding.wav` |
| Backup | own-click-ui | 7 | 1 | no flaw tagged | `assets/sfx/own-click-ui.wav` |

No 8+ pick yet. The ceiling is 7/10; use these as backups and keep testing.

Avoid: hf-whoosh 2 — too slow, distracting; hf-riser 1.

Retired, excluded from picks: ess-camera-shutter 10; ks-mouse-click 9; sh-hover 9; sh-digital 8; dz-camera-flash 6; dz-hard-camera-riser 1; ess-metallic-riser 1.

Note: "again the flashy sfx, but fits this animation abit more really." — dz-camera-flash, cap-08 (“3 THINGS NOBODY TELLS YOU”).

### Shutter wipe — narrow

8 taps · 0 fits · mean 2.1 · ref `catalog.json#animations/shutter-wipe`

| Tier | Sound | Score | Taps | Why it worked | Audio |
| --- | --- | --- | --- | --- | --- |
| none | - | - | - | No sound reached 7 with a fit | - |

Avoid: own-prime-tick 3; own-shutter-cam 3; bubble-pop 2; hf-pop 2 — too slow; own-chime-bright 2 — too long, distracting, too loud; own-prime-chime 2 — too harsh, distracting, too long; own-glitch-static 1.

Retired, excluded from picks: sh-click-short 4; ks-flipcard 2; sh-interface-open 1.


### Swing in — narrow

8 taps · 2 fits · mean 4.7 · ref `catalog.json#animations/swing-in`

| Tier | Sound | Score | Taps | Why it worked | Audio |
| --- | --- | --- | --- | --- | --- |
| Pick | own-prime-tick | 8 | 1 | adds impact, matches mood | `assets/sfx/own-prime-tick.wav` |

Test only: hf-pop 6; own-chime-bright 5 — too cartoony; own-sub-drop 5 — too quiet; bubble-pop 4 (fit).

Avoid: own-shutter-cam 4; own-glitch-static 1.

Retired, excluded from picks: sh-click-short 8; ks-flipcard 1; sh-interface-open 1.


### Chroma sweep — narrow

1 taps · 0 fits · mean 6.0 · ref `catalog.json#animations/chroma-sweep`

| Tier | Sound | Score | Taps | Why it worked | Audio |
| --- | --- | --- | --- | --- | --- |
| none | - | - | - | No sound reached 7 with a fit | - |

Test only: own-prime-swipe 6.


### Text scramble — narrow

4 taps · 0 fits · mean 2.2 · ref `catalog.json#animations/text-scramble`

| Tier | Sound | Score | Taps | Why it worked | Audio |
| --- | --- | --- | --- | --- | --- |
| none | - | - | - | No sound reached 7 with a fit | - |

Avoid: hf-click 3.5; hf-chime 2 — too slow; bell-ding 1.

Retired, excluded from picks: ess-camera-shutter 5; ess-message-tone 2; ks-bright-notification 2; ks-mouse-click 2; sh-click-short 2; sp-error 2.


### Neon flicker — narrow

1 taps · 0 fits · mean 2.0 · ref `catalog.json#animations/neon-flicker`

| Tier | Sound | Score | Taps | Why it worked | Audio |
| --- | --- | --- | --- | --- | --- |
| none | - | - | - | No sound reached 7 with a fit | - |

Avoid: own-bubble-pop 2.


### Gradient sweep — narrow

3 taps · 0 fits · mean 3.0 · ref `catalog.json#animations/gradient-sweep`

| Tier | Sound | Score | Taps | Why it worked | Audio |
| --- | --- | --- | --- | --- | --- |
| none | - | - | - | No sound reached 7 with a fit | - |

Avoid: bell-ding 3; hf-chime 3 — wrong mood; hf-click 3.

Retired, excluded from picks: ks-bright-notification 7; ess-camera-shutter 2; ess-message-tone 2; ks-mouse-click 2; sp-error 2; sh-click-short 1.


### Elastic pop — untested

No taps from a shippable sound yet.

### Hard shadow drop — untested

No taps from a shippable sound yet.

### Wave rise — untested

No taps from a shippable sound yet.

### Marquee scroll — untested

No taps from a shippable sound yet.
Retired evidence only: ks-confirm-tap 10.

### RGB glitch — narrow

3 taps · 0 fits · mean 3.3 · ref `catalog.json#animations/glitch-rgb`

| Tier | Sound | Score | Taps | Why it worked | Audio |
| --- | --- | --- | --- | --- | --- |
| none | - | - | - | No sound reached 7 with a fit | - |

Test only: bell-ding 5.

Avoid: hf-click 3; hf-chime 2.

Retired, excluded from picks: ess-camera-shutter 7; ess-message-tone 7; sp-error 6; ks-bright-notification 5; sh-click-short 5; ks-mouse-click 4.5.


### Counter roll — untested

No taps from a shippable sound yet.

### Sticker pop — narrow

4 taps · 0 fits · mean 3.0 · ref `catalog.json#animations/sticker-pop`

| Tier | Sound | Score | Taps | Why it worked | Audio |
| --- | --- | --- | --- | --- | --- |
| none | - | - | - | No sound reached 7 with a fit | - |

Test only: hf-click 6.

Avoid: bell-ding 3; hf-chime 2; own-whoosh-air 1.

Retired, excluded from picks: sh-click-short 9; ess-camera-shutter 8; ks-mouse-click 8; sp-error 7; sh-hover 4; ess-message-tone 2; ks-bright-notification 2.


## Typography

| Style | Taps | Fits | Fit rate | Mean | Verdict |
| --- | --- | --- | --- | --- | --- |
| Heavy caps | 156 | 61 | 39% | 4.6 | usable |
| Editorial serif | 36 | 14 | 39% | 4.5 | usable |
| Monospace | 35 | 11 | 31% | 4.3 | usable |
| Outline | 34 | 14 | 41% | 5.1 | works |
| Poster inverse | 24 | 0 | 0% | 3.1 | weak |
| Condensed caps | 24 | 7 | 29% | 4.6 | weak |

- **Heavy caps** wins with: own-tick-metal 8 (n=1), bubble-pop 7 (n=1), own-prime-tick 7 (n=1).
- **Editorial serif** wins with: own-prime-click 8 (n=1), own-prime-tick 8 (n=1), bubble-pop 7 (n=1).
- **Monospace** wins with: own-click-ui 7 (n=1).
- **Outline** wins with: hf-whoosh 8 (n=1), own-prime-tick 8 (n=1).
- **Condensed caps** wins with: hf-whoosh 8 (n=1).

## Sound roles

### Text-ready core

- **own-prime-click.wav** — 8 mean, 8 max, 1 fits over 1 taps. Glass-and-body UI click with a tiny room tail. Best: split-open 8. `assets/sfx/own-prime-click.wav`
- **own-swoosh-fast.wav** — 8 mean, 8 max, 1 fits over 1 taps. Short band-passed swoosh for quick wipes. Best: wipe-down 8. `assets/sfx/own-swoosh-fast.wav`
- **own-tick-metal.wav** — 8 mean, 8 max, 1 fits over 1 taps. Small metallic tick for counters and numbers. Best: blur-in 8. `assets/sfx/own-tick-metal.wav`
- **own-click-mech.wav** — 7 mean, 7 max, 1 fits over 1 taps. Mechanical two-part click, like a switch press and release. Best: zoom-punch 7. `assets/sfx/own-click-mech.wav`
- **own-click-ui.wav** — 7 mean, 7 max, 1 fits over 1 taps. Dry UI click for chips, toggles and small reveals. Best: tilt-in 7. `assets/sfx/own-click-ui.wav`
- **own-pop-round.wav** — 7 mean, 7 max, 1 fits over 1 taps. Rounded low pop that sits under a whole phrase. Best: karaoke 7. `assets/sfx/own-pop-round.wav`
- **own-prime-tick.wav** — 6.2 mean, 8 max, 3 fits over 7 taps. Precision tick for counters, numbers and fast reveals. Best: word-rise 8, swing-in 8, flip-down 7. Avoid: shutter-wipe 3. `assets/sfx/own-prime-tick.wav`
- **bell-ding.wav** — 6 mean, 8 max, 10 fits over 16 taps. Safe bell accent. Slides, splits, markers and glitch. Best: mask-up 8, split-open 8, marker-swipe 8, glitch 8, wipe-down 8, slide-sides 8, slam 7, tracking-in 7, stack-drop 7, tilt-in 7. Avoid: text-scramble 1, letter-drop 2, gradient-sweep 3, sticker-pop 3. `assets/sfx/bell-ding.wav`
- **hf-whoosh.wav** — 5.7 mean, 8 max, 3 fits over 6 taps. Fast whoosh. Entrance moves, not static text. Best: slam 8, slide-sides 8, wipe-down 7. Avoid: tilt-in 2, underline-draw 4. Pack 7/10. `assets/sfx/hf-whoosh.wav`
- **hf-chime.wav** — 4.9 mean, 8 max, 4 fits over 10 taps. Soft chime. Gentle reveals; can read slow on split and stack. Best: tracking-in 8, marker-swipe 8, glitch 8, mask-up 7. Avoid: text-scramble 2, glitch-rgb 2, sticker-pop 2, gradient-sweep 3. Pack 7/10. `assets/sfx/hf-chime.wav`
- **hf-pop.wav** — 3.7 mean, 7 max, 1 fits over 6 taps. Pop for a text or element popping whole. Best: word-rise 7. Avoid: flip-down 1, marker-swipe 2, shutter-wipe 2, letter-flip 4. Pack 7/10. `assets/sfx/hf-pop.wav`

### Works in some contexts

- **hf-click.wav** — 5.3 mean, 9 max, 3 fits over 11 taps. Dry click. Default for word-pop, bounce and blur-in. Best: word-pop 9, bounce 9, blur-in 9. Avoid: typewriter 2, letter-flip 3, gradient-sweep 3, glitch-rgb 3. `assets/sfx/hf-click.wav`
- **bubble-pop.wav** — 4.8 mean, 7 max, 3 fits over 7 taps. Soft bubble pop. Playful punctuation. Best: flip-down 7, word-rise 7. Avoid: shutter-wipe 2, marker-swipe 4. Pack 8/10. `assets/sfx/bubble-pop.wav`
- **own-chime-bright.wav** — 4.2 mean, 7 max, 1 fits over 6 taps. Bright three-note chime for confirmations. Best: word-rise 7. Avoid: marker-swipe 2, shutter-wipe 2, letter-flip 3. `assets/sfx/own-chime-bright.wav`

### Category watch

- **own-prime-hit.wav** — 6 mean, 6 max, 0 fits over 1 taps. Pitched body, sub and a short ring; the all-purpose text hit. `assets/sfx/own-prime-hit.wav`
- **own-prime-swipe.wav** — 6 mean, 6 max, 0 fits over 1 taps. Fast-text swipe with a smooth spectral arc and stereo width. `assets/sfx/own-prime-swipe.wav`
- **own-glitch-digital.wav** — 5 mean, 5 max, 0 fits over 1 taps. Short digital stutter with bit-crushed gates. `assets/sfx/own-glitch-digital.wav`
- **own-pop-tight.wav** — 5 mean, 5 max, 0 fits over 1 taps. Tight pitched pop for a single word landing on the beat. `assets/sfx/own-pop-tight.wav`
- **own-tap-soft.wav** — 5 mean, 5 max, 0 fits over 1 taps. Soft tap for a quiet UI confirmation. `assets/sfx/own-tap-soft.wav`
- **own-bubble-pop.wav** — 4 mean, 6 max, 0 fits over 2 taps. Rising bubble pop for playful word accents. Avoid: neon-flicker 2. `assets/sfx/own-bubble-pop.wav`
- **own-whoosh-dark.wav** — 2 mean, 2 max, 0 fits over 1 taps. Low, dark whoosh for heavier transitions. Avoid: glitch 2. `assets/sfx/own-whoosh-dark.wav`

### Not for text

These stay in the library for motion and cuts; they are excluded from text recommendations.

- **swoosh-quick.wav** — 3.8 mean, 6 max, 0 fits over 6 taps. Pack keep, but no text fit found. Motion and transitions. Avoid: word-pop 2, typewriter 3, letter-flip 3, blur-in 4. Pack 7/10. `assets/sfx/swoosh-quick.wav`
- **own-shutter-cam.wav** — 3 mean, 5 max, 0 fits over 6 taps. Two-stage camera shutter with motor texture. Avoid: letter-flip 1, marker-swipe 2, word-rise 3, shutter-wipe 3. `assets/sfx/own-shutter-cam.wav`
- **own-whoosh-air.wav** — 1.5 mean, 2 max, 0 fits over 2 taps. Airy mid-length whoosh with a wide stereo tail. Avoid: sticker-pop 1, letter-flip 2. `assets/sfx/own-whoosh-air.wav`
- **hf-riser.wav** — 1 mean, 1 max, 0 fits over 6 taps. Riser. Motion only. Avoid: slam 1, underline-draw 1, wipe-down 1, slide-sides 1. `assets/sfx/hf-riser.wav`
- **own-glitch-static.wav** — 1 mean, 1 max, 0 fits over 7 taps. Dense static glitch for error and cut-away moments. Avoid: flip-down 1, letter-flip 1, marker-swipe 1, word-rise 1. `assets/sfx/own-glitch-static.wav`
- **own-reverse-crash.wav** — no direct taps. Reverse cymbal swell for setting up an impact. `assets/sfx/own-reverse-crash.wav`
- **own-riser-short.wav** — no direct taps. One-second riser for fast cuts and caption flips. `assets/sfx/own-riser-short.wav`
- **own-riser-tension.wav** — no direct taps. Noise-and-tone riser for builds up to a reveal. `assets/sfx/own-riser-tension.wav`
- **own-swell-in.wav** — no direct taps. Reverse-style swell that ends hard on the cut. `assets/sfx/own-swell-in.wav`

### Unrated

- **own-impact-metal.wav** — 6 mean, 6 max, 0 fits over 1 taps. Inharmonic metal hit with a ringing tail. `assets/sfx/own-impact-metal.wav`
- **own-impact-sub.wav** — 6 mean, 6 max, 0 fits over 1 taps. Deep sub impact with a short click transient. `assets/sfx/own-impact-sub.wav`
- **own-message-tone.wav** — 6 mean, 6 max, 0 fits over 1 taps. Two-note message tone, softer than a chime. `assets/sfx/own-message-tone.wav`
- **own-sub-drop.wav** — 5 mean, 5 max, 0 fits over 1 taps. Descending sub for a drop or reveal. `assets/sfx/own-sub-drop.wav`
- **own-bell-clean.wav** — 3 mean, 3 max, 0 fits over 1 taps. Clean struck bell with a short, even decay. Avoid: tracking-in 3. `assets/sfx/own-bell-clean.wav`
- **own-impact-snap.wav** — 3 mean, 3 max, 0 fits over 1 taps. Mid-forward snap for hard cuts and slams. Avoid: marker-swipe 3. `assets/sfx/own-impact-snap.wav`
- **own-key-type.wav** — 3 mean, 3 max, 0 fits over 1 taps. Single mechanical keypress for typing captions. Avoid: typewriter 3. `assets/sfx/own-key-type.wav`
- **own-prime-impact.wav** — 3 mean, 3 max, 0 fits over 1 taps. Sub, body and metal ring; heavier than a pop, still clean. Avoid: stack-drop 3. `assets/sfx/own-prime-impact.wav`
- **own-prime-bell.wav** — 2 mean, 2 max, 0 fits over 1 taps. Struck bell with inharmonic partials and a long smooth tail. Avoid: letter-drop 2. `assets/sfx/own-prime-bell.wav`
- **own-prime-chime.wav** — 2 mean, 2 max, 0 fits over 1 taps. Two-note glass chime for a landing or a reveal. Avoid: shutter-wipe 2. `assets/sfx/own-prime-chime.wav`
- **own-shimmer-air.wav** — 1 mean, 1 max, 0 fits over 1 taps. Slow high shimmer for texture under a line. Avoid: flip-down 1. `assets/sfx/own-shimmer-air.wav`
- **own-click-crisp.wav** — no direct taps. Very short bright click for fast text steps and counters. Weeded on the Selection page. `assets/sfx/own-click-crisp.wav`
- **own-click-wood.wav** — no direct taps. Warm wooden click with a small resonant body; less digital than a UI click. Weeded on the Selection page. `assets/sfx/own-click-wood.wav`
- **own-gear-tick.wav** — no direct taps. Dry ratchet tick for counters, dials and stepped numbers. `assets/sfx/own-gear-tick.wav`
- **own-hit-click.wav** — no direct taps. Click-forward hit with a glass edge; bright and articulate. Weeded on the Selection page. `assets/sfx/own-hit-click.wav`
- **own-hit-dry.wav** — no direct taps. Tight dry hit with no room; sits close and never clouds speech. Weeded on the Selection page. `assets/sfx/own-hit-dry.wav`
- **own-hit-low.wav** — no direct taps. Very low long hit for a final land or a hard cut out. Weeded on the Selection page. `assets/sfx/own-hit-low.wav`
- **own-hit-room.wav** — no direct taps. Mid hit with a real room tail for a bigger, further landing. Weeded on the Selection page. `assets/sfx/own-hit-room.wav`
- **own-hit-tape.wav** — no direct taps. Saturated low hit with tape grit and a short blunt tail. Weeded on the Selection page. `assets/sfx/own-hit-tape.wav`
- **own-key-pair.wav** — no direct taps. Two keyboard thocks with a slight pitch drop, like two fast keystrokes. Weeded on the Selection page. `assets/sfx/own-key-pair.wav`
- **own-key-thock.wav** — no direct taps. Single deep keyboard thock for one typed character. Weeded on the Selection page. `assets/sfx/own-key-thock.wav`
- **own-paper-tap.wav** — no direct taps. Soft papery tap for quiet labels and paper-like cards. Weeded on the Selection page. `assets/sfx/own-paper-tap.wav`
- **own-pop-deep.wav** — no direct taps. Low chesty pop with a short sub; carries weight without booming. Weeded on the Selection page. `assets/sfx/own-pop-deep.wav`
- **own-pop-soft.wav** — no direct taps. Gentle rounded pop with a soft room tail; the polite word accent. Weeded on the Selection page. `assets/sfx/own-pop-soft.wav`
- **own-reveal-flare.wav** — no direct taps. Bright noise flare rising into the frame and stopping clean. Weeded on the Selection page. `assets/sfx/own-reveal-flare.wav`
- **own-reveal-holo.wav** — no direct taps. High shimmering partials for a holographic or glass reveal. Weeded on the Selection page. `assets/sfx/own-reveal-holo.wav`
- **own-reveal-lock.wav** — no direct taps. Mechanical latch and ring for a card that locks into place. Weeded on the Selection page. `assets/sfx/own-reveal-lock.wav`
- **own-reveal-pulse.wav** — no direct taps. Two soft pulses under a warm sweep; a quiet arrival. Weeded on the Selection page. `assets/sfx/own-reveal-pulse.wav`
- **own-reveal-scan.wav** — no direct taps. Five rising blips that read as a scanner locking onto a target. `assets/sfx/own-reveal-scan.wav`
- **own-riser-air.wav** — no direct taps. Pure air riser with no tone; wide and easy to sit under a build. Weeded on the Selection page. `assets/sfx/own-riser-air.wav`
- **own-riser-metal.wav** — no direct taps. Gritty metal riser with saw tones and a rising ring. Weeded on the Selection page. `assets/sfx/own-riser-metal.wav`
- **own-riser-snap.wav** — no direct taps. One-second riser that ends in a hard snap on the cut. Weeded on the Selection page. `assets/sfx/own-riser-snap.wav`
- **own-riser-sub.wav** — no direct taps. Low chesty riser that builds pressure without brightness. Weeded on the Selection page. `assets/sfx/own-riser-sub.wav`
- **own-riser-tape.wav** — no direct taps. Lo-fi tape riser with wow, grit and a filtered top end. Weeded on the Selection page. `assets/sfx/own-riser-tape.wav`
- **own-sweep-dark.wav** — no direct taps. Long low sweep for heavy scene changes and dark transitions. `assets/sfx/own-sweep-dark.wav`
- **own-sweep-mono.wav** — no direct taps. Narrow dry sweep that stays centred under speech. Weeded on the Selection page. `assets/sfx/own-sweep-mono.wav`
- **own-sweep-tape.wav** — no direct taps. Tape-saturated sweep with wow and flutter for a lo-fi connector. Weeded on the Selection page. `assets/sfx/own-sweep-tape.wav`
- **own-swipe-bright.wav** — no direct taps. Fast bright swipe that reads as a quick light streak. Weeded on the Selection page. `assets/sfx/own-swipe-bright.wav`
- **own-swipe-soft.wav** — no direct taps. Soft mid-length swipe for gentle text reveals and small moves. Weeded on the Selection page. `assets/sfx/own-swipe-soft.wav`
- **own-switch-toggle.wav** — no direct taps. Two-stage switch press and release with a small spring ring. Weeded on the Selection page. `assets/sfx/own-switch-toggle.wav`
- **own-tick-glass.wav** — no direct taps. High glass tick with clean inharmonic partials for fine details. `assets/sfx/own-tick-glass.wav`

## Exact pairs proven with a caption

| Animation | Text | Sound | Score | Refs |
| --- | --- | --- | --- | --- |

## Caption notes

### cap-01 — "THIS CHANGED EVERYTHING"

- Karaoke sweep / ks-sharp-pop: "there is no feeling of an image a text popping"
- Marker swipe / dz-movement-sweetener: "horrible sfx, delete it."

### cap-02 — "WAIT FOR IT"

- Glitch cut / ess-reverse-crash: "again another riser"

### cap-03 — "NOBODY TALKS ABOUT THIS"

- Mask slide-up / sh-hover: "could work on another text really."
- Split open / sp-dark-gravel-hit: "another riser."

### cap-07 — "HERE'S THE FIX"

- Stack drop / dz-movement-sweetener: "first half of the sfx was alright but there is alot of distractions really."
- Wipe down / bell-ding: "matches, but not really a premium sfx for typography."

### cap-08 — "3 THINGS NOBODY TELLS YOU"

- Slam / ess-metallic-riser: "this is a riser which does not fit. most text."
- Mask slide-up / ess-mac-typing: "typewriter for instant text, no no."
- Elastic bounce / sp-error: "if there is like a feeling of a warning or error and we want to put a text that conveys that, this combo might be suitable."
- Tilt in / dz-camera-flash: "again the flashy sfx, but fits this animation abit more really."

### cap-09 — "YOU'RE DOING IT BACKWARDS"

- Typewriter / ess-message-tone: "horrible humor"
- Slam / dz-camera-flash: "good, but might be abit distracting, this sfx is mostly used when presenting like a flashy transition."
- Stack drop / sp-dark-gravel-hit: "good sfx for a riser"
- Stack drop / ess-mac-typing: "again typewriter does not go well with instant text at all."

### cap-10 — "THIS TOOK 10 SECONDS"

- Tracking in / ess-reverse-crash: "sfx for a riser reallly not for text."
- Letter flip / sh-interface-open: "could be just abit slower by the tiniest of bits."
- Stack drop / ess-reverse-crash: "riser on instant text"

### cap-11 — "SAVE THIS ONE"

- Marker swipe / ess-reverse-crash: "this is for a cut, risers are poor sfx for text."
- Marker swipe / sp-dark-gravel-hit: "riser again, not fit for text."

### cap-12 — "THE LAST ONE IS FREE"

- Glitch cut / ess-mac-typing: "typewriter for an instant text animation does not match at all."
- Glitch cut / sp-dark-gravel-hit: "could fit if it was abit faster, maybe 20% faster"

### cap-19 — "IT'S NOT THE TOOL"

- Karaoke sweep / own-pop-round: "abit cartonny and distracting but overall abit good."

### cap-22 — "THE FIX TAKES 5 MINUTES"

- Underline draw / ess-metallic-riser: "risers dont reallt fit."

### cap-23 — "STOP DOING THIS EVERY TIME"

- Word-by-word pop / own-bubble-pop: "the drop at the end has a weird mix of another sound, albeit it is low but still kills the vibes"

## Selection curation — heard, then kept or weeded

The user played every candidate. Source: `source/report-2026-10-28-rep-mvs38ybds2setb.json`, updated 2026-10-28.

**Kept (4):** own-gear-tick, own-reveal-scan, own-sweep-dark, own-tick-glass.

**Weeded (26):** these stay on disk and in the catalog for inspiration, but no pick, backup or test may use them.

| Sound | Group | Note |
| --- | --- | --- |
| own-click-crisp | pop | Very short bright click for fast text steps and counters. |
| own-click-wood | pop | Warm wooden click with a small resonant body; less digital than a UI click. |
| own-hit-click | hit | Click-forward hit with a glass edge; bright and articulate. |
| own-hit-dry | hit | Tight dry hit with no room; sits close and never clouds speech. |
| own-hit-low | hit | Very low long hit for a final land or a hard cut out. |
| own-hit-room | hit | Mid hit with a real room tail for a bigger, further landing. |
| own-hit-tape | hit | Saturated low hit with tape grit and a short blunt tail. |
| own-key-pair | mechanical | Two keyboard thocks with a slight pitch drop, like two fast keystrokes. |
| own-key-thock | mechanical | Single deep keyboard thock for one typed character. |
| own-paper-tap | mechanical | Soft papery tap for quiet labels and paper-like cards. |
| own-pop-deep | pop | Low chesty pop with a short sub; carries weight without booming. |
| own-pop-soft | pop | Gentle rounded pop with a soft room tail; the polite word accent. |
| own-reveal-flare | reveal | Bright noise flare rising into the frame and stopping clean. |
| own-reveal-holo | reveal | High shimmering partials for a holographic or glass reveal. |
| own-reveal-lock | reveal | Mechanical latch and ring for a card that locks into place. |
| own-reveal-pulse | reveal | Two soft pulses under a warm sweep; a quiet arrival. |
| own-riser-air | riser | Pure air riser with no tone; wide and easy to sit under a build. |
| own-riser-metal | riser | Gritty metal riser with saw tones and a rising ring. |
| own-riser-snap | riser | One-second riser that ends in a hard snap on the cut. |
| own-riser-sub | riser | Low chesty riser that builds pressure without brightness. |
| own-riser-tape | riser | Lo-fi tape riser with wow, grit and a filtered top end. |
| own-sweep-mono | connector | Narrow dry sweep that stays centred under speech. |
| own-sweep-tape | connector | Tape-saturated sweep with wow and flutter for a lo-fi connector. |
| own-swipe-bright | connector | Fast bright swipe that reads as a quick light streak. |
| own-swipe-soft | connector | Soft mid-length swipe for gentle text reveals and small moves. |
| own-switch-toggle | mechanical | Two-stage switch press and release with a small spring ring. |

## Retired evidence — not shippable

These sounds were rated before they left the catalog. The rows are kept only to show where the rules came from; none of them may be recommended.

| Sound | Best | Taps | Animations |
| --- | --- | --- | --- |
| ess-camera-shutter | 10 | 11 | slam, underline-draw, wipe-down, slide-sides, letter-drop, tilt-in, text-scramble, gradient-sweep, glitch-rgb, sticker-pop |
| ks-confirm-tap | 10 | 2 | underline-draw, marquee-scroll |
| ks-sharp-pop | 10 | 6 | word-pop, typewriter, karaoke, bounce, blur-in, letter-flip |
| sh-click-short | 10 | 10 | flip-down, letter-flip, marker-swipe, word-rise, shutter-wipe, swing-in, text-scramble, gradient-sweep, glitch-rgb, sticker-pop |
| sh-hover | 10 | 13 | slam, mask-up, split-open, tracking-in, marker-swipe, underline-draw, stack-drop, glitch, wipe-down, slide-sides, letter-drop, tilt-in, sticker-pop |
| sh-text-layers | 10 | 6 | word-pop, typewriter, karaoke, bounce, blur-in, letter-flip |
| dz-camera-flash | 9 | 12 | slam, mask-up, split-open, tracking-in, marker-swipe, underline-draw, stack-drop, glitch, wipe-down, slide-sides, letter-drop, tilt-in |
| ess-message-tone | 9 | 10 | word-pop, typewriter, karaoke, bounce, blur-in, letter-flip, text-scramble, gradient-sweep, glitch-rgb, sticker-pop |
| ks-bright-notification | 9 | 10 | word-pop, typewriter, karaoke, bounce, blur-in, letter-flip, text-scramble, gradient-sweep, glitch-rgb, sticker-pop |
| ks-mouse-click | 9 | 17 | slam, mask-up, split-open, tracking-in, marker-swipe, underline-draw, stack-drop, glitch, wipe-down, slide-sides, letter-drop, tilt-in, text-scramble, gradient-sweep, glitch-rgb, sticker-pop |
| sh-interface-open | 9 | 13 | word-pop, typewriter, karaoke, bounce, blur-in, flip-down, letter-flip, marker-swipe, word-rise, shutter-wipe, swing-in |
| sh-digital | 8 | 6 | slam, underline-draw, wipe-down, slide-sides, letter-drop, tilt-in |
| sp-error | 8 | 10 | word-pop, typewriter, karaoke, bounce, blur-in, letter-flip, text-scramble, gradient-sweep, glitch-rgb, sticker-pop |
| ks-whoosh-velocity | 7 | 6 | mask-up, split-open, tracking-in, marker-swipe, stack-drop, glitch |
| sp-dark-gravel-hit | 6 | 6 | mask-up, split-open, tracking-in, marker-swipe, stack-drop, glitch |
| dz-movement-sweetener | 5 | 6 | mask-up, split-open, tracking-in, marker-swipe, stack-drop, glitch |
| hf-impact-bass-1 | 5 | 6 | word-pop, typewriter, karaoke, bounce, blur-in, letter-flip |
| ess-mac-typing | 4 | 6 | mask-up, split-open, tracking-in, marker-swipe, stack-drop, glitch |
| ess-reverse-crash | 2 | 6 | mask-up, split-open, tracking-in, marker-swipe, stack-drop, glitch |
| ks-flipcard | 2 | 7 | flip-down, letter-flip, marker-swipe, word-rise, shutter-wipe, swing-in |
| dz-hard-camera-riser | 1 | 6 | slam, underline-draw, wipe-down, slide-sides, letter-drop, tilt-in |
| ess-cinematic-impact | 1 | 1 | typewriter |
| ess-metallic-riser | 1 | 6 | slam, underline-draw, wipe-down, slide-sides, letter-drop, tilt-in |
| hf-glitch-1 | 1 | 6 | word-pop, typewriter, karaoke, bounce, blur-in, letter-flip |

## Not measured yet

**Animations with zero taps: Elastic pop, Hard shadow drop, Wave rise, Marquee scroll, Counter roll.**

**Sounds with no direct text rating (34 of 71):** `own-riser-tension.wav`, `own-riser-short.wav`, `own-swell-in.wav`, `own-reverse-crash.wav`, `own-pop-soft.wav`, `own-pop-deep.wav`, `own-click-crisp.wav`, `own-click-wood.wav`, `own-tick-glass.wav`, `own-key-thock.wav`, `own-key-pair.wav`, `own-gear-tick.wav`, `own-switch-toggle.wav`, `own-paper-tap.wav`, `own-swipe-soft.wav`, `own-swipe-bright.wav`, `own-sweep-dark.wav`, `own-sweep-tape.wav`, `own-sweep-mono.wav`, `own-reveal-scan.wav`, `own-reveal-lock.wav`, `own-reveal-holo.wav`, `own-reveal-pulse.wav`, `own-reveal-flare.wav`, `own-riser-air.wav`, `own-riser-metal.wav`, `own-riser-tape.wav`, `own-riser-sub.wav`, `own-riser-snap.wav`, `own-hit-dry.wav`, `own-hit-room.wav`, `own-hit-tape.wav`, `own-hit-low.wav`, `own-hit-click.wav`.


## Updating this map

Run `node playbook/refresh.js`: it pulls the newest report, rebuilds this map and both verdicts, gates the output and records `playbook/state.json`. By hand, run `node playbook/build-report-md.js <report.json>` then `node playbook/build-map.js <report.md>`. The build asserts that the rows add up to the header (taps, fits and notes), that every catalog sound carries a shippable licence, that any rated sound missing from the catalog is recorded as retired evidence, and that no weeded candidate is recommended. Curation comes from the report's own `curation` block when present, otherwise from the newest `playbook/source/selection-*.json` export, or `--curation <file>`.

