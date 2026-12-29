/**
 * SOUNDFIT WebGL2 Color Grading & .cube 3D LUT Engine
 * Pure UMD module (zero external deps, Node unit-testable + browser WebGL2).
 * Single-pass GLSL ES 3.00 pipeline: White Balance (Bradford 3x3) -> Exposure ->
 * Contrast/Shadows/Highlights -> 3-way Lift/Gamma/Gain wheels -> 256x1 RGB+Luma
 * monotone cubic Hermite curves -> tetrahedral 3D .cube LUT + mix -> Vibrance /
 * Saturation / Sepia / Optical Vignette / Midtone-Masked Grain.
 * Enforces a 4-LUT GPU texture LRU cache (<= 4.4 MB VRAM) and falls back cleanly
 * on WebGL2 unavailability or webglcontextlost.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.SFX_COLOR_GL = factory();
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  const MAX_LUT_3D_SIZE = 65;
  const MAX_LUT_1D_SIZE = 4096;
  const MAX_LUT_CACHE = 4;

  // House looks mirroring pipeline/s2c_grade.py LOOKS + existing ED_GRADE_LUTS
  const HOUSE_LOOKS = {
    clean: {
      id: 'clean', label: 'Clean',
      brightness: 1, contrast: 1, saturate: 1, sepia: 0,
      exposure: 0, temp: 0, tint: 0, shadows: 0, highlights: 0, vibrance: 0,
      vignette: 0, grain: 0,
      wheels: { lift: [0, 0, 0, 0], gamma: [0, 0, 0, 0], gain: [0, 0, 0, 0] },
      curves: { master: [[0, 0], [1, 1]], r: [[0, 0], [1, 1]], g: [[0, 0], [1, 1]], b: [[0, 0], [1, 1]] }
    },
    punch: {
      id: 'punch', label: 'Punch',
      brightness: 1.04, contrast: 1.18, saturate: 1.22, sepia: 0,
      exposure: 0.08, temp: 4, tint: 0, shadows: -0.05, highlights: 0.04, vibrance: 0.14,
      vignette: 0.1, grain: 0,
      wheels: { lift: [0, 0, 0, 0], gamma: [0, 0, 0, 0], gain: [0.02, 0.01, -0.01, 0] },
      curves: { master: [[0, 0], [0.22, 0.19], [0.78, 0.82], [1, 1]], r: [[0, 0], [1, 1]], g: [[0, 0], [1, 1]], b: [[0, 0], [1, 1]] }
    },
    cinema: {
      id: 'cinema', label: 'Cinema',
      brightness: 0.96, contrast: 1.14, saturate: 0.88, sepia: 0.14,
      exposure: -0.05, temp: 8, tint: -2, shadows: 0.04, highlights: -0.08, vibrance: 0.05,
      vignette: 0.28, grain: 0.18,
      wheels: { lift: [-0.02, 0, 0.025, 0], gamma: [0.01, 0, -0.01, 0], gain: [0.03, 0.01, -0.02, 0] },
      curves: { master: [[0, 0.02], [0.22, 0.2], [0.78, 0.82], [1, 0.98]], r: [[0, 0], [1, 1]], g: [[0, 0], [1, 1]], b: [[0, 0], [1, 1]] }
    },
    'teal-film': {
      id: 'teal-film', label: 'Teal Film',
      brightness: 0.988, contrast: 1.06, saturate: 0.90, sepia: 0,
      exposure: -0.02, temp: 0, tint: 0, shadows: 0, highlights: 0, vibrance: 0.06,
      vignette: 0.34, grain: 0.30,
      wheels: { lift: [-0.035, 0.005, 0.045, 0], gamma: [0.012, 0, -0.012, 0], gain: [0.035, 0.012, -0.028, 0] },
      curves: { master: [[0, 0.015], [0.22, 0.205], [0.78, 0.815], [1, 0.985]], r: [[0, 0], [1, 1]], g: [[0, 0], [1, 1]], b: [[0, 0], [1, 1]] }
    },
    neutral: {
      id: 'neutral', label: 'Neutral',
      brightness: 0.992, contrast: 1.04, saturate: 0.94, sepia: 0,
      exposure: 0, temp: 0, tint: 0, shadows: 0, highlights: 0, vibrance: 0,
      vignette: 0.20, grain: 0.20,
      wheels: { lift: [0, 0, 0, 0], gamma: [0, 0, 0, 0], gain: [0, 0, 0, 0] },
      curves: { master: [[0, 0.01], [0.25, 0.24], [0.75, 0.77], [1, 0.99]], r: [[0, 0], [1, 1]], g: [[0, 0], [1, 1]], b: [[0, 0], [1, 1]] }
    },
    'vusi-studio': {
      id: 'vusi-studio', label: 'Vusi Studio',
      brightness: 0.98, contrast: 1.12, saturate: 1.05, sepia: 0,
      exposure: -0.03, temp: 6, tint: -2, shadows: -0.14, highlights: 0.06, vibrance: 0.08,
      vignette: 0.44, grain: 0.08,
      wheels: { lift: [-0.03, -0.02, -0.05, 0], gamma: [0.08, 0.02, -0.08, 0], gain: [0.04, 0.01, -0.05, 0] },
      curves: { master: [[0, 0], [0.18, 0.08], [0.52, 0.50], [0.85, 0.89], [1, 0.98]], r: [[0, 0], [1, 1]], g: [[0, 0], [1, 1]], b: [[0, 0], [1, 1]] }
    },
    'doc-print': {
      id: 'doc-print', label: 'Doc Print',
      brightness: 1.01, contrast: 1.08, saturate: 0.88, sepia: 0,
      exposure: 0, temp: 5, tint: 1, shadows: 0.14, highlights: -0.05, vibrance: -0.04,
      vignette: 0.48, grain: 0.35,
      wheels: { lift: [0.025, 0.008, -0.025, 0], gamma: [0.018, 0.005, -0.018, 0], gain: [0.020, 0.010, -0.015, 0] },
      curves: { master: [[0, 0.09], [0.20, 0.22], [0.80, 0.86], [1, 0.96]], r: [[0, 0], [1, 1]], g: [[0, 0], [1, 1]], b: [[0, 0], [1, 1]] }
    },
    'vox-noir': {
      id: 'vox-noir', label: 'Vox Noir',
      brightness: 0.94, contrast: 1.24, saturate: 0.82, sepia: 0,
      exposure: -0.08, temp: -4, tint: -2, shadows: -0.18, highlights: 0.12, vibrance: 0.10,
      vignette: 0.52, grain: 0.24,
      wheels: { lift: [-0.020, 0.000, 0.015, 0], gamma: [0.000, 0.006, -0.008, 0], gain: [0.012, 0.025, -0.016, 0] },
      curves: { master: [[0, 0.01], [0.22, 0.13], [0.76, 0.86], [1, 0.99]], r: [[0, 0], [1, 1]], g: [[0, 0], [1, 1]], b: [[0, 0], [1, 1]] }
    }
  };

  function clamp(v, lo, hi) {
    return Math.max(lo, Math.min(hi, v));
  }

  function simpleHash(str) {
    const s = String(str || '');
    let h1 = 0xdeadbeef ^ s.length;
    let h2 = 0x41c6ce57 ^ s.length;
    for (let i = 0; i < s.length; i++) {
      const ch = s.charCodeAt(i);
      h1 = Math.imul(h1 ^ ch, 2654435761);
      h2 = Math.imul(h2 ^ ch, 1597334677);
    }
    h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
    h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
    return (h2 >>> 0).toString(16).padStart(8, '0') + (h1 >>> 0).toString(16).padStart(8, '0');
  }

  async function computeSha256Hex(text) {
    if (typeof crypto !== 'undefined' && crypto.subtle && typeof TextEncoder !== 'undefined') {
      try {
        const buf = new TextEncoder().encode(String(text || ''));
        const dig = await crypto.subtle.digest('SHA-256', buf);
        return Array.from(new Uint8Array(dig)).map((b) => b.toString(16).padStart(2, '0')).join('');
      } catch (_) {}
    }
    return 'fnv-' + simpleHash(text);
  }

  /**
   * 15-line IEEE-754 float32 -> float16 converter for RGBA16F 3D LUT upload.
   */
  const _f32 = new Float32Array(1);
  const _u32 = new Uint32Array(_f32.buffer);
  function f32ToF16(val) {
    _f32[0] = Number.isFinite(val) ? val : 0;
    const x = _u32[0];
    const sign = (x >>> 16) & 0x8000;
    let exp = ((x >>> 23) & 0xff) - 112;
    let mant = x & 0x007fffff;
    if (exp <= 0) {
      if (exp < -10) return sign;
      mant = (mant | 0x00800000) >>> (1 - exp);
      return sign | ((mant + 0x1000) >>> 13);
    }
    if (exp >= 31) return sign | 0x7bff; // clamp finite max to avoid Inf/NaN in LUT
    return sign | (exp << 10) | ((mant + 0x1000) >>> 13);
  }

  /**
   * Parse Adobe .cube 3D (or 1D) LUT files.
   * Respects Adobe R-fastest, G-middle, B-slowest indexing and packs into RGBA Float32Array.
   */
  function parseCubeLut(text, opts) {
    const raw = String(text || '');
    const lines = raw.split(/\r?\n/);
    let title = (opts && opts.name) || 'Custom LUT';
    let size3d = 0;
    let size1d = 0;
    let domainMin = [0, 0, 0];
    let domainMax = [1, 1, 1];
    const triplets = [];

    for (let i = 0; i < lines.length; i++) {
      const stripped = lines[i].replace(/#.*$/, '').trim();
      if (!stripped) continue;
      const upper = stripped.toUpperCase();
      if (upper.startsWith('TITLE')) {
        const m = stripped.match(/TITLE\s+"?([^"]*)"?/i);
        if (m && m[1]) title = m[1].trim();
        continue;
      }
      if (upper.startsWith('LUT_3D_SIZE')) {
        const v = parseInt(stripped.split(/\s+/)[1], 10);
        if (!Number.isFinite(v) || v < 2 || v > MAX_LUT_3D_SIZE) {
          throw new Error('LUT_3D_SIZE must be between 2 and ' + MAX_LUT_3D_SIZE + ' (got ' + stripped + ')');
        }
        size3d = v;
        continue;
      }
      if (upper.startsWith('LUT_1D_SIZE')) {
        const v = parseInt(stripped.split(/\s+/)[1], 10);
        if (!Number.isFinite(v) || v < 2 || v > MAX_LUT_1D_SIZE) {
          throw new Error('LUT_1D_SIZE must be between 2 and ' + MAX_LUT_1D_SIZE);
        }
        size1d = v;
        continue;
      }
      if (upper.startsWith('DOMAIN_MIN')) {
        const parts = stripped.split(/\s+/).slice(1).map(Number);
        if (parts.length === 3 && parts.every(Number.isFinite)) domainMin = parts;
        continue;
      }
      if (upper.startsWith('DOMAIN_MAX')) {
        const parts = stripped.split(/\s+/).slice(1).map(Number);
        if (parts.length === 3 && parts.every(Number.isFinite)) domainMax = parts;
        continue;
      }
      const parts = stripped.split(/\s+/);
      if (parts.length >= 3) {
        const r = Number(parts[0]);
        const g = Number(parts[1]);
        const b = Number(parts[2]);
        if (Number.isFinite(r) && Number.isFinite(g) && Number.isFinite(b)) {
          triplets.push(r, g, b);
        }
      }
    }

    if (size3d > 0) {
      const expected = size3d * size3d * size3d;
      const got = triplets.length / 3;
      if (got !== expected) {
        throw new Error('Expected ' + expected + ' RGB rows for LUT_3D_SIZE ' + size3d + ', got ' + got);
      }
      const rgba = new Float32Array(expected * 4);
      for (let i = 0; i < expected; i++) {
        rgba[i * 4 + 0] = triplets[i * 3 + 0];
        rgba[i * 4 + 1] = triplets[i * 3 + 1];
        rgba[i * 4 + 2] = triplets[i * 3 + 2];
        rgba[i * 4 + 3] = 1.0;
      }
      return {
        kind: '3d',
        title,
        size: size3d,
        domainMin,
        domainMax,
        data: rgba,
        sha256: (opts && opts.sha256) || simpleHash(raw),
        bytes: rgba.byteLength
      };
    }

    if (size1d > 0) {
      const expected = size1d;
      const got = triplets.length / 3;
      if (got !== expected) {
        throw new Error('Expected ' + expected + ' RGB rows for LUT_1D_SIZE ' + size1d + ', got ' + got);
      }
      // Expand 1D LUT into compact 17^3 3D LUT so shader uses one unified texture path
      const n = 17;
      const rgba = new Float32Array(n * n * n * 4);
      const sample1d = (x, ch) => {
        const u = clamp(x, 0, 1) * (size1d - 1);
        const i0 = Math.floor(u);
        const i1 = Math.min(size1d - 1, i0 + 1);
        const f = u - i0;
        return triplets[i0 * 3 + ch] * (1 - f) + triplets[i1 * 3 + ch] * f;
      };
      for (let b = 0; b < n; b++) {
        const bv = sample1d(b / (n - 1), 2);
        for (let g = 0; g < n; g++) {
          const gv = sample1d(g / (n - 1), 1);
          for (let r = 0; r < n; r++) {
            const rv = sample1d(r / (n - 1), 0);
            const idx = (r + n * (g + n * b)) * 4;
            rgba[idx] = rv;
            rgba[idx + 1] = gv;
            rgba[idx + 2] = bv;
            rgba[idx + 3] = 1.0;
          }
        }
      }
      return { kind: '1d->3d', title, size: n, domainMin, domainMax, data: rgba, sha256: (opts && opts.sha256) || simpleHash(raw), bytes: rgba.byteLength };
    }

    throw new Error('No LUT_3D_SIZE or LUT_1D_SIZE found in .cube file');
  }

  /**
   * Pure-JS tetrahedral interpolation matching the GLSL ES 3.00 shader & FFmpeg lut3d=interp=tetrahedral.
   */
  function sampleLut3dTetrahedral(lut, rIn, gIn, bIn) {
    const n = lut.size;
    const d = lut.data;
    const spanR = Math.max(1e-6, lut.domainMax[0] - lut.domainMin[0]);
    const spanG = Math.max(1e-6, lut.domainMax[1] - lut.domainMin[1]);
    const spanB = Math.max(1e-6, lut.domainMax[2] - lut.domainMin[2]);
    const rx = clamp((rIn - lut.domainMin[0]) / spanR, 0, 1) * (n - 1);
    const gx = clamp((gIn - lut.domainMin[1]) / spanG, 0, 1) * (n - 1);
    const bx = clamp((bIn - lut.domainMin[2]) / spanB, 0, 1) * (n - 1);
    const r0 = Math.min(n - 1, Math.floor(rx)), r1 = Math.min(n - 1, r0 + 1);
    const g0 = Math.min(n - 1, Math.floor(gx)), g1 = Math.min(n - 1, g0 + 1);
    const b0 = Math.min(n - 1, Math.floor(bx)), b1 = Math.min(n - 1, b0 + 1);
    const fr = rx - r0, fg = gx - g0, fb = bx - b0;

    const at = (r, g, b, ch) => d[(r + n * (g + n * b)) * 4 + ch];
    const out = [0, 0, 0];
    for (let ch = 0; ch < 3; ch++) {
      const c000 = at(r0, g0, b0, ch);
      const c111 = at(r1, g1, b1, ch);
      if (fr >= fg) {
        if (fg >= fb) {
          out[ch] = c000 + fr * (at(r1, g0, b0, ch) - c000) + fg * (at(r1, g1, b0, ch) - at(r1, g0, b0, ch)) + fb * (c111 - at(r1, g1, b0, ch));
        } else if (fr >= fb) {
          out[ch] = c000 + fr * (at(r1, g0, b0, ch) - c000) + fb * (at(r1, g0, b1, ch) - at(r1, g0, b0, ch)) + fg * (c111 - at(r1, g0, b1, ch));
        } else {
          out[ch] = c000 + fb * (at(r0, g0, b1, ch) - c000) + fr * (at(r1, g0, b1, ch) - at(r0, g0, b1, ch)) + fg * (c111 - at(r1, g0, b1, ch));
        }
      } else {
        if (fb >= fg) {
          out[ch] = c000 + fb * (at(r0, g0, b1, ch) - c000) + fg * (at(r0, g1, b1, ch) - at(r0, g0, b1, ch)) + fr * (c111 - at(r0, g1, b1, ch));
        } else if (fb >= fr) {
          out[ch] = c000 + fg * (at(r0, g1, b0, ch) - c000) + fb * (at(r0, g1, b1, ch) - at(r0, g1, b0, ch)) + fr * (c111 - at(r0, g1, b1, ch));
        } else {
          out[ch] = c000 + fg * (at(r0, g1, b0, ch) - c000) + fr * (at(r1, g1, b0, ch) - at(r0, g1, b0, ch)) + fb * (c111 - at(r1, g1, b0, ch));
        }
      }
    }
    return out;
  }

  /**
   * Monotone Fritsch-Carlson cubic Hermite spline -> 256-entry Uint8Array.
   */
  function evalCurveLut256(points) {
    const out = new Uint8Array(256);
    const pts = Array.isArray(points) && points.length >= 2
      ? points
          .filter((p) => Array.isArray(p) && p.length >= 2 && Number.isFinite(Number(p[0])) && Number.isFinite(Number(p[1])))
          .map((p) => [clamp(Number(p[0]), 0, 1), clamp(Number(p[1]), 0, 1)])
          .sort((a, b) => a[0] - b[0])
      : [[0, 0], [1, 1]];
    if (pts.length < 2) {
      for (let i = 0; i < 256; i++) out[i] = i;
      return out;
    }
    // Deduplicate x
    const dedup = [pts[0]];
    for (let i = 1; i < pts.length; i++) {
      if (pts[i][0] > dedup[dedup.length - 1][0] + 1e-4) dedup.push(pts[i]);
    }
    if (dedup.length < 2) {
      for (let i = 0; i < 256; i++) out[i] = i;
      return out;
    }
    const n = dedup.length;
    const dx = new Float32Array(n - 1);
    const dy = new Float32Array(n - 1);
    const m = new Float32Array(n - 1);
    for (let i = 0; i < n - 1; i++) {
      dx[i] = dedup[i + 1][0] - dedup[i][0];
      dy[i] = dedup[i + 1][1] - dedup[i][1];
      m[i] = dy[i] / dx[i];
    }
    const tang = new Float32Array(n);
    tang[0] = m[0];
    tang[n - 1] = m[n - 2];
    for (let i = 1; i < n - 1; i++) {
      if (m[i - 1] * m[i] <= 0) tang[i] = 0;
      else tang[i] = (m[i - 1] + m[i]) * 0.5;
    }
    // Fritsch-Carlson overshoot guard
    for (let i = 0; i < n - 1; i++) {
      if (Math.abs(m[i]) < 1e-6) {
        tang[i] = 0;
        tang[i + 1] = 0;
      } else {
        const a = tang[i] / m[i];
        const b = tang[i + 1] / m[i];
        const s = a * a + b * b;
        if (s > 9) {
          const tau = 3 / Math.sqrt(s);
          tang[i] = tau * a * m[i];
          tang[i + 1] = tau * b * m[i];
        }
      }
    }
    let seg = 0;
    for (let i = 0; i < 256; i++) {
      const x = i / 255;
      let y;
      if (x <= dedup[0][0]) y = dedup[0][1];
      else if (x >= dedup[n - 1][0]) y = dedup[n - 1][1];
      else {
        while (seg < n - 2 && x > dedup[seg + 1][0]) seg++;
        const h = dx[seg];
        const t = (x - dedup[seg][0]) / h;
        const t2 = t * t;
        const t3 = t2 * t;
        const h00 = 2 * t3 - 3 * t2 + 1;
        const h10 = t3 - 2 * t2 + t;
        const h01 = -2 * t3 + 3 * t2;
        const h11 = t3 - t2;
        y = h00 * dedup[seg][1] + h10 * h * tang[seg] + h01 * dedup[seg + 1][1] + h11 * h * tang[seg + 1];
      }
      out[i] = Math.round(clamp(y, 0, 1) * 255);
    }
    return out;
  }

  function buildCurvesTextureData(curves) {
    const c = curves && typeof curves === 'object' ? curves : {};
    const m = evalCurveLut256(c.master);
    const r = evalCurveLut256(c.r);
    const g = evalCurveLut256(c.g);
    const b = evalCurveLut256(c.b);
    const rgba = new Uint8Array(256 * 4);
    for (let i = 0; i < 256; i++) {
      rgba[i * 4 + 0] = r[i];
      rgba[i * 4 + 1] = g[i];
      rgba[i * 4 + 2] = b[i];
      rgba[i * 4 + 3] = m[i];
    }
    return rgba;
  }

  function buildWhiteBalanceMat3(temp, tint) {
    const t = clamp(Number(temp) || 0, -100, 100) / 100;
    const ti = clamp(Number(tint) || 0, -100, 100) / 100;
    const rGain = 1 + t * 0.20 + ti * 0.04;
    const gGain = 1 - ti * 0.14;
    const bGain = 1 - t * 0.20 + ti * 0.04;
    // Column-major 3x3 for WebGL uniformMatrix3fv
    return new Float32Array([
      rGain, 0, 0,
      0, gGain, 0,
      0, 0, bGain
    ]);
  }

  function isCurveIdentity(pts) {
    if (!Array.isArray(pts) || pts.length === 0) return true;
    return pts.every((p) => Array.isArray(p) && Math.abs(Number(p[0]) - Number(p[1])) < 0.004);
  }

  function isIdentityGrade(gr) {
    if (!gr || typeof gr !== 'object') return true;
    const near = (v, target) => Math.abs((v == null ? target : Number(v)) - target) < 0.004;
    if (!near(gr.brightness, 1) || !near(gr.contrast, 1) || !near(gr.saturate, 1) || !near(gr.sepia, 0)) return false;
    if (!near(gr.exposure, 0) || !near(gr.temp, 0) || !near(gr.tint, 0)) return false;
    if (!near(gr.shadows, 0) || !near(gr.highlights, 0) || !near(gr.vibrance, 0)) return false;
    if (!near(gr.vignette, 0) || !near(gr.grain, 0)) return false;
    if (gr.lut && gr.lut.sha256 && Number(gr.lut.intensity != null ? gr.lut.intensity : 1) > 0.004) return false;
    if (gr.wheels) {
      for (const k of ['lift', 'gamma', 'gain']) {
        const w = gr.wheels[k];
        if (Array.isArray(w) && w.some((v) => Math.abs(Number(v) || 0) >= 0.004)) return false;
      }
    }
    if (gr.curves) {
      for (const k of ['master', 'r', 'g', 'b']) {
        if (!isCurveIdentity(gr.curves[k])) return false;
      }
    }
    return true;
  }

  // ---------- WebGL2 Single-Pass Renderer ----------
  const VS_SRC = `#version 300 es
  in vec2 aPos;
  out vec2 vUv;
  void main() {
    vUv = vec2(aPos.x * 0.5 + 0.5, 0.5 - aPos.y * 0.5);
    gl_Position = vec4(aPos, 0.0, 1.0);
  }`;

  const FS_SRC = `#version 300 es
  precision highp float;
  precision highp sampler3D;
  in vec2 vUv;
  out vec4 fragColor;

  uniform sampler2D uVideo;
  uniform sampler2D uCurves;
  uniform sampler3D uLut;
  uniform int uLutEnabled;
  uniform int uLutSize;
  uniform float uLutIntensity;
  uniform vec3 uDomainMin;
  uniform vec3 uInvDomainSpan;

  uniform mat3 uWbMat;
  uniform float uExposure;
  uniform float uBrightness;
  uniform float uContrast;
  uniform float uShadows;
  uniform float uHighlights;
  uniform vec3 uLift;
  uniform vec3 uGamma;
  uniform vec3 uGain;
  uniform float uVibrance;
  uniform float uSaturate;
  uniform float uSepia;
  uniform float uVignette;
  uniform float uGrain;
  uniform float uTime;

  vec3 lutTetrahedral(vec3 c) {
    float n = float(uLutSize);
    vec3 p = clamp((c - uDomainMin) * uInvDomainSpan, 0.0, 1.0) * (n - 1.0);
    ivec3 i0 = ivec3(floor(p));
    ivec3 i1 = min(i0 + ivec3(1), ivec3(uLutSize - 1));
    vec3 f = p - vec3(i0);
    vec3 c000 = texelFetch(uLut, i0, 0).rgb;
    vec3 c111 = texelFetch(uLut, i1, 0).rgb;
    if (f.r >= f.g) {
      if (f.g >= f.b) {
        vec3 c100 = texelFetch(uLut, ivec3(i1.x, i0.y, i0.z), 0).rgb;
        vec3 c110 = texelFetch(uLut, ivec3(i1.x, i1.y, i0.z), 0).rgb;
        return c000 + f.r * (c100 - c000) + f.g * (c110 - c100) + f.b * (c111 - c110);
      } else if (f.r >= f.b) {
        vec3 c100 = texelFetch(uLut, ivec3(i1.x, i0.y, i0.z), 0).rgb;
        vec3 c101 = texelFetch(uLut, ivec3(i1.x, i0.y, i1.z), 0).rgb;
        return c000 + f.r * (c100 - c000) + f.b * (c101 - c100) + f.g * (c111 - c101);
      } else {
        vec3 c001 = texelFetch(uLut, ivec3(i0.x, i0.y, i1.z), 0).rgb;
        vec3 c101 = texelFetch(uLut, ivec3(i1.x, i0.y, i1.z), 0).rgb;
        return c000 + f.b * (c001 - c000) + f.r * (c101 - c001) + f.g * (c111 - c101);
      }
    } else {
      if (f.b >= f.g) {
        vec3 c001 = texelFetch(uLut, ivec3(i0.x, i0.y, i1.z), 0).rgb;
        vec3 c011 = texelFetch(uLut, ivec3(i0.x, i1.y, i1.z), 0).rgb;
        return c000 + f.b * (c001 - c000) + f.g * (c011 - c001) + f.r * (c111 - c011);
      } else if (f.b >= f.r) {
        vec3 c010 = texelFetch(uLut, ivec3(i0.x, i1.y, i0.z), 0).rgb;
        vec3 c011 = texelFetch(uLut, ivec3(i0.x, i1.y, i1.z), 0).rgb;
        return c000 + f.g * (c010 - c000) + f.b * (c011 - c010) + f.r * (c111 - c011);
      } else {
        vec3 c010 = texelFetch(uLut, ivec3(i0.x, i1.y, i0.z), 0).rgb;
        vec3 c110 = texelFetch(uLut, ivec3(i1.x, i1.y, i0.z), 0).rgb;
        return c000 + f.g * (c010 - c000) + f.r * (c110 - c010) + f.b * (c111 - c110);
      }
    }
  }

  float hash12(vec2 p) {
    vec3 p3 = fract(vec3(p.xyx) * 0.1031);
    p3 += dot(p3, p3.yzx + 33.33);
    return fract((p3.x + p3.y) * p3.z);
  }

  void main() {
    vec4 src = texture(uVideo, vUv);
    vec3 c = src.rgb;

    // White balance & exposure
    c = clamp(uWbMat * c, 0.0, 2.0);
    c *= exp2(uExposure) * uBrightness;

    // Pivot contrast around mid-gray + shadows/highlights recovery
    c = (c - 0.18) * uContrast + 0.18;
    float lum = dot(clamp(c, 0.0, 1.0), vec3(0.2126, 0.7152, 0.0722));
    c += uShadows * pow(1.0 - lum, 2.0) * 0.35;
    c += uHighlights * pow(lum, 2.0) * 0.35;

    // 3-way Lift / Gamma / Gain wheels
    c = c + uLift * (1.0 - clamp(c, 0.0, 1.0));
    c = c * (1.0 + uGain);
    c = pow(max(c, vec3(0.0)), 1.0 / max(vec3(0.2), 1.0 + uGamma));
    c = clamp(c, 0.0, 1.0);

    // 1D monotone curves (master applied after per-channel R/G/B)
    float rM = texture(uCurves, vec2(c.r, 0.5)).r;
    float gM = texture(uCurves, vec2(c.g, 0.5)).g;
    float bM = texture(uCurves, vec2(c.b, 0.5)).b;
    c = vec3(
      texture(uCurves, vec2(rM, 0.5)).a,
      texture(uCurves, vec2(gM, 0.5)).a,
      texture(uCurves, vec2(bM, 0.5)).a
    );

    // 3D .cube LUT (tetrahedral) + mix
    if (uLutEnabled == 1) {
      vec3 lc = lutTetrahedral(c);
      c = mix(c, lc, clamp(uLutIntensity, 0.0, 1.0));
    }

    // Vibrance & saturation
    float l2 = dot(c, vec3(0.2126, 0.7152, 0.0722));
    float mx = max(c.r, max(c.g, c.b));
    float mn = min(c.r, min(c.g, c.b));
    float sat = mx - mn;
    c = mix(vec3(l2), c, 1.0 + uVibrance * (1.0 - sat));
    c = mix(vec3(l2), c, uSaturate);

    // Legacy sepia
    if (uSepia > 0.001) {
      vec3 sep = vec3(
        dot(c, vec3(0.393, 0.769, 0.189)),
        dot(c, vec3(0.349, 0.686, 0.168)),
        dot(c, vec3(0.272, 0.534, 0.131))
      );
      c = mix(c, sep, clamp(uSepia, 0.0, 1.0));
    }

    // Optical vignette (matches lib_print_grade.py power 2.2)
    if (uVignette > 0.001) {
      vec2 np = vUv * 2.0 - 1.0;
      float r = sqrt(dot(np, np) * 0.5);
      float cornerRatio = max(0.28, 1.0 - uVignette * 0.85);
      float vig = 1.0 - (1.0 - cornerRatio) * pow(clamp(r, 0.0, 1.0), 2.2);
      c *= vig;
    }

    // Midtone-masked fine grain
    if (uGrain > 0.001) {
      float n = hash12(gl_FragCoord.xy + fract(uTime) * 173.13) - 0.5;
      float midMask = 1.0 - abs(l2 * 2.0 - 1.0) * 0.55;
      c += n * uGrain * 0.09 * midMask;
    }

    fragColor = vec4(clamp(c, 0.0, 1.0), src.a);
  }`;

  function createGlEngine() {
    let canvas = null;
    let gl = null;
    let prog = null;
    let vao = null;
    let vbo = null;
    let videoTex = null;
    let curveTex = null;
    let idTex = null;
    let lutSeq = 0;
    let lastVidW = 0;
    let lastVidH = 0;
    let contextLost = false;
    let uniforms = null;
    const lutCache = new Map(); // sha256 -> { tex, lut, lastUsed }
    const lutDataStore = new Map(); // sha256 -> parsed lut (kept for context restore)
    let curveSig = '';
    let max3dSize = 0;
    let hasHalfFloat = false;

    function compile(type, src) {
      const sh = gl.createShader(type);
      gl.shaderSource(sh, src);
      gl.compileShader(sh);
      if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) {
        const log = gl.getShaderInfoLog(sh) || 'shader error';
        gl.deleteShader(sh);
        throw new Error(log);
      }
      return sh;
    }

    let onContextLost = null;
    let onContextRestored = null;

    function init() {
      if (typeof document === 'undefined') return false;
      if (gl && !contextLost) return true;
      if (!canvas) {
        canvas = document.createElement('canvas');
        onContextLost = (e) => {
          e.preventDefault();
          contextLost = true;
        };
        onContextRestored = () => {
          contextLost = false;
          gl = null;
          prog = null;
          vao = null;
          vbo = null;
          videoTex = null;
          curveTex = null;
          idTex = null;
          uniforms = null;
          lastVidW = 0;
          lastVidH = 0;
          lutCache.clear();
          curveSig = '';
          try { init(); } catch (_) { contextLost = true; gl = null; }
        };
        canvas.addEventListener('webglcontextlost', onContextLost, false);
        canvas.addEventListener('webglcontextrestored', onContextRestored, false);
      }
      gl = canvas.getContext('webgl2', { alpha: false, antialias: false, preserveDrawingBuffer: true, powerPreference: 'default' });
      if (!gl) return false;
      contextLost = false;
      max3dSize = gl.getParameter(gl.MAX_3D_TEXTURE_SIZE) || 0;
      hasHalfFloat = !!(gl.getExtension('EXT_color_buffer_float') || gl.getExtension('OES_texture_float_linear'));

      const vs = compile(gl.VERTEX_SHADER, VS_SRC);
      const fs = compile(gl.FRAGMENT_SHADER, FS_SRC);
      prog = gl.createProgram();
      gl.attachShader(prog, vs);
      gl.attachShader(prog, fs);
      gl.linkProgram(prog);
      gl.deleteShader(vs);
      gl.deleteShader(fs);
      if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
        throw new Error(gl.getProgramInfoLog(prog) || 'link failed');
      }

      const quad = new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]);
      vao = gl.createVertexArray();
      gl.bindVertexArray(vao);
      vbo = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, vbo);
      gl.bufferData(gl.ARRAY_BUFFER, quad, gl.STATIC_DRAW);
      const loc = gl.getAttribLocation(prog, 'aPos');
      gl.enableVertexAttribArray(loc);
      gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);

      videoTex = gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D, videoTex);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      lastVidW = 0; lastVidH = 0;

      curveTex = gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D, curveTex);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 256, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, buildCurvesTextureData(null));

      // Default 2x2x2 identity 3D texture bound so sampler3D is always valid
      const idData = new Uint8Array([
        0,0,0,255, 255,0,0,255, 0,255,0,255, 255,255,0,255,
        0,0,255,255, 255,0,255,255, 0,255,255,255, 255,255,255,255
      ]);
      idTex = gl.createTexture();
      gl.bindTexture(gl.TEXTURE_3D, idTex);
      gl.texParameteri(gl.TEXTURE_3D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
      gl.texParameteri(gl.TEXTURE_3D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
      gl.texParameteri(gl.TEXTURE_3D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_3D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_3D, gl.TEXTURE_WRAP_R, gl.CLAMP_TO_EDGE);
      gl.texImage3D(gl.TEXTURE_3D, 0, gl.RGBA8, 2, 2, 2, 0, gl.RGBA, gl.UNSIGNED_BYTE, idData);
      lutCache.set('__identity__', { tex: idTex, lut: { size: 2, domainMin: [0,0,0], domainMax: [1,1,1] }, lastUsed: 0 });

      const names = [
        'uVideo', 'uCurves', 'uLut', 'uLutEnabled', 'uLutSize', 'uLutIntensity',
        'uDomainMin', 'uInvDomainSpan', 'uWbMat', 'uExposure', 'uBrightness', 'uContrast',
        'uShadows', 'uHighlights', 'uLift', 'uGamma', 'uGain', 'uVibrance', 'uSaturate',
        'uSepia', 'uVignette', 'uGrain', 'uTime'
      ];
      uniforms = {};
      for (const n of names) uniforms[n] = gl.getUniformLocation(prog, n);
      return true;
    }

    function registerLut(lut) {
      if (!lut || !lut.sha256 || !lut.data) return null;
      if (lutDataStore.has(lut.sha256)) lutDataStore.delete(lut.sha256);
      lutDataStore.set(lut.sha256, lut);
      if (lutDataStore.size > 8) {
        const oldest = lutDataStore.keys().next().value;
        if (oldest !== lut.sha256) lutDataStore.delete(oldest);
      }
      return lut.sha256;
    }

    function getOrUploadLut(sha256) {
      if (!gl || !sha256) return null;
      const hit = lutCache.get(sha256);
      if (hit) { hit.lastUsed = ++lutSeq; return hit; }
      const lut = lutDataStore.get(sha256);
      if (!lut || lut.size > max3dSize) return null;
      // Evict LRU if exceeding MAX_LUT_CACHE user LUTs
      const userKeys = Array.from(lutCache.keys()).filter((k) => k !== '__identity__');
      while (userKeys.length >= MAX_LUT_CACHE) {
        userKeys.sort((a, b) => lutCache.get(a).lastUsed - lutCache.get(b).lastUsed);
        const drop = userKeys.shift();
        try { gl.deleteTexture(lutCache.get(drop).tex); } catch (_) {}
        lutCache.delete(drop);
      }
      const tex = gl.createTexture();
      gl.bindTexture(gl.TEXTURE_3D, tex);
      gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
      gl.texParameteri(gl.TEXTURE_3D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
      gl.texParameteri(gl.TEXTURE_3D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
      gl.texParameteri(gl.TEXTURE_3D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_3D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_3D, gl.TEXTURE_WRAP_R, gl.CLAMP_TO_EDGE);
      const n = lut.size;
      if (hasHalfFloat) {
        const f16 = new Uint16Array(lut.data.length);
        for (let i = 0; i < lut.data.length; i++) f16[i] = f32ToF16(lut.data[i]);
        gl.texImage3D(gl.TEXTURE_3D, 0, gl.RGBA16F, n, n, n, 0, gl.RGBA, gl.HALF_FLOAT, f16);
      } else {
        const u8 = new Uint8Array(lut.data.length);
        for (let i = 0; i < lut.data.length; i++) u8[i] = Math.round(clamp(lut.data[i], 0, 1) * 255);
        gl.texImage3D(gl.TEXTURE_3D, 0, gl.RGBA8, n, n, n, 0, gl.RGBA, gl.UNSIGNED_BYTE, u8);
      }
      const entry = { tex, lut, lastUsed: ++lutSeq };
      lutCache.set(sha256, entry);
      return entry;
    }

    function renderFrame(videoEl, outW, outH, grade, timeSec) {
      if (!videoEl || contextLost) return null;
      if (!init()) return null;
      const w = Math.max(2, Math.round(outW || videoEl.videoWidth || 320));
      const h = Math.max(2, Math.round(outH || videoEl.videoHeight || 180));
      if (canvas.width !== w || canvas.height !== h) {
        canvas.width = w;
        canvas.height = h;
      }
      gl.viewport(0, 0, w, h);
      gl.useProgram(prog);
      gl.bindVertexArray(vao);

      // Upload video frame (texSubImage2D reuse on matching size)
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, videoTex);
      const srcW = videoEl.videoWidth || videoEl.width || w;
      const srcH = videoEl.videoHeight || videoEl.height || h;
      try {
        if (srcW === lastVidW && srcH === lastVidH) {
          gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, gl.RGBA, gl.UNSIGNED_BYTE, videoEl);
        } else {
          gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, videoEl);
          lastVidW = srcW;
          lastVidH = srcH;
        }
      } catch (_) {
        return null;
      }
      gl.uniform1i(uniforms.uVideo, 0);

      // Curves upload only when changed
      const g = grade || HOUSE_LOOKS.clean;
      const nextSig = JSON.stringify(g.curves || null);
      gl.activeTexture(gl.TEXTURE1);
      gl.bindTexture(gl.TEXTURE_2D, curveTex);
      if (nextSig !== curveSig) {
        gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, 256, 1, gl.RGBA, gl.UNSIGNED_BYTE, buildCurvesTextureData(g.curves));
        curveSig = nextSig;
      }
      gl.uniform1i(uniforms.uCurves, 1);

      // 3D LUT bind
      const lutSha = g.lut && g.lut.sha256 ? g.lut.sha256 : null;
      const lutEntry = lutSha ? getOrUploadLut(lutSha) : null;
      const idEntry = lutCache.get('__identity__');
      const activeLut = lutEntry || idEntry;
      gl.activeTexture(gl.TEXTURE2);
      gl.bindTexture(gl.TEXTURE_3D, activeLut.tex);
      gl.uniform1i(uniforms.uLut, 2);
      gl.uniform1i(uniforms.uLutEnabled, lutEntry ? 1 : 0);
      gl.uniform1i(uniforms.uLutSize, activeLut.lut.size);
      gl.uniform1f(uniforms.uLutIntensity, g.lut && g.lut.intensity != null ? Number(g.lut.intensity) : 1);
      const dm = activeLut.lut.domainMin || [0, 0, 0];
      const dx = activeLut.lut.domainMax || [1, 1, 1];
      gl.uniform3f(uniforms.uDomainMin, dm[0], dm[1], dm[2]);
      gl.uniform3f(uniforms.uInvDomainSpan, 1 / Math.max(1e-6, dx[0] - dm[0]), 1 / Math.max(1e-6, dx[1] - dm[1]), 1 / Math.max(1e-6, dx[2] - dm[2]));

      // Scalar / wheel uniforms
      const wheels = g.wheels || {};
      const vec3FromWheel = (w) => {
        if (!Array.isArray(w)) return [0, 0, 0];
        const m = Number(w[3]) || 0;
        return [(Number(w[0]) || 0) + m, (Number(w[1]) || 0) + m, (Number(w[2]) || 0) + m];
      };
      const lift = vec3FromWheel(wheels.lift);
      const gamma = vec3FromWheel(wheels.gamma);
      const gain = vec3FromWheel(wheels.gain);
      gl.uniformMatrix3fv(uniforms.uWbMat, false, buildWhiteBalanceMat3(g.temp, g.tint));
      gl.uniform1f(uniforms.uExposure, Number(g.exposure) || 0);
      gl.uniform1f(uniforms.uBrightness, g.brightness != null ? Number(g.brightness) : 1);
      gl.uniform1f(uniforms.uContrast, g.contrast != null ? Number(g.contrast) : 1);
      gl.uniform1f(uniforms.uShadows, Number(g.shadows) || 0);
      gl.uniform1f(uniforms.uHighlights, Number(g.highlights) || 0);
      gl.uniform3f(uniforms.uLift, lift[0], lift[1], lift[2]);
      gl.uniform3f(uniforms.uGamma, gamma[0], gamma[1], gamma[2]);
      gl.uniform3f(uniforms.uGain, gain[0], gain[1], gain[2]);
      gl.uniform1f(uniforms.uVibrance, Number(g.vibrance) || 0);
      gl.uniform1f(uniforms.uSaturate, g.saturate != null ? Number(g.saturate) : 1);
      gl.uniform1f(uniforms.uSepia, Number(g.sepia) || 0);
      gl.uniform1f(uniforms.uVignette, Number(g.vignette) || 0);
      gl.uniform1f(uniforms.uGrain, Number(g.grain) || 0);
      gl.uniform1f(uniforms.uTime, Number(timeSec) || 0);

      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      return canvas;
    }

    function dispose() {
      if (gl) {
        lutCache.forEach((entry) => {
          try { if (entry && entry.tex) gl.deleteTexture(entry.tex); } catch (_) {}
        });
        try { if (videoTex) gl.deleteTexture(videoTex); } catch (_) {}
        try { if (curveTex) gl.deleteTexture(curveTex); } catch (_) {}
        try { if (vbo) gl.deleteBuffer(vbo); } catch (_) {}
        try { if (vao) gl.deleteVertexArray(vao); } catch (_) {}
        try { if (prog) gl.deleteProgram(prog); } catch (_) {}
        try {
          const loseExt = gl.getExtension && gl.getExtension('WEBGL_lose_context');
          if (loseExt && typeof loseExt.loseContext === 'function') loseExt.loseContext();
        } catch (_) {}
      }
      if (canvas) {
        try { if (onContextLost) canvas.removeEventListener('webglcontextlost', onContextLost, false); } catch (_) {}
        try { if (onContextRestored) canvas.removeEventListener('webglcontextrestored', onContextRestored, false); } catch (_) {}
        try { canvas.width = 0; canvas.height = 0; } catch (_) {}
      }
      onContextLost = null;
      onContextRestored = null;
      canvas = null;
      lutCache.clear();
      lutDataStore.clear();
      videoTex = null;
      curveTex = null;
      idTex = null;
      vbo = null;
      vao = null;
      prog = null;
      uniforms = null;
      curveSig = '';
      lastVidW = 0;
      lastVidH = 0;
      contextLost = false;
      gl = null;
    }

    function getStatus() {
      return {
        ready: !!(gl && !contextLost),
        contextLost,
        max3dSize,
        hasHalfFloat,
        cachedLuts: Array.from(lutCache.keys()).filter((k) => k !== '__identity__')
      };
    }

    return { init, registerLut, getLut: (sha) => lutDataStore.get(sha) || null, renderFrame, dispose, getStatus };
  }

  const defaultEngine = createGlEngine();

  return Object.assign({
    MAX_LUT_3D_SIZE,
    MAX_LUT_CACHE,
    HOUSE_LOOKS,
    f32ToF16,
    simpleHash,
    computeSha256Hex,
    parseCubeLut,
    sampleLut3dTetrahedral,
    evalCurveLut256,
    buildCurvesTextureData,
    buildWhiteBalanceMat3,
    isIdentityGrade,
    createGlEngine
  }, defaultEngine);
});
