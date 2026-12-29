'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');

const ROOT = path.resolve(__dirname, '..');
const CO = require(path.join(ROOT, 'swarm-coordination.js'));
const RUN = require(path.join(ROOT, 'swarm-run.js'));
const SWARM = require(path.join(ROOT, 'swarm-overlay.js'));
const { createAgentApi } = require(path.join(ROOT, 'agent-api.js'));

test('P0-3: forged agent=HUMAN cannot acquire/release leases or toggle humanLocks without owner role', () => {
  const st = CO.createCoordState();
  const l1 = CO.acquireLease(st, { agent: 'HUMAN', domain: 'sfx', clipId: 'c1' }, 1000, { isOwner: false });
  assert.equal(l1.ok, false);
  assert.equal(l1.status, 403);

  const lockForged = CO.evaluateEventWrite(st, { agent: 'HUMAN', type: 'lock', clipId: 'c1', domain: 'sfx' }, {}, 1000, { isOwner: false });
  assert.equal(lockForged.ok, false);
  assert.equal(lockForged.status, 403);
  assert.equal(st.humanLocks.size, 0);

  const lockOwner = CO.evaluateEventWrite(st, { agent: 'HUMAN', type: 'lock', clipId: 'c1', domain: 'sfx' }, {}, 1000, { isOwner: true });
  assert.equal(lockOwner.ok, true);
  assert.equal(st.humanLocks.has('c1'), true);

  const releaseForged = CO.releaseLease(st, { agent: 'HUMAN', force: true }, { isOwner: false });
  assert.equal(releaseForged.ok, false);
  assert.equal(releaseForged.status, 403);

  // Client-side shouldBlockOp ignores forged HUMAN without _trustedHuman
  const locks = new Map([['c1', { agent: 'HUMAN' }]]);
  assert.equal(SWARM.shouldBlockOp({ agent: 'HUMAN', type: 'op', op: 'delete_cue', clipId: 'c1' }, locks).blocked, true);
  assert.equal(SWARM.shouldBlockOp({ agent: 'HUMAN', _trustedHuman: true, type: 'op', op: 'delete_cue', clipId: 'c1' }, locks).blocked, false);
  assert.equal(SWARM.shouldBlockOp({ agent: 'S01', type: 'op', op: 'sync_plan' }, locks).blocked, true);
});

test('P0-4: mutating op cannot spoof domain=qa to bypass locks or S11 barrier', () => {
  const st = CO.createCoordState();
  CO.evaluateEventWrite(st, { agent: 'HUMAN', type: 'lock', clipId: 'c9', domain: 'sfx' }, {}, 1000, { isOwner: true });
  const spoof = CO.evaluateEventWrite(st, { agent: 'S09', type: 'op', op: 'move_cue', domain: 'qa', clipId: 'c9' }, {}, 1000, { isOwner: false });
  assert.equal(spoof.ok, false);
  assert.equal(spoof.status, 403);
  assert.equal(spoof.reason, 'read_only_domain_forbidden');
});

test('P1-8: planWaves does not deadlock when S11 topology explicitly depends on S02 transcript', () => {
  const res = CO.planWaves([
    { id: 't_stt', agent: 'S02', op: 'index_words', payload: {} },
    { id: 't_cut', agent: 'S11', op: 'split_video', deps: ['t_stt'], payload: { time: 2.0 } },
    { id: 't_sfx', agent: 'S09', op: 'add_cue', payload: { file: 'hf-pop.wav', t: 1.5 } },
    { id: 't_qa', agent: 'S12', op: 'qa_check', payload: {} }
  ]);
  assert.equal(res.ok, true);
  assert.equal(res.waves[0][0].id, 't_stt');
  assert.equal(res.waves[1][0].id, 't_cut');
  assert.equal(res.waves[res.waves.length - 1][0].id, 't_qa');
});

test('P0-2/P0-6/P1-4: magic bytes, base64 mod-4, suggestedOp cap, runId match, and XSS sheetDataUrl guard', () => {
  assert.equal(RUN.normalizeWatchPayload({ sheetDataUrl: 'data:image/webp;base64,AAAAAAAAAAAA' }, 'w').ok, false, 'fake webp magic rejected');
  assert.equal(RUN.normalizeWatchPayload({ sheetDataUrl: 'data:image/jpeg;base64,AAAA' }, 'w').ok, false, 'fake jpeg magic rejected');
  assert.equal(RUN.normalizeWatchPayload({ sheetDataUrl: 'data:image/webp;base64,UklGR' }, 'w').ok, false, 'bad mod-4 rejected');
  assert.equal(RUN.normalizeWatchPayload({ sheetDataUrl: 'data:image/jpeg;base64,/9j/4AAQ' }, 'w').ok, true, 'real jpeg magic accepted');

  const bigOp = { op: 'set_caption_style', payload: { style: 'x'.repeat(2500) } };
  const crit = RUN.normalizeCritique({ message: 'Too big op', suggestedOp: bigOp }, {});
  assert.equal(crit.suggestedOp, null, 'oversized suggestedOp stripped');

  const run = RUN.createRunState({ runId: 'run_a', phase: 'place', invitedAgents: ['S09'] });
  RUN.applyAckToRun(run, { runId: 'run_old', agent: 'S09', applied: 1, staged: 0, blocked: 0, skipped: 0 });
  assert.equal(run.ackSummary.applied, 0, 'stale runId ACK ignored');
  RUN.applyAckToRun(run, { runId: 'run_a', agent: 'S09', applied: 1, staged: 0, blocked: 0, skipped: 0 });
  assert.equal(run.agents.S09.status, 'done');
  RUN.applyAckToRun(run, { runId: 'run_a', agent: 'S09', applied: 0, staged: 1, blocked: 0, skipped: 0 });
  assert.equal(run.agents.S09.status, 'done', 'late staged ACK does not regress done status');

  assert.equal(SWARM.isValidSheetDataUrl("data:image/webp;base64,UklGRg==' );background:url(x)"), false);
  assert.equal(SWARM.isValidSheetDataUrl('data:image/webp;base64,UklGRgAAAABXRUJQ'), true);
});

test('P0-5: agent-api executeRawOp blocks locked clips and sync_plan when human locks exist', () => {
  const api = createAgentApi();
  let executed = 0;
  const locks = new Map([['cue-lock', { agent: 'HUMAN' }]]);
  api.registerHost({
    swarm: { MUTATING_OPS: SWARM.MUTATING_OPS, getLocks: () => locks, shouldBlockOp: SWARM.shouldBlockOp },
    executeOp: () => { executed++; return { applied: true }; }
  });
  const r1 = api.executeRawOp({ agent: 'S09', type: 'op', op: 'delete_cue', clipId: 'cue-lock' });
  assert.equal(r1.blocked, true);
  const r2 = api.executeRawOp({ agent: 'S12', type: 'op', op: 'sync_plan', payload: {} });
  assert.equal(r2.blocked, true);
  assert.equal(executed, 0);
});

test('Gesture driver maps semantic ops to real sliders/XY pad and computes exact thumb coordinates', () => {
  const pt = SWARM.computeSliderThumbPoint({ left: 100, top: 200, width: 200, height: 10 }, 0.5, 1.5, 1.0);
  assert.equal(pt.frac, 0.5);
  assert.equal(pt.x, 200);
  assert.equal(pt.y, 205);

  assert.deepEqual(SWARM.buildControlGesture({ op: 'set_grade', payload: { contrast: 1.24 } }), { kind: 'slider', inputId: 'edGrCt', value: 1.24, label: 'contrast' });
  assert.deepEqual(SWARM.buildControlGesture({ op: 'set_grade', payload: { warm: 0.22 } }), { kind: 'slider', inputId: 'edGrWa', value: 0.22, label: 'warm' });
  assert.deepEqual(SWARM.buildControlGesture({ op: 'set_dsp', payload: { hpfHz: 95 } }), { kind: 'slider', inputId: 'edDspHpf', value: 95, label: 'HPF' });
  assert.deepEqual(SWARM.buildControlGesture({ op: 'set_transform', payload: { scale: 1.18 } }), { kind: 'slider', inputId: 'edTrScale', value: 1.18, label: 'Scale' });
  assert.deepEqual(SWARM.buildControlGesture({ op: 'set_transform', payload: { rotateDeg: 4.5 } }), { kind: 'slider', inputId: 'edTrRot', value: 4.5, label: 'Rotate' });
  assert.deepEqual(SWARM.buildControlGesture({ op: 'set_transform', payload: { panX: 12, panY: -8 } }), { kind: 'xy', panX: 12, panY: -8, label: 'XY Pan' });
});

test('Autonomous swarm expandSyncPlanToOps decomposes a sync_plan into ordered real cursor gestures', () => {
  const ops = SWARM.expandSyncPlanToOps({
    source: 'razlo_nico_stitched_1.2x.mp4',
    caption_style: 'bold-capcut',
    caption_band_y: 0.72,
    colorGrade: { preset: 'cinema', brightness: 1.02, contrast: 1.2, warm: 0.08 },
    dsp: { hpfHz: 90, reverb: { mix: 0.1 } },
    cuts: [{ start: 0, end: 4.7 }, { start: 5.55, end: 7.42 }],
    videoKeyframes: [{ t: 0, scale: 1 }, { t: 3.9, scale: 1.14, panX: 2, panY: -3 }],
    cues: [{ id: 'rz-01', file: 'hf-pop.wav', t: 0.04, track: 0 }]
  });
  assert.ok(ops.length >= 10);
  assert.equal(ops[0].agent, 'S01');
  assert.ok(ops.some((o) => o.agent === 'S08' && o.payload.contrast === 1.2));
  assert.ok(ops.some((o) => o.agent === 'S10' && o.payload.hpfHz === 90));
  assert.ok(ops.some((o) => o.agent === 'S05' && o.payload.scale === 1.14));
  assert.ok(ops.some((o) => o.agent === 'S09' && o.op === 'add_cue'));
  assert.equal(ops[ops.length - 1].agent, 'S12');
});
