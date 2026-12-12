const assert = require('assert');
const path = require('path');
const ADAPT = require('../adaptive.js');
const catalog = require('../catalog.json');

const sounds = Object.keys(catalog.sounds);
const animations = Object.values(catalog.animations);
const captions = catalog.captions;
const styles = catalog.typographyStyles;

function seeded(seed) {
  let s = seed >>> 0;
  return function () {
    s = (s + 0x6D2B79F5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function build(overrides = {}) {
  return ADAPT.buildDeck({
    sounds,
    deckPool: sounds,
    animations,
    captions,
    styles,
    ratings: [],
    memory: {},
    rng: seeded(7),
    ...overrides
  });
}

function checkDeck(result) {
  const deck = result.deck;
  assert.equal(deck.length, 60, 'deck should be 60 cards');
  assert.equal(new Set(deck.map(c => c.sound)).size, 10, '10 distinct sounds');
  assert.equal(new Set(deck.map(c => c.animation)).size, 6, '6 distinct animations');

  const soundCounts = {};
  const animationCounts = {};
  const pairs = new Set();
  const styleCounts = {};
  for (const card of deck) {
    soundCounts[card.sound] = (soundCounts[card.sound] || 0) + 1;
    animationCounts[card.animation] = (animationCounts[card.animation] || 0) + 1;
    pairs.add(card.animation + '::' + card.sound);
    styleCounts[card.style] = (styleCounts[card.style] || 0) + 1;
    assert.ok(card.caption, 'every card has a caption');
    assert.ok(card.style, 'every card has a style');
  }
  assert.equal(pairs.size, 60, 'each sound x animation pair appears once');
  for (const count of Object.values(soundCounts)) assert.equal(count, 6);
  for (const count of Object.values(animationCounts)) assert.equal(count, 10);
  for (const count of Object.values(styleCounts)) assert.equal(count, 10);

  for (let i = 0; i < deck.length; i++) {
    if (i) {
      assert.notEqual(deck[i].sound, deck[i - 1].sound, 'no adjacent sound repeat at ' + i);
      assert.notEqual(deck[i].animation, deck[i - 1].animation, 'no adjacent animation repeat at ' + i);
      assert.notEqual(deck[i].caption, deck[i - 1].caption, 'no adjacent caption repeat at ' + i);
    }
  }

  const families = new Set(deck.map(c => animations.find(a => a.id === c.animation).family));
  assert.ok(families.has('type'), 'type family represented');
  assert.ok(families.has('word'), 'word family represented');
  assert.ok(families.has('accent'), 'accent family represented');
  assert.ok(families.has('line'), 'line family represented');
  return { soundCounts, animationCounts, styleCounts, pairs };
}

// 1. empty state: full, balanced, no immediate repeats
let r = build();
checkDeck(r);
assert.equal(r.meta.round, 1);
assert.equal(r.deck[0].round, 1);

// 2. last round sounds and animations are skipped when the pool allows it
const lastSounds = sounds.slice(0, 10);
const lastAnimations = animations.slice(0, 6).map(a => a.id);
r = build({ memory: { rounds: 1, lastSounds, lastAnimations } });
checkDeck(r);
for (const sound of lastSounds) assert.ok(!r.meta.sounds.includes(sound), 'last-round sound skipped: ' + sound);
for (const id of lastAnimations) assert.ok(!r.meta.animations.includes(id), 'last-round animation skipped: ' + id);
assert.equal(r.meta.round, 2);

// 3. strike = score <= 2 with 3+ tags; fewer tags do not strike
assert.equal(ADAPT.isStrike({ score: 1, flaws: ['a', 'b'] }, ADAPT.RULES), false);
assert.equal(ADAPT.isStrike({ score: 1, flaws: ['a', 'b', 'c'] }, ADAPT.RULES), true);
assert.equal(ADAPT.isStrike({ score: 8, flaws: ['a', 'b', 'c'] }, ADAPT.RULES), false);

const strikeSound = sounds[0];
const strike = { sound: strikeSound, score: 1, flaws: ['too-loud', 'too-harsh', 'distracting'], likes: [], animation: 'word-pop', round: 1 };
r = build({ ratings: [strike], memory: { rounds: 1 } });
assert.ok(!r.deck.some(c => c.sound === strikeSound), 'benched sound absent from next deck');
assert.ok(r.meta.benched.includes(strikeSound), 'benched list explains the exclusion');

// 4. one strike expires after benchRounds; two strikes retire permanently
r = build({ ratings: [strike], memory: { rounds: 3 } });
assert.ok(!r.meta.benched.includes(strikeSound), 'strike expired after two rounds');

const secondStrike = { ...strike, at: '2026-01-02T00:00:00Z', round: 2 };
r = build({ ratings: [strike, secondStrike], memory: { rounds: 3 } });
assert.ok(r.meta.retired.includes(strikeSound), 'two strikes retire the sound');
assert.ok(!r.deck.some(c => c.sound === strikeSound), 'retired sound absent');

// 5. proven winners are exploited after a cooldown
const goodSound = sounds[1];
const goodRatings = [1, 2, 3].map(i => ({
  sound: goodSound, score: 9, verdict: 'fits', flaws: [], likes: ['adds-impact'],
  animation: ['word-pop', 'slam', 'tracking-in'][i - 1], round: 1
}));
r = build({ ratings: goodRatings, memory: { rounds: 1 } });
assert.ok(r.meta.sounds.includes(goodSound), 'proven sound is selected for the next round');
assert.ok(r.meta.exploit >= 1, 'deck reports exploitation');

// 6. when the entire pool was last round, fallback still builds a full deck
r = build({
  sounds: sounds.slice(0, 10),
  deckPool: sounds.slice(0, 10),
  memory: { rounds: 1, lastSounds: sounds.slice(0, 10), lastAnimations: [] }
});
checkDeck(r);
assert.equal(r.meta.sounds.length, 10);

// 7. invariants hold across many seeds
for (let seed = 1; seed <= 40; seed++) {
  const result = build({ rng: seeded(seed) });
  checkDeck(result);
}

// 8. styles are balanced across rows and vary for each sound
r = build();
const styleBySound = {};
for (const card of r.deck) {
  (styleBySound[card.sound] = styleBySound[card.sound] || new Set()).add(card.style);
}
for (const [sound, set] of Object.entries(styleBySound)) {
  assert.ok(set.size >= 3, sound + ' sees at least three type styles, got ' + set.size);
}

// 9. text-role classification against the real catalog
const roleOf = name => ADAPT.textRoleOf(name, catalog.sounds[name]);
const byRole = { core: [], fast: [], never: [] };
for (const name of sounds) byRole[roleOf(name)].push(name);

assert.equal(sounds.length, 341, 'catalog has 341 sounds');
assert.equal(byRole.never.length, 27, '27 sounds are never for text');
assert.equal(byRole.fast.length, 39, '39 sounds are fast-text only');
assert.equal(byRole.core.length, sounds.length - byRole.never.length - byRole.fast.length, 'remaining sounds are core text sounds');

const premium = sounds.filter(name => (catalog.sounds[name] || {}).premium);
assert.deepEqual(premium.slice().sort(), [
  'own-prime-bell.wav', 'own-prime-chime.wav', 'own-prime-click.wav',
  'own-prime-hit.wav', 'own-prime-impact.wav', 'own-prime-swipe.wav',
  'own-prime-tick.wav'
], 'the seven premium text candidates are flagged');
for (const name of premium) {
  const expected = name === 'own-prime-swipe.wav' ? 'fast' : 'core';
  assert.equal(roleOf(name), expected, name + ' is ' + expected + ' for text');
}
assert.equal(premium.filter(name => roleOf(name) === 'fast').length, 1, 'swipe is the only fast premium sound');

const neverPattern = /(riser|drone|shimmer|bed|swell|reverse)/i;
const fastPattern = /(whoosh|swoosh|sweep|movement|slice|wipe)/i;
for (const name of sounds) {
  const hay = ((catalog.sounds[name] || {}).role || '') + ' ' + name;
  if (neverPattern.test(hay)) assert.equal(roleOf(name), 'never', name + ' is never for text');
  else if (fastPattern.test(hay)) assert.equal(roleOf(name), 'fast', name + ' is fast-text only');
}
assert.deepEqual(byRole.never.slice().sort(), [
  'hf-riser.wav', 'own-reveal-holo.wav', 'own-reverse-crash.wav', 'own-riser-air.wav',
  'own-riser-metal.wav', 'own-riser-short.wav', 'own-riser-snap.wav', 'own-riser-sub.wav',
  'own-riser-tape.wav', 'own-riser-tension.wav', 'own-shimmer-air.wav', 'own-swell-in.wav',
  'reels/03_riser_swell_45s.wav', 'reels/DfE_gkKJakB_05_riser_airy_high_swell.wav',
  'reels/DfIP1uKu9xO_02_white_flash_riser.wav', 'reels/DfSLmowPcAr_03_neon_sweep_riser.wav',
  'reels/bass-riser.mp3', 'reels/es-bass-sharp-detail-riser.mp3',
  'reels/riser_01_air_zoom_vacuum_pull.wav', 'reels/riser_02_fast_air_transition_sweep.wav',
  'reels/riser_03_quick_metal_cymbal_sweep.wav', 'reels/riser_04_fast_tape_rewind_pull.wav',
  'reels/riser_05_vacuum_swoosh_swell.wav', 'reels/riser_06_short_scifi_sub_swell.wav',
  'reels/ytsfx_riser-1.mp3', 'reels/ytsfx_riser-2.mp3', 'reels/ytsfx_riser-3.mp3'
]);

// 10. measured fast-text boundary (CSS break: 400 ms then 420 ms)
assert.equal(ADAPT.isFastText({ durationMs: 400 }), true);
assert.equal(ADAPT.isFastText({ durationMs: 420 }), false);
assert.equal(ADAPT.isFastText({ durationMs: null }), false);
assert.equal(ADAPT.isFastText({}), false);
for (const animation of animations) {
  assert.ok('durationMs' in animation, animation.id + ' carries a measured duration');
}
const fastAnimations = new Set(animations.filter(a => ADAPT.isFastText(a)).map(a => a.id));
assert.deepEqual([...fastAnimations].sort(),
  ['letter-flip', 'mask-up', 'shadow-drop', 'slam', 'slide-sides', 'split-open', 'sticker-pop', 'wipe-down', 'word-pop', 'zoom-punch']);

// 11. the policy holds across many seeds: no never sounds, fast sounds only on fast text
function checkPolicyDeck(deck) {
  assert.equal(deck.length, 60, 'policy deck is still 60 cards');
  assert.equal(new Set(deck.map(c => c.animation)).size, 6, '6 distinct animations');
  assert.equal(new Set(deck.map(c => c.sound)).size, 10, '10 distinct sounds');
  for (const card of deck) {
    assert.notEqual(roleOf(card.sound), 'never', card.sound + ' must never be dealt');
    if (roleOf(card.sound) === 'fast') {
      const animation = animations.find(a => a.id === card.animation);
      assert.ok(ADAPT.isFastText(animation), card.sound + ' is only dealt on fast text, saw ' + card.animation);
    }
  }
  for (let row = 0; row < 10; row++) {
    const slice = deck.slice(row * 6, row * 6 + 6);
    assert.equal(new Set(slice.map(c => c.sound)).size, 6, 'row ' + row + ' shows six distinct sounds');
    assert.equal(new Set(slice.map(c => c.animation)).size, 6, 'row ' + row + ' shows every animation once');
  }
  for (let i = 1; i < deck.length; i++) {
    assert.notEqual(deck[i].sound, deck[i - 1].sound, 'no adjacent sound repeat at ' + i);
    assert.notEqual(deck[i].animation, deck[i - 1].animation, 'no adjacent animation repeat at ' + i);
    assert.notEqual(deck[i].caption, deck[i - 1].caption, 'no adjacent caption repeat at ' + i);
  }
}

let fastCardsPlayed = 0;
let fastSoundSeen = false;
for (let seed = 1; seed <= 40; seed++) {
  const result = build({ rng: seeded(seed), soundMeta: catalog.sounds });
  checkPolicyDeck(result.deck);
  for (const card of result.deck) {
    if (roleOf(card.sound) === 'fast') {
      fastCardsPlayed++;
      fastSoundSeen = true;
    }
  }
}
assert.ok(fastSoundSeen, 'fast sounds still appear on fast text');
assert.ok(fastCardsPlayed > 0, 'fast cards were dealt');

// 12. a pool made only of never sounds still builds a usable deck
const neverPool = byRole.never.slice();
r = build({ sounds: neverPool, deckPool: neverPool, soundMeta: catalog.sounds });
assert.equal(r.deck.length, 60, 'never-only pool falls back to a full deck');

// 13. a sweep covers every pending sound exactly once
const sweepSounds = sounds.slice(0, 54);
r = ADAPT.buildSweepDeck({
  sounds: sweepSounds,
  animations,
  captions,
  styles,
  ratings: [],
  memory: { rounds: 0 },
  rng: seeded(9)
});
assert.equal(r.deck.length, sweepSounds.length, 'sweep has one card per sound');
assert.equal(new Set(r.deck.map(c => c.sound)).size, sweepSounds.length, 'every sound appears once');
assert.equal(r.meta.sweep, true);
assert.equal(r.meta.round, 1);
for (let i = 0; i < r.deck.length; i++) {
  if (i) {
    assert.notEqual(r.deck[i].sound, r.deck[i - 1].sound, 'no adjacent sound repeat');
    assert.notEqual(r.deck[i].animation, r.deck[i - 1].animation, 'no adjacent animation repeat');
    assert.notEqual(r.deck[i].caption, r.deck[i - 1].caption, 'no adjacent caption repeat');
  }
}
assert.equal(new Set(r.deck.map(c => c.animation)).size, animations.length, 'sweep rotates every animation');

// 14. the shrinking ladder deals 40 then 20 cards
r = build({ rules: { roundSounds: 10, roundAnimations: 4 } });
assert.equal(r.deck.length, 40, 'breadth round is 40 cards');
assert.equal(new Set(r.deck.map(c => c.sound)).size, 10, 'breadth round has 10 sounds');
assert.equal(new Set(r.deck.map(c => c.animation)).size, 4, 'breadth round has 4 animations');
r = build({ rules: { roundSounds: 5, roundAnimations: 4 } });
assert.equal(r.deck.length, 20, 'depth round is 20 cards');
assert.equal(new Set(r.deck.map(c => c.sound)).size, 5, 'depth round has 5 sounds');
assert.equal(new Set(r.deck.map(c => c.animation)).size, 4, 'depth round has 4 animations');

console.log('adaptive: all checks passed');
