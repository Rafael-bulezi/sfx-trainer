// Catalog gate: the catalog, the stylesheet and the app must agree.
// Run from tools/sfx-trainer:  node tests/catalog.test.js
const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const catalog = JSON.parse(fs.readFileSync(path.join(ROOT, 'catalog.json'), 'utf8'));
const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');

let failures = 0;
function check(name, ok, detail) {
  if (!ok) failures++;
  console.log((ok ? 'PASS' : 'FAIL') + ' | ' + name + (detail ? ' | ' + detail : ''));
}

// 1. catalog.js is the catalog
const expectedJs = 'window.SFX_CATALOG = ' + JSON.stringify(catalog, null, 2).replace(/\n/g, '\r\n') + ';\r\n';
check('catalog.js matches catalog.json', fs.readFileSync(path.join(ROOT, 'catalog.js'), 'utf8') === expectedJs);

// 1b. the app script parses
{
  const blocks = [];
  const re = /<script(?![^>]*\bsrc=)[^>]*>([\s\S]*?)<\/script>/g;
  let m;
  while ((m = re.exec(html))) blocks.push(m[1]);
  const app = blocks[blocks.length - 1] || '';
  let ok = false;
  let detail = '';
  try {
    new Function(app);
    ok = true;
  } catch (e) {
    detail = e.message;
  }
  check('the app script parses', ok, detail + ' · ' + app.split('\n').length + ' lines');
}

// 2. the style sheet, rule by rule, in document order
const styleText = html.slice(html.indexOf('<style>') + 7, html.indexOf('</style>'));
const rules = [];
{
  let i = 0;
  while (i < styleText.length) {
    const open = styleText.indexOf('{', i);
    if (open < 0) break;
    const close = styleText.indexOf('}', open);
    if (close < 0) break;
    const selector = styleText.slice(i, open).trim().replace(/\/\*[\s\S]*?\*\//g, '').trim();
    const body = styleText.slice(open + 1, close);
    if (selector && !selector.startsWith('@')) rules.push({ selector, body });
    i = close + 1;
  }
}

// `anim-glitch` must not match `anim-glitch-rgb`
const owns = (selector, id) => new RegExp('\\.anim-' + id + '(?![a-z0-9-])').test(selector);

// The app measures a duration with the first rule that mentions `.anim-<id>`
// and carries an animation duration. The gate must measure the same way.
function measuredMs(id) {
  for (const r of rules) {
    if (!owns(r.selector, id)) continue;
    const decl = (r.body.match(/animation:\s*([^;]+)/) || [])[1] || '';
    const hit = decl.match(/(\d+(?:\.\d+)?)\s*(ms|s)\b/);
    if (!hit) continue;
    const ms = parseFloat(hit[1]) * (hit[2] === 's' ? 1000 : 1);
    if (Number.isFinite(ms) && ms > 0) return ms;
  }
  return null;
}

function animatedElements(id) {
  const out = new Set();
  for (const r of rules) {
    if (!owns(r.selector, id)) continue;
    if (!/animation(-name)?:\s*[^;]+/.test(r.body)) continue;
    for (const el of ['line', 'word', 'ch', 'em']) {
      if (new RegExp('\\.' + el + '\\b').test(r.selector)) out.add(el);
    }
  }
  return Array.from(out);
}

for (const [id, a] of Object.entries(catalog.animations)) {
  const ms = measuredMs(id);
  if (a.durationMs == null) {
    check('animation ' + id + ' is declared without a duration', ms == null, 'css ' + ms);
    continue;
  }
  check('animation ' + id + ' has a CSS rule', ms != null);
  if (ms != null) check('animation ' + id + ' durationMs matches the stylesheet', ms === a.durationMs, 'catalog ' + a.durationMs + ' vs css ' + ms);
}

// 3. every animation is rendered by the app: the element the stylesheet
// animates has to exist in the markup that renderCaptionInto builds
const renderBranch = html.slice(html.indexOf('function renderCaptionInto'), html.indexOf('function triggerCaptionInto'));
for (const id of Object.keys(catalog.animations)) {
  const els = animatedElements(id);
  let ok = els.length > 0;
  if (els.includes('word') || els.includes('ch')) {
    ok = ok && renderBranch.includes("'" + id + "'");
  }
  check('animation ' + id + ' has markup for its animated element', ok, 'animates: ' + (els.join(',') || 'nothing'));
}

// 4. families are known
const families = new Set(['word', 'line', 'type', 'accent']);
for (const [id, a] of Object.entries(catalog.animations)) {
  check('animation ' + id + ' family is known', families.has(a.family), a.family);
}

// 4b. motion vocabulary: every type is complete, every event resolves
{
  const types = Array.isArray(catalog.motionTypes) ? catalog.motionTypes : [];
  check('catalog carries motion types', types.length > 0, types.length + ' types');
  const kinds = new Set(Object.values(catalog.sounds).map(s => s.kind));
  const seen = new Set();
  for (const t of types) {
    check('motion type ' + t.id + ' is unique', !seen.has(t.id));
    seen.add(t.id);
    check('motion type ' + t.id + ' names known sound kinds',
      Array.isArray(t.kinds) && t.kinds.length > 0 && t.kinds.every(k => kinds.has(k)),
      (t.kinds || []).join('/'));
    check('motion type ' + t.id + ' has a duration window',
      Number.isFinite(t.minDurationSec) && Number.isFinite(t.maxDurationSec) && t.minDurationSec < t.maxDurationSec,
      t.minDurationSec + '–' + t.maxDurationSec + 's');
  }
  const overlays = catalog.overlays || {};
  check('catalog carries at least one overlay', Object.keys(overlays).length > 0);
  for (const [id, o] of Object.entries(overlays)) {
    check('overlay ' + id + ' has events with times', Array.isArray(o.events) && o.events.length > 0);
    let last = -1;
    let ordered = true;
    for (const e of o.events) {
      if (!seen.has(e.motionType)) check('overlay ' + id + ' event ' + e.id + ' resolves its motion type', false, e.motionType);
      if (!(e.t >= last)) ordered = false;
      last = e.t;
    }
    check('overlay ' + id + ' events are in time order', ordered);
    check('overlay ' + id + ' fits inside its duration', o.events.every(e => e.t < o.durationSec), o.durationSec + 's');
  }
  const motions = catalog.motion || {};
  check('catalog carries the full-frame motion stage', Object.keys(motions).length > 0);
  for (const [id, m] of Object.entries(motions)) {
    check('motion ' + id + ' ships its video and poster',
      [m.video, m.poster].every(p => !!p && fs.existsSync(path.join(ROOT, p))), m.video + ' · ' + m.poster);
    check('motion ' + id + ' declares a frame and duration',
      Number.isFinite(m.width) && Number.isFinite(m.height) && Number.isFinite(m.durationSec) && Number.isFinite(m.fps),
      m.width + ' × ' + m.height + ' · ' + m.durationSec + 's · ' + m.fps + 'fps');
    const beats = (m.events || []).filter(e => e.rail !== false);
    check('motion ' + id + ' carries numbered beats', beats.length >= 3, beats.length + ' beats');
    let last = -1;
    let ordered = true;
    let zonesOk = true;
    for (const e of m.events || []) {
      if (!seen.has(e.motionType)) check('motion ' + id + ' event ' + e.id + ' resolves its motion type', false, e.motionType);
      if (!(e.t >= last)) ordered = false;
      last = e.t;
      const z = e.zone;
      if (!Array.isArray(z) || z.length !== 4 || !z.every(Number.isFinite) ||
          z[0] < 0 || z[1] < 0 || z[2] <= z[0] || z[3] <= z[1] || z[2] > m.width || z[3] > m.height) zonesOk = false;
    }
    check('motion ' + id + ' beats are in time order and inside the clip',
      ordered && (m.events || []).every(e => e.t < m.durationSec), m.durationSec + 's');
    check('motion ' + id + ' zones sit inside the frame', zonesOk);
  }
  // the app loads the grading module before its own script
  const ovTag = html.indexOf('src="overlay.js');
  const appTag = html.lastIndexOf('<script>');
  check('overlay.js loads before the app script', ovTag > 0 && ovTag < appTag);
  check('the app renders the overlay screen', html.includes('id="overlayScreen"') && html.includes('id="ovVideo"') &&
    html.includes('function renderOvRail') && html.includes('function renderOvTiles') && html.includes('function renderOvCues'));
  check('the app exposes both stage tabs', html.includes('id="stageTabOverlay"') && html.includes('id="stageTabMotion"'));
  check('the app bins sounds per category', html.includes('id="binDialog"') && html.includes('const BIN_CATS') &&
    html.includes('function binSound') && html.includes('const excluded = binSet(key)') && html.includes('exclude: excluded'));
  check('the report payload separates both stages and the bins',
    html.includes("overlays: buildStagePayload('overlay')") && html.includes("motion: buildStagePayload('motion')") &&
    html.includes('bins: buildBinsPayload()'));
  check('the app stars strong candidates and bulk-bins a selection',
    html.includes('id="ovSelectBar"') && html.includes('<option value="starred">Starred · ') &&
    html.includes('function toggleStar') && html.includes('function syncSelectBar') &&
    html.includes('data-ov-star="') && html.includes('data-ov-pick="') &&
    html.includes('stars: buildStarsPayload()'));
  check('both stages hide all chips and mute all cues per element',
    html.includes('id="ovHideAll"') && html.includes('id="ovMuteAll"') &&
    html.includes('function toggleAllChips') && html.includes('function toggleAllMute') &&
    html.includes('data-ov-eye="') && html.includes('data-ov-mute="') &&
    html.includes('hiddenChips') && html.includes('muted.has(c.eventId)') &&
    html.includes('store.hiddenChips.indexOf(ev.id) >= 0'));
  check('the app exports pipeline house cues', html.includes('function buildHouseCues') && html.includes('houseCues: buildHouseCues(sheet)'));

  // onset is measured per file and must stay inside the file
  let onsetOk = true;
  let onsetDetail = '';
  for (const [name, s] of Object.entries(catalog.sounds)) {
    if (!Number.isFinite(s.onsetSec) || s.onsetSec < 0 || !(s.onsetSec < s.duration)) {
      onsetOk = false;
      onsetDetail = name + ' onset ' + s.onsetSec + ' / duration ' + s.duration;
      break;
    }
  }
  check('every sound has an onset inside its own duration', onsetOk, onsetDetail);
}

// 5. the app's fast-text policy, printed so the docs can be checked against it
const fast = Object.values(catalog.animations)
  .filter(a => typeof a.durationMs === 'number' && a.durationMs <= 400)
  .map(a => a.id + ' ' + a.durationMs)
  .sort();
console.log('fast animations (' + fast.length + '): ' + fast.join(', '));

// 6. the typography verdict bands are reproducible from the report
const reportPath = path.join(ROOT, 'playbook', 'source', 'report-2026-10-26.json');
if (fs.existsSync(reportPath)) {
  const report = JSON.parse(fs.readFileSync(reportPath, 'utf8'));
  const byStyle = report.summary.byStyle;
  const verdictOf = d => {
    if (!d.n) return 'NO DATA';
    if (d.n < 10) return 'THIN DATA';
    if (d.mean >= 5) return 'WORKS';
    if (d.mean >= 4) return 'USABLE';
    return 'WEAK';
  };
  for (const [id, d] of Object.entries(byStyle)) {
    console.log('typography ' + id + ' -> ' + verdictOf(d) + ' (n=' + d.n + ', mean=' + d.mean + ')');
  }
}

// 7. the graded overlay cue sheet is reproducible and pipeline-ready
{
  const cuesPath = path.join(ROOT, 'playbook', 'overlay-cues.json');
  const verdictPath = path.join(ROOT, 'playbook', 'overlay-sfx-verdict.md');
  const haveFiles = fs.existsSync(cuesPath) && fs.existsSync(verdictPath);
  check('overlay verdict and cue sheet exist', haveFiles);
  if (haveFiles) {
    const cues = JSON.parse(fs.readFileSync(cuesPath, 'utf8'));
    const verdict = fs.readFileSync(verdictPath, 'utf8');
    const ov = catalog.overlays['podcast-connect'];
    const eventIds = new Set(ov.events.map(e => e.id));
    const roles = new Set(['whoosh', 'pop', 'click', 'impact', 'riser', 'sting', 'bed']);
    const soundById = new Map(Object.values(catalog.sounds).map(s => [s.id, s]));
    check('overlay cue sheet is a non-empty array', Array.isArray(cues) && cues.length >= 3, cues.length + ' cues');
    let shapeOk = true, syncOk = true, filesOk = true, eventOk = true, detail = '';
    for (const c of cues) {
      if (!eventIds.has(c.event) || !soundById.has(c.id) || !roles.has(c.role) || !Number.isFinite(c.at) || !Number.isFinite(c.dur)) {
        shapeOk = false;
        detail = JSON.stringify(c);
      }
      if (Math.abs(c.start - (c.at - c.onset)) > 0.0015) { syncOk = false; detail = c.event + ' start ' + c.start + ' vs ' + (c.at - c.onset).toFixed(3); }
      if (!fs.existsSync(path.join(ROOT, '..', '..', c.file))) { filesOk = false; detail = c.file; }
      if (!verdict.includes('`' + c.id + '.wav`')) { eventOk = false; detail = c.id; }
    }
    check('overlay cues match the pipeline schema', shapeOk, detail);
    check('overlay cues fire early by their measured onset', syncOk, detail);
    check('overlay cue files exist on disk', filesOk, detail);
    check('the verdict names every cue it ships', eventOk, detail);
  }
}

// 8. combo variants and the stripped home are wired end to end
{
  const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
  check('stages store named combo variants with an active one',
    html.includes('variants: [], activeVariant: null') && html.includes('function ensureVariants') &&
    html.includes('function switchVariant') && html.includes('function addVariant') && html.includes('function removeVariant'));
  check('a new variant is capped at 12 letters',
    html.includes("'ABCDEFGHIJKL'") && html.includes('store.variants.length >= 12'));
  check('the live combo syncs into its variant on every save',
    html.includes('function syncVariantPicks') && html.includes('syncVariantPicks();'));
  check('the report exports every variant with its picks and house cues',
    html.includes('variants: variants') && html.includes('houseCues: buildHouseCues(vSheet)') &&
    html.includes("'Combo variants (keep every one for testing"));
  check('binning a sound drops it from every variant',
    html.includes('store.variants.map(v => v.picks)'));
  check('the home is a wordmark, one line and three illustrated cards',
    html.includes('class="mode-art"') && !html.includes('class="mode-tag"') &&
    !html.includes('id="startStatus"') && !html.includes('id="startMeta"') &&
    html.includes('id="reportTags"'));
}

// 9. remove a sound entirely from the caption critic, carried into the report
{
  const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
  check('the bin dialog offers Remove entirely',
    html.includes('id="binAll"') && html.includes('function setBinEntirely') && html.includes('function removedStore'));
  check('Remove entirely covers every mode and records the file',
    html.includes("entirely ? BIN_CATS.map(c => c.id)") && html.includes('removedStore().push(sound)') &&
    html.includes('if (!Array.isArray(s.removed)) s.removed = []'));
  check('restoring a removed sound clears the delete mark',
    html.includes('state.removed = removedStore().filter(n => n !== sound)'));
  check('the report lists the files to delete entirely',
    html.includes('removed: buildRemovedPayload()') && html.includes('Delete file') &&
    html.includes('Remove entirely — delete these files') && html.includes('**Remove entirely**'));
  check('the caption critic exposes the bin', html.includes('id="criticBinBtn"') &&
    html.includes("openBinDialog(card.sound, 'text')") && html.includes('Bin sound'));
}

console.log(failures ? '\n' + failures + ' FAILED' : '\nall checks passed');
process.exit(failures ? 1 : 0);
