/**
 * SOUNDFIT Downsampled Real-Time Video Scopes (<= 160x284, <= 12 fps)
 * Pure UMD module (zero external deps, Node unit-testable + browser 2D canvas).
 * Computes Luma Waveform, RGB Parade, Vectorscope (123° skin-tone indicator line),
 * and Histogram + p1/p99 clipping telemetry matching pipeline/lib_print_grade.py.
 *
 * Optimized: pre-allocated TypedArrays, active-mode-only accumulation,
 * loop-based histogram max (no spread stack blowup), and reusable ImageData
 * blits instead of thousands of per-bucket fillRect() calls.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.SFX_VIDEO_SCOPES = factory();
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  const MAX_SCOPE_W = 160;
  const MAX_SCOPE_H = 284;
  const MAX_FPS = 12;
  const MIN_INTERVAL_MS = Math.ceil(1000 / MAX_FPS);
  const WAVE_MAX_COLS = 160;
  const PARADE_COLS = 36;
  const VEC_SIZE = 96;

  function downsampleFrameSize(srcW, srcH, maxW, maxH) {
    const w0 = Math.max(1, Number(srcW) || 160);
    const h0 = Math.max(1, Number(srcH) || 90);
    const capW = Math.max(16, Number(maxW) || MAX_SCOPE_W);
    const capH = Math.max(16, Number(maxH) || MAX_SCOPE_H);
    const scale = Math.min(capW / w0, capH / h0, 1);
    return {
      width: Math.max(8, Math.round(w0 * scale)),
      height: Math.max(8, Math.round(h0 * scale))
    };
  }

  function percentileFromHist(hist, total, p) {
    if (!total) return 0;
    const target = total * (p / 100);
    let acc = 0;
    for (let i = 0; i < 256; i++) {
      acc += hist[i];
      if (acc >= target) return i;
    }
    return 255;
  }

  function createReusableBuffers() {
    return {
      histR: new Uint32Array(256),
      histG: new Uint32Array(256),
      histB: new Uint32Array(256),
      histY: new Uint32Array(256),
      wave: new Uint16Array(WAVE_MAX_COLS * 64),
      paradeR: new Uint16Array(PARADE_COLS * 64),
      paradeG: new Uint16Array(PARADE_COLS * 64),
      paradeB: new Uint16Array(PARADE_COLS * 64),
      vectorscope: new Uint16Array(VEC_SIZE * VEC_SIZE)
    };
  }

  /**
   * Compute scopes data. Pass optional { mode, buffers } to reuse pre-allocated
   * TypedArrays and compute only the active mode (plus histY clipping stats).
   * Omit opts for full backward-compatible calculation of all 4 modes.
   */
  function computeScopesData(rgba, width, height, opts) {
    const w = Math.max(1, Math.floor(width));
    const h = Math.max(1, Math.floor(height));
    const total = w * h;
    const mode = opts && opts.mode ? opts.mode : 'all';
    const wantAll = mode === 'all';
    const wantHist = wantAll || mode === 'histogram';
    const wantWave = wantAll || mode === 'waveform';
    const wantParade = wantAll || mode === 'parade';
    const wantVec = wantAll || mode === 'vectorscope';

    const waveCols = Math.min(WAVE_MAX_COLS, w);
    const bufs = (opts && opts.buffers) || createReusableBuffers();
    const { histR, histG, histB, histY, wave, paradeR, paradeG, paradeB, vectorscope } = bufs;
    histY.fill(0);
    if (wantHist) { histR.fill(0); histG.fill(0); histB.fill(0); }
    if (wantWave) wave.fill(0, 0, waveCols * 64);
    if (wantParade) { paradeR.fill(0); paradeG.fill(0); paradeB.fill(0); }
    if (wantVec) vectorscope.fill(0);

    let clipLow = 0;
    let clipHigh = 0;

    for (let y = 0; y < h; y++) {
      const rowBase = y * w * 4;
      for (let x = 0; x < w; x++) {
        const i = rowBase + x * 4;
        const r = rgba[i];
        const g = rgba[i + 1];
        const b = rgba[i + 2];
        const lum = Math.min(255, Math.max(0, Math.round(0.2126 * r + 0.7152 * g + 0.0722 * b)));
        histY[lum]++;
        if (lum <= 2) clipLow++;
        if (lum >= 253) clipHigh++;

        if (wantHist) { histR[r]++; histG[g]++; histB[b]++; }
        if (wantWave) {
          const wx = Math.min(waveCols - 1, Math.floor((x * waveCols) / w));
          wave[(63 - (lum >> 2)) * waveCols + wx]++;
        }
        if (wantParade) {
          const px = Math.min(PARADE_COLS - 1, Math.floor((x * PARADE_COLS) / w));
          paradeR[(63 - (r >> 2)) * PARADE_COLS + px]++;
          paradeG[(63 - (g >> 2)) * PARADE_COLS + px]++;
          paradeB[(63 - (b >> 2)) * PARADE_COLS + px]++;
        }
        if (wantVec) {
          const cb = -0.1146 * r - 0.3854 * g + 0.5 * b;
          const cr = 0.5 * r - 0.4542 * g - 0.0458 * b;
          const vx = Math.min(VEC_SIZE - 1, Math.max(0, Math.round((cb / 255 + 0.5) * (VEC_SIZE - 1))));
          const vy = Math.min(VEC_SIZE - 1, Math.max(0, Math.round((0.5 - cr / 255) * (VEC_SIZE - 1))));
          vectorscope[vy * VEC_SIZE + vx]++;
        }
      }
    }

    return {
      width: w,
      height: h,
      total,
      histR, histG, histB, histY,
      wave, waveCols,
      paradeR, paradeG, paradeB, paradeCols: PARADE_COLS,
      vectorscope, vecSize: VEC_SIZE,
      p1: percentileFromHist(histY, total, 1),
      p99: percentileFromHist(histY, total, 99),
      clipLowPct: Math.round((clipLow / Math.max(1, total)) * 1000) / 10,
      clipHighPct: Math.round((clipHigh / Math.max(1, total)) * 1000) / 10
    };
  }

  function fillBg(px, len) {
    for (let i = 0; i < len; i += 4) {
      px[i] = 9; px[i + 1] = 16; px[i + 2] = 12; px[i + 3] = 255;
    }
  }

  function blendPx(px, w, h, x, y, cr, cg, cb, alpha) {
    const ix = Math.floor(x), iy = Math.floor(y);
    if (ix < 0 || ix >= w || iy < 0 || iy >= h) return;
    const o = (iy * w + ix) * 4;
    const inv = 1 - alpha;
    px[o] = (px[o] * inv + cr * alpha) | 0;
    px[o + 1] = (px[o + 1] * inv + cg * alpha) | 0;
    px[o + 2] = (px[o + 2] * inv + cb * alpha) | 0;
  }

  function renderScopeCanvas(ctx, w, h, data, mode, imgCache) {
    if (!ctx || !data) return;
    const iw = Math.max(1, Math.floor(w));
    const ih = Math.max(1, Math.floor(h));
    const canImageData = typeof ctx.createImageData === 'function' && typeof ctx.putImageData === 'function';

    if (canImageData && (mode === 'waveform' || mode === 'parade' || mode === 'vectorscope')) {
      let img = imgCache && imgCache.img;
      if (!img || img.width !== iw || img.height !== ih) {
        img = ctx.createImageData(iw, ih);
        if (imgCache) imgCache.img = img;
      }
      const px = img.data;
      fillBg(px, px.length);

      if (mode === 'waveform') {
        const cols = data.waveCols;
        const bw = Math.max(1, Math.ceil(iw / cols));
        const bh = Math.max(1, Math.ceil(ih / 64));
        for (let r = 0; r < 64; r++) {
          const y0 = Math.floor((r * ih) / 64);
          for (let c = 0; c < cols; c++) {
            const hits = data.wave[r * cols + c];
            if (!hits) continue;
            const a = Math.min(1, 0.22 + hits / 5);
            const x0 = Math.floor((c * iw) / cols);
            for (let dy = 0; dy < bh; dy++) {
              for (let dx = 0; dx < bw; dx++) blendPx(px, iw, ih, x0 + dx, y0 + dy, 88, 204, 2, a);
            }
          }
        }
        ctx.putImageData(img, 0, 0);
        ctx.strokeStyle = 'rgba(255,255,255,0.12)';
        ctx.lineWidth = 1;
        for (const pct of [0.25, 0.5, 0.75]) {
          const yy = Math.round(ih * pct) + 0.5;
          ctx.beginPath(); ctx.moveTo(0, yy); ctx.lineTo(iw, yy); ctx.stroke();
        }
        return;
      }

      if (mode === 'parade') {
        const bandW = iw / 3;
        const cols = data.paradeCols;
        const bw = Math.max(1, Math.ceil(bandW / cols));
        const bh = Math.max(1, Math.ceil(ih / 64));
        const drawBand = (arr, offset, cr, cg, cb) => {
          for (let r = 0; r < 64; r++) {
            const y0 = Math.floor((r * ih) / 64);
            for (let c = 0; c < cols; c++) {
              const hits = arr[r * cols + c];
              if (!hits) continue;
              const a = Math.min(1, 0.22 + hits / 5);
              const x0 = Math.floor(offset + (c * bandW) / cols);
              for (let dy = 0; dy < bh; dy++) {
                for (let dx = 0; dx < bw; dx++) blendPx(px, iw, ih, x0 + dx, y0 + dy, cr, cg, cb, a);
              }
            }
          }
        };
        drawBand(data.paradeR, 0, 255, 89, 94);
        drawBand(data.paradeG, bandW, 88, 204, 2);
        drawBand(data.paradeB, bandW * 2, 56, 189, 248);
        ctx.putImageData(img, 0, 0);
        ctx.strokeStyle = 'rgba(255,255,255,0.14)';
        ctx.beginPath(); ctx.moveTo(bandW, 0); ctx.lineTo(bandW, ih); ctx.moveTo(bandW * 2, 0); ctx.lineTo(bandW * 2, ih); ctx.stroke();
        return;
      }

      // vectorscope
      const cx = iw / 2, cy = ih / 2;
      const rad = Math.min(iw, ih) * 0.44;
      const s = data.vecSize;
      for (let y = 0; y < s; y++) {
        const py0 = cy + ((y / (s - 1)) - 0.5) * rad * 2;
        for (let x = 0; x < s; x++) {
          const hits = data.vectorscope[y * s + x];
          if (!hits) continue;
          const a = Math.min(1, 0.25 + hits / 4);
          const px0 = cx + ((x / (s - 1)) - 0.5) * rad * 2;
          blendPx(px, iw, ih, px0, py0, 88, 204, 2, a);
          blendPx(px, iw, ih, px0 + 1, py0, 88, 204, 2, a);
          blendPx(px, iw, ih, px0, py0 + 1, 88, 204, 2, a);
          blendPx(px, iw, ih, px0 + 1, py0 + 1, 88, 204, 2, a);
        }
      }
      ctx.putImageData(img, 0, 0);
      ctx.strokeStyle = 'rgba(255,255,255,0.16)';
      ctx.beginPath(); ctx.arc(cx, cy, rad, 0, Math.PI * 2); ctx.stroke();
      ctx.beginPath(); ctx.arc(cx, cy, rad * 0.5, 0, Math.PI * 2); ctx.stroke();
      const skinRad = (123 * Math.PI) / 180;
      ctx.strokeStyle = 'rgba(240,168,90,0.65)';
      ctx.beginPath(); ctx.moveTo(cx, cy); ctx.lineTo(cx + Math.cos(skinRad) * rad, cy - Math.sin(skinRad) * rad); ctx.stroke();
      return;
    }

    // Fallback or histogram
    ctx.fillStyle = '#09100c';
    ctx.fillRect(0, 0, w, h);

    if (mode === 'histogram') {
      let maxVal = 1;
      for (let i = 0; i < 256; i++) {
        if (data.histR[i] > maxVal) maxVal = data.histR[i];
        if (data.histG[i] > maxVal) maxVal = data.histG[i];
        if (data.histB[i] > maxVal) maxVal = data.histB[i];
      }
      const drawHist = (arr, color) => {
        ctx.fillStyle = color;
        ctx.globalAlpha = 0.48;
        ctx.beginPath();
        ctx.moveTo(0, h);
        for (let i = 0; i < 256; i++) {
          ctx.lineTo((i / 255) * w, h - (arr[i] / maxVal) * (h - 6));
        }
        ctx.lineTo(w, h);
        ctx.closePath();
        ctx.fill();
      };
      drawHist(data.histR, '#ff595e');
      drawHist(data.histG, '#58cc02');
      drawHist(data.histB, '#38bdf8');
      ctx.globalAlpha = 1;
    }
  }

  function createScopeController() {
    let scratch = null;
    let scratchCtx = null;
    let lastTick = 0;
    let mode = 'waveform';
    const buffers = createReusableBuffers();
    const imgCache = { img: null };

    function sampleSource(sourceEl, targetCanvas, statsEl, force) {
      if (typeof document === 'undefined' || !sourceEl || !targetCanvas) return null;
      const now = typeof performance !== 'undefined' ? performance.now() : Date.now();
      if (!force && (now - lastTick) < MIN_INTERVAL_MS) return null;
      lastTick = now;

      const srcW = sourceEl.videoWidth || sourceEl.width || 0;
      const srcH = sourceEl.videoHeight || sourceEl.height || 0;
      if (srcW < 2 || srcH < 2) return null;
      const sz = downsampleFrameSize(srcW, srcH, MAX_SCOPE_W, MAX_SCOPE_H);
      if (!scratch) {
        scratch = document.createElement('canvas');
        scratchCtx = scratch.getContext('2d', { willReadFrequently: true });
      }
      if (scratch.width !== sz.width || scratch.height !== sz.height) {
        scratch.width = sz.width;
        scratch.height = sz.height;
      }
      let data;
      try {
        scratchCtx.drawImage(sourceEl, 0, 0, sz.width, sz.height);
        const img = scratchCtx.getImageData(0, 0, sz.width, sz.height);
        data = computeScopesData(img.data, sz.width, sz.height, { mode, buffers });
      } catch (_) {
        return null;
      }
      const ctx = targetCanvas.getContext('2d');
      renderScopeCanvas(ctx, targetCanvas.width, targetCanvas.height, data, mode, imgCache);
      if (statsEl) {
        const warn = (data.clipLowPct > 5 || data.clipHighPct > 5) ? ' ⚠' : '';
        statsEl.textContent = 'p1:' + data.p1 + ' · p99:' + data.p99 + ' · <1%:' + data.clipLowPct + '% · >99%:' + data.clipHighPct + '%' + warn;
      }
      return data;
    }

    function dispose() {
      if (scratch) { try { scratch.width = 0; scratch.height = 0; } catch (_) {} scratch = null; scratchCtx = null; }
      imgCache.img = null;
    }

    return {
      sampleSource,
      setMode: (m) => { mode = ['waveform', 'parade', 'vectorscope', 'histogram'].includes(m) ? m : 'waveform'; },
      getMode: () => mode,
      dispose
    };
  }

  return {
    MAX_SCOPE_W,
    MAX_SCOPE_H,
    MAX_FPS,
    MIN_INTERVAL_MS,
    downsampleFrameSize,
    computeScopesData,
    renderScopeCanvas,
    createScopeController
  };
});
