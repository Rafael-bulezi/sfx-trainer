'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { pathToFileURL } = require('node:url');

function createMockSql() {
  const events = [];
  const presence = new Map();
  let meta = null;
  let seq = 0;

  return {
    events,
    presence,
    get meta() { return meta; },
    exec(query, ...params) {
      const q = query.trim();
      if (q.startsWith('CREATE TABLE') || q.startsWith('ALTER TABLE')) return { toArray: () => [] };
      if (q.startsWith('INSERT INTO room_meta')) {
        const [owner_hash, write_hash, read_hash, is_private, created_at, expires_at] = params;
        meta = { owner_hash, write_hash, read_hash, is_private, created_at, expires_at };
        return { toArray: () => [] };
      }
      if (q.startsWith('SELECT owner_hash, write_hash')) {
        return { toArray: () => (meta ? [meta] : []) };
      }
      if (q.startsWith('INSERT INTO swarm_events')) {
        seq++;
        events.push({ seq, ev_json: params[0], ts: params[1] });
        return { toArray: () => [] };
      }
      if (q.startsWith('DELETE FROM swarm_events')) {
        const keep = params[0];
        const maxSeq = events.length ? events[events.length - 1].seq : 0;
        const cutoff = maxSeq - keep;
        for (let i = events.length - 1; i >= 0; i--) {
          if (events[i].seq <= cutoff) events.splice(i, 1);
        }
        return { toArray: () => [] };
      }
      if (q.startsWith('SELECT ev_json FROM swarm_events')) {
        const limit = params[0];
        return { toArray: () => events.slice(0, limit).map((r) => ({ ev_json: r.ev_json })) };
      }
      if (q.startsWith('INSERT INTO presence')) {
        const [project_id, agent, source, status, is_private, updated_at] = params;
        presence.set(project_id + ':' + agent, { project_id, agent, source, status, is_private, updated_at });
        return { toArray: () => [] };
      }
      if (q.startsWith('DELETE FROM presence')) {
        const cutoff = params[0];
        for (const [k, v] of presence.entries()) {
          if (v.updated_at < cutoff) presence.delete(k);
        }
        return { toArray: () => [] };
      }
      if (q.startsWith('SELECT project_id, agent')) {
        const rows = Array.from(presence.values()).sort((a, b) => b.updated_at - a.updated_at);
        return { toArray: () => rows };
      }
      return { toArray: () => [] };
    }
  };
}

test('ProjectRoom enforces multi-tenant owner/write/read keys, private presence, Origin allowlist, 16KB cap, and revoke', async () => {
  const modPath = pathToFileURL(path.resolve(__dirname, '..', 'server', 'project-room.js')).href;
  const mod = await import(modPath);
  const { ProjectRoom, PresenceRegistry, sha256Hex, isAllowedOrigin, PROJECT_ID_RE, MAX_EVENTS } = mod;

  assert.equal(isAllowedOrigin('https://sfx-trainer.vercel.app'), true);
  assert.equal(isAllowedOrigin('http://127.0.0.1:8795'), true);
  assert.equal(isAllowedOrigin('http://localhost:3000'), true);
  assert.equal(isAllowedOrigin('https://evil.example.com'), false);
  assert.equal(PROJECT_ID_RE.test('rm_0123456789abcdef'), true);
  assert.equal(PROJECT_ID_RE.test('../escape'), false);

  const presSql = createMockSql();
  let alarmAt = 0;
  const registry = new PresenceRegistry({
    storage: { sql: presSql, setAlarm: async (ts) => { alarmAt = ts; } }
  });

  const roomSql = createMockSql();
  const sent = [];
  let closedCount = 0;
  const fakeWs = { send: (msg) => sent.push(JSON.parse(msg)), close: () => { closedCount++; } };
  const env = {
    ADMIN_KEY: 'super-admin-only',
    PRESENCE_REGISTRY: {
      idFromName: () => 'presence-id',
      get: () => ({ fetch: (req) => registry.fetch(req) })
    }
  };
  const room = new ProjectRoom({
    storage: { sql: roomSql },
    getWebSockets: () => [fakeWs],
    acceptWebSocket: () => {}
  }, env);

  const ownerKey = 'sfo_' + 'a'.repeat(48);
  const writeKey = 'sfk_' + 'b'.repeat(48);
  const readKey = 'sfv_' + 'c'.repeat(32);
  const [ownerKeyHash, writeKeyHash, readKeyHash] = await Promise.all([
    sha256Hex(ownerKey),
    sha256Hex(writeKey),
    sha256Hex(readKey)
  ]);

  // Initialize room strictly with SHA-256 hashes (no plaintext stored)
  const initRes = await room.fetch(new Request('https://room.internal/__internal/init', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ ownerKeyHash, writeKeyHash, readKeyHash })
  }));
  assert.equal(initRes.status, 200);
  assert.equal(roomSql.meta.write_hash, writeKeyHash);
  assert.notEqual(roomSql.meta.write_hash, writeKey);

  // ADMIN_KEY fallback rejected
  assert.equal((await room.fetch(new Request('https://w.dev/api/room/rm_1234567890abcdef/event', {
    method: 'POST',
    headers: { Authorization: 'Bearer super-admin-only' },
    body: JSON.stringify({ agent: 'S01', type: 'status', status: 'nope' })
  }))).status, 401);

  // readKey CANNOT write (401)
  assert.equal((await room.fetch(new Request('https://w.dev/api/room/rm_1234567890abcdef/event', {
    method: 'POST',
    headers: { Authorization: 'Bearer ' + readKey },
    body: JSON.stringify({ agent: 'S01', type: 'status', status: 'nope' })
  }))).status, 401);

  // writeKey CANNOT revoke/rotate keys (401)
  assert.equal((await room.fetch(new Request('https://w.dev/api/room/rm_1234567890abcdef/revoke', {
    method: 'POST',
    headers: { Authorization: 'Bearer ' + writeKey }
  }))).status, 401);

  // Disallowed Origin rejected (403)
  assert.equal((await room.fetch(new Request('https://w.dev/api/room/rm_1234567890abcdef/replay', {
    headers: { Origin: 'https://evil.example.com', Authorization: 'Bearer ' + readKey }
  }))).status, 403);

  // Oversized >16KB status rejected (413), while sync_plan up to 48KB is accepted
  assert.equal((await room.fetch(new Request('https://w.dev/api/room/rm_1234567890abcdef/event', {
    method: 'POST',
    headers: { Authorization: 'Bearer ' + writeKey, 'Content-Type': 'application/json' },
    body: JSON.stringify({ agent: 'S01', type: 'status', status: 'x'.repeat(17000) })
  }))).status, 413);
  assert.equal((await room.fetch(new Request('https://w.dev/api/room/rm_1234567890abcdef/event', {
    method: 'POST',
    headers: { Authorization: 'Bearer ' + writeKey, 'Content-Type': 'application/json' },
    body: JSON.stringify({ agent: 'S10', type: 'op', op: 'sync_plan', payload: { blob: 'p'.repeat(24000) } })
  }))).status, 200);
  roomSql.events.length = 0;
  sent.length = 0;
  presSql.presence.clear();

  // Cursor move broadcasts live WITHOUT persisting to SQLite
  const rCursor = await room.fetch(new Request('https://w.dev/api/room/rm_1234567890abcdef/event', {
    method: 'POST',
    headers: { Authorization: 'Bearer ' + writeKey, 'Content-Type': 'application/json' },
    body: JSON.stringify({ agent: 'S04', type: 'cursor', status: 'Hovering eye-line' })
  }));
  assert.equal((await rCursor.json()).persisted, 0);
  assert.equal(sent.length, 1);
  assert.equal(roomSql.events.length, 0);

  // Discrete Gemini event persists, broadcasts, and updates private presence
  const rEv = await room.fetch(new Request('https://w.dev/api/room/rm_1234567890abcdef/event', {
    method: 'POST',
    headers: { Authorization: 'Bearer ' + writeKey, 'Content-Type': 'application/json' },
    body: JSON.stringify({ agent: 'S01', source: 'gemini', type: 'op', op: 'set_grade', status: 'Gemini balancing cut' })
  }));
  assert.equal((await rEv.json()).persisted, 1);
  assert.equal(sent.length, 2);
  assert.ok(alarmAt > Date.now());

  // readKey CAN read replay
  const rReplay = await room.fetch(new Request('https://w.dev/api/room/rm_1234567890abcdef/replay', {
    headers: { Origin: 'https://sfx-trainer.vercel.app', Authorization: 'Bearer ' + readKey }
  }));
  assert.equal(rReplay.status, 200);
  assert.equal((await rReplay.json()).count, 1);

  // Private room does NOT leak on unfiltered /api/presence, DOES show on ?rooms=<id>
  const rGlobal = await (await registry.fetch(new Request('https://w.dev/api/presence'))).json();
  assert.equal(rGlobal.totalActiveAgents, 0);
  const rScoped = await (await registry.fetch(new Request('https://w.dev/api/presence?rooms=rm_1234567890abcdef'))).json();
  assert.equal(rScoped.totalActiveAgents, 2);
  assert.equal(rScoped.activeRooms[0].source, 'gemini');

  // Ring buffer caps at MAX_EVENTS
  for (let i = 0; i < MAX_EVENTS + 10; i++) room.persistEvent({ agent: 'S08', type: 'op', ts: i });
  assert.equal(roomSql.events.length, MAX_EVENTS);

  // ownerKey rotates keys immediately, kicks connected sockets, kills old writeKey
  const rRevoke = await room.fetch(new Request('https://w.dev/api/room/rm_1234567890abcdef/revoke', {
    method: 'POST',
    headers: { Authorization: 'Bearer ' + ownerKey }
  }));
  assert.equal(rRevoke.status, 200);
  const dRevoke = await rRevoke.json();
  assert.ok(dRevoke.writeKey.startsWith('sfk_'));
  assert.ok(dRevoke.readKey.startsWith('sfv_'));
  assert.equal(closedCount, 1);

  assert.equal((await room.fetch(new Request('https://w.dev/api/room/rm_1234567890abcdef/event', {
    method: 'POST',
    headers: { Authorization: 'Bearer ' + writeKey },
    body: JSON.stringify({ agent: 'S01', type: 'status', status: 'stale key' })
  }))).status, 401);

  // New writeKey works cleanly
  assert.equal((await room.fetch(new Request('https://w.dev/api/room/rm_1234567890abcdef/event', {
    method: 'POST',
    headers: { Authorization: 'Bearer ' + dRevoke.writeKey },
    body: JSON.stringify({ agent: 'S01', type: 'status', status: 'rotated ok' })
  }))).status, 200);
});
