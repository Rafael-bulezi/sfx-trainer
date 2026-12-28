/**
 * SOUNDFIT Lightweight Video Editor Engine
 * Zero-dependency segment/trim/split model, EDL JSON builder, and WebM canvas+audio mix exporter.
 * Exposes window.SFX_VIDEO_EDITOR in browsers and module.exports in Node for testing.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    let cc = null;
    try { cc = require('./capcut-features.js'); } catch (_) { cc = null; }
    module.exports = factory(cc);
  } else {
    root.SFX_VIDEO_EDITOR = factory(root.SFX_CAPCUT || null);
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function (capcutMod) {
  'use strict';

  function getCC() {
    if (capcutMod) return capcutMod;
    return (typeof globalThis !== 'undefined' && globalThis.SFX_CAPCUT) ? globalThis.SFX_CAPCUT : null;
  }

  function normCompositing(c) {
    const cc = getCC();
    if (cc && cc.normalizeCompositing) return cc.normalizeCompositing(c);
    const s = (c && typeof c === 'object') ? c : {};
    return {
      opacity: round3(clamp(s.opacity != null ? Number(s.opacity) : 1, 0, 1)),
      blendMode: String(s.blendMode || 'normal'),
      flipH: !!s.flipH,
      flipV: !!s.flipV,
      blurPx: round3(clamp(s.blurPx != null ? Number(s.blurPx) : 0, 0, 20)),
      maskShape: String(s.maskShape || 'none'),
      maskFeather: round3(clamp(s.maskFeather != null ? Number(s.maskFeather) : 0, 0, 40))
    };
  }

  function normTransition(tr) {
    const cc = getCC();
    if (cc && cc.normalizeTransition) return cc.normalizeTransition(tr);
    const s = (tr && typeof tr === 'object') ? tr : {};
    return { in: String(s.in || 'none'), out: String(s.out || 'none'), durS: round3(clamp(s.durS != null ? Number(s.durS) : 0.4, 0.15, 1.5)) };
  }

  function normDucking(d) {
    const cc = getCC();
    if (cc && cc.normalizeDucking) return cc.normalizeDucking(d);
    const s = (d && typeof d === 'object') ? d : {};
    return { enabled: !!s.enabled, amountDb: round3(clamp(s.amountDb != null ? Number(s.amountDb) : -8, -18, -2)), attackS: round3(clamp(s.attackS != null ? Number(s.attackS) : 0.15, 0.02, 1)), releaseS: round3(clamp(s.releaseS != null ? Number(s.releaseS) : 0.35, 0.05, 2)) };
  }

  function normMarkers(list) {
    const cc = getCC();
    if (cc && cc.normalizeMarkers) return cc.normalizeMarkers(list);
    return Array.isArray(list) ? list.slice() : [];
  }

  const MIN_SEGMENT_SEC = 0.08;
  const EDL_SCHEMA = 'soundfit-video-edl/v1';
  const AGENT_SCHEMA = 'soundfit-agent-mix/v2';

  let _segUid = 1;
  function nextSegId() {
    _segUid += 1;
    return 'seg-' + _segUid;
  }

  function clamp(v, lo, hi) {
    if (!Number.isFinite(v)) return lo;
    return Math.max(lo, Math.min(hi, v));
  }

  function round3(v) {
    return Math.round((Number(v) || 0) * 1000) / 1000;
  }

  function dbToLinear(db) {
    const n = Number(db);
    if (n === -Infinity) return 0;
    if (!Number.isFinite(n) || n === 0) return 1;
    return Math.pow(10, clamp(n, -120, 48) / 20);
  }

  function applyClipFadeEnvelope(gainParam, targetGain, startAudioTime, clipDurationSec, fadeInMs, fadeOutMs) {
    const gain = clamp(Number(targetGain) || 0, 0, 100);
    const dur = Math.max(0.001, Number(clipDurationSec) || 0);
    const t0 = Math.max(0, Number(startAudioTime) || 0);
    if (gain === 0) {
      gainParam.setValueAtTime(0, t0);
      return;
    }
    let fin = Math.max(0, Math.min(5000, Number(fadeInMs) || 0)) / 1000;
    let fout = Math.max(0, Math.min(5000, Number(fadeOutMs) || 0)) / 1000;
    if (fin + fout > dur) {
      const scale = dur / (fin + fout);
      fin *= scale;
      fout *= scale;
    }
    const tEnd = t0 + dur;
    gainParam.setValueAtTime(fin > 0 ? 0 : gain, t0);
    if (fin > 0) gainParam.linearRampToValueAtTime(gain, t0 + fin);
    if (fout > 0) {
      const fadeOutStart = dur - fout;
      if (fadeOutStart > fin + 1e-6) gainParam.setValueAtTime(gain, t0 + fadeOutStart);
      gainParam.linearRampToValueAtTime(0, tEnd);
    }
  }

  function createMasterLimiter(audioCtx, destNode) {
    if (!audioCtx || typeof audioCtx.createDynamicsCompressor !== 'function') return null;
    const comp = audioCtx.createDynamicsCompressor();
    const now = audioCtx.currentTime || 0;
    comp.threshold.setValueAtTime(-3, now);
    comp.knee.setValueAtTime(6, now);
    comp.ratio.setValueAtTime(12, now);
    comp.attack.setValueAtTime(0.003, now);
    comp.release.setValueAtTime(0.12, now);
    if (destNode) comp.connect(destNode);
    return { input: comp, output: destNode || comp, node: comp };
  }

  function formatTimecode(sec) {
    const s = Math.max(0, Number(sec) || 0);
    const mins = Math.floor(s / 60);
    const rem = s - mins * 60;
    const whole = Math.floor(rem);
    const cs = Math.floor((rem - whole) * 100);
    return (
      String(mins).padStart(2, '0') +
      ':' +
      String(whole).padStart(2, '0') +
      '.' +
      String(cs).padStart(2, '0')
    );
  }

  function createFullSegments(durationSec) {
    const dur = Math.max(MIN_SEGMENT_SEC, Number(durationSec) || 0);
    return [
      {
        id: 'seg-1',
        srcStart: 0,
        srcEnd: round3(dur),
        muted: false,
        label: 'Clip 1'
      }
    ];
  }

  function cloneSegments(segments) {
    if (!Array.isArray(segments)) return [];
    return segments.map((s) => ({
      id: String(s.id || nextSegId()),
      srcStart: round3(Math.max(0, Number(s.srcStart) || 0)),
      srcEnd: round3(Math.max(0, Number(s.srcEnd) || 0)),
      muted: !!s.muted,
      label: String(s.label || 'Clip')
    }));
  }

  function normalizeTransform(t) {
    const src = (t && typeof t === 'object') ? t : {};
    return {
      scale: round3(clamp(src.scale != null ? Number(src.scale) : 1, 1, 2)),
      panX: round3(clamp(src.panX != null ? Number(src.panX) : 0, -40, 40)),
      panY: round3(clamp(src.panY != null ? Number(src.panY) : 0, -40, 40)),
      rotateDeg: round3(clamp(src.rotateDeg != null ? Number(src.rotateDeg) : 0, -15, 15))
    };
  }

  function clampWheel(arr) {
    if (!Array.isArray(arr)) return [0, 0, 0, 0];
    return [0, 1, 2, 3].map((i) => round3(clamp(Number(arr[i]) || 0, -1, 1)));
  }

  function normalizeCurvePts(pts) {
    if (!Array.isArray(pts) || pts.length < 2) return [[0, 0], [1, 1]];
    const clean = pts
      .filter((p) => Array.isArray(p) && p.length >= 2 && Number.isFinite(Number(p[0])) && Number.isFinite(Number(p[1])))
      .map((p) => [round3(clamp(Number(p[0]), 0, 1)), round3(clamp(Number(p[1]), 0, 1))])
      .sort((a, b) => a[0] - b[0]);
    return clean.length >= 2 ? clean : [[0, 0], [1, 1]];
  }

  function normalizeGrade(g) {
    const src = (g && typeof g === 'object') ? g : {};
    const wSrc = (src.wheels && typeof src.wheels === 'object') ? src.wheels : {};
    const cSrc = (src.curves && typeof src.curves === 'object') ? src.curves : {};
    const lutSrc = (src.lut && typeof src.lut === 'object' && (src.lut.sha256 || src.lut.name || src.lut.localPath))
      ? {
          name: String(src.lut.name || 'Custom LUT').slice(0, 80),
          size: Math.max(0, Math.min(65, Math.floor(Number(src.lut.size) || 0))),
          intensity: round3(clamp(src.lut.intensity != null ? Number(src.lut.intensity) : 1, 0, 1)),
          sha256: String(src.lut.sha256 || '').slice(0, 80),
          localPath: String(src.lut.localPath || '').slice(0, 260)
        }
      : null;
    const pgSrc = (src.printGrade && typeof src.printGrade === 'object') ? src.printGrade : {};
    return {
      version: 2,
      preset: String(src.preset || 'clean').slice(0, 32),
      brightness: round3(clamp(src.brightness != null ? Number(src.brightness) : 1, 0.5, 1.5)),
      contrast: round3(clamp(src.contrast != null ? Number(src.contrast) : 1, 0.5, 1.6)),
      saturate: round3(clamp(src.saturate != null ? Number(src.saturate) : 1, 0, 2)),
      sepia: round3(clamp(src.sepia != null ? Number(src.sepia) : 0, 0, 0.6)),
      exposure: round3(clamp(src.exposure != null ? Number(src.exposure) : 0, -2, 2)),
      temp: round3(clamp(src.temp != null ? Number(src.temp) : 0, -100, 100)),
      tint: round3(clamp(src.tint != null ? Number(src.tint) : 0, -100, 100)),
      shadows: round3(clamp(src.shadows != null ? Number(src.shadows) : 0, -1, 1)),
      highlights: round3(clamp(src.highlights != null ? Number(src.highlights) : 0, -1, 1)),
      vibrance: round3(clamp(src.vibrance != null ? Number(src.vibrance) : 0, -1, 1)),
      wheels: {
        lift: clampWheel(wSrc.lift),
        gamma: clampWheel(wSrc.gamma),
        gain: clampWheel(wSrc.gain)
      },
      curves: {
        master: normalizeCurvePts(cSrc.master),
        r: normalizeCurvePts(cSrc.r),
        g: normalizeCurvePts(cSrc.g),
        b: normalizeCurvePts(cSrc.b)
      },
      lut: lutSrc,
      vignette: round3(clamp(src.vignette != null ? Number(src.vignette) : 0, 0, 1)),
      grain: round3(clamp(src.grain != null ? Number(src.grain) : 0, 0, 1)),
      printGrade: {
        enabled: !!pgSrc.enabled,
        sceneType: ['dark', 'tabletop', 'paper', 'light'].includes(pgSrc.sceneType) ? pgSrc.sceneType : 'tabletop',
        halftoneStrength: round3(clamp(pgSrc.halftoneStrength != null ? Number(pgSrc.halftoneStrength) : 0.22, 0, 0.6)),
        blackLift: round3(clamp(pgSrc.blackLift != null ? Number(pgSrc.blackLift) : 28, 0, 90))
      }
    };
  }

  function buildCssTransform(t) {
    const nt = normalizeTransform(t);
    if (nt.scale === 1 && nt.panX === 0 && nt.panY === 0 && nt.rotateDeg === 0) return 'none';
    return 'translate(' + nt.panX + '%, ' + nt.panY + '%) scale(' + nt.scale + ') rotate(' + nt.rotateDeg + 'deg)';
  }

  function buildCssFilter(g) {
    const ng = normalizeGrade(g);
    const expMul = Math.pow(2, (ng.exposure || 0) * 0.5);
    const br = round3(clamp(ng.brightness * expMul, 0.35, 2.2));
    const sa = round3(clamp(ng.saturate * (1 + (ng.vibrance || 0) * 0.35), 0, 2.5));
    if (br === 1 && ng.contrast === 1 && sa === 1 && ng.sepia === 0) return 'none';
    return 'brightness(' + br + ') contrast(' + ng.contrast + ') saturate(' + sa + ') sepia(' + ng.sepia + ')';
  }

  function traceMaskPath(ctx, shape, outW, outH) {
    ctx.beginPath();
    if (shape === 'circle') {
      ctx.arc(outW * 0.5, outH * 0.5, Math.min(outW, outH) * 0.48, 0, Math.PI * 2);
    } else if (shape === 'split-left') {
      ctx.rect(0, 0, outW * 0.5, outH);
    } else if (shape === 'split-right') {
      ctx.rect(outW * 0.5, 0, outW * 0.5, outH);
    } else if (shape === 'cinematic-21x9') {
      ctx.rect(0, outH * 0.12, outW, outH * 0.76);
    } else {
      ctx.rect(outW * 0.04, outH * 0.04, outW * 0.92, outH * 0.92);
    }
  }

  function drawFrameWithProps(ctx2d, videoEl, outW, outH, session, segLocalT, segDurSec, opts) {
    const tr = normalizeTransform(session && session.videoTransform);
    const gr = normalizeGrade(session && session.videoGrade);
    const comp = normCompositing(session && session.compositing);
    const cc = getCC();
    const trEval = (cc && cc.evalTransitionAt && Number.isFinite(segLocalT) && Number.isFinite(segDurSec))
      ? cc.evalTransitionAt(segLocalT, segDurSec, session && session.transition)
      : { opacity: 1, scale: 1, txPct: 0, wipePct: 0, overlayColor: '', overlayAlpha: 0 };
    const hasTr = tr.scale !== 1 || tr.panX !== 0 || tr.panY !== 0 || tr.rotateDeg !== 0 || comp.flipH || comp.flipV || trEval.scale !== 1 || trEval.txPct !== 0;
    const hasLowerLayer = !!(opts && opts.hasLowerLayer);
    const glEng = (typeof globalThis !== 'undefined' && globalThis.SFX_COLOR_GL) ? globalThis.SFX_COLOR_GL : null;
    let drawSource = videoEl;
    let filterStr = buildCssFilter(gr);
    if (glEng && typeof glEng.isIdentityGrade === 'function' && !glEng.isIdentityGrade(gr) && typeof glEng.renderFrame === 'function') {
      const gradedCanvas = glEng.renderFrame(videoEl, outW, outH, gr, session && session.currentTimeSec ? session.currentTimeSec : 0);
      if (gradedCanvas) {
        drawSource = gradedCanvas;
        filterStr = 'none';
      }
    }
    if (comp.blurPx > 0) {
      filterStr = (filterStr === 'none' ? '' : filterStr + ' ') + 'blur(' + comp.blurPx + 'px)';
    }

    const useFeatheredMask = comp.maskShape !== 'none' && comp.maskFeather > 0 && opts && opts.frameCanvas && opts.maskCanvas;
    let targetCtx = ctx2d;
    if (useFeatheredMask) {
      if (opts.frameCanvas.width !== outW || opts.frameCanvas.height !== outH) {
        opts.frameCanvas.width = outW; opts.frameCanvas.height = outH;
      }
      if (opts.maskCanvas.width !== outW || opts.maskCanvas.height !== outH) {
        opts.maskCanvas.width = outW; opts.maskCanvas.height = outH;
      }
      targetCtx = opts.frameCanvas.getContext('2d');
      targetCtx.clearRect(0, 0, outW, outH);
      ctx2d.save();
      ctx2d.fillStyle = '#090d0b';
      ctx2d.fillRect(0, 0, outW, outH);
    }

    targetCtx.save();
    if (!useFeatheredMask && (comp.opacity < 1 || trEval.opacity < 1)) {
      targetCtx.globalAlpha = clamp(comp.opacity * trEval.opacity, 0, 1);
    }
    if (!useFeatheredMask && 'globalCompositeOperation' in targetCtx) {
      targetCtx.globalCompositeOperation = (hasLowerLayer && comp.blendMode && comp.blendMode !== 'normal') ? comp.blendMode : 'source-over';
    }
    if (trEval.wipePct > 0) {
      const visibleW = outW * (1 - clamp(trEval.wipePct, 0, 100) / 100);
      targetCtx.beginPath();
      targetCtx.rect(0, 0, visibleW, outH);
      targetCtx.clip();
    }
    if (comp.maskShape !== 'none' && !useFeatheredMask) {
      traceMaskPath(targetCtx, comp.maskShape, outW, outH);
      targetCtx.clip();
    }
    if (hasTr) {
      if (!useFeatheredMask) {
        targetCtx.fillStyle = '#090d0b';
        targetCtx.fillRect(0, 0, outW, outH);
      }
      targetCtx.translate(outW * (0.5 + (tr.panX + trEval.txPct) / 100), outH * (0.5 + tr.panY / 100));
      if (tr.rotateDeg !== 0) targetCtx.rotate((tr.rotateDeg * Math.PI) / 180);
      const sx = tr.scale * trEval.scale * (comp.flipH ? -1 : 1);
      const sy = tr.scale * trEval.scale * (comp.flipV ? -1 : 1);
      targetCtx.scale(sx, sy);
      targetCtx.translate(-outW * 0.5, -outH * 0.5);
    }
    if ('filter' in targetCtx) targetCtx.filter = filterStr;
    targetCtx.drawImage(drawSource, 0, 0, outW, outH);
    targetCtx.restore();

    if (useFeatheredMask) {
      const mCtx = opts.maskCanvas.getContext('2d');
      mCtx.clearRect(0, 0, outW, outH);
      mCtx.save();
      if ('filter' in mCtx) mCtx.filter = 'blur(' + comp.maskFeather + 'px)';
      mCtx.fillStyle = '#000000';
      traceMaskPath(mCtx, comp.maskShape, outW, outH);
      mCtx.fill();
      mCtx.restore();
      if ('filter' in mCtx) mCtx.filter = 'none';
      targetCtx.save();
      targetCtx.globalCompositeOperation = 'destination-in';
      targetCtx.drawImage(opts.maskCanvas, 0, 0, outW, outH);
      targetCtx.restore();
      ctx2d.globalAlpha = clamp(comp.opacity * trEval.opacity, 0, 1);
      ctx2d.globalCompositeOperation = (hasLowerLayer && comp.blendMode && comp.blendMode !== 'normal') ? comp.blendMode : 'source-over';
      ctx2d.drawImage(opts.frameCanvas, 0, 0, outW, outH);
      ctx2d.restore();
    }

    if (trEval.overlayColor && trEval.overlayAlpha > 0.01) {
      ctx2d.save();
      ctx2d.globalAlpha = clamp(trEval.overlayAlpha, 0, 1);
      ctx2d.fillStyle = trEval.overlayColor;
      ctx2d.fillRect(0, 0, outW, outH);
      ctx2d.restore();
    }
  }

  function createSession(source) {
    const src = source || {};
    const duration = Math.max(MIN_SEGMENT_SEC, Number(src.duration) || 0);
    return {
      source: {
        id: String(src.id || 'clip'),
        name: String(src.name || 'Untitled video'),
        src: String(src.src || ''),
        poster: String(src.poster || ''),
        duration: round3(duration),
        width: Number(src.width) || 1080,
        height: Number(src.height) || 1920,
        fps: Number(src.fps) > 0 ? Math.round(Number(src.fps)) : 30,
        isLocal: !!src.isLocal
      },
      segments: createFullSegments(duration),
      selectedSegmentIndex: 0,
      videoMuted: false,
      videoVolume: 0.85,
      videoVoiceFx: 'none',
      videoTransform: normalizeTransform(null),
      videoGrade: normalizeGrade(null),
      compositing: normCompositing(null),
      transition: normTransition(null),
      speedCurve: 'normal',
      ducking: normDucking(null),
      markers: [],
      capStyle: 'bold-capcut',
      captionBandY: 0.54,
      pitchSemitones: 0,
      fadeCurve: 'linear',
      playbackRate: 1,
      videoKeyframes: [],
      history: [],
      redoStack: []
    };
  }

  function getEditedDuration(segments) {
    if (!Array.isArray(segments) || !segments.length) return 0;
    let total = 0;
    for (let i = 0; i < segments.length; i++) {
      const s = segments[i];
      total += Math.max(0, (Number(s.srcEnd) || 0) - (Number(s.srcStart) || 0));
    }
    return round3(total);
  }

  function getSegmentTimelineRanges(segments) {
    if (!Array.isArray(segments)) return [];
    const out = [];
    let cursor = 0;
    for (let i = 0; i < segments.length; i++) {
      const s = segments[i];
      const dur = Math.max(0, (Number(s.srcEnd) || 0) - (Number(s.srcStart) || 0));
      out.push({
        index: i,
        segment: s,
        timelineStart: round3(cursor),
        timelineEnd: round3(cursor + dur),
        duration: round3(dur)
      });
      cursor += dur;
    }
    return out;
  }

  function timelineToSource(segments, timelineTime) {
    const ranges = getSegmentTimelineRanges(segments);
    if (!ranges.length) return null;
    const total = ranges[ranges.length - 1].timelineEnd;
    const t = clamp(Number(timelineTime) || 0, 0, total);
    for (let i = 0; i < ranges.length; i++) {
      const r = ranges[i];
      const isLast = i === ranges.length - 1;
      if (t < r.timelineEnd - 1e-6 || isLast) {
        const localOffset = clamp(t - r.timelineStart, 0, r.duration);
        return {
          segmentIndex: i,
          segment: r.segment,
          sourceTime: round3(r.segment.srcStart + localOffset),
          localOffset: round3(localOffset),
          timelineStart: r.timelineStart,
          timelineEnd: r.timelineEnd,
          timelineTime: round3(t)
        };
      }
    }
    return null;
  }

  function sourceToTimeline(segments, segmentIndex, sourceTime) {
    const ranges = getSegmentTimelineRanges(segments);
    if (!ranges.length) return 0;
    const idx = clamp(Math.floor(Number(segmentIndex) || 0), 0, ranges.length - 1);
    const r = ranges[idx];
    const local = clamp((Number(sourceTime) || 0) - r.segment.srcStart, 0, r.duration);
    return round3(r.timelineStart + local);
  }

  function trimSegment(segments, index, bounds, maxDuration) {
    const next = cloneSegments(segments);
    if (!Number.isInteger(index) || index < 0 || index >= next.length) return { segments: next, didChange: false };
    const seg = next[index];
    const maxDur = Math.max(MIN_SEGMENT_SEC, Number(maxDuration) || seg.srcEnd);
    let newStart = bounds && Number.isFinite(bounds.srcStart) ? bounds.srcStart : seg.srcStart;
    let newEnd = bounds && Number.isFinite(bounds.srcEnd) ? bounds.srcEnd : seg.srcEnd;

    newStart = clamp(newStart, 0, maxDur - MIN_SEGMENT_SEC);
    newEnd = clamp(newEnd, MIN_SEGMENT_SEC, maxDur);
    if (newEnd - newStart < MIN_SEGMENT_SEC) {
      if (bounds && typeof bounds.srcStart === 'number' && typeof bounds.srcEnd !== 'number') {
        newStart = Math.max(0, newEnd - MIN_SEGMENT_SEC);
      } else {
        newEnd = Math.min(maxDur, newStart + MIN_SEGMENT_SEC);
      }
    }
    newStart = round3(newStart);
    newEnd = round3(newEnd);
    const didChange = Math.abs(newStart - seg.srcStart) > 1e-4 || Math.abs(newEnd - seg.srcEnd) > 1e-4;
    seg.srcStart = newStart;
    seg.srcEnd = newEnd;
    return { segments: next, didChange };
  }

  function trimInAtPlayhead(segments, timelineTime, maxDuration) {
    const hit = timelineToSource(segments, timelineTime);
    if (!hit) return { segments: cloneSegments(segments), didChange: false, segmentIndex: -1 };
    const res = trimSegment(segments, hit.segmentIndex, { srcStart: hit.sourceTime }, maxDuration);
    return { segments: res.segments, didChange: res.didChange, segmentIndex: hit.segmentIndex };
  }

  function trimOutAtPlayhead(segments, timelineTime, maxDuration) {
    const hit = timelineToSource(segments, timelineTime);
    if (!hit) return { segments: cloneSegments(segments), didChange: false, segmentIndex: -1 };
    const res = trimSegment(segments, hit.segmentIndex, { srcEnd: hit.sourceTime }, maxDuration);
    return { segments: res.segments, didChange: res.didChange, segmentIndex: hit.segmentIndex };
  }

  function splitAtTime(segments, timelineTime) {
    const next = cloneSegments(segments);
    const hit = timelineToSource(next, timelineTime);
    if (!hit) return { segments: next, splitIndex: -1, didSplit: false };
    const seg = next[hit.segmentIndex];
    const leftDur = hit.sourceTime - seg.srcStart;
    const rightDur = seg.srcEnd - hit.sourceTime;
    if (leftDur < MIN_SEGMENT_SEC || rightDur < MIN_SEGMENT_SEC) {
      return { segments: next, splitIndex: hit.segmentIndex, didSplit: false };
    }
    const splitSrc = round3(hit.sourceTime);
    const leftSeg = {
      id: seg.id,
      srcStart: seg.srcStart,
      srcEnd: splitSrc,
      muted: seg.muted,
      label: seg.label
    };
    let maxLabelNum = next.length;
    for (let i = 0; i < next.length; i++) {
      const m = /^Clip\s+(\d+)$/i.exec(String(next[i] && next[i].label || ''));
      if (m) maxLabelNum = Math.max(maxLabelNum, Number(m[1]));
    }
    const rightSeg = {
      id: nextSegId(),
      srcStart: splitSrc,
      srcEnd: seg.srcEnd,
      muted: seg.muted,
      label: 'Clip ' + (maxLabelNum + 1)
    };
    next.splice(hit.segmentIndex, 1, leftSeg, rightSeg);
    return { segments: next, splitIndex: hit.segmentIndex + 1, didSplit: true };
  }

  function splitSegmentAt(session, timelineTime) {
    if (!session || !Array.isArray(session.segments)) return false;
    const res = splitAtTime(session.segments, timelineTime);
    if (!res.didSplit) return false;
    pushHistory(session);
    session.segments = res.segments;
    session.selectedSegmentIndex = res.splitIndex;
    return true;
  }

  function deleteSegment(segments, index) {
    const next = cloneSegments(segments);
    if (next.length <= 1 || !Number.isInteger(index) || index < 0 || index >= next.length) {
      return { segments: next, didDelete: false };
    }
    next.splice(index, 1);
    return { segments: next, didDelete: true };
  }

  function toggleSegmentMute(segments, index) {
    const next = cloneSegments(segments);
    if (!Number.isInteger(index) || index < 0 || index >= next.length) return { segments: next, didChange: false };
    next[index].muted = !next[index].muted;
    return { segments: next, didChange: true, muted: next[index].muted };
  }

  function pushHistory(session) {
    if (!session) return;
    if (!Array.isArray(session.history)) session.history = [];
    session.history.push(cloneSegments(session.segments));
    if (session.history.length > 40) session.history.shift();
    session.redoStack = [];
  }

  function undoSegments(session) {
    if (!session || !Array.isArray(session.history) || !session.history.length) return false;
    if (!Array.isArray(session.redoStack)) session.redoStack = [];
    session.redoStack.push(cloneSegments(session.segments));
    session.segments = session.history.pop();
    session.selectedSegmentIndex = clamp(session.selectedSegmentIndex || 0, 0, Math.max(0, session.segments.length - 1));
    return true;
  }

  function redoSegments(session) {
    if (!session || !Array.isArray(session.redoStack) || !session.redoStack.length) return false;
    if (!Array.isArray(session.history)) session.history = [];
    session.history.push(cloneSegments(session.segments));
    session.segments = session.redoStack.pop();
    session.selectedSegmentIndex = clamp(session.selectedSegmentIndex || 0, 0, Math.max(0, session.segments.length - 1));
    return true;
  }

  function buildSegmentBoundaryEvents(segments) {
    const ranges = getSegmentTimelineRanges(segments);
    const events = [];
    for (let i = 0; i < ranges.length; i++) {
      const r = ranges[i];
      if (i === 0) continue;
      events.push({
        id: 'cut-' + i,
        label: 'Cut ' + i,
        t: r.timelineStart,
        motionType: 'element-pass'
      });
    }
    return events;
  }

  function buildEDL(session, timelineState) {
    const sess = session || createSession({});
    const ranges = getSegmentTimelineRanges(sess.segments);
    const editedDurationSec = getEditedDuration(sess.segments);
    const tl = timelineState || {};
    const tracks = Array.isArray(tl.tracks)
      ? tl.tracks.map((tr, idx) => ({
          index: idx,
          id: tr.id || ('sfx-' + (idx + 1)),
          name: tr.name || ('SFX ' + (idx + 1)),
          volume: typeof tr.volume === 'number' ? round3(tr.volume) : 0.8,
          muted: !!tr.muted
        }))
      : [];
    const audioClips = Array.isArray(tl.clips)
      ? tl.clips.map((c, idx) => {
          const start = round3(Number(c.startTime) || 0);
          const dur = round3(Math.max(0, Number(c.duration) || 0));
          return {
            index: idx,
            id: c.id || ('clip-' + idx),
            name: c.name || 'Sound',
            path: c.path || '',
            track: Number(c.track) || 0,
            startTimeSec: start,
            endTimeSec: round3(start + dur),
            trimStartSec: round3(Number(c.trimStart) || 0),
            durationSec: dur,
            layerType: c.layerType === 'music' ? 'music' : 'sfx',
            startFrame: Math.round(start * (sess.source.fps || 30)),
            gainDb: typeof c.gainDb === 'number' ? round3(c.gainDb) : 0,
            linearGain: round3(dbToLinear(c.gainDb || 0)),
            fadeInMs: Math.max(0, Math.round(Number(c.fadeInMs) || 0)),
            fadeOutMs: Math.max(0, Math.round(Number(c.fadeOutMs) || 0)),
            voiceFx: c.voiceFx || 'none',
            keyframes: Array.isArray(c.keyframes) ? c.keyframes.map((k) => ({
              tSec: round3(start + (Number(k.t) || 0)),
              localSec: round3(Number(k.t) || 0),
              frame: Math.round((start + (Number(k.t) || 0)) * (sess.source.fps || 30)),
              gainDb: round3(Number(k.gainDb) || 0)
            })) : [],
            muted: !!c.muted,
            isCustom: !!c.isCustom
          };
        })
      : [];

    return {
      schema: EDL_SCHEMA,
      exportedAt: new Date().toISOString(),
      source: {
        id: sess.source.id,
        name: sess.source.name,
        durationSec: round3(sess.source.duration),
        width: sess.source.width,
        height: sess.source.height,
        fps: sess.source.fps,
        isLocal: !!sess.source.isLocal
      },
      agentSchema: AGENT_SCHEMA,
      mastering: {
        targetLufs: -16.0,
        truePeakDbtp: -1.5,
        limiter: 'DynamicsCompressorNode(-3dB, 12:1, 3ms/120ms) / ffmpeg alimiter+loudnorm'
      },
      videoAudio: {
        muted: !!sess.videoMuted,
        volume: round3(typeof sess.videoVolume === 'number' ? sess.videoVolume : 0.85),
        voiceFx: sess.videoVoiceFx || 'none',
        keyframes: Array.isArray(sess.videoKeyframes) ? sess.videoKeyframes.slice() : []
      },
      videoTransform: normalizeTransform(sess.videoTransform),
      videoGrade: normalizeGrade(sess.videoGrade),
      compositing: normCompositing(sess.compositing),
      transition: normTransition(sess.transition),
      speedCurve: String(sess.speedCurve || 'normal'),
      ducking: normDucking(sess.ducking),
      markers: normMarkers(sess.markers),
      capStyle: String(sess.capStyle || 'bold-capcut'),
      captionBandY: round3(clamp(sess.captionBandY != null ? Number(sess.captionBandY) : 0.54, 0.2, 0.85)),
      pitchSemitones: round3(clamp(sess.pitchSemitones != null ? Number(sess.pitchSemitones) : 0, -12, 12)),
      fadeCurve: String(sess.fadeCurve || 'linear'),
      playbackRate: round3(clamp(sess.playbackRate || 1, 0.5, 2)),
      editedDurationSec: editedDurationSec,
      segments: ranges.map((r) => ({
        index: r.index,
        id: r.segment.id,
        label: r.segment.label,
        timelineStartSec: r.timelineStart,
        timelineEndSec: r.timelineEnd,
        sourceInSec: round3(r.segment.srcStart),
        sourceOutSec: round3(r.segment.srcEnd),
        durationSec: r.duration,
        muted: !!r.segment.muted
      })),
      audioTracks: tracks,
      audioClips: audioClips
    };
  }

  function sanitizeFilename(name, ext) {
    const base = String(name || 'soundfit-edit')
      .replace(/\.[^/.]+$/, '')
      .replace(/[^a-zA-Z0-9_-]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 48) || 'soundfit-edit';
    return base + ext;
  }

  function triggerDownload(blob, filename) {
    if (typeof document === 'undefined' || typeof URL === 'undefined') return false;
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => {
      try { URL.revokeObjectURL(url); } catch (e) { /* ignore */ }
    }, 60000);
    return true;
  }

  function downloadEDL(session, timelineState, customName) {
    const edl = buildEDL(session, timelineState);
    const blob = new Blob([JSON.stringify(edl, null, 2)], { type: 'application/json' });
    const filename = sanitizeFilename(customName || edl.source.name, '.edl.json');
    triggerDownload(blob, filename);
    return { edl, filename };
  }

  function buildAgentSummaryMarkdown(session, timelineState) {
    const edl = buildEDL(session, timelineState);
    const escMd = (v) => String(v == null ? '' : v).replace(/[\r\n]+/g, ' ').replace(/\|/g, '\\|');
    const presets = (typeof globalThis !== 'undefined' && globalThis.SFX_TIMELINE && globalThis.SFX_TIMELINE.VOICE_FX_PRESETS) || {};
    const fps = edl.source.fps || 30;
    const mutedTracks = new Set((edl.audioTracks || []).filter((t) => t.muted).map((t) => t.index));
    const activeClips = edl.audioClips.filter((c) => !c.muted && !mutedTracks.has(c.track)).sort((a, b) => a.startTimeSec - b.startTimeSec);
    const sfxCount = activeClips.filter((c) => c.layerType !== 'music').length;
    const musicCount = activeClips.filter((c) => c.layerType === 'music').length;
    const lines = [
      '# SOUNDFIT Agent Audio Mix Summary',
      '',
      `- **Source Video:** \`${edl.source.name}\` (${edl.source.width}x${edl.source.height} @ ${fps}fps, edited ${edl.editedDurationSec.toFixed(2)}s)`,
      `- **Mastering Target:** ${edl.mastering.targetLufs} LUFS integrated, ${edl.mastering.truePeakDbtp} dBTP ceiling`,
      `- **Video Voice Track:** ${edl.videoAudio.muted ? 'Muted' : Math.round(edl.videoAudio.volume * 100) + '% volume'} · Voice FX: \`${edl.videoAudio.voiceFx}\``,
      `- **Active Audio Layers:** ${sfxCount} SFX · ${musicCount} Music`,
      '',
      '## Chronological Audio Placement (SFX & Music)',
      '',
      '| # | Layer | File / Name | Start (s) | Frame | End (s) | Gain (dB) | Fade In / Out | Voice FX | Keyframes |',
      '| :-: | :---: | :--- | ---: | ---: | ---: | ---: | :---: | :--- | :--- |'
    ];
    if (!activeClips.length) {
      lines.push('| — | — | *(No unmuted SFX or Music clips placed)* | — | — | — | — | — | — | — |');
    } else {
      activeClips.forEach((c, i) => {
        const fxInfo = presets[c.voiceFx];
        const fxLabel = c.voiceFx && c.voiceFx !== 'none'
          ? `\`${escMd(c.voiceFx)}\`` + (fxInfo && fxInfo.ffmpegHint ? ` (${escMd(fxInfo.ffmpegHint)})` : '')
          : 'none';
        const kfText = c.keyframes && c.keyframes.length
          ? c.keyframes.map((k) => `${k.tSec.toFixed(2)}s:${k.gainDb > 0 ? '+' : ''}${k.gainDb}dB`).join(', ')
          : '—';
        lines.push(
          `| ${i + 1} | ${c.layerType.toUpperCase()} | \`${escMd((c.path && !c.path.startsWith('custom-')) ? c.path : (c.name || c.path))}\` | ${c.startTimeSec.toFixed(3)}s | f${String(c.startFrame).padStart(4, '0')} | ${c.endTimeSec.toFixed(3)}s | ${c.gainDb > 0 ? '+' : ''}${c.gainDb.toFixed(1)} dB | ${c.fadeInMs}ms / ${c.fadeOutMs}ms | ${fxLabel} | ${kfText} |`
        );
      });
    }
    if (edl.segments.length > 1 || (edl.segments[0] && (edl.segments[0].sourceInSec > 0 || edl.segments[0].sourceOutSec < edl.source.durationSec))) {
      lines.push('', '## Video Cuts / Trim Segments', '');
      edl.segments.forEach((s) => {
        lines.push(`- **${s.label}:** timeline ${s.timelineStartSec.toFixed(3)}s–${s.timelineEndSec.toFixed(3)}s ← source ${s.sourceInSec.toFixed(3)}s–${s.sourceOutSec.toFixed(3)}s${s.muted ? ' (muted)' : ''}`);
      });
    }
    return lines.join('\n') + '\n';
  }

  function downloadAgentSummary(session, timelineState, customName) {
    const md = buildAgentSummaryMarkdown(session, timelineState);
    const blob = new Blob([md], { type: 'text/markdown;charset=utf-8' });
    const filename = sanitizeFilename(customName || (session && session.source && session.source.name) || 'soundfit-mix', '.mix-summary.md');
    triggerDownload(blob, filename);
    return { markdown: md, filename };
  }

  function pickSupportedWebMMime() {
    if (typeof MediaRecorder === 'undefined') return '';
    const candidates = [
      'video/webm;codecs=vp9,opus',
      'video/webm;codecs=vp8,opus',
      'video/webm;codecs=vp9',
      'video/webm;codecs=vp8',
      'video/webm'
    ];
    for (let i = 0; i < candidates.length; i++) {
      if (MediaRecorder.isTypeSupported && MediaRecorder.isTypeSupported(candidates[i])) {
        return candidates[i];
      }
    }
    return '';
  }

  function seekElement(video, t) {
    return new Promise((resolve) => {
      const target = Math.max(0, Number(t) || 0);
      if (Math.abs(video.currentTime - target) < 0.015 && video.readyState >= 2) {
        resolve();
        return;
      }
      let settled = false;
      const done = () => {
        if (settled) return;
        settled = true;
        video.removeEventListener('seeked', done);
        clearTimeout(timer);
        resolve();
      };
      const timer = setTimeout(done, 700);
      video.addEventListener('seeked', done, { once: true });
      try {
        video.currentTime = target;
      } catch (e) {
        done();
      }
    });
  }

  /**
   * Real-time Canvas + Web Audio mix export to WebM (zero external dependencies).
   * Renders all kept video segments in order and mixes unmuted SFX_TIMELINE audio clips.
   */
  async function exportWebM(opts) {
    const { session, timeline, onProgress, signal, filename: customFilename } = opts || {};
    const timelineState = (opts && opts.timelineState) || (timeline && typeof timeline.getState === 'function' ? timeline.getState() : null);
    if (!session || !session.source || !session.source.src) {
      throw new Error('Load a video clip before exporting.');
    }
    if (typeof document === 'undefined' || typeof MediaRecorder === 'undefined') {
      throw new Error('WebM export requires a browser with MediaRecorder support.');
    }
    const mimeType = pickSupportedWebMMime();
    if (!mimeType) {
      throw new Error('This browser does not support WebM MediaRecorder export.');
    }

    const ranges = getSegmentTimelineRanges(session.segments);
    const totalDur = getEditedDuration(session.segments);
    if (!ranges.length || totalDur <= 0.02) {
      throw new Error('Nothing to export — keep at least one video segment.');
    }

    // Create an isolated clone video element so UI stays responsive
    let expVideo = null;
    let canvas = null;
    let maskScratch = null;
    let canvasStream = null;
    let audioCtx = null;
    let audioDest = null;
    let combinedStream = null;
    let recorder = null;
    let videoGainNode = null;
    let targetBus = null;
    let stoppedPromise = null;
    const fxChains = [];
    const scheduledSources = [];
    const chunks = [];
    let chosenMime = '';

    try {
      expVideo = document.createElement('video');
      expVideo.crossOrigin = (session.source.isLocal || String(session.source.src || '').startsWith('blob:')) ? null : 'anonymous';
      expVideo.preload = 'auto';
      expVideo.playsInline = true;
      expVideo.muted = false;
      expVideo.volume = clamp(session.videoVolume, 0, 1);
      expVideo.src = session.source.src;

      await new Promise((resolve, reject) => {
        if (signal && signal.aborted) { reject(new Error('Export cancelled')); return; }
        let settled = false;
        const done = (fn, arg) => {
          if (settled) return;
          settled = true;
          clearTimeout(timer);
          expVideo.removeEventListener('loadeddata', onOk);
          expVideo.removeEventListener('error', onErr);
          if (signal) signal.removeEventListener('abort', onAbort);
          fn(arg);
        };
        const onOk = () => done(resolve);
        const onErr = () => done(reject, new Error('Could not load source video for export'));
        const onAbort = () => done(reject, new Error('Export cancelled'));
        const timer = setTimeout(() => done(reject, new Error('Timed out loading source video for export')), 20000);
        expVideo.addEventListener('loadeddata', onOk, { once: true });
        expVideo.addEventListener('error', onErr, { once: true });
        if (signal) signal.addEventListener('abort', onAbort, { once: true });
        if (expVideo.readyState >= 2) onOk();
      });

      const outW = expVideo.videoWidth || session.source.width || 720;
      const outH = expVideo.videoHeight || session.source.height || 1280;
      const fps = session.source.fps || 30;

      canvas = document.createElement('canvas');
      canvas.width = outW;
      canvas.height = outH;
      maskScratch = { frameCanvas: document.createElement('canvas'), maskCanvas: document.createElement('canvas') };
      const ctx2d = canvas.getContext('2d', { alpha: false });
      const useRvfc = typeof expVideo.requestVideoFrameCallback === 'function';
      canvasStream = canvas.captureStream(useRvfc ? 0 : fps);
      const canvasVideoTrack = canvasStream.getVideoTracks()[0] || null;
      const requestCanvasFrame = () => {
        if (useRvfc && canvasVideoTrack && typeof canvasVideoTrack.requestFrame === 'function') {
          try { canvasVideoTrack.requestFrame(); } catch (e) {}
        }
      };

      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      audioCtx = AudioCtx ? new AudioCtx() : null;
      const tracks = [...canvasStream.getVideoTracks()];
      let preparedClips = [];

      if (audioCtx) {
        if (audioCtx.state === 'suspended') {
          try { await audioCtx.resume(); } catch (e) {}
        }
        audioDest = audioCtx.createMediaStreamDestination();
        const masterBus = createMasterLimiter(audioCtx, audioDest);
        targetBus = masterBus ? masterBus.input : audioDest;

        try {
          const mediaSrc = audioCtx.createMediaElementSource(expVideo);
          videoGainNode = audioCtx.createGain();
          videoGainNode.gain.value = clamp(session.videoVolume, 0, 1);
          mediaSrc.connect(videoGainNode);
          if (timeline && typeof timeline.connectVoiceFxChain === 'function' && session.videoVoiceFx && session.videoVoiceFx !== 'none') {
            const vfx = timeline.connectVoiceFxChain(audioCtx, videoGainNode, targetBus, session.videoVoiceFx);
            if (vfx) fxChains.push(vfx);
          } else {
            videoGainNode.connect(targetBus);
          }
          expVideo.muted = false;
          expVideo.volume = 1;
        } catch (e) {
          expVideo.muted = true;
        }

        if (timeline && typeof timeline.getAudioBuffer === 'function' && timelineState && Array.isArray(timelineState.clips)) {
          const activeClips = timelineState.clips.filter((clip) => {
            if (clip.muted) return false;
            const tr = timelineState.tracks && timelineState.tracks[clip.track || 0];
            return !(tr && tr.muted);
          });
          const uniquePaths = [...new Set(activeClips.map((c) => c.path).filter(Boolean))];
          const bufMap = new Map();
          await Promise.all(uniquePaths.map(async (pth) => {
            try {
              const b = await timeline.getAudioBuffer(pth);
              if (b) bufMap.set(pth, b);
            } catch (e) {}
          }));
          if (signal && signal.aborted) throw new Error('Export cancelled');
          for (const clip of activeClips) {
            const buf = bufMap.get(clip.path);
            if (buf) preparedClips.push({ clip, buf });
          }
        }
        tracks.push(...audioDest.stream.getAudioTracks());
      }

      combinedStream = new MediaStream(tracks);
      const mimeCandidates = [
        'video/webm;codecs=vp9,opus',
        'video/webm;codecs=vp8,opus',
        'video/webm'
      ];
      chosenMime = mimeCandidates.find((m) => MediaRecorder.isTypeSupported(m)) || '';
      recorder = chosenMime
        ? new MediaRecorder(combinedStream, { mimeType: chosenMime, videoBitsPerSecond: 6_000_000 })
        : new MediaRecorder(combinedStream);

      recorder.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) chunks.push(ev.data);
      };
      stoppedPromise = new Promise((resolve) => {
        recorder.onstop = resolve;
        recorder.onerror = resolve;
      });

      await seekElement(expVideo, ranges[0].segment.srcStart);
      drawFrameWithProps(ctx2d, expVideo, outW, outH, session, 0, ranges[0].duration, maskScratch);
      requestCanvasFrame();

      recorder.start(150);
      if (typeof onProgress === 'function') onProgress(0.02, 'Mixing audio & recording…');

      const scheduleSegmentAudio = (r) => {
        const segSources = [];
        if (!audioCtx || !targetBus || !preparedClips.length) return segSources;
        const t0 = audioCtx.currentTime + 0.015;
        for (const { clip, buf } of preparedClips) {
          const clipStart = Math.max(0, Number(clip.startTime) || 0);
          const baseOffset = Math.max(0, Number(clip.trimStart) || 0);
          const basePlayDur = Math.max(0.01, Math.min(Number(clip.duration) || buf.duration, buf.duration - baseOffset));
          const clipEnd = clipStart + basePlayDur;
          const ovStart = Math.max(r.timelineStart, clipStart);
          const ovEnd = Math.min(r.timelineEnd, clipEnd);
          const ovDur = ovEnd - ovStart;
          if (ovDur <= 0.005) continue;

          const clipElapsed = ovStart - clipStart;
          const offset = baseOffset + clipElapsed;
          const playDur = Math.max(0.005, Math.min(ovDur, buf.duration - offset));
          const startAt = t0 + (ovStart - r.timelineStart);

          const srcNode = audioCtx.createBufferSource();
          srcNode.buffer = buf;
          const kfGain = audioCtx.createGain();
          const fadeGain = audioCtx.createGain();
          const tr = timelineState.tracks && timelineState.tracks[clip.track || 0];
          const trackVol = tr ? tr.volume : 0.85;
          const targetGain = trackVol * dbToLinear(clip.gainDb || 0);

          kfGain.gain.setValueAtTime(targetGain, startAt);
          if (Array.isArray(clip.keyframes) && clip.keyframes.length) {
            const sortedKfs = clip.keyframes.slice().sort((a, b) => (Number(a.t) || 0) - (Number(b.t) || 0));
            for (const kf of sortedKfs) {
              if (Number.isFinite(kf.t) && kf.t >= clipElapsed && kf.t <= clipElapsed + playDur) {
                kfGain.gain.linearRampToValueAtTime(trackVol * dbToLinear(kf.gainDb), startAt + (kf.t - clipElapsed));
              }
            }
          }
          applyClipFadeEnvelope(fadeGain.gain, 1, startAt, clipElapsed + playDur, clip.fadeInMs, clip.fadeOutMs, clipElapsed);

          srcNode.connect(kfGain);
          kfGain.connect(fadeGain);
          if (timeline && typeof timeline.connectVoiceFxChain === 'function' && clip.voiceFx && clip.voiceFx !== 'none') {
            const fx = timeline.connectVoiceFxChain(audioCtx, fadeGain, targetBus, clip.voiceFx);
            if (fx) fxChains.push(fx);
          } else {
            fadeGain.connect(targetBus);
          }
          srcNode.start(startAt, offset, playDur);
          scheduledSources.push(srcNode);
          segSources.push(srcNode);
        }
        return segSources;
      };

      let lastProgressAt = 0;
      for (let i = 0; i < ranges.length; i++) {
        if (signal && signal.aborted) throw new Error('Export cancelled');
        const r = ranges[i];
        if (i > 0) {
          if (recorder.state === 'recording') { try { recorder.pause(); } catch (e) {} }
          if (audioCtx && audioCtx.state === 'running') { try { await audioCtx.suspend(); } catch (e) {} }
          await seekElement(expVideo, r.segment.srcStart);
        }
        if (videoGainNode) {
          videoGainNode.gain.value = (session.videoMuted || r.segment.muted) ? 0 : clamp(session.videoVolume, 0, 1);
        } else {
          expVideo.muted = true;
        }
        if (i > 0) {
          if (audioCtx && audioCtx.state === 'suspended') { try { await audioCtx.resume(); } catch (e) {} }
          if (recorder.state === 'paused') { try { recorder.resume(); } catch (e) {} }
        }
        const segSources = scheduleSegmentAudio(r);
        await expVideo.play();

        await new Promise((resolve, reject) => {
          let rafId = 0;
          let rvfcId = 0;
          let watchdogId = 0;
          let lastDrawnTime = -1;
          let doneFlag = false;
          const finish = (err) => {
            if (doneFlag) return;
            doneFlag = true;
            if (rafId) cancelAnimationFrame(rafId);
            if (rvfcId && typeof expVideo.cancelVideoFrameCallback === 'function') {
              try { expVideo.cancelVideoFrameCallback(rvfcId); } catch (e) {}
            }
            if (watchdogId) clearTimeout(watchdogId);
            expVideo.removeEventListener('timeupdate', onTimeCheck);
            expVideo.pause();
            if (err) reject(err); else resolve();
          };
          const endTol = Math.min(0.008, 0.5 / fps);
          const drawCurrent = () => {
            if (expVideo.currentTime !== lastDrawnTime) {
              const segLocalT = clamp(expVideo.currentTime - r.segment.srcStart, 0, r.duration);
              drawFrameWithProps(ctx2d, expVideo, outW, outH, session, segLocalT, r.duration, maskScratch);
              requestCanvasFrame();
              lastDrawnTime = expVideo.currentTime;
            }
            const nowP = performance.now();
            if (typeof onProgress === 'function' && nowP - lastProgressAt >= 80) {
              lastProgressAt = nowP;
              const segElapsed = clamp(expVideo.currentTime - r.segment.srcStart, 0, r.duration);
              const curTl = r.timelineStart + segElapsed;
              const prog = clamp(curTl / totalDur, 0.02, 0.99);
              onProgress(prog, 'Mixing & recording · ' + formatTimecode(curTl) + ' / ' + formatTimecode(totalDur));
            }
          };
          const onTimeCheck = () => {
            if (doneFlag) return;
            if (signal && signal.aborted) { finish(new Error('Export cancelled')); return; }
            if (expVideo.currentTime >= r.segment.srcEnd - endTol || expVideo.ended) {
              finish();
            }
          };
          const step = () => {
            if (doneFlag) return;
            if (signal && signal.aborted) { finish(new Error('Export cancelled')); return; }
            drawCurrent();
            if (expVideo.currentTime >= r.segment.srcEnd - endTol || expVideo.ended) {
              finish();
              return;
            }
            if (useRvfc) {
              rvfcId = expVideo.requestVideoFrameCallback(step);
            } else {
              rafId = requestAnimationFrame(step);
            }
          };
          expVideo.addEventListener('timeupdate', onTimeCheck);
          watchdogId = setTimeout(() => finish(), Math.ceil((r.duration + 0.35) * 1000));
          if (useRvfc) {
            rvfcId = expVideo.requestVideoFrameCallback(step);
          } else {
            rafId = requestAnimationFrame(step);
          }
        });
        for (const s of segSources) {
          try { s.stop(); s.disconnect(); } catch (e) {}
        }
      }
    } finally {
      for (const s of scheduledSources) {
        try { s.stop(); s.disconnect(); } catch (e) {}
      }
      for (const fx of fxChains) {
        try { if (fx && typeof fx.dispose === 'function') fx.dispose(); } catch (e) {}
      }
      if (recorder && recorder.state !== 'inactive') {
        try { recorder.stop(); } catch (e) {}
      }
      if (stoppedPromise) {
        await Promise.race([stoppedPromise, new Promise((r) => setTimeout(r, 3000))]);
      }
      if (audioDest) {
        audioDest._preparedClips = null;
        if (audioDest.stream) audioDest.stream.getTracks().forEach((t) => { try { t.stop(); } catch (e) {} });
      }
      if (canvasStream) canvasStream.getTracks().forEach((t) => { try { t.stop(); } catch (e) {} });
      if (combinedStream) combinedStream.getTracks().forEach((t) => { try { t.stop(); } catch (e) {} });
      if (expVideo) {
        try { expVideo.pause(); expVideo.removeAttribute('src'); expVideo.load(); } catch (e) {}
      }
      if (canvas) { canvas.width = 0; canvas.height = 0; }
      if (maskScratch) {
        maskScratch.frameCanvas.width = 0; maskScratch.frameCanvas.height = 0;
        maskScratch.maskCanvas.width = 0; maskScratch.maskCanvas.height = 0;
        maskScratch = null;
      }
      if (audioCtx) {
        try { await audioCtx.close(); } catch (e) {}
      }
    }

    if (signal && signal.aborted) { throw new Error('Export cancelled.'); }
    if (typeof onProgress === 'function') onProgress(1, 'Done!');
    const finalMime = chosenMime || 'video/webm';
    const blob = new Blob(chunks, { type: finalMime });
    const filename = sanitizeFilename(customFilename || session.source.name, '.webm');
    return { blob, filename, mimeType: finalMime, durationSec: totalDur };
  }

  return {
    MIN_SEGMENT_SEC,
    EDL_SCHEMA,
    formatTimecode,
    createFullSegments,
    cloneSegments,
    createSession,
    getEditedDuration,
    getSegmentTimelineRanges,
    timelineToSource,
    sourceToTimeline,
    trimSegment,
    trimInAtPlayhead,
    trimOutAtPlayhead,
    splitAtTime,
    splitSegmentAt,
    deleteSegment,
    toggleSegmentMute,
    pushHistory,
    undoSegments,
    redoSegments,
    buildSegmentBoundaryEvents,
    AGENT_SCHEMA,
    buildEDL,
    downloadEDL,
    buildAgentSummaryMarkdown,
    downloadAgentSummary,
    sanitizeFilename,
    applyClipFadeEnvelope,
    createMasterLimiter,
    normalizeTransform,
    normalizeGrade,
    buildCssTransform,
    buildCssFilter,
    drawFrameWithProps,
    triggerDownload,
    pickSupportedWebMMime,
    exportWebM
  };
});
