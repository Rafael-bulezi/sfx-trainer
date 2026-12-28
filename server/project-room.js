/**
 * Production Cloudflare Durable Objects (SQLite-backed free tier) for SOUNDFIT
 * real-time multi-agent Swarm overlay & Home presence indicator.
 *
 * Security & free-tier rules:
 * - Separate SWARM_ROOM_KEY secret (NEVER falls back to ADMIN_KEY).
 * - Strict projectId validation /^[a-zA-Z0-9_-]{1,64}$/.
 * - Strict Origin allowlist (sfx-trainer.vercel.app, 127.0.0.1:*, localhost:*).
 * - POST /event requires Authorization: Bearer <SWARM_ROOM_KEY>, max 16 KB body.
 * - ?key= accepted ONLY on WebSocket upgrades (browser WS cannot set headers).
 * - WebSocket Hibernation API (ctx.acceptWebSocket) — zero idle duration billing.
 * - Ephemeral cursor events broadcast straight to sockets (0 SQLite writes).
 * - Discrete events stored in a rolling 2,000-event ring buffer in DO SQLite.
 * - PresenceRegistry DO tracks active rooms with 20s TTL + alarm cleanup.
 */

export const PROJECT_ID_RE = /^[a-zA-Z0-9_-]{1,64}$/;
export const VALID_AGENTS = new Set(['S01', 'S02', 'S03', 'S04', 'S05', 'S06', 'S07', 'S08', 'S09', 'S10', 'HUMAN']);
export const VALID_TYPES = new Set(['op', 'cursor', 'lock', 'unlock', 'status', 'done']);
export const MAX_EVENTS = 2000;
export const MAX_EVENT_BODY_BYTES = 16384;
export const PRESENCE_TTL_MS = 20000;

export function isAllowedOrigin(origin) {
  if (!origin) return true; // Non-browser curl/Python/Gemini server requests send no Origin
  try {
    const u = new URL(origin);
    if (u.protocol === 'https:' && u.hostname === 'sfx-trainer.vercel.app') return true;
    if ((u.protocol === 'http:' || u.protocol === 'https:') && (u.hostname === '127.0.0.1' || u.hostname === 'localhost')) {
      return true;
    }
    return false;
  } catch (_) {
    return false;
  }
}

export function roomCorsHeaders(request) {
  const origin = request ? (request.headers.get('Origin') || '') : '';
  const headers = {
    'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type, Authorization',
    'Access-Control-Max-Age': '86400',
    'Vary': 'Origin'
  };
  if (origin && isAllowedOrigin(origin)) {
    headers['Access-Control-Allow-Origin'] = origin;
  }
  return headers;
}

export function constantTimeEq(a, b) {
  if (typeof a !== 'string' || typeof b !== 'string' || !a || !b) return false;
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

export function checkSwarmAuth(request, env, allowQueryParam) {
  const expected = env && env.SWARM_ROOM_KEY ? String(env.SWARM_ROOM_KEY) : '';
  if (!expected) return { ok: false, status: 503, error: 'SWARM_ROOM_KEY is not configured' };
  const auth = request.headers.get('Authorization') || '';
  let supplied = auth.startsWith('Bearer ') ? auth.slice(7).trim() : '';
  if (!supplied && allowQueryParam) {
    supplied = new URL(request.url).searchParams.get('key') || '';
  }
  if (!supplied || !constantTimeEq(supplied, expected)) {
    return { ok: false, status: 401, error: 'Unauthorized' };
  }
  return { ok: true };
}

function cleanStr(val, maxLen) {
  return String(val == null ? '' : val)
    .replace(/[\u0000-\u001f\u007f]/g, ' ')
    .trim()
    .slice(0, maxLen);
}

export function sanitizeSwarmEvent(raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const agent = String(raw.agent || '').toUpperCase().trim();
  if (!VALID_AGENTS.has(agent)) return null;
  const type = VALID_TYPES.has(String(raw.type || '').toLowerCase())
    ? String(raw.type).toLowerCase()
    : 'status';
  const tsRaw = Number(raw.ts);
  const ts = Number.isFinite(tsRaw) && tsRaw > 0 ? tsRaw : Date.now();
  const source = cleanStr(raw.source || 'swarm', 24).toLowerCase();
  const op = cleanStr(raw.op || '', 48);
  const status = cleanStr(raw.status || '', 120);
  const clipId = cleanStr(raw.clipId || '', 140);
  let anchor = null;
  if (raw.anchor && typeof raw.anchor === 'object' && !Array.isArray(raw.anchor)) {
    const surface = cleanStr(raw.anchor.surface || '', 24).toLowerCase();
    if (['timeline', 'word', 'viewport', 'lint', 'inspector'].includes(surface)) {
      anchor = { surface };
      if (Number.isFinite(Number(raw.anchor.time))) anchor.time = Math.max(0, Number(raw.anchor.time));
      if (Number.isFinite(Number(raw.anchor.track))) anchor.track = Math.max(0, Math.min(16, Math.floor(Number(raw.anchor.track))));
      if (Number.isFinite(Number(raw.anchor.wordIndex))) anchor.wordIndex = Math.max(0, Math.floor(Number(raw.anchor.wordIndex)));
      if (Number.isFinite(Number(raw.anchor.normX))) anchor.normX = Math.max(0, Math.min(1, Number(raw.anchor.normX)));
      if (Number.isFinite(Number(raw.anchor.normY))) anchor.normY = Math.max(0, Math.min(1, Number(raw.anchor.normY)));
      if (raw.anchor.rule) anchor.rule = cleanStr(raw.anchor.rule, 64);
      if (raw.anchor.control) anchor.control = cleanStr(raw.anchor.control, 32);
    }
  }
  const payload = (raw.payload && typeof raw.payload === 'object' && !Array.isArray(raw.payload))
    ? raw.payload
    : {};
  return {
    schema: 'soundfit-swarm-event/v1',
    agent,
    source,
    type,
    op,
    anchor,
    clipId,
    status,
    payload,
    ts
  };
}

function jsonResp(request, data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      ...roomCorsHeaders(request),
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store'
    }
  });
}

export class ProjectRoom {
  constructor(state, env) {
    this.state = state;
    this.env = env;
    this.sqlInit = false;
  }

  ensureSql() {
    if (this.sqlInit) return;
    this.sqlInit = true;
    const sql = this.state.storage && this.state.storage.sql;
    if (sql) {
      sql.exec(
        'CREATE TABLE IF NOT EXISTS swarm_events (' +
        'seq INTEGER PRIMARY KEY AUTOINCREMENT, ' +
        'ev_json TEXT NOT NULL, ' +
        'ts INTEGER NOT NULL)'
      );
    }
  }

  persistEvent(ev) {
    const sql = this.state.storage && this.state.storage.sql;
    if (!sql) return;
    this.ensureSql();
    sql.exec('INSERT INTO swarm_events (ev_json, ts) VALUES (?, ?)', JSON.stringify(ev), ev.ts);
    sql.exec(
      'DELETE FROM swarm_events WHERE seq <= (SELECT COALESCE(MAX(seq), 0) - ? FROM swarm_events)',
      MAX_EVENTS
    );
  }

  readReplay() {
    const sql = this.state.storage && this.state.storage.sql;
    if (!sql) return [];
    this.ensureSql();
    const rows = sql.exec('SELECT ev_json FROM swarm_events ORDER BY seq ASC LIMIT ?', MAX_EVENTS).toArray();
    const out = [];
    for (const row of rows) {
      try { out.push(JSON.parse(row.ev_json)); } catch (_) {}
    }
    return out;
  }

  broadcast(ev) {
    const msg = JSON.stringify(ev);
    const sockets = this.state.getWebSockets ? this.state.getWebSockets() : [];
    for (const ws of sockets) {
      try { ws.send(msg); } catch (_) {
        try { ws.close(1011, 'Send failed'); } catch (__) {}
      }
    }
  }

  async reportPresence(projectId, ev) {
    if (!this.env || !this.env.PRESENCE_REGISTRY || !projectId) return;
    try {
      const id = this.env.PRESENCE_REGISTRY.idFromName('__presence__');
      const stub = this.env.PRESENCE_REGISTRY.get(id);
      await stub.fetch(new Request('https://presence.internal/update', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          projectId,
          agent: ev.agent,
          source: ev.source,
          status: ev.status,
          ts: Date.now()
        })
      }));
    } catch (_) {}
  }

  async fetch(request) {
    if (request.method === 'OPTIONS') {
      return new Response(null, { status: 204, headers: roomCorsHeaders(request) });
    }
    const url = new URL(request.url);
    const origin = request.headers.get('Origin') || '';
    if (origin && !isAllowedOrigin(origin)) {
      return jsonResp(request, { ok: false, error: 'Origin not allowed' }, 403);
    }

    const match = /^\/api\/room\/([^/]+)\/(ws|replay|event|events)$/.exec(url.pathname);
    if (!match) return jsonResp(request, { ok: false, error: 'Not found' }, 404);
    const projectId = decodeURIComponent(match[1]);
    const action = match[2];
    if (!PROJECT_ID_RE.test(projectId)) {
      return jsonResp(request, { ok: false, error: 'Invalid projectId' }, 400);
    }

    if (action === 'ws' && request.method === 'GET') {
      const auth = checkSwarmAuth(request, this.env, true);
      if (!auth.ok) return jsonResp(request, { ok: false, error: auth.error }, auth.status);
      const upgrade = (request.headers.get('Upgrade') || '').toLowerCase();
      if (upgrade !== 'websocket') {
        return jsonResp(request, { ok: false, error: 'Expected WebSocket upgrade' }, 426);
      }
      const pair = new WebSocketPair();
      const [client, server] = Object.values(pair);
      if (typeof server.serializeAttachment === 'function') {
        server.serializeAttachment({ projectId, role: 'viewer', joinedAt: Date.now() });
      }
      this.state.acceptWebSocket(server);
      return new Response(null, { status: 101, webSocket: client });
    }

    if (action === 'replay' && request.method === 'GET') {
      const auth = checkSwarmAuth(request, this.env, false);
      if (!auth.ok) return jsonResp(request, { ok: false, error: auth.error }, auth.status);
      const events = this.readReplay();
      return jsonResp(request, { ok: true, projectId, count: events.length, events });
    }

    if ((action === 'event' || action === 'events') && request.method === 'POST') {
      // Write strictly requires Bearer SWARM_ROOM_KEY (never query string).
      const auth = checkSwarmAuth(request, this.env, false);
      if (!auth.ok) return jsonResp(request, { ok: false, error: auth.error }, auth.status);
      const contentLen = Number(request.headers.get('Content-Length') || 0);
      if (contentLen && contentLen > MAX_EVENT_BODY_BYTES) {
        return jsonResp(request, { ok: false, error: 'Payload too large (max 16 KB)' }, 413);
      }
      const rawText = await request.text();
      if (rawText.length > MAX_EVENT_BODY_BYTES) {
        return jsonResp(request, { ok: false, error: 'Payload too large (max 16 KB)' }, 413);
      }
      let parsed;
      try { parsed = JSON.parse(rawText); } catch (_) {
        return jsonResp(request, { ok: false, error: 'Invalid JSON' }, 400);
      }
      const rawList = Array.isArray(parsed) ? parsed : (Array.isArray(parsed.events) ? parsed.events : [parsed]);
      if (rawList.length > 25) {
        return jsonResp(request, { ok: false, error: 'Too many events in one batch (max 25)' }, 413);
      }
      let accepted = 0;
      let persisted = 0;
      let lastEv = null;
      for (const item of rawList) {
        const ev = sanitizeSwarmEvent(item);
        if (!ev) continue;
        // Free-tier rule: ephemeral cursor moves broadcast live only; discrete events persist to SQLite.
        if (ev.type !== 'cursor') {
          this.persistEvent(ev);
          persisted++;
        }
        this.broadcast(ev);
        lastEv = ev;
        accepted++;
      }
      if (!accepted) {
        return jsonResp(request, { ok: false, error: 'No valid swarm events (agent must be S01..S10 or HUMAN)' }, 400);
      }
      if (lastEv) await this.reportPresence(projectId, lastEv);
      return jsonResp(request, { ok: true, projectId, accepted, persisted });
    }

    return jsonResp(request, { ok: false, error: 'Method not allowed' }, 405);
  }

  webSocketMessage(_ws, _msg) {}
  webSocketClose(ws) {
    try { ws.close(1000, 'Closed'); } catch (_) {}
  }
  webSocketError(ws) {
    try { ws.close(1011, 'Error'); } catch (_) {}
  }
}

export class PresenceRegistry {
  constructor(state) {
    this.state = state;
    this.sqlInit = false;
  }

  ensureSql() {
    if (this.sqlInit) return;
    this.sqlInit = true;
    const sql = this.state.storage && this.state.storage.sql;
    if (sql) {
      sql.exec(
        'CREATE TABLE IF NOT EXISTS presence (' +
        'project_id TEXT NOT NULL, ' +
        'agent TEXT NOT NULL, ' +
        'source TEXT NOT NULL, ' +
        'status TEXT NOT NULL, ' +
        'updated_at INTEGER NOT NULL, ' +
        'PRIMARY KEY (project_id, agent))'
      );
    }
  }

  prune(now) {
    const sql = this.state.storage && this.state.storage.sql;
    if (!sql) return;
    this.ensureSql();
    sql.exec('DELETE FROM presence WHERE updated_at < ?', now - PRESENCE_TTL_MS);
  }

  readActive(now) {
    this.prune(now);
    const sql = this.state.storage && this.state.storage.sql;
    if (!sql) return { activeRooms: [], totalActiveAgents: 0 };
    const rows = sql.exec('SELECT project_id, agent, source, status, updated_at FROM presence ORDER BY updated_at DESC').toArray();
    const byRoom = new Map();
    for (const row of rows) {
      if (!byRoom.has(row.project_id)) {
        byRoom.set(row.project_id, {
          room: row.project_id,
          agents: [],
          source: row.source || 'swarm',
          lastAgent: row.agent,
          lastStatus: row.status || '',
          lastTs: row.updated_at
        });
      }
      const entry = byRoom.get(row.project_id);
      if (!entry.agents.includes(row.agent)) entry.agents.push(row.agent);
      if (row.source === 'gemini') entry.source = 'gemini';
    }
    const activeRooms = Array.from(byRoom.values()).map((r) => ({
      room: r.room,
      count: r.agents.length,
      agents: r.agents,
      source: r.source,
      lastAgent: r.lastAgent,
      lastStatus: r.lastStatus,
      lastTs: r.lastTs
    }));
    const totalActiveAgents = activeRooms.reduce((sum, r) => sum + r.count, 0);
    return { activeRooms, totalActiveAgents };
  }

  async alarm() {
    this.prune(Date.now());
  }

  async fetch(request) {
    if (request.method === 'OPTIONS') {
      return new Response(null, { status: 204, headers: roomCorsHeaders(request) });
    }
    const url = new URL(request.url);
    if (url.pathname === '/update' && request.method === 'POST') {
      const body = await request.json();
      const projectId = String(body.projectId || '');
      const agent = String(body.agent || '').toUpperCase();
      if (!PROJECT_ID_RE.test(projectId) || !VALID_AGENTS.has(agent)) {
        return new Response(JSON.stringify({ ok: false }), { status: 400 });
      }
      const now = Date.now();
      this.ensureSql();
      this.state.storage.sql.exec(
        'INSERT INTO presence (project_id, agent, source, status, updated_at) VALUES (?, ?, ?, ?, ?) ' +
        'ON CONFLICT(project_id, agent) DO UPDATE SET source = excluded.source, status = excluded.status, updated_at = excluded.updated_at',
        projectId,
        agent,
        cleanStr(body.source || 'swarm', 24).toLowerCase(),
        cleanStr(body.status || '', 120),
        now
      );
      if (this.state.storage.setAlarm) {
        try { await this.state.storage.setAlarm(now + PRESENCE_TTL_MS + 10000); } catch (_) {}
      }
      return new Response(JSON.stringify({ ok: true }), { headers: { 'Content-Type': 'application/json' } });
    }

    if (url.pathname === '/api/presence' && request.method === 'GET') {
      const origin = request.headers.get('Origin') || '';
      if (origin && !isAllowedOrigin(origin)) {
        return jsonResp(request, { ok: false, error: 'Origin not allowed' }, 403);
      }
      const now = Date.now();
      const data = this.readActive(now);
      return jsonResp(request, { ok: true, ...data, serverTime: now });
    }

    return jsonResp(request, { ok: false, error: 'Not found' }, 404);
  }
}
