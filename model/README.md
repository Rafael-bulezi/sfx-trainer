# SFX ↔ caption fit model

Local CLAP (HTSAT-unfused, q8 ONNX) that embeds each SFX and each caption into the same
512-d space. It runs on CPU, offline, and writes `fit-scores.js` next to `index.html`.

## Rebuild after changing captions or sounds

From the trainer folder:

```
python model/fit_clap.py
```

This rewrites `model/fit-scores.js` (loaded by the app) and `model/fit-scores.json`
(same data, for agents). Audio and text embeddings are cached in
`model/embedding_cache.json`; delete that file to force a full recompute.

## Query without opening the app

```
python model/fit_clap.py --text "WAIT FOR IT" --library assets/sfx --top 3
python model/fit_clap.py --text "WAIT FOR IT" --sfx assets/sfx/hf-riser.wav
```

## How to read it

Scores are centered cosine similarity, then z-scored per caption and ranked across the
whole library. Centering matters: raw CLAP similarity has a hubness bias (one sound wins
many captions regardless of fit).

Treat the ranking as a weak prior, not a rule. It is decent at big timbral contrasts
(riser vs. pop vs. impact) and unreliable on short bell/pop transients and abstract
phrases. The app deliberately hides the rank while you rate; the report's MODEL VS YOU
section measures whether the prior ranked your IT FITS taps above your misses, so you can
see whether it is earning its place on your own library.

The agent-facing export (`fit-scores.json`, and the report's Markdown/JSON) should put
your explicit fits first and use the model rank only as a tie-breaker.

## Owned sound pack

`model/make_owned_sfx.py` synthesizes the 26 `own-*.wav` files in `assets/sfx/` from
scratch: oscillators, filtered noise, additive partials and a synthetic convolution
reverb. No recordings, samples or third-party audio are involved, so this set carries
no external rights. Every file is 48 kHz / 16-bit stereo; short transients are
peak-normalised, longer sounds are matched by 100 ms max RMS.

```
python model/make_owned_sfx.py                 # render all, rewrite catalog.json/.js
python model/make_owned_sfx.py --only whoosh   # render a subset for auditioning
python model/make_owned_sfx.py --sheet-only    # rebuild the QC contact sheet
python model/make_owned_sfx.py --export DIR    # copy wavs + docs to DIR
```

`owned-sfx.json` holds the measured duration, peak, RMS, max-100 ms loudness, spectral
centroid, stereo correlation and sha256 of every file. `owned-qc-contact-sheet.png`
shows waveform and log-frequency spectrogram per sound. Run `fit_clap.py` after
rendering so the CLAP ranks and catalog neighbours include the new files. Licence and
provenance: `../OWNED-SFX.md`.

