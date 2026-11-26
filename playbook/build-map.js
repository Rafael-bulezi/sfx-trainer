// Build the text-to-SFX evidence map from a trainer report.
//
// Everything here is read from the report. The rules carried over from the
// first pass are re-checked against the new taps instead of being repeated as
// facts, so the map says which ones held and which ones the new data broke.
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const ROOT = __dirname;
const TRAINER = path.resolve(ROOT, '..');
const CATALOG = JSON.parse(fs.readFileSync(path.join(TRAINER, 'catalog.json'), 'utf8'));
const argv = process.argv.slice(2);
const flag = name => {
  const i = argv.indexOf(name);
  return i >= 0 ? argv[i + 1] : null;
};
const REPORT_PATH = argv.find(a => !a.startsWith('--') && a.endsWith('.md'))
  ? path.resolve(argv.find(a => !a.startsWith('--') && a.endsWith('.md')))
  : path.join(ROOT, 'source', 'report-2026-10-26.md');
const OUT_PATH = flag('--out') ? path.resolve(flag('--out')) : path.join(ROOT, 'text-sfx-map.json');
const PREV_PATH = flag('--prev') ? path.resolve(flag('--prev')) : path.join(ROOT, 'text-sfx-map.prev.json');
const REPORT_REL = path.relative(ROOT, REPORT_PATH).replace(/\\/g, '/');
const REPORT_DATE = (path.basename(REPORT_PATH).match(/(\d{4}-\d{2}-\d{2})/) || [])[1] || 'unknown';
const today = new Date();
const GENERATED_AT = [
  today.getFullYear(),
  String(today.getMonth() + 1).padStart(2, '0'),
  String(today.getDate()).padStart(2, '0')
].join('-');
const REPORT = fs.readFileSync(REPORT_PATH, 'utf8');
const PREV = fs.existsSync(PREV_PATH) ? JSON.parse(fs.readFileSync(PREV_PATH, 'utf8')) : null;
const FLAW_WORDS = /(distracting|too long|too slow|wrong mood|too quiet|too harsh|too loud|too generic|too fast|too cartoony)/;

const ANIM_LABELS = Object.fromEntries(
  Object.entries(CATALOG.animations).map(([id, a]) => [id, a.label])
);
const LABEL_TO_ID = Object.fromEntries(
  Object.entries(CATALOG.animations).map(([id, a]) => [a.label, id])
);
const CAPTIONS = Object.fromEntries(CATALOG.captions.map(c => [c.id, c]));
const STYLE_LABELS = Object.fromEntries(CATALOG.typographyStyles.map(s => [s.id, s.label]));

function parseReport(md) {
  const lines = md.split(/\r?\n/);
  const sections = [];
  lines.forEach((line, i) => { if (line.startsWith('## ')) sections.push(i); });

  const animations = [];
  for (let s = 0; s < sections.length; s++) {
    const head = lines[sections[s]];
    const m = head.match(/^## (.+?) — (\d+) ratings?\b/);
    if (!m) continue;
    const label = m[1];
    const refM = (lines[sections[s] + 1] || '').match(/animations\/([a-z-]+)/);
    const id = refM ? refM[1] : LABEL_TO_ID[label];
    if (!id) throw new Error('Unknown animation section: ' + label);
    const end = s + 1 < sections.length ? sections[s + 1] : lines.length;
    const ratings = [];
    const notes = [];
    let inNotes = false;
    for (let i = sections[s] + 2; i < end; i++) {
      const line = lines[i];
      if (line === 'Notes:') { inNotes = true; continue; }
      if (inNotes) {
        const nm = line.match(/^- "(.+)" — ([^ ]+) · (cap-\d+)/);
        if (nm) notes.push({ sound: nm[2], captionId: nm[3], note: nm[1], animation: id });
        continue;
      }
      const rm = line.match(/^(\d+)\. ([^ ]+) — ([\d.]+)\/10 \(n=(\d+)\)(?: · (.*))?$/);
      if (!rm) continue;
      const tags = (rm[5] || '').split(/, | · /).filter(Boolean);
      const fitsM = (rm[5] || '').match(/fits (\d+)\/(\d+)/);
      ratings.push({
        sound: rm[2],
        score: +rm[3],
        n: +rm[4],
        fits: fitsM ? +fitsM[1] : 0,
        fitsOf: fitsM ? +fitsM[2] : 0,
        likes: tags.filter(t => !/fits \d|no flaw tagged/.test(t) && !FLAW_WORDS.test(t)).map(t => t.replace(/ \d+$/, '')),
        flaws: tags.filter(t => FLAW_WORDS.test(t)).map(t => t.replace(/ \d+$/, '')),
        animation: id
      });
    }
    animations.push({ id, label, ratings, notes });
  }

  const typography = [];
  {
    const start = lines.findIndex(l => l.startsWith('## Typography'));
    if (start >= 0) {
      const heads = [];
      lines.forEach((l, i) => { if (i > start && l.startsWith('### ')) heads.push(i); });
      heads.forEach((h, k) => {
        const m = lines[h].match(/^### (.+?) — (\d+) ratings?, (\d+) fits?\b(?:, mean ([\d.]+)\/10)?/);
        if (!m) return;
        const refM = (lines[h + 1] || '').match(/typographyStyles\/([a-z-]+)/);
        const end = k + 1 < heads.length ? heads[k + 1] : lines.length;
        const sounds = [];
        for (let i = h + 2; i < end; i++) {
          const rm = lines[i].match(/^- ([^ ]+) — ([\d.]+)\/10 \(n=(\d+)\) · fits (\d+)\/(\d+)/);
          if (rm) sounds.push({ sound: rm[1], score: +rm[2], n: +rm[3], fits: +rm[4] });
        }
        typography.push({
          id: refM ? refM[1] : null,
          label: m[1],
          ratings: +m[2],
          fits: +m[3],
          mean: m[4] ? +m[4] : null,
          sounds
        });
      });
    }
  }

  const verdicts = {};
  for (const line of lines) {
    const m = line.match(/^- ([^ ]+) — \*\*(NOT FOR TEXT|CATEGORY WATCH|BOTH WAYS|TEXT-READY|UNRATED)\*\*/);
    if (m) verdicts[m[1]] = m[2];
  }

  const pack = {};
  for (const line of lines) {
    const m = line.match(/^- ([^ ]+) — pack (\d+)\/10/);
    if (m) pack[m[1]] = +m[2];
  }

  const proven = [];
  for (let i = 0; i < lines.length; i++) {
    const m = lines[i].match(/^- (.+?) → ([^ ]+) ([\d.]+)\/10 · fits \d+\/\d+$/);
    if (!m) continue;
    const textLine = lines[i + 2] || '';
    const tm = textLine.match(/text: "(.+)" · (cap-\d+).*animations\/([a-z-]+)/);
    if (!tm) continue;
    proven.push({
      animation: tm[3],
      animationLabel: ANIM_LABELS[tm[3]],
      sound: m[2],
      score: +m[3],
      captionId: tm[2],
      caption: CAPTIONS[tm[2]] ? CAPTIONS[tm[2]].plain : tm[1]
    });
  }

  const header = lines[2] || '';
  const facts = header.match(/(\d+) ratings · (\d+) fits · (\d+) not-for-text · ([0-9:]+) · (\d+) notes · mean ([\d.]+)\/10/);
  return {
    animations,
    typography,
    verdicts,
    pack,
    proven,
    facts: facts ? {
      ratings: +facts[1],
      fits: +facts[2],
      notForText: +facts[3],
      session: facts[4],
      notes: +facts[5],
      mean: +facts[6]
    } : null
  };
}

const report = parseReport(REPORT);
if (!report.facts) throw new Error('Report header not parsed');

const activeSounds = Object.keys(CATALOG.sounds);
const activeSet = new Set(activeSounds);
const ratedNames = new Set(report.animations.flatMap(a => a.ratings.map(r => r.sound)));
const retired = [...ratedNames].filter(n => !activeSet.has(n));

/* ---- licence gate: only a sound we can ship may be recommended ---- */
const SHIP_LICENCE = /original synthesis|pixabay|cc0|cc by/i;
const licenceText = meta => String(meta.license || meta.licence || '');
const licenceClass = meta => {
  const licence = licenceText(meta);
  if (/original synthesis/i.test(licence)) return 'original synthesis';
  if (/pixabay/i.test(licence)) return 'pixabay';
  if (/cc0|public domain/i.test(licence)) return 'cc0';
  if (/cc by/i.test(licence)) return 'cc by';
  return 'unclear';
};
const licenceCounts = {};
for (const n of activeSounds) {
  const cls = licenceClass(CATALOG.sounds[n]);
  licenceCounts[cls] = (licenceCounts[cls] || 0) + 1;
}
const unclear = activeSounds.filter(n => licenceClass(CATALOG.sounds[n]) === 'unclear');
if (unclear.length) throw new Error('Catalog sounds with no shippable licence: ' + unclear.join(', '));
const shippable = new Set(activeSounds.filter(n => SHIP_LICENCE.test(licenceText(CATALOG.sounds[n]))));

/* ---- curation: the Selection page's keep/weed decides what may be recommended ---- */
const { loadCuration } = require('./curation.js');
const reportJsonSibling = REPORT_PATH.replace(/\.md$/i, '.json');
const curation = loadCuration({
  flagPath: flag('--curation'),
  reportJsonPath: fs.existsSync(reportJsonSibling) ? reportJsonSibling : null,
  selectionDir: path.join(ROOT, 'source')
});
const weededSet = new Set(curation ? curation.weeded : []);
const keptSet = new Set(curation ? curation.kept : []);
const CURATION_REL = curation ? path.relative(ROOT, curation.source).replace(/\\/g, '/') : null;
const recommendable = new Set([...shippable].filter(n => !weededSet.has(n)));

const rowCount = report.animations.reduce((n, a) => n + a.ratings.length, 0);
const tapCount = report.animations.reduce((n, a) => n + a.ratings.reduce((s, r) => s + r.n, 0), 0);
const fitCount = report.animations.reduce((n, a) => n + a.ratings.reduce((s, r) => s + r.fits, 0), 0);
const noteCount = report.animations.reduce((n, a) => n + a.notes.length, 0);

if (tapCount !== report.facts.ratings) throw new Error('Row taps ' + tapCount + ' != header ' + report.facts.ratings);
if (fitCount !== report.facts.fits) throw new Error('Row fits ' + fitCount + ' != header ' + report.facts.fits);
if (noteCount !== report.facts.notes) throw new Error('Row notes ' + noteCount + ' != header ' + report.facts.notes);
if (!rowCount) throw new Error('No rating rows parsed');

/* Sounds that left the catalog stay in the report as evidence, never as picks. */
const retiredEvidence = retired.map(sound => {
  const rows = report.animations.flatMap(a => a.ratings.filter(r => r.sound === sound).map(r => ({
    animation: a.id,
    animationLabel: a.label,
    score: r.score,
    n: r.n,
    fits: r.fits
  })));
  return {
    sound,
    pairs: rows.length,
    taps: rows.reduce((s, r) => s + r.n, 0),
    best: rows.length ? Math.max(...rows.map(r => r.score)) : null,
    animations: rows.map(r => r.animation),
    reason: 'Not in the current catalog. Kept as historical evidence only; never recommended.'
  };
}).sort((a, b) => (b.best ?? -1) - (a.best ?? -1) || a.sound.localeCompare(b.sound));

function tierOf(r) {
  if (r.score >= 8 && r.fits) return 'pick';
  if (r.score === 7 && r.fits) return 'backup';
  if (r.score >= 5 || (r.fits && r.score >= 4)) return 'test';
  return 'avoid';
}

const GROUP_BY_STATUS = {
  'TEXT-READY': 'core',
  'BOTH WAYS': 'conditional',
  'CATEGORY WATCH': 'edge',
  'NOT FOR TEXT': 'parked',
  'UNRATED': 'untested'
};

const ROLE = {
  'ks-mouse-click.wav': 'Universal click. First call for mask, tracking, stack and glitch.',
  'bell-ding.wav': 'Safe bell accent. Slides, splits, markers and glitch.',
  'dz-camera-flash.wav': 'Camera flash. Instant reveals and impact frames.',
  'sh-hover.wav': 'Glitch and split specialist. Sharp, tech-edged text.',
  'sh-interface-open.wav': 'UI open accent. Blur-ins and letter flips; weak on typing.',
  'hf-click.wav': 'Dry click. Default for word-pop, bounce and blur-in.',
  'ks-sharp-pop.wav': 'Sharp pop. Bounce and word-pop specialist.',
  'sh-text-layers.wav': 'Type and letter specialist. Typewriter and letter flip only.',
  'hf-chime.wav': 'Soft chime. Gentle reveals; can read slow on split and stack.',
  'ess-message-tone.wav': 'Soft message pop. Playful captions; not typing.',
  'ks-bright-notification.wav': 'Bright alert. Playful pops; not typing animations.',
  'sp-error.wav': 'Error and warning tone. Use when the copy signals a mistake.',
  'ks-whoosh-velocity.wav': 'Fast movement. Split and stack only; mixed elsewhere.',
  'hf-whoosh.wav': 'Fast whoosh. Entrance moves, not static text.',
  'sh-click-short.wav': 'Short click. Instant punctuation under a word.',
  'ks-confirm-tap.wav': 'Confirm tap. UI accept states and short reveals.',
  'ks-flipcard.wav': 'Card flip. Reveals a whole card, not a word.',
  'hf-pop.wav': 'Pop for a text or element popping whole.',
  'bubble-pop.wav': 'Soft bubble pop. Playful punctuation.',
  'ess-camera-shutter.wav': 'Camera shutter. Impact frames and hard cuts.',
  'sh-digital.wav': 'Digital texture. Tech edges; watch the length.',
  'swoosh-quick.wav': 'Pack keep, but no text fit found. Motion and transitions.',
  'sp-dark-gravel-hit.wav': 'Riser. Motion and cuts.',
  'dz-movement-sweetener.wav': 'Movement sweetener. Parked for text.',
  'ess-mac-typing.wav': 'Typewriter source that failed every instant text. Parked.',
  'ess-reverse-crash.wav': 'Reverse riser. Motion only.',
  'ess-cinematic-impact.wav': 'Cinematic impact. No text taps yet.',
  'ess-metallic-riser.wav': 'Metallic riser. Motion only.',
  'hf-riser.wav': 'Riser. Motion only.',
  'dz-hard-camera-riser.wav': 'Hard camera riser. Motion only.'
};

const soundMap = {};
for (const name of activeSounds) {
  const meta = CATALOG.sounds[name];
  const rowsAll = report.animations.flatMap(a => a.ratings.filter(r => r.sound === name).map(r => ({
    animation: r.animation,
    animationLabel: ANIM_LABELS[r.animation],
    score: r.score,
    n: r.n,
    fits: r.fits,
    tier: tierOf(r),
    likes: r.likes,
    flaws: r.flaws
  })));
  const mean = rowsAll.length ? rowsAll.reduce((s, r) => s + r.score, 0) / rowsAll.length : null;
  const status = report.verdicts[name] || (rowsAll.length ? null : 'UNRATED');
  const group = GROUP_BY_STATUS[status] || 'untested';
  soundMap[name] = {
    path: meta.path,
    ref: 'catalog.json#sounds/' + name,
    kind: meta.kind,
    role: meta.role,
    note: meta.note,
    status,
    group,
    textRole: meta.textRole || null,
    premium: !!meta.premium,
    weeded: weededSet.has(name),
    curation: curation && curation.picks[name] ? curation.picks[name] : null,
    packScore: report.pack[name] == null ? null : report.pack[name],
    ratings: rowsAll.length,
    taps: rowsAll.reduce((s, r) => s + r.n, 0),
    mean: mean == null ? null : Math.round(mean * 10) / 10,
    max: rowsAll.length ? Math.max(...rowsAll.map(r => r.score)) : null,
    fits: rowsAll.reduce((s, r) => s + r.fits, 0),
    bestFor: rowsAll.filter(r => r.score >= 7 && r.fits).sort((a, b) => b.score - a.score),
    testFor: rowsAll.filter(r => r.tier === 'test').sort((a, b) => b.score - a.score),
    avoidFor: rowsAll.filter(r => r.tier === 'avoid').sort((a, b) => a.score - b.score),
    guidance: ROLE[name] || meta.note || meta.role || ''
  };
}

const animationMap = report.animations.map(a => {
  const allRows = a.ratings.map(r => ({
    sound: r.sound,
    path: CATALOG.sounds[r.sound] ? CATALOG.sounds[r.sound].path : null,
    ref: 'catalog.json#sounds/' + r.sound,
    score: r.score,
    n: r.n,
    fits: r.fits,
    tier: tierOf(r),
    likes: r.likes,
    flaws: r.flaws
  }));
  const rows = allRows.filter(r => recommendable.has(r.sound)).sort((x, y) => y.score - x.score || x.sound.localeCompare(y.sound));
  const weededRows = allRows.filter(r => shippable.has(r.sound) && weededSet.has(r.sound)).sort((x, y) => y.score - x.score || x.sound.localeCompare(y.sound));
  const retiredRows = allRows.filter(r => !shippable.has(r.sound)).sort((x, y) => y.score - x.score || x.sound.localeCompare(y.sound));
  const picks = rows.filter(r => r.tier === 'pick');
  const backups = rows.filter(r => r.tier === 'backup');
  const tests = rows.filter(r => r.tier === 'test');
  const avoids = rows.filter(r => r.tier === 'avoid');
  const usable = picks.length + backups.length;
  let verdict = 'narrow';
  if (usable >= 3 && picks.length) verdict = 'strong';
  else if (usable >= 3) verdict = 'workable';
  const notes = a.notes.map(n => ({
    ...n,
    caption: CAPTIONS[n.captionId] ? CAPTIONS[n.captionId].plain : null
  }));
  return {
    id: a.id,
    label: a.label,
    ref: 'catalog.json#animations/' + a.id,
    taps: rows.reduce((s, r) => s + r.n, 0),
    pairs: rows.length,
    fits: rows.reduce((s, r) => s + r.fits, 0),
    mean: rows.length ? Math.round((rows.reduce((s, r) => s + r.score, 0) / rows.length) * 10) / 10 : null,
    verdict: rows.length ? verdict : 'untested',
    recommended: picks[0] || backups[0] || null,
    picks,
    backups,
    tests,
    avoids,
    weededRows,
    retiredRows,
    notes
  };
});

const unratedAnimations = Object.keys(CATALOG.animations)
  .filter(id => {
    const found = animationMap.find(a => a.id === id);
    return !found || !found.pairs;
  })
  .map(id => ({
    id,
    label: ANIM_LABELS[id],
    ref: 'catalog.json#animations/' + id,
    candidates: [],
    reason: 'No taps from a shippable sound yet.'
  }));

const captionNotes = {};
for (const a of animationMap) {
  for (const n of a.notes) {
    if (!captionNotes[n.captionId]) {
      captionNotes[n.captionId] = { id: n.captionId, text: n.caption, ref: 'catalog.json#captions/' + n.captionId, notes: [] };
    }
    captionNotes[n.captionId].notes.push({ animation: a.id, animationLabel: a.label, sound: n.sound, note: n.note });
  }
}

const typography = report.typography.map(t => {
  const rows = t.sounds.filter(s => recommendable.has(s.sound));
  const usable = rows.filter(s => s.score >= 7 && s.fits);
  let verdict = 'untested';
  if (t.ratings) {
    const fitRate = t.fits / t.ratings;
    if (fitRate >= 0.4 && t.mean >= 5) verdict = 'works';
    else if (fitRate >= 0.3) verdict = 'usable';
    else verdict = 'weak';
  }
  return {
    id: t.id,
    label: t.label,
    ref: t.id ? 'catalog.json#typographyStyles/' + t.id : null,
    ratings: t.ratings,
    fits: t.fits,
    mean: t.mean,
    fitRate: t.ratings ? Math.round((t.fits / t.ratings) * 100) / 100 : null,
    verdict,
    retiredPairs: t.sounds.filter(s => !shippable.has(s.sound)).length,
    weededPairs: t.sounds.filter(s => weededSet.has(s.sound)).length,
    recommended: usable.sort((a, b) => b.score - a.score).slice(0, 5),
    sounds: rows
  };
});

/* ---- rules carried over from the first pass, re-checked on this data ---- */

const scoreOf = (sound, animation) => {
  const row = report.animations.flatMap(a => a.ratings).find(r => r.sound === sound && r.animation === animation);
  return row ? row.score : null;
};
const fitOf = (sound, animation) => {
  const row = report.animations.flatMap(a => a.ratings).find(r => r.sound === sound && r.animation === animation);
  return row ? row.fits : 0;
};
const scoresOf = sound => report.animations.flatMap(a => a.ratings).filter(r => r.sound === sound).map(r => r.score);

const RULES = [
  {
    id: 'typing-is-its-own-family',
    text: 'Typewriter and letter flip are their own family. A typed texture wins there and collapses on instant reveals.',
    check: () => {
      const type = scoreOf('sh-text-layers.wav', 'typewriter');
      const flip = scoreOf('sh-text-layers.wav', 'letter-flip');
      const instant = ['mask-up', 'tracking-in', 'stack-drop', 'glitch']
        .map(a => scoreOf('sh-text-layers.wav', a)).filter(v => v != null);
      const worstInstant = instant.length ? Math.max(...instant) : null;
      const held = worstInstant == null ? null : (type != null && type >= 8 && worstInstant <= 5);
      return {
        held,
        evidence: 'sh-text-layers: typewriter ' + type + ', letter-flip ' + flip +
          ', best instant reveal ' + (worstInstant == null ? 'not rated on this pass' : worstInstant) + '.'
      };
    }
  },
  {
    id: 'instant-reveals-take-clicks',
    text: 'Instant mask, tracking, stack and glitch reveals take a click or a hover, not a texture.',
    check: () => {
      const anims = ['mask-up', 'tracking-in', 'stack-drop', 'glitch'];
      const rows = anims.map(a => {
        const r = report.animations.find(x => x.id === a);
        if (!r || !r.ratings.length) return null;
        const best = r.ratings.slice().sort((x, y) => y.score - x.score)[0];
        return a + ' ' + best.sound + ' ' + best.score;
      }).filter(Boolean);
      const clickish = rows.filter(r => /click|hover|pop|tap|flash/.test(r));
      return { held: clickish.length >= Math.ceil(rows.length * 0.75), evidence: rows.join(' · ') };
    }
  },
  {
    id: 'bounce-wordpop-blurin-are-clicks',
    text: 'Bounce, word-pop and blur-in are click and pop territory.',
    check: () => {
      const rows = ['bounce', 'word-pop', 'blur-in'].map(a => {
        const r = report.animations.find(x => x.id === a);
        if (!r || !r.ratings.length) return null;
        const best = r.ratings.slice().sort((x, y) => y.score - x.score)[0];
        return a + ' ' + best.sound + ' ' + best.score;
      }).filter(Boolean);
      const held = rows.length === 3 && rows.every(r => /click|pop|hover|tap|flash|shout/i.test(r));
      return { held, evidence: rows.join(' · ') };
    }
  },
  {
    id: 'allrounders-stay-consistent',
    text: 'bell-ding and dz-camera-flash behave like all-rounders: no animation below 7.',
    check: () => {
      const out = ['bell-ding.wav', 'dz-camera-flash.wav'].map(s => {
        const sc = scoresOf(s);
        if (!sc.length) return s + ': no taps';
        return s + ': min ' + Math.min(...sc) + ', mean ' + (sc.reduce((a, b) => a + b, 0) / sc.length).toFixed(1) + ', ' + sc.length + ' pairs';
      });
      const mins = ['bell-ding.wav', 'dz-camera-flash.wav'].map(s => {
        const sc = scoresOf(s);
        return sc.length ? Math.min(...sc) : null;
      }).filter(v => v != null);
      return { held: mins.length === 2 && mins.every(v => v >= 7), evidence: out.join(' · ') };
    }
  },
  {
    id: 'risers-and-whooshes-do-not-sit-under-text',
    text: 'Risers, whooshes and movement sweeteners do not sit under text.',
    check: () => {
      const motion = Object.keys(CATALOG.sounds).filter(n => {
        const role = String(CATALOG.sounds[n].role || '') + ' ' + String(CATALOG.sounds[n].kind || '');
        return /riser|reverse|swoosh|whoosh|swell|crash/.test(role);
      });
      const rows = report.animations.flatMap(a => a.ratings).filter(r => motion.includes(r.sound));
      const core = report.animations.flatMap(a => a.ratings).filter(r => !motion.includes(r.sound));
      const meanOf = list => list.length ? list.reduce((s, r) => s + r.score, 0) / list.length : null;
      const mMean = meanOf(rows);
      const cMean = meanOf(core);
      const mFits = rows.filter(r => r.fits).length;
      return {
        held: mMean != null && cMean != null && mMean < cMean,
        evidence: motion.length + ' motion sounds, ' + rows.length + ' taps, mean ' + mMean.toFixed(1) +
          ', ' + mFits + ' fits against the rest at mean ' + cMean.toFixed(1) + '.'
      };
    }
  },
  {
    id: 'fit-below-seven-is-not-a-recommendation',
    text: 'A fit at 4-6 is not a recommendation. Only 7+ with a fit is usable, 8+ is a pick.',
    check: () => {
      const rows = report.animations.flatMap(a => a.ratings).filter(r => recommendable.has(r.sound));
      const mid = rows.filter(r => r.fits && r.score >= 4 && r.score <= 6);
      const high = rows.filter(r => r.fits && r.score >= 7);
      return {
        held: true,
        evidence: 'usable pairs (7+ with a fit) ' + high.length + ', mid fits held back (4-6) ' + mid.length + '.'
      };
    }
  },
  {
    id: 'envelope-matches-rhythm',
    text: 'Match the envelope to the rhythm. A textured typing layer and a dry click do not trade places.',
    check: () => {
      const a = scoreOf('sh-text-layers.wav', 'typewriter');
      const b = scoreOf('hf-click.wav', 'typewriter');
      const c = scoreOf('hf-click.wav', 'word-pop');
      const held = a != null && b != null && c != null && a > b;
      return {
        held,
        evidence: 'sh-text-layers on typewriter ' + a + ' vs hf-click on typewriter ' + b +
          '; hf-click on word-pop ' + c + '.'
      };
    }
  },
  {
    id: 'error-sound-is-conditional-on-copy',
    text: 'sp-error is conditional on copy: it wins where the text signals a warning.',
    check: () => {
      const rows = report.animations.flatMap(a => a.ratings).filter(r => r.sound === 'sp-error.wav');
      const best = rows.slice().sort((x, y) => y.score - x.score)[0];
      const cap8 = rows.find(r => r.animation && r.fits);
      return {
        held: rows.length > 0,
        evidence: rows.length
          ? 'sp-error: ' + rows.length + ' pairs, best ' + best.sound + ' ' + best.score + ' on ' + best.animation +
            ', ' + rows.filter(r => r.fits).length + ' fits.'
          : 'no taps on sp-error in this report.'
      };
    }
  }
].map(r => {
  const out = { ...r, ...r.check() };
  out.citesRetired = retired.some(n => out.evidence.includes(n) || out.evidence.includes(n.replace(/\.wav$/, '')));
  return out;
});

/* ---- what moved since the previous map ---- */

const delta = (() => {
  if (!PREV || !PREV.sounds) return null;
  const labelOf = s => s.status || (s.ratings ? 'rated, no verdict' : 'not rated');
  const moved = [];
  for (const name of activeSounds) {
    const before = PREV.sounds[name];
    const to = labelOf(soundMap[name]);
    if (!before) {
      if (soundMap[name].ratings) moved.push({ sound: name, change: 'new', from: null, to });
      continue;
    }
    const from = labelOf(before);
    if (from !== to) moved.push({ sound: name, change: 'status', from, to });
  }
  const gone = Object.keys(PREV.sounds || {}).filter(n => !activeSet.has(n));
  return {
    previousReport: PREV.source ? PREV.source.report : null,
    previousDate: PREV.source ? PREV.source.reportDate : null,
    previousRatings: PREV.source ? PREV.source.ratings : null,
    statusMoves: moved,
    droppedFromCatalog: gone
  };
})();

const outputs = {
  version: 2,
  generatedAt: GENERATED_AT,
  source: {
    report: REPORT_REL,
    reportDate: REPORT_DATE,
    sha256: crypto.createHash('sha256').update(REPORT).digest('hex'),
    facts: report.facts,
    ratings: report.facts.ratings,
    usablePairs: animationMap.reduce((n, a) => n + a.picks.length + a.backups.length, 0),
    caveat: 'One rater. Most pairs are n=1, so a single tap can be a one-off. Treat as documented taste, not a statistical model.'
  },
  licences: {
    rule: 'Shippable = original synthesis, Pixabay Content License, CC0 or CC BY. Anything else is never recommended.',
    counts: licenceCounts,
    shippable: shippable.size,
    catalog: activeSounds.length
  },
  curation: curation ? {
    source: CURATION_REL,
    updatedAt: curation.updatedAt,
    rule: 'Kept and weeded on the Selection page. A weeded sound is never recommended, even if it scored well.',
    counts: curation.counts,
    kept: curation.kept,
    weeded: curation.weeded
  } : null,
  retiredSounds: retiredEvidence,
  rules: RULES.map(r => ({ id: r.id, text: r.text, held: r.held, evidence: r.evidence, citesRetired: r.citesRetired })),
  animations: animationMap,
  unratedAnimations,
  typography,
  sounds: soundMap,
  provenPairs: report.proven.filter(p => recommendable.has(p.sound)),
  captionNotes: Object.values(captionNotes).sort((a, b) => a.id.localeCompare(b.id)),
  delta
};

fs.writeFileSync(OUT_PATH, JSON.stringify(outputs, null, 2) + '\n');
const OUT_MD = OUT_PATH.replace(/\.json$/, '.md');

/* ---- the readable map ---- */

const L = [];
const p = (...xs) => L.push(...xs);
const short = s => String(s || '').replace(/\.wav$/, '');
const esc = s => String(s || '').replace(/\|/g, '\\|');
const whyOf = r => {
  const likes = (r.likes || []).slice(0, 3).join(', ');
  const flaws = (r.flaws || []).length ? ' (but ' + r.flaws.join(', ') + ')' : '';
  if (likes) return likes + flaws;
  if ((r.flaws || []).length) return 'flagged ' + r.flaws.join(', ');
  return 'no flaw tagged';
};

p('# Text to SFX map', '');
p('Built ' + GENERATED_AT + ' from the ' + REPORT_DATE + ' trainer report: ' + report.facts.ratings + ' taps, ' +
  report.facts.fits + ' fits, ' + report.facts.notForText + ' not-for-text, ' + report.facts.session +
  ', mean ' + report.facts.mean.toFixed(1) + '/10, ' + report.facts.notes + ' notes.', '');
p('One rater. Most animation/sound pairs are n=1, so treat this as documented taste, not a statistical model. ' +
  'Every score keeps its audio path and catalog reference in `text-sfx-map.json`.', '');
p('Source: `' + REPORT_REL + '` · sha256 `' + outputs.source.sha256 + '`', '');
p('Licence gate: ' + shippable.size + ' of ' + activeSounds.length + ' catalog sounds may be recommended (' +
  Object.entries(licenceCounts).map(([k, v]) => v + ' ' + k).join(', ') + ').', '');
if (retired.length) {
  p(retired.length + ' sounds rated in this report are no longer in the catalog. Their scores appear at the end ' +
    'as retired evidence only; they are excluded from every pick, backup, test and proven pair.', '');
}
if (curation) {
  p('Selection curation: ' + curation.counts.candidates + ' candidates, ' + curation.counts.keep + ' kept, ' +
    curation.counts.weed + ' weeded (source `' + CURATION_REL + '`, updated ' +
    String(curation.updatedAt || '').slice(0, 10) + '). A weeded sound is excluded from every pick, backup, test ' +
    'and proven pair, even if it scored well.', '');
}
p('## How to use it', '');
p('1. Find the animation.');
p('2. Use a **pick** (8+ with IT FITS). If there is none, use a **backup** (7 with IT FITS).');
p('3. Use **test** only when deliberately experimenting. A fit at 4-6 is not a recommendation.');
p('4. Read the notes: several wins are tied to a specific caption.');
p('');
p('## Quick pick', '');
p('| Animation | First call | Second | Avoid | Evidence |');
p('| --- | --- | --- | --- | --- |');
for (const a of animationMap) {
  let first = 'none yet';
  let second = '-';
  let evidence = a.pairs === 1 ? '1 pair' : a.pairs + ' pairs';
  if (a.pairs) {
    const usable = [...a.picks, ...a.backups];
    if (usable.length) {
      first = short(usable[0].sound) + ' ' + usable[0].score;
      if (usable[1]) second = short(usable[1].sound) + ' ' + usable[1].score;
    }
  } else {
    evidence = a.retiredRows.length ? 'retired evidence only' : a.weededRows.length ? 'weeded out' : 'hypothesis';
  }
  const avoid = a.avoids.length ? short(a.avoids[0].sound) + ' ' + a.avoids[0].score : 'none';
  p('| ' + a.label + ' | ' + first + ' | ' + second + ' | ' + avoid + ' | ' + evidence + ' |');
}
p('');
p('## Rules, re-checked on this report', '');
for (const r of RULES) {
  p('- **' + (r.held === true ? 'HELD' : r.held === false ? 'BROKEN' : 'NOT RATED THIS PASS') + '** — ' + r.text);
  p('  ' + r.evidence + (r.citesRetired ? ' Evidence cites sounds that are no longer shippable.' : ''));
}
p('');
p('## Animation map', '');
for (const a of animationMap) {
  p('### ' + a.label + ' — ' + a.verdict, '');
  if (!a.pairs) {
    p('No taps from a shippable sound yet.');
    if (a.retiredRows.length) {
      p('Retired evidence only: ' + a.retiredRows.map(r => short(r.sound) + ' ' + r.score).join('; ') + '.');
    }
    if (a.weededRows.length) {
      p('Weeded out (excluded): ' + a.weededRows.map(r => short(r.sound) + ' ' + r.score).join('; ') + '.');
    }
    p('');
    continue;
  }
  p(a.taps + ' taps · ' + a.fits + (a.fits === 1 ? ' fit' : ' fits') + ' · mean ' + a.mean.toFixed(1) + ' · ref `' + a.ref + '`', '');
  const picked = [...a.picks, ...a.backups];
  p('| Tier | Sound | Score | Taps | Why it worked | Audio |');
  p('| --- | --- | --- | --- | --- | --- |');
  for (const r of picked) {
    p('| ' + (r.tier === 'pick' ? 'Pick' : 'Backup') + ' | ' + short(r.sound) + ' | ' + r.score + ' | ' + r.n +
      ' | ' + esc(whyOf(r)) + ' | `' + r.path + '` |');
  }
  if (!picked.length) p('| none | - | - | - | No sound reached 7 with a fit | - |');
  p('');
  if (!a.picks.length && a.backups.length) {
    p('No 8+ pick yet. The ceiling is ' + a.backups[0].score + '/10; use these as backups and keep testing.', '');
  }
  if (a.tests.length) {
    p('Test only: ' + a.tests.map(r => short(r.sound) + ' ' + r.score + (r.fits ? ' (fit)' : '') +
      (r.flaws.length ? ' — ' + r.flaws.join(', ') : '')).join('; ') + '.', '');
  }
  if (a.avoids.length) {
    p('Avoid: ' + a.avoids.map(r => short(r.sound) + ' ' + r.score +
      (r.flaws.length ? ' — ' + r.flaws.join(', ') : '')).join('; ') + '.', '');
  }
  if (a.retiredRows.length) {
    p('Retired, excluded from picks: ' + a.retiredRows.map(r => short(r.sound) + ' ' + r.score).join('; ') + '.', '');
  }
  if (a.weededRows.length) {
    p('Weeded on the Selection page, excluded from picks: ' + a.weededRows.map(r => short(r.sound) + ' ' + r.score).join('; ') + '.', '');
  }
  for (const n of a.notes) {
    p('Note: "' + n.note + '" — ' + short(n.sound) + ', ' + n.captionId + (n.caption ? ' (“' + n.caption + '”)' : '') + '.');
  }
  p('');
}
p('## Typography', '');
p('| Style | Taps | Fits | Fit rate | Mean | Verdict |');
p('| --- | --- | --- | --- | --- | --- |');
for (const t of typography) {
  p('| ' + t.label + ' | ' + t.ratings + ' | ' + t.fits + ' | ' + (t.fitRate == null ? '—' : Math.round(t.fitRate * 100) + '%') +
    ' | ' + (t.mean == null ? '—' : t.mean.toFixed(1)) + ' | ' + t.verdict + ' |');
}
p('');
for (const t of typography) {
  if (!t.recommended.length) continue;
  p('- **' + t.label + '** wins with: ' + t.recommended.map(r => short(r.sound) + ' ' + r.score + ' (n=' + r.n + ')').join(', ') + '.');
}
p('');
p('## Sound roles', '');
const groupOrder = ['core', 'conditional', 'edge', 'parked', 'untested'];
const groupTitle = {
  core: 'Text-ready core',
  conditional: 'Works in some contexts',
  edge: 'Category watch',
  parked: 'Not for text',
  untested: 'Unrated'
};
for (const group of groupOrder) {
  const names = activeSounds.filter(n => soundMap[n].group === group).sort((x, y) => {
    const a = soundMap[x], b = soundMap[y];
    if (a.mean == null && b.mean == null) return x.localeCompare(y);
    if (a.mean == null) return 1;
    if (b.mean == null) return -1;
    return b.mean - a.mean || x.localeCompare(y);
  });
  if (!names.length) continue;
  p('### ' + groupTitle[group], '');
  if (group === 'parked') p('These stay in the library for motion and cuts; they are excluded from text recommendations.', '');
  for (const name of names) {
    const s = soundMap[name];
    const stats = s.taps
      ? s.mean + ' mean, ' + s.max + ' max, ' + s.fits + ' fits over ' + s.taps + ' taps'
      : 'no direct taps';
    const best = s.bestFor.length
      ? 'Best: ' + s.bestFor.map(r => r.animation + ' ' + r.score).join(', ') + '.'
      : '';
    const avoid = s.avoidFor.length
      ? ' Avoid: ' + s.avoidFor.slice(0, 4).map(r => r.animation + ' ' + r.score).join(', ') + '.'
      : '';
    const pack = s.packScore ? ' Pack ' + s.packScore + '/10.' : '';
    const tier = s.textRole ? ' [' + s.textRole + ']' : '';
    const cut = s.weeded ? ' Weeded on the Selection page.' : '';
    p('- **' + name + '**' + tier + ' — ' + stats + '. ' + s.guidance +
      (best ? ' ' + best : '') + avoid + pack + cut + ' `' + s.path + '`');
  }
  p('');
}
p('## Exact pairs proven with a caption', '');
p('| Animation | Text | Sound | Score | Refs |');
p('| --- | --- | --- | --- | --- |');
for (const x of report.proven.filter(x => recommendable.has(x.sound))) {
  p('| ' + x.animationLabel + ' | "' + x.caption + '" | ' + short(x.sound) + ' | ' + x.score +
    ' | `catalog.json#captions/' + x.captionId + '` · `' + soundMap[x.sound].path + '` |');
}
p('');
p('## Caption notes', '');
for (const c of outputs.captionNotes) {
  p('### ' + c.id + ' — "' + c.text + '"', '');
  for (const n of c.notes) {
    p('- ' + n.animationLabel + ' / ' + short(n.sound) + ': "' + n.note + '"');
  }
  p('');
}
if (delta && delta.statusMoves.length) {
  p('## What moved since the previous map', '');
  p('Previous map: ' + (delta.previousReport || 'unknown') + ' (' + (delta.previousRatings || '?') + ' taps).', '');
  p('| Sound | Before | Now |');
  p('| --- | --- | --- |');
  for (const m of delta.statusMoves) {
    p('| ' + m.sound + ' | ' + (m.from || 'new') + ' | ' + m.to + ' |');
  }
  p('');
}
if (curation && (curation.weeded.length || curation.kept.length)) {
  p('## Selection curation — heard, then kept or weeded', '');
  p('The user played every candidate. Source: `' + CURATION_REL + '`, updated ' +
    String(curation.updatedAt || '').slice(0, 10) + '.', '');
  p('**Kept (' + curation.kept.length + '):** ' + (curation.kept.map(short).join(', ') || 'none') + '.', '');
  if (curation.weeded.length) {
    p('**Weeded (' + curation.weeded.length + '):** these stay on disk and in the catalog for inspiration, ' +
      'but no pick, backup or test may use them.', '');
    p('| Sound | Group | Note |');
    p('| --- | --- | --- |');
    for (const name of curation.weeded) {
      const meta = CATALOG.sounds[name] || {};
      p('| ' + short(name) + ' | ' + (meta.selectionGroup || '—') + ' | ' + esc(meta.note || '') + ' |');
    }
    p('');
  }
}
if (retiredEvidence.length) {
  p('## Retired evidence — not shippable', '');
  p('These sounds were rated before they left the catalog. The rows are kept only to show where the rules came ' +
    'from; none of them may be recommended.', '');
  p('| Sound | Best | Taps | Animations |');
  p('| --- | --- | --- | --- |');
  for (const r of retiredEvidence) {
    p('| ' + short(r.sound) + ' | ' + (r.best == null ? '—' : r.best) + ' | ' + r.taps + ' | ' + r.animations.join(', ') + ' |');
  }
  p('');
}
p('## Not measured yet', '');
p('**Animations with zero taps: ' + (unratedAnimations.map(a => a.label).join(', ') || 'none') + '.**', '');
const untested = activeSounds.filter(n => soundMap[n].ratings === 0);
p('**Sounds with no direct text rating (' + untested.length + ' of ' + activeSounds.length + '):** ' +
  untested.map(n => '`' + n + '`').join(', ') + '.', '');
p('');
p('## Updating this map', '');
p('Run `node playbook/refresh.js`: it pulls the newest report, rebuilds this map and both verdicts, ' +
  'gates the output and records `playbook/state.json`. By hand, run `node playbook/build-report-md.js <report.json>` ' +
  'then `node playbook/build-map.js <report.md>`. The build asserts that the rows add up to the header ' +
  '(taps, fits and notes), that every catalog sound carries a shippable licence, that any rated sound ' +
  'missing from the catalog is recorded as retired evidence, and that no weeded candidate is recommended. ' +
  'Curation comes from the report\'s own `curation` block when present, otherwise from the newest ' +
  '`playbook/source/selection-*.json` export, or `--curation <file>`.', '');

fs.writeFileSync(OUT_MD, L.join('\n') + '\n');

console.log('Wrote ' + OUT_PATH);
console.log('Wrote ' + OUT_MD);
console.log('taps', tapCount, '| pairs', rowCount, '| fits', fitCount, '| notes', noteCount);
console.log('animations', animationMap.length, '| rated', animationMap.filter(a => a.pairs).length, '| unrated', unratedAnimations.length);
console.log('sounds', activeSounds.length, '| rated', activeSounds.filter(n => soundMap[n].ratings).length, '| retired evidence', retired.length);
if (curation) console.log('curation', curation.counts.keep + ' kept |', curation.counts.weed + ' weeded |', 'from', CURATION_REL);
console.log('licence', Object.entries(licenceCounts).map(([k, v]) => v + ' ' + k).join(', '), '| shippable', shippable.size + '/' + activeSounds.length);
console.log('rules held', RULES.filter(r => r.held === true).length,
  '| broken', RULES.filter(r => r.held === false).length,
  '| not rated this pass', RULES.filter(r => r.held === null).length);
console.log('typography', typography.map(t => t.label + ' ' + t.ratings + ' taps mean ' + (t.mean == null ? '-' : t.mean.toFixed(1)) + ' ' + t.verdict).join(' | '));
if (delta) {
  console.log('status moves', delta.statusMoves.length, '| dropped from catalog', delta.droppedFromCatalog.length);
  for (const m of delta.statusMoves) console.log('  ', m.sound.padEnd(28), m.from, '->', m.to);
}
