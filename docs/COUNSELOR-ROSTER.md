# SOUNDFIT Counselor Roster

Active external advisor threads coordinated via `chrome-bridge` (do not overwrite or merge these threads; keep each specialist in its lane).

| Role | Platform / Profile | Account / Tab Hint | URL | Specialty |
|---|---|---|---|---|
| **Architecture & Bug-Hunt Auditor** | Gemini Pro · SyncWorks (`prof_7dd5e9c01baa`) | `Sound Effect Trainer Bug Hunt` | https://gemini.google.com/app/7c76dd72601da2e6 | P0/P1/P2 code audits, perf guards, lock/state integrity, FFmpeg parity |
| **Aslani-Style Motion & Edit Director** | Gemini · SyncWorks (`prof_7dd5e9c01baa`) | `Roteiro Anúncio Curso IA` (active V16 loop) | https://gemini.google.com/app/e792765245e4002a | Aslani pacing, spacious interstitials, 10-frame quartic ease-in-out S-curves, midpoint velocity blur, feathered edges, transition craft |
| **Layout & UX Critique** | ChatGPT · Main (`prof_2795c4d43508`) | `Redesign Critique` | https://chatgpt.com/c/6b31a883-47a8-83e8-91e3-8701f4c6bf6d | Visual hierarchy, calm cockpit density, PC + mobile layout critique |

## Notes
- Consult **Aslani Motion Director (`e792765245e4002a`)** before adding motion curves, camera rigs, transition easing, or SFX-to-motion recipes.
- Consult **Bug-Hunt Auditor (`7c76dd72601da2e6`)** after every major code pass before pushing/deploying.
- Always inspect local files/screenshots directly before accepting any external suggestion.

## Aslani V16 Spec Log (from `e792765245e4002a`, 2026-12-28)
- **Pacing & Cuts:** Enforce 2 spacious interstitials (`>= 1.5s` each, one light warm-cream `#ECEAE3` polarity, one deep burgundy `#380611 → #140206` polarity); continuous drift (`1.00 → 1.035` talking head, `1.00 → 1.06` / `dy -12px` interstitials); max 3 transitions at `durS = 0.33s` (`10f @ 30fps`, never `4–5f` snaps).
- **Audio Density:** 8–9 cues per 10s reel max; `M` soft low-passed whooshes (`3.8 kHz`, `-16 dB`, `2f` before transition midpoint), `U` dry clicks (`5.0 kHz`, `-16 dB`), `I` deep sub hits (`-12.5 to -14 dB`) strictly on climax words, `F` empty or `< -24 dB`; master `-16.0 LUFS / -1.5 dBTP`.
- **Top 5 Missing Primitives Requested:**
  1. `slide-up-card`: Quartic ease-in-out vertical card glide (`8t⁴` / `1 - (-2t+2)⁴/2`, `cubic-bezier(0.76,0,0.24,1)`), `14px` top feather + `44px` leading shadow, outgoing depth push (`scale 1 - 0.035e`, `dy -48e`).
  2. Velocity-coupled 1D directional motion blur (`v(t) = (2t)³` / `(2(1-t))³`, SVG `<feGaussianBlur stdDeviation="0, 12*v">`, GLSL 11-tap loop, FFmpeg `avgblur`).
  3. Behind-subject depth compositor (warmed RVM matte 6 passes + studio cast shadow + light-wrap rim in `pipeline/`).
  4. `aslani-kinetic-mask`: Per-letter baseline-clipped wave reveal (`0.65–0.75f` stagger, volume-preserving `sx = 1/sy`, `A = 0.06–0.075`).
  5. Unified Spatial Canvas Camera Rig (`3000×3400` harmonized canvas, `140px` feather, `easeInOutCubic` pan + `-0.17·sin(uπ)` pull-back arc).

