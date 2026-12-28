#!/usr/bin/env node
/**
 * SOUNDFIT Local Companion Bridge (zero external dependencies, pure Node built-ins).
 * Connects the browser studio (https://sfx-trainer.vercel.app) to full local PC
 * power on http://127.0.0.1:8793 — auto-discovering off-PATH ffmpeg/ffprobe and
 * the 21 local Python pipeline scripts, plus exposing a standard MCP endpoint
 * (POST /mcp) so Claude, Gemini, Cursor, and Antigravity can drive Soundfit.
 *
 * Security invariants:
 * - Binds strictly to 127.0.0.1 (never 0.0.0.0).
 * - Strict browser Origin allowlist (sfx-trainer.vercel.app, localhost, 127.0.0.1).
 * - CSPRNG session token required for all media/job/MCP endpoints (/health stays read-only).
 * - Media listing & probing strictly confined to allowlisted roots via fs.realpathSync.
 */
'use strict';

const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { execFileSync, spawn } = require('node:child_process');
const os = require('node:os');

const DEFAULT_PORT = 8793;
const DEFAULT_HOST = '127.0.0.1';
const HOME = os.homedir();
const PIPELINE_DIR = path.resolve(__dirname, '..', '..', '..', 'pipeline');

const ENV_ALLOW_ROOTS = String(process.env.SOUNDFIT_ALLOW_ROOTS || '')
  .split(path.delimiter)
  .map((s) => s.trim())
  .filter(Boolean);
const ALLOW_ROOTS = [
  path.join(HOME, 'Downloads'),
  path.join(HOME, 'Videos'),
  path.resolve(__dirname, '..'),
  ...ENV_ALLOW_ROOTS
].filter((p) => {
  try { return fs.existsSync(p) && fs.statSync(p).isDirectory(); } catch (_) { return false; }
});

const MEDIA_EXT_RE = /\.(mp4|mov|webm|mkv|m4v|wav|mp3|ogg|m4a|flac|png|jpe?g|webp)$/i;

function isAllowedOrigin(origin) {
  if (!origin) return true;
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

function corsHeaders(req) {
  const origin = req && req.headers ? (req.headers.origin || '') : '';
  const h = {
    'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type, Authorization',
    'Access-Control-Max-Age': '86400',
    'Vary': 'Origin'
  };
  if (origin && isAllowedOrigin(origin)) {
    h['Access-Control-Allow-Origin'] = origin;
    if (req && req.headers && req.headers['access-control-request-private-network'] === 'true') {
      h['Access-Control-Allow-Private-Network'] = 'true';
    }
  }
  return h;
}

function isAllowedHost(hostHeader) {
  const raw = String(hostHeader || '').trim().toLowerCase();
  if (!raw) return true;
  if (raw.startsWith('[::1]')) return raw === '[::1]' || /^\[::1\]:\d+$/.test(raw);
  const host = raw.split(':')[0];
  return host === '127.0.0.1' || host === 'localhost';
}

function constantTimeEq(a, b) {
  if (typeof a !== 'string' || typeof b !== 'string' || !a || !b) return false;
  try {
    const ha = crypto.createHash('sha256').update(a, 'utf8').digest();
    const hb = crypto.createHash('sha256').update(b, 'utf8').digest();
    return crypto.timingSafeEqual(ha, hb);
  } catch (_) {
    return false;
  }
}

function probeBinary(candidates, versionArgs = ['-version']) {
  for (const c of candidates) {
    if (!c) continue;
    try {
      if (path.isAbsolute(c) && !fs.existsSync(c)) continue;
      execFileSync(c, versionArgs, { stdio: 'ignore', timeout: 3000, windowsHide: true });
      return c;
    } catch (_) {}
  }
  return null;
}

function detectToolchain() {
  let pyFfmpeg = null;
  for (const pyBin of ['python', 'python3', 'py']) {
    try {
      const out = execFileSync(pyBin, ['-c', 'import imageio_ffmpeg;print(imageio_ffmpeg.get_ffmpeg_exe())'], {
        encoding: 'utf8',
        timeout: 4000,
        windowsHide: true,
        stdio: ['ignore', 'pipe', 'ignore']
      }).trim();
      if (out && fs.existsSync(out)) { pyFfmpeg = out; break; }
    } catch (_) {}
  }

  const ffmpeg = probeBinary([
    process.env.FFMPEG_PATH,
    'ffmpeg',
    pyFfmpeg,
    'C:\\tmp\\node_modules\\ffmpeg-static\\ffmpeg.exe',
    path.join(HOME, 'Videos', 'caption-kit', 'node_modules', '@remotion', 'compositor-win32-x64-msvc', 'ffmpeg.exe')
  ]);
  const ffprobe = probeBinary([
    process.env.FFPROBE_PATH,
    'ffprobe',
    path.join(HOME, 'Videos', 'caption-kit', 'node_modules', '@remotion', 'compositor-win32-x64-msvc', 'ffprobe.exe'),
    path.join(HOME, 'Videos', '3things-remotion', 'node_modules', '@remotion', 'compositor-win32-x64-msvc', 'ffprobe.exe')
  ]);
  const python = probeBinary(['python', 'python3', 'py'], ['--version']);
  const scripts = [];
  if (fs.existsSync(PIPELINE_DIR)) {
    for (const f of fs.readdirSync(PIPELINE_DIR)) {
      if (/\.py$/i.test(f)) scripts.push(f);
    }
  }
  return {
    node: process.version,
    python: python || null,
    ffmpeg: ffmpeg || null,
    ffprobe: ffprobe || null,
    pipelineDir: fs.existsSync(PIPELINE_DIR) ? PIPELINE_DIR : null,
    pipelineScripts: scripts.sort()
  };
}

function resolveAllowedPath(targetPath, allowRoots) {
  let realTarget;
  try { realTarget = fs.realpathSync(targetPath); } catch (_) { return null; }
  const isWin = process.platform === 'win32';
  const normTarget = isWin ? realTarget.toLowerCase() : realTarget;
  const sep = isWin ? path.sep.toLowerCase() : path.sep;
  for (const root of allowRoots) {
    let realRoot;
    try { realRoot = fs.realpathSync(root); } catch (_) { continue; }
    const normRoot = (isWin ? realRoot.toLowerCase() : realRoot).replace(/[\\/]+$/, '');
    if (normTarget === normRoot || normTarget.startsWith(normRoot + sep)) {
      return realTarget;
    }
  }
  return null;
}

function isWithinAllowRoots(targetPath, allowRoots) {
  return !!resolveAllowedPath(targetPath, allowRoots);
}

function listAllowlistedMedia(allowRoots, limit = 60) {
  const cap = Math.max(1, Math.min(100, Math.floor(Number(limit) || 40)));
  const out = [];
  for (const root of allowRoots) {
    let entries;
    try { entries = fs.readdirSync(root, { withFileTypes: true }); } catch (_) { continue; }
    for (const ent of entries) {
      if (out.length >= cap) break;
      if (!ent.isFile() || !MEDIA_EXT_RE.test(ent.name)) continue;
      const full = path.join(root, ent.name);
      const real = resolveAllowedPath(full, allowRoots);
      if (!real) continue;
      try {
        const st = fs.statSync(real);
        if (!st.isFile()) continue;
        out.push({
          name: ent.name,
          dir: path.basename(root),
          path: real,
          bytes: st.size,
          mtimeMs: Math.round(st.mtimeMs)
        });
      } catch (_) {}
    }
  }
  out.sort((a, b) => b.mtimeMs - a.mtimeMs);
  return out.slice(0, cap);
}

function probeMediaFile(filePath, toolchain, allowRoots) {
  const realTarget = resolveAllowedPath(filePath, allowRoots);
  if (!realTarget) {
    throw new Error('Path outside allowlisted media directories');
  }
  if (!MEDIA_EXT_RE.test(realTarget)) {
    throw new Error('Unsupported media extension');
  }
  const st = fs.statSync(realTarget);
  if (!st.isFile()) {
    throw new Error('Target is not a regular file');
  }
  const base = {
    source: path.basename(realTarget),
    bytes: st.size,
    width: null,
    height: null,
    fps: null,
    duration: null
  };
  if (toolchain.ffprobe) {
    const raw = execFileSync(toolchain.ffprobe, [
      '-v', 'quiet', '-print_format', 'json', '-show_format', '-show_streams', realTarget
    ], { encoding: 'utf8', timeout: 8000, windowsHide: true });
    const parsed = JSON.parse(raw);
    const vs = (parsed.streams || []).find((s) => s.codec_type === 'video');
    if (vs) {
      base.width = Number(vs.width) || null;
      base.height = Number(vs.height) || null;
      const fr = String(vs.r_frame_rate || '');
      const m = fr.match(/^(\d+)\/(\d+)$/);
      if (m && Number(m[2]) > 0) base.fps = Math.round((Number(m[1]) / Number(m[2])) * 100) / 100;
    }
    if (parsed.format && Number(parsed.format.duration) > 0) {
      base.duration = Math.round(Number(parsed.format.duration) * 1000) / 1000;
    }
  }
  return base;
}

function readJsonBody(req, maxBytes = 65536) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let len = 0;
    let tooLarge = false;
    req.on('data', (c) => {
      if (tooLarge) return;
      len += c.length;
      if (len > maxBytes) {
        tooLarge = true;
        chunks.length = 0;
        const err = new Error('Body too large');
        err.statusCode = 413;
        reject(err);
        return;
      }
      chunks.push(c);
    });
    req.on('end', () => {
      if (tooLarge) return;
      try { resolve(JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}')); }
      catch (_) {
        const err = new Error('Invalid JSON');
        err.statusCode = 400;
        reject(err);
      }
    });
    req.on('error', reject);
  });
}

function sendJson(req, res, status, payload) {
  const body = JSON.stringify(payload);
  res.writeHead(status, {
    ...corsHeaders(req),
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store'
  });
  res.end(body);
}

const MCP_TOOLS = [
  {
    name: 'companion_status',
    description: 'Report local PC toolchain availability (ffmpeg, ffprobe, python, pipeline scripts).',
    inputSchema: { type: 'object', properties: {} }
  },
  {
    name: 'companion_list_media',
    description: 'List local media files inside allowlisted directories (Downloads, Videos, project root).',
    inputSchema: { type: 'object', properties: { limit: { type: 'number' } } }
  },
  {
    name: 'companion_probe_video',
    description: 'Probe real width, height, fps, duration, and bytes of an allowlisted local video.',
    inputSchema: { type: 'object', required: ['path'], properties: { path: { type: 'string' } } }
  }
];

function createCompanionServer(opts = {}) {
  const token = opts.token || ('sfc_' + crypto.randomBytes(24).toString('hex'));
  const allowRoots = Array.isArray(opts.allowRoots) ? opts.allowRoots : ALLOW_ROOTS;
  const toolchain = opts.toolchain || detectToolchain();
  const jobs = new Map();

  function checkAuth(req) {
    const auth = req.headers.authorization || '';
    const supplied = auth.startsWith('Bearer ') ? auth.slice(7).trim() : '';
    return constantTimeEq(supplied, token);
  }

  function handleMcp(rpc) {
    if (!rpc || typeof rpc !== 'object' || Array.isArray(rpc) || rpc.jsonrpc !== '2.0') {
      return { jsonrpc: '2.0', id: rpc && !Array.isArray(rpc) && rpc.id != null ? rpc.id : null, error: { code: -32600, message: 'Invalid Request' } };
    }
    const id = rpc.id != null ? rpc.id : null;
    if (typeof rpc.method === 'string' && rpc.method.startsWith('notifications/') && rpc.id === undefined) {
      return null;
    }
    if (rpc.params !== undefined && (rpc.params === null || typeof rpc.params !== 'object' || Array.isArray(rpc.params))) {
      return { jsonrpc: '2.0', id, error: { code: -32602, message: 'Invalid params' } };
    }
    if (rpc.method === 'initialize') {
      return {
        jsonrpc: '2.0',
        id,
        result: {
          protocolVersion: '2024-11-05',
          serverInfo: { name: 'soundfit-companion', version: '1.0.0' },
          capabilities: { tools: {} }
        }
      };
    }
    if (rpc.method === 'tools/list') {
      return { jsonrpc: '2.0', id, result: { tools: MCP_TOOLS } };
    }
    if (rpc.method === 'tools/call') {
      const p = rpc.params || {};
      const args = p.arguments || {};
      try {
        if (p.name === 'companion_status') {
          return { jsonrpc: '2.0', id, result: { content: [{ type: 'text', text: JSON.stringify(toolchain) }] } };
        }
        if (p.name === 'companion_list_media') {
          const items = listAllowlistedMedia(allowRoots, Math.min(100, Number(args.limit) || 40));
          return { jsonrpc: '2.0', id, result: { content: [{ type: 'text', text: JSON.stringify(items) }] } };
        }
        if (p.name === 'companion_probe_video') {
          const meta = probeMediaFile(String(args.path || ''), toolchain, allowRoots);
          return { jsonrpc: '2.0', id, result: { content: [{ type: 'text', text: JSON.stringify(meta) }] } };
        }
        return { jsonrpc: '2.0', id, error: { code: -32601, message: 'Unknown tool: ' + p.name } };
      } catch (err) {
        return { jsonrpc: '2.0', id, result: { isError: true, content: [{ type: 'text', text: String(err.message || err) }] } };
      }
    }
    return { jsonrpc: '2.0', id, error: { code: -32601, message: 'Method not found' } };
  }

  const server = http.createServer(async (req, res) => {
    if (!isAllowedHost(req.headers.host)) {
      return sendJson(req, res, 403, { ok: false, error: 'Host not allowed' });
    }
    const origin = req.headers.origin || '';
    if (origin && !isAllowedOrigin(origin)) {
      return sendJson(req, res, 403, { ok: false, error: 'Origin not allowed' });
    }
    if (req.method === 'OPTIONS') {
      res.writeHead(204, corsHeaders(req));
      return res.end();
    }
    let url;
    try { url = new URL(req.url || '/', 'http://127.0.0.1'); }
    catch (_) { return sendJson(req, res, 400, { ok: false, error: 'Malformed URL' }); }

    if (url.pathname === '/health' && req.method === 'GET') {
      return sendJson(req, res, 200, {
        ok: true,
        service: 'soundfit-companion',
        version: '1.0.0',
        hasFfmpeg: !!toolchain.ffmpeg,
        hasFfprobe: !!toolchain.ffprobe,
        hasPython: !!toolchain.python,
        pipelineScriptCount: toolchain.pipelineScripts.length
      });
    }

    if (!checkAuth(req)) {
      return sendJson(req, res, 401, { ok: false, error: 'Missing or invalid companion Bearer token' });
    }

    if (url.pathname === '/api/companion/media' && req.method === 'GET') {
      const limit = Math.max(1, Math.min(100, Math.floor(Number(url.searchParams.get('limit')) || 40)));
      return sendJson(req, res, 200, { ok: true, items: listAllowlistedMedia(allowRoots, limit) });
    }

    if (url.pathname === '/api/companion/probe' && req.method === 'POST') {
      try {
        const body = await readJsonBody(req);
        const meta = probeMediaFile(String(body.path || ''), toolchain, allowRoots);
        return sendJson(req, res, 200, { ok: true, meta });
      } catch (err) {
        return sendJson(req, res, err && err.statusCode ? err.statusCode : 400, { ok: false, error: String(err.message || err) });
      }
    }

    if (url.pathname === '/api/companion/jobs' && req.method === 'GET') {
      return sendJson(req, res, 200, { ok: true, jobs: Array.from(jobs.values()) });
    }

    if (url.pathname === '/mcp' && req.method === 'POST') {
      let rpc;
      try {
        rpc = await readJsonBody(req, 131072);
      } catch (err) {
        const st = err && err.statusCode ? err.statusCode : 400;
        if (st === 413) return sendJson(req, res, 413, { jsonrpc: '2.0', id: null, error: { code: -32600, message: 'Payload too large' } });
        return sendJson(req, res, 400, { jsonrpc: '2.0', id: null, error: { code: -32700, message: 'Parse error' } });
      }
      const reply = handleMcp(rpc);
      if (reply === null) {
        res.writeHead(202, corsHeaders(req));
        return res.end();
      }
      return sendJson(req, res, 200, reply);
    }

    return sendJson(req, res, 404, { ok: false, error: 'Not found' });
  });

  return { server, token, toolchain, handleMcp, spawn };
}

if (require.main === module) {
  const port = Number(process.env.SOUNDFIT_COMPANION_PORT) || DEFAULT_PORT;
  const { server, token, toolchain } = createCompanionServer();
  server.listen(port, DEFAULT_HOST, () => {
    console.log('SOUNDFIT_COMPANION_READY http://' + DEFAULT_HOST + ':' + port);
    console.log('FFmpeg:', toolchain.ffmpeg || 'NOT FOUND');
    console.log('FFprobe:', toolchain.ffprobe || 'NOT FOUND');
    console.log('Python:', toolchain.python || 'NOT FOUND');
    console.log('Pipeline scripts:', toolchain.pipelineScripts.length);
    console.log('Session Token (keep local, paste into Soundfit PC Bridge):', token);
    console.log('MCP endpoint: http://' + DEFAULT_HOST + ':' + port + '/mcp');
  });
}

module.exports = {
  createCompanionServer,
  detectToolchain,
  isAllowedOrigin,
  isWithinAllowRoots,
  listAllowlistedMedia,
  probeMediaFile,
  MCP_TOOLS
};
