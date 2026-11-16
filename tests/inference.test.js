const assert = require('assert');
const path = require('path');
const API = require('../inference.js');
const catalog = require('../catalog.json');

const sounds = Object.keys(catalog.sounds);
let seq = 0;
function rate(sound, { score = 5, verdict = null, caption = null, animation = 'word-pop', flaw = null } = {}) {
  seq++;
  return {
    sound,
    score,
    verdict,
    flaw,
    caption: caption || 'CAPTION ' + (seq % 6),
    animation,
    at: new Date(2026, 0, 1, 0, 0, seq).toISOString()
  };
}
function direct(sound, caption, animation = 'word-pop') {
  return rate(sound, { score: 3, verdict: 'not-for-text', caption, animation });
}
function low(sound, caption, animation = 'word-pop') {
  return rate(sound, { score: 2, caption, animation, flaw: 'too-loud' });
}
function infer(ratings) {
  return API.inferAll(sounds, ratings, catalog);
}

// 1. empty
let r = infer([]);
assert.equal(r.bySound['hf-pop.wav'].status, 'unrated');
assert.equal(r.counts.unrated, sounds.length - r.counts.blocked);

// 2. one not-for-text tap is a watch, not a park
r = infer([direct('hf-whoosh.wav', 'WAIT FOR IT')]);
assert.equal(r.bySound['hf-whoosh.wav'].status, 'watch');
assert.equal(r.bySound['hf-whoosh.wav'].confidence, 2);

// 3. repeated not-for-text on one caption is not enough breadth to park
r = infer([direct('hf-whoosh.wav', 'WAIT FOR IT'), direct('hf-whoosh.wav', 'WAIT FOR IT')]);
assert.equal(r.bySound['hf-whoosh.wav'].status, 'watch');

// 4. two not-for-text taps on different captions park a sound
r = infer([direct('hf-whoosh.wav', 'WAIT FOR IT'), direct('hf-whoosh.wav', 'I WAS WRONG')]);
assert.equal(r.bySound['hf-whoosh.wav'].status, 'parked');
assert.equal(r.bySound['hf-whoosh.wav'].confidence, 3);
assert.ok(!r.deckPool.includes('hf-whoosh.wav'));

// 5. one explicit tap plus low scores across breadth parks it
r = infer([
  direct('own-whoosh-air.wav', 'WAIT FOR IT', 'slam'),
  low('own-whoosh-air.wav', 'I WAS WRONG', 'slam'),
  low('own-whoosh-air.wav', 'NOBODY TALKS ABOUT THIS', 'typewriter'),
  low('own-whoosh-air.wav', 'SAVE THIS ONE', 'word-pop')
]);
assert.equal(r.bySound['own-whoosh-air.wav'].status, 'parked');

// 6. dislikes alone need four low scores and a low mean to park
r = infer([
  low('hf-chime.wav', 'CAP A', 'slam'),
  low('hf-chime.wav', 'CAP B', 'typewriter'),
  low('hf-chime.wav', 'CAP C', 'word-pop')
]);
assert.equal(r.bySound['hf-chime.wav'].status, 'watch');
r = infer([
  low('hf-chime.wav', 'CAP A', 'slam'),
  low('hf-chime.wav', 'CAP B', 'typewriter'),
  low('hf-chime.wav', 'CAP C', 'word-pop'),
  low('hf-chime.wav', 'CAP D', 'bounce')
]);
assert.equal(r.bySound['hf-chime.wav'].status, 'parked');

// 7. a fit tap blocks a sound-level park and makes it contextual
r = infer([
  direct('bubble-pop.wav', 'WAIT FOR IT'),
  rate('bubble-pop.wav', { score: 8, verdict: 'fits', caption: 'I WAS WRONG' })
]);
assert.equal(r.bySound['bubble-pop.wav'].status, 'contextual');
assert.notEqual(r.bySound['bubble-pop.wav'].status, 'parked');

// 8. two parked transitions lift an unrated peer into category watch
r = infer([
  direct('hf-whoosh.wav', 'WAIT FOR IT'),
  direct('hf-whoosh.wav', 'I WAS WRONG'),
  direct('swoosh-quick.wav', 'SAVE THIS ONE'),
  direct('swoosh-quick.wav', 'HERE IS THE FIX')
]);
assert.equal(r.bySound['swoosh-quick.wav'].status, 'parked');
assert.equal(r.bySound['own-whoosh-air.wav'].status, 'watch');
assert.equal(r.bySound['own-whoosh-air.wav'].categoryWatch.source, 'category');
assert.ok(r.bySound['own-whoosh-air.wav'].reasons.some(x => /2 of \d+ transitions/.test(x)));

// 9. CLAP acoustic kin lifts an unrated peer (hf pop vs sharp pop, cos 0.828)
r = infer([
  direct('own-bubble-pop.wav', 'WAIT FOR IT'),
  direct('own-bubble-pop.wav', 'I WAS WRONG')
]);
assert.equal(r.bySound['hf-pop.wav'].status, 'watch');
assert.ok(r.bySound['hf-pop.wav'].kinParked.some(k => k.sound === 'own-bubble-pop.wav'));

// 10. deck pool falls back to every eligible sound rather than starving the round
const almostAll = sounds.slice(0, sounds.length - 3);
r = infer(almostAll.flatMap(s => [
  direct(s, 'WAIT FOR IT'), direct(s, 'I WAS WRONG')
]));
assert.ok(r.parked.length >= sounds.length - 3);
assert.equal(r.deckPool.length, sounds.length - r.blocked.length);
assert.ok(r.blocked.every(name => !r.deckPool.includes(name)));
assert.ok(r.blocked.length > 0);

// 11. every non-parked sound exposes a reproducible evidence block
r = infer([low('hf-pop.wav', 'CAP X', 'slam'), rate('hf-pop.wav', { score: 9, verdict: 'fits', caption: 'CAP Y' })]);
const pop = r.bySound['hf-pop.wav'];
assert.equal(pop.evidence.n, 2);
assert.equal(pop.evidence.low, 1);
assert.equal(pop.evidence.fits, 1);
assert.ok(pop.reasons.length >= 3);
assert.equal(pop.path, 'assets/sfx/hf-pop.wav');

// 12. legacy ratings with a flaws array still read as "off"
r = infer([{ sound: 'hf-pop.wav', score: 4, flaws: ['too-loud', 'too-fast'], caption: 'CAP Z', animation: 'slam' }]);
assert.equal(r.bySound['hf-pop.wav'].evidence.off, 1);

// 13. risers are hidden by rule before anyone rates them
r = infer([]);
for (const name of ['hf-riser.wav', 'own-riser-tension.wav', 'own-riser-short.wav', 'own-swell-in.wav', 'own-riser-air.wav', 'own-riser-metal.wav', 'own-riser-tape.wav', 'own-riser-sub.wav', 'own-riser-snap.wav']) {
  assert.equal(r.bySound[name].status, 'parked', name);
  assert.equal(r.bySound[name].source, 'rule', name);
  assert.equal(r.bySound[name].blocked, true, name);
  assert.ok(!r.deckPool.includes(name), name);
}

// 14. long whooshes are hidden; short transitions and impacts stay
assert.equal(r.bySound['own-reverse-crash.wav'].status, 'parked'); // 1.53 s reverse crash
assert.equal(r.bySound['own-reverse-crash.wav'].status, 'parked'); // 1.53 s
assert.notEqual(r.bySound['own-swoosh-fast.wav'].status, 'parked');    // 0.32 s
assert.notEqual(r.bySound['own-whoosh-air.wav'].status, 'parked');     // 0.78 s
assert.notEqual(r.bySound['own-hit-low.wav'].status, 'parked');        // 1.50 s impact, not a whoosh
assert.equal(r.counts.blocked, 10);
assert.equal(r.deckPool.length, sounds.length - 10);

console.log('inference tests passed:', 14);
