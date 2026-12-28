'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const { createCompanionServer, isAllowedOrigin, isWithinAllowRoots } = require('../companion/bridge.js');

test('companion bridge enforces Origin allowlist, realpath containment, Bearer auth, and MCP JSON-RPC', async () => {
  assert.equal(isAllowedOrigin('https://sfx-trainer.vercel.app'), true);
  assert.equal(isAllowedOrigin('http://127.0.0.1:8795'), true);
  assert.equal(isAllowedOrigin('https://evil.example.com'), false);

  const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'sf-comp-'));
  const sampleFile = path.join(tmpRoot, 'demo.mp4');
  fs.writeFileSync(sampleFile, Buffer.from('fake-mp4-bytes'));
  const outsideFile = path.join(os.tmpdir(), 'sf-outside-' + Date.now() + '.txt');
  fs.writeFileSync(outsideFile, 'secret');

  assert.equal(isWithinAllowRoots(sampleFile, [tmpRoot]), true);
  assert.equal(isWithinAllowRoots(outsideFile, [tmpRoot]), false);

  const { server, token } = createCompanionServer({
    allowRoots: [tmpRoot],
    toolchain: { node: process.version, python: 'python', ffmpeg: null, ffprobe: null, pipelineDir: null, pipelineScripts: ['s1_probe.py'] }
  });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const base = 'http://127.0.0.1:' + server.address().port;

  try {
    // Public /health exposes capabilities with zero secrets
    const health = await fetch(base + '/health').then((r) => r.json());
    assert.equal(health.ok, true);
    assert.equal(health.pipelineScriptCount, 1);
    assert.equal(health.token, undefined);

    // Disallowed origin gets 403
    const badOrigin = await fetch(base + '/health', { headers: { Origin: 'https://evil.example.com' } });
    assert.equal(badOrigin.status, 403);

    // Media listing requires Bearer token
    assert.equal((await fetch(base + '/api/companion/media')).status, 401);

    const media = await fetch(base + '/api/companion/media', {
      headers: { Authorization: 'Bearer ' + token }
    }).then((r) => r.json());
    assert.equal(media.ok, true);
    assert.equal(media.items.length, 1);
    assert.equal(media.items[0].name, 'demo.mp4');

    // Path traversal / outside root rejected
    const badProbe = await fetch(base + '/api/companion/probe', {
      method: 'POST',
      headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' },
      body: JSON.stringify({ path: outsideFile })
    });
    assert.equal(badProbe.status, 400);

    // MCP initialize + tools/list + tools/call
    const init = await fetch(base + '/mcp', {
      method: 'POST',
      headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' },
      body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'initialize', params: {} })
    }).then((r) => r.json());
    assert.equal(init.result.serverInfo.name, 'soundfit-companion');

    const call = await fetch(base + '/mcp', {
      method: 'POST',
      headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' },
      body: JSON.stringify({ jsonrpc: '2.0', id: 2, method: 'tools/call', params: { name: 'companion_status', arguments: {} } })
    }).then((r) => r.json());
    assert.equal(JSON.parse(call.result.content[0].text).pipelineScripts[0], 's1_probe.py');
  } finally {
    await new Promise((r) => server.close(r));
    fs.rmSync(tmpRoot, { recursive: true, force: true });
    try { fs.unlinkSync(outsideFile); } catch (_) {}
  }
});
