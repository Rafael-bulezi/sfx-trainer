// Reads the Selection page's keep/weed decision from a trainer export or from
// the curation block of a sent report. The newest source carrying picks wins.
const fs = require('fs');
const path = require('path');

const isPick = value => value === 'keep' || value === 'weed';

function fromPayload(payload) {
  if (!payload || typeof payload !== 'object') return null;
  const cur = payload.curation && typeof payload.curation === 'object' ? payload.curation : payload;
  if (!cur || typeof cur !== 'object') return null;
  const picks = new Map();
  if (Array.isArray(cur.keep)) {
    for (const entry of cur.keep) {
      if (entry && typeof entry.sound === 'string') picks.set(entry.sound, 'keep');
    }
  }
  const groups = cur.groups && typeof cur.groups === 'object' ? cur.groups : {};
  for (const rows of Object.values(groups)) {
    if (!Array.isArray(rows)) continue;
    for (const entry of rows) {
      if (!entry || typeof entry.sound !== 'string') continue;
      if (isPick(entry.pick)) picks.set(entry.sound, entry.pick);
      else if (!picks.has(entry.sound)) picks.set(entry.sound, entry.pick || 'open');
    }
  }
  if (![...picks.values()].some(isPick)) return null;
  const names = pick => [...picks].filter(([, p]) => p === pick).map(([n]) => n).sort();
  const kept = names('keep');
  const weeded = names('weed');
  const open = [...picks].filter(([, p]) => !isPick(p)).map(([n]) => n).sort();
  const counts = cur.counts && Number.isFinite(Number(cur.counts.candidates))
    ? {
      candidates: Number(cur.counts.candidates),
      keep: Number(cur.counts.keep) || 0,
      weed: Number(cur.counts.weed) || 0,
      open: Number(cur.counts.open) || 0
    }
    : { candidates: picks.size, keep: kept.length, weed: weeded.length, open: open.length };
  return {
    updatedAt: cur.updatedAt || payload.exportedAt || null,
    kept,
    weeded,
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
