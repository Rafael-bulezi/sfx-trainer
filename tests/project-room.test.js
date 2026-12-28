'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { pathToFileURL } = require('node:url');

function createMockSql() {
  const events = [];
  const presence = new Map();
  let seq = 0;

  return {
    events,
    presence,
    exec(query, ...params) {
      const q = query.trim();
      if (q.startsWith('CREATE TABLE')) return { toArray: () => [] };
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
        const [project_id, agent, source, status, updated_at] = params;
        presence.set(project_id + ':' + agent, { project_id, agent, source, status, updated_at });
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

test('ProjectRoom & PresenceRegistry enforce auth, Origin allowlist, 16KB cap, cursor skip, and 20s TTL', async () => {
  const modPath = pathToFileURL(path.resolve(__dirname, '..', 'server', 'project-room.js')).href;
  const mod = await import(modPath);
  const { ProjectRoom, PresenceRegistry, isAllowedOrigin, PROJECT_ID_RE, MAX_EVENTS } = mod;

  // Origin allowlist & projectId validation
  assert.equal(isAllowedOrigin('https://sfx-trainer.vercel.app'), true);
  assert.equal(isAllowedOrigin('http://127.0.0.1:8795'), true);
  assert.equal(isAllowedOrigin('http://localhost:3000'), true);
  assert.equal(isAllowedOrigin('https://evil.example.com'), false);
  assert.equal(PROJECT_ID_RE.test('job-42_ok'), true);
  assert.equal(PROJECT_ID_RE.test('../escape'), false);
  assert.equal(PROJECT_ID_RE.test(''), false);

  const presSql = createMockSql();
  let alarmAt = 0;
  const registry = new PresenceRegistry({
    storage: {
      sql: presSql,
      setAlarm: async (ts) => { alarmAt = ts; }
    }
  });

  const roomSql = createMockSql();
  const sent = [];
  const fakeWs = {
    send: (msg) => sent.push(JSON.parse(msg)),
    close: () => {}
  };
  const env = {
    ADMIN_KEY: 'super-admin-only',
    SWARM_ROOM_KEY: 'room-scoped-secret',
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

  // 1. Rejects missing SWARM_ROOM_KEY & rejects ADMIN_KEY fallback
  const rNoAuth = await room.fetch(new Request('https://w.dev/api/room/job-1/event', {
    method: 'POST',
    body: JSON.stringify({ agent: 'S01', type: 'status', status: 'hi' })
  }));
  assert.equal(rNoAuth.status, 401);

  const rAdminFallback = await room.fetch(new Request('https://w.dev/api/room/job-1/event', {
    method: 'POST',
    headers: { Authorization: 'Bearer super-admin-only' },
    body: JSON.stringify({ agent: 'S01', type: 'status', status: 'hi' })
  }));
  assert.equal(rAdminFallback.status, 401);

  // 2. Rejects query-string key on POST /event
  const rQueryPost = await room.fetch(new Request('https://w.dev/api/room/job-1/event?key=room-scoped-secret', {
    method: 'POST',
    body: JSON.stringify({ agent: 'S01', type: 'status', status: 'hi' })
  }));
  assert.equal(rQueryPost.status, 401);

  // 3. Rejects disallowed Origin
  const rBadOrigin = await room.fetch(new Request('https://w.dev/api/room/job-1/replay', {
    headers: { Origin: 'https://evil.example.com', Authorization: 'Bearer room-scoped-secret' }
  }));
  assert.equal(rBadOrigin.status, 403);

  // 4. Rejects oversized >16KB body
  const rHuge = await room.fetch(new Request('https://w.dev/api/room/job-1/event', {
    method: 'POST',
    headers: { Authorization: 'Bearer room-scoped-secret', 'Content-Type': 'application/json' },
    body: JSON.stringify({ agent: 'S01', type: 'status', status: 'x'.repeat(17000) })
  }));
  assert.equal(rHuge.status, 413);

  // 5. Ephemeral cursor move broadcasts live WITHOUT persisting to SQLite
  const rCursor = await room.fetch(new Request('https://w.dev/api/room/job-1/event', {
    method: 'POST',
    headers: { Authorization: 'Bearer room-scoped-secret', 'Content-Type': 'application/json' },
    body: JSON.stringify({ agent: 'S04', type: 'cursor', status: 'Hovering eye-line', anchor: { surface: 'viewport', normX: 0.5, normY: 0.34 } })
  }));
  assert.equal(rCursor.status, 200);
  const dCursor = await rCursor.json();
  assert.equal(dCursor.accepted, 1);
  assert.equal(dCursor.persisted, 0);
  assert.equal(sent.length, 1);
  assert.equal(roomSql.events.length, 0);

  // 6. Discrete Gemini event persists, broadcasts, and lights up /api/presence
  const rEv = await room.fetch(new Request('https://w.dev/api/room/job-1/event', {
    method: 'POST',
    headers: { Authorization: 'Bearer room-scoped-secret', 'Content-Type': 'application/json' },
    body: JSON.stringify({ agent: 'S01', source: 'gemini', type: 'op', op: 'set_grade', status: 'Gemini balancing cut', anchor: { surface: 'inspector', control: 'grade' } })
  }));
  assert.equal(rEv.status, 200);
  const dEv = await rEv.json();
  assert.equal(dEv.persisted, 1);
  assert.equal(sent.length, 2);
  assert.ok(alarmAt > Date.now());

  const rReplay = await room.fetch(new Request('https://w.dev/api/room/job-1/replay', {
    headers: { Origin: 'https://sfx-trainer.vercel.app', Authorization: 'Bearer room-scoped-secret' }
  }));
  assert.equal(rReplay.status, 200);
  assert.equal(rReplay.headers.get('Access-Control-Allow-Origin'), 'https://sfx-trainer.vercel.app');
  const dReplay = await rReplay.json();
  assert.equal(dReplay.count, 1);
  assert.equal(dReplay.events[0].source, 'gemini');

  const rPres = await registry.fetch(new Request('https://w.dev/api/presence', {
    headers: { Origin: 'https://sfx-trainer.vercel.app' }
  }));
  const dPres = await rPres.json();
  assert.equal(dPres.totalActiveAgents, 2);
  assert.equal(dPres.activeRooms[0].source, 'gemini');
  assert.equal(dPres.activeRooms[0].room, 'job-1');

  // 7. Rolling ring buffer caps at MAX_EVENTS
  for (let i = 0; i < MAX_EVENTS + 15; i++) {
    room.persistEvent({ agent: 'S08', type: 'op', ts: i });
  }
  assert.equal(roomSql.events.length, MAX_EVENTS);

  // 8. 20s TTL prunes stale presence automatically
  for (const v of presSql.presence.values()) v.updated_at = Date.now() - 25000;
  const rPresStale = await registry.fetch(new Request('https://w.dev/api/presence'));
  const dPresStale = await rPresStale.json();
  assert.equal(dPresStale.totalActiveAgents, 0);
  assert.equal(dPresStale.activeRooms.length, 0);
});
