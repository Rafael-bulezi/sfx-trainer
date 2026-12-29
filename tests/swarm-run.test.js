'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { pathToFileURL } = require('node:url');

const ROOT = path.resolve(__dirname, '..');
const CO = require(path.join(ROOT, 'swarm-coordination.js'));
const RUN = require(path.join(ROOT, 'swarm-run.js'));
const { createSwarmRelay } = require(path.join(ROOT, 'server', 'swarm-relay.js'));

test('named crew metadata maps Nico, Star, Sophie, and stage-gated Vera Critic cleanly', () => {
  assert.equal(CO.AGENT_BY_ID.S03.name, 'Nico');
  assert.equal(CO.AGENT_BY_ID.S03.shortRole, 'Typographer');
  assert.equal(CO.AGENT_BY_ID.S09.name, 'Star');
  assert.equal(CO.AGENT_BY_ID.S09.shortRole, 'Sound Designer');
  assert.equal(CO.AGENT_BY_ID.S06.name, 'Sophie');
  assert.equal(CO.AGENT_BY_ID.S06.shortRole, 'Designer');
  assert.equal(CO.AGENT_BY_ID.S12.name, 'Vera');
  assert.equal(CO.AGENT_BY_ID.S12.stage, 'critique');

  const run = RUN.createRunState({ goal: 'Test build stage', phase: 'place', invitedAgents: ['S03', 'S09'] });
  assert.equal(run.agents.S03.status, 'queued');
  assert.equal(run.agents.S09.status, 'queued');
  assert.equal(run.agents.S12.status, 'standby', 'Vera stays on standby until Critique');
  assert.equal(run.agents.S06.status, 'standby', 'Uninvited agents remain on standby');
});

test('ACK split, watch artifact bounds, deterministic signals, and stale critique downgrade work', () => {
  const run = RUN.createRunState({ phase: 'place', invitedAgents: ['S09'] });
  const a1 = RUN.normalizeAck({ agent: 'S09', op: 'add_cue', ackKind: 'staged_ack', staged: 1 });
  const a2 = RUN.normalizeAck({ agent: 'S09', op: 'add_cue', ackKind: 'applied_ack', applied: 1 });
  assert.equal(a1.ok, true);
  assert.equal(a2.ok, true);
  RUN.applyAckToRun(run, a1.ack);
  RUN.applyAckToRun(run, a2.ack);
  assert.equal(run.ackSummary.staged, 1);
  assert.equal(run.ackSummary.applied, 1);
  assert.equal(run.agents.S09.status, 'done');

  // Reject PNG or oversized watch payloads
  const pngBad = RUN.normalizeWatchPayload({ sheetDataUrl: 'data:image/png;base64,AAAA' }, 'w1');
  assert.equal(pngBad.ok, false);
  const bigBad = RUN.normalizeWatchPayload({ sheetDataUrl: 'data:image/webp;base64,' + 'A'.repeat(170000) }, 'w1');
  assert.equal(bigBad.ok, false);
  const webpOk = RUN.normalizeWatchPayload({ sheetDataUrl: 'data:image/webp;base64,UklGRgAAAABXRUJQ', times: [0.1, 1.5], metrics: { maxTimingDriftMs: 12 } }, 'w1');
  assert.equal(webpOk.ok, true);

  // Deterministic Watch signals -> Vera findings
  const findings = RUN.evaluateWatchSignals({
    maxTimingDriftMs: 85,
    worstDriftTime: 1.2,
    blackFlashTimes: [2.4],
    captionContrastRatio: 3.1,
    safeZoneOk: false,
    sfxPileupCount: 1,
    sfxPileupTime: 3.0,
    shortFadeCount: 2,
    maxCutLumaJump: 0.34
  }, { sfx: 4, captions: 2, color: 1, compositing: 3 });
  assert.equal(findings.length, 7);
  const driftF = findings.find((f) => f.rule === 'TIMING_DRIFT');
  assert.equal(driftF.expectedDomainRev, 4);

  // Applying a fix against a drifted domain rev downgrades to 'stale' (409)
  const staleRes = RUN.applyCritiqueAction(driftF, 'apply', 5);
  assert.equal(staleRes.ok, false);
  assert.equal(staleRes.status, 409);
  assert.equal(driftF.status, 'stale');
});

test('local swarm-relay supports /run, /ack, /watch/latest overwrite, and /critique stale guard', async () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'swarm-run-'));
  const { server } = createSwarmRelay({ logDir: tmpDir, roomKey: 'k-run' });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const base = 'http://127.0.0.1:' + server.address().port + '/api/room/r1';
  const hdrs = { Authorization: 'Bearer k-run', 'Content-Type': 'application/json' };
  try {
    const r1 = await fetch(base + '/run', {
      method: 'POST',
      headers: hdrs,
      body: JSON.stringify({ reset: true, goal: 'Razlo intro pass', phase: 'place', invitedAgents: ['S03', 'S09'] })
    }).then((r) => r.json());
    assert.equal(r1.ok, true);
    assert.equal(r1.run.agents.S12.status, 'standby');

    const ack = await fetch(base + '/ack', {
      method: 'POST',
      headers: hdrs,
      body: JSON.stringify({ agent: 'S09', op: 'add_cue', ackKind: 'staged_ack', staged: 1 })
    }).then((r) => r.json());
    assert.equal(ack.ok, true);
    assert.equal(ack.ackSummary.staged, 1);

    const w1 = await fetch(base + '/watch/latest', {
      method: 'POST',
      headers: hdrs,
      body: JSON.stringify({ times: [0.2, 1.4], metrics: { maxTimingDriftMs: 18 }, sheetDataUrl: 'data:image/jpeg;base64,/9j/4AAQ' })
    }).then((r) => r.json());
    assert.equal(w1.ok, true);

    const wGet = await fetch(base + '/watch/latest?key=k-run').then((r) => r.json());
    assert.equal(wGet.ok, true);
    assert.equal(wGet.watch.times.length, 2);

    const cAdd = await fetch(base + '/critique', {
      method: 'POST',
      headers: hdrs,
      body: JSON.stringify({ agentOwner: 'S09', severity: 'warn', time: 1.4, message: 'Whoosh sits on static text' })
    }).then((r) => r.json());
    assert.equal(cAdd.ok, true);
    assert.equal(cAdd.critiques.length, 1);
    const fid = cAdd.critiques[0].findingId;

    // Advance sfx domain rev via real write -> critique becomes stale on apply!
    await fetch(base + '/event', {
      method: 'POST',
      headers: hdrs,
      body: JSON.stringify({ agent: 'S09', type: 'op', op: 'add_cue', clipId: 'x1', payload: { id: 'x1', file: 'hf-pop.wav', t: 1.0 } })
    });
    const staleResp = await fetch(base + '/critique', {
      method: 'POST',
      headers: hdrs,
      body: JSON.stringify({ action: 'apply', findingId: fid })
    });
    assert.equal(staleResp.status, 409);
    const staleBody = await staleResp.json();
    assert.equal(staleBody.critique.status, 'stale');
  } finally {
    server.close();
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('ProjectRoom exposes /run, /ack, /watch/latest (read role allowed), and /critique', async () => {
  const mod = await import(pathToFileURL(path.join(ROOT, 'server', 'project-room.js')).href);
  const { ProjectRoom, sha256Hex } = mod;
  let meta = null, coordJson = null, runJson = null, watchRow = null;
  const fakeSql = {
    exec(q, ...params) {
      const t = q.trim();
      if (t.startsWith('INSERT INTO room_meta')) {
        const [owner_hash, write_hash, read_hash, is_private, created_at, expires_at] = params;
        meta = { owner_hash, write_hash, read_hash, is_private, created_at, expires_at };
      } else if (t.startsWith('SELECT owner_hash')) return { toArray: () => (meta ? [meta] : []) };
      else if (t.startsWith('INSERT INTO room_coord')) coordJson = params[0];
      else if (t.startsWith('SELECT coord_json')) return { toArray: () => (coordJson ? [{ coord_json: coordJson }] : []) };
      else if (t.startsWith('INSERT INTO room_runs')) runJson = params[0];
      else if (t.startsWith('SELECT run_json')) return { toArray: () => (runJson ? [{ run_json: runJson }] : []) };
      else if (t.startsWith('INSERT INTO room_watch')) watchRow = { watch_json: params[0], expires_at: params[1] };
      else if (t.startsWith('SELECT watch_json')) return { toArray: () => (watchRow ? [watchRow] : []) };
      return { toArray: () => [] };
    }
  };
  const room = new ProjectRoom({ storage: { sql: fakeSql }, getWebSockets: () => [] }, {});
  const writeKey = 'sfk_' + 'd'.repeat(48);
  const readKey = 'sfv_' + 'e'.repeat(32);
  await room.fetch(new Request('https://room.internal/__internal/init', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ ownerKeyHash: await sha256Hex('sfo_' + 'f'.repeat(48)), writeKeyHash: await sha256Hex(writeKey), readKeyHash: await sha256Hex(readKey) })
  }));

  const runDenied = await room.fetch(new Request('https://w.dev/api/room/rm_1234567890abcdef/run', {
    method: 'POST',
    headers: { Authorization: 'Bearer ' + readKey, 'Content-Type': 'application/json' },
    body: JSON.stringify({ goal: 'blocked' })
  }));
  assert.equal(runDenied.status, 401, 'readKey cannot mutate /run');

  const runOk = await room.fetch(new Request('https://w.dev/api/room/rm_1234567890abcdef/run', {
    method: 'POST',
    headers: { Authorization: 'Bearer ' + writeKey, 'Content-Type': 'application/json' },
    body: JSON.stringify({ goal: 'ok', phase: 'place', invitedAgents: ['S03', 'S09'] })
  }));
  assert.equal(runOk.status, 200);

  const ackSpoofDenied = await room.fetch(new Request('https://w.dev/api/room/rm_1234567890abcdef/ack', {
    method: 'POST',
    headers: { Authorization: 'Bearer ' + readKey, 'Content-Type': 'application/json' },
    body: JSON.stringify({ agent: 'S03', op: 'set_caption_style', ackKind: 'applied_ack', applied: 1 })
  }));
  assert.equal(ackSpoofDenied.status, 403, 'readKey cannot spoof agent ACKs');

  const ackBrowserOk = await room.fetch(new Request('https://w.dev/api/room/rm_1234567890abcdef/ack', {
    method: 'POST',
    headers: { Authorization: 'Bearer ' + readKey, 'Content-Type': 'application/json' },
    body: JSON.stringify({ agent: 'BROWSER', op: 'set_caption_style', ackKind: 'applied_ack', applied: 1 })
  }));
  assert.equal(ackBrowserOk.status, 200, 'readKey viewer may report bounded BROWSER ACKs on active run');

  const watchReadDenied = await room.fetch(new Request('https://w.dev/api/room/rm_1234567890abcdef/watch/latest', {
    method: 'POST',
    headers: { Authorization: 'Bearer ' + readKey, 'Content-Type': 'application/json' },
    body: JSON.stringify({ times: [0.5, 1.5], metrics: { safeZoneOk: true }, sheetDataUrl: 'data:image/webp;base64,UklGRgAAAABXRUJQ' })
  }));
  assert.equal(watchReadDenied.status, 401, 'readKey cannot overwrite watch_latest');

  const watchWriteOk = await room.fetch(new Request('https://w.dev/api/room/rm_1234567890abcdef/watch/latest', {
    method: 'POST',
    headers: { Authorization: 'Bearer ' + writeKey, 'Content-Type': 'application/json' },
    body: JSON.stringify({ times: [0.5, 1.5], metrics: { safeZoneOk: true }, sheetDataUrl: 'data:image/webp;base64,UklGRgAAAABXRUJQ' })
  }));
  assert.equal(watchWriteOk.status, 200, 'writeKey may post valid WebP watch_latest');
});
