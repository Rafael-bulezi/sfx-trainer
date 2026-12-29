#!/usr/bin/env node
/**
 * Zero-dependency local Swarm Cursor & Coordination Relay for SOUNDFIT.
 * Supports 12 specialist agents (S01..S12) + HUMAN with:
 *   - Hierarchical domain/clip leases (POST /api/room/:id/lease, /release)
 *   - Global topology barrier (S11 Pacing Cuts)
 *   - Per-domain monotonic revisions (domainRev) + global room rev
 *   - Optimistic conflict checks (HTTP 409) & human override locks (HTTP 423)
 *   - Live room state endpoint (GET /api/room/:id/state)
 *   - Server-Sent Events (SSE) + JSONL replay persistence
 */
'use strict';

const http = require('node:http');
const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const { normalizeEvent } = require(path.join(__dirname, '..', 'swarm-overlay.js'));
const CO = require(path.join(__dirname, '..', 'swarm-coordination.js'));
const RUN = require(path.join(__dirname, '..', 'swarm-run.js'));

const LOG_DIR = path.join(__dirname, '.swarm-logs');
const MAX_BODY_BYTES = 1024 * 1024;
const MAX_ROOM_EVENTS = 5000;
const PRESENCE_TTL_MS = 35000;

function safeRoomId(raw) {
  return String(raw || 'default').replace(/[^a-zA-Z0-9_-]/g, '-').slice(0, 64) || 'default';
}

function createSwarmRelay(opts) {
  const roomKey = (opts && opts.roomKey) || process.env.SWARM_ROOM_KEY || '';
  const logDir = (opts && opts.logDir) || LOG_DIR;
  const persist = !(opts && opts.persist === false);
  const rooms = new Map();

  if (persist) {
    try { fs.mkdirSync(logDir, { recursive: true }); } catch (_) {}
  }

  function getRoom(id) {
    const rid = safeRoomId(id);
    if (!rooms.has(rid)) {
      const events = [];
      let maxRev = 0;
      const domainRev = CO.createEmptyDomainRev();
      if (persist) {
        const f = path.join(logDir, rid + '.jsonl');
        if (fs.existsSync(f)) {
          const lines = fs.readFileSync(f, 'utf8').split(/\r?\n/);
          for (const line of lines) {
            if (!line.trim()) continue;
            try {
              const raw = JSON.parse(line);
              const ev = normalizeEvent(raw);
              if (ev) {
                if (Number.isFinite(Number(raw.rev))) maxRev = Math.max(maxRev, Number(raw.rev));
                if (raw.domain && Number.isFinite(Number(raw.domainRev))) {
                  domainRev[raw.domain] = Math.max(domainRev[raw.domain] || 0, Number(raw.domainRev));
                }
                events.push(Object.assign(ev, { rev: raw.rev, domain: raw.domain, domainRev: raw.domainRev }));
              }
            } catch (_) {}
          }
        }
      }
      rooms.set(rid, {
        id: rid,
        events: events.slice(-MAX_ROOM_EVENTS),
        clients: new Set(),
        coord: CO.createCoordState({ rev: maxRev, domainRev }),
        run: null,
        watch: null
      });
    }
    return rooms.get(rid);
  }

  function broadcastSse(room, payload) {
    const line = 'data: ' + JSON.stringify(payload) + '\n\n';
    for (const res of room.clients) {
      try { res.write(line); } catch (_) { room.clients.delete(res); }
    }
  }

  function tryAppendEvent(room, raw, opts, isOwner) {
    const ev = normalizeEvent(raw);
    if (!ev) return { ok: false, status: 400, reason: 'Invalid swarm event' };
    const gate = CO.evaluateEventWrite(room.coord, Object.assign({}, ev, { domain: raw.domain }), {
      baseRev: raw.baseRev != null ? raw.baseRev : (opts && opts.baseRev),
      baseDomainRev: raw.baseDomainRev != null ? raw.baseDomainRev : (opts && opts.baseDomainRev)
    }, Date.now(), { isOwner: isOwner !== false });
    if (!gate.ok) return gate;
    const enriched = Object.assign({}, ev, {
      domain: gate.domain,
      targetModule: gate.targetModule,
      rev: gate.rev,
      domainRev: gate.domainRev
    });
    if (ev.type !== 'cursor') {
      room.events.push(enriched);
      if (room.events.length > MAX_ROOM_EVENTS) room.events.shift();
      if (persist) {
        try {
          fs.appendFile(path.join(logDir, room.id + '.jsonl'), JSON.stringify(enriched) + '\n', () => {});
        } catch (_) {}
      }
    }
    broadcastSse(room, enriched);
    return { ok: true, status: 200, event: enriched, rev: gate.rev, domainRev: gate.domainRev, domain: gate.domain };
  }

  function checkAuth(req, urlObj) {
    if (!roomKey) return true;
    const auth = String(req.headers.authorization || '');
    const supplied = auth.startsWith('Bearer ') ? auth.slice(7) : (urlObj.searchParams.get('key') || '');
    const a = Buffer.from(supplied);
    const b = Buffer.from(roomKey);
    if (a.length !== b.length) return false;
    return crypto.timingSafeEqual(a, b);
  }

  function buildPresence() {
    const now = Date.now();
    const activeRooms = [];
    let totalActiveAgents = 0;
    for (const room of rooms.values()) {
      const byAgent = new Map();
      let lastEv = null;
      for (let i = room.events.length - 1; i >= 0; i--) {
        const ev = room.events[i];
        const age = now - (ev.ts || 0);
        if (age > PRESENCE_TTL_MS && lastEv) break;
        if (age <= PRESENCE_TTL_MS && ev.agent !== 'HUMAN') {
          if (!byAgent.has(ev.agent)) byAgent.set(ev.agent, ev);
          if (!lastEv) lastEv = ev;
        }
      }
      if (byAgent.size > 0 && lastEv) {
        totalActiveAgents += byAgent.size;
        activeRooms.push({
          room: room.id,
          count: byAgent.size,
          agents: Array.from(byAgent.keys()),
          source: lastEv.source || 'swarm',
          lastAgent: lastEv.agent,
          lastStatus: lastEv.status || lastEv.op || lastEv.type,
          lastTs: lastEv.ts,
          rev: room.coord.rev
        });
      }
    }
    activeRooms.sort((a, b) => (b.lastTs || 0) - (a.lastTs || 0));
    return { ok: true, activeRooms, totalActiveAgents, serverTime: now };
  }

  function corsOriginFor(req) {
    const origin = String((req && req.headers && req.headers.origin) || '').trim();
    if (!origin) return 'http://127.0.0.1:8795';
    if (/^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/i.test(origin) || /^https:\/\/sfx-trainer\.vercel\.app$/i.test(origin)) {
      return origin;
    }
    return '';
  }

  function sendJson(res, status, data, req) {
    const headers = {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
      'Access-Control-Allow-Methods': 'GET, POST, DELETE, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type, Authorization',
      'Vary': 'Origin'
    };
    const allow = corsOriginFor(req);
    if (allow) headers['Access-Control-Allow-Origin'] = allow;
    res.writeHead(status, headers);
    res.end(JSON.stringify(data));
  }

  function readBody(req) {
    return new Promise((resolve, reject) => {
      let total = 0;
      const chunks = [];
      req.on('data', (c) => {
        total += c.length;
        if (total > MAX_BODY_BYTES) { reject(new Error('Body too large')); req.destroy(); return; }
        chunks.push(c);
      });
      req.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')));
      req.on('error', reject);
    });
  }

  const server = http.createServer(async (req, res) => {
    const urlObj = new URL(req.url || '/', 'http://127.0.0.1');
    if (req.method === 'OPTIONS') {
      const optHeaders = {
        'Access-Control-Allow-Methods': 'GET, POST, DELETE, OPTIONS',
        'Access-Control-Allow-Headers': 'Content-Type, Authorization',
        'Vary': 'Origin'
      };
      const allow = corsOriginFor(req);
      if (allow) optHeaders['Access-Control-Allow-Origin'] = allow;
      res.writeHead(204, optHeaders);
      return res.end();
    }

    if (urlObj.pathname === '/health') {
      return sendJson(res, 200, { ok: true, rooms: rooms.size, agents: CO.ROSTER.length, schema: CO.SCHEMA }, req);
    }
    if (urlObj.pathname === '/api/presence' && req.method === 'GET') {
      if (!checkAuth(req, urlObj)) return sendJson(res, 401, { error: 'Unauthorized room key' }, req);
      return sendJson(res, 200, buildPresence(), req);
    }

    const wMatch = /^\/api\/room\/([^/]+)\/watch\/([^/]+)$/.exec(urlObj.pathname);
    const m = wMatch ? null : /^\/api\/room\/([^/]+)\/(event|events|stream|replay|lease|release|state|run|ack|critique)$/.exec(urlObj.pathname);
    const dMatch = req.method === 'DELETE' ? /^\/api\/room\/([^/]+)$/.exec(urlObj.pathname) : null;
    if (!m && !wMatch && !dMatch) return sendJson(res, 404, { error: 'Not found' }, req);
    if (!checkAuth(req, urlObj)) return sendJson(res, 401, { error: 'Unauthorized room key' }, req);

    if (dMatch) {
      const room = getRoom(decodeURIComponent(dMatch[1]));
      room.events = [];
      room.coord = CO.createCoordState();
      room.run = null;
      room.watch = null;
      if (persist) {
        try { fs.unlinkSync(path.join(logDir, room.id + '.jsonl')); } catch (_) {}
      }
      return sendJson(res, 200, { ok: true, room: room.id, cleared: true }, req);
    }

    const room = getRoom(decodeURIComponent(wMatch ? wMatch[1] : m[1]));
    const action = wMatch ? 'watch' : m[2];
    const waveId = wMatch ? decodeURIComponent(wMatch[2]) : '';

    if (action === 'state' && req.method === 'GET') {
      room.coord.leases = CO.purgeExpiredLeases(room.coord.leases, Date.now());
      return sendJson(res, 200, {
        ok: true,
        schema: CO.SCHEMA,
        room: room.id,
        rev: room.coord.rev,
        domainRev: Object.assign({}, room.coord.domainRev),
        activeLeases: room.coord.leases.slice(),
        humanLocks: Array.from(room.coord.humanLocks),
        eventCount: room.events.length
      });
    }

    if (action === 'lease' && req.method === 'POST') {
      try {
        const parsed = JSON.parse((await readBody(req)) || '{}');
        const out = CO.acquireLease(room.coord, parsed, Date.now(), { isOwner: true });
        if (!out.ok) return sendJson(res, out.status || 409, out, req);
        return sendJson(res, 200, Object.assign({ room: room.id }, out), req);
      } catch (err) {
        return sendJson(res, 400, { ok: false, error: err.message }, req);
      }
    }

    if (action === 'release' && req.method === 'POST') {
      try {
        const parsed = JSON.parse((await readBody(req)) || '{}');
        const out = CO.releaseLease(room.coord, parsed, { isOwner: true });
        return sendJson(res, 200, Object.assign({ room: room.id }, out), req);
      } catch (err) {
        return sendJson(res, 400, { ok: false, error: err.message }, req);
      }
    }

    if (action === 'stream' && req.method === 'GET') {
      const sseHeaders = {
        'Content-Type': 'text/event-stream; charset=utf-8',
        'Cache-Control': 'no-cache, no-transform',
        'Connection': 'keep-alive',
        'Vary': 'Origin'
      };
      const allow = corsOriginFor(req);
      if (allow) sseHeaders['Access-Control-Allow-Origin'] = allow;
      res.writeHead(200, sseHeaders);
      res.write(': connected ' + room.id + ' rev=' + room.coord.rev + '\n\n');
      room.clients.add(res);
      const keepalive = setInterval(() => {
        try { res.write(': keepalive\n\n'); } catch (_) { clearInterval(keepalive); room.clients.delete(res); }
      }, 15000);
      if (typeof keepalive.unref === 'function') keepalive.unref();
      req.on('close', () => { clearInterval(keepalive); room.clients.delete(res); });
      return;
    }

    if (action === 'run' && req.method === 'GET') {
      return sendJson(res, 200, { ok: true, room: room.id, run: room.run }, req);
    }

    if (action === 'run' && req.method === 'POST') {
      try {
        const rawText = await readBody(req);
        if (RUN.utf8Bytes(rawText) > 32768) return sendJson(res, 413, { ok: false, error: 'Run payload too large' }, req);
        const body = JSON.parse(rawText || '{}');
        room.run = (body.reset || !room.run)
          ? RUN.createRunState(body)
          : RUN.createRunState(Object.assign({}, room.run, body, {
              agents: Object.assign({}, room.run.agents, body.agents || {}),
              ackSummary: room.run.ackSummary,
              critiques: Array.isArray(body.critiques) ? body.critiques : room.run.critiques,
              watchMeta: body.watchMeta !== undefined ? body.watchMeta : room.run.watchMeta,
              updatedAt: Date.now()
            }));
        broadcastSse(room, { schema: RUN.SCHEMA, type: 'run_update', run: room.run, ts: Date.now() });
        return sendJson(res, 200, { ok: true, room: room.id, run: room.run }, req);
      } catch (err) {
        return sendJson(res, 400, { ok: false, error: err.message }, req);
      }
    }

    if (action === 'ack' && req.method === 'POST') {
      try {
        const rawText = await readBody(req);
        if (RUN.utf8Bytes(rawText) > 4096) return sendJson(res, 413, { ok: false, error: 'ACK too large' }, req);
        if (!room.run) return sendJson(res, 404, { ok: false, error: 'No active run to acknowledge' }, req);
        const parsed = RUN.normalizeAck(JSON.parse(rawText || '{}'));
        if (!parsed.ok) return sendJson(res, 400, parsed, req);
        if (!parsed.ack.runId) parsed.ack.runId = room.run.runId;
        RUN.applyAckToRun(room.run, parsed.ack);
        broadcastSse(room, { schema: RUN.SCHEMA, type: 'ack_update', ack: parsed.ack, ackSummary: room.run.ackSummary, ts: Date.now() });
        return sendJson(res, 200, { ok: true, room: room.id, ack: parsed.ack, ackSummary: room.run.ackSummary }, req);
      } catch (err) {
        return sendJson(res, 400, { ok: false, error: err.message }, req);
      }
    }

    if (action === 'watch' && req.method === 'GET') {
      const w = (room.watch && room.watch.expiresAt > Date.now()) ? room.watch : null;
      return sendJson(res, 200, { ok: true, room: room.id, watch: w }, req);
    }

    if (action === 'watch' && req.method === 'POST') {
      try {
        const rawText = await readBody(req);
        if (RUN.utf8Bytes(rawText) > RUN.MAX_WATCH_DATA_URL_BYTES + RUN.MAX_TELEMETRY_BYTES + 2048) {
          return sendJson(res, 413, { ok: false, error: 'Watch payload too large' }, req);
        }
        const norm = RUN.normalizeWatchPayload(JSON.parse(rawText || '{}'), waveId);
        if (!norm.ok) return sendJson(res, 400, norm, req);
        room.watch = norm.artifact;
        if (room.run) {
          room.run.watchMeta = {
            waveId: norm.artifact.waveId,
            pass: norm.artifact.pass,
            cols: norm.artifact.cols,
            rows: norm.artifact.rows,
            times: norm.artifact.times,
            metrics: norm.artifact.metrics,
            sheetBytes: norm.artifact.sheetBytes,
            ts: norm.artifact.ts
          };
          room.run.updatedAt = Date.now();
        }
        broadcastSse(room, {
          schema: RUN.SCHEMA,
          type: 'watch_update',
          watchMeta: { waveId: norm.artifact.waveId, times: norm.artifact.times, metrics: norm.artifact.metrics, sheetBytes: norm.artifact.sheetBytes, ts: norm.artifact.ts }
        });
        return sendJson(res, 200, { ok: true, room: room.id, waveId: norm.artifact.waveId, sheetBytes: norm.artifact.sheetBytes, expiresAt: norm.artifact.expiresAt }, req);
      } catch (err) {
        return sendJson(res, 400, { ok: false, error: err.message }, req);
      }
    }

    if (action === 'critique' && req.method === 'POST') {
      try {
        const rawText = await readBody(req);
        if (RUN.utf8Bytes(rawText) > 32768) return sendJson(res, 413, { ok: false, error: 'Critique payload too large' }, req);
        const body = JSON.parse(rawText || '{}');
        if (!room.run) room.run = RUN.createRunState({ phase: 'critique', invitedAgents: ['S12'] });
        if (body.action && body.findingId) {
          const item = room.run.critiques.find((c) => c.findingId === body.findingId);
          if (!item) return sendJson(res, 404, { ok: false, error: 'Critique not found' }, req);
          const out = RUN.applyCritiqueAction(item, body.action, room.coord.domainRev[item.domain] || 0);
          if (!out.ok) return sendJson(res, out.status || 409, { ok: false, reason: out.reason, critique: item }, req);
          broadcastSse(room, { schema: RUN.SCHEMA, type: 'critique_update', critiques: room.run.critiques, ts: Date.now() });
          return sendJson(res, 200, { ok: true, critique: item }, req);
        }
        const list = Array.isArray(body.critiques) ? body.critiques : (body.message ? [body] : []);
        const added = list.map((c) => RUN.normalizeCritique(c, room.coord.domainRev)).filter(Boolean);
        room.run.critiques = (body.replace ? added : added.concat(room.run.critiques)).slice(0, RUN.MAX_CRITIQUES);
        room.run.phase = 'review';
        room.run.activeStage = 'critique';
        if (room.run.agents.S12) {
          room.run.agents.S12.invited = true;
          room.run.agents.S12.status = 'done';
          room.run.agents.S12.task = added.length ? (added.length + ' finding(s)') : 'All checks green';
          room.run.agents.S12.updatedAt = Date.now();
        }
        room.run.updatedAt = Date.now();
        broadcastSse(room, { schema: RUN.SCHEMA, type: 'critique_update', critiques: room.run.critiques, run: room.run, ts: Date.now() });
        return sendJson(res, 200, { ok: true, room: room.id, count: room.run.critiques.length, critiques: room.run.critiques }, req);
      } catch (err) {
        return sendJson(res, 400, { ok: false, error: err.message }, req);
      }
    }

    if (action === 'replay' && req.method === 'GET') {
      return sendJson(res, 200, { ok: true, room: room.id, rev: room.coord.rev, domainRev: Object.assign({}, room.coord.domainRev), count: room.events.length, events: room.events }, req);
    }

    if ((action === 'event' || action === 'events') && req.method === 'POST') {
      try {
        const body = await readBody(req);
        const parsed = JSON.parse(body || '{}');
        if (action === 'events') {
          const arr = Array.isArray(parsed) ? parsed : (Array.isArray(parsed.events) ? parsed.events : []);
          if (arr.length > 25) {
            return sendJson(res, 413, { ok: false, error: 'Too many events in one batch (max 25)' }, req);
          }
          const results = [];
          let accepted = 0;
          let rejected = 0;
          for (const item of arr) {
            const out = tryAppendEvent(room, item, parsed);
            if (out.ok) { accepted++; results.push({ ok: true, agent: out.event.agent, op: out.event.op, domain: out.domain, rev: out.rev, domainRev: out.domainRev }); }
            else { rejected++; results.push(out); }
          }
          return sendJson(res, accepted === 0 && rejected > 0 ? 409 : 200, {
            ok: rejected === 0,
            room: room.id,
            accepted,
            rejected,
            rev: room.coord.rev,
            domainRev: Object.assign({}, room.coord.domainRev),
            clients: room.clients.size,
            results
          }, req);
        }
        const out = tryAppendEvent(room, parsed);
        if (!out.ok) return sendJson(res, out.status || 400, out, req);
        return sendJson(res, 200, {
          ok: true,
          room: room.id,
          rev: out.rev,
          domain: out.domain,
          domainRev: out.domainRev,
          clients: room.clients.size,
          event: out.event
        }, req);
      } catch (err) {
        return sendJson(res, err.message === 'Body too large' ? 413 : 400, { error: err.message }, req);
      }
    }

    return sendJson(res, 405, { error: 'Method not allowed' }, req);
  });

  return { server, rooms };
}

if (require.main === module) {
  const port = Number(process.env.PORT || 8792);
  const { server } = createSwarmRelay();
  server.listen(port, '127.0.0.1', () => {
    console.log('SWARM_RELAY_READY http://127.0.0.1:' + port + ' (12-agent coord v1)');
  });
}

module.exports = { createSwarmRelay, safeRoomId };
