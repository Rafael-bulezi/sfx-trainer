// Premium candidate gate: six groups of five sounds, all owned and described.
// Run from tools/sfx-trainer:  node tests/premium.test.js
const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const catalog = JSON.parse(fs.readFileSync(path.join(ROOT, 'catalog.json'), 'utf8'));

const GROUPS = {
  pop:        ['own-pop-soft', 'own-pop-deep', 'own-click-crisp', 'own-click-wood', 'own-tick-glass'],
  mechanical: ['own-key-thock', 'own-key-pair', 'own-gear-tick', 'own-switch-toggle', 'own-paper-tap'],
  connector:  ['own-swipe-soft', 'own-swipe-bright', 'own-sweep-dark', 'own-sweep-tape', 'own-sweep-mono'],
  reveal:     ['own-reveal-scan', 'own-reveal-lock', 'own-reveal-holo', 'own-reveal-pulse', 'own-reveal-flare'],
  riser:      ['own-riser-air', 'own-riser-metal', 'own-riser-tape', 'own-riser-sub', 'own-riser-snap'],
  hit:        ['own-hit-dry', 'own-hit-room', 'own-hit-tape', 'own-hit-low', 'own-hit-click']
};

const DURATION = {
  pop: [0.03, 0.6],
  mechanical: [0.03, 0.5],
  connector: [0.3, 1.6],
  reveal: [0.3, 1.0],
  riser: [0.8, 4.0],
  hit: [0.1, 2.5]
};

let failures = 0;
function check(name, ok, detail) {
  if (!ok) failures++;
  console.log((ok ? 'PASS' : 'FAIL') + ' | ' + name + (detail ? ' | ' + detail : ''));
}

for (const [group, ids] of Object.entries(GROUPS)) {
  check(group + ' group carries five candidates', ids.length === 5, ids.length + ' ids');
  for (const id of ids) {
    const sound = catalog.sounds[id + '.wav'];
    check(group + ' / ' + id + ' exists', !!sound, sound ? 'ok' : 'missing');
    if (!sound) continue;
    check(group + ' / ' + id + ' is marked as a candidate',
      sound.candidate === true && sound.selectionGroup === group,
      'candidate=' + sound.candidate + ' group=' + sound.selectionGroup);
    check(group + ' / ' + id + ' is owned',
      sound.license === 'Original synthesis - owned, no third-party samples', sound.license);
    check(group + ' / ' + id + ' has a usable description', (sound.note || '').length >= 24, (sound.note || '').length + ' chars');
    check(group + ' / ' + id + ' file exists', fs.existsSync(path.join(ROOT, sound.path)), sound.path);
    const [min, max] = DURATION[group];
    check(group + ' / ' + id + ' fits its duration window',
      sound.duration >= min && sound.duration <= max, sound.duration + 's in ' + min + '-' + max);
    check(group + ' / ' + id + ' is not hot', sound.peakDbfs == null || sound.peakDbfs <= -0.5, String(sound.peakDbfs));
  }
}

const all = Object.values(GROUPS).flat();
check('thirty candidates in total', all.length === 30, all.length + '');
check('candidate ids are unique', new Set(all).size === all.length, new Set(all).size + ' unique');
check('candidates do not reuse the premium text flags',
  all.every(id => !catalog.sounds[id + '.wav'].premium), all.filter(id => catalog.sounds[id + '.wav'].premium).join(', ') || 'none');

const kindOf = group => ({
  pop: 'punctuation', mechanical: 'punctuation', connector: 'transition',
  reveal: 'confirmation', riser: 'transition', hit: 'impact'
}[group]);
for (const [group, ids] of Object.entries(GROUPS)) {
  const bad = ids.filter(id => catalog.sounds[id + '.wav'] && catalog.sounds[id + '.wav'].kind !== kindOf(group));
  check(group + ' group uses the ' + kindOf(group) + ' kind', bad.length === 0, bad.join(', ') || 'none');
}

console.log(failures ? failures + ' failure(s)' : 'all checks passed');
process.exit(failures ? 1 : 0);
