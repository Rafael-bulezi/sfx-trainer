const assert = require('assert');
const path = require('path');
const fs = require('fs');

const ROOT = path.join(__dirname, '..');
const { kindFor, normalizeFiles, toCatalog, summarize, MAX_FILES } = require(path.join(ROOT, 'pack.js'));

let failures = 0;
function check(name, fn) {
  try {
    fn();
    console.log('PASS | ' + name);
  } catch (error) {
    failures++;
    console.log('FAIL | ' + name + ' | ' + error.message);
  }
}

check('filenames map to a kind and a selection group', () => {
  const cases = [
    ['short-riser-01.wav', 'transition', 'riser'],
    ['boom_impact.wav', 'impact', 'hit'],
    ['whoosh soft.wav', 'transition', 'connector'],
    ['ui-click.wav', 'punctuation', 'mechanical'],
    ['bubble pop.mp3', 'punctuation', 'pop'],
    ['glass chime.wav', 'confirmation', 'reveal'],
    ['room tone.wav', 'texture', 'connector'],
    ['unknown-sound.wav', 'punctuation', 'pop']
  ];
  for (const [name, kind, group] of cases) {
    const got = kindFor(name);
    assert.strictEqual(got.kind, kind, name + ' kind ' + got.kind);
    assert.strictEqual(got.selectionGroup, group, name + ' group ' + got.selectionGroup);
    assert.ok(got.role, name + ' has a role');
  }
});

check('only audio files enter the pack', () => {
  const pack = normalizeFiles([
    { name: 'one.wav' }, { name: 'two.MP3' }, { name: 'readme.txt' }, { name: 'cover.png' }, { name: 'three.ogg' }
  ], { name: 'Test pack' });
  assert.deepStrictEqual(pack.entries.map(e => e.name), ['one.wav', 'two.MP3', 'three.ogg']);
  assert.strictEqual(pack.skipped.length, 2);
  assert.strictEqual(pack.skipped[0].reason, 'not audio');
});

check('duplicate filenames are kept apart', () => {
  const pack = normalizeFiles([{ name: 'hit.wav' }, { name: 'hit.wav' }, { name: 'hit.wav' }], { name: 'Dupes' });
  assert.deepStrictEqual(pack.entries.map(e => e.name), ['hit.wav', 'hit-2.wav', 'hit-3.wav']);
  assert.strictEqual(new Set(pack.entries.map(e => e.id)).size, 3);
});

check('the import is capped and says so', () => {
  const files = Array.from({ length: MAX_FILES + 5 }, (_, i) => ({ name: 's' + i + '.wav' }));
  const pack = normalizeFiles(files, { name: 'Big' });
  assert.strictEqual(pack.entries.length, MAX_FILES);
  assert.strictEqual(pack.capped, true);
  assert.strictEqual(pack.skipped.length, 5);
  assert.strictEqual(pack.skipped[0].reason, 'over the ' + MAX_FILES + ' file cap');
});

check('an empty import is refused', () => {
  assert.strictEqual(normalizeFiles([], { name: 'Empty' }), null);
  assert.strictEqual(normalizeFiles([{ name: 'notes.txt' }], { name: 'Empty' }), null);
});

check('every entry is a catalog sound with a pack ref', () => {
  const pack = normalizeFiles([{ name: 'whoosh soft.wav' }, { name: 'ui click.wav' }], {
    name: 'My pack', author: 'Ana', license: 'CC0'
  });
  const sounds = toCatalog(pack, name => 'blob:' + name);
  const entry = sounds['whoosh soft.wav'];
  assert.strictEqual(entry.candidate, true);
  assert.strictEqual(entry.kind, 'transition');
  assert.strictEqual(entry.selectionGroup, 'connector');
  assert.strictEqual(entry.path, 'pack://' + pack.id + '/whoosh%20soft.wav');
  assert.strictEqual(entry.ref, entry.path);
  assert.strictEqual(entry.src, 'blob:whoosh soft.wav');
  assert.strictEqual(entry.license, 'CC0');
  assert.strictEqual(entry.author, 'Ana');
  assert.ok(/imported/i.test(entry.origin));
  assert.strictEqual(Object.keys(sounds).length, 2);
});

check('the summary counts groups and seconds', () => {
  const pack = normalizeFiles([{ name: 'riser.wav' }, { name: 'hit.wav' }, { name: 'hit2.wav' }, { name: 'click.wav' }], { name: 'S' });
  pack.entries[0].duration = 1.5;
  pack.entries[1].duration = 0.5;
  const sum = summarize(pack);
  assert.strictEqual(sum.count, 4);
  assert.strictEqual(sum.groups.riser, 1);
  assert.strictEqual(sum.groups.hit, 2);
  assert.strictEqual(sum.seconds, 2);
  assert.strictEqual(sum.grouped, 4);
});

check('the app exposes the pack entry points', () => {
  const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
  assert.ok(html.includes('id="packBtn"'), 'pack button');
  assert.ok(html.includes('aria-label="Load your own SFX pack"'), 'pack button is labelled');
  assert.ok(html.includes('id="packInput"') && html.includes('webkitdirectory'), 'file and folder picker');
  assert.ok(html.includes('id="packPanel"'), 'pack panel');
  assert.ok(/function applyPack\b/.test(html), 'applyPack');
  assert.ok(/function applyHousePack\b/.test(html), 'applyHousePack');
  assert.ok(/function importPackFiles\b/.test(html), 'importPackFiles');
  assert.ok(html.includes("'sfx-trainer-pack'"), 'persistence key');
  assert.ok(/SFX_PACK/.test(html), 'pack module is loaded');
});

check('a foreign pack never uploads to the shared evidence store', () => {
  const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
  assert.ok(/function externalPackActive\b/.test(html), 'guard exists');
  const flush = html.slice(html.indexOf('async function flushRatings'));
  assert.ok(flush.slice(0, 700).includes('externalPackActive()'), 'flushRatings is guarded');
  const send = html.slice(html.indexOf('async function sendReport'));
  assert.ok(send.slice(0, 700).includes('externalPackActive()'), 'sendReport is guarded');
});

check('playback uses the sound source, not a hardcoded folder', () => {
  const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
  const init = html.slice(html.indexOf('function initAudio'), html.indexOf('function initAudio') + 900);
  assert.ok(init.includes('.src'), 'initAudio reads the entry src');
  assert.ok(!init.includes("new Audio('assets/sfx/'"), 'no hardcoded path in initAudio');
});

check('switching library parks the other ratings and drops the old deck', () => {
  const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
  assert.ok(/function switchRatingStore\b/.test(html), 'rating store swap');
  const apply = html.slice(html.indexOf('function applyPack('), html.indexOf('function applyHousePack('));
  assert.ok(apply.includes('enterLibrary(pack.id)'), 'pack entry switches the store');
  assert.ok(apply.includes('showStart()'), 'a live round is closed');
  const house = html.slice(html.indexOf('function applyHousePack('), html.indexOf('function applyHousePack(') + 900);
  assert.ok(house.includes("enterLibrary('house')"), 'house entry switches the store');
  const swap = html.slice(html.indexOf('function switchRatingStore('), html.indexOf('function enterLibrary('));
  assert.ok(swap.includes('state.session = null'), 'the old deck is dropped');
  assert.ok(swap.includes('state.houseRatings') && swap.includes('state.packRatings'), 'both stores are kept');
});

check('the file picker copies the list before it is cleared', () => {
  const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
  for (const input of ['packInput', 'packDirInput']) {
    const start = html.indexOf(input + ".addEventListener('change'");
    assert.ok(start > 0, input + ' change listener');
    const body = html.slice(start, start + 260);
    const copy = body.indexOf('Array.from(' + input + '.files');
    const clear = body.indexOf(input + ".value = ''");
    assert.ok(copy >= 0, input + ' copies the FileList');
    assert.ok(clear > copy, input + ' clears only after copying');
  }
});

console.log(failures ? failures + ' failure(s)' : 'all checks passed');
process.exit(failures ? 1 : 0);
