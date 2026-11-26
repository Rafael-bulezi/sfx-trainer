const assert = require('assert');
const path = require('path');
const fs = require('fs');
const root = path.join(__dirname, '..');

const catalog = JSON.parse(fs.readFileSync(path.join(root, 'catalog.json'), 'utf8'));
const OV = require(path.join(root, 'overlay.js'));
const report = JSON.parse(fs.readFileSync(path.join(root, 'playbook/source/report-2026-10-26.json'), 'utf8'));
const ratings = report.ratings;
const overlay = catalog.overlays['podcast-connect'];

let fails = 0;
function check(label, fn) {
  try { fn(); console.log('  ok   ' + label); }
  catch (e) { fails++; console.log('  FAIL ' + label + '\n       ' + e.message); }
}

console.log('overlay grading — catalog v' + catalog.version + ', ' + ratings.length + ' ratings');

check('the overlay exists with its measured events', () => {
  assert.ok(overlay, 'podcast-connect missing');
  assert.strictEqual(overlay.events.length, 9);
  assert.strictEqual(overlay.durationSec, 7);
  const times = overlay.events.map(e => e.t);
  assert.deepStrictEqual(times.slice().sort((a, b) => a - b), times, 'events are not in time order');
});

check('every event resolves to a motion type', () => {
  for (const e of overlay.events) {
    const t = OV.motionTypeFor(catalog, e.motionType);
    assert.ok(t, e.id + ' has unknown motion type ' + e.motionType);
    assert.ok(Array.isArray(t.kinds) && t.kinds.length, e.motionType + ' has no kinds');
    assert.ok(Number.isFinite(t.minDurationSec) && Number.isFinite(t.maxDurationSec), e.motionType + ' has no duration window');
    assert.ok(t.minDurationSec < t.maxDurationSec, e.motionType + ' window is inverted');
  }
});

check('eligible candidates always match kind and duration window', () => {
  for (const e of overlay.events) {
    const res = OV.candidates({ overlay, event: e, catalog, ratings, limit: 50 });
    for (const c of res.ranked) {
      assert.ok(res.motionType.kinds.includes(c.kind), c.sound + ' kind ' + c.kind + ' not in ' + e.motionType);
      assert.ok(c.duration >= res.window.min && c.duration <= res.window.max,
        c.sound + ' duration ' + c.duration + ' outside ' + res.window.min + '–' + res.window.max);
    }
  }
});

check('ranking puts rated sounds first, then mean, fits, n, duration', () => {
  const ev = overlay.events.find(e => e.id === 'card-1');
  const rows = OV.candidates({ overlay, event: ev, catalog, ratings, limit: 50 }).all;
  let seenUnrated = false;
  for (const r of rows) {
    if (!r.rated) seenUnrated = true;
    else assert.ok(!seenUnrated, 'rated sound ' + r.sound + ' after an unrated one');
  }
  const rated = rows.filter(r => r.rated);
  for (let i = 1; i < rated.length; i++) {
    const a = rated[i - 1];
    const b = rated[i];
    const ok = a.mean > b.mean ||
      (a.mean === b.mean && (a.fits > b.fits ||
        (a.fits === b.fits && (a.n > b.n ||
          (a.n === b.n && a.duration <= b.duration)))));
    assert.ok(ok, 'order broken between ' + a.sound + ' and ' + b.sound);
  }
});

check('a 3.6s riser is not offered under a 0.95s line draw', () => {
  const ev = overlay.events.find(e => e.id === 'line-draw');
  const res = OV.candidates({ overlay, event: ev, catalog, ratings, limit: 50 });
  assert.ok(!res.ranked.some(c => c.sound === 'own-riser-tension.wav'), 'own-riser-tension (3.6s) was offered');
  assert.ok(res.ranked.some(c => c.sound === 'hf-whoosh.wav'), 'hf-whoosh (0.575s) was not offered');
});

check('a binned sound never appears in the candidates again', () => {
  const ev = overlay.events.find(e => e.id === 'card-1');
  const full = OV.candidates({ overlay, event: ev, catalog, ratings, limit: 50 });
  const target = full.ranked[0].sound;
  const res = OV.candidates({ overlay, event: ev, catalog, ratings, limit: 50, exclude: new Set([target]) });
  assert.ok(!res.ranked.some(c => c.sound === target), target + ' was still offered');
  assert.ok(!res.all.some(c => c.sound === target), target + ' was still in the full list');
  assert.strictEqual(res.binned, 1);
  assert.strictEqual(res.eligible, full.eligible - 1);
  assert.strictEqual(res.pool, full.pool);
});

check('the motion stage grades its beats with the same engine', () => {
  const motion = catalog.motion['three-things-card'];
  assert.ok(motion, 'three-things-card missing');
  const sheet = OV.cueSheet(motion, { headline: 'bubble-pop.wav' }, catalog);
  assert.strictEqual(sheet.events, motion.events.length);
  assert.strictEqual(sheet.covered, 1);
  assert.ok(!sheet.missingRequired.includes('headline'));
  for (const e of motion.events) {
    const res = OV.candidates({ overlay: motion, event: e, catalog, ratings, limit: 50 });
    assert.ok(res.motionType, e.id + ' has unknown motion type ' + e.motionType);
    for (const c of res.ranked) {
      assert.ok(res.motionType.kinds.includes(c.kind), c.sound + ' kind ' + c.kind + ' not in ' + e.motionType);
      assert.ok(c.duration >= res.window.min && c.duration <= res.window.max,
        c.sound + ' duration ' + c.duration + ' outside ' + res.window.min + '–' + res.window.max);
    }
  }
});

check('sounds parked for text stay eligible under motion', () => {
  const ev = overlay.events.find(e => e.id === 'line-draw');
  const res = OV.candidates({ overlay, event: ev, catalog, ratings, limit: 50 });
  const parked = res.ranked.find(c => c.sound === 'swoosh-quick.wav');
  assert.ok(parked, 'swoosh-quick missing');
  assert.ok(parked.notForText > 0, 'this test needs a sound that carries not-for-text taps');
});

check('a cue sheet lists every event in time order and names what is missing', () => {
  const sheet = OV.cueSheet(overlay, {}, catalog);
  assert.strictEqual(sheet.events, 9);
  assert.strictEqual(sheet.covered, 0);
  assert.deepStrictEqual(sheet.missingRequired, ['avatar-bubble', 'line-draw', 'card-1', 'card-2', 'card-3', 'build-type', 'better-type']);
  for (let i = 1; i < sheet.cues.length; i++) assert.ok(sheet.cues[i].t >= sheet.cues[i - 1].t);
});

check('a pick shows up in the cue sheet with its path and duration', () => {
  const picks = { 'avatar-bubble': 'bubble-pop.wav', 'line-draw': 'hf-whoosh.wav' };
  const sheet = OV.cueSheet(overlay, picks, catalog);
  const cue = sheet.cues.find(c => c.eventId === 'avatar-bubble');
  assert.strictEqual(cue.sound, 'bubble-pop.wav');
  assert.strictEqual(cue.path, catalog.sounds['bubble-pop.wav'].path);
  assert.strictEqual(cue.duration, catalog.sounds['bubble-pop.wav'].duration);
  assert.strictEqual(cue.catalogRef, catalog.sounds['bubble-pop.wav'].ref);
  assert.ok(!sheet.missingRequired.includes('avatar-bubble'));
});

check('the cue fires early by the measured onset', () => {
  const picks = { 'card-1': 'own-reveal-flare.wav' };
  const sheet = OV.cueSheet(overlay, picks, catalog);
  const cue = sheet.cues.find(c => c.eventId === 'card-1');
  const onset = catalog.sounds['own-reveal-flare.wav'].onsetSec;
  assert.ok(onset > 0.3, 'own-reveal-flare should carry a long onset');
  assert.strictEqual(cue.onsetSec, onset);
  assert.strictEqual(cue.playAt, Number((1.7 - onset).toFixed(3)));
  const early = OV.cueSheet(overlay, { 'avatar-bubble': 'hf-riser.wav' }, catalog).cues.find(c => c.eventId === 'avatar-bubble');
  assert.strictEqual(early.playAt, 0, 'a cue never fires before zero');
});

check('one sound can cover several events', () => {
  const picks = { 'avatar-bubble': 'bubble-pop.wav', 'card-1': 'bubble-pop.wav', 'card-2': 'bubble-pop.wav', 'card-3': 'bubble-pop.wav' };
  const sheet = OV.cueSheet(overlay, picks, catalog);
  assert.deepStrictEqual(sheet.sounds, ['bubble-pop.wav']);
});

check('evidence is counted from the ratings, not typed in', () => {
  const ev = OV.evidenceFor('bell-ding.wav', ratings);
  const manual = ratings.filter(r => r.sound === 'bell-ding.wav');
  assert.strictEqual(ev.n, manual.length);
  const mean = manual.reduce((s, r) => s + Number(r.score), 0) / manual.length;
  assert.ok(Math.abs(ev.mean - mean) < 1e-9);
  assert.strictEqual(ev.fits, manual.filter(r => r.verdict === 'fits').length);
});

for (const id of ['avatar-bubble', 'line-draw', 'card-1']) {
  const ev = overlay.events.find(e => e.id === id);
  const res = OV.candidates({ overlay, event: ev, catalog, ratings, limit: 6 });
  console.log('\n' + ev.label + ' [' + res.motionType.label + '] ' + res.eligible + ' eligible of ' + res.pool);
  res.ranked.forEach((c, i) => {
    console.log('  ' + (i + 1) + '. ' + c.sound.padEnd(24) +
      (c.rated ? c.mean.toFixed(2).padStart(5) + ' · n=' + c.n + ' · fits ' + c.fits : '  unrated        ') +
      ' · ' + c.kind.padEnd(12) + ' · ' + c.duration + 's');
  });
}

console.log(fails ? '\n' + fails + ' FAILING CHECK(S)' : '\nall checks passed');
process.exit(fails ? 1 : 0);
