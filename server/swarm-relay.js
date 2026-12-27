#!/usr/bin/env node
/**
 * Zero-dependency local Swarm Cursor Relay for SOUNDFIT.
 * Lets up to 10 AI subagents or Python scripts push semantic cursor events via
 * HTTP POST while the browser watches live via Server-Sent Events (SSE) or
 * replays full history from server/.swarm-logs/<projectId>.jsonl.
 *
 * Usage:
 *   node server/swarm-relay.js
 * Env:
 *   PORT=8792 (default)
 *   SWARM_ROOM_KEY=<optional scoped token>
 */
'use strict';

const http = require('node:http');
const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const { normalizeEvent } = require(path.join(__dirname, '..', 'swarm-overlay.js'));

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
  const rooms = new Map(); // id -> { events: [], clients: Set<res> }

  if (persist) {
    try { fs.mkdirSync(logDir, { recursive: true }); } catch (_) {}
  }

  function getRoom(id) {
    const rid = safeRoomId(id);
    if (!rooms.has(rid)) {
      const events = [];
      if (persist) {
        const f = path.join(logDir, rid + '.jsonl');
        if (fs.existsSync(f)) {
          const lines = fs.readFileSync(f, 'utf8').split(/\r?\n/);
          for (const line of lines) {
            if (!line.trim()) continue;
            try {
              const ev = normalizeEvent(JSON.parse(line));
              if (ev) events.push(ev);
            } catch (_) {}
          }
        }
      }
      rooms.set(rid, { id: rid, events: events.slice(-MAX_ROOM_EVENTS), clients: new Set() });
    }
    return rooms.get(rid);
  }

  function appendEvent(room, raw) {
    const ev = normalizeEvent(raw);
    if (!ev) return null;
    room.events.push(ev);
    if (room.events.length > MAX_ROOM_EVENTS) room.events.shift();
    if (persist) {
      try {
        fs.appendFile(path.join(logDir, room.id + '.jsonl'), JSON.stringify(ev) + '\n', () => {});
      } catch (_) {}
    }
    const line = 'data: ' + JSON.stringify(ev) + '\n\n';
    for (const res of room.clients) {
      try { res.write(line); } catch (_) { room.clients.delete(res); }
    }
    return ev;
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
          lastTs: lastEv.ts
        });
      }
    }
    activeRooms.sort((a, b) => (b.lastTs || 0) - (a.lastTs || 0));
    return { ok: true, activeRooms, totalActiveAgents, serverTime: now };
  }

  function sendJson(res, status, data) {
    res.writeHead(status, {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Methods': 'GET, POST, DELETE, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type, Authorization'
    });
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
      res.writeHead(204, {
        'Access-Control-Allow-Origin': '*',
        'Access-Control-Allow-Methods': 'GET, POST, DELETE, OPTIONS',
        'Access-Control-Allow-Headers': 'Content-Type, Authorization'
      });
      return res.end();
    }

    if (urlObj.pathname === '/health') {
      return sendJson(res, 200, { ok: true, rooms: rooms.size });
    }
    if (urlObj.pathname === '/api/presence' && req.method === 'GET') {
      if (!checkAuth(req, urlObj)) return sendJson(res, 401, { error: 'Unauthorized room key' });
      return sendJson(res, 200, buildPresence());
    }

    const m = /^\/api\/room\/([^/]+)\/(event|events|stream|replay)$/.exec(urlObj.pathname);
    const dMatch = req.method === 'DELETE' ? /^\/api\/room\/([^/]+)$/.exec(urlObj.pathname) : null;
    if (!m && !dMatch) return sendJson(res, 404, { error: 'Not found' });

    if (!checkAuth(req, urlObj)) return sendJson(res, 401, { error: 'Unauthorized room key' });

    if (dMatch) {
      const room = getRoom(decodeURIComponent(dMatch[1]));
      room.events = [];
      if (persist) {
        try { fs.unlinkSync(path.join(logDir, room.id + '.jsonl')); } catch (_) {}
      }
      return sendJson(res, 200, { ok: true, room: room.id, cleared: true });
    }

    const room = getRoom(decodeURIComponent(m[1]));
    const action = m[2];

    if (action === 'stream' && req.method === 'GET') {
      res.writeHead(200, {
        'Content-Type': 'text/event-stream; charset=utf-8',
        'Cache-Control': 'no-cache, no-transform',
        'Connection': 'keep-alive',
        'Access-Control-Allow-Origin': '*'
      });
      res.write(': connected ' + room.id + '\n\n');
      room.clients.add(res);
      const keepalive = setInterval(() => {
        try { res.write(': keepalive\n\n'); } catch (_) { clearInterval(keepalive); room.clients.delete(res); }
      }, 15000);
      if (typeof keepalive.unref === 'function') keepalive.unref();
      req.on('close', () => { clearInterval(keepalive); room.clients.delete(res); });
      return;
    }

    if (action === 'replay' && req.method === 'GET') {
      return sendJson(res, 200, { ok: true, room: room.id, count: room.events.length, events: room.events });
    }

    if ((action === 'event' || action === 'events') && req.method === 'POST') {
      try {
        const body = await readBody(req);
        const parsed = JSON.parse(body || '{}');
        if (action === 'events') {
          const arr = Array.isArray(parsed) ? parsed : (Array.isArray(parsed.events) ? parsed.events : []);
          let accepted = 0;
          for (const item of arr) {
            if (appendEvent(room, item)) accepted++;
          }
          return sendJson(res, 200, { ok: true, room: room.id, accepted, clients: room.clients.size });
        }
        const ev = appendEvent(room, parsed);
        if (!ev) return sendJson(res, 400, { error: 'Invalid swarm event' });
        return sendJson(res, 200, { ok: true, room: room.id, clients: room.clients.size, event: ev });
      } catch (err) {
        return sendJson(res, err.message === 'Body too large' ? 413 : 400, { error: err.message });
      }
    }

    return sendJson(res, 405, { error: 'Method not allowed' });
  });

  return { server, rooms };
}

if (require.main === module) {
  const port = Number(process.env.PORT || 8792);
  const { server } = createSwarmRelay();
  server.listen(port, '127.0.0.1', () => {
    console.log('SWARM_RELAY_READY http://127.0.0.1:' + port);
  });
}

module.exports = { createSwarmRelay, safeRoomId };
