'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { pathToFileURL } = require('node:url');

const ROOT = path.resolve(__dirname, '..');
const CO = require(path.join(ROOT, 'swarm-coordination.js'));
const SWARM = require(path.join(ROOT, 'swarm-overlay.js'));
const { createSwarmRelay } = require(path.join(ROOT, 'server', 'swarm-relay.js'));
const { runCoordinatorPlan } = require(path.join(ROOT, 'server', 'swarm-coordinator.js'));

test('12-agent coordination enforces hierarchical leases, S11 topology barrier, and read-only S12 QA', () => {
  assert.equal(CO.ROSTER.length, 12);
  assert.equal(SWARM.requiredModuleForOp('set_rig_angle'), 'rig');
  assert.equal(SWARM.requiredModuleForOp('set_rig_curve'), 'motion');
  assert.equal(SWARM.requiredModuleForOp('set_dsp'), 'audio');
  assert.equal(SWARM.requiredModuleForOp('set_lut'), 'color');

  const st = CO.createCoordState();
  const now = 100000;

  // Domain-wide camera lease blocks clip-level camera lease from another agent
  const a1 = CO.acquireLease(st, { agent: 'S04', domain: 'camera', clipId: '*', ttlMs: 10000 }, now);
  assert.equal(a1.ok, true);
  const a2 = CO.acquireLease(st, { agent: 'S05', domain: 'camera', clipId: 'clip-1', ttlMs: 10000 }, now);
  assert.equal(a2.ok, false);
  assert.equal(a2.status, 409);

  // Disjoint domain (color) succeeds in parallel
  const c1 = CO.acquireLease(st, { agent: 'S08', domain: 'color', clipId: '*', ttlMs: 10000 }, now);
  assert.equal(c1.ok, true);

  // S11 topology barrier conflicts with active camera lease
  const t1 = CO.acquireLease(st, { agent: 'S11', domain: 'topology', clipId: '*', ttlMs: 10000 }, now);
  assert.equal(t1.ok, false);
  assert.equal(t1.status, 409);

  // S12 read-only QA never conflicts with writers
  const q1 = CO.acquireLease(st, { agent: 'S12', domain: 'qa', clipId: '*', ttlMs: 10000 }, now);
  assert.equal(q1.ok, true);

  // Release camera -> S11 barrier succeeds, then blocks S09 SFX
  CO.releaseLease(st, { agent: 'S04', domain: 'camera' });
  const t2 = CO.acquireLease(st, { agent: 'S11', domain: 'topology', clipId: '*', ttlMs: 10000 }, now);
  assert.equal(t2.ok, true);
  const sfxBlocked = CO.acquireLease(st, { agent: 'S09', domain: 'sfx', clipId: 'cue-1', ttlMs: 10000 }, now);
  assert.equal(sfxBlocked.ok, false);
  assert.equal(sfxBlocked.status, 409);

  // Lease auto-expires cleanly after TTL
  const sfxAfterExpiry = CO.acquireLease(st, { agent: 'S09', domain: 'sfx', clipId: 'cue-1', ttlMs: 10000 }, now + 12000);
  assert.equal(sfxAfterExpiry.ok, true);
});

test('per-domain revisions prevent parallel 409 storms and enforce 423 human locks', () => {
  const st = CO.createCoordState();
  const rColor = CO.evaluateEventWrite(st, { agent: 'S08', type: 'op', op: 'set_grade', domain: 'color' }, { baseDomainRev: 0 }, 1000);
  assert.equal(rColor.ok, true);
  assert.equal(rColor.rev, 1);
  assert.equal(rColor.domainRev, 1);

  // Parallel DSP write with baseDomainRev=0 STILL succeeds even though global rev is now 1
  const rDsp = CO.evaluateEventWrite(st, { agent: 'S10', type: 'op', op: 'set_dsp', domain: 'dsp' }, { baseDomainRev: 0 }, 1000);
  assert.equal(rDsp.ok, true);
  assert.equal(rDsp.rev, 2);
  assert.equal(rDsp.domainRev, 1);

  // Stale same-domain write bounces with 409
  const staleColor = CO.evaluateEventWrite(st, { agent: 'S08', type: 'op', op: 'set_lut', domain: 'color' }, { baseDomainRev: 0 }, 1000);
  assert.equal(staleColor.ok, false);
  assert.equal(staleColor.status, 409);
  assert.equal(staleColor.reason, 'stale_domain_revision');

  // Human lock returns 423 (requires owner privilege)
  CO.evaluateEventWrite(st, { agent: 'HUMAN', type: 'lock', clipId: 'cue-7', domain: 'sfx' }, {}, 1000, { isOwner: true });
  const locked = CO.evaluateEventWrite(st, { agent: 'S09', type: 'op', op: 'move_cue', clipId: 'cue-7', domain: 'sfx' }, {}, 1000);
  assert.equal(locked.ok, false);
  assert.equal(locked.status, 423);
  assert.equal(locked.reason, 'human_lock_active');
});

test('swarm-coordinator executes a real 12-agent DAG wave plan with zero conflicts and releases all leases', async () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'swarm-coord-'));
  const { server } = createSwarmRelay({ logDir: tmpDir, roomKey: 'k-test' });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const baseUrl = 'http://127.0.0.1:' + server.address().port;

  try {
    const tasks = [
      { id: 'cut-1', agent: 'S11', op: 'split_video', payload: { time: 2.4 }, status: 'Locking hook cut' },
      { id: 'stt-1', agent: 'S02', op: 'index_words', payload: {}, status: 'Timing speech words' },
      { id: 'cap-1', agent: 'S03', op: 'set_caption_style', payload: { style: 'bold-capcut' }, deps: ['stt-1'] },
      { id: 'rig-1', agent: 'S04', op: 'set_rig_angle', payload: { angle: 'E' } },
      { id: 'mot-1', agent: 'S05', op: 'set_rig_curve', payload: { curve: 'T7' } },
      { id: 'prp-1', agent: 'S06', op: 'add_prop', payload: { kind: 'badge' } },
      { id: 'cmp-1', agent: 'S07', op: 'set_compositing', payload: { opacity: 1 } },
      { id: 'col-1', agent: 'S08', op: 'set_grade', payload: { preset: 'cinema' } },
      { id: 'sfx-1', agent: 'S09', op: 'add_cue', clipId: 'c1', payload: { id: 'c1', file: 'hf-pop.wav', t: 1.2 } },
      { id: 'dsp-1', agent: 'S10', op: 'set_dsp', payload: { hpfHz: 95, enabled: true } },
      { id: 'dir-1', agent: 'S01', op: 'add_marker', payload: { t: 2.4, label: 'Hook' } },
      { id: 'qa-1',  agent: 'S12', op: 'qa_check', payload: { targetLufs: -16 } }
    ];

    const plan = CO.planWaves(tasks);
    assert.equal(plan.ok, true);
    // S11 must run before dependent domains; S12 QA must run last
    assert.ok(plan.waves[0].some((t) => t.id === 'cut-1'));
    assert.equal(plan.waves[plan.waves.length - 1].length, 1);
    assert.equal(plan.waves[plan.waves.length - 1][0].agent, 'S12');

    const res = await runCoordinatorPlan({ url: baseUrl, room: 'dag-room', key: 'k-test', tasks });
    assert.equal(res.ok, true);
    assert.equal(res.accepted, 12);
    assert.equal(res.rejected, 0);

    const stateRes = await fetch(baseUrl + '/api/room/dag-room/state?key=k-test');
    const st = await stateRes.json();
    assert.equal(st.ok, true);
    assert.equal(st.activeLeases.length, 0, 'All leases released cleanly');
    assert.ok(st.rev >= 11);
  } finally {
    server.close();
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('ProjectRoom exposes /lease, /state, /release with S01..S12 and SQLite coord persistence', async () => {
  const mod = await import(pathToFileURL(path.join(ROOT, 'server', 'project-room.js')).href);
  const { ProjectRoom, sha256Hex } = mod;
  let coordJson = null;
  let meta = null;
  const fakeSql = {
    exec(q, ...params) {
      const t = q.trim();
      if (t.startsWith('INSERT INTO room_meta')) {
        const [owner_hash, write_hash, read_hash, is_private, created_at, expires_at] = params;
        meta = { owner_hash, write_hash, read_hash, is_private, created_at, expires_at };
      } else if (t.startsWith('SELECT owner_hash')) {
        return { toArray: () => (meta ? [meta] : []) };
      } else if (t.startsWith('INSERT INTO room_coord')) {
        coordJson = params[0];
      } else if (t.startsWith('SELECT coord_json')) {
        return { toArray: () => (coordJson ? [{ coord_json: coordJson }] : []) };
      }
      return { toArray: () => [] };
    }
  };
  const room = new ProjectRoom({ storage: { sql: fakeSql }, getWebSockets: () => [] }, {});
  const writeKey = 'sfk_' + 'b'.repeat(48);
  const readKey = 'sfv_' + 'c'.repeat(32);
  await room.fetch(new Request('https://room.internal/__internal/init', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      ownerKeyHash: await sha256Hex('sfo_' + 'a'.repeat(48)),
      writeKeyHash: await sha256Hex(writeKey),
      readKeyHash: await sha256Hex(readKey)
    })
  }));

  const lr = await room.fetch(new Request('https://w.dev/api/room/rm_1234567890abcdef/lease', {
    method: 'POST',
    headers: { Authorization: 'Bearer ' + writeKey, 'Content-Type': 'application/json' },
    body: JSON.stringify({ agent: 'S11', domain: 'topology', ttlMs: 10000 })
  }));
  assert.equal(lr.status, 200);

  const conflict = await room.fetch(new Request('https://w.dev/api/room/rm_1234567890abcdef/event', {
    method: 'POST',
    headers: { Authorization: 'Bearer ' + writeKey, 'Content-Type': 'application/json' },
    body: JSON.stringify({ agent: 'S09', type: 'op', op: 'add_cue', clipId: 'c1', payload: {} })
  }));
  assert.equal(conflict.status, 409);

  const s12 = await room.fetch(new Request('https://w.dev/api/room/rm_1234567890abcdef/event', {
    method: 'POST',
    headers: { Authorization: 'Bearer ' + writeKey, 'Content-Type': 'application/json' },
    body: JSON.stringify({ agent: 'S12', type: 'done', op: 'qa_check', status: 'QA clear' })
  }));
  assert.equal(s12.status, 200);

  const rel = await room.fetch(new Request('https://w.dev/api/room/rm_1234567890abcdef/release', {
    method: 'POST',
    headers: { Authorization: 'Bearer ' + writeKey, 'Content-Type': 'application/json' },
    body: JSON.stringify({ agent: 'S11', domain: 'topology' })
  }));
  assert.equal(rel.status, 200);

  const sr = await room.fetch(new Request('https://w.dev/api/room/rm_1234567890abcdef/state', {
    headers: { Authorization: 'Bearer ' + readKey }
  }));
  const st = await sr.json();
  assert.equal(st.ok, true);
  assert.equal(st.activeLeases.length, 0);
});
