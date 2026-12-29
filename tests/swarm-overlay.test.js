'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const ROOT = path.resolve(__dirname, '..');
const SWARM = require(path.join(ROOT, 'swarm-overlay.js'));
const { createSwarmRelay } = require(path.join(ROOT, 'server', 'swarm-relay.js'));

test('swarm-overlay defines 12 specialist agents S01..S12 and resolves semantic anchors cleanly', () => {
  assert.equal(SWARM.AGENTS.length, 12);
  const ids = new Set(SWARM.AGENTS.map((a) => a.id));
  for (let i = 1; i <= 12; i++) {
    assert.ok(ids.has('S' + String(i).padStart(2, '0')));
  }

  const layout = {
    timelineRect: { left: 100, top: 400, width: 800, height: 180 },
    scrollLeft: 200,
    pps: 100,
    laneRects: { 1: { top: 445, height: 42 } },
    wordRulerRect: { left: 100, top: 376, width: 800, height: 22 },
    wordRects: { 5: { left: 320, top: 378, width: 54, height: 18 } },
    viewportRect: { left: 20, top: 60, width: 300, height: 480 },
    lintRects: { NO_WHOOSH_ON_TEXT: { left: 920, top: 180, width: 240, height: 64 } },
    lintTabRect: { left: 980, top: 90, width: 90, height: 26 },
    inspectorRect: { left: 920, top: 120, width: 250, height: 400 }
  };

  // Timeline anchor: 100 + 4.5 * 100 - 200 = 350
  const tlPt = SWARM.resolveAnchor({ surface: 'timeline', time: 4.5, track: 1 }, layout);
  assert.equal(tlPt.x, 350);
  assert.equal(tlPt.y, 466);
  assert.equal(tlPt.inView, true);

  // Zoom invariance: doubling pps + adjusting scroll keeps same relative coordinate
  const tlPtZoom = SWARM.resolveAnchor(
    { surface: 'timeline', time: 4.5, track: 1 },
    Object.assign({}, layout, { pps: 200, scrollLeft: 650 })
  );
  assert.equal(tlPtZoom.x, 350);

  // Word pill lock
  const wPt = SWARM.resolveAnchor({ surface: 'word', wordIndex: 5 }, layout);
  assert.equal(wPt.x, 347);
  assert.equal(wPt.y, 387);

  // Normalized 9:16 viewport anchor
  const vPt = SWARM.resolveAnchor({ surface: 'viewport', normX: 0.5, normY: 0.25 }, layout);
  assert.equal(vPt.x, 170);
  assert.equal(vPt.y, 180);

  // Lint card anchor with fallback to tab
  const lPt = SWARM.resolveAnchor({ surface: 'lint', rule: 'NO_WHOOSH_ON_TEXT' }, layout);
  assert.ok(lPt.x > 920 && lPt.y === 212);
  const lFallback = SWARM.resolveAnchor({ surface: 'lint', rule: 'OTHER_RULE' }, layout);
  assert.equal(lFallback.x, 1025);
});

test('swarm-overlay human override locks block AI mutations and JSONL parser sorts timestamps', () => {
  const locks = new Map([['cue-12', { agent: 'HUMAN', name: 'You', ts: 1000 }]]);
  const blockedEv = SWARM.normalizeEvent({
    agent: 'S08',
    type: 'op',
    op: 'move_cue',
    clipId: 'cue-12',
    anchor: { surface: 'timeline', time: 3.1, track: 1 }
  });
  assert.equal(SWARM.shouldBlockOp(blockedEv, locks).blocked, true);

  const safeEv = SWARM.normalizeEvent({
    agent: 'S08',
    type: 'op',
    op: 'add_cue',
    clipId: 'cue-99',
    anchor: { surface: 'timeline', time: 4.1, track: 1 }
  });
  assert.equal(SWARM.shouldBlockOp(safeEv, locks).blocked, false);

  const jsonl = [
    '# comment line',
    JSON.stringify({ agent: 'S09', type: 'op', op: 'set_gain', ts: 200, anchor: { surface: 'inspector', control: 'gain' } }),
    'not-valid-json',
    JSON.stringify({ agent: 'S02', type: 'op', op: 'index_words', ts: 100, anchor: { surface: 'word', wordIndex: 0 } })
  ].join('\n');
  const parsed = SWARM.parseJsonl(jsonl);
  assert.equal(parsed.events.length, 2);
  assert.equal(parsed.skipped, 1);
  assert.equal(parsed.events[0].agent, 'S02');
  assert.equal(parsed.events[1].agent, 'S09');

  const demo = SWARM.buildDemoSequence({ durationSec: 15, words: [{}, {}, {}], trackCount: 4 });
  assert.ok(demo.length >= 15);
  assert.equal(new Set(demo.map((e) => e.agent)).size, 12, 'Demo uses all 12 specialists S01..S12');
});

test('local swarm-relay accepts 12 concurrent agent POSTs, persists JSONL, and serves /replay', async () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'swarm-test-'));
  const { server } = createSwarmRelay({ logDir: tmpDir, roomKey: 'room-secret' });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const addr = server.address();
  const base = 'http://127.0.0.1:' + addr.port;

  try {
    // Reject wrong room key
    const unauth = await fetch(base + '/api/room/job-x/event?key=wrong', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ agent: 'S01', type: 'status', status: 'nope' })
    });
    assert.equal(unauth.status, 401);

    // Fire 10 concurrent agent POSTs S01..S10
    await Promise.all(
      SWARM.AGENTS.map((a, idx) =>
        fetch(base + '/api/room/job-x/event?key=room-secret', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            agent: a.id,
            type: 'op',
            op: 'step',
            status: a.name + ' active',
            anchor: { surface: 'timeline', time: idx * 0.5, track: idx % 4 }
          })
        }).then((r) => assert.equal(r.status, 200))
      )
    );

    const replay = await fetch(base + '/api/room/job-x/replay?key=room-secret').then((r) => r.json());
    assert.equal(replay.count, 12);
    assert.equal(new Set(replay.events.map((e) => e.agent)).size, 12);
    assert.ok(fs.existsSync(path.join(tmpDir, 'job-x.jsonl')));

    // Verify /api/presence reports Gemini source distinctly for the home menu indicator
    await fetch(base + '/api/room/job-gem/event?key=room-secret', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        agent: 'S01',
        source: 'gemini',
        type: 'status',
        status: 'Gemini reviewing cut',
        anchor: { surface: 'viewport', normX: 0.5, normY: 0.2 }
      })
    }).then((r) => assert.equal(r.status, 200));

    const pres = await fetch(base + '/api/presence?key=room-secret').then((r) => r.json());
    assert.equal(pres.ok, true);
    assert.ok(pres.activeRooms.some((r) => r.room === 'job-gem' && r.source === 'gemini'));
    assert.ok(pres.totalActiveAgents >= 11);
  } finally {
    await new Promise((resolve) => server.close(resolve));
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('timeline moveClip/replaceClip and swarm replace_cue lock guard work cleanly', () => {
  const timeline = require(path.join(ROOT, 'timeline.js'));
  timeline.resetStarter();
  timeline.setPipelineMode(false);
  const clip = timeline.addClip('hf-pop.wav', 0, 1.0, { eventId: 'ev-move-1' });
  const idx = SWARM.findClipIndex(timeline.getState().clips, 'ev-move-1');
  assert.ok(idx >= 0);

  const moved = timeline.moveClip(idx, 5.5, 2, { keepTrack: true });
  assert.equal(moved.track, 2);
  assert.ok(Math.abs(moved.startTime - 5.5) < 0.05);

  const replaced = timeline.replaceClip(idx, 'bubble-pop.wav', { gainDb: -6.5, role: 'micro_foley' });
  assert.equal(replaced.id, 'bubble-pop.wav');
  assert.equal(replaced.gainDb, -6.5);
  assert.equal(replaced.planRole, 'micro_foley');

  // Verify replace_cue / swap_cue obey Human Override Lock
  const locks = new Map([['ev-move-1', { agent: 'HUMAN', ts: Date.now() }]]);
  const swapEv = SWARM.normalizeEvent({ agent: 'S08', type: 'op', op: 'replace_cue', clipId: 'ev-move-1', payload: { file: 'hf-click.wav' } });
  assert.equal(SWARM.shouldBlockOp(swapEv, locks).blocked, true);
  assert.equal(clip.eventId, 'ev-move-1');
});

test('bind_source stays non-mutating, sync_plan buffers until applyOps, and cue.track is preserved', () => {
  const API = require(path.join(ROOT, 'agent-api.js'));
  const PB = require(path.join(ROOT, 'pipeline-bridge.js'));

  assert.equal(SWARM.MUTATING_OPS.has('sync_plan'), true);
  assert.equal(API.MUTATING_OPS.has('sync_plan'), true);
  assert.equal(SWARM.MUTATING_OPS.has('bind_source'), false);

  const bound = [];
  const plans = [];
  const ctrl = SWARM.createController();
  ctrl.init({
    onBindSource: (meta) => bound.push(meta),
    onSyncPlan: (plan, _ev, opts) => plans.push({ source: plan.source, autoApply: !!(opts && opts.autoApply) })
  });

  // bind_source fires even when applyOps is false
  ctrl.ingestEvent({
    agent: 'S01',
    source: 'gemini',
    type: 'status',
    op: 'bind_source',
    payload: { source: 'vanessa_doac_highlight_9x16_compressed.mp4', width: 720, height: 1280, duration: 39.01 }
  });
  assert.equal(bound.length, 1);
  assert.equal(ctrl.getBoundSource().source, 'vanessa_doac_highlight_9x16_compressed.mp4');

  // sync_plan buffers with autoApply:false while applyOps is off
  const fakePlan = { source: 'vanessa_doac_highlight_9x16_compressed.mp4', cuts: [{ start: 1.55, end: 7.45 }], groups: [], cues: [] };
  ctrl.ingestEvent({ agent: 'S10', source: 'gemini', type: 'op', op: 'sync_plan', payload: fakePlan });
  assert.equal(plans.length, 1);
  assert.equal(plans[0].autoApply, false);

  // Toggling applyOps on mid-stream heals by calling onSyncPlan with autoApply:true
  ctrl.setApplyOps(true);
  assert.equal(plans.length, 2);
  assert.equal(plans[1].autoApply, true);

  // Explicit cue.track 0..3 is honored over roleToTrackIndex fallback
  const proj = PB.importProject({
    plan: {
      duration: 9.55,
      groups: [],
      cues: [{ id: 'c1', t: 1.0, event_t: 1.05, file: 'hf-pop', role: 'accent', track: 3, fader_db: -11 }]
    }
  });
  assert.equal(proj.clips[0].track, 3);
});

test('3-phase choreography resolves op targets, builds curved Bezier arcs, and spreads converging cursors', () => {
  const gradeT = SWARM.resolveOpTarget({ type: 'op', op: 'set_grade', payload: { preset: 'doc-print' } });
  assert.equal(gradeT.selectors[0], '[data-ed-lut="doc-print"]');
  assert.match(gradeT.label, /doc-print/i);

  const cueT = SWARM.resolveOpTarget({ type: 'op', op: 'add_cue', payload: { file: 'reels/02_ui_modern_highlight_tap.wav', t: 5.8, track: 1 } });
  assert.equal(cueT.anchor.surface, 'timeline');
  assert.equal(cueT.anchor.track, 1);
  assert.equal(cueT.isClipGhost, true);

  const doneT = SWARM.resolveOpTarget({ type: 'done', op: '' });
  assert.equal(doneT.selectors[0], '#edPlayBtn');

  const arc = SWARM.buildArcPlan({ x: 100, y: 100 }, { x: 500, y: 300 }, 'S03');
  assert.ok(arc.durationMs >= 240 && arc.durationMs <= 620);
  const start = SWARM.sampleBezierArc(arc, 0);
  const mid = SWARM.sampleBezierArc(arc, 0.5);
  const end = SWARM.sampleBezierArc(arc, 1);
  assert.equal(Math.round(start.x), 100);
  assert.equal(Math.round(end.x), 500);
  // Arc bows off straight line midpoint (300, 200)
  assert.ok(Math.hypot(mid.x - 300, mid.y - 200) > 5);

  // Four stacked cursors fan apart cleanly
  const offs = SWARM.spreadCursors([{ x: 200, y: 200 }, { x: 200, y: 200 }, { x: 200, y: 200 }, { x: 200, y: 200 }], 28);
  const shifted = offs.filter((o) => Math.hypot(o.ox, o.oy) > 4);
  assert.equal(shifted.length, 4);
});
