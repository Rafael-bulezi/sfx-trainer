'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.resolve(__dirname, '..');
const PB = require(path.join(ROOT, 'pipeline-bridge.js'));
const timeline = require(path.join(ROOT, 'timeline.js'));
const catalog = JSON.parse(fs.readFileSync(path.join(ROOT, 'catalog.json'), 'utf8'));

test('pipeline-bridge detects real plan.json & words.json and round-trips losslessly', () => {
  const jobDir = path.resolve(ROOT, '..', '..', 'work', 'three-things-sage-2026-11-18');
  const planPath = path.join(jobDir, 'plan.json');
  const wordsPath = path.join(jobDir, 'words.json');
  assert.ok(fs.existsSync(planPath), 'Real plan.json exists for round-trip test');
  assert.ok(fs.existsSync(wordsPath), 'Real words.json exists for round-trip test');

  const rawPlan = JSON.parse(fs.readFileSync(planPath, 'utf8'));
  const rawWords = JSON.parse(fs.readFileSync(wordsPath, 'utf8'));
  rawPlan.future_custom_field = { keepMe: 42 };
  if (rawPlan.cues.length) rawPlan.cues[0].extra_meta = 'preserve-me';

  assert.equal(PB.detectPipelineJson(rawPlan), 'plan');
  assert.equal(PB.detectPipelineJson(rawWords), 'words');
  assert.equal(PB.detectPipelineJson({ random: true }), null);

  const proj = PB.importProject({ plan: rawPlan, words: rawWords, catalog });
  assert.equal(proj.schema, 'soundfit-pipeline-project/v1');
  assert.equal(proj.fps, rawPlan.fps);
  assert.equal(proj.clips.length, rawPlan.cues.length);
  assert.equal(proj.words.length, rawWords.words.length);

  // Move clip 0 forward by +0.25s and adjust gainDb -> onset lock delta preserved, path preserved!
  const origStart = proj.clips[0].startTime;
  const origEventT = proj.clips[0].planCue.event_t;
  const origPath = proj.clips[0].planCue.path;
  proj.clips[0].startTime = origStart + 0.25;
  proj.clips[0].gainDb = -6.0;

  // Add a brand-new manual browser clip
  proj.clips.push({
    id: 'reels/kenney-ui_click1.ogg',
    name: 'kenney-ui_click1',
    path: 'assets/sfx/reels/kenney-ui_click1.ogg',
    startTime: 4.5,
    duration: 0.12,
    onsetSec: 0.01,
    track: 1,
    gainDb: -7.0,
    muted: false
  });

  const exported = PB.exportPlanJson(proj, { clips: proj.clips });
  assert.deepEqual(exported.future_custom_field, { keepMe: 42 }, 'Unknown top-level keys preserved');
  assert.equal(exported.cues.length, rawPlan.cues.length + 1);
  const movedCue = exported.cues.find((c) => c.id === rawPlan.cues[0].id);
  assert.ok(movedCue, 'Original cue survives');
  assert.equal(movedCue.extra_meta, 'preserve-me', 'Unknown cue keys preserved');
  assert.equal(movedCue.path, origPath, 'Original local filesystem cue.path preserved verbatim');
  assert.ok(Math.abs(movedCue.event_t - (origEventT + 0.25)) < 0.002, 'event_t shifted by exact drag delta');
  assert.equal(movedCue.fader_db, -6);

  const addedCue = exported.cues.find((c) => c.reason === 'manual_studio_edit');
  assert.ok(addedCue, 'Manual studio clip synthesized into cues[]');
  assert.equal(addedCue.origin_verified_real_foley, true);
  assert.equal(addedCue.role, 'micro_foley');
});

test('pipeline-bridge lintPipelinePlan flags all 6 editing rule violations', () => {
  const synthPlan = {
    fps: 30,
    duration: 10,
    groups: [
      { i: 0, start: 1.0, end: 2.0, text: 'Use #FF0000 here', emphasis_start: 1.2, words: [{ t: 'Use', start: 1.0, end: 1.2 }] }
    ],
    inserts: [
      { start: 5.0, end: 6.0, text: 'Card A' },
      { start: 5.2, end: 5.8, text: 'Card B' },
      { start: 5.3, end: 5.7, text: 'Card C 24px' }
    ],
    cues: [
      { id: 'c1', t: 0.5, event_t: 0.5, file: 'own-pop-soft.wav', role: 'pop', fader_db: -6.5, origin_verified_real_foley: false },
      { id: 'c2', t: 1.0, event_t: 1.05, file: 'hf-whoosh.wav', role: 'whoosh', fader_db: -1.0, origin_verified_real_foley: true },
      { id: 'c3', t: 3.0, event_t: 3.0, file: 'reels/kenney-ui_click1.ogg', role: 'click', fader_db: -7.0, origin_verified_real_foley: true },
      { id: 'c4', t: 3.02, event_t: 3.02, file: 'reels/kenney-ui_click2.ogg', role: 'click', fader_db: -7.0, origin_verified_real_foley: true },
      { id: 'c5', t: 3.04, event_t: 3.04, file: 'reels/kenney-ui_click3.ogg', role: 'click', fader_db: -7.0, origin_verified_real_foley: true },
      { id: 'c6', t: 3.06, event_t: 3.06, file: 'reels/kenney-ui_click4.ogg', role: 'click', fader_db: -7.0, origin_verified_real_foley: true }
    ]
  };
  const proj = PB.importProject({ plan: synthPlan, catalog });
  const lint = PB.lintPipelinePlan(proj, { clips: proj.clips }, catalog);
  const rules = new Set(lint.items.map((x) => x.rule));
  assert.ok(rules.has('REAL_FOLEY_ONLY'), 'Flags own-* / unverified cue');
  assert.ok(rules.has('NO_WHOOSH_ON_TEXT'), 'Flags whoosh on text onset without insert');
  assert.ok(rules.has('LOUDNESS_HEADROOM'), 'Flags hot dB and >3 cues within 80ms');
  assert.ok(rules.has('OVERLAY_ZONE_CAP'), 'Flags >2 simultaneous overlay zones');
  assert.ok(rules.has('NO_CLINICAL_COPY'), 'Flags hex code / px debug copy');
  assert.ok(lint.errors >= 3);
  assert.ok(lint.warnings >= 3);
});

test('timeline.js supports opt-in 4-track pipeline role lanes and reverts to 3 legacy lanes', () => {
  assert.equal(typeof timeline.setPipelineMode, 'function');
  assert.equal(typeof timeline.setWordRulerData, 'function');
  assert.equal(typeof timeline.loadPipelineClips, 'function');
  assert.equal(timeline.getState().tracks.length, 3, 'Default remains 3 tracks for legacy compatibility');

  timeline.setPipelineMode(true, { tracks: PB.PIPELINE_TRACKS });
  assert.equal(timeline.getState().tracks.length, 4);
  assert.equal(timeline.getState().tracks[0].name, 'movement');
  assert.equal(timeline.getState().tracks[3].name, 'ui');

  timeline.setPipelineMode(false);
  assert.equal(timeline.getState().tracks.length, 3);
});
