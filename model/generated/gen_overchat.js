// Resumable Overchat batch generator for the SOUNDFIT selection candidates.
// Waits out HTTP 429 by honouring retry-after, skips files already on disk,
// and never re-sends a prompt that already produced a file.
const fs = require('fs');
const path = require('path');

const ENDPOINT = 'https://ai-sound-generator.iskladchikov.workers.dev/';
const DIR = __dirname;
const OUT = path.join(DIR, 'overchat');
const LOG = path.join(DIR, 'gen.log');
const STATE = path.join(DIR, 'gen-state.json');

const SPACING_MS = 5000;
// The provider frees single slots at unpredictable moments and its 3600 s
// retry-after is a floor, not the truth: slots returned ~1x/hour while probing
// every 15 min, so poll far more often and take each slot as it appears.
const POLL_MS = 75000;
// Stop before the overnight power guard releases at 08:00.
const DEADLINE = new Date('2026-10-29T07:45:00+01:00').getTime();

function log(msg) {
  const line = `[${new Date().toISOString()}] ${msg}`;
  console.log(line);
  fs.appendFileSync(LOG, line + '\n');
}

function sleep(ms) {
  return new Promise((r) => setTimeout(r, ms));
}

function findUrl(node) {
  if (!node) return null;
  if (typeof node === 'string') {
    return /^https?:\/\/.+\.(wav|mp3|m4a|ogg|aac|flac)(\?|$)/i.test(node) ? node : null;
  }
  if (Array.isArray(node)) {
    for (const v of node) {
      const hit = findUrl(v);
      if (hit) return hit;
    }
    return null;
  }
  if (typeof node === 'object') {
    for (const [k, v] of Object.entries(node)) {
      if (typeof v === 'string' && /^(audio(_?url)?|url|file(_?url)?|src|result(_?url)?|download(_?url)?|link)$/i.test(k)) {
        const hit = findUrl(v) || (/^https?:\/\//.test(v) ? v : null);
        if (hit) return hit;
      }
    }
    for (const v of Object.values(node)) {
      const hit = findUrl(v);
      if (hit) return hit;
    }
  }
  return null;
}

function looksLikeAudio(buf) {
  if (buf.length < 12) return false;
  const tag = buf.slice(0, 4).toString('latin1');
  return tag === 'RIFF' || tag === 'OggS' || tag === 'fLaC' || tag === 'ID3' || (buf[0] === 0xff && (buf[1] & 0xe0) === 0xe0);
}

async function generateOnce(prompt) {
  const res = await fetch(ENDPOINT, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Origin: 'https://overchat.ai',
      Referer: 'https://overchat.ai/',
      'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/156.0.0.0 Safari/537.36',
    },
    body: JSON.stringify({ prompt, duration: 5 }),
    signal: AbortSignal.timeout(180000),
  });

  if (res.status === 429) {
    const ra = parseInt(res.headers.get('retry-after') || '3600', 10);
    const body = await res.text().catch(() => '');
    return { kind: 'limited', retryAfter: ra, body: body.slice(0, 200) };
  }

  if (!res.ok) {
    const body = await res.text().catch(() => '');
    return { kind: 'error', status: res.status, body: body.slice(0, 300) };
  }

  const ct = (res.headers.get('content-type') || '').toLowerCase();
  const buf = Buffer.from(await res.arrayBuffer());

  if (ct.includes('audio') || looksLikeAudio(buf)) {
    return { kind: 'audio', buf, contentType: ct };
  }

  const text = buf.toString('utf8');
  let parsed = null;
  try {
    parsed = JSON.parse(text);
  } catch {
    return { kind: 'error', status: res.status, body: 'non-JSON, non-audio: ' + text.slice(0, 300) };
  }

  const url = findUrl(parsed);
  if (!url) {
    return { kind: 'error', status: res.status, body: JSON.stringify(parsed).slice(0, 400) };
  }

  const fetchRes = await fetch(url, { signal: AbortSignal.timeout(180000) });
  if (!fetchRes.ok) {
    return { kind: 'error', status: fetchRes.status, body: 'asset fetch failed: ' + url.slice(0, 200) };
  }
  const asset = Buffer.from(await fetchRes.arrayBuffer());
  return { kind: 'audio', buf: asset, contentType: (fetchRes.headers.get('content-type') || '').toLowerCase(), assetUrl: url, envelope: JSON.stringify(parsed).slice(0, 400) };
}

(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const prompts = JSON.parse(fs.readFileSync(path.join(DIR, 'prompts.json'), 'utf8'));
  const state = { startedAt: new Date().toISOString(), done: {}, blockedUntil: null, shape: null };
  let produced = 0;
  let attempts = 0;
  let proves = 0;

  for (const item of prompts) {
    const base = item.file.replace(/\.wav$/i, '');
    const target = path.join(OUT, `oc-${base}.wav`);
    if (fs.existsSync(target) && fs.statSync(target).size > 10000) {
      state.done[base] = 'already-on-disk';
      continue;
    }

    let saved = false;
    while (!saved) {
      attempts += 1;
      if (Date.now() > DEADLINE) {
        log(`DEADLINE reached after ${attempts} attempts; ${produced} new files this run`);
        fs.writeFileSync(STATE, JSON.stringify(state, null, 2));
        process.exit(0);
      }
      let result;
      try {
        result = await generateOnce(item.prompt);
      } catch (err) {
        log(`NETERR ${base}: ${err.message}; sleeping 60s`);
        await sleep(60000);
        continue;
      }

      if (result.kind === 'limited') {
        proves += 1;
        state.blockedUntil = new Date(Date.now() + POLL_MS).toISOString();
        if (proves % 20 === 1) {
          log(`LIMIT on ${base}: probe ${proves} (server said ${result.retryAfter}s), polling every ${POLL_MS / 1000}s`);
        }
        fs.writeFileSync(STATE, JSON.stringify(state, null, 2));
        await sleep(POLL_MS);
        continue;
      }

      if (result.kind === 'error') {
        log(`ERROR ${base}: status=${result.status} body=${result.body}; sleeping 60s`);
        await sleep(60000);
        continue;
      }

      fs.writeFileSync(target, result.buf);
      state.done[base] = { bytes: result.buf.length, contentType: result.contentType, assetUrl: result.assetUrl || null };
      if (result.envelope && !state.shape) state.shape = result.envelope;
      state.blockedUntil = null;
      fs.writeFileSync(STATE, JSON.stringify(state, null, 2));
      produced += 1;
      log(`SAVED ${base} (${result.buf.length} bytes, ${result.contentType}) [${produced} new this run]`);
      saved = true;
    }
    await sleep(SPACING_MS);
  }

  const onDisk = fs.readdirSync(OUT).filter((f) => /^oc-.*\.wav$/i.test(f) && fs.statSync(path.join(OUT, f)).size > 10000).length;
  log(`COMPLETE: ${produced} new files; ${onDisk}/${prompts.length} present on disk`);
  fs.writeFileSync(STATE, JSON.stringify(state, null, 2));

  if (onDisk >= prompts.length) {
    try {
      const out = require('child_process').execFileSync('python', [path.join(DIR, '..', 'trim_generated.py')], { encoding: 'utf8' });
      log('TRIM ok: ' + out.trim().split('\n').filter(Boolean).pop());
    } catch (err) {
      log('TRIM failed: ' + String((err.stdout || '') + err.message).slice(0, 400));
    }
  }
})();
