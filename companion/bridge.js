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

const ALLOW_ROOTS = [
  path.join(HOME, 'Downloads'),
  path.join(HOME, 'Videos'),
  path.resolve(__dirname, '..', '..', '..')
].filter((p) => {
  try { return fs.existsSync(p); } catch (_) { return false; }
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
  if (origin && isAllowedOrigin(origin)) h['Access-Control-Allow-Origin'] = origin;
  return h;
}

function constantTimeEq(a, b) {
  if (typeof a !== 'string' || typeof b !== 'string' || !a || !b || a.length !== b.length) return false;
  try {
    return crypto.timingSafeEqual(Buffer.from(a), Buffer.from(b));
  } catch (_) {
    return false;
  }
}

function probeBinary(candidates, versionArgs = ['-version']) {
  for (const c of candidates) {
    if (!c) continue;
    try {
      if (path.isAbsolute(c) && !fs.existsSync(c)) continue;
      execFileSync(c, versionArgs, { stdio: 'ignore', timeout: 3000 });
      return c;
    } catch (_) {}
  }
  return null;
}

function detectToolchain() {
  let pyFfmpeg = null;
  try {
    const out = execFileSync('python', ['-c', 'import imageio_ffmpeg;print(imageio_ffmpeg.get_ffmpeg_exe())'], {
      encoding: 'utf8',
      timeout: 4000,
      stdio: ['ignore', 'pipe', 'ignore']
    }).trim();
    if (out && fs.existsSync(out)) pyFfmpeg = out;
  } catch (_) {}

  const ffmpeg = probeBinary([
    'ffmpeg',
    pyFfmpeg,
    'C:\\tmp\\node_modules\\ffmpeg-static\\ffmpeg.exe',
    path.join(HOME, 'Videos', 'caption-kit', 'node_modules', '@remotion', 'compositor-win32-x64-msvc', 'ffmpeg.exe')
  ]);
  const ffprobe = probeBinary([
    'ffprobe',
    path.join(HOME, 'Videos', 'caption-kit', 'node_modules', '@remotion', 'compositor-win32-x64-msvc', 'ffprobe.exe'),
    path.join(HOME, 'Videos', '3things-remotion', 'node_modules', '@remotion', 'compositor-win32-x64-msvc', 'ffprobe.exe')
  ]);
  const python = probeBinary(['python', 'python3'], ['--version']);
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

function isWithinAllowRoots(targetPath, allowRoots) {
  let realTarget;
  try { realTarget = fs.realpathSync(targetPath); } catch (_) { return false; }
  const lowTarget = realTarget.toLowerCase();
  for (const root of allowRoots) {
    let realRoot;
    try { realRoot = fs.realpathSync(root); } catch (_) { continue; }
    const lowRoot = realRoot.toLowerCase().replace(/[\\/]+$/, '');
    if (lowTarget === lowRoot || lowTarget.startsWith(lowRoot + path.sep.toLowerCase())) {
      return true;
    }
  }
  return false;
}

function listAllowlistedMedia(allowRoots, limit = 60) {
  const out = [];
  for (const root of allowRoots) {
    let entries;
    try { entries = fs.readdirSync(root, { withFileTypes: true }); } catch (_) { continue; }
    for (const ent of entries) {
      if (out.length >= limit) break;
      if (!ent.isFile() || !MEDIA_EXT_RE.test(ent.name)) continue;
      const full = path.join(root, ent.name);
      try {
        const st = fs.statSync(full);
        out.push({
          name: ent.name,
          dir: path.basename(root),
          path: full,
          bytes: st.size,
          mtimeMs: Math.round(st.mtimeMs)
        });
      } catch (_) {}
    }
  }
  out.sort((a, b) => b.mtimeMs - a.mtimeMs);
  return out.slice(0, limit);
}

function probeMediaFile(filePath, toolchain, allowRoots) {
  if (!isWithinAllowRoots(filePath, allowRoots)) {
    throw new Error('Path outside allowlisted media directories');
  }
  const st = fs.statSync(filePath);
  const base = {
    source: path.basename(filePath),
    bytes: st.size,
    width: null,
    height: null,
    fps: null,
    duration: null
  };
  if (toolchain.ffprobe) {
    const raw = execFileSync(toolchain.ffprobe, [
      '-v', 'quiet', '-print_format', 'json', '-show_format', '-show_streams', filePath
    ], { encoding: 'utf8', timeout: 8000 });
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
    req.on('data', (c) => {
      len += c.length;
      if (len > maxBytes) {
        req.destroy();
        reject(new Error('Body too large'));
        return;
      }
      chunks.push(c);
    });
    req.on('end', () => {
      try { resolve(JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}')); }
      catch (_) { reject(new Error('Invalid JSON')); }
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
    if (!rpc || typeof rpc !== 'object' || rpc.jsonrpc !== '2.0') {
      return { jsonrpc: '2.0', id: rpc && rpc.id != null ? rpc.id : null, error: { code: -32600, message: 'Invalid Request' } };
    }
    const id = rpc.id != null ? rpc.id : null;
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
    const origin = req.headers.origin || '';
    if (origin && !isAllowedOrigin(origin)) {
      return sendJson(req, res, 403, { ok: false, error: 'Origin not allowed' });
    }
    if (req.method === 'OPTIONS') {
      res.writeHead(204, corsHeaders(req));
      return res.end();
    }
    const url = new URL(req.url || '/', 'http://127.0.0.1');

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
      const limit = Math.min(100, Number(url.searchParams.get('limit')) || 40);
      return sendJson(req, res, 200, { ok: true, items: listAllowlistedMedia(allowRoots, limit) });
    }

    if (url.pathname === '/api/companion/probe' && req.method === 'POST') {
      try {
        const body = await readJsonBody(req);
        const meta = probeMediaFile(String(body.path || ''), toolchain, allowRoots);
        return sendJson(req, res, 200, { ok: true, meta });
      } catch (err) {
        return sendJson(req, res, 400, { ok: false, error: String(err.message || err) });
      }
    }

    if (url.pathname === '/api/companion/jobs' && req.method === 'GET') {
      return sendJson(req, res, 200, { ok: true, jobs: Array.from(jobs.values()) });
    }

    if (url.pathname === '/mcp' && req.method === 'POST') {
      try {
        const rpc = await readJsonBody(req, 131072);
        return sendJson(req, res, 200, handleMcp(rpc));
      } catch (err) {
        return sendJson(req, res, 400, { ok: false, error: String(err.message || err) });
      }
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
