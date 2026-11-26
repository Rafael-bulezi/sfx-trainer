// Build the typography verdict from a trainer report.
//
// The verdict is measured, not chosen: every band below is computed from the
// ratings in the report, so the doc, the app panel and the exported report
// cannot drift apart.
//
//   node playbook/build-typography-verdict.js [report.json] [--out file.md]
const fs = require('fs');
const path = require('path');

const ROOT = __dirname;
const TRAINER = path.resolve(ROOT, '..');
const CATALOG = JSON.parse(fs.readFileSync(path.join(TRAINER, 'catalog.json'), 'utf8'));

const argv = process.argv.slice(2);
const flag = name => {
  const i = argv.indexOf(name);
  return i >= 0 ? argv[i + 1] : null;
};
const REPORT_PATH = argv.find(a => !a.startsWith('--') && a.endsWith('.json'))
  ? path.resolve(argv.find(a => !a.startsWith('--') && a.endsWith('.json')))
  : path.join(ROOT, 'source', 'report-2026-10-26.json');
const OUT_PATH = flag('--out') ? path.resolve(flag('--out')) : path.join(ROOT, 'typography-verdict.md');
const REPORT_REL = path.relative(ROOT, REPORT_PATH).replace(/\\/g, '/');
const REPORT_DATE = (path.basename(REPORT_PATH).match(/(\d{4}-\d{2}-\d{2})/) || [])[1] || 'unknown';

// The bands. The app uses the same thresholds in typographyVerdict().
const BANDS = [
  { id: 'works', label: 'WORKS', minMean: 5.0, minN: 10, advice: 'Use it by default.' },
  { id: 'usable', label: 'USABLE', minMean: 4.0, minN: 10, advice: 'Use it with restraint.' },
  { id: 'weak', label: 'WEAK', minMean: 0, minN: 10, advice: 'Avoid it for now.' }
];

function verdictOf(d) {
  const n = d ? d.n : 0;
  if (!n) return { id: 'nodata', label: 'NO DATA', advice: 'Not rated yet.' };
  if (n < 10) return { id: 'thin', label: 'THIN DATA', advice: 'Only ' + n + ' ratings, keep testing.' };
  for (const b of BANDS) {
    if (d.mean >= b.minMean) return { id: b.id, label: b.label, advice: b.advice };
  }
  return { id: 'weak', label: 'WEAK', advice: 'Avoid it for now.' };
}

const report = JSON.parse(fs.readFileSync(REPORT_PATH, 'utf8'));
const byStyle = report.summary.byStyle;
const styles = CATALOG.typographyStyles.map(st => {
  const d = byStyle[st.id] || { n: 0, fits: 0, mean: null, notForText: 0 };
  return {
    id: st.id,
    label: st.label,
    note: st.note || '',
    ref: st.ref || ('catalog.json#typographyStyles/' + st.id),
    n: d.n,
    fits: d.fits,
    notForText: d.notForText,
    mean: d.mean,
    verdict: verdictOf(d)
  };
});

const order = { works: 0, usable: 1, weak: 2, thin: 3, nodata: 4 };
const ranked = styles.slice().sort((a, b) => order[a.verdict.id] - order[b.verdict.id] || (b.mean || 0) - (a.mean || 0));
const winners = ranked.filter(s => s.verdict.id === 'works').map(s => s.label);
const keepClear = ranked.filter(s => s.verdict.id === 'usable').map(s => s.label);
const avoid = ranked.filter(s => s.verdict.id === 'weak').map(s => s.label);

const lines = [];
lines.push('# Typography verdict');
lines.push('');
lines.push('Generated from `' + REPORT_REL + '` (' + REPORT_DATE + ') by `playbook/build-typography-verdict.js`. Every number is read from the report; nothing here is typed in by hand.');
lines.push('');
lines.push('## Bands');
lines.push('');
lines.push('| Band | Rule | Meaning |');
lines.push('| --- | --- | --- |');
lines.push('| WORKS | mean 5.0 or higher, at least 10 ratings | Use it by default |');
lines.push('| USABLE | mean 4.0 to 4.9, at least 10 ratings | Use it with restraint |');
lines.push('| WEAK | mean below 4.0, at least 10 ratings | Avoid it for now |');
lines.push('| THIN DATA | fewer than 10 ratings | Not enough evidence yet |');
lines.push('| NO DATA | no ratings | Not rated |');
lines.push('');
lines.push('## The verdict');
lines.push('');
lines.push('| Style | Verdict | Mean | Ratings | Fits | Not for text | Note |');
lines.push('| --- | --- | --- | --- | --- | --- | --- |');
for (const s of ranked) {
  lines.push('| ' + s.label + ' | **' + s.verdict.label + '** | ' +
    (s.mean == null ? '—' : s.mean.toFixed(2)) + ' | ' + s.n + ' | ' + s.fits + ' | ' + s.notForText + ' | ' + s.note + ' |');
}
lines.push('');
lines.push('## What to use');
lines.push('');
lines.push('- **Use by default:** ' + (winners.length ? winners.join(', ') : 'nothing yet'));
lines.push('- **Usable, with restraint:** ' + (keepClear.length ? keepClear.join(', ') : 'nothing yet'));
lines.push('- **Avoid for now:** ' + (avoid.length ? avoid.join(', ') : 'nothing yet'));
lines.push('');
lines.push('## Reference');
lines.push('');
for (const s of styles) {
  lines.push('- ' + s.label + ' — `' + s.ref + '` · ' + s.verdict.advice);
}
lines.push('');

fs.writeFileSync(OUT_PATH, lines.join('\n'));
console.log('typography verdict written to ' + OUT_PATH);
console.log('  works: ' + (winners.join(', ') || 'none'));
console.log('  usable: ' + (keepClear.join(', ') || 'none'));
console.log('  weak: ' + (avoid.join(', ') || 'none'));
