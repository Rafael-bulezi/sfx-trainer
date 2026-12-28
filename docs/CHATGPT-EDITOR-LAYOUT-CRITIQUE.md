# ChatGPT Redesign Critique — SOUNDFIT Video Editor

Source conversation: `https://chatgpt.com/c/6b31a883-47a8-83e8-91e3-8701f4c6bf6d`  
Date: `2026-12-28`  
Mockup image: `soundfit-chatgpt-redesign.png` (`1536×1024`)

## Core Principle
> **The video is the stage. The timeline is the control surface. Everything else is contextual.**

Direction: **Friendly precision** — Duolingo's approachability, CapCut's immediacy, and spatial discipline of a pro editing tool.

## 1. Six Major Problems Diagnosed
1. **Duplicate playback** — two competing transport systems → merge to **one unified transport**.
2. **Excessive chrome** — too many stacked independent bars → **one single application header** (`52–56 px`).
3. **Preview letterboxing** — huge black bars flanking 9:16 footage → warm light neutral stage framing a tall 9:16 preview cleanly.
4. **Split timeline** — `T1`/`V1` feels detached from `WORDS`/SFX lanes → **one integrated multitrack timeline** sharing one ruler, playhead, zoom, and scroll.
5. **Floating Swarm pill** — overlaps the timeline ruler → move to a persistent header indicator (`Swarm 8/10 · 2 need review`) opening a dedicated agent drawer.
6. **Mobile density** — shrunk desktop squeezed into `390×844` → purpose-built mobile layout with bottom navigation & drawer.

Secondary issues:
- **Inspector overload** — `Basic`, `Voice FX`, and `QA Lint` compete simultaneously; make it contextual to the selected object (`Video`, `Voice`, `SFX`, `Music`, `QA`).
- **Overused green** — reserve `#58CC02` for actions and active states, not decorating every panel border.
- **Spatial disconnect** — preview, inspector, and timeline should feel like one cohesive console.

## 2. Proposed Desktop Architecture (`1440×900`)
- **Single Header (`52–56 px`)**: Left (`Back`, `SOUNDFIT`), Center (`Media | Edit | 2.5D Rig | Audio | QA & Deliver`), Right (`Swarm`, `Export`, theme toggle). Remove the separate Inspector header duplication.
- **Upper Workspace (`65–70%` height)**:
  - Preview stage: **~65% width**, warm very-light neutral backdrop, crisp centered `9:16` frame (no giant black letterboxes).
  - Contextual Inspector drawer: **~35% width**, collapsible.
- **One Transport + One Timeline Toolbar**:
  - Single transport row directly under preview: `-1f | PLAY | +1f | timecode | Volume | Fullscreen`.
  - Timeline header holds edit tools only: `Undo | Redo | Split | Snap | Zoom | Fit` (**zero second Play button**).
- **Unified Multitrack Timeline (`30–35%` height)**: `T1 Captions`, `V1 Video`, `WORDS`, `S1 SFX`, `M1 Music`, `A1 Voice` — one ruler, one playhead, one zoom, one scroll.

## 3. Proposed Mobile Architecture (`390×844`)
- Header: `52 px`
- Video preview: `370 px`
- Transport (single bar): `58 px`
- Timeline toolbar: `42 px`
- Unified timeline: `220 px` (horizontal scroll + pinch zoom, compact color track labels)
- Bottom navigation: `72 px` (`Audio`, `FX`, `Inspector`, `Swarm`) opening slide-up bottom drawers instead of squeezing everything simultaneously.

## 4. Recommended 4-Pass Refactor (Zero-Build Vanilla HTML/CSS/JS)
1. **Pass 1 — Structural cleanup**: kill duplicate transport, merge top bars into one header, unify `T1/V1/WORDS/SFX` timeline, move Swarm pill into header.
2. **Pass 2 — Preview workspace**: warm neutral stage around crisp 9:16 frame, collapsible contextual Inspector.
3. **Pass 3 — Contextual controls**: switch Inspector automatically by selected clip/track, tuck advanced DSP into expandable groups.
4. **Pass 4 — Mobile adaptation**: dedicated `390×844` layout + bottom drawer navigation sharing the same app state.

Keep the existing video/WebGL/DSP/timeline engines intact; refactor layout strictly with CSS Grid, Flexbox, and CSS custom properties.
