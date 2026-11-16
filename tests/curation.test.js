// Curation gate: keep/weed picks from the trainer must reach the pipeline.
// Run from tools/sfx-trainer:  node tests/curation.test.js
const fs = require('fs');
const os = require('os');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const catalog = JSON.parse(fs.readFileSync(path.join(ROOT, 'catalog.json'), 'utf8'));
const { loadCuration } = require(path.join(ROOT, 'playbook', 'curation.js'));

let failures = 0;
function check(name, ok, detail) {
  if (!ok) failures++;
  console.log((ok ? 'PASS' : 'FAIL') + ' | ' + name + (detail ? ' | ' + detail : ''));
}

const SOURCE = path.join(ROOT, 'playbook', 'source');
const FILE = path.join(SOURCE, 'selection-2026-10-28.json');

check('the picks export is kept as evidence', fs.existsSync(FILE), path.relative(ROOT, FILE));

const cur = loadCuration({ selectionDir: SOURCE });
check('the loader finds the newest selection export', !!cur && cur.source.endsWith('selection-2026-10-28.json'),
  cur ? path.relative(ROOT, cur.source) : 'nothing loaded');
check('the counts match the export', !!cur && cur.counts.candidates === 30 && cur.counts.keep === 4 &&
  cur.counts.weed === 26 && cur.counts.open === 0, cur ? JSON.stringify(cur.counts) : '');

const KEEP = ['own-tick-glass.wav', 'own-gear-tick.wav', 'own-sweep-dark.wav', 'own-reveal-scan.wav'];
check('the kept four are the ones picked in the app', !!cur && KEEP.every(n => cur.kept.includes(n)) &&
  cur.kept.length === KEEP.length, cur ? cur.kept.join(', ') : '');

check('kept and weeded never overlap', !!cur && cur.weeded.every(n => !cur.kept.includes(n)),
  cur ? cur.weeded.length + ' weeded' : '');

check('every curated name exists in the catalog', !!cur &&
  [...cur.kept, ...cur.weeded].every(n => !!catalog.sounds[n]),
  cur ? [...cur.kept, ...cur.weeded].filter(n => !catalog.sounds[n]).join(', ') || 'all present' : '');

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'curation-'));
const older = {
  updatedAt: '2026-01-01T00:00:00.000Z',
  counts: { candidates: 1, keep: 1, weed: 0, open: 0 },
  keep: [{ sound: 'own-pop-soft.wav', pick: 'keep' }],
  groups: { pop: [{ sound: 'own-pop-soft.wav', pick: 'keep' }] }
};
const newerReport = {
  version: 7,
  exportedAt: '2026-12-01T00:00:00.000Z',
  curation: {
    updatedAt: '2026-12-01T00:00:00.000Z',
    counts: { candidates: 1, keep: 0, weed: 1, open: 0 },
    keep: [],
    groups: { pop: [{ sound: 'own-click-wood.wav', pick: 'weed' }] }
  }
};
fs.writeFileSync(path.join(tmp, 'selection-old.json'), JSON.stringify(older));
fs.writeFileSync(path.join(tmp, 'report-new.json'), JSON.stringify(newerReport));

const picked = loadCuration({ reportJsonPath: path.join(tmp, 'report-new.json'), selectionDir: tmp });
check('the newest curation wins over an older export', !!picked &&
  picked.source.endsWith('report-new.json') && picked.weeded[0] === 'own-click-wood.wav' && !picked.kept.length,
  picked ? path.basename(picked.source) + ' · keep ' + picked.kept.length + ' · weed ' + picked.weeded.length : 'nothing loaded');

const ignored = loadCuration({ selectionDir: path.join(tmp, 'missing') });
check('a folder with no picks returns nothing', ignored === null, ignored ? 'loaded' : 'null');

console.log(failures ? failures + ' failure(s)' : 'all checks passed');
process.exit(failures ? 1 : 0);
