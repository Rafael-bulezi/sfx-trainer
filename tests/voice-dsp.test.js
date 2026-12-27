'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.resolve(__dirname, '..');
const DSP = require(path.join(ROOT, 'voice-dsp.js'));

test('voice-dsp synthesizes deterministic finite procedural IRs (0 B external WAVs)', () => {
  const irA = DSP.synthesizeIrSamples('studio_booth', 48000);
  const irB = DSP.synthesizeIrSamples('studio_booth', 48000);
  assert.equal(irA.left.length, irB.left.length);
  assert.ok(irA.left.length > 5000);
  assert.equal(irA.left[250], irB.left[250]);
  for (let i = 0; i < irA.left.length; i += 250) {
    assert.ok(Number.isFinite(irA.left[i]) && Math.abs(irA.left[i]) < 2);
  }
  const dry = DSP.synthesizeIrSamples('none', 48000);
  assert.equal(dry.left.length, 1);
});

test('voice-dsp compiles verified FFmpeg v9.0.2 filtergraphs and EQ curves', () => {
  const cfg = DSP.cloneDsp({
    enabled: true,
    hpfHz: 95,
    denoise: { enabled: true, mix: 0.8 },
    deesser: { enabled: true, freqHz: 6800, amount: 0.6 },
    multiband: { enabled: true, lowRatio: 2.5, midRatio: 3.5, highRatio: 3.0 }
  });
  const fg = DSP.compileFfmpegDspChain(cfg);
  assert.ok(fg.includes('highpass=f=95:p=2'));
  assert.ok(fg.includes('equalizer='));
  assert.ok(fg.includes('afftdn='));
  assert.ok(fg.includes('deesser='));
  assert.ok(fg.includes('acrossover=split=220 2800:order=4th'));

  const curve = DSP.computeEqMagnitudeCurve(cfg, [40, 120, 320, 3200, 9500]);
  assert.equal(curve.length, 5);
  assert.ok(curve[0] < curve[3], 'HPF must attenuate 40 Hz relative to 3.2 kHz presence');

  assert.equal(DSP.evaluateDeltaBadge(-16, -22).status, 'good');
  assert.equal(DSP.evaluateDeltaBadge(-16, -18).status, 'hot');
  assert.equal(DSP.evaluateDeltaBadge(-16, -28).status, 'soft');
});

test('rnnoise.wasm binary is present, valid WASM magic, under 200 KB, and 0003_projects.sql exists', () => {
  const wasmPath = path.join(ROOT, 'vendor', 'rnnoise.wasm');
  assert.ok(fs.existsSync(wasmPath));
  const buf = fs.readFileSync(wasmPath);
  assert.ok(buf.length > 50000 && buf.length < 200000, 'Expected compact rnnoise.wasm, got ' + buf.length);
  assert.deepEqual(Array.from(buf.subarray(0, 4)), [0x00, 0x61, 0x73, 0x6d]);

  const migPath = path.join(ROOT, 'server', 'migrations', '0003_projects.sql');
  assert.ok(fs.existsSync(migPath));
  const sql = fs.readFileSync(migPath, 'utf8');
  assert.ok(sql.includes('CREATE TABLE IF NOT EXISTS projects'));
  assert.ok(sql.includes('5242880'));
});
