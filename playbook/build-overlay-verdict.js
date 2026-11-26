// Grades the podcast-connect overlay's three reference moments from a trainer report.
// Writes playbook/overlay-sfx-verdict.md and playbook/overlay-cues.json (pipeline house-cue array).
// Run from tools/sfx-trainer:  node playbook/build-overlay-verdict.js [report.json]
const fs = require('fs');
const path = require('path');

global.window = global;
require('../overlay.js');

const ROOT = path.join(__dirname, '..');
const catalog = JSON.parse(fs.readFileSync(path.join(ROOT, 'catalog.json'), 'utf8'));
const reportPath = process.argv[2]
  ? path.resolve(process.argv[2])
  : path.join(ROOT, 'playbook', 'source', 'report-2026-10-26.json');
const reportRel = path.relative(ROOT, reportPath).replace(/\\/g, '/');
const report = JSON.parse(fs.readFileSync(reportPath, 'utf8'));
const ratings = report.ratings;
const overlay = catalog.overlays['podcast-connect'];
const OV = global.SFX_OVERLAY;

// Picks are a judgement, the evidence below them is measured. Card 1-3 share one sound
// on purpose: three ticks 0.18s apart must read as one gesture.
const RECOMMENDED = {
  'avatar-bubble': { sound: 'own-pop-round.wav', why: 'A portrait arrives in a bubble — a rounded 0.24s pop reads as the bubble inflating, and it is owned synthesis.' },
  'line-draw': { sound: 'own-whoosh-air.wav', why: 'The draw runs 0.75s to 1.55s; this 0.775s whoosh is audible for almost the whole path and is clean under speech.' },
  'end-dot': { sound: 'own-prime-click.wav', why: 'Optional accent on the glowing dot — a 0.11s glass-and-body click.' },
  'card-1': { sound: 'own-prime-tick.wav', why: 'Card tick. 0.08s lands and clears before the next card 0.18s later.' },
  'card-2': { sound: 'own-prime-tick.wav', why: 'Same tick as card 1 — one gesture, three landings.' },
  'card-3': { sound: 'own-prime-tick.wav', why: 'Same tick as card 1 — one gesture, three landings.' },
  'build-type': { sound: 'own-click-mech.wav', why: 'Mask reveal on "build" — a two-part mechanical click under the slide.' },
  'better-type': { sound: 'own-prime-hit.wav', why: 'The payoff word gets the bigger hit; 0.85s, still inside the 1.0s type-rise window.' }
};

const MOMENTS = [
  { id: 'avatar-bubble', title: 'The circle with the person', short: 'Circle / avatar bubble' },
  { id: 'line-draw', title: 'The arrow / dotted line', short: 'Dotted line' },
  { id: 'card-1', title: 'The tiles with client names', short: 'Client tiles (x3)' }
];

const events = new Map(overlay.events.map(e => [e.id, e]));
const lines = [];
const failures = [];

function rankedFor(event, limit) {
  const res = OV.candidates({ overlay, event, catalog, ratings, limit });
  return res;
}
function evidenceOf(sound) {
  const rows = ratings.filter(r => r.sound === sound);
  const mean = rows.length ? rows.reduce((a, r) => a + r.score, 0) / rows.length : null;
  return { n: rows.length, mean, fits: rows.filter(r => r.verdict === 'fits').length };
}
function fmt(x, d) {
  return Number.isFinite(x) ? x.toFixed(d) : '—';
}

// validate every pick against its window before anything is written
for (const [eventId, pick] of Object.entries(RECOMMENDED)) {
  const ev = events.get(eventId);
  if (!ev) { failures.push('unknown event ' + eventId); continue; }
  const res = rankedFor(ev, 999);
  if (!res.ranked.some(r => r.sound === pick.sound)) {
    failures.push(pick.sound + ' is not eligible for ' + eventId + ' (' + res.motionType.id + ')');
  }
}
if (failures.length) {
  console.error('verdict cannot be built:\n  ' + failures.join('\n  '));
  process.exit(1);
}

const picks = {};
for (const [eventId, pick] of Object.entries(RECOMMENDED)) picks[eventId] = pick.sound;
const sheet = OV.cueSheet(overlay, picks, catalog);

lines.push('# Overlay SFX verdict — podcast connections');
lines.push('');
lines.push('Built ' + new Date().toISOString().slice(0, 10) + ' by `playbook/build-overlay-verdict.js` from');
lines.push('`catalog.json` v' + catalog.version + ', the ' + ratings.length + '-rating report (`' + reportRel + '`)');
lines.push('and the 9 timed events of `overlays/podcast-connect`. Reference: 7.0s · 1024x1536 · 30fps,');
lines.push('teardown `analysis/motion-graphics/overlay-reanimation-case.md`.');
lines.push('');
lines.push('The ranking is **text evidence, not a gate** — a sound the captions parked stays eligible under motion.');
lines.push('Every fire time below is `event time − measured onset`, so the audible transient lands on the frame.');
lines.push('');
lines.push('## The three moments');
lines.push('');
lines.push('| Moment | Pick | Evidence | Kind · dur | Onset | Event | Fire |');
lines.push('| --- | --- | --- | --- | --- | --- | --- |');
for (const m of MOMENTS) {
  const pick = RECOMMENDED[m.id];
  const s = catalog.sounds[pick.sound];
  const e = evidenceOf(pick.sound);
  const cue = sheet.cues.find(c => c.eventId === m.id);
  lines.push('| ' + m.short + ' | `' + pick.sound + '` | ' + fmt(e.mean, 2) + ' · n=' + e.n + ' · fits ' + e.fits +
    ' | ' + s.kind + ' · ' + s.duration + 's | ' + s.onsetSec + 's | ' + cue.t.toFixed(2) + 's | ' + cue.playAt.toFixed(3) + 's |');
}
lines.push('');
for (const m of MOMENTS) {
  lines.push('**' + m.title + '** — ' + RECOMMENDED[m.id].why);
  lines.push('');
}

lines.push('## Shortlists (top 5, same ranking the trainer screen shows)');
lines.push('');
for (const m of MOMENTS) {
  const ev = events.get(m.id);
  const res = rankedFor(ev, 5);
  lines.push('### ' + m.title + ' · ' + res.motionType.label + ' · ' + res.eligible + ' eligible');
  lines.push('');
  lines.push('| # | Sound | Mean | n | Fits | Kind | Dur | Onset |');
  lines.push('| --- | --- | --- | --- | --- | --- | --- | --- |');
  res.ranked.forEach((r, i) => {
    lines.push('| ' + (i + 1) + ' | `' + r.sound + '` | ' + fmt(r.mean, 2) + ' | ' + r.n + ' | ' + r.fits + ' | ' + r.kind + ' | ' + r.duration + 's | ' + catalog.sounds[r.sound].onsetSec + 's |');
  });
  lines.push('');
}

lines.push('## One sound for the three tiles');
lines.push('');
lines.push('Cards land at 1.70s, 1.88s and 2.06s — 0.18s apart. One 0.08s tick carries all three;');
lines.push('three different files would read as three events instead of one stack. The cue sheet');
lines.push('counts distinct sounds, so `own-prime-tick.wav` appears once in `sounds` and three times in `cues`.');
lines.push('');
lines.push('## Optional events left open');
lines.push('');
lines.push('- `camera-push` (0.00s, under-bed): deliberately unpicked — the overlay lands on the clip, not on a sting.');
lines.push('- `end-dot` (1.55s, accent tick): `own-prime-click.wav` at ' + sheet.cues.find(c => c.eventId === 'end-dot').playAt.toFixed(3) + 's, only if the dot needs to be heard.');
lines.push('');
lines.push('## The full graded cue sheet');
lines.push('');
lines.push('| Event | t | Pick | Fire | Dur |');
lines.push('| --- | --- | --- | --- | --- |');
for (const c of sheet.cues) {
  lines.push('| ' + c.eventId + (c.optional ? ' *(optional)*' : '') + ' | ' + c.t.toFixed(2) + 's | ' +
    (c.sound ? '`' + c.sound + '`' : '—') + ' | ' + (c.sound ? c.playAt.toFixed(3) + 's' : '—') + ' | ' +
    (c.duration == null ? '—' : c.duration + 's') + ' |');
}
lines.push('');
lines.push('Covered: ' + sheet.covered + ' of ' + sheet.events + ' events · ' + sheet.sounds.length + ' distinct sounds.');
lines.push('');
lines.push('## Re-grading');
lines.push('');
lines.push('1. Open the trainer → **Open overlay SFX** (`tools/sfx-trainer/index.html`).');
lines.push('2. Click a numbered circle to encase an element (the clip seeks to its settle frame), audition the tiles with');
lines.push('   their play buttons, then drag a tile onto the video — it becomes a small play dot on that element. The');
lines.push('   dot\'s × clears it; the timeline scrubber and **Play** are the only other controls.');
lines.push('3. **Report** describes the animation and every sound\'s element, fire time and length; its **Export →');
lines.push('   Download JSON** carries `overlays.houseCues` in the pipeline schema');
lines.push('   (`id, event, at, role, onset, start, dur, file`).');
lines.push('4. When the picks change here, edit `RECOMMENDED` and rerun:');
lines.push('');
lines.push('   `node playbook/build-overlay-verdict.js`');
lines.push('');
lines.push('The role map for the mixer is `pipeline/lib_sfx.py` `ROLE_TARGET`');
lines.push('(transition→whoosh, punctuation→click, confirmation→sting, impact→impact, texture→bed).');
lines.push('Gains are the mixer\'s job; this sheet carries role, not dB.');

fs.writeFileSync(path.join(ROOT, 'playbook', 'overlay-sfx-verdict.md'), lines.join('\n') + '\n');

const houseCues = sheet.cues.filter(c => c.sound).map(c => {
  const s = catalog.sounds[c.sound] || {};
  const role = { transition: 'whoosh', impact: 'impact', texture: 'bed', punctuation: 'click', confirmation: 'sting' }[s.kind] || 'whoosh';
  return {
    id: s.id || c.sound.replace(/\.wav$/i, ''),
    event: c.eventId,
    at: c.t,
    role,
    onset: c.onsetSec,
    start: c.playAt,
    dur: c.duration,
    file: 'tools/sfx-trainer/' + c.path
  };
});
fs.writeFileSync(path.join(ROOT, 'playbook', 'overlay-cues.json'), JSON.stringify(houseCues, null, 2) + '\n');

console.log('wrote playbook/overlay-sfx-verdict.md and playbook/overlay-cues.json');
console.log('covered ' + sheet.covered + '/' + sheet.events + ' events, ' + houseCues.length + ' cues');
for (const c of houseCues) console.log('  ' + c.event.padEnd(12) + ' at ' + c.at.toFixed(2) + '  start ' + c.start.toFixed(3) + '  ' + c.id + '  (' + c.role + ')');
