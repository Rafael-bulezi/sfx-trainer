// Licence gate: every catalogued sound must be shippable and present.
// Run from tools/sfx-trainer:  node tests/library.test.js
const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const catalog = JSON.parse(fs.readFileSync(path.join(ROOT, 'catalog.json'), 'utf8'));
const sounds = Object.entries(catalog.sounds || {});

const ALLOWED = [
  'Original synthesis - owned, no third-party samples',
  'Pixabay Content License',
  'CC0 1.0 Universal',
  'CC BY 4.0',
  'Commercial Royalty-Free (No Attribution)',
  'Commercial Royalty-Free (Film Crux)',
  'CC0 1.0 Public Domain (Kenney)',
  'Mixkit Free Sound Effects License',
  'Reference-only (Isolated from Reels - no commercial licence)',
  'Reference-only (Quarantine / Epidemic Sound - no commercial licence)'
];

let failures = 0;
function check(name, ok, detail) {
  if (!ok) failures++;
  console.log((ok ? 'PASS' : 'FAIL') + ' | ' + name + (detail ? ' | ' + detail : ''));
}

check('catalog carries sounds', sounds.length > 0, sounds.length + ' sounds');

const undocumented = sounds.filter(([, s]) => /not documented/i.test(s.license || ''));
check('no sound has undocumented licence terms', undocumented.length === 0,
  undocumented.map(([n]) => n).join(', ') || 'none');

const badLicence = sounds.filter(([, s]) => !ALLOWED.includes(s.license || ''));
check('every licence is on the allowed list', badLicence.length === 0,
  badLicence.map(([n, s]) => n + ' [' + (s.license || 'none') + ']').join(', ') || 'none');

const missing = sounds.filter(([, s]) => !fs.existsSync(path.join(ROOT, s.path)));
check('every catalogued file exists', missing.length === 0,
  missing.map(([n]) => n).join(', ') || 'none');

const orphans = fs.readdirSync(path.join(ROOT, 'assets', 'sfx'))
  .filter(f => f.toLowerCase().endsWith('.wav'))
  .filter(f => !sounds.some(([, s]) => path.basename(s.path) === f));
check('no uncatalogued wav sits in the active folder', orphans.length === 0,
  orphans.join(', ') || 'none');

check('every sound carries a description note', sounds.every(([, s]) => (s.note || '').trim().length >= 12),
  sounds.filter(([, s]) => (s.note || '').trim().length < 12).map(([n]) => n).join(', ') || 'none');

console.log(failures ? failures + ' failure(s)' : 'all checks passed');
process.exit(failures ? 1 : 0);
