// Reads the Selection page's keep/weed decision from a trainer export or from
// the curation block of a sent report. The newest source carrying picks wins.
const fs = require('fs');
const path = require('path');

const isPick = value => value === 'keep' || value === 'weed' || value === 'class1' || value === 'class2' || value === 'class3';
const normalizePick = value => (value === 'keep' ? 'class1' : value === 'weed' ? 'class3' : value);

function fromPayload(payload) {
  if (!payload || typeof payload !== 'object') return null;
  const cur = payload.curation && typeof payload.curation === 'object' ? payload.curation : payload;
  if (!cur || typeof cur !== 'object') return null;
  const picks = new Map();
  if (Array.isArray(cur.keep)) {
    for (const entry of cur.keep) {
      if (entry && typeof entry.sound === 'string') picks.set(entry.sound, 'class1');
    }
  }
  for (const tier of ['class1', 'class2', 'class3']) {
    if (Array.isArray(cur[tier])) {
      for (const entry of cur[tier]) {
        if (entry && typeof entry.sound === 'string') picks.set(entry.sound, tier);
      }
    }
  }
  const groups = cur.groups && typeof cur.groups === 'object' ? cur.groups : {};
  for (const rows of Object.values(groups)) {
    if (!Array.isArray(rows)) continue;
    for (const entry of rows) {
      if (!entry || typeof entry.sound !== 'string') continue;
      if (isPick(entry.pick)) picks.set(entry.sound, normalizePick(entry.pick));
      else if (!picks.has(entry.sound)) picks.set(entry.sound, entry.pick || 'open');
    }
  }
  if (![...picks.values()].some(isPick)) return null;
  const names = pick => [...picks].filter(([, p]) => p === pick).map(([n]) => n).sort();
  const class1 = names('class1');
  const class2 = names('class2');
  const class3 = names('class3');
  const kept = class1;
  const weeded = class3;
  const open = [...picks].filter(([, p]) => !isPick(p)).map(([n]) => n).sort();
  const counts = cur.counts && Number.isFinite(Number(cur.counts.candidates))
    ? {
      candidates: Number(cur.counts.candidates),
      keep: Number(cur.counts.keep ?? cur.counts.class1) || 0,
      weed: Number(cur.counts.weed ?? cur.counts.class3) || 0,
      class1: Number(cur.counts.class1 ?? cur.counts.keep) || 0,
      class2: Number(cur.counts.class2) || 0,
      class3: Number(cur.counts.class3 ?? cur.counts.weed) || 0,
      open: Number(cur.counts.open) || 0
    }
    : {
      candidates: picks.size,
      keep: kept.length,
      weed: weeded.length,
      class1: class1.length,
      class2: class2.length,
      class3: class3.length,
      open: open.length
    };
  return {
    updatedAt: cur.updatedAt || payload.exportedAt || null,
    kept,
    weeded,
    class1,
    class2,
    class3,
    open,
    picks: Object.fromEntries(picks),
    counts
  };
}

function readJson(file) {
  try { return JSON.parse(fs.readFileSync(file, 'utf8')); } catch (e) { return null; }
}

function stampOf(curation) {
  const at = Date.parse(curation.updatedAt);
  return Number.isFinite(at) ? at : 0;
}

function newestSelection(selectionDir) {
  if (!selectionDir || !fs.existsSync(selectionDir)) return null;
  const files = fs.readdirSync(selectionDir).filter(n => /^selection-.*\.json$/.test(n)).sort().reverse();
  for (const file of files) {
    const full = path.join(selectionDir, file);
    const curation = fromPayload(readJson(full));
    if (curation) return { source: full, curation };
  }
  return null;
}

function loadCuration(opts) {
  const options = opts || {};
  const found = [];
  if (options.flagPath) {
    const full = path.resolve(options.flagPath);
    const curation = fromPayload(readJson(full));
    if (curation) found.push({ source: full, curation });
  }
  if (options.reportJsonPath) {
    const full = path.resolve(options.reportJsonPath);
    const curation = fromPayload(readJson(full));
    if (curation) found.push({ source: full, curation });
  }
  const selection = newestSelection(options.selectionDir);
  if (selection) found.push(selection);
  if (!found.length) return null;
  found.sort((a, b) => stampOf(b.curation) - stampOf(a.curation));
  const top = found[0];
  return { source: top.source, ...top.curation };
}

module.exports = { loadCuration, fromPayload };
