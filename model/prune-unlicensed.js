// Remove sounds whose licence terms are not documented.
//
// The files move to assets/sfx/_retired/ (kept as reference for synthesising our
// own), and the catalog entry is dropped so the app can never deal them again.
// Run from tools/sfx-trainer:  node model/prune-unlicensed.js
const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const CATALOG_JSON = path.join(ROOT, 'catalog.json');
const CATALOG_JS = path.join(ROOT, 'catalog.js');
const SOUND_DIR = path.join(ROOT, 'assets', 'sfx');
const RETIRED = path.join(SOUND_DIR, '_retired');

const catalog = JSON.parse(fs.readFileSync(CATALOG_JSON, 'utf8'));
const doomed = Object.entries(catalog.sounds).filter(([, s]) => /not documented/i.test(s.license || ''));

if (!doomed.length) {
  console.log('nothing to prune');
  process.exit(0);
}

fs.mkdirSync(RETIRED, { recursive: true });

const moved = [];
for (const [name, sound] of doomed) {
  const from = path.join(ROOT, sound.path);
  const to = path.join(RETIRED, name);
  if (fs.existsSync(from)) fs.renameSync(from, to);
  delete catalog.sounds[name];
  moved.push({ sound: name, licence: sound.license, origin: sound.origin, from: sound.path, to: path.relative(ROOT, to).replace(/\\/g, '/') });
}

const retiredReadme = [
  '# Retired sounds — do not use in a render',
  '',
  'These files came from a creator pack whose licence terms are not documented.',
  'They are kept on disk as reference for synthesising our own library, never as',
  'shippable audio. No catalog entry points here and the app cannot deal them.',
  '',
  '| sound | licence |',
  '| --- | --- |',
  ...moved.map(m => '| `' + m.sound + '` | ' + m.licence + ' |'),
  ''
].join('\n');
fs.writeFileSync(path.join(RETIRED, 'README.md'), retiredReadme);

catalog.version = 9;
catalog.updatedAt = new Date().toISOString().slice(0, 10);
catalog.note = 'Version 9 removes the 23 undocumented-licence creator-pack sounds; the files are retired under assets/sfx/_retired/.';

fs.writeFileSync(CATALOG_JSON, JSON.stringify(catalog, null, 2) + '\n');
const js = 'window.SFX_CATALOG = ' + JSON.stringify(catalog, null, 2).replace(/\n/g, '\r\n') + ';\r\n';
fs.writeFileSync(CATALOG_JS, js);

const log = { prunedAt: new Date().toISOString(), removed: moved.length, remaining: Object.keys(catalog.sounds).length, moved };
fs.writeFileSync(path.join(__dirname, 'prune-log.json'), JSON.stringify(log, null, 2) + '\n');

console.log('removed ' + moved.length + ' sounds, ' + Object.keys(catalog.sounds).length + ' remain');
moved.forEach(m => console.log('  ' + m.sound));
