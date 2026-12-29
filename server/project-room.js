/**
 * Production Cloudflare Durable Objects (SQLite-backed free tier) for SOUNDFIT
 * real-time multi-agent Swarm overlay & Home presence indicator.
 *
 * Multi-tenant self-serve pairing (1,000+ users, zero manual CLI secrets):
 * - POST /api/rooms/create mints a random room (rm_<16hex>), scoped writeKey
 *   (sfk_<48hex>), and separate readOnly watchKey (sfv_<32hex>).
 * - Only SHA-256 hashes are persisted inside ProjectRoom SQLite room_meta.
 * - POST /api/room/:projectId/revoke rotates keys immediately & closes sockets.
 * - Private rooms never appear on unfiltered GET /api/presence; browsers pass
 *   ?rooms=<owned_ids> to poll strictly their own paired rooms.
 * - Optional global env.SWARM_ROOM_KEY remains supported for legacy single-user
 *   deployments; NEVER falls back to env.ADMIN_KEY.
 *
 * Free-tier rules:
 * - WebSocket Hibernation API (ctx.acceptWebSocket) — zero idle duration billing.
 * - Ephemeral cursor events broadcast straight to sockets (0 SQLite writes).
 * - Discrete events stored in a rolling 2,000-event ring buffer in DO SQLite.
 * - PresenceRegistry DO tracks active rooms with 20s TTL + alarm cleanup.
 */

import CO from '../swarm-coordination.js';
import RUN from '../swarm-run.js';

export const PROJECT_ID_RE = /^[a-zA-Z0-9_-]{1,64}$/;
export const VALID_AGENTS = CO.VALID_AGENTS;
export const VALID_TYPES = new Set(['op', 'cursor', 'lock', 'unlock', 'status', 'done']);
export const MAX_EVENTS = 2000;
export const MAX_EVENT_BODY_BYTES = 16384;
export const MAX_SYNC_PLAN_BODY_BYTES = 49152;
export const PRESENCE_TTL_MS = 60000;
export const ROOM_TTL_MS = 24 * 60 * 60 * 1000;
export const CREATE_RATE_LIMIT_PER_HOUR = 20;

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

export function randomHex(bytes) {
  const buf = new Uint8Array(bytes);
  crypto.getRandomValues(buf);
  let out = '';
  for (let i = 0; i < buf.length; i++) out += buf[i].toString(16).padStart(2, '0');
  return out;
}

export async function sha256Hex(str) {
  const data = new TextEncoder().encode(String(str || ''));
  const digest = await crypto.subtle.digest('SHA-256', data);
  const bytes = new Uint8Array(digest);
  let out = '';
  for (let i = 0; i < bytes.length; i++) out += bytes[i].toString(16).padStart(2, '0');
  return out;
}

export function extractToken(request, allowQueryParam) {
  const auth = request.headers.get('Authorization') || '';
  if (auth.startsWith('Bearer ')) return auth.slice(7).trim();
  if (allowQueryParam) return new URL(request.url).searchParams.get('key') || '';
  return '';
}

export async function checkSwarmRoomAuth(request, env, roomMeta, mode, allowQueryParam) {
  const supplied = extractToken(request, allowQueryParam);
  const hasGlobal = !!(env && env.SWARM_ROOM_KEY);
  const hasRoomKeys = !!(roomMeta && (roomMeta.ownerKeyHash || roomMeta.writeKeyHash || roomMeta.readKeyHash));

  if (!hasGlobal && !hasRoomKeys) {
    return { ok: false, status: 503, error: 'Room has no key configured. Generate a pairing key in Soundfit.' };
  }
  if (!supplied) return { ok: false, status: 401, error: 'Unauthorized' };

  // Never fall back to ADMIN_KEY.
  if (hasGlobal && constantTimeEq(supplied, String(env.SWARM_ROOM_KEY))) {
    return { ok: true, role: 'owner' };
  }

  if (hasRoomKeys) {
    if (roomMeta.expiresAt && Date.now() > roomMeta.expiresAt) {
      return { ok: false, status: 401, error: 'Room key expired. Generate a new key in Soundfit.' };
    }
    const h = await sha256Hex(supplied);
    if (roomMeta.ownerKeyHash && constantTimeEq(h, roomMeta.ownerKeyHash)) {
      return { ok: true, role: 'owner' };
    }
    if (mode !== 'owner' && roomMeta.writeKeyHash && constantTimeEq(h, roomMeta.writeKeyHash)) {
      return { ok: true, role: 'write' };
    }
    if (mode === 'read' && roomMeta.readKeyHash && constantTimeEq(h, roomMeta.readKeyHash)) {
      return { ok: true, role: 'read' };
    }
  }
  return { ok: false, status: 401, error: 'Unauthorized' };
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
      sql.exec(
        'CREATE TABLE IF NOT EXISTS room_meta (' +
        'id INTEGER PRIMARY KEY CHECK (id = 1), ' +
        'owner_hash TEXT NOT NULL DEFAULT \'\', ' +
        'write_hash TEXT NOT NULL, ' +
        'read_hash TEXT NOT NULL, ' +
        'is_private INTEGER NOT NULL DEFAULT 1, ' +
        'created_at INTEGER NOT NULL, ' +
        'expires_at INTEGER NOT NULL)'
      );
      try { sql.exec('ALTER TABLE room_meta ADD COLUMN owner_hash TEXT NOT NULL DEFAULT \'\''); } catch (_) {}
      sql.exec(
        'CREATE TABLE IF NOT EXISTS room_coord (' +
        'id INTEGER PRIMARY KEY CHECK (id = 1), ' +
        'coord_json TEXT NOT NULL)'
      );
      sql.exec(
        'CREATE TABLE IF NOT EXISTS room_runs (' +
        'id INTEGER PRIMARY KEY CHECK (id = 1), ' +
        'run_json TEXT NOT NULL)'
      );
      sql.exec(
        'CREATE TABLE IF NOT EXISTS room_watch (' +
        'id INTEGER PRIMARY KEY CHECK (id = 1), ' +
        'watch_json TEXT NOT NULL, ' +
        'expires_at INTEGER NOT NULL)'
      );
    }
  }

  readRun() {
    if (this._runMem) return this._runMem;
    const sql = this.state.storage && this.state.storage.sql;
    if (sql) {
      this.ensureSql();
      const rows = sql.exec('SELECT run_json FROM room_runs WHERE id = 1').toArray();
      if (rows.length && rows[0].run_json) {
        try {
          this._runMem = RUN.createRunState(JSON.parse(rows[0].run_json));
          return this._runMem;
        } catch (_) {}
      }
    }
    this._runMem = null;
    return null;
  }

  saveRun(runState) {
    this._runMem = runState;
    const sql = this.state.storage && this.state.storage.sql;
    if (!sql || !runState) return;
    this.ensureSql();
    sql.exec(
      'INSERT INTO room_runs (id, run_json) VALUES (1, ?) ' +
      'ON CONFLICT(id) DO UPDATE SET run_json = excluded.run_json',
      JSON.stringify(runState)
    );
  }

  readWatch() {
    const now = Date.now();
    if (this._watchMem && this._watchMem.expiresAt > now) return this._watchMem;
    const sql = this.state.storage && this.state.storage.sql;
    if (sql) {
      this.ensureSql();
      const rows = sql.exec('SELECT watch_json, expires_at FROM room_watch WHERE id = 1').toArray();
      if (rows.length && rows[0].watch_json && Number(rows[0].expires_at) > now) {
        try {
          this._watchMem = JSON.parse(rows[0].watch_json);
          return this._watchMem;
        } catch (_) {}
      }
    }
    this._watchMem = null;
    return null;
  }

  saveWatch(artifact) {
    this._watchMem = artifact;
    const sql = this.state.storage && this.state.storage.sql;
    if (!sql || !artifact) return;
    this.ensureSql();
    sql.exec(
      'INSERT INTO room_watch (id, watch_json, expires_at) VALUES (1, ?, ?) ' +
      'ON CONFLICT(id) DO UPDATE SET watch_json = excluded.watch_json, expires_at = excluded.expires_at',
      JSON.stringify(artifact),
      Number(artifact.expiresAt) || (Date.now() + RUN.WATCH_TTL_MS)
    );
  }

  readCoord() {
    if (this._coordMem) {
      this._coordMem.leases = CO.purgeExpiredLeases(this._coordMem.leases, Date.now());
      return this._coordMem;
    }
    const sql = this.state.storage && this.state.storage.sql;
    if (sql) {
      this.ensureSql();
      const rows = sql.exec('SELECT coord_json FROM room_coord WHERE id = 1').toArray();
      if (rows.length && rows[0].coord_json) {
        try {
          this._coordMem = CO.createCoordState(JSON.parse(rows[0].coord_json));
          return this._coordMem;
        } catch (_) {}
      }
    }
    this._coordMem = CO.createCoordState();
    return this._coordMem;
  }

  saveCoord(coord) {
    this._coordMem = coord;
    const sql = this.state.storage && this.state.storage.sql;
    if (!sql) return;
    this.ensureSql();
    const serialized = JSON.stringify({
      rev: coord.rev,
      domainRev: coord.domainRev,
      leases: CO.purgeExpiredLeases(coord.leases, Date.now()),
      humanLocks: Array.from(coord.humanLocks)
    });
    sql.exec(
      'INSERT INTO room_coord (id, coord_json) VALUES (1, ?) ' +
      'ON CONFLICT(id) DO UPDATE SET coord_json = excluded.coord_json',
      serialized
    );
  }

  readMeta() {
    const sql = this.state.storage && this.state.storage.sql;
    if (!sql) return null;
    this.ensureSql();
    const rows = sql.exec('SELECT owner_hash, write_hash, read_hash, is_private, created_at, expires_at FROM room_meta WHERE id = 1').toArray();
    if (!rows.length) return null;
    const r = rows[0];
    return {
      ownerKeyHash: r.owner_hash || '',
      writeKeyHash: r.write_hash,
      readKeyHash: r.read_hash,
      isPrivate: !!r.is_private,
      createdAt: r.created_at,
      expiresAt: r.expires_at
    };
  }

  saveMeta(ownerHash, writeHash, readHash, isPrivate, now) {
    const sql = this.state.storage && this.state.storage.sql;
    if (!sql) return;
    this.ensureSql();
    const expiresAt = now + ROOM_TTL_MS;
    sql.exec(
      'INSERT INTO room_meta (id, owner_hash, write_hash, read_hash, is_private, created_at, expires_at) VALUES (1, ?, ?, ?, ?, ?, ?) ' +
      'ON CONFLICT(id) DO UPDATE SET owner_hash = excluded.owner_hash, write_hash = excluded.write_hash, read_hash = excluded.read_hash, ' +
      'is_private = excluded.is_private, expires_at = excluded.expires_at',
      ownerHash,
      writeHash,
      readHash,
      isPrivate ? 1 : 0,
      now,
      expiresAt
    );
    return expiresAt;
  }

  closeAllSockets(reason) {
    const sockets = this.state.getWebSockets ? this.state.getWebSockets() : [];
    for (const ws of sockets) {
      try { ws.close(1008, reason || 'Key rotated'); } catch (_) {}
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

  async reportPresence(projectId, ev, isPrivate) {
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
          isPrivate: !!isPrivate,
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

    // Internal init called solely by worker POST /api/rooms/create
    if (url.pathname === '/__internal/init' && request.method === 'POST') {
      const body = await request.json();
      const now = Date.now();
      const expiresAt = this.saveMeta(String(body.ownerKeyHash || ''), String(body.writeKeyHash || ''), String(body.readKeyHash || ''), true, now);
      return new Response(JSON.stringify({ ok: true, expiresAt }), { headers: { 'Content-Type': 'application/json' } });
    }

    const watchMatch = /^\/api\/room\/([^/]+)\/watch\/([^/]+)$/.exec(url.pathname);
    const match = watchMatch ? null : /^\/api\/room\/([^/]+)\/(ws|replay|event|events|revoke|lease|release|state|run|ack|critique)$/.exec(url.pathname);
    if (!match && !watchMatch) return jsonResp(request, { ok: false, error: 'Not found' }, 404);
    const projectId = decodeURIComponent(watchMatch ? watchMatch[1] : match[1]);
    const action = watchMatch ? 'watch' : match[2];
    const waveId = watchMatch ? decodeURIComponent(watchMatch[2]) : '';
    if (!PROJECT_ID_RE.test(projectId)) {
      return jsonResp(request, { ok: false, error: 'Invalid projectId' }, 400);
    }

    const meta = this.readMeta();

    if (action === 'revoke' && request.method === 'POST') {
      const auth = await checkSwarmRoomAuth(request, this.env, meta, 'owner', false);
      if (!auth.ok) return jsonResp(request, { ok: false, error: auth.error }, auth.status);
      const writeKey = 'sfk_' + randomHex(24);
      const readKey = 'sfv_' + randomHex(16);
      const [writeHash, readHash] = await Promise.all([sha256Hex(writeKey), sha256Hex(readKey)]);
      const expiresAt = this.saveMeta(meta ? meta.ownerKeyHash : '', writeHash, readHash, true, Date.now());
      this.closeAllSockets('Room key rotated');
      return jsonResp(request, {
        ok: true,
        projectId,
        writeKey,
        readKey,
        expiresAt
      });
    }

    if (action === 'ws' && request.method === 'GET') {
      const auth = await checkSwarmRoomAuth(request, this.env, meta, 'read', true);
      if (!auth.ok) return jsonResp(request, { ok: false, error: auth.error }, auth.status);
      const upgrade = (request.headers.get('Upgrade') || '').toLowerCase();
      if (upgrade !== 'websocket') {
        return jsonResp(request, { ok: false, error: 'Expected WebSocket upgrade' }, 426);
      }
      const pair = new WebSocketPair();
      const [client, server] = Object.values(pair);
      if (typeof server.serializeAttachment === 'function') {
        server.serializeAttachment({ projectId, role: auth.role, joinedAt: Date.now() });
      }
      this.state.acceptWebSocket(server);
      return new Response(null, { status: 101, webSocket: client });
    }

    if (action === 'state' && request.method === 'GET') {
      const auth = await checkSwarmRoomAuth(request, this.env, meta, 'read', false);
      if (!auth.ok) return jsonResp(request, { ok: false, error: auth.error }, auth.status);
      const coord = this.readCoord();
      return jsonResp(request, {
        ok: true,
        schema: CO.SCHEMA,
        projectId,
        rev: coord.rev,
        domainRev: Object.assign({}, coord.domainRev),
        activeLeases: coord.leases.slice(),
        humanLocks: Array.from(coord.humanLocks)
      });
    }

    if (action === 'lease' && request.method === 'POST') {
      const auth = await checkSwarmRoomAuth(request, this.env, meta, 'write', false);
      if (!auth.ok) return jsonResp(request, { ok: false, error: auth.error }, auth.status);
      const cl = Number(request.headers.get('Content-Length') || 0);
      if (cl && cl > 4096) return jsonResp(request, { ok: false, error: 'Lease payload too large' }, 413);
      const rawLease = await request.text();
      if (RUN.utf8Bytes(rawLease) > 4096) return jsonResp(request, { ok: false, error: 'Lease payload too large' }, 413);
      let body = {};
      try { body = JSON.parse(rawLease || '{}'); } catch (_) { return jsonResp(request, { ok: false, error: 'Invalid JSON' }, 400); }
      if (!body || typeof body !== 'object' || Array.isArray(body)) return jsonResp(request, { ok: false, error: 'Invalid lease payload' }, 400);
      const coord = this.readCoord();
      const out = CO.acquireLease(coord, body, Date.now(), { isOwner: auth.role === 'owner' });
      if (!out.ok) return jsonResp(request, out, out.status || 409);
      this.saveCoord(coord);
      return jsonResp(request, { projectId, ...out });
    }

    if (action === 'release' && request.method === 'POST') {
      const auth = await checkSwarmRoomAuth(request, this.env, meta, 'write', false);
      if (!auth.ok) return jsonResp(request, { ok: false, error: auth.error }, auth.status);
      const cl = Number(request.headers.get('Content-Length') || 0);
      if (cl && cl > 4096) return jsonResp(request, { ok: false, error: 'Release payload too large' }, 413);
      const rawRel = await request.text();
      if (RUN.utf8Bytes(rawRel) > 4096) return jsonResp(request, { ok: false, error: 'Release payload too large' }, 413);
      let body = {};
      try { body = JSON.parse(rawRel || '{}'); } catch (_) { return jsonResp(request, { ok: false, error: 'Invalid JSON' }, 400); }
      if (!body || typeof body !== 'object' || Array.isArray(body)) return jsonResp(request, { ok: false, error: 'Invalid release payload' }, 400);
      const coord = this.readCoord();
      const out = CO.releaseLease(coord, body, { isOwner: auth.role === 'owner' });
      if (!out.ok) return jsonResp(request, out, out.status || 403);
      this.saveCoord(coord);
      return jsonResp(request, { projectId, ...out });
    }

    if (action === 'run' && request.method === 'GET') {
      const auth = await checkSwarmRoomAuth(request, this.env, meta, 'read', false);
      if (!auth.ok) return jsonResp(request, { ok: false, error: auth.error }, auth.status);
      const runState = this.readRun();
      return jsonResp(request, { ok: true, projectId, run: runState });
    }

    if (action === 'run' && request.method === 'POST') {
      const auth = await checkSwarmRoomAuth(request, this.env, meta, 'write', false);
      if (!auth.ok) return jsonResp(request, { ok: false, error: auth.error }, auth.status);
      const cl = Number(request.headers.get('Content-Length') || 0);
      if (cl && cl > 32768) return jsonResp(request, { ok: false, error: 'Run payload too large (max 32 KB)' }, 413);
      const rawText = await request.text();
      if (RUN.utf8Bytes(rawText) > 32768) return jsonResp(request, { ok: false, error: 'Run payload too large (max 32 KB)' }, 413);
      let body = {};
      try { body = JSON.parse(rawText || '{}'); } catch (_) { return jsonResp(request, { ok: false, error: 'Invalid JSON' }, 400); }
      const existing = this.readRun();
      const merged = (body.reset || !existing)
        ? RUN.createRunState(body)
        : RUN.createRunState({
            ...existing,
            ...body,
            agents: { ...existing.agents, ...(body.agents || {}) },
            ackSummary: existing.ackSummary,
            critiques: Array.isArray(body.critiques) ? body.critiques : existing.critiques,
            watchMeta: body.watchMeta !== undefined ? body.watchMeta : existing.watchMeta,
            updatedAt: Date.now()
          });
      this.saveRun(merged);
      this.broadcast({ schema: RUN.SCHEMA, type: 'run_update', run: merged, ts: Date.now() });
      return jsonResp(request, { ok: true, projectId, run: merged });
    }

    if (action === 'ack' && request.method === 'POST') {
      // Read-role browser viewers may ONLY report bounded viewer ACKs ('BROWSER', {0,1} counters) on an active run.
      const auth = await checkSwarmRoomAuth(request, this.env, meta, 'read', false);
      if (!auth.ok) return jsonResp(request, { ok: false, error: auth.error }, auth.status);
      const cl = Number(request.headers.get('Content-Length') || 0);
      if (cl && cl > 4096) return jsonResp(request, { ok: false, error: 'ACK too large' }, 413);
      const rawText = await request.text();
      if (RUN.utf8Bytes(rawText) > 4096) return jsonResp(request, { ok: false, error: 'ACK too large' }, 413);
      let body = {};
      try { body = JSON.parse(rawText || '{}'); } catch (_) { return jsonResp(request, { ok: false, error: 'Invalid JSON' }, 400); }
      const runState = this.readRun();
      if (!runState) return jsonResp(request, { ok: false, error: 'No active run to acknowledge' }, 404);
      const isViewer = auth.role === 'read';
      if (isViewer && body.agent && String(body.agent).toUpperCase().trim() !== 'BROWSER') {
        return jsonResp(request, { ok: false, error: 'readKey may only post BROWSER ACKs' }, 403);
      }
      const parsed = RUN.normalizeAck(body, { viewerOnly: isViewer });
      if (!parsed.ok) return jsonResp(request, { ok: false, error: parsed.error }, 400);
      if (isViewer && parsed.ack.runId && parsed.ack.runId !== runState.runId) {
        return jsonResp(request, { ok: false, error: 'Stale runId on viewer ACK' }, 409);
      }
      if (!parsed.ack.runId) parsed.ack.runId = runState.runId;
      RUN.applyAckToRun(runState, parsed.ack);
      this.saveRun(runState);
      this.broadcast({ schema: RUN.SCHEMA, type: 'ack_update', ack: parsed.ack, ackSummary: runState.ackSummary, ts: Date.now() });
      return jsonResp(request, { ok: true, projectId, ack: parsed.ack, ackSummary: runState.ackSummary });
    }

    if (action === 'watch' && request.method === 'GET') {
      const auth = await checkSwarmRoomAuth(request, this.env, meta, 'read', false);
      if (!auth.ok) return jsonResp(request, { ok: false, error: auth.error }, auth.status);
      return jsonResp(request, { ok: true, projectId, watch: this.readWatch() });
    }

    if (action === 'watch' && request.method === 'POST') {
      // Strictly require write/owner role so read-only viewers cannot spoof Vera frame sheets or telemetry.
      const auth = await checkSwarmRoomAuth(request, this.env, meta, 'write', false);
      if (!auth.ok) return jsonResp(request, { ok: false, error: auth.error }, auth.status);
      const maxWatchBytes = RUN.MAX_WATCH_DATA_URL_BYTES + RUN.MAX_TELEMETRY_BYTES + 2048;
      const cl = Number(request.headers.get('Content-Length') || 0);
      if (cl && cl > maxWatchBytes) return jsonResp(request, { ok: false, error: 'Watch payload too large' }, 413);
      const rawText = await request.text();
      if (RUN.utf8Bytes(rawText) > maxWatchBytes) {
        return jsonResp(request, { ok: false, error: 'Watch payload too large' }, 413);
      }
      let body = {};
      try { body = JSON.parse(rawText || '{}'); } catch (_) { return jsonResp(request, { ok: false, error: 'Invalid JSON' }, 400); }
      const norm = RUN.normalizeWatchPayload(body, waveId);
      if (!norm.ok) return jsonResp(request, { ok: false, error: norm.error }, 400);
      this.saveWatch(norm.artifact);
      const runState = this.readRun();
      if (runState) {
        runState.watchMeta = {
          waveId: norm.artifact.waveId,
          pass: norm.artifact.pass,
          cols: norm.artifact.cols,
          rows: norm.artifact.rows,
          times: norm.artifact.times,
          metrics: norm.artifact.metrics,
          sheetBytes: norm.artifact.sheetBytes,
          ts: norm.artifact.ts
        };
        runState.updatedAt = Date.now();
        this.saveRun(runState);
      }
      this.broadcast({
        schema: RUN.SCHEMA,
        type: 'watch_update',
        watchMeta: { waveId: norm.artifact.waveId, times: norm.artifact.times, metrics: norm.artifact.metrics, sheetBytes: norm.artifact.sheetBytes, ts: norm.artifact.ts }
      });
      return jsonResp(request, { ok: true, projectId, waveId: norm.artifact.waveId, sheetBytes: norm.artifact.sheetBytes, expiresAt: norm.artifact.expiresAt });
    }

    if (action === 'critique' && request.method === 'POST') {
      const auth = await checkSwarmRoomAuth(request, this.env, meta, 'write', false);
      if (!auth.ok) return jsonResp(request, { ok: false, error: auth.error }, auth.status);
      const cl = Number(request.headers.get('Content-Length') || 0);
      if (cl && cl > 32768) return jsonResp(request, { ok: false, error: 'Critique payload too large (max 32 KB)' }, 413);
      const rawText = await request.text();
      if (RUN.utf8Bytes(rawText) > 32768) return jsonResp(request, { ok: false, error: 'Critique payload too large (max 32 KB)' }, 413);
      let body = {};
      try { body = JSON.parse(rawText || '{}'); } catch (_) { return jsonResp(request, { ok: false, error: 'Invalid JSON' }, 400); }
      const coord = this.readCoord();
      const runState = this.readRun() || RUN.createRunState({ phase: 'critique', invitedAgents: ['S12'] });
      if (body.action && body.findingId) {
        const item = runState.critiques.find((c) => c.findingId === body.findingId);
        if (!item) return jsonResp(request, { ok: false, error: 'Critique not found' }, 404);
        const res = RUN.applyCritiqueAction(item, body.action, coord.domainRev[item.domain] || 0);
        if (!res.ok) {
          return jsonResp(request, { ok: false, reason: res.reason, critique: item }, res.status || 409);
        }
        this.saveRun(runState);
        this.broadcast({ schema: RUN.SCHEMA, type: 'critique_update', critiques: runState.critiques, ts: Date.now() });
        return jsonResp(request, { ok: true, critique: item }, 200);
      }
      const list = Array.isArray(body.critiques) ? body.critiques : (body.message ? [body] : []);
      const added = list.map((c) => RUN.normalizeCritique(c, coord.domainRev)).filter(Boolean);
      runState.critiques = (body.replace ? added : added.concat(runState.critiques)).slice(0, RUN.MAX_CRITIQUES);
      if (runState.agents.S12) {
        runState.agents.S12.invited = true;
        runState.agents.S12.status = 'done';
        runState.agents.S12.task = added.length ? (added.length + ' finding(s)') : 'All checks green';
        runState.agents.S12.updatedAt = Date.now();
      }
      runState.phase = 'review';
      runState.activeStage = 'critique';
      runState.updatedAt = Date.now();
      this.saveRun(runState);
      this.broadcast({ schema: RUN.SCHEMA, type: 'critique_update', critiques: runState.critiques, run: runState, ts: Date.now() });
      return jsonResp(request, { ok: true, projectId, count: runState.critiques.length, critiques: runState.critiques });
    }

    if (action === 'replay' && request.method === 'GET') {
      const auth = await checkSwarmRoomAuth(request, this.env, meta, 'read', false);
      if (!auth.ok) return jsonResp(request, { ok: false, error: auth.error }, auth.status);
      const events = this.readReplay();
      const coord = this.readCoord();
      return jsonResp(request, { ok: true, projectId, rev: coord.rev, domainRev: Object.assign({}, coord.domainRev), count: events.length, events });
    }

    if ((action === 'event' || action === 'events') && request.method === 'POST') {
      const auth = await checkSwarmRoomAuth(request, this.env, meta, 'write', false);
      if (!auth.ok) return jsonResp(request, { ok: false, error: auth.error }, auth.status);
      const contentLen = Number(request.headers.get('Content-Length') || 0);
      if (contentLen && contentLen > MAX_SYNC_PLAN_BODY_BYTES) {
        return jsonResp(request, { ok: false, error: 'Payload too large (max 48 KB for sync_plan)' }, 413);
      }
      const rawText = await request.text();
      if (RUN.utf8Bytes(rawText) > MAX_SYNC_PLAN_BODY_BYTES) {
        return jsonResp(request, { ok: false, error: 'Payload too large (max 48 KB for sync_plan)' }, 413);
      }
      let parsed;
      try { parsed = JSON.parse(rawText); } catch (_) {
        return jsonResp(request, { ok: false, error: 'Invalid JSON' }, 400);
      }
      if (!parsed || typeof parsed !== 'object') {
        return jsonResp(request, { ok: false, error: 'Event body must be a JSON object or array' }, 400);
      }
      const rawList = Array.isArray(parsed) ? parsed : (Array.isArray(parsed.events) ? parsed.events : [parsed]);
      const isSyncPlanOnly = rawList.length > 0 && rawList.every((item) => item && typeof item === 'object' && item.op === 'sync_plan');
      if (RUN.utf8Bytes(rawText) > MAX_EVENT_BODY_BYTES && !isSyncPlanOnly) {
        return jsonResp(request, { ok: false, error: 'Payload too large (max 16 KB)' }, 413);
      }
      if (rawList.length > 25) {
        return jsonResp(request, { ok: false, error: 'Too many events in one batch (max 25)' }, 413);
      }
      const coord = this.readCoord();
      let accepted = 0;
      let persisted = 0;
      let rejected = 0;
      let lastReject = null;
      let lastEv = null;
      for (const item of rawList) {
        const ev = sanitizeSwarmEvent(item);
        if (!ev) continue;
        const gate = CO.evaluateEventWrite(coord, { ...ev, domain: item && item.domain }, {
          baseRev: (item && item.baseRev != null) ? item.baseRev : (parsed && parsed.baseRev),
          baseDomainRev: (item && item.baseDomainRev != null) ? item.baseDomainRev : (parsed && parsed.baseDomainRev)
        }, Date.now(), { isOwner: auth.role === 'owner' });
        if (!gate.ok) {
          rejected++;
          lastReject = gate;
          continue;
        }
        const enriched = {
          ...ev,
          domain: gate.domain,
          targetModule: gate.targetModule,
          rev: gate.rev,
          domainRev: gate.domainRev
        };
        if (ev.type !== 'cursor') {
          this.persistEvent(enriched);
          persisted++;
        }
        this.broadcast(enriched);
        lastEv = enriched;
        accepted++;
      }
      if (!accepted && rejected > 0 && lastReject) {
        return jsonResp(request, { projectId, ...lastReject }, lastReject.status || 409);
      }
      if (!accepted) {
        return jsonResp(request, { ok: false, error: 'No valid swarm events (agent must be S01..S12 or HUMAN)' }, 400);
      }
      this.saveCoord(coord);
      // Refresh sliding 24h room expiry on active writes.
      if (meta && meta.writeKeyHash) {
        this.saveMeta(meta.ownerKeyHash || '', meta.writeKeyHash, meta.readKeyHash, meta.isPrivate, Date.now());
      }
      if (lastEv) await this.reportPresence(projectId, lastEv, meta ? meta.isPrivate : false);
      return jsonResp(request, { ok: true, projectId, accepted, persisted, rejected, rev: coord.rev, domainRev: Object.assign({}, coord.domainRev) });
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
        'is_private INTEGER NOT NULL DEFAULT 0, ' +
        'updated_at INTEGER NOT NULL, ' +
        'PRIMARY KEY (project_id, agent))'
      );
      try { sql.exec('ALTER TABLE presence ADD COLUMN is_private INTEGER NOT NULL DEFAULT 0'); } catch (_) {}
      sql.exec(
        'CREATE TABLE IF NOT EXISTS rate_limits (' +
        'bucket TEXT PRIMARY KEY, ' +
        'count INTEGER NOT NULL, ' +
        'reset_at INTEGER NOT NULL)'
      );
    }
  }

  prune(now) {
    const sql = this.state.storage && this.state.storage.sql;
    if (!sql) return;
    this.ensureSql();
    sql.exec('DELETE FROM presence WHERE updated_at < ?', now - PRESENCE_TTL_MS);
    sql.exec('DELETE FROM rate_limits WHERE reset_at < ?', now);
  }

  checkCreateRate(ipHash, now) {
    const sql = this.state.storage && this.state.storage.sql;
    if (!sql) return true;
    this.ensureSql();
    const bucket = 'create:' + ipHash;
    const rows = sql.exec('SELECT count, reset_at FROM rate_limits WHERE bucket = ?', bucket).toArray();
    if (!rows.length || rows[0].reset_at < now) {
      sql.exec(
        'INSERT INTO rate_limits (bucket, count, reset_at) VALUES (?, 1, ?) ' +
        'ON CONFLICT(bucket) DO UPDATE SET count = 1, reset_at = excluded.reset_at',
        bucket,
        now + 3600000
      );
      return true;
    }
    if (rows[0].count >= CREATE_RATE_LIMIT_PER_HOUR) return false;
    sql.exec('UPDATE rate_limits SET count = count + 1 WHERE bucket = ?', bucket);
    return true;
  }

  readActive(now, filterRooms) {
    this.prune(now);
    const sql = this.state.storage && this.state.storage.sql;
    if (!sql) return { activeRooms: [], totalActiveAgents: 0 };
    const rows = sql.exec('SELECT project_id, agent, source, status, is_private, updated_at FROM presence ORDER BY updated_at DESC').toArray();
    const allowedSet = filterRooms && filterRooms.length ? new Set(filterRooms) : null;
    const byRoom = new Map();
    for (const row of rows) {
      if (allowedSet) {
        if (!allowedSet.has(row.project_id)) continue;
      } else if (row.is_private) {
        // Never leak private per-user room IDs on unfiltered global polls.
        continue;
      }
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
    if (url.pathname === '/__internal/ratelimit' && request.method === 'POST') {
      const body = await request.json();
      const allowed = this.checkCreateRate(String(body.ipHash || 'anon'), Date.now());
      return new Response(JSON.stringify({ ok: allowed }), {
        status: allowed ? 200 : 429,
        headers: { 'Content-Type': 'application/json' }
      });
    }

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
        'INSERT INTO presence (project_id, agent, source, status, is_private, updated_at) VALUES (?, ?, ?, ?, ?, ?) ' +
        'ON CONFLICT(project_id, agent) DO UPDATE SET source = excluded.source, status = excluded.status, is_private = excluded.is_private, updated_at = excluded.updated_at',
        projectId,
        agent,
        cleanStr(body.source || 'swarm', 24).toLowerCase(),
        cleanStr(body.status || '', 120),
        body.isPrivate ? 1 : 0,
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
      const roomsParam = url.searchParams.get('rooms') || '';
      const filterRooms = roomsParam
        ? roomsParam.split(',').map((s) => s.trim()).filter((s) => PROJECT_ID_RE.test(s)).slice(0, 10)
        : null;
      const now = Date.now();
      const data = this.readActive(now, filterRooms);
      return jsonResp(request, { ok: true, ...data, serverTime: now });
    }

    return jsonResp(request, { ok: false, error: 'Not found' }, 404);
  }
}
