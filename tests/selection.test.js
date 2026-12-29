// Selection gate: the home links to a curation screen driven by catalog candidates.
// Run from tools/sfx-trainer:  node tests/selection.test.js
const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const { loadAppHtml } = require('./helpers/load-app-sources');
const catalog = JSON.parse(fs.readFileSync(path.join(ROOT, 'catalog.json'), 'utf8'));
const html = loadAppHtml(ROOT);

let failures = 0;
function check(name, ok, detail) {
  if (!ok) failures++;
  console.log((ok ? 'PASS' : 'FAIL') + ' | ' + name + (detail ? ' | ' + detail : ''));
}

const candidates = Object.entries(catalog.sounds).filter(([, s]) => s.candidate === true);

check('the catalog carries thirty candidates', candidates.length === 30, candidates.length + ' candidates');
check('candidates sit in six groups of five', (() => {
  const byGroup = {};
  for (const [, s] of candidates) byGroup[s.selectionGroup] = (byGroup[s.selectionGroup] || 0) + 1;
  const groups = Object.keys(byGroup).sort();
  return groups.length === 6 && groups.every(g => byGroup[g] === 5);
})(), JSON.stringify(candidates.reduce((a, [, s]) => (a[s.selectionGroup] = (a[s.selectionGroup] || 0) + 1, a), {})));

check('candidates are owned and described', candidates.every(([, s]) =>
  s.license === 'Original synthesis - owned, no third-party samples' && (s.note || '').length >= 24));

check('the home offers a selection page', html.includes('id="selectionBtn"') &&
  html.includes('id="selectionScreen"') && html.includes('class="screen selection hidden"'));

check('the screen renders 1st/2nd/3rd class controls', html.includes('id="selGroups"') &&
  html.includes('SEL_TIERS') && html.includes('function renderSelection') &&
  html.includes('data-sel-class="class1"') && html.includes('data-sel-class="class2"') &&
  html.includes('data-sel-class="class3"') && html.includes('data-sel-play="'));

check('the screen reports progress and exports picks', html.includes('id="selMeta"') &&
  html.includes('id="selExportBtn"') && html.includes('function buildCurationPayload') &&
  html.includes('curation: buildCurationPayload()'));

check('1st/2nd/3rd class picks are stored per sound', html.includes("state.curation") &&
  html.includes("setSelection(name, value)") && html.includes("'class1'") &&
  html.includes("'class2'") && html.includes("'class3'"));

check('the four home cards are illustrated', (html.match(/class="mode-art"/g) || []).length === 4,
  (html.match(/class="mode-art"/g) || []).length + ' cards');

check('every candidate has an audio file', candidates.every(([, s]) => fs.existsSync(path.join(ROOT, s.path))));

function bodyOf(name, endMarker) {
  const start = html.indexOf('function ' + name);
  return start < 0 ? '' : html.slice(start, html.indexOf('function ' + endMarker, start));
}

const setSelectionBody = bodyOf('setSelection', 'renderSelection');
check('a pick marks the report dirty so the server gets it', /sync\.reportDirty\s*=\s*true/.test(setSelectionBody) &&
  /persistSync\(\)/.test(setSelectionBody), 'setSelection');

const sendSelectionBody = bodyOf('sendSelection', 'showSelection');

check('the picks button sends the report to the server', /function sendSelection/.test(html) &&
  /selExportBtn\.addEventListener\('click', sendSelection\)/.test(html) &&
  /sendReport\(/.test(sendSelectionBody), 'sendSelection');

check('the download is only the offline fallback', (() => {
  const body = sendSelectionBody;
  const local = body.indexOf('externalPackActive()');
  const sent = body.indexOf('sendReport(');
  const localDownload = body.indexOf('downloadSelection()');
  const fallback = body.indexOf('downloadSelection()', sent);
  return local >= 0 && local < sent && localDownload > local && localDownload < sent &&
    fallback > sent && /(!res\.ok|else)/.test(body.slice(sent, fallback));
})(), 'a local pack downloads; a failed send falls back');

console.log(failures ? failures + ' failure(s)' : 'all checks passed');
process.exit(failures ? 1 : 0);
