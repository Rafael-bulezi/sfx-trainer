/**
 * SOUNDFIT Downsampled Real-Time Video Scopes (<= 160x284, <= 12 fps)
 * Pure UMD module (zero external deps, Node unit-testable + browser 2D canvas).
 * Computes Luma Waveform, RGB Parade, Vectorscope (123° skin-tone indicator line),
 * and Histogram + p1/p99 clipping telemetry matching pipeline/lib_print_grade.py.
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

  /**
   * Compute Luma Waveform, RGB Parade, Vectorscope (128x128), and Histogram + p1/p99.
   */
  function computeScopesData(rgba, width, height) {
    const w = Math.max(1, Math.floor(width));
    const h = Math.max(1, Math.floor(height));
    const total = w * h;
    const histR = new Uint32Array(256);
    const histG = new Uint32Array(256);
    const histB = new Uint32Array(256);
    const histY = new Uint32Array(256);
    const waveCols = Math.min(160, w);
    const wave = new Uint16Array(waveCols * 64); // 64 vertical IRE buckets
    const paradeCols = 36;
    const paradeR = new Uint16Array(paradeCols * 64);
    const paradeG = new Uint16Array(paradeCols * 64);
    const paradeB = new Uint16Array(paradeCols * 64);
    const vecSize = 96;
    const vectorscope = new Uint16Array(vecSize * vecSize);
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
        histR[r]++; histG[g]++; histB[b]++; histY[lum]++;
        if (lum <= 2) clipLow++;
        if (lum >= 253) clipHigh++;

        const wx = Math.min(waveCols - 1, Math.floor((x * waveCols) / w));
        const wy = 63 - (lum >> 2);
        wave[wy * waveCols + wx]++;

        const px = Math.min(paradeCols - 1, Math.floor((x * paradeCols) / w));
        paradeR[(63 - (r >> 2)) * paradeCols + px]++;
        paradeG[(63 - (g >> 2)) * paradeCols + px]++;
        paradeB[(63 - (b >> 2)) * paradeCols + px]++;

        // Rec.709 Cb, Cr (-0.5..0.5)
        const cb = -0.1146 * r - 0.3854 * g + 0.5 * b;
        const cr = 0.5 * r - 0.4542 * g - 0.0458 * b;
        const vx = Math.min(vecSize - 1, Math.max(0, Math.round((cb / 255 + 0.5) * (vecSize - 1))));
        const vy = Math.min(vecSize - 1, Math.max(0, Math.round((0.5 - cr / 255) * (vecSize - 1))));
        vectorscope[vy * vecSize + vx]++;
      }
    }

    return {
      width: w,
      height: h,
      total,
      histR, histG, histB, histY,
      wave, waveCols,
      paradeR, paradeG, paradeB, paradeCols,
      vectorscope, vecSize,
      p1: percentileFromHist(histY, total, 1),
      p99: percentileFromHist(histY, total, 99),
      clipLowPct: Math.round((clipLow / Math.max(1, total)) * 1000) / 10,
      clipHighPct: Math.round((clipHigh / Math.max(1, total)) * 1000) / 10
    };
  }

  function renderScopeCanvas(ctx, w, h, data, mode) {
    if (!ctx || !data) return;
    ctx.fillStyle = '#09100c';
    ctx.fillRect(0, 0, w, h);

    if (mode === 'waveform') {
      ctx.strokeStyle = 'rgba(255,255,255,0.12)';
      ctx.lineWidth = 1;
      for (const pct of [0.25, 0.5, 0.75]) {
        const yy = Math.round(h * pct) + 0.5;
        ctx.beginPath(); ctx.moveTo(0, yy); ctx.lineTo(w, yy); ctx.stroke();
      }
      ctx.fillStyle = '#58CC02';
      const cols = data.waveCols;
      for (let r = 0; r < 64; r++) {
        for (let c = 0; c < cols; c++) {
          const hits = data.wave[r * cols + c];
          if (!hits) continue;
          const a = Math.min(1, 0.22 + hits / 5);
          ctx.globalAlpha = a;
          ctx.fillRect((c * w) / cols, (r * h) / 64, Math.max(1, w / cols), Math.max(1, h / 64));
        }
      }
      ctx.globalAlpha = 1;
      return;
    }

    if (mode === 'parade') {
      const bandW = w / 3;
      const drawBand = (arr, offset, color) => {
        ctx.fillStyle = color;
        const cols = data.paradeCols;
        for (let r = 0; r < 64; r++) {
          for (let c = 0; c < cols; c++) {
            const hits = arr[r * cols + c];
            if (!hits) continue;
            ctx.globalAlpha = Math.min(1, 0.22 + hits / 5);
            ctx.fillRect(offset + (c * bandW) / cols, (r * h) / 64, Math.max(1, bandW / cols), Math.max(1, h / 64));
          }
        }
      };
      drawBand(data.paradeR, 0, '#ff595e');
      drawBand(data.paradeG, bandW, '#58cc02');
      drawBand(data.paradeB, bandW * 2, '#38bdf8');
      ctx.globalAlpha = 1;
      ctx.strokeStyle = 'rgba(255,255,255,0.14)';
      ctx.beginPath(); ctx.moveTo(bandW, 0); ctx.lineTo(bandW, h); ctx.moveTo(bandW * 2, 0); ctx.lineTo(bandW * 2, h); ctx.stroke();
      return;
    }

    if (mode === 'vectorscope') {
      const cx = w / 2, cy = h / 2;
      const rad = Math.min(w, h) * 0.44;
      ctx.strokeStyle = 'rgba(255,255,255,0.16)';
      ctx.beginPath(); ctx.arc(cx, cy, rad, 0, Math.PI * 2); ctx.stroke();
      ctx.beginPath(); ctx.arc(cx, cy, rad * 0.5, 0, Math.PI * 2); ctx.stroke();
      // 123° Skin-tone indicator line (measured counter-clockwise from +Cb axis)
      const skinRad = (123 * Math.PI) / 180;
      ctx.strokeStyle = 'rgba(240,168,90,0.65)';
      ctx.beginPath(); ctx.moveTo(cx, cy); ctx.lineTo(cx + Math.cos(skinRad) * rad, cy - Math.sin(skinRad) * rad); ctx.stroke();
      const s = data.vecSize;
      ctx.fillStyle = '#58CC02';
      for (let y = 0; y < s; y++) {
        for (let x = 0; x < s; x++) {
          const hits = data.vectorscope[y * s + x];
          if (!hits) continue;
          ctx.globalAlpha = Math.min(1, 0.25 + hits / 4);
          ctx.fillRect(cx + ((x / (s - 1)) - 0.5) * rad * 2, cy + ((y / (s - 1)) - 0.5) * rad * 2, 2, 2);
        }
      }
      ctx.globalAlpha = 1;
      return;
    }

    // histogram
    const maxVal = Math.max(1, ...data.histR, ...data.histG, ...data.histB);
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

  function createScopeController() {
    let scratch = null;
    let scratchCtx = null;
    let lastTick = 0;
    let mode = 'waveform';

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
        data = computeScopesData(img.data, sz.width, sz.height);
      } catch (_) {
        return null;
      }
      const ctx = targetCanvas.getContext('2d');
      renderScopeCanvas(ctx, targetCanvas.width, targetCanvas.height, data, mode);
      if (statsEl) {
        const warn = (data.clipLowPct > 5 || data.clipHighPct > 5) ? ' ⚠' : '';
        statsEl.textContent = 'p1:' + data.p1 + ' · p99:' + data.p99 + ' · <1%:' + data.clipLowPct + '% · >99%:' + data.clipHighPct + '%' + warn;
      }
      return data;
    }

    return {
      sampleSource,
      setMode: (m) => { mode = ['waveform', 'parade', 'vectorscope', 'histogram'].includes(m) ? m : 'waveform'; },
      getMode: () => mode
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
