'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');

const ROOT = path.resolve(__dirname, '..');
const CGL = require(path.join(ROOT, 'color-grade-gl.js'));
const SCOPES = require(path.join(ROOT, 'video-scopes.js'));
const VED = require(path.join(ROOT, 'video-editor.js'));

function makeIdentityCube(n) {
  const lines = ['TITLE "Identity ' + n + '"', 'LUT_3D_SIZE ' + n, 'DOMAIN_MIN 0 0 0', 'DOMAIN_MAX 1 1 1'];
  for (let b = 0; b < n; b++) {
    for (let g = 0; g < n; g++) {
      for (let r = 0; r < n; r++) {
        lines.push(`${(r / (n - 1)).toFixed(6)} ${(g / (n - 1)).toFixed(6)} ${(b / (n - 1)).toFixed(6)}`);
      }
    }
  }
  return lines.join('\n');
}

test('parseCubeLut respects R-fastest indexing, tetrahedral interpolation, and rejects >65', () => {
  const cube = makeIdentityCube(3);
  const lut = CGL.parseCubeLut(cube);
  assert.equal(lut.size, 3);
  assert.equal(lut.kind, '3d');
  assert.equal(lut.data.length, 3 * 3 * 3 * 4);
  const out = CGL.sampleLut3dTetrahedral(lut, 0.37, 0.62, 0.14);
  assert.ok(Math.abs(out[0] - 0.37) < 1e-4);
  assert.ok(Math.abs(out[1] - 0.62) < 1e-4);
  assert.ok(Math.abs(out[2] - 0.14) < 1e-4);

  // R-fastest check: index (r=1, g=0, b=0) in 2x2x2 must be pure red
  const c2 = [
    'LUT_3D_SIZE 2',
    '0 0 0',
    '1 0.1 0.2', // r=1, g=0, b=0
    '0 1 0',
    '1 1 0',
    '0 0 1',
    '1 0 1',
    '0 1 1',
    '1 1 1'
  ].join('\n');
  const l2 = CGL.parseCubeLut(c2);
  const sample = CGL.sampleLut3dTetrahedral(l2, 0.5, 0, 0);
  assert.ok(Math.abs(sample[0] - 0.5) < 1e-4);
  assert.ok(Math.abs(sample[1] - 0.05) < 1e-4);
  assert.ok(Math.abs(sample[2] - 0.10) < 1e-4);

  assert.throws(() => CGL.parseCubeLut('LUT_3D_SIZE 66\n0 0 0'), /65/);
  assert.ok(CGL.f32ToF16(1.0) === 0x3c00, 'float16(1.0) must equal 0x3c00');
});

test('Fritsch-Carlson spline curves stay monotone and HOUSE_LOOKS match s2c_grade presets', () => {
  const sCurve = CGL.evalCurveLut256([[0, 0.05], [0.25, 0.20], [0.75, 0.85], [1, 0.96]]);
  assert.equal(sCurve.length, 256);
  for (let i = 1; i < 256; i++) {
    assert.ok(sCurve[i] >= sCurve[i - 1], 'Spline must stay monotone at index ' + i);
  }
  const tex = CGL.buildCurvesTextureData({ master: [[0, 0], [1, 1]] });
  assert.equal(tex.length, 256 * 4);
  assert.equal(CGL.isIdentityGrade(CGL.HOUSE_LOOKS.clean), true);
  assert.equal(CGL.isIdentityGrade(CGL.HOUSE_LOOKS['teal-film']), false);
  for (const id of ['clean', 'punch', 'cinema', 'teal-film', 'neutral', 'vusi-studio', 'doc-print']) {
    assert.ok(CGL.HOUSE_LOOKS[id], 'Missing look: ' + id);
  }
});

test('video-editor normalizeGrade v2 preserves v1 root keys and clamps wheels/curves/LUT', () => {
  const gr = VED.normalizeGrade({
    brightness: 1.1,
    contrast: 2.5,
    exposure: 4,
    temp: -120,
    wheels: { lift: [0.2, -0.1, 2.0, 0] },
    lut: { name: 'film.cube', size: 33, intensity: 0.75, sha256: 'abc123' },
    vignette: 0.4,
    grain: 0.2
  });
  assert.equal(gr.version, 2);
  assert.equal(gr.brightness, 1.1);
  assert.equal(gr.contrast, 1.6);
  assert.equal(gr.exposure, 2);
  assert.equal(gr.temp, -100);
  assert.equal(gr.wheels.lift[2], 1);
  assert.equal(gr.lut.intensity, 0.75);
  assert.equal(gr.vignette, 0.4);
});

test('video-scopes downsamples <= 160x284 and computes exact p1/p99 and clipping metrics', () => {
  const szV = SCOPES.downsampleFrameSize(1080, 1920);
  assert.ok(szV.width <= 160 && szV.height <= 284);
  const szH = SCOPES.downsampleFrameSize(1920, 1080);
  assert.ok(szH.width <= 160 && szH.height <= 160);

  const w = 16, h = 16;
  const rgba = new Uint8Array(w * h * 4);
  for (let i = 0; i < w * h; i++) {
    const v = i < 128 ? 0 : 255;
    rgba[i * 4] = v; rgba[i * 4 + 1] = v; rgba[i * 4 + 2] = v; rgba[i * 4 + 3] = 255;
  }
  const data = SCOPES.computeScopesData(rgba, w, h);
  assert.equal(data.p1, 0);
  assert.equal(data.p99, 255);
  assert.equal(data.clipLowPct, 50);
  assert.equal(data.clipHighPct, 50);
});
