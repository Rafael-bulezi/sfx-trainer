# Typography verdict

Generated from `source/report-2026-10-28.json` (2026-10-28) by `playbook/build-typography-verdict.js`. Every number is read from the report; nothing here is typed in by hand.

## Bands

| Band | Rule | Meaning |
| --- | --- | --- |
| WORKS | mean 5.0 or higher, at least 10 ratings | Use it by default |
| USABLE | mean 4.0 to 4.9, at least 10 ratings | Use it with restraint |
| WEAK | mean below 4.0, at least 10 ratings | Avoid it for now |
| THIN DATA | fewer than 10 ratings | Not enough evidence yet |
| NO DATA | no ratings | Not rated |

## The verdict

| Style | Verdict | Mean | Ratings | Fits | Not for text | Note |
| --- | --- | --- | --- | --- | --- | --- |
| Outline | **WORKS** | 5.12 | 34 | 14 | 4 | Hollow uppercase letters with a stroke. |
| Heavy caps | **USABLE** | 4.63 | 156 | 61 | 40 | Current look: heavy uppercase display sans. |
| Condensed caps | **USABLE** | 4.58 | 24 | 7 | 6 | Narrow uppercase sans for dense headlines. |
| Editorial serif | **USABLE** | 4.50 | 36 | 14 | 6 | Serif, sentence case, italic emphasis. |
| Monospace | **USABLE** | 4.34 | 35 | 11 | 7 | Monospace uppercase with even spacing. |
| Poster inverse | **WEAK** | 3.13 | 24 | 0 | 6 | Uppercase with the emphasized words knocked out in a solid block. |

## What to use

- **Use by default:** Outline
- **Usable, with restraint:** Heavy caps, Condensed caps, Editorial serif, Monospace
- **Avoid for now:** Poster inverse

## Reference

- Heavy caps — `catalog.json#typographyStyles/caps` · Use it with restraint.
- Editorial serif — `catalog.json#typographyStyles/editorial` · Use it with restraint.
- Monospace — `catalog.json#typographyStyles/mono` · Use it with restraint.
- Outline — `catalog.json#typographyStyles/outline` · Use it by default.
- Poster inverse — `catalog.json#typographyStyles/poster` · Avoid it for now.
- Condensed caps — `catalog.json#typographyStyles/condensed` · Use it with restraint.
