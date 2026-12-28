# Manus Redesign Brief — SOUNDFIT Video & Sound Studio

Attach `manus-current-pc-mobile.png` (side-by-side PC `1366×768` + Mobile `390×844` of our current local build `49c200e`) and paste the prompt below into **Manus** (`manus.im`).

---

## Prompt for Manus

I want a **genuinely stunning, pro-grade redesign** of **SOUNDFIT** (attached: our current PC + Mobile screenshots side by side). Honest feedback: our current UI looks too boxy, flat, bright-Duolingo-card-heavy, and cramped on the right side (clipping buttons in the Inspector and leaving awkward empty space in the timeline). An earlier ChatGPT redesign looked prettier but threw away half of our core differentiators—so please do **better than both**.

### What SOUNDFIT actually is
An **AI-agent-first CapCut/Aslani-style Video & Sound Cockpit** built for vertical `9:16` reels (`1080×1920 @ 30fps`) with `$0` local Python/FFmpeg mastering. It is NOT a generic template toy—it is a precision studio where a human editor AND an **on-demand AI Swarm (0 to 10 specialist agents, NOT forced to 10 — idle by default, showing `Idle` or exact `N active` count)** collaborate with live semantic cursors and human override locks.

### Non-negotiable features that MUST appear clearly (never delete these!)
1. **Single clean top bar (`~48–52px`)**: Back/Home, brand mark, 5 workspace mode tabs (`Media | Edit | 2.5D Rig | Audio | QA & Deliver`), active clip picker (`Podcast connections overlay`), **on-demand Swarm pill (`Swarm · Idle` / `Swarm · 2 active` — NOT always 10!)**, `?` shortcuts button, `Export`, Theme toggle (Dark / Light).
2. **Left Audio & SFX Rail** (collapsible, expandable to 2-col): Tabs (`SFX | Music | ★ Favs`), search, category pills (`All | Own | Reels | Pop | Click | Whoosh | Riser | Impact...`), isolated named batch selector (e.g. `House · 341` vs `Rensei — Most Used · 45`), dense 1-column scannable rows with play/duration/star/`+`.
3. **Center `9:16` Preview Stage**: Unobstructed rounded `9:16` video with crisp contrast against the stage backdrop, subtle guides bar (`Safe | Grid | Caps | Orig | Dock | Insp`) placed neatly OUTSIDE the video frame, subtle live transition pill (`In: fade-black 0.40s` when paused at `t=0`), **ONE** clean transport bar below (`-1f | +1f | Play | 00:00.00 / 00:07.00 | Audio + Volume | Fullscreen`).
4. **Right Pro Inspector** (zero clipped buttons!): Tabs (`Basic | Voice FX | QA Lint`), `Expand Pro` button, crisp unclipped slider/grid density showing:
   - Basic clip/segment controls (`Volume`, `Mute`, `In | Out | Split | Del | Reset`, `Speed` + curve mini-graph, `Transform`, `Color Grade` + `.cube LUT` + `Lift/Gamma/Gain` + `12fps Scopes` entry, plus clean collapsible `Compositing & Mask`, `Transitions`, `Caption Style`, `Audio Polish / Auto-Duck`, `Markers & Freeze`).
   - Audio/Voice FX view (`9 Voice FX tiles`, `4-band EQ curve`, `-16.0 LUFS / -1.5 dBTP` meter + `Voice vs SFX delta pill`).
   - QA Lint view (`6-rule checklist` + `300-frame contact sheet`).
5. **Rich Multi-Track Bottom Timeline Dock**:
   - `T1` Captions/Inserts track
   - `V1` Video filmstrip track with amber Beat Marker pins
   - `WORDS` ruler (word-level transcript pills for onset-locking SFX!)
   - 4 role-coded SFX/Music lanes (`M` Movement, `F` Foley, `I` Impact, `U` UI/Music) showing crisp waveforms and clip pills—and **no duplicate Play button**!
   - When Swarm is active (optional, shown cleanly e.g. 2–3 subtle agent cursors working, NOT cluttering the screen with 10 noisy cursors unless summoned!).
6. **Mobile (`390×844`)**: Clean single compact header, huge unobstructed `9:16` preview, single transport, `T1`/`V1`/`Track 1` scrollable dock, and fixed bottom navigation tabs (`Stage | Audio | Tools | FX | Swarm`) with zero vertical form-scroll bloat.

### Aesthetic direction
- Aim for **CapCut Pro / DaVinci Resolve / Linear / Arc Studio** polish—**refined dark studio slate** (with high-contrast typography, subtle hairlines instead of chunky green-bordered comic boxes, restrained emerald/lime `#58CC02` accent ONLY for primary CTA/active playhead/onset locks, crisp amber `#F59E0B` for markers, muted slate `#14171A` / `#1B1F24` surfaces). Also include a small note on how the Light Mode polarity maps cleanly onto the same tokens.

### Deliverables requested
1. **ONE high-resolution dual-panel image** (`16:9` or `3:2`): **large PC editor panel** on the left (~78% width) + **smaller `390×844` mobile panel** on the right (~22% width), showing the REAL populated state (video frame, populated SFX rows, waveforms across `M/F/I/U`, `WORDS` ruler, EQ/LUFS peek or crisp unclipped Inspector, `Swarm · 2 active` subtle indicator with 2 clean specialist cursors so it feels alive without forcing 10!).
2. **Concrete CSS token & layout spec** (exact panel widths, row heights, spacing, font scale, color tokens, and the top 5 flaws you removed from our current UI).
