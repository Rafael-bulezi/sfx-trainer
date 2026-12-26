// Superlight browser-side short-video motion/beat decoder and manifest normalizer.
// Measures real pixel deltas across frames (zero external dependencies) or imports companion JSON manifests.
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.SFX_VIDEO_STAGE = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  const VIDEO_EXT = /\.(mp4|webm|mov|m4v|ogv)$/i;

  function isVideoFile(name) {
    return VIDEO_EXT.test(String(name || ''));
  }

  function classifyMotion(areaFrac, bbox) {
    if (areaFrac >= 0.78) return { motionType: 'impact', tag: 'Major cut / impact' };
    if (areaFrac >= 0.52) return { motionType: 'element-pass', tag: 'Scene cut / transition' };
    if (areaFrac >= 0.20) return { motionType: 'stack-in', tag: 'Card / graphic entrance' };
    if (Array.isArray(bbox) && bbox.length === 4) {
      const bw = Math.max(0.01, Number(bbox[2]) - Number(bbox[0]));
      const bh = Math.max(0.01, Number(bbox[3]) - Number(bbox[1]));
      if (bw / bh >= 1.75 && areaFrac >= 0.03) {
        return { motionType: 'type-rise', tag: 'Text / lower-third' };
      }
    }
    return { motionType: 'pop-in', tag: 'Overlay pop' };
  }

  function medianOf(nums) {
    if (!nums.length) return 0;
    const s = nums.slice().sort((a, b) => a - b);
    const mid = Math.floor(s.length / 2);
    return s.length % 2 ? s[mid] : (s[mid - 1] + s[mid]) / 2;
  }

  function localBaseline(arr, idx, halfWin) {
    const start = Math.max(0, idx - halfWin);
    const end = Math.min(arr.length - 1, idx + halfWin);
    const win = [];
    for (let k = start; k <= end; k++) {
      if (k !== idx) win.push(arr[k]);
    }
    if (!win.length) win.push(arr[idx]);
    const med = medianOf(win);
    const devs = win.map(v => Math.abs(v - med));
    const madScale = Math.max(1.0, medianOf(devs) * 1.4826);
    return { med, scale: madScale };
  }

  function extractTightComponent(diffMap, edgeGainMap, prevDiffMap, w, h) {
    const total = w * h;
    const bin = new Uint8Array(total);
    let activeCount = 0;
    for (let p = 0; p < total; p++) {
      const d = diffMap[p];
      const eg = edgeGainMap ? edgeGainMap[p] : 0;
      const dp = prevDiffMap ? prevDiffMap[p] : 0;
      if (d > 30 && (eg > 12 || d > dp * 1.65 + 10)) {
        bin[p] = 1;
        activeCount++;
      }
    }
    if (activeCount < 4) {
      for (let p = 0; p < total; p++) {
        if (diffMap[p] > 22) { bin[p] = 1; activeCount++; }
      }
    }
    if (!activeCount) return null;

    const vis = new Uint8Array(total);
    const comps = [];
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const p = y * w + x;
        if (!bin[p] || vis[p]) continue;
        const q = [p];
        vis[p] = 1;
        let minX = x, maxX = x, minY = y, maxY = y;
        let sumDiff = 0, sumEdge = 0, cnt = 0;
        const pts = [];
        for (let qi = 0; qi < q.length; qi++) {
          const cur = q[qi];
          const cx = cur % w;
          const cy = (cur / w) | 0;
          cnt++;
          sumDiff += diffMap[cur];
          sumEdge += edgeGainMap ? Math.max(0, edgeGainMap[cur]) : 0;
          pts.push(cur);
          if (cx < minX) minX = cx;
          if (cx > maxX) maxX = cx;
          if (cy < minY) minY = cy;
          if (cy > maxY) maxY = cy;
          for (let dy = -1; dy <= 1; dy++) {
            const ny = cy + dy;
            if (ny < 0 || ny >= h) continue;
            for (let dx = -2; dx <= 2; dx++) {
              const nx = cx + dx;
              if (nx < 0 || nx >= w) continue;
              const np = ny * w + nx;
              if (bin[np] && !vis[np]) {
                vis[np] = 1;
                q.push(np);
              }
            }
          }
        }
        const bw = (maxX - minX + 1) / w;
        const bh = (maxY - minY + 1) / h;
        const boxPx = Math.max(1, (maxX - minX + 1) * (maxY - minY + 1));
        const edgeRatio = sumDiff > 0 ? sumEdge / sumDiff : 0;
        // Prefer newly-introduced crisp graphics/text edges over broad smooth body motion
        const score = (sumEdge * 2.4 + sumDiff * 0.35) * (0.65 + Math.min(1.6, edgeRatio));
        comps.push({
          cnt,
          score,
          sumDiff,
          sumEdge,
          x0: minX / w,
          y0: minY / h,
          x1: (maxX + 1) / w,
          y1: (maxY + 1) / h,
          midY: (minY + maxY + 1) / (2 * h),
          bw,
          bh,
          fill: cnt / boxPx,
          pts
        });
      }
    }
    const solid = comps.filter(c => c.cnt >= 5);
    const pool = solid.length ? solid : comps;
    if (!pool.length) return null;
    pool.sort((a, b) => b.score - a.score || b.cnt - a.cnt);
    const best = pool[0];

    // Merge only horizontally aligned text/icon parts on the same visual row (avoid pulling distant face/body blobs)
    const maxRowHeight = Math.max(0.11, best.bh * 1.9);
    const lineParts = pool.filter(cp => {
      if (cp === best) return true;
      if (cp.bh > maxRowHeight || cp.y1 - cp.y0 > 0.22) return false;
      if (Math.abs(cp.midY - best.midY) > 0.055) return false;
      const horizGap = Math.max(0, cp.x0 - best.x1, best.x0 - cp.x1);
      return horizGap <= 0.14 && cp.score >= best.score * 0.12;
    });

    let tx0 = 1, ty0 = 1, tx1 = 0, ty1 = 0;
    let totalCnt = 0;
    const allPts = [];
    lineParts.forEach(part => {
      if (part.x0 < tx0) tx0 = part.x0;
      if (part.y0 < ty0) ty0 = part.y0;
      if (part.x1 > tx1) tx1 = part.x1;
      if (part.y1 > ty1) ty1 = part.y1;
      totalCnt += part.cnt;
      for (let i = 0; i < part.pts.length; i++) allPts.push(part.pts[i]);
    });

    const boxW = Math.max(0.01, tx1 - tx0);
    const boxH = Math.max(0.01, ty1 - ty0);
    const fillRatio = totalCnt / Math.max(1, (boxW * w) * (boxH * h));
    let shapeNorm = null;
    if (boxW > 0.22 && boxH > 0.22 && fillRatio < 0.42 && allPts.length >= 18) {
      // Sparse diagonal/curved element (like a connector arrow/arc): extract a curve centerline tube
      const slices = 7;
      const curvePts = [];
      for (let s = 0; s < slices; s++) {
        const sy0 = ty0 + (boxH * s) / slices;
        const sy1 = ty0 + (boxH * (s + 1)) / slices;
        let sx = 0, sy = 0, sc = 0;
        for (let k = 0; k < allPts.length; k++) {
          const idx = allPts[k];
          const px = ((idx % w) + 0.5) / w;
          const py = (((idx / w) | 0) + 0.5) / h;
          if (py >= sy0 && py <= sy1) { sx += px; sy += py; sc++; }
        }
        if (sc > 0) curvePts.push([Number((sx / sc).toFixed(4)), Number((sy / sc).toFixed(4))]);
      }
      if (curvePts.length >= 4) {
        const dxSpan = Math.abs(curvePts[curvePts.length - 1][0] - curvePts[0][0]);
        const dySpan = Math.abs(curvePts[curvePts.length - 1][1] - curvePts[0][1]);
        if (dxSpan >= 0.18 && dySpan >= 0.18) {
          shapeNorm = { kind: 'tube', radiusFrac: 0.024, points: curvePts };
        }
      }
    }

    return {
      bbox: [tx0, ty0, tx1, ty1],
      areaFrac: totalCnt / total,
      edgeScore: best.sumEdge,
      shapeNorm
    };
  }

  function detectEventsFromFrameStats(frames, durationSec, width, height) {
    const W = Math.max(1, Math.round(Number(width) || 1080));
    const H = Math.max(1, Math.round(Number(height) || 1920));
    const dur = Math.max(0.1, Number(durationSec) || 1);
    const list = Array.isArray(frames) ? frames : [];

    if (!list.length) {
      return [{
        id: 'beat-1',
        t: 0,
        settle: Math.min(dur, 0.35),
        label: 'Clip start',
        motionType: 'element-pass',
        zone: [Math.round(W * 0.12), Math.round(H * 0.12), Math.round(W * 0.88), Math.round(H * 0.88)],
        note: 'Start of imported video clip (add beats at any frame with + Beat).'
      }];
    }

    const mads = list.map(f => Number(f.mad) || 0);
    const hasLocal = list.some(f => Number.isFinite(Number(f.localPeak)));
    const localPeaks = list.map(f => (f.localPeak != null ? Number(f.localPeak) || 0 : Number(f.mad) || 0));

    const candidates = [];
    for (let i = 0; i < list.length; i++) {
      const cur = list[i];
      const curMad = mads[i];
      const prevMad = i > 0 ? mads[i - 1] : 0;
      const nextMad = i + 1 < list.length ? mads[i + 1] : 0;
      const gb = localBaseline(mads, i, 8);
      const isGlobalPeak = curMad >= Math.max(6.0, gb.med + 2.2 * gb.scale) && curMad >= prevMad && curMad >= nextMad;

      const curLP = localPeaks[i];
      const prevLP = i > 0 ? localPeaks[i - 1] : 0;
      const nextLP = i + 1 < list.length ? localPeaks[i + 1] : 0;
      const lb = localBaseline(localPeaks, i, 8);
      const areaFrac = Number(cur.areaFrac) || 0;
      const isLocalPeak = hasLocal && areaFrac < 0.52 && curLP >= Math.max(9.0, lb.med + 2.0 * lb.scale) && curLP >= prevLP && curLP >= nextLP;

      if (isGlobalPeak || isLocalPeak) {
        const useTight = areaFrac < 0.52 && Array.isArray(cur.tightBbox);
        const useLocal = !useTight && (!isGlobalPeak || (cur.localBbox && areaFrac < 0.52));
        const effBbox = useTight
          ? cur.tightBbox
          : ((useLocal && Array.isArray(cur.localBbox)) ? cur.localBbox : cur.bbox);
        const effArea = useTight && cur.tightAreaFrac != null
          ? Number(cur.tightAreaFrac)
          : ((useLocal && cur.localAreaFrac != null) ? Number(cur.localAreaFrac) : areaFrac);
        const strength = isGlobalPeak ? curMad : curLP;
        const prom = isGlobalPeak ? (curMad - gb.med) / gb.scale : (curLP - lb.med) / lb.scale;
        candidates.push({
          idx: i,
          t: Number(cur.t) || 0,
          mad: curMad,
          strength,
          prom,
          areaFrac: effArea,
          bbox: effBbox,
          hasTight: useTight,
          shapeNorm: useTight ? (cur.tightShape || null) : null,
          kind: isGlobalPeak && effArea >= 0.52 ? 'cut' : 'overlay'
        });
      }
    }

    // Enforce >= 0.32s refractory spacing and scale cap with video length
    const maxBeats = Math.min(60, Math.max(12, Math.round(dur * 1.1)));
    const selected = [];
    candidates.sort((a, b) => b.prom - a.prom || b.strength - a.strength);
    for (const cand of candidates) {
      if (selected.some(s => Math.abs(s.t - cand.t) < 0.32)) continue;
      selected.push(cand);
      if (selected.length >= maxBeats) break;
    }
    selected.sort((a, b) => a.t - b.t);

    if (!selected.length) {
      return [{
        id: 'beat-1',
        t: 0,
        settle: Math.min(dur, 0.35),
        label: 'Clip start',
        motionType: 'pop-in',
        zone: [Math.round(W * 0.12), Math.round(H * 0.12), Math.round(W * 0.88), Math.round(H * 0.88)],
        note: 'Measured low pixel delta across frames; add custom beats with + Beat.'
      }];
    }

    return selected.map((pk, idx) => {
      const snappedT = Math.max(0, Math.min(dur, Math.round(pk.t * 30) / 30));
      const baseAt = localBaseline(mads, pk.idx, 8);
      const settleFloor = Math.max(2.5, baseAt.med + 0.5 * baseAt.scale);
      let settleT = Math.min(dur, snappedT + 0.35);
      for (let j = pk.idx + 1; j < list.length; j++) {
        if ((Number(list[j].t) || 0) - snappedT >= 0.12 && mads[j] <= settleFloor) {
          settleT = Math.min(dur, Math.round((Number(list[j].t) || settleT) * 30) / 30);
          break;
        }
      }

      const b = Array.isArray(pk.bbox) && pk.bbox.length === 4 ? pk.bbox : [0.15, 0.25, 0.85, 0.75];
      const pad = pk.hasTight ? 0.012 : 0.04;
      const nx0 = Math.max(0.01, Math.min(0.95, Number(b[0]) - pad));
      const ny0 = Math.max(0.01, Math.min(0.95, Number(b[1]) - pad));
      const nx1 = Math.max(nx0 + 0.04, Math.min(0.99, Number(b[2]) + pad));
      const ny1 = Math.max(ny0 + 0.04, Math.min(0.99, Number(b[3]) + pad));

      const cls = classifyMotion(pk.areaFrac, [nx0, ny0, nx1, ny1]);
      const evObj = {
        id: 'beat-' + (idx + 1),
        t: Number(snappedT.toFixed(3)),
        settle: Number(settleT.toFixed(3)),
        label: cls.tag + ' #' + (idx + 1),
        motionType: cls.motionType,
        zone: [Math.round(nx0 * W), Math.round(ny0 * H), Math.round(nx1 * W), Math.round(ny1 * H)],
        measuredDelta: Number(pk.strength.toFixed(2)),
        note: 'Decoded ' + (pk.kind === 'cut' ? 'scene change' : 'localized element') + ' (' + pk.strength.toFixed(1) + ' MAD, ' + Math.round(pk.areaFrac * 100) + '% area).'
      };
      if (pk.shapeNorm && pk.shapeNorm.kind === 'tube' && Array.isArray(pk.shapeNorm.points)) {
        evObj.shape = {
          kind: 'tube',
          radius: Math.max(18, Math.round((pk.shapeNorm.radiusFrac || 0.024) * W)),
          points: pk.shapeNorm.points.map(pt => [Math.round(pt[0] * W), Math.round(pt[1] * H)])
        };
      }
      return evObj;
    });
  }

  function normalizeStageManifest(rawJson, meta) {
    const W = (meta && meta.width) || 1080;
    const H = (meta && meta.height) || 1920;
    const dur = (meta && meta.durationSec) || 7.0;
    const label = (meta && meta.label) || 'Imported video';
    const id = (meta && meta.id) || ('vid-' + Date.now().toString(36));

    // Support R6 sfx_cues_r6.json array/object cues[] format OR catalog stage object with events[]
    let events = [];
    const cueList = Array.isArray(rawJson) ? rawJson : (rawJson && Array.isArray(rawJson.cues) ? rawJson.cues : null);
    if (cueList) {
      events = cueList
        .filter(c => c && (typeof c.at === 'number' || typeof c.t === 'number'))
        .map((c, idx) => {
          const at = typeof c.at === 'number' ? c.at : c.t;
          return {
            id: c.id || ('cue-' + (c.idx != null ? c.idx : idx + 1)),
            t: Number(at),
            settle: Number((c.end_s != null ? c.end_s : at + 0.25).toFixed(3)),
            label: c.anchor || c.label || c.material || ('Cue #' + (idx + 1)),
            motionType: c.role === 'whoosh' || c.role === 'riser' ? 'element-pass' : (c.role === 'hit' ? 'stack-in' : (c.motionType === 'camera-push' ? 'element-pass' : (c.motionType || 'pop-in'))),
            zone: Array.isArray(c.zone) && c.zone.length === 4 ? c.zone : [Math.round(W * 0.15), Math.round(H * 0.25), Math.round(W * 0.85), Math.round(H * 0.75)],
            note: c.note || ((c.material ? c.material + ' ' : '') + (c.gain_db != null ? '(' + c.gain_db + ' dB)' : ''))
          };
        });
    } else if (rawJson && Array.isArray(rawJson.events)) {
      events = rawJson.events.map((ev, idx) => ({
        id: ev.id || ('ev-' + (idx + 1)),
        t: Number(ev.t) || 0,
        settle: typeof ev.settle === 'number' ? ev.settle : Number(((Number(ev.t) || 0) + 0.25).toFixed(3)),
        label: ev.label || ('Element #' + (idx + 1)),
        motionType: ev.motionType === 'camera-push' ? 'element-pass' : (ev.motionType || 'pop-in'),
        zone: Array.isArray(ev.zone) && ev.zone.length === 4 ? ev.zone : [Math.round(W * 0.15), Math.round(H * 0.25), Math.round(W * 0.85), Math.round(H * 0.75)],
        note: ev.note || ''
      }));
    }

    return {
      id: (rawJson && !Array.isArray(rawJson) && rawJson.id) || id,
      label: (rawJson && !Array.isArray(rawJson) && rawJson.label) || label,
      durationSec: (rawJson && !Array.isArray(rawJson) && Number(rawJson.durationSec)) || dur,
      fps: (rawJson && !Array.isArray(rawJson) && Number(rawJson.fps)) || 30,
      width: (rawJson && !Array.isArray(rawJson) && Number(rawJson.width)) || W,
      height: (rawJson && !Array.isArray(rawJson) && Number(rawJson.height)) || H,
      video: (meta && meta.videoUrl) || '',
      poster: (meta && meta.poster) || '',
      ref: 'custom-stage://' + id,
      source: 'Imported short video: ' + label,
      isCustomStage: true,
      events
    };
  }

  function findSettledSplitPoints(frames, durationSec, opts) {
    const dur = Math.max(0.2, Number(durationSec) || 7);
    const minChunk = (opts && Number(opts.minSec)) || 7.0;
    const maxChunk = (opts && Number(opts.maxSec)) || 12.0;
    const targetChunk = (opts && Number(opts.targetSec)) || 9.5;
    if (dur <= maxChunk + 0.5) return [];

    const list = Array.isArray(frames) ? frames : [];
    const cuts = [];
    let cursor = 0;

    while (dur - cursor > maxChunk + 0.5) {
      const winStart = cursor + minChunk;
      const winEnd = Math.min(dur - 2.0, cursor + maxChunk);
      if (winEnd <= winStart) break;
      const target = cursor + targetChunk;
      let bestT = null;
      let bestScore = Infinity;

      for (let i = 0; i < list.length; i++) {
        const f = list[i];
        const t = Number(f.t) || 0;
        if (t < winStart || t > winEnd) continue;
        // Prefer settled moments where frame delta and neighbors are quiet (no active animation)
        const prevM = i > 0 ? Number(list[i - 1].mad) || 0 : 0;
        const curM = Number(f.mad) || 0;
        const nextM = i + 1 < list.length ? Number(list[i + 1].mad) || 0 : 0;
        const localPeak = f.localPeak != null ? Number(f.localPeak) || 0 : curM;
        const motionScore = Math.max(curM, prevM * 0.85, nextM * 0.85) + localPeak * 0.35;
        const distPenalty = Math.abs(t - target) * 0.35;
        const score = motionScore + distPenalty;
        if (score < bestScore) {
          bestScore = score;
          bestT = t;
        }
      }

      const cutAt = bestT != null ? bestT : Math.min(dur - 2.0, target);
      const snapped = Number((Math.round(cutAt * 30) / 30).toFixed(3));
      cuts.push({
        t: snapped,
        rangeStart: Number(cursor.toFixed(2)),
        rangeEnd: Number(snapped.toFixed(2)),
        durationSec: Number((snapped - cursor).toFixed(2))
      });
      cursor = snapped;
    }

    if (dur - cursor >= 0.5) {
      cuts.push({
        t: Number(dur.toFixed(3)),
        rangeStart: Number(cursor.toFixed(2)),
        rangeEnd: Number(dur.toFixed(2)),
        durationSec: Number((dur - cursor).toFixed(2)),
        isTail: true
      });
    }
    return cuts;
  }

  function seekVideoTo(video, timeSec) {
    return new Promise((resolve) => {
      let done = false;
      let timer = 0;
      const finish = () => {
        if (done) return;
        done = true;
        clearTimeout(timer);
        video.removeEventListener('seeked', finish);
        resolve();
      };
      video.addEventListener('seeked', finish);
      timer = setTimeout(finish, 220);
      const maxDur = Number.isFinite(video.duration) && video.duration > 0 ? video.duration : Math.max(0, Number(timeSec) || 0);
      video.currentTime = Math.max(0, Math.min(maxDur, Number(timeSec) || 0));
    });
  }

  async function decodeVideoStage(videoFile, companionJson, onProgress) {
    if (!videoFile || typeof document === 'undefined') {
      throw new Error('Video file and browser DOM required');
    }
    const videoUrl = URL.createObjectURL(videoFile);
    const video = document.createElement('video');
    video.muted = true;
    video.playsInline = true;
    video.preload = 'auto';
    video.src = videoUrl;
    let posterCanvas = null;
    let sampleCanvas = null;

    try {
      await new Promise((resolve, reject) => {
        let settled = false;
        let timer = 0;
        const cleanup = () => {
          clearTimeout(timer);
          video.removeEventListener('loadeddata', onLoaded);
          video.removeEventListener('error', onErr);
        };
        const onLoaded = () => {
          if (settled) return;
          settled = true;
          cleanup();
          resolve();
        };
        const onErr = () => {
          if (settled) return;
          settled = true;
          cleanup();
          reject(new Error('Could not decode video metadata'));
        };
        timer = setTimeout(() => {
          if (settled) return;
          settled = true;
          cleanup();
          reject(new Error('Timed out loading video for stage decode'));
        }, 20000);
        video.addEventListener('loadeddata', onLoaded);
        video.addEventListener('error', onErr);
        if (video.readyState >= 2) onLoaded();
      });

      const width = video.videoWidth || 1080;
      const height = video.videoHeight || 1920;
      const rawDuration = Number.isFinite(video.duration) && video.duration > 0 ? video.duration : 5;
      const durationSec = Math.max(0.2, Number(rawDuration.toFixed(3)));
      const stem = String(videoFile.name || 'custom-clip').replace(/\.[^.]+$/, '');
      const id = 'vid-' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5);
      const report = (pct, detail) => {
        if (typeof onProgress === 'function') onProgress(pct, detail || {});
      };
      report(5, { phase: 'metadata', frame: 0, totalFrames: 0, durationSec });

      // Capture a lightweight poster snapshot
      await seekVideoTo(video, Math.min(0.35, durationSec * 0.2));
      posterCanvas = document.createElement('canvas');
      const pw = Math.min(360, width);
      const ph = Math.max(1, Math.round(pw * (height / width)));
      posterCanvas.width = pw;
      posterCanvas.height = ph;
      const pCtx = posterCanvas.getContext('2d');
      let poster = '';
      if (pCtx) {
        pCtx.drawImage(video, 0, 0, pw, ph);
        try { poster = posterCanvas.toDataURL('image/jpeg', 0.72); } catch (_) {}
      }

      if (companionJson) {
        const stageDef = normalizeStageManifest(companionJson, { id, label: stem, width, height, durationSec, videoUrl, poster });
        report(100, { phase: 'manifest', frame: 0, totalFrames: 0, durationSec, eventsCount: stageDef.events.length });
        return { stageDef, sampledFrames: 0, sourceKind: 'manifest' };
      }

      // Measure multi-scale frame-to-frame luma deltas (96px wide, 6x10 spatial grid, ~8fps)
      const sampleW = 96;
      const sampleH = Math.max(32, Math.min(192, Math.round(sampleW * (height / width))));
      sampleCanvas = document.createElement('canvas');
      sampleCanvas.width = sampleW;
      sampleCanvas.height = sampleH;
      const ctx = sampleCanvas.getContext('2d', { willReadFrequently: true });

      const maxSamples = Math.min(400, Math.max(20, Math.round(durationSec * 8)));
      const stepSec = durationSec / maxSamples;
      const gridCols = 6;
      const gridRows = 10;
      const numCells = gridCols * gridRows;
      const totalPixels = sampleW * sampleH;
      const lumaA = new Float32Array(totalPixels);
      const lumaB = new Float32Array(totalPixels);
      const edgeA = new Float32Array(totalPixels);
      const edgeB = new Float32Array(totalPixels);
      const diffMapA = new Float32Array(totalPixels);
      const diffMapB = new Float32Array(totalPixels);
      const edgeGainMap = new Float32Array(totalPixels);
      const cellSums = new Float32Array(numCells);
      const cellEdgeSums = new Float32Array(numCells);
      const cellCounts = new Uint16Array(numCells);
      let prevLuma = null;
      let prevEdge = null;
      let prevDiffMap = null;
      let prevCellMads = new Float32Array(numCells);
      const frameStats = [];

      for (let i = 0; i < maxSamples; i++) {
        const t = i * stepSec;
        await seekVideoTo(video, t);
        const pct = Math.min(95, Math.max(6, Math.round(((i + 1) / maxSamples) * 95)));
        report(pct, { phase: 'sampling', frame: i + 1, totalFrames: maxSamples, durationSec });
        ctx.drawImage(video, 0, 0, sampleW, sampleH);
        const img = ctx.getImageData(0, 0, sampleW, sampleH).data;
        const luma = (i & 1) ? lumaB : lumaA;
        const edge = (i & 1) ? edgeB : edgeA;
        for (let p = 0; p < totalPixels; p++) {
          const o = p * 4;
          luma[p] = 0.299 * img[o] + 0.587 * img[o + 1] + 0.114 * img[o + 2];
        }
        for (let y = 1; y < sampleH - 1; y++) {
          for (let x = 1; x < sampleW - 1; x++) {
            const p = y * sampleW + x;
            edge[p] = Math.abs(luma[p] - luma[p - 1]) + Math.abs(luma[p] - luma[p + 1]) +
              Math.abs(luma[p] - luma[p - sampleW]) + Math.abs(luma[p] - luma[p + sampleW]);
          }
        }
        if (prevLuma && prevEdge) {
          let sumDiff = 0;
          let changed = 0;
          let minX = sampleW, minY = sampleH, maxX = 0, maxY = 0;
          cellSums.fill(0);
          cellEdgeSums.fill(0);
          cellCounts.fill(0);
          const diffMap = (i & 1) ? diffMapB : diffMapA;
          for (let y = 0; y < sampleH; y++) {
            const r = Math.min(gridRows - 1, Math.floor((y * gridRows) / sampleH));
            for (let x = 0; x < sampleW; x++) {
              const p = y * sampleW + x;
              const d = Math.abs(luma[p] - prevLuma[p]);
              const eg = Math.max(0, edge[p] - prevEdge[p]);
              diffMap[p] = d;
              edgeGainMap[p] = eg;
              sumDiff += d;
              const c = Math.min(gridCols - 1, Math.floor((x * gridCols) / sampleW));
              const ci = r * gridCols + c;
              cellSums[ci] += d;
              cellEdgeSums[ci] += eg;
              cellCounts[ci]++;
              if (d > 20) {
                changed++;
                if (x < minX) minX = x;
                if (y < minY) minY = y;
                if (x > maxX) maxX = x;
                if (y > maxY) maxY = y;
              }
            }
          }
          const mad = sumDiff / totalPixels;
          const areaFrac = changed / totalPixels;
          const bbox = changed > 4
            ? [minX / sampleW, minY / sampleH, (maxX + 1) / sampleW, (maxY + 1) / sampleH]
            : [0.15, 0.25, 0.85, 0.75];

          const cellMads = new Float32Array(numCells);
          const topVals = [];
          let cMin = gridCols, rMin = gridRows, cMax = -1, rMax = -1, activeCells = 0;
          for (let r = 0; r < gridRows; r++) {
            for (let c = 0; c < gridCols; c++) {
              const ci = r * gridCols + c;
              const cm = cellCounts[ci] ? (cellSums[ci] / cellCounts[ci]) : 0;
              const ce = cellCounts[ci] ? (cellEdgeSums[ci] / cellCounts[ci]) : 0;
              cellMads[ci] = cm;
              // Weight localized peak by both luminance jump and crisp added edges
              topVals.push(cm + ce * 0.45);
              if (cm > 12 && (cm > prevCellMads[ci] * 1.45 || ce > 16)) {
                activeCells++;
                if (c < cMin) cMin = c;
                if (r < rMin) rMin = r;
                if (c > cMax) cMax = c;
                if (r > rMax) rMax = r;
              }
            }
          }
          topVals.sort((a, b) => b - a);
          const localPeak = ((topVals[0] || 0) + (topVals[1] || 0) + (topVals[2] || 0)) / 3;
          const localAreaFrac = activeCells > 0 ? activeCells / numCells : areaFrac;
          const localBbox = activeCells > 0
            ? [cMin / gridCols, rMin / gridRows, (cMax + 1) / gridCols, (rMax + 1) / gridRows]
            : bbox;

          const tight = areaFrac < 0.55
            ? extractTightComponent(diffMap, edgeGainMap, prevDiffMap, sampleW, sampleH)
            : null;

          prevCellMads = cellMads;
          prevDiffMap = diffMap;
          frameStats.push({
            t,
            mad,
            areaFrac,
            bbox,
            localPeak,
            localAreaFrac,
            localBbox,
            tightBbox: tight ? tight.bbox : null,
            tightAreaFrac: tight ? tight.areaFrac : null,
            tightShape: tight ? tight.shapeNorm : null
          });
        }
        prevLuma = luma;
        prevEdge = edge;
      }

      const events = detectEventsFromFrameStats(frameStats, durationSec, width, height);
      const suggestedSplits = findSettledSplitPoints(frameStats, durationSec);
      report(100, { phase: 'done', frame: maxSamples, totalFrames: maxSamples, durationSec, eventsCount: events.length });
      const stageDef = {
        id,
        label: stem,
        durationSec,
        fps: 30,
        width,
        height,
        video: videoUrl,
        poster,
        ref: 'custom-stage://' + id,
        source: 'Decoded locally from ' + videoFile.name + ' (' + maxSamples + ' sampled frames)',
        isCustomStage: true,
        suggestedSplits,
        events
      };
      return { stageDef, sampledFrames: maxSamples, sourceKind: 'decoded' };
    } catch (err) {
      try { URL.revokeObjectURL(videoUrl); } catch (_) {}
      throw err;
    } finally {
      try { video.pause(); video.removeAttribute('src'); video.load(); } catch (_) {}
      if (posterCanvas) { posterCanvas.width = 0; posterCanvas.height = 0; }
      if (sampleCanvas) { sampleCanvas.width = 0; sampleCanvas.height = 0; }
    }
  }

  return {
    VIDEO_EXT,
    isVideoFile,
    classifyMotion,
    extractTightComponent,
    detectEventsFromFrameStats,
    findSettledSplitPoints,
    normalizeStageManifest,
    decodeVideoStage
  };
});
