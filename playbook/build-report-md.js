// Turn a trainer report JSON into the Markdown the playbook parser reads.
// The trainer exports the same numbers it renders, so the markdown is a view
// of the report, not a second computation of it.
const fs = require('fs');
const path = require('path');

const ROOT = __dirname;
const TRAINER = path.resolve(ROOT, '..');
const CATALOG = JSON.parse(fs.readFileSync(path.join(TRAINER, 'catalog.json'), 'utf8'));
const HTML = fs.readFileSync(path.join(TRAINER, 'index.html'), 'utf8');

const REPORT_PATH = process.argv[2]
  ? path.resolve(process.argv[2])
  : path.join(ROOT, 'source', 'report-2026-10-26.json');
const REPORT = JSON.parse(fs.readFileSync(REPORT_PATH, 'utf8'));
const OUT_PATH = process.argv[3]
  ? path.resolve(process.argv[3])
  : path.join(ROOT, 'source', path.basename(REPORT_PATH).replace(/\.json$/, '.md'));

const ANIM_LABEL = Object.fromEntries(Object.entries(CATALOG.animations).map(([id, a]) => [id, a.label]));

function configList(name) {
  const start = HTML.indexOf(name + ': [');
  const body = HTML.slice(start, start + 2000).split(']')[0];
  const out = {};
  const re = /id:\s*'([^']+)'[\s\S]*?label:\s*'([^']+)'/g;
  let m;
  while ((m = re.exec(body))) out[m[1]] = m[2];
  return out;
}
const FLAW_LABEL = configList('flaws');
const LIKE_LABEL = configList('likes');

function fmtTime(sec) {
  sec = Math.max(0, Math.round(Number(sec) || 0));
  const h = Math.floor(sec / 3600);
  const m = Math.floor((sec % 3600) / 60);
  const s = sec % 60;
  if (h) return h + ':' + String(m).padStart(2, '0') + ':' + String(s).padStart(2, '0');
  return m + ':' + String(s).padStart(2, '0');
}
function plural(n, label) {
  if (Number(n) === 1) return label;
  return label + (label === label.toUpperCase() ? 'S' : 's');
}
function tagText(counts, labels) {
  return Object.entries(counts || {})
    .sort((a, b) => b[1] - a[1])
    .map(([id, count]) => (labels[id] || id) + ' ' + count)
    .join(', ');
}

const S = REPORT.summary;
const L = [];
const p = (...xs) => L.push(...xs);

const exported = new Date(REPORT.exportedAt || Date.now());
const date = exported.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });

p('# SFX × caption report', '');
p(date + ' · ' + REPORT.ratings.length + ' ' + plural(REPORT.ratings.length, 'rating') + ' · ' + S.fits + ' ' + plural(S.fits, 'fit') +
  ' · ' + S.notForText + ' not-for-text · ' + fmtTime(REPORT.sessionSeconds) + ' · ' + S.notes + ' ' + plural(S.notes, 'note') +
  ' · mean ' + (S.mean == null ? '—' : S.mean.toFixed(1)) + '/10', '');
p('## References', '');
p('Every rating in the JSON keeps both references. Texts use `catalog.json#captions/<id>` plus `catalog.json#animations/<id>` and `catalog.json#typographyStyles/<id>`; sounds use `assets/sfx/<file>` plus `catalog.json#sounds/<file>`.', '');
p('Report `' + REPORT.reportId + '` · device `' + REPORT.deviceId + '` · exported ' + (REPORT.exportedAt || 'unknown') + '.', '');

if (REPORT.curation && REPORT.curation.counts) {
  const cur = REPORT.curation;
  const keep = Array.isArray(cur.keep) ? cur.keep : [];
  p('## Selection curation', '');
  p(cur.counts.candidates + ' candidates · ' + cur.counts.keep + ' kept · ' + cur.counts.weed + ' weeded · ' +
    cur.counts.open + ' open · updated ' + (cur.updatedAt || 'unknown') + '.', '');
  if (keep.length) {
    p('Kept: ' + keep.map(k => '**' + k.sound + '** (' + k.group + ')').join(', ') + '.', '');
  }
  const weeded = [];
  Object.values(cur.groups || {}).forEach(rows => {
    (rows || []).forEach(r => {
      if (cur.counts && r && r.pick === 'weed') weeded.push(r);
    });
  });
  if (weeded.length) {
    p('Weeded in this export: ' + weeded.map(r => r.sound + ' (' + r.group + ')').join(', ') + '.', '');
    weeded.filter(r => r.note).forEach(r => p('- ' + r.sound + ': "' + r.note + '"'));
    if (weeded.some(r => r.note)) p('');
  }
  p('');
}

p('## Sound verdicts', '');
Object.entries(S.bySound).forEach(([name, d]) => {
  p('- ' + name + ' — **' + d.statusLabel + '** · audio: `' + d.path + '` · ref `' + d.catalogRef + '`.');
});
p('');

p('## What fits', '');
if (S.choose.length) {
  S.choose.forEach(c => {
    p('- ' + c.animation + ' → ' + c.sound + ' ' + c.mean.toFixed(1) + '/10 · fits ' + c.fits + '/' + c.n);
    p('  audio: `' + c.audioPath + '` · ref `' + c.audioRef + '`');
    if (c.exampleTextRef) {
      p('  text: "' + c.exampleTextRef.captionPlain + '" · ' + c.exampleTextRef.captionId +
        ' · ref `' + c.exampleTextRef.captionRef + '` · animation `' + c.exampleTextRef.animationRef + '`');
    }
  });
} else {
  p('No fits logged yet.');
}
p('');

p('## What worked', '');
p(Object.entries(S.likes).map(([id, count]) => (LIKE_LABEL[id] || id) + ' ' + count).join(' · ') || 'No positive tags yet.');
p('');
p('## What bothers me most', '');
p(Object.entries(S.complaints).sort((a, b) => b[1] - a[1]).map(([id, count]) => (FLAW_LABEL[id] || id) + ' ' + count).join(' · ') || 'No flaw tagged.');
p('');

p('## Pack shortlist', '');
p('Pack decision is separate from text fit. Threshold: ' + REPORT.pack.thresholds.keep + '+ keep, ' +
  REPORT.pack.thresholds.maybe + '–' + (REPORT.pack.thresholds.keep - 1) + ' maybe, ' + (REPORT.pack.thresholds.maybe - 1) + ' or below cut.');
p('Counts: ' + REPORT.pack.counts.keep + ' keep · ' + REPORT.pack.counts.maybe + ' maybe · ' +
  REPORT.pack.counts.cut + ' cut · ' + REPORT.pack.counts.unrated + ' unrated.', '');
REPORT.pack.pack.forEach(e => {
  p('- ' + e.sound + ' — pack ' + e.packScore + '/10 · audio: `' + e.path + '` · ref `' + e.catalogRef + '`' +
    (e.origin ? ' · ' + e.origin : '') + (e.license ? ' · ' + e.license : ''));
});
p('');

p('## Model prior', '');
p('When I tapped IT FITS, the model had ranked the sound #' + S.model.fitsAvgRank + '/' + S.model.librarySize + ' on average (n=' +
  S.model.fitsN + ', top-3 ' + Math.round(S.model.fitsTop3 * 100) + '%). Marked off: #' + S.model.offAvgRank + '/' + S.model.librarySize +
  ' (n=' + S.model.offN + ', top-3 ' + Math.round(S.model.offTop3 * 100) + '%).', '');

p('## How to use this', '');
p('Choose from "What fits" first. Parked sounds are removed from future rounds while at least four sounds remain, but they are not deleted; WATCH is a caution, not a ban. A fit blocks a park. Use the `textRef` and `audioRef` on each rating to trace the exact caption and file behind every number.', '');

p('## Typography', '');
Object.entries(S.byStyle).forEach(([id, d]) => {
  p('### ' + d.label + ' — ' + d.n + ' ' + plural(d.n, 'rating') + ', ' + d.fits + ' ' + plural(d.fits, 'fit') +
    (d.mean == null ? '' : ', mean ' + d.mean.toFixed(1) + '/10'));
  p('Reference: `' + d.ref + '`');
  d.sounds.forEach(sd => {
    p('- ' + sd.sound + ' — ' + sd.mean.toFixed(1) + '/10 (n=' + sd.n + ') · fits ' + sd.fits + '/' + sd.n);
  });
  p('');
});

const notesByAnimation = new Map();
REPORT.ratings.forEach(r => {
  if (!r.note) return;
  if (!notesByAnimation.has(r.animation)) notesByAnimation.set(r.animation, []);
  notesByAnimation.get(r.animation).push(r);
});

Object.entries(S.byAnimation).forEach(([id, d]) => {
  p('');
  p('## ' + d.label + ' — ' + d.n + ' ' + plural(d.n, 'rating') + ', ' + d.fits + ' ' + plural(d.fits, 'fit') +
    (d.mean == null ? '' : ', mean ' + d.mean.toFixed(1) + '/10'));
  p('Reference: `' + d.ref + '`');
  if (!d.sounds.length) {
    p('No ratings yet.');
    return;
  }
  d.sounds.forEach((sd, i) => {
    const flaws = tagText(sd.flaws, FLAW_LABEL);
    const liked = tagText(sd.likes, LIKE_LABEL);
    const tags = [flaws, liked].filter(Boolean).join(' · ');
    const fitPart = sd.fits ? 'fits ' + sd.fits + '/' + sd.n + ', ' : '';
    p((i + 1) + '. ' + sd.sound + ' — ' + sd.mean.toFixed(1) + '/10 (n=' + sd.n + ') · ' + fitPart + (tags || ('no flaw tagged ' + sd.clean)));
    p('   audio: `' + sd.path + '` · ref `' + sd.audioRef + '`');
  });
  if (d.sounds.length > 1) {
    const low = d.sounds[d.sounds.length - 1];
    if (!low.fits) {
      const flaws = tagText(low.flaws, FLAW_LABEL);
      p('LOWEST HERE: ' + low.sound + ' — ' + low.mean.toFixed(1) + '/10 (n=' + low.n + ') · ' + (flaws || ('no flaw tagged ' + low.clean)));
    }
  }
  const notes = notesByAnimation.get(id) || [];
  if (notes.length) {
    p('Notes:');
    notes.forEach(n => {
      p('- "' + String(n.note).replace(/"/g, '\\"') + '" — ' + n.sound + ' · ' + n.captionId +
        ' (ref ' + n.captionRef + ') · audio ref ' + n.audioRef.path);
    });
  }
});

fs.writeFileSync(OUT_PATH, L.join('\n') + '\n');
console.log('Wrote ' + OUT_PATH);
console.log('ratings', REPORT.ratings.length, '| fits', S.fits, '| notes', S.notes, '| animations', Object.keys(S.byAnimation).length);
