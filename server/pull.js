const fs = require('fs');
const path = require('path');

const root = path.join(__dirname, '..');
const workerUrl = process.env.SFX_SYNC_URL || 'https://sfx-trainer-sync.bulezi-watch7q.workers.dev';

const argv = process.argv.slice(2);
const flag = name => {
  const i = argv.indexOf(name);
  return i >= 0 ? argv[i + 1] : null;
};
// --reports N also downloads the newest N full report bodies into playbook/source/.
const fullCount = Math.max(0, Math.min(10, Number(flag('--reports')) || 0));

function adminKey() {
  if (process.env.ADMIN_KEY) return process.env.ADMIN_KEY;
  const envFile = path.join(__dirname, '.dev.vars');
  if (!fs.existsSync(envFile)) {
    throw new Error('Set ADMIN_KEY or create server/.dev.vars with ADMIN_KEY=...');
  }
  const line = fs.readFileSync(envFile, 'utf8').split(/\r?\n/).find(row => row.startsWith('ADMIN_KEY='));
  if (!line) throw new Error('ADMIN_KEY missing from server/.dev.vars');
  return line.slice('ADMIN_KEY='.length).trim();
}

async function get(pathname) {
  const response = await fetch(workerUrl + pathname, {
    headers: { Authorization: 'Bearer ' + adminKey() }
  });
  if (!response.ok) throw new Error(pathname + ' returned ' + response.status + ': ' + await response.text());
  return response.json();
}

async function main() {
  const date = new Date().toLocaleDateString('en-CA');
  const outDir = path.join(root, 'playbook', 'community');
  fs.mkdirSync(outDir, { recursive: true });

  const ratings = await get('/api/ratings?limit=10000');
  const reports = await get('/api/reports?limit=100');
  const manifests = await get('/api/manifests?limit=100');
  const summary = await get('/api/summary');

  const ratingFile = path.join(outDir, 'ratings-' + date + '.json');
  const reportFile = path.join(outDir, 'reports-' + date + '.json');
  const manifestFile = path.join(outDir, 'manifests-' + date + '.json');
  const summaryFile = path.join(outDir, 'summary-' + date + '.json');
  fs.writeFileSync(ratingFile, JSON.stringify(ratings, null, 2) + '\n');
  fs.writeFileSync(reportFile, JSON.stringify(reports, null, 2) + '\n');
  fs.writeFileSync(manifestFile, JSON.stringify(manifests, null, 2) + '\n');
  fs.writeFileSync(summaryFile, JSON.stringify(summary, null, 2) + '\n');

  console.log('ratings', ratings.count, '->', ratingFile);
  console.log('reports', reports.reports.length, '->', reportFile);
  console.log('manifests', manifests.manifests.length, '->', manifestFile);
  console.log('summary ->', summaryFile);

  if (fullCount) {
    const sourceDir = path.join(root, 'playbook', 'source');
    fs.mkdirSync(sourceDir, { recursive: true });
    // Every report is archived under its id; the day file keeps the fullest report,
    // so a small follow-up send (picks, one new rating) cannot erase the evidence base.
    const bestByDay = new Map();
    for (const meta of reports.reports.slice(0, fullCount)) {
      if (!meta.ratings_n) {
        console.log('report', meta.id, 'skipped: 0 ratings');
        continue;
      }
      const full = await get('/api/reports?id=' + encodeURIComponent(meta.id));
      const report = full.report;
      if (!report || !Array.isArray(report.ratings)) throw new Error('report ' + meta.id + ' has no ratings array');
      const day = String(report.exportedAt || meta.created_at || date).slice(0, 10);
      const body = JSON.stringify(report, null, 2) + '\n';
      const archived = path.join(sourceDir, 'report-' + day + '-' + meta.id + '.json');
      const same = fs.existsSync(archived) && fs.readFileSync(archived, 'utf8') === body;
      if (!same) fs.writeFileSync(archived, body);
      const n = report.ratings.length;
      const best = bestByDay.get(day);
      if (!best || n > best.n) bestByDay.set(day, { n, file: archived, body });
      console.log('report', meta.id, n, 'ratings ->', path.basename(archived), same ? '(unchanged)' : '');
    }
    for (const [day, best] of bestByDay) {
      const canonical = path.join(sourceDir, 'report-' + day + '.json');
      let current = -1;
      if (fs.existsSync(canonical)) {
        try {
          const existing = JSON.parse(fs.readFileSync(canonical, 'utf8'));
          current = Array.isArray(existing.ratings) ? existing.ratings.length : -1;
        } catch (e) { current = -1; }
      }
      if (best.n < current) {
        console.log('canonical', path.basename(canonical), 'kept at', current + ' ratings; smaller report archived only');
        continue;
      }
      const same = fs.existsSync(canonical) && fs.readFileSync(canonical, 'utf8') === best.body;
      if (!same) fs.writeFileSync(canonical, best.body);
      console.log('canonical', path.basename(canonical), best.n, 'ratings from', path.basename(best.file), same ? '(unchanged)' : '');
    }
  }
}

main().catch(error => {
  console.error(error.message);
  process.exit(1);
});
