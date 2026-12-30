'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.resolve(__dirname, '..');
const SCOPES = require(path.join(ROOT, 'video-scopes.js'));
const SWARM = require(path.join(ROOT, 'swarm-overlay.js'));
const DSP = require(path.join(ROOT, 'voice-dsp.js'));
const { createSwarmRelay } = require(path.join(ROOT, 'server', 'swarm-relay.js'));
const os = require('node:os');

test('CSS webfont URLs resolve relative to css/ directory (../assets/fonts/)', () => {
  const css0 = fs.readFileSync(path.join(ROOT, 'css', '00-tokens-base.css'), 'utf8');
  const urls = [...css0.matchAll(/url\("([^"]*fonts\/[^"]+)"\)/g)].map((m) => m[1]);
  assert.equal(urls.length, 4, 'expected 4 @font-face declarations');
  for (const u of urls) {
    assert.ok(u.startsWith('../assets/fonts/'), 'broken font url: ' + u);
    const full = path.resolve(ROOT, 'css', u);
    assert.ok(fs.existsSync(full), 'missing font file on disk: ' + full);
  }
});

test('vercel.json sets security headers including Referrer-Policy: no-referrer', () => {
  const vc = JSON.parse(fs.readFileSync(path.join(ROOT, 'vercel.json'), 'utf8'));
  const rootRule = vc.headers.find((h) => h.source === '/(.*)');
  assert.ok(rootRule, 'missing global headers rule');
  const map = Object.fromEntries(rootRule.headers.map((x) => [x.key.toLowerCase(), x.value]));
  assert.equal(map['referrer-policy'], 'no-referrer');
  assert.equal(map['x-content-type-options'], 'nosniff');
  assert.equal(map['x-frame-options'], 'DENY');
});

test('video-scopes computes exposureStatus, meanY, and formatted stat chips', () => {
  // Bright frame (all white) -> clip-high
  const w = 16, h = 16;
  const white = new Uint8ClampedArray(w * h * 4).fill(255);
  const brightData = SCOPES.computeScopesData(white, w, h, { mode: 'waveform' });
  assert.equal(brightData.exposureStatus, 'clip-high');
  assert.equal(brightData.clipHighPct, 100);
  const html = SCOPES.formatScopeStatsHtml(brightData);
  assert.ok(html.includes('is-bad'), 'high clip chip should flag is-bad');
  assert.ok(html.includes('P99 <b>255</b>'));

  // Mid-gray frame -> ok
  const mid = new Uint8ClampedArray(w * h * 4);
  for (let i = 0; i < mid.length; i += 4) { mid[i] = 128; mid[i + 1] = 128; mid[i + 2] = 128; mid[i + 3] = 255; }
  const midData = SCOPES.computeScopesData(mid, w, h, { mode: 'waveform' });
  assert.equal(midData.exposureStatus, 'ok');
  assert.equal(midData.clipLowPct, 0);
  assert.equal(midData.clipHighPct, 0);
});

test('expandSyncPlanToOps rejects null/empty/boolean coercion and does not truncate cuts or cues', () => {
  const plan = {
    colorGrade: { preset: 'cinema', brightness: null, contrast: '', saturate: false, warm: 0.12 },
    dsp: { hpfHz: null, reverb: { mix: '' } },
    cuts: Array.from({ length: 9 }, (_, i) => ({ start: i, end: i + 0.8 })),
    cues: Array.from({ length: 12 }, (_, i) => ({ id: 'c' + i, file: 'pop.wav', t: i * 0.5, track: 0 })),
    videoKeyframes: [{ t: 0, scale: 1 }, { t: 1, scale: 1.12, panX: null, panY: '' }]
  };
  const ops = SWARM.expandSyncPlanToOps(plan);
  const gradeOps = ops.filter((o) => o.op === 'set_grade');
  assert.equal(gradeOps.length, 2, 'only preset and warm=0.12 should emit');
  assert.deepEqual(gradeOps.map((o) => Object.keys(o.payload)[0]), ['preset', 'warm']);
  const dspOps = ops.filter((o) => o.op === 'set_dsp');
  assert.equal(dspOps.length, 0, 'null/empty DSP values must not coerce to 0');
  const cutOps = ops.filter((o) => o.op === 'seek');
  assert.equal(cutOps.length, 8, 'all 8 cut boundaries after cut 0 must emit without slice(0,6)');
  const cueOps = ops.filter((o) => o.op === 'add_cue');
  assert.equal(cueOps.length, 12, 'all 12 cues must emit without slice(0,8)');
});

test('swarm ingestEvent rejects untrusted remote lock/unlock events', () => {
  const ctrl = SWARM.createController({ autoConnect: false, roomUrl: '' });
  ctrl.ingestEvent({ agent: 'S09', type: 'lock', clipId: 'c1', ts: Date.now() });
  assert.equal(ctrl.getState().lockCount, 0, 'untrusted lock must be rejected');
  ctrl.ingestEvent({ agent: 'HUMAN', _trustedHuman: true, type: 'lock', clipId: 'c1', ts: Date.now() });
  assert.equal(ctrl.getState().lockCount, 1, 'trusted human lock must apply');
  ctrl.ingestEvent({ agent: 'S09', type: 'unlock', clipId: 'c1', ts: Date.now() });
  assert.equal(ctrl.getState().lockCount, 1, 'untrusted unlock must be rejected');
  ctrl.ingestEvent({ agent: 'HUMAN', _trustedHuman: true, type: 'unlock', clipId: 'c1', ts: Date.now() });
  assert.equal(ctrl.getState().lockCount, 0, 'trusted human unlock must release');
  ctrl.destroy();
});

test('compileFfmpegDspChain preserves shelves, zero mix, reverb, and alimiter', () => {
  const f = DSP.compileFfmpegDspChain({
    enabled: true,
    hpfHz: 90,
    eq: [
      { id: 'low', type: 'lowshelf', f: 120, q: 0.7, g: 2.0 },
      { id: 'air', type: 'highshelf', f: 9500, q: 0.7, g: 1.5 }
    ],
    denoise: { enabled: true, mix: 0 },
    deesser: { enabled: true, freqHz: 6800, thresholdDb: -22, amount: 0 },
    reverb: { preset: 'room_warm', mix: 0.15 },
    limiter: { ceilingDbTp: -1.5 }
  });
  assert.ok(f.includes('lowshelf='), 'must emit lowshelf');
  assert.ok(f.includes('highshelf='), 'must emit highshelf');
  assert.ok(!f.includes('afftdn='), 'denoise mix=0 must not emit afftdn');
  assert.ok(!f.includes('deesser='), 'deesser amount=0 must not emit deesser');
  assert.ok(f.includes('aecho='), 'room_warm with mix>0 must emit aecho');
  assert.ok(f.includes('alimiter='), 'limiter must emit alimiter');
});

test('color-grade-gl dispose removes listeners, clears lutDataStore, and releases context', () => {
  const src = fs.readFileSync(path.join(ROOT, 'color-grade-gl.js'), 'utf8');
  assert.ok(src.includes("removeEventListener('webglcontextlost', onContextLost"), 'must remove contextlost listener');
  assert.ok(src.includes("removeEventListener('webglcontextrestored', onContextRestored"), 'must remove contextrestored listener');
  assert.ok(src.includes('lutDataStore.clear()'), 'must clear lutDataStore');
  assert.ok(src.includes("getExtension('WEBGL_lose_context')"), 'must lose WebGL context');
  assert.ok(src.includes('try { init(); } catch'), 'must wrap restore init() in try/catch');
});

test('swarm-relay enforces origin allowlist and 25-event batch cap', async () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'relay-sec-'));
  const { server } = createSwarmRelay({ logDir: tmpDir, roomKey: 'sec-k', persist: false });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const base = 'http://127.0.0.1:' + server.address().port;
  try {
    const evilOpt = await fetch(base + '/api/room/r1/event', {
      method: 'OPTIONS',
      headers: { Origin: 'https://evil.example' }
    });
    assert.equal(evilOpt.headers.get('access-control-allow-origin'), null, 'evil origin must not receive ACAO');

    const okOpt = await fetch(base + '/api/room/r1/event', {
      method: 'OPTIONS',
      headers: { Origin: 'https://sfx-trainer.vercel.app' }
    });
    assert.equal(okOpt.headers.get('access-control-allow-origin'), 'https://sfx-trainer.vercel.app');

    const tooMany = Array.from({ length: 26 }, (_, i) => ({ agent: 'S09', type: 'status', status: 'x' + i, ts: Date.now() }));
    const batchRes = await fetch(base + '/api/room/r1/events?key=sec-k', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(tooMany)
    });
    assert.equal(batchRes.status, 413, '26-event batch must be rejected with 413');
  } finally {
    await new Promise((r) => server.close(r));
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('server/worker.js enforces UTF-8 byte cap, header-only ADMIN_KEY, and device ownership', () => {
  const src = fs.readFileSync(path.join(ROOT, 'server', 'worker.js'), 'utf8');
  assert.ok(src.includes('new TextEncoder().encode(body).byteLength'), 'must check UTF-8 byteLength');
  assert.ok(!src.includes("searchParams.get('key')"), 'must not accept ADMIN_KEY via ?key=');
  assert.ok(src.includes('Report id already owned by another device'), 'must guard reports overwrite');
  assert.ok(src.includes('Manifest id already owned by another device'), 'must guard manifests overwrite');
});

test('Swarm is gated strictly to desktop (>900px) in CSS and overlay controller', () => {
  const css4 = fs.readFileSync(path.join(ROOT, 'css', '04-timeline-swarm.css'), 'utf8');
  const mobBlock = css4.slice(css4.indexOf('@media (max-width:900px)'));
  assert.ok(mobBlock.includes('#editorScreen .ed-mob-swarm-btn'), 'mobile CSS must hide mobile swarm button');
  assert.ok(mobBlock.includes('.sw-cursor-layer'), 'mobile CSS must hide cursor layer');
  assert.ok(mobBlock.includes('.sw-ghost-layer'), 'mobile CSS must hide ghost layer');
  assert.ok(mobBlock.includes('.sw-trail-canvas'), 'mobile CSS must hide trail canvas');
  assert.ok(mobBlock.includes('.sw-live-ticker'), 'mobile CSS must hide live ticker');
  assert.ok(mobBlock.includes('#editorScreen .sw-dock'), 'mobile CSS must hide swarm dock');
  assert.ok(mobBlock.includes('#agentPresenceBar'), 'mobile CSS must hide presence bar');
  const swSrc = fs.readFileSync(path.join(ROOT, 'swarm-overlay.js'), 'utf8');
  assert.ok(swSrc.includes('function isMobileViewport()'), 'swarm-overlay must define isMobileViewport');
  assert.ok(swSrc.includes('window.innerWidth <= 900'), 'swarm-overlay must gate <= 900px');
  assert.ok(swSrc.includes('if (open && isMobileViewport())'), 'swarm-overlay must block opening panel on mobile');
});
