import {
  ProjectRoom,
  PresenceRegistry,
  PROJECT_ID_RE,
  isAllowedOrigin,
  roomCorsHeaders,
  randomHex,
  sha256Hex
} from './project-room.js';

export { ProjectRoom, PresenceRegistry };

const MAX_RATING_BATCH = 200;
const MAX_RATING_BYTES = 160000;
const MAX_REPORT_BYTES = 1048576;
const MAX_MANIFEST_BYTES = 262144;

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type, Authorization',
  'Access-Control-Max-Age': '86400'
};

class HttpError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

function json(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      ...CORS,
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store'
    }
  });
}

function text(body, status = 200) {
  return new Response(body, {
    status,
    headers: { ...CORS, 'Content-Type': 'text/plain; charset=utf-8' }
  });
}

async function readJson(request, maxBytes) {
  const length = Number(request.headers.get('content-length') || 0);
  if (length && length > maxBytes) throw new HttpError(413, 'Body too large');
  const body = await request.text();
  if (new TextEncoder().encode(body).byteLength > maxBytes) throw new HttpError(413, 'Body too large');
  try {
    return JSON.parse(body);
  } catch (error) {
    throw new HttpError(400, 'Invalid JSON');
  }
}

function str(value, max) {
  return String(value == null ? '' : value).slice(0, max);
}

function tagList(value) {
  if (!Array.isArray(value)) return [];
  return value.filter(item => typeof item === 'string' && item).slice(0, 24).map(item => item.slice(0, 60));
}

function normalizeRating(raw, deviceId, now) {
  if (!raw || typeof raw !== 'object') return { error: 'not an object' };
  const id = str(raw.id, 100);
  if (!id) return { error: 'missing id' };
  const score = Number(raw.score);
  if (!Number.isInteger(score) || score < 1 || score > 10) return { error: 'invalid score' };
  const sound = str(raw.sound, 160);
  const animation = str(raw.animation, 80);
  if (!sound || !animation) return { error: 'missing sound or animation' };
  const flaws = tagList(raw.flaws);
  const likes = tagList(raw.likes);
  const verdict = ['fits', 'off', 'not-for-text'].includes(raw.verdict) ? raw.verdict : null;
  const ratedAt = Number.isNaN(Date.parse(raw.at)) ? now : new Date(raw.at).toISOString();
  const round = Number(raw.round);
  const modelRank = Number(raw.modelRank);
  const modelZ = Number(raw.modelZ);
  return {
    value: {
      id,
      deviceId,
      sessionId: str(raw.sessionId, 100) || null,
      round: Number.isFinite(round) ? round : null,
      score,
      verdict,
      animation,
      sound,
      caption: str(raw.caption, 300) || null,
      style: str(raw.style, 60) || null,
      flaws,
      likes,
      tagsN: flaws.length + likes.length,
      note: str(raw.note, 500) || null,
      modelRank: Number.isFinite(modelRank) ? modelRank : null,
      modelZ: Number.isFinite(modelZ) ? modelZ : null,
      ratedAt,
      payload: JSON.stringify(raw)
    }
  };
}

function authToken(request, env) {
  if (!env.ADMIN_KEY) return false;
  const header = request.headers.get('Authorization') || '';
  const supplied = header.startsWith('Bearer ') ? header.slice(7) : '';
  if (!supplied || supplied.length !== env.ADMIN_KEY.length) return false;
  let diff = 0;
  for (let i = 0; i < supplied.length; i++) diff |= supplied.charCodeAt(i) ^ env.ADMIN_KEY.charCodeAt(i);
  return diff === 0;
}

function requireAuth(request, env) {
  if (!env.ADMIN_KEY) throw new HttpError(503, 'ADMIN_KEY is not configured');
  if (!authToken(request, env)) throw new HttpError(401, 'Unauthorized');
}

function parseJsonArray(value) {
  try {
    const parsed = JSON.parse(value || '[]');
    return Array.isArray(parsed) ? parsed : [];
  } catch (error) {
    return [];
  }
}

async function ingestRatings(request, env) {
  const body = await readJson(request, MAX_RATING_BYTES);
  const deviceId = str(body.deviceId, 100);
  if (!deviceId) throw new HttpError(400, 'Missing deviceId');
  if (!Array.isArray(body.ratings)) throw new HttpError(400, 'ratings must be an array');
  if (body.ratings.length > MAX_RATING_BATCH) throw new HttpError(413, 'Too many ratings in one batch');

  const now = new Date().toISOString();
  const statements = [];
  const skipped = [];
  for (let i = 0; i < body.ratings.length; i++) {
    const normalized = normalizeRating(body.ratings[i], deviceId, now);
    if (normalized.error) {
      skipped.push({ index: i, reason: normalized.error });
      continue;
    }
    const r = normalized.value;
    statements.push(env.DB.prepare(
      'INSERT OR IGNORE INTO ratings (id, device_id, session_id, round_no, score, verdict, animation, sound, caption, style, flaws, likes, tags_n, note, model_rank, model_z, rated_at, received_at, payload) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)'
    ).bind(
      r.id, r.deviceId, r.sessionId, r.round, r.score, r.verdict, r.animation, r.sound,
      r.caption, r.style, JSON.stringify(r.flaws), JSON.stringify(r.likes), r.tagsN,
      r.note, r.modelRank, r.modelZ, r.ratedAt, now, r.payload
    ));
  }

  let stored = 0;
  for (let i = 0; i < statements.length; i += 100) {
    const results = await env.DB.batch(statements.slice(i, i + 100));
    for (const result of results) stored += Number(result.meta && result.meta.changes) || 0;
  }
  return json({ ok: true, received: body.ratings.length, stored, skipped });
}

async function ingestReport(request, env) {
  const body = await readJson(request, MAX_REPORT_BYTES);
  const deviceId = str(body.deviceId, 100);
  if (!deviceId) throw new HttpError(400, 'Missing deviceId');
  if (!body.report || typeof body.report !== 'object') throw new HttpError(400, 'Missing report');
  const id = str(body.reportId || body.report.reportId || body.report.id, 100);
  if (!id) throw new HttpError(400, 'Missing report id');
  const now = new Date().toISOString();
  const createdAt = Number.isNaN(Date.parse(body.report.exportedAt)) ? now : new Date(body.report.exportedAt).toISOString();
  const ratingsN = Array.isArray(body.report.ratings) ? body.report.ratings.length : 0;
  const record = { ...body.report, reportId: id };
  const existingRep = await env.DB.prepare('SELECT device_id FROM reports WHERE id = ?').bind(id).first();
  if (existingRep && existingRep.device_id !== deviceId) {
    throw new HttpError(409, 'Report id already owned by another device');
  }
  await env.DB.prepare(
    'INSERT OR REPLACE INTO reports (id, device_id, created_at, received_at, ratings_n, report_json) VALUES (?, ?, ?, ?, ?, ?)'
  ).bind(id, deviceId, createdAt, now, ratingsN, JSON.stringify(record)).run();
  return json({ ok: true, id, ratings: ratingsN });
}

async function ingestManifest(request, env) {
  const body = await readJson(request, MAX_MANIFEST_BYTES);
  const deviceId = str(body.deviceId, 100);
  if (!deviceId) throw new HttpError(400, 'Missing deviceId');
  const manifest = body.manifest;
  if (!manifest || typeof manifest !== 'object' || !Array.isArray(manifest.pack)) {
    throw new HttpError(400, 'Missing manifest.pack');
  }
  const id = str(body.manifestId || manifest.manifestId, 100);
  if (!id) throw new HttpError(400, 'Missing manifest id');
  const now = new Date().toISOString();
  const generatedAt = Number.isNaN(Date.parse(manifest.generatedAt)) ? now : new Date(manifest.generatedAt).toISOString();
  const record = { ...manifest, manifestId: id, deviceId };
  const existingMan = await env.DB.prepare('SELECT device_id FROM manifests WHERE id = ?').bind(id).first();
  if (existingMan && existingMan.device_id !== deviceId) {
    throw new HttpError(409, 'Manifest id already owned by another device');
  }
  await env.DB.prepare(
    'INSERT OR REPLACE INTO manifests (id, device_id, generated_at, received_at, pack_n, manifest_json) VALUES (?, ?, ?, ?, ?, ?)'
  ).bind(id, deviceId, generatedAt, now, manifest.pack.length, JSON.stringify(record)).run();
  return json({ ok: true, id, keeps: manifest.pack.length });
}

async function summary(request, env) {
  const counts = await env.DB.prepare(
    'SELECT COUNT(*) AS total, COUNT(DISTINCT device_id) AS devices, COUNT(DISTINCT sound) AS sounds, MIN(rated_at) AS first_at, MAX(rated_at) AS last_at FROM ratings'
  ).first();
  const bySound = await env.DB.prepare(
    'SELECT sound, COUNT(*) AS n, AVG(score) AS mean, SUM(CASE WHEN verdict = \'fits\' THEN 1 ELSE 0 END) AS fits, SUM(CASE WHEN verdict = \'not-for-text\' THEN 1 ELSE 0 END) AS not_for_text, SUM(CASE WHEN score <= 2 AND tags_n >= 3 THEN 1 ELSE 0 END) AS strikes, MAX(rated_at) AS last_at FROM ratings GROUP BY sound ORDER BY n DESC'
  ).all();
  const byPair = await env.DB.prepare(
    'SELECT animation, sound, COUNT(*) AS n, AVG(score) AS mean, SUM(CASE WHEN verdict = \'fits\' THEN 1 ELSE 0 END) AS fits, MAX(rated_at) AS last_at FROM ratings GROUP BY animation, sound ORDER BY n DESC'
  ).all();
  const tagRows = await env.DB.prepare('SELECT flaws, likes FROM ratings').all();
  const flaws = {};
  const likes = {};
  for (const row of tagRows.results || []) {
    for (const tag of parseJsonArray(row.flaws)) flaws[tag] = (flaws[tag] || 0) + 1;
    for (const tag of parseJsonArray(row.likes)) likes[tag] = (likes[tag] || 0) + 1;
  }
  const reportCount = await env.DB.prepare('SELECT COUNT(*) AS n, MAX(received_at) AS last_at FROM reports').first();
  const asNumber = value => value == null ? null : Number(value);
  return json({
    ok: true,
    generatedAt: new Date().toISOString(),
    counts: {
      ratings: asNumber(counts && counts.total) || 0,
      devices: asNumber(counts && counts.devices) || 0,
      sounds: asNumber(counts && counts.sounds) || 0,
      reports: asNumber(reportCount && reportCount.n) || 0,
      firstAt: counts ? counts.first_at : null,
      lastAt: counts ? counts.last_at : null,
      lastReportAt: reportCount ? reportCount.last_at : null
    },
    bySound: (bySound.results || []).map(row => ({
      sound: row.sound,
      n: asNumber(row.n),
      mean: Number(asNumber(row.mean) || 0),
      fits: asNumber(row.fits),
      notForText: asNumber(row.not_for_text),
      strikes: asNumber(row.strikes),
      lastAt: row.last_at
    })),
    byPair: (byPair.results || []).map(row => ({
      animation: row.animation,
      sound: row.sound,
      n: asNumber(row.n),
      mean: Number(asNumber(row.mean) || 0),
      fits: asNumber(row.fits),
      lastAt: row.last_at
    })),
    tags: { flaws, likes }
  });
}

async function listRatings(request, env) {
  requireAuth(request, env);
  const url = new URL(request.url);
  const limit = Math.min(10000, Math.max(1, Number(url.searchParams.get('limit')) || 1000));
  const since = url.searchParams.get('since');
  const rows = since
    ? await env.DB.prepare('SELECT payload FROM ratings WHERE rated_at > ? ORDER BY rated_at ASC LIMIT ?').bind(since, limit).all()
    : await env.DB.prepare('SELECT payload FROM ratings ORDER BY rated_at ASC LIMIT ?').bind(limit).all();
  const ratings = (rows.results || []).map(row => {
    try { return JSON.parse(row.payload); } catch (error) { return null; }
  }).filter(Boolean);
  return json({ ok: true, count: ratings.length, ratings });
}

async function listReports(request, env) {
  requireAuth(request, env);
  const url = new URL(request.url);
  const id = url.searchParams.get('id');
  if (id) {
    const row = await env.DB.prepare('SELECT report_json FROM reports WHERE id = ?').bind(id).first();
    if (!row) throw new HttpError(404, 'Report not found');
    return json({ ok: true, report: JSON.parse(row.report_json) });
  }
  const limit = Math.min(100, Math.max(1, Number(url.searchParams.get('limit')) || 20));
  const rows = await env.DB.prepare(
    'SELECT id, device_id, created_at, received_at, ratings_n FROM reports ORDER BY received_at DESC LIMIT ?'
  ).bind(limit).all();
  return json({ ok: true, reports: rows.results || [] });
}

async function listManifests(request, env) {
  requireAuth(request, env);
  const url = new URL(request.url);
  const id = url.searchParams.get('id');
  if (id) {
    const row = await env.DB.prepare('SELECT manifest_json FROM manifests WHERE id = ?').bind(id).first();
    if (!row) throw new HttpError(404, 'Manifest not found');
    return json({ ok: true, manifest: JSON.parse(row.manifest_json) });
  }
  const limit = Math.min(100, Math.max(1, Number(url.searchParams.get('limit')) || 20));
  const rows = await env.DB.prepare(
    'SELECT id, device_id, generated_at, received_at, pack_n FROM manifests ORDER BY received_at DESC LIMIT ?'
  ).bind(limit).all();
  return json({ ok: true, manifests: rows.results || [] });
}

async function handle(request, env) {
  const url = new URL(request.url);
  if (url.pathname === '/api/presence') {
    if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: roomCorsHeaders(request) });
    if (!env.PRESENCE_REGISTRY) return json({ ok: false, error: 'PRESENCE_REGISTRY binding missing' }, 503);
    const id = env.PRESENCE_REGISTRY.idFromName('__presence__');
    return env.PRESENCE_REGISTRY.get(id).fetch(request);
  }
  if (url.pathname === '/api/rooms/create') {
    if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: roomCorsHeaders(request) });
    if (request.method !== 'POST') return new Response(JSON.stringify({ ok: false, error: 'Method not allowed' }), { status: 405, headers: { ...roomCorsHeaders(request), 'Content-Type': 'application/json' } });
    const origin = request.headers.get('Origin') || '';
    if (!origin || !isAllowedOrigin(origin)) {
      return new Response(JSON.stringify({ ok: false, error: 'Allowed browser Origin required' }), { status: 403, headers: { 'Content-Type': 'application/json' } });
    }
    if (!env.PROJECT_ROOM || !env.PRESENCE_REGISTRY) {
      return json({ ok: false, error: 'Durable Object bindings missing' }, 503);
    }
    const clientIp = request.headers.get('CF-Connecting-IP') || 'local';
    const ipHash = (await sha256Hex(clientIp)).slice(0, 16);
    const presId = env.PRESENCE_REGISTRY.idFromName('__presence__');
    const rateRes = await env.PRESENCE_REGISTRY.get(presId).fetch(new Request('https://presence.internal/__internal/ratelimit', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ipHash })
    }));
    if (rateRes.status === 429) {
      return new Response(JSON.stringify({ ok: false, error: 'Too many rooms created. Try again later.' }), {
        status: 429,
        headers: { ...roomCorsHeaders(request), 'Content-Type': 'application/json' }
      });
    }
    const projectId = 'rm_' + randomHex(8);
    const ownerKey = 'sfo_' + randomHex(24);
    const writeKey = 'sfk_' + randomHex(24);
    const readKey = 'sfv_' + randomHex(16);
    const [ownerKeyHash, writeKeyHash, readKeyHash] = await Promise.all([sha256Hex(ownerKey), sha256Hex(writeKey), sha256Hex(readKey)]);
    const roomId = env.PROJECT_ROOM.idFromName(projectId);
    const initRes = await env.PROJECT_ROOM.get(roomId).fetch(new Request('https://room.internal/__internal/init', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ownerKeyHash, writeKeyHash, readKeyHash })
    }));
    const initData = await initRes.json();
    const base = url.origin;
    return new Response(JSON.stringify({
      ok: true,
      projectId,
      ownerKey,
      writeKey,
      readKey,
      expiresAt: initData.expiresAt,
      eventEndpoint: base + '/api/room/' + projectId + '/event',
      wsUrl: base.replace(/^http/i, 'ws') + '/api/room/' + projectId + '/ws?key=' + readKey,
      watchUrl: 'https://sfx-trainer.vercel.app/?project=' + projectId + '&key=' + readKey
    }), {
      status: 201,
      headers: { ...roomCorsHeaders(request), 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' }
    });
  }
  const roomMatch = /^\/api\/room\/([^/]+)\/(ws|replay|event|events|revoke|lease|release|state|run|ack|critique|watch\/[^/]+)$/.exec(url.pathname);
  if (roomMatch) {
    if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: roomCorsHeaders(request) });
    const origin = request.headers.get('Origin') || '';
    if (origin && !isAllowedOrigin(origin)) {
      return new Response(JSON.stringify({ ok: false, error: 'Origin not allowed' }), {
        status: 403,
        headers: { 'Content-Type': 'application/json; charset=utf-8' }
      });
    }
    const projectId = decodeURIComponent(roomMatch[1]);
    if (!PROJECT_ID_RE.test(projectId)) {
      return new Response(JSON.stringify({ ok: false, error: 'Invalid projectId' }), {
        status: 400,
        headers: { ...roomCorsHeaders(request), 'Content-Type': 'application/json; charset=utf-8' }
      });
    }
    if (!env.PROJECT_ROOM) return json({ ok: false, error: 'PROJECT_ROOM binding missing' }, 503);
    const id = env.PROJECT_ROOM.idFromName(projectId);
    return env.PROJECT_ROOM.get(id).fetch(request);
  }
  if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: CORS });
  if (request.method === 'GET' && url.pathname === '/api/health') {
    return json({ ok: true, service: 'sfx-trainer-sync', time: new Date().toISOString() });
  }
  if (request.method === 'POST' && url.pathname === '/api/ratings') return ingestRatings(request, env);
  if (request.method === 'POST' && url.pathname === '/api/report') return ingestReport(request, env);
  if (request.method === 'POST' && url.pathname === '/api/manifest') return ingestManifest(request, env);
  if (request.method === 'GET' && url.pathname === '/api/summary') return summary(request, env);
  if (request.method === 'GET' && url.pathname === '/api/ratings') return listRatings(request, env);
  if (request.method === 'GET' && url.pathname === '/api/reports') return listReports(request, env);
  if (request.method === 'GET' && url.pathname === '/api/manifests') return listManifests(request, env);
  return text('Not found', 404);
}

export default {
  async fetch(request, env) {
    try {
      return await handle(request, env);
    } catch (error) {
      const status = error instanceof HttpError ? error.status : 500;
      return json({ ok: false, error: status === 500 ? 'Server error' : error.message }, status);
    }
  }
};
