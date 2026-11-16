# CapCut web timeline - mechanics study (read-only)

Studied 2026-11-17 in the owner's Chrome: CapCut web editor, project
"Rafael Bulezi's space", draft 202609201619, 8:56:03 timeline. The owner's
draft was never modified - only selection, deselection and seeking were used.

Screenshots in this folder:

- `01-timeline-overview.png` - the editor with a clip selected: cyan outline
  around the clip, edge grips at both ends, right "Basic" inspector open.
- `02-clip-selected.png` - same moment; the floating action bar (Edit with AI,
  align, split, delete, more) hangs above the preview.
- `02b-trim-handles.png` - 2x crop of the selected clip row. The edge grips are
  thin vertical rounded bars embedded in the selection outline, one per end.
- `03-scrub.png` - after one click on empty timeline canvas: selection cleared,
  inspector closed, playhead moved to 05:14:12, timecode readout updated.

Note: commit 5833101 saved a wrong image under the name
`01-timeline-overview.png` (it was a screenshot of the Antigravity window, not
CapCut). It has been replaced with the real capture. If you cached the old
blob, re-read the folder.

## Mechanics observed live (with evidence above)

1. Select = click a clip. The clip gets an outline, edge grips and the right
   inspector opens. One gesture, everything else follows.
2. A click on empty timeline canvas does two things at once: deselects and
   seeks. There is no separate "deselect" step.
3. Edge grips exist only on the selected clip, thin vertical bars, one per end.
   Dragging them trims; the content is revealed/hidden, never stretched.
4. Clicking the ruler seeks instantly. Timecode readout "current / total"
   (00:00:00 | 08:56:03) sits left of the zoom cluster and updates live.
5. The zoom cluster sits at the right end of the timeline toolbar (slider plus
   fit control); zooming rescales the ruler in px per second. Detail drops at
   narrow widths instead of shrinking type.
6. Each lane's own controls (speaker = mute) hang at the left of the lane, and
   lane height stays compact (~28-34 px); the stack grows by adding lanes.
7. Below the last track sits a "Drag and drop media here" insertion row.
8. The web editor has no right-click clip menu - the browser context menu wins.
   All clip actions live in the outline grips, floating bar and inspector.

## Mechanics reported but NOT exercised here

Reproducing them would require editing the owner's draft, which is off-limits,
so these are stated as standard NLE behaviour, not as verified captures: drag
ghost while moving a clip, magnetic snapping to neighbour edges and playhead,
same-lane neighbour blocking, overlap rules, and the drop indicator between
clips. Treat them as directional, not as pixel evidence.

## What we do NOT copy

Media pool, multi-track video compositing, keyframes, transitions, inspector
panes, right-click menus, the whole NLE machinery. Ours stays the light
adjustment editor: 3 SFX lanes, one clip per sound, select -> popover beside
the clip, trim/fade, expand/collapse, hide-all/mute-all.

The visual target remains `docs/refs/timeline-cinematic-reference.png` (the six
panels). CapCut is studied for interaction mechanics only - the owner's words:
"you are only supposed to understand the mechanics, not copy it, stuff like how
dragging works, but ours would maybe be simpler."
