# SOUNDFIT — Manus Pro-Grade Redesign Spec (from `K0TvL7l6koXoaEhLY9mBUg`)

Source image: `docs/soundfit-manus-redesign.png` (`2560×1440`, PC `~78%` left + Mobile `390×844` `~22%` right).
Direction: **CapCut Pro / DaVinci Resolve / Linear dark studio slate.** Zero features dropped. Swarm is on-demand (`0–10`, idle by default; mockup shows `Swarm · 2 active`).

## 1. CSS Tokens (drop-in)
```css
:root {
  --bg: #111418;
  --panel: #181C22;
  --panel-2: #14171C;
  --panel-3: #1E232B;
  --hairline: #262B33;
  --hairline-soft: #20252D;

  --tx1: #E6EAF0;
  --tx2: #9AA3B2;
  --tx3: #6B7484;

  --cta: #58CC02;
  --cta-dim: #3A8A02;
  --cta-tint: rgba(88, 204, 2, .14);

  --marker: #F59E0B;
  --danger: #E5484D;
  --wave: #3DD68C;
  --wave-dim: #4A5568;

  --font: Inter, system-ui, -apple-system, "Segoe UI", sans-serif;
  --fs-ui: 12.5px; --fs-sm: 11px; --fs-h: 13px; --fs-title: 14px;
  --lh: 1.35; --ls: .02em;

  --r: 8px; --r-sm: 6px; --r-pill: 999px;
  --topbar-h: 52px; --transport-h: 48px;
  --row-h: 32px; --row-h-sm: 28px; --track-h: 28px; --tab-h: 44px;
  --focus: 0 0 0 2px var(--bg), 0 0 0 4px var(--cta);
}
```

## 2. Panel Widths & Layout Grid
- **Top bar:** `52px` high, full width, never wraps.
- **Left Audio rail:** `232px` (collapsible to `48px` icon rail), includes `House · 341 | Rensei · 45` isolated batch switcher.
- **Center stage:** `1fr` (`~554px` at `1366`), backdrop `#111418`, guides strip outside frame (`28px` pills), `9:16` frame shadow `0 8px 32px rgba(0,0,0,.45)`.
- **Right Inspector:** `300px` (`min 280`, `max 340`), own scroll, `min-width: 0`, zero clipped buttons (`In | Out | Split | Del | Reset` on 1 line, speed-curve SVG `72px`, scopes `56×56`, collapsible headers `36px`, `EQ / LUFS -16.0 Δ` bar).
- **Timeline dock:** `188px` high (`T1 28 + V1 36 + WORDS 28 + 4×24`), `72px` fixed lane headers, `20px` ruler, `1.5px` `#58CC02` playhead, `#F59E0B` marker diamonds, subtle `14px` Swarm cursors (0 when idle).
- **Mobile `390×844`:** hero full-width stage, compact `44px` transport, `64px` filmstrip+waveform dock, `56px + safe-area` bottom tabs (`Stage | Audio | Tools | FX | Swarm`).

## 3. Top 5 Visual Flaws Removed
1. Bright Duolingo cards → dark slate studio with restrained `#58CC02` accent discipline.
2. Right Inspector clipped at `1366` → fixed `232px | 1fr | 300px` grid + `min-width: 0` + independent scroll.
3. Guides crowding video → guides outside `9:16` frame on dark backdrop; only subtle `In: fade-black 0.40s` pill inside.
4. Empty boxy timeline + duplicate Play → populated semantic dock (`T1`/`V1`/`WORDS`/`M-F-I-U`), single transport.
5. Starved mobile stage → hero stage + compact transport + 5-tab bottom bar.
