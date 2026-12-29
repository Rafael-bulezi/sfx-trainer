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
    let sumY = 0;

    for (let y = 0; y < h; y++) {
      const rowBase = y * w * 4;
      for (let x = 0; x < w; x++) {
        const i = rowBase + x * 4;
        const r = rgba[i];
        const g = rgba[i + 1];
        const b = rgba[i + 2];
        const lum = Math.min(255, Math.max(0, Math.round(0.2126 * r + 0.7152 * g + 0.0722 * b)));
        histY[lum]++;
        sumY += lum;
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

    const p1 = percentileFromHist(histY, total, 1);
    const p99 = percentileFromHist(histY, total, 99);
    const meanY = Math.round((sumY / Math.max(1, total)) * 10) / 10;
    const clipLowPct = Math.round((clipLow / Math.max(1, total)) * 1000) / 10;
    const clipHighPct = Math.round((clipHigh / Math.max(1, total)) * 1000) / 10;
    const exposureStatus = (clipLowPct > 5 && clipHighPct > 5)
      ? 'clip-both'
      : (clipHighPct > 5 ? 'clip-high' : (clipLowPct > 5 ? 'crush-low' : (meanY < 48 ? 'dark' : 'ok')));

    return {
      width: w,
      height: h,
      total,
      histR, histG, histB, histY,
      wave, waveCols,
      paradeR, paradeG, paradeB, paradeCols: PARADE_COLS,
      vectorscope, vecSize: VEC_SIZE,
      p1,
      p99,
      meanY,
      clipLowPct,
      clipHighPct,
      exposureStatus
    };
  }

  function fillBg(px, len) {
    for (let i = 0; i < len; i += 4) {
      px[i] = 7; px[i + 1] = 11; px[i + 2] = 14; px[i + 3] = 255;
    }
  }

  function blendPx(px, w, h, x, y, cr, cg, cb, alpha) {
    const ix = x | 0, iy = y | 0;
    if (ix < 0 || ix >= w || iy < 0 || iy >= h) return;
    const o = (iy * w + ix) * 4;
    const inv = 1 - alpha;
    px[o] = Math.min(255, (px[o] * inv + cr * alpha) | 0);
    px[o + 1] = Math.min(255, (px[o + 1] * inv + cg * alpha) | 0);
    px[o + 2] = Math.min(255, (px[o + 2] * inv + cb * alpha) | 0);
  }

  function drawIreGraticule(ctx, iw, ih, showLabels) {
    ctx.save();
    ctx.font = '700 8px ui-monospace, SFMono-Regular, Menlo, monospace';
    ctx.textBaseline = 'middle';
    const marks = [
      { p: 0.08, label: '100', strong: true },
      { p: 0.29, label: '75', strong: false },
      { p: 0.50, label: '50', strong: true },
      { p: 0.71, label: '25', strong: false },
      { p: 0.92, label: '0', strong: true }
    ];
    for (const m of marks) {
      const yy = Math.round(ih * m.p) + 0.5;
      ctx.strokeStyle = m.strong ? 'rgba(148,163,184,0.22)' : 'rgba(148,163,184,0.10)';
      ctx.lineWidth = 1;
      ctx.beginPath(); ctx.moveTo(0, yy); ctx.lineTo(iw, yy); ctx.stroke();
      if (showLabels) {
        ctx.fillStyle = 'rgba(203,213,225,0.62)';
        ctx.fillText(m.label, 3, Math.max(6, Math.min(ih - 6, yy - 5)));
      }
    }
    ctx.restore();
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
        const padT = Math.round(ih * 0.08);
        const usableH = Math.max(1, ih - padT * 2);
        for (let r = 0; r < 64; r++) {
          const y0 = padT + Math.floor((r * usableH) / 64);
          const y1 = Math.max(y0 + 1, padT + Math.floor(((r + 1) * usableH) / 64));
          for (let c = 0; c < cols; c++) {
            const hits = data.wave[r * cols + c];
            if (!hits) continue;
            const norm = Math.min(1, Math.sqrt(hits) / 4.2);
            const a = Math.min(1, 0.24 + norm * 0.76);
            const x0 = Math.floor((c * iw) / cols);
            const x1 = Math.max(x0 + 1, Math.floor(((c + 1) * iw) / cols));
            const hot = r <= 2 || r >= 61;
            const cr = hot ? 255 : Math.round(64 + norm * 90);
            const cg = hot ? 186 : Math.round(196 + norm * 52);
            const cb = hot ? 72 : Math.round(112 + norm * 65);
            for (let yy = y0; yy < y1; yy++) {
              for (let xx = x0; xx < x1; xx++) blendPx(px, iw, ih, xx, yy, cr, cg, cb, a);
            }
          }
        }
        ctx.putImageData(img, 0, 0);
        drawIreGraticule(ctx, iw, ih, iw >= 180);
        return;
      }

      if (mode === 'parade') {
        const bandW = iw / 3;
        const cols = data.paradeCols;
        const padT = Math.round(ih * 0.08);
        const usableH = Math.max(1, ih - padT * 2);
        const drawBand = (arr, offset, cr, cg, cb) => {
          for (let r = 0; r < 64; r++) {
            const y0 = padT + Math.floor((r * usableH) / 64);
            const y1 = Math.max(y0 + 1, padT + Math.floor(((r + 1) * usableH) / 64));
            for (let c = 0; c < cols; c++) {
              const hits = arr[r * cols + c];
              if (!hits) continue;
              const norm = Math.min(1, Math.sqrt(hits) / 4.0);
              const a = Math.min(1, 0.24 + norm * 0.76);
              const x0 = Math.floor(offset + (c * bandW) / cols);
              const x1 = Math.max(x0 + 1, Math.floor(offset + ((c + 1) * bandW) / cols));
              for (let yy = y0; yy < y1; yy++) {
                for (let xx = x0; xx < x1; xx++) blendPx(px, iw, ih, xx, yy, cr, cg, cb, a);
              }
            }
          }
        };
        drawBand(data.paradeR, 0, 255, 92, 96);
        drawBand(data.paradeG, bandW, 88, 224, 62);
        drawBand(data.paradeB, bandW * 2, 56, 189, 255);
        ctx.putImageData(img, 0, 0);
        drawIreGraticule(ctx, iw, ih, false);
        ctx.strokeStyle = 'rgba(255,255,255,0.16)';
        ctx.beginPath();
        ctx.moveTo(Math.round(bandW) + 0.5, 0); ctx.lineTo(Math.round(bandW) + 0.5, ih);
        ctx.moveTo(Math.round(bandW * 2) + 0.5, 0); ctx.lineTo(Math.round(bandW * 2) + 0.5, ih);
        ctx.stroke();
        ctx.fillStyle = 'rgba(255,120,120,0.85)'; ctx.font = '800 8px ui-monospace, monospace'; ctx.fillText('R', 5, 10);
        ctx.fillStyle = 'rgba(120,235,96,0.85)'; ctx.fillText('G', Math.round(bandW) + 5, 10);
        ctx.fillStyle = 'rgba(110,210,255,0.85)'; ctx.fillText('B', Math.round(bandW * 2) + 5, 10);
        return;
      }

      // vectorscope
      const cx = iw / 2, cy = ih / 2;
      const rad = Math.min(iw, ih) * 0.43;
      const s = data.vecSize;
      for (let y = 0; y < s; y++) {
        const py0 = cy + ((y / (s - 1)) - 0.5) * rad * 2;
        for (let x = 0; x < s; x++) {
          const hits = data.vectorscope[y * s + x];
          if (!hits) continue;
          const norm = Math.min(1, Math.sqrt(hits) / 3.6);
          const a = Math.min(1, 0.28 + norm * 0.72);
          const px0 = cx + ((x / (s - 1)) - 0.5) * rad * 2;
          blendPx(px, iw, ih, px0, py0, Math.round(80 + norm * 110), Math.round(215 + norm * 35), Math.round(115 + norm * 80), a);
          if (hits >= 3) blendPx(px, iw, ih, px0 + 1, py0, 140, 240, 160, a * 0.55);
        }
      }
      ctx.putImageData(img, 0, 0);
      ctx.strokeStyle = 'rgba(148,163,184,0.22)';
      ctx.lineWidth = 1;
      ctx.beginPath(); ctx.arc(cx, cy, rad, 0, Math.PI * 2); ctx.stroke();
      ctx.beginPath(); ctx.arc(cx, cy, rad * 0.5, 0, Math.PI * 2); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(cx - rad, cy); ctx.lineTo(cx + rad, cy); ctx.moveTo(cx, cy - rad); ctx.lineTo(cx, cy + rad); ctx.stroke();
      const skinRad = (123 * Math.PI) / 180;
      ctx.strokeStyle = 'rgba(245,176,92,0.82)';
      ctx.setLineDash([3, 3]);
      ctx.beginPath(); ctx.moveTo(cx, cy); ctx.lineTo(cx + Math.cos(skinRad) * rad, cy - Math.sin(skinRad) * rad); ctx.stroke();
      ctx.setLineDash([]);
      const targets = [
        { lbl: 'R', ang: 103, col: '#ff6b6b' }, { lbl: 'Mg', ang: 61, col: '#e879f9' },
        { lbl: 'B', ang: 347, col: '#60a5fa' }, { lbl: 'Cy', ang: 283, col: '#22d3ee' },
        { lbl: 'G', ang: 241, col: '#4ade80' }, { lbl: 'Yl', ang: 167, col: '#facc15' }
      ];
      ctx.font = '800 7.5px ui-monospace, monospace';
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      for (const tg of targets) {
        const tr = (tg.ang * Math.PI) / 180;
        const tx = cx + Math.cos(tr) * (rad * 0.84);
        const ty = cy - Math.sin(tr) * (rad * 0.84);
        ctx.fillStyle = tg.col;
        ctx.fillText(tg.lbl, tx, ty);
      }
      ctx.textAlign = 'left';
      return;
    }

    // Fallback or histogram
    ctx.fillStyle = '#070b0e';
    ctx.fillRect(0, 0, w, h);

    if (mode === 'histogram') {
      ctx.strokeStyle = 'rgba(148,163,184,0.14)';
      ctx.lineWidth = 1;
      for (const pct of [0.25, 0.5, 0.75]) {
        const xx = Math.round(w * pct) + 0.5;
        ctx.beginPath(); ctx.moveTo(xx, 0); ctx.lineTo(xx, h); ctx.stroke();
      }
      let maxVal = 1;
      for (let i = 0; i < 256; i++) {
        if (data.histR[i] > maxVal) maxVal = data.histR[i];
        if (data.histG[i] > maxVal) maxVal = data.histG[i];
        if (data.histB[i] > maxVal) maxVal = data.histB[i];
      }
      const drawHist = (arr, color, stroke) => {
        ctx.fillStyle = color;
        ctx.globalAlpha = 0.34;
        ctx.beginPath();
        ctx.moveTo(0, h);
        for (let i = 0; i < 256; i++) {
          ctx.lineTo((i / 255) * w, h - (arr[i] / maxVal) * (h - 8));
        }
        ctx.lineTo(w, h);
        ctx.closePath();
        ctx.fill();
        ctx.globalAlpha = 0.9;
        ctx.strokeStyle = stroke;
        ctx.lineWidth = 1.1;
        ctx.beginPath();
        for (let i = 0; i < 256; i++) {
          const xx = (i / 255) * w;
          const yy = h - (arr[i] / maxVal) * (h - 8);
          if (i === 0) ctx.moveTo(xx, yy); else ctx.lineTo(xx, yy);
        }
        ctx.stroke();
      };
      drawHist(data.histR, '#ff595e', '#ff878b');
      drawHist(data.histG, '#58cc02', '#8ce947');
      drawHist(data.histB, '#38bdf8', '#7dd3fc');
      ctx.globalAlpha = 1;
      // Clipping markers on edges
      if (data.clipLowPct > 1) { ctx.fillStyle = 'rgba(245,158,11,0.75)'; ctx.fillRect(0, 0, 3, h); }
      if (data.clipHighPct > 1) { ctx.fillStyle = 'rgba(239,68,68,0.85)'; ctx.fillRect(w - 3, 0, 3, h); }
    }
  }

  function formatScopeStatsHtml(data) {
    if (!data) return '<span class="ed-sc-chip">P1 <b>—</b></span><span class="ed-sc-chip">P99 <b>—</b></span><span class="ed-sc-chip">LO <b>0%</b></span><span class="ed-sc-chip">HI <b>0%</b></span>';
    const loCls = data.clipLowPct > 5 ? ' is-warn' : '';
    const hiCls = data.clipHighPct > 5 ? ' is-bad' : '';
    return (
      '<span class="ed-sc-chip">P1 <b>' + data.p1 + '</b></span>' +
      '<span class="ed-sc-chip">P99 <b>' + data.p99 + '</b></span>' +
      '<span class="ed-sc-chip' + loCls + '">LO <b>' + data.clipLowPct + '%</b></span>' +
      '<span class="ed-sc-chip' + hiCls + '">HI <b>' + data.clipHighPct + '%</b></span>'
    );
  }

  function createScopeController() {
    let scratch = null;
    let scratchCtx = null;
    let lastTick = 0;
    let mode = 'waveform';
    let lastTelemetry = null;
    const buffers = createReusableBuffers();
    const imgCache = { img: null };

    function sampleSource(sourceEl, targetCanvas, statsEl, force, badgeEl) {
      if (typeof document === 'undefined' || !sourceEl || !targetCanvas) return null;
      const now = typeof performance !== 'undefined' ? performance.now() : Date.now();
      if (!force && (now - lastTick) < MIN_INTERVAL_MS) return null;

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
        scratchCtx.clearRect(0, 0, sz.width, sz.height);
        scratchCtx.drawImage(sourceEl, 0, 0, sz.width, sz.height);
        const img = scratchCtx.getImageData(0, 0, sz.width, sz.height);
        data = computeScopesData(img.data, sz.width, sz.height, { mode, buffers });
      } catch (_) {
        lastTelemetry = null;
        if (statsEl) statsEl.innerHTML = formatScopeStatsHtml(null);
        if (badgeEl) { badgeEl.textContent = 'NO READ'; badgeEl.dataset.state = 'idle'; }
        const errCtx = targetCanvas.getContext('2d');
        if (errCtx) { errCtx.fillStyle = '#070b0e'; errCtx.fillRect(0, 0, targetCanvas.width, targetCanvas.height); }
        return null;
      }
      lastTick = now;

      // Size backing store to match container CSS width/height so scope lines stay sharp
      const rect = typeof targetCanvas.getBoundingClientRect === 'function' ? targetCanvas.getBoundingClientRect() : null;
      const cssW = rect && rect.width > 40 ? Math.min(520, Math.round(rect.width)) : 280;
      const cssH = rect && rect.height > 40 ? Math.min(240, Math.round(rect.height)) : 124;
      if (targetCanvas.width !== cssW || targetCanvas.height !== cssH) {
        targetCanvas.width = cssW;
        targetCanvas.height = cssH;
        imgCache.img = null;
      }
      const ctx = targetCanvas.getContext('2d');
      renderScopeCanvas(ctx, targetCanvas.width, targetCanvas.height, data, mode, imgCache);

      if (statsEl) statsEl.innerHTML = formatScopeStatsHtml(data);
      const statusLabelMap = {
        ok: 'OK',
        'clip-high': 'CLIP HI',
        'crush-low': 'CRUSH LO',
        'clip-both': 'CLIP',
        dark: 'DARK'
      };
      if (badgeEl) {
        badgeEl.textContent = statusLabelMap[data.exposureStatus] || 'OK';
        badgeEl.dataset.state = data.exposureStatus;
      }
      lastTelemetry = {
        mode,
        p1: data.p1,
        p99: data.p99,
        meanY: data.meanY,
        clipLowPct: data.clipLowPct,
        clipHighPct: data.clipHighPct,
        status: data.exposureStatus,
        ts: Date.now()
      };
      return data;
    }

    function dispose() {
      if (scratch) { try { scratch.width = 0; scratch.height = 0; } catch (_) {} scratch = null; scratchCtx = null; }
      imgCache.img = null;
      lastTelemetry = null;
      lastTick = 0;
    }

    return {
      sampleSource,
      setMode: (m) => { mode = ['waveform', 'parade', 'vectorscope', 'histogram'].includes(m) ? m : 'waveform'; },
      getMode: () => mode,
      getLastTelemetry: () => (lastTelemetry ? Object.assign({}, lastTelemetry) : null),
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
    formatScopeStatsHtml,
    createScopeController
  };
});
