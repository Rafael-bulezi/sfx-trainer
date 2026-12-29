'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.resolve(__dirname, '..');
const { loadAppHtml } = require('./helpers/load-app-sources');
const catalog = JSON.parse(fs.readFileSync(path.join(ROOT, 'catalog.json'), 'utf8'));
const packIndex = JSON.parse(fs.readFileSync(path.join(ROOT, 'packs', 'index.json'), 'utf8'));
const mostUsed = JSON.parse(fs.readFileSync(path.join(ROOT, 'packs', 'rensei-most-used.json'), 'utf8'));
const sfxPack = JSON.parse(fs.readFileSync(path.join(ROOT, 'packs', 'rensei-sfx-pack.json'), 'utf8'));
const html = loadAppHtml(ROOT);
const timelineJs = fs.readFileSync(path.join(ROOT, 'timeline.js'), 'utf8');

test('house catalog remains untouched at 341 sounds with zero Rensei entries', () => {
  const keys = Object.keys(catalog.sounds || {});
  assert.equal(keys.length, 341);
  assert.equal(keys.filter(k => k.includes('rensei')).length, 0);
});

test('packs/index.json registers both isolated reference packs', () => {
  assert.equal(packIndex.packs.length, 2);
  const byId = Object.fromEntries(packIndex.packs.map(p => [p.id, p]));
  assert.equal(byId['rensei-most-used'].count, 45);
  assert.equal(byId['rensei-most-used'].referenceOnly, true);
  assert.equal(byId['rensei-sfx-pack'].count, 2924);
  assert.equal(byId['rensei-sfx-pack'].referenceOnly, true);
});

test('every entry in both Rensei manifests exists on disk under assets/sfx and is reference-only', () => {
  for (const [pack, expectedCount, expectedDir] of [
    [mostUsed, 45, path.join('assets', 'sfx', 'rensei-most-used')],
    [sfxPack, 2924, path.join('assets', 'sfx', 'rensei-pack')]
  ]) {
    const entries = Object.entries(pack.sounds || {});
    assert.equal(entries.length, expectedCount);
    const seenIds = new Set();
    for (const [key, s] of entries) {
      assert.ok(!seenIds.has(key), 'Duplicate key: ' + key);
      seenIds.add(key);
      assert.ok(!key.includes('..') && !s.path.includes('..'), 'Path traversal in ' + key);
      assert.ok(/^Reference-only/i.test(s.license || ''), 'Expected Reference-only licence for ' + key);
      const normRel = path.normalize(s.path);
      assert.ok(normRel.startsWith(expectedDir + path.sep), 'Unexpected path root: ' + s.path);
      assert.ok(fs.existsSync(path.join(ROOT, normRel)), 'Missing file: ' + s.path);
      if (s.duration !== null) {
        assert.ok(Number.isFinite(s.duration) && s.duration > 0, 'Invalid duration for ' + key);
      }
      assert.ok(Number.isFinite(s.onsetSec) && s.onsetSec >= 0, 'Invalid onsetSec for ' + key);
    }
  }
  // z_Other must be excluded from the lazy-loaded pack
  const zOtherHits = Object.values(sfxPack.sounds).filter(s => s.category === 'z_Other');
  assert.equal(zOtherHits.length, 0);
});

test('timeline.js resolves SFX_EXTRA_SOUNDS without polluting SFX_CATALOG', () => {
  assert.ok(timelineJs.includes('window.SFX_EXTRA_SOUNDS'), 'timeline.js must check window.SFX_EXTRA_SOUNDS');
  assert.ok(timelineJs.includes('extra && extra[raw]'), 'resolveSoundMeta must inspect extra');
  assert.ok(timelineJs.includes('extra && extra[pathOrId]'), 'resolveFetchUrl must inspect extra');
});

test('index.html lazy-loads both Rensei packs in Selection and Editor with pagination', () => {
  assert.ok(html.includes("id: 'rensei-most-used'"));
  assert.ok(html.includes("id: 'rensei-sfx-pack'"));
  assert.ok(html.includes('data-kind="ref:rensei-most-used"'));
  assert.ok(html.includes('data-kind="ref:rensei-sfx-pack"'));
  assert.ok(html.includes('id="edRefCatSelect"'));
  assert.ok(html.includes('data-sel-more="1"'));
  assert.ok(html.includes('data-ed-more="1"'));
  assert.ok(html.includes('function ensureRefPackLoaded('));
  assert.ok(html.includes('state.refPicks'));
});
