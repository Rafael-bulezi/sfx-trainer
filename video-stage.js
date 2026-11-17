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

  function classifyMotion(areaFrac) {
    if (areaFrac >= 0.50) return { motionType: 'camera-push', tag: 'Full-frame shift' };
    if (areaFrac >= 0.14) return { motionType: 'type-rise', tag: 'Graphic entrance' };
    return { motionType: 'pop-in', tag: 'Localized pop' };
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
        motionType: 'camera-push',
        zone: [Math.round(W * 0.12), Math.round(H * 0.12), Math.round(W * 0.88), Math.round(H * 0.88)],
        note: 'Start of imported video clip (add beats at any frame with + Beat).'
      }];
    }

    const mads = list.map(f => Number(f.mad) || 0);
    const mean = mads.reduce((a, b) => a + b, 0) / mads.length;
    const variance = mads.reduce((a, v) => a + Math.pow(v - mean, 2), 0) / mads.length;
    const std = Math.sqrt(variance);
    const threshold = Math.max(3.5, mean + 1.05 * std);
    const settleFloor = mean + 0.35 * std;

    const candidates = [];
    for (let i = 0; i < list.length; i++) {
      const cur = list[i];
      const prevMad = i > 0 ? (Number(list[i - 1].mad) || 0) : 0;
      const nextMad = i + 1 < list.length ? (Number(list[i + 1].mad) || 0) : 0;
      const curMad = Number(cur.mad) || 0;
      if (curMad >= threshold && curMad >= prevMad && curMad >= nextMad) {
        candidates.push({ idx: i, t: Number(cur.t) || 0, mad: curMad, areaFrac: Number(cur.areaFrac) || 0, bbox: cur.bbox });
      }
    }

    // Enforce >= 0.28s refractory spacing by keeping the stronger peak in each window
    const selected = [];
    candidates.sort((a, b) => b.mad - a.mad);
    for (const cand of candidates) {
      if (selected.some(s => Math.abs(s.t - cand.t) < 0.28)) continue;
      selected.push(cand);
      if (selected.length >= 16) break;
    }
    selected.sort((a, b) => a.t - b.t);

    if (!selected.length) {
      return [{
        id: 'beat-1',
        t: 0,
        settle: Math.min(dur, 0.35),
        label: 'Clip start',
        motionType: 'camera-push',
        zone: [Math.round(W * 0.12), Math.round(H * 0.12), Math.round(W * 0.88), Math.round(H * 0.88)],
        note: 'Measured low pixel delta across frames; add custom beats with + Beat.'
      }];
    }

    return selected.map((pk, idx) => {
      const snappedT = Math.max(0, Math.min(dur, Math.round(pk.t * 30) / 30));
      let settleT = Math.min(dur, snappedT + 0.35);
      for (let j = pk.idx + 1; j < list.length; j++) {
        if ((Number(list[j].t) || 0) - snappedT >= 0.12 && (Number(list[j].mad) || 0) <= settleFloor) {
          settleT = Math.min(dur, Math.round((Number(list[j].t) || settleT) * 30) / 30);
          break;
        }
      }

      const b = Array.isArray(pk.bbox) && pk.bbox.length === 4 ? pk.bbox : [0.15, 0.25, 0.85, 0.75];
      const pad = 0.04;
      const nx0 = Math.max(0.02, Math.min(0.92, Number(b[0]) - pad));
      const ny0 = Math.max(0.02, Math.min(0.92, Number(b[1]) - pad));
      const nx1 = Math.max(nx0 + 0.08, Math.min(0.98, Number(b[2]) + pad));
      const ny1 = Math.max(ny0 + 0.08, Math.min(0.98, Number(b[3]) + pad));

      const cls = classifyMotion(pk.areaFrac);
      return {
        id: 'beat-' + (idx + 1),
        t: Number(snappedT.toFixed(3)),
        settle: Number(settleT.toFixed(3)),
        label: cls.tag + ' #' + (idx + 1),
        motionType: cls.motionType,
        zone: [Math.round(nx0 * W), Math.round(ny0 * H), Math.round(nx1 * W), Math.round(ny1 * H)],
        measuredDelta: Number(pk.mad.toFixed(2)),
        note: 'Decoded from video frame delta (' + pk.mad.toFixed(1) + ' MAD, ' + Math.round(pk.areaFrac * 100) + '% area).'
      };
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
            motionType: c.role === 'whoosh' || c.role === 'riser' ? 'camera-push' : (c.role === 'hit' ? 'stack-in' : (c.motionType || 'pop-in')),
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
        motionType: ev.motionType || 'pop-in',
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

  function seekVideoTo(video, timeSec) {
    return new Promise((resolve) => {
      let done = false;
      const finish = () => {
        if (done) return;
        done = true;
        video.removeEventListener('seeked', finish);
        resolve();
      };
      video.addEventListener('seeked', finish);
      setTimeout(finish, 400);
      video.currentTime = Math.max(0, Math.min(video.duration || 0, timeSec));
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

    await new Promise((resolve, reject) => {
      const onLoaded = () => {
        video.removeEventListener('loadeddata', onLoaded);
        video.removeEventListener('error', onErr);
        resolve();
      };
      const onErr = () => {
        video.removeEventListener('loadeddata', onLoaded);
        video.removeEventListener('error', onErr);
        reject(new Error('Could not decode video metadata'));
      };
      video.addEventListener('loadeddata', onLoaded);
      video.addEventListener('error', onErr);
    });

    const width = video.videoWidth || 1080;
    const height = video.videoHeight || 1920;
    const durationSec = Math.max(0.2, Number((video.duration || 5).toFixed(3)));
    const stem = String(videoFile.name || 'custom-clip').replace(/\.[^.]+$/, '');
    const id = 'vid-' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5);
    const report = (pct, detail) => {
      if (typeof onProgress === 'function') onProgress(pct, detail || {});
    };
    report(5, { phase: 'metadata', frame: 0, totalFrames: 0, durationSec });

    // Capture a lightweight poster snapshot
    await seekVideoTo(video, Math.min(0.35, durationSec * 0.2));
    const posterCanvas = document.createElement('canvas');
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

    // Measure actual frame-to-frame luma deltas at low resolution (72px wide, ~10fps)
    const sampleW = 72;
    const sampleH = Math.max(24, Math.min(144, Math.round(sampleW * (height / width))));
    const canvas = document.createElement('canvas');
    canvas.width = sampleW;
    canvas.height = sampleH;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });

    const maxSamples = Math.min(150, Math.max(12, Math.round(durationSec * 10)));
    const stepSec = durationSec / maxSamples;
    let prevLuma = null;
    const frameStats = [];
    const totalPixels = sampleW * sampleH;

    for (let i = 0; i < maxSamples; i++) {
      const t = i * stepSec;
      await seekVideoTo(video, t);
      const pct = Math.min(95, Math.max(6, Math.round(((i + 1) / maxSamples) * 95)));
      report(pct, { phase: 'sampling', frame: i + 1, totalFrames: maxSamples, durationSec });
      ctx.drawImage(video, 0, 0, sampleW, sampleH);
      const img = ctx.getImageData(0, 0, sampleW, sampleH).data;
      const luma = new Float32Array(totalPixels);
      for (let p = 0; p < totalPixels; p++) {
        const o = p * 4;
        luma[p] = 0.299 * img[o] + 0.587 * img[o + 1] + 0.114 * img[o + 2];
      }
      if (prevLuma) {
        let sumDiff = 0;
        let changed = 0;
        let minX = sampleW, minY = sampleH, maxX = 0, maxY = 0;
        for (let y = 0; y < sampleH; y++) {
          for (let x = 0; x < sampleW; x++) {
            const p = y * sampleW + x;
            const d = Math.abs(luma[p] - prevLuma[p]);
            sumDiff += d;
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
        frameStats.push({ t, mad, areaFrac, bbox });
      }
      prevLuma = luma;
    }

    const events = detectEventsFromFrameStats(frameStats, durationSec, width, height);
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
      events
    };
    return { stageDef, sampledFrames: maxSamples, sourceKind: 'decoded' };
  }

  return {
    VIDEO_EXT,
    isVideoFile,
    classifyMotion,
    detectEventsFromFrameStats,
    normalizeStageManifest,
    decodeVideoStage
  };
});
