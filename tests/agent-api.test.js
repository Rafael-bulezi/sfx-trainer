'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');

const ROOT = path.resolve(__dirname, '..');
const API = require(path.join(ROOT, 'agent-api.js'));
const PB = require(path.join(ROOT, 'pipeline-bridge.js'));
const TL = require(path.join(ROOT, 'timeline.js'));
const SWARM = require(path.join(ROOT, 'swarm-overlay.js'));

test('agent-api applies atomic undoable batches and enforces human locks', () => {
  const api = API.createAgentApi();
  let state = {
    grade: { brightness: 1, contrast: 1, saturate: 1, sepia: 0 },
    speed: 1,
    clips: [{ id: 'c1', gainDb: -6, fadeInMs: 0, fadeOutMs: 0, voiceFx: 'none' }],
    locks: { c1: true }
  };

  api.registerHost({
    swarm: {
      MUTATING_OPS: SWARM.MUTATING_OPS,
      isLocked: (id) => !!state.locks[id],
      getLocks: () => new Map(Object.entries(state.locks).filter(([, v]) => v).map(([k]) => [k, { agent: 'HUMAN' }])),
      shouldBlockOp: SWARM.shouldBlockOp
    },
    getState: () => JSON.parse(JSON.stringify(state)),
    captureSnapshot: () => JSON.parse(JSON.stringify(state)),
    restoreSnapshot: (snap) => { state = JSON.parse(JSON.stringify(snap)); },
    executeOp: (op) => {
      if (op.op === 'set_gain') {
        const c = state.clips.find((x) => x.id === op.clipId);
        if (!c) return { applied: false, reason: 'missing' };
        c.gainDb = op.payload.gainDb;
        return { applied: true, action: 'set_gain' };
      }
      if (op.op === 'set_grade') {
        state.grade = Object.assign({}, state.grade, op.payload);
        return { applied: true, action: 'set_grade' };
      }
      if (op.op === 'set_speed') {
        state.speed = op.payload.speed;
        return { applied: true, action: 'set_speed' };
      }
      if (op.op === 'unlock_clip') {
        delete state.locks[op.clipId];
        return { applied: true, action: 'unlock' };
      }
      return { applied: false, reason: 'unsupported' };
    },
    exportBundle: () => ({ planJson: { mastering: { target_lufs: -16.0, true_peak_dbtp: -1.5 } } })
  });

  // Locked clip must be blocked while unlocked grade/speed ops commit in one undoable batch
  const r1 = api.applyOps([
    { op: 'set_gain', clipId: 'c1', payload: { gainDb: -1 } },
    { op: 'set_grade', payload: { contrast: 1.2 } },
    { op: 'set_speed', payload: { speed: 1.5 } }
  ], { agent: 'GEMINI', source: 'gemini' });

  assert.equal(r1.applied, 2);
  assert.equal(r1.blocked, 1);
  assert.equal(state.clips[0].gainDb, -6, 'Locked clip gain must stay untouched');
  assert.equal(state.grade.contrast, 1.2);
  assert.equal(state.speed, 1.5);

  // Single-step undo reverts both grade and speed atomically
  const u = api.undoBatch();
  assert.equal(u.ok, true);
  assert.equal(state.grade.contrast, 1);
  assert.equal(state.speed, 1);

  // Redo reapplies both
  const rd = api.redoBatch();
  assert.equal(rd.ok, true);
  assert.equal(state.grade.contrast, 1.2);
  assert.equal(state.speed, 1.5);

  // Mastering target reconciled to -16 / -1.5
  const bundle = api.exportBundle();
  assert.equal(bundle.masterTarget.targetLufs, -16.0);
  assert.equal(bundle.masterTarget.truePeakDbtp, -1.5);
});

test('isProjectLocked blocks unlock_clip and lock_clip while allowing seek', () => {
  const locked = true;
  const locks = new Set(['c1']);
  const api = API.createAgentApi();
  api.registerHost({
    isProjectLocked: () => locked,
    isClipLocked: (id) => locks.has(id),
    executeOp: (op) => {
      if (op.op === 'unlock_clip') { locks.delete(op.clipId); return { applied: true }; }
      if (op.op === 'seek') return { applied: true };
      return { applied: true };
    }
  });
  const res = api.applyOps([
    { op: 'unlock_clip', clipId: 'c1' },
    { op: 'lock_clip', clipId: 'c2' },
    { op: 'seek', time: 2.0 }
  ], { agent: 'GEMINI' });
  assert.equal(res.blocked, 2);
  assert.equal(res.applied, 1);
  assert.equal(locks.has('c1'), true);
});

test('P0 parity: distorted uses asoftclip and exportPlanJson preserves fades, voice_fx, keyframes, video_audio, mastering', () => {
  assert.ok(!TL.VOICE_FX_PRESETS.distorted.ffmpegHint.includes('overdrive'));
  assert.ok(TL.VOICE_FX_PRESETS.distorted.ffmpegHint.includes('asoftclip'));

  const proj = PB.importProject({
    plan: {
      source: 'demo.mp4',
      fps: 30,
      duration: 6,
      cues: [{ id: 'q1', t: 1.0, event_t: 1.0, file: 'hf-pop.wav', path: 'sfx/hf-pop.wav', role: 'impact', fader_db: -6, fade_in_ms: 120, voice_fx: 'loud' }]
    }
  });
  assert.equal(proj.clips[0].fadeInMs, 120);
  assert.equal(proj.clips[0].voiceFx, 'loud');

  const out = PB.exportPlanJson(
    proj,
    {
      clips: [
        Object.assign({}, proj.clips[0], { fadeOutMs: 250, keyframes: [{ t: 0.2, gainDb: -3 }] }),
        { id: 'bubble-pop.wav', track: 1, startTime: 2.5, gainDb: -8, fadeInMs: 40, fadeOutMs: 90, voiceFx: 'radio', keyframes: [{ t: 0.1, gainDb: -10 }] }
      ]
    },
    { videoAudio: { muted: false, volume: 0.9, voiceFx: 'bass' } }
  );

  assert.equal(out.mastering.target_lufs, -16.0);
  assert.equal(out.mastering.true_peak_dbtp, -1.5);
  assert.deepEqual(out.video_audio, { muted: false, volume: 0.9, voiceFx: 'bass' });
  assert.equal(out.cues[0].fade_in_ms, 120);
  assert.equal(out.cues[0].fade_out_ms, 250);
  assert.equal(out.cues[0].voice_fx, 'loud');
  assert.equal(out.cues[0].keyframes[0].gain_db, -3);
  assert.equal(out.cues[1].fade_in_ms, 40);
  assert.equal(out.cues[1].voice_fx, 'radio');
});

test('swarm MUTATING_OPS includes grade, lut, transform, camera_kf, voice_fx, fade, speed', () => {
  for (const op of ['set_grade', 'set_lut', 'set_transform', 'camera_kf', 'set_voice_fx', 'set_fade', 'set_speed']) {
    assert.ok(SWARM.MUTATING_OPS.has(op), 'Missing MUTATING_OP: ' + op);
  }
  const demo = SWARM.buildDemoSequence({ durationSec: 12, trackCount: 4 });
  const s10 = demo.find((e) => e.agent === 'S10' && e.status.includes('-16 LUFS') && e.status.includes('-1.5 dBTP'));
  assert.ok(s10, 'Expected S10 Voice DSP mastering check in demo sequence');
});
