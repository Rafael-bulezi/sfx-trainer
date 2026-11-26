// Refresh the trainer evidence: pull the newest report, rebuild the text map and
// both verdicts, gate what came out, and record the build in playbook/state.json.
//
//   node playbook/refresh.js                    pull, rebuild, gate, record
//   node playbook/refresh.js --no-pull          rebuild from the newest local report
//   node playbook/refresh.js --report <file>    rebuild from a specific report
//   node playbook/refresh.js --allow-smaller    accept a report with fewer taps
const { execFileSync } = require('child_process');
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');

const ROOT = __dirname;
const TRAINER = path.resolve(ROOT, '..');
const REPO = path.resolve(TRAINER, '..', '..');
const argv = process.argv.slice(2);
const hasFlag = name => argv.includes(name);
const flagValue = name => {
  const i = argv.indexOf(name);
  return i >= 0 ? argv[i + 1] : null;
};

const SHIP_LICENCE = /original synthesis|pixabay|cc0|cc by/i;
const errors = [];
const fail = message => {
  console.error('\nrefresh stopped: ' + message);
  process.exit(1);
};
const rel = file => path.relative(REPO, file).replace(/\\/g, '/');
const sha = file => crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex');
function run(label, file, args) {
  console.log('\n== ' + label);
  execFileSync(process.execPath, [file, ...args], { stdio: 'inherit' });
}

if (!hasFlag('--no-pull')) run('pull', path.join(TRAINER, 'server', 'pull.js'), ['--reports', '10']);

let reportPath = flagValue('--report') ? path.resolve(flagValue('--report')) : null;
if (!reportPath) {
  const sourceDir = path.join(ROOT, 'source');
  const reports = fs.readdirSync(sourceDir)
    .filter(name => /^report-\d{4}-\d{2}-\d{2}\.json$/.test(name))
    .sort();
  if (!reports.length) fail('no report-YYYY-MM-DD.json under playbook/source; pass --report <file>');
  reportPath = path.join(sourceDir, reports[reports.length - 1]);
}
if (!fs.existsSync(reportPath)) fail('report not found: ' + reportPath);
const reportDate = (path.basename(reportPath).match(/(\d{4}-\d{2}-\d{2})/) || [])[1] || 'unknown';
const report = JSON.parse(fs.readFileSync(reportPath, 'utf8'));

/* ---- the report has to look like a report before anything is built from it ---- */
if (!Array.isArray(report.ratings) || !report.ratings.length) errors.push('report.ratings is missing or empty');
if (typeof report.version !== 'number') errors.push('report.version is not a number');
if (!report.exportedAt) errors.push('report.exportedAt is missing');
if (!report.summary) errors.push('report.summary is missing');
else {
  if (!report.summary.byAnimation || !Object.keys(report.summary.byAnimation).length) errors.push('summary.byAnimation is empty');
  if (!report.summary.byStyle || !Object.keys(report.summary.byStyle).length) errors.push('summary.byStyle is empty');
  if (typeof report.summary.fits !== 'number') errors.push('summary.fits is not a number');
}
const first = Array.isArray(report.ratings) && report.ratings[0];
if (first && (!first.animation || !first.sound || typeof first.score !== 'number')) {
  errors.push('rating rows no longer carry animation/sound/score');
}
if (errors.length) {
  console.error('refresh stopped: report schema changed\n  ' + errors.join('\n  '));
  process.exit(1);
}

/* ---- the tap count may not drop without an explicit override ---- */
const mapPath = path.join(ROOT, 'text-sfx-map.json');
const prevMap = fs.existsSync(mapPath) ? JSON.parse(fs.readFileSync(mapPath, 'utf8')) : null;
const prevTaps = prevMap && prevMap.source ? prevMap.source.ratings : 0;
if (prevTaps && report.ratings.length < prevTaps && !hasFlag('--allow-smaller')) {
  fail('taps dropped from ' + prevTaps + ' to ' + report.ratings.length +
    '; pass --allow-smaller if that is real');
}

/* ---- rebuild ---- */
run('report markdown', path.join(ROOT, 'build-report-md.js'), [reportPath]);
const mdPath = reportPath.replace(/\.json$/, '.md');
// The fullest report is the evidence base; curation can arrive in any report
// (the Selection page sends a small one), so hand build-map the newest one that carries picks.
const { fromPayload } = require('./curation.js');
const curatedReports = fs.readdirSync(path.join(ROOT, 'source'))
  .filter(name => /^report-\d{4}-\d{2}-\d{2}(?:-rep-[a-z0-9]+)?\.json$/.test(name))
  .map(name => {
    const file = path.join(ROOT, 'source', name);
    try {
      const json = JSON.parse(fs.readFileSync(file, 'utf8'));
      const cur = fromPayload(json);
      return cur ? { file, at: Date.parse(cur.updatedAt || json.exportedAt) || 0 } : null;
    } catch (e) { return null; }
  })
  .filter(Boolean)
  .sort((a, b) => b.at - a.at);
const curationArgs = curatedReports.length ? ['--curation', curatedReports[0].file] : [];
run('text map', path.join(ROOT, 'build-map.js'), [mdPath, ...curationArgs]);
const mapMdPath = mapPath.replace(/\.json$/, '.md');
fs.copyFileSync(mapPath, path.join(ROOT, 'text-sfx-map.prev.json'));
fs.copyFileSync(mapMdPath, path.join(ROOT, 'text-sfx-map.prev.md'));
run('overlay verdict', path.join(ROOT, 'build-overlay-verdict.js'), [reportPath]);
run('typography verdict', path.join(ROOT, 'build-typography-verdict.js'), [reportPath]);

/* ---- gate the outputs ---- */
const catalog = JSON.parse(fs.readFileSync(path.join(TRAINER, 'catalog.json'), 'utf8'));
const map = JSON.parse(fs.readFileSync(mapPath, 'utf8'));
const retired = new Set((map.retiredSounds || []).map(r => r.sound));
const weeded = new Set((map.curation && map.curation.weeded) || []);

function checkSound(sound, where) {
  const meta = catalog.sounds[sound];
  if (!meta) return errors.push(where + ': ' + sound + ' is not in the catalog');
  if (!SHIP_LICENCE.test(String(meta.license || meta.licence || ''))) {
    errors.push(where + ': ' + sound + ' has no shippable licence');
  }
  if (!fs.existsSync(path.join(TRAINER, meta.path))) errors.push(where + ': ' + sound + ' is missing ' + meta.path);
  if (retired.has(sound)) errors.push(where + ': ' + sound + ' is retired evidence but appears in a recommendation');
  if (weeded.has(sound)) errors.push(where + ': ' + sound + ' was weeded on the Selection page but appears in a recommendation');
}
for (const animation of map.animations) {
  for (const row of [...animation.picks, ...animation.backups]) checkSound(row.sound, animation.id);
}
for (const pair of map.provenPairs || []) checkSound(pair.sound, 'proven pair');
for (const style of map.typography || []) {
  for (const row of style.recommended) checkSound(row.sound, 'typography ' + style.label);
}
if (map.source.report !== path.relative(ROOT, mdPath).replace(/\\/g, '/')) {
  errors.push('map source.report does not point at ' + path.basename(mdPath));
}
if (map.source.sha256 !== sha(mdPath)) errors.push('map source.sha256 does not match the report markdown');
if (map.source.ratings !== report.ratings.length) {
  errors.push('map counts ' + map.source.ratings + ' taps, report has ' + report.ratings.length);
}

const cuesPath = path.join(ROOT, 'overlay-cues.json');
const cues = JSON.parse(fs.readFileSync(cuesPath, 'utf8'));
if (!cues.length) errors.push('overlay-cues.json is empty');
for (const cue of cues) {
  if (!catalog.sounds[cue.id + '.wav']) errors.push('overlay cue ' + cue.id + ' is not in the catalog');
  if (!fs.existsSync(path.join(REPO, cue.file))) errors.push('overlay cue ' + cue.id + ' has no file at ' + cue.file);
}
if (map.licences && map.licences.shippable !== map.licences.catalog) {
  errors.push('licence gate excludes ' + (map.licences.catalog - map.licences.shippable) + ' catalog sounds');
}

/* ---- record ---- */
const typographyPath = path.join(ROOT, 'typography-verdict.md');
const overlayPath = path.join(ROOT, 'overlay-sfx-verdict.md');
const state = {
  ok: errors.length === 0,
  generatedAt: new Date().toISOString(),
  report: rel(reportPath),
  reportId: report.reportId || null,
  reportDate,
  taps: map.source.ratings,
  pairs: map.animations.reduce((n, a) => n + (a.pairs || 0), 0) +
    map.animations.reduce((n, a) => n + (a.retiredRows || []).length + (a.weededRows || []).length, 0),
  livePairs: map.animations.reduce((n, a) => n + a.pairs, 0),
  weededPairs: map.animations.reduce((n, a) => n + (a.weededRows || []).length, 0),
  usablePairs: map.source.usablePairs,
  coverage: map.animations.map(a => ({ id: a.id, pairs: a.pairs, taps: a.taps, verdict: a.verdict })),
  animations: {
    rated: map.animations.filter(a => a.pairs).length,
    total: Object.keys(catalog.animations).length
  },
  sounds: {
    rated: Object.values(map.sounds).filter(s => s.ratings > 0).length,
    total: Object.keys(catalog.sounds).length,
    retiredEvidence: retired.size
  },
  licences: map.licences ? map.licences.counts : null,
  curation: map.curation ? {
    source: map.curation.source,
    updatedAt: map.curation.updatedAt,
    counts: map.curation.counts,
    kept: map.curation.kept,
    weeded: map.curation.weeded
  } : null,
  previous: prevMap && prevMap.source
    ? { report: rel(path.resolve(ROOT, prevMap.source.report)), taps: prevMap.source.ratings }
    : null,
  deltaTaps: prevMap && prevMap.source ? map.source.ratings - prevMap.source.ratings : null,
  statusMoves: map.delta ? map.delta.statusMoves.length : 0,
  gates: errors,
  outputs: {
    reportMd: { file: rel(mdPath), sha256: sha(mdPath) },
    mapJson: { file: rel(mapPath), sha256: sha(mapPath) },
    mapMd: { file: rel(mapMdPath), sha256: sha(mapMdPath) },
    overlayVerdict: { file: rel(overlayPath), sha256: sha(overlayPath) },
    overlayCues: { file: rel(cuesPath), sha256: sha(cuesPath) },
    typographyVerdict: { file: rel(typographyPath), sha256: sha(typographyPath) }
  }
};
fs.writeFileSync(path.join(ROOT, 'state.json'), JSON.stringify(state, null, 2) + '\n');

console.log('\n== state');
console.log('report   ' + state.report + ' · ' + state.taps + ' taps' +
  (state.deltaTaps == null ? '' : ' (previous ' + state.previous.taps + ', ' + (state.deltaTaps >= 0 ? '+' : '') + state.deltaTaps + ')'));
console.log('map      ' + state.pairs + ' pairs · ' + state.usablePairs + ' usable · ' +
  state.animations.rated + '/' + state.animations.total + ' animations · ' +
  state.sounds.rated + '/' + state.sounds.total + ' sounds · ' + state.sounds.retiredEvidence + ' retired');
console.log('licences ' + Object.entries(state.licences || {}).map(([k, v]) => v + ' ' + k).join(', '));
if (state.curation) {
  console.log('curation ' + state.curation.counts.keep + ' kept · ' + state.curation.counts.weed + ' weeded · from ' +
    state.curation.source);
}
console.log('gates    ' + (errors.length ? 'FAILED' : 'passed'));

if (errors.length) {
  console.error('\n' + errors.map(e => '  - ' + e).join('\n'));
  process.exit(1);
}
