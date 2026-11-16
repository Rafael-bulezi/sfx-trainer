# Why this app edits the way it does

Source: two Antigravity conversations, read 2026-11-17. Short quotes only; the
originals are `c9e684b1-781c-47fd-8a27-fa881f21424f` ("short-style
reverse-engineer", 1,078 steps) and `9c918878-c105-4d5e-8a12-9110d3994082`
("Reviewing Joseph Style Brief", 49 steps).

## The pipeline these two chats describe

The owner does not cut video by hand in Premiere or CapCut. He points an agent at
a reference reel and at a written brief, and the agent measures the reference
frame by frame, writes the measurements down, and rebuilds the edit from code.
In `c9e684b1` the brief is explicit about the standard: design a frame-sampling
protocol that does not miss transitions, text texture or animation, reproduce
the known native cut frames as a self-test, then produce `02_STYLE.md` and
`03_REPLICA.md` where "every number in your report must come from a command you
paste alongside it" and "never claim a measurement or an artifact you did not
produce". When the first replica came back at "maybe 25% replicated", the fix
was more contact sheets and deeper measurement, not a different editor.

`9c918878` is the same idea applied to taste: 219 reference tiles get catalogued
field by field (register, device, composition, light, type behaviour) so a build
can name the exact tile it borrowed structure from, with the rule that the
reference is "structure only - no pixels, brands, logos, copy or subjects".

In both chats the human lives at the two ends: choosing the reference and
writing the brief at the start, and judging the render at the end.

## What that means for this timeline

SOUNDFIT exists because the taste decision - which sound effect belongs under
this caption, this overlay, this motion - is the part the owner does not want to
delegate blindly to the model. He wants to hear pairs, keep score, and hand the
build a report it can read. The strip you are adding is the adjustment surface
on top of that: a human-sized place to nudge a machine-built edit.

So it is a light editor, not a junior NLE:

- No media pool, no project bin, no keyframes, no in/out points, no export queue.
- A few lanes of real clips, from the pack the session produced, arranged in
  time, that the owner can play, trim, move, mute, duplicate and delete.
- Every adjustment is data first. Whatever the strip knows - which clip, where,
  how long, whether it is muted - should be written into state that a build can
  read later, in the same spirit as the report.
- CapCut is worth studying for how a timeline feels in the hand: selection,
  trim handles, a popover next to the clip, snapping, a ruler that stays
  readable. It is not a template to copy, because most of what CapCut carries
  exists to serve manual media wrangling that this pipeline does not have.
