/**
 * SOUNDFIT CapCut-Parity Feature Helpers
 * Pure UMD module (zero external deps, Node unit-testable + browser global).
 * Provides compositing/masks, transitions, speed curves, caption styles,
 * fade curves, auto-ducking envelopes, beat markers, attributes clipboard,
 * shortcut legend, and on-demand 0-10 swarm badge formatting.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.SFX_CAPCUT = factory();
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  const BLEND_MODES = [
    'normal', 'multiply', 'screen', 'overlay',
    'soft-light', 'hard-light', 'darken', 'lighten', 'difference'
  ];

  const MASK_SHAPES = [
    'none', 'circle', 'rounded', 'split-left', 'split-right', 'cinematic-21x9'
  ];

  const TRANSITIONS = [
    { id: 'none', label: 'None' },
    { id: 'fade-black', label: 'Fade Black' },
    { id: 'fade-white', label: 'Fade White' },
    { id: 'cross-dissolve', label: 'Cross Dissolve' },
    { id: 'zoom-in', label: 'Zoom In' },
    { id: 'zoom-out', label: 'Zoom Out' },
    { id: 'slide-left', label: 'Slide Left' },
    { id: 'slide-right', label: 'Slide Right' },
    { id: 'wipe-left', label: 'Wipe Left' },
    { id: 'flash', label: 'Flash' }
  ];
  const TRANSITION_IDS = new Set(TRANSITIONS.map((t) => t.id));

  const SPEED_CURVES = {
    normal:     { id: 'normal',     label: 'Normal',    knots: [[0, 1.0], [1, 1.0]] },
    montage:    { id: 'montage',    label: 'Montage',   knots: [[0, 1.6], [0.22, 1.6], [0.38, 0.55], [0.65, 0.55], [0.82, 1.8], [1, 1.2]] },
    hero:       { id: 'hero',       label: 'Hero',      knots: [[0, 1.0], [0.30, 1.5], [0.50, 0.40], [0.70, 1.5], [1, 1.0]] },
    bullet:     { id: 'bullet',     label: 'Bullet',    knots: [[0, 2.0], [0.25, 0.45], [0.75, 0.45], [1, 2.0]] },
    'jump-cut': { id: 'jump-cut',   label: 'Jump Cut',  knots: [[0, 1.0], [0.24, 1.0], [0.25, 2.0], [0.49, 2.0], [0.50, 0.6], [0.75, 0.6], [0.76, 1.6], [1, 1.0]] },
    'flash-in': { id: 'flash-in',   label: 'Flash In',  knots: [[0, 2.0], [0.18, 1.7], [0.42, 0.65], [1, 1.0]] },
    'flash-out':{ id: 'flash-out',  label: 'Flash Out', knots: [[0, 1.0], [0.58, 0.65], [0.82, 1.7], [1, 2.0]] }
  };

  const CAPTION_STYLES = {
    'bold-capcut': {
      id: 'bold-capcut', label: 'Bold CapCut',
      fontFamily: 'var(--display)', fontWeight: '900', textTransform: 'uppercase',
      color: '#FFFFFF', bg: 'transparent', border: 'none', radius: '0px', padding: '0px',
      shadow: '0 2px 0 #000, -1px -1px 0 #000, 1px -1px 0 #000, -1px 1px 0 #000, 1px 1px 0 #000, 0 4px 12px rgba(0,0,0,.85)',
      curBg: 'rgba(88,204,2,.92)', curColor: '#0A1C00'
    },
    'hormozi-pop': {
      id: 'hormozi-pop', label: 'Hormozi Pop',
      fontFamily: 'var(--display)', fontWeight: '900', textTransform: 'uppercase',
      color: '#FFE600', bg: 'transparent', border: 'none', radius: '0px', padding: '0px',
      shadow: '0 3px 0 #000, -2px -2px 0 #000, 2px -2px 0 #000, -2px 2px 0 #000, 2px 2px 0 #000, 0 6px 18px rgba(0,0,0,.9)',
      curBg: '#22C55E', curColor: '#041B0B'
    },
    'editorial-serif': {
      id: 'editorial-serif', label: 'Editorial Serif',
      fontFamily: 'Georgia, "Times New Roman", serif', fontWeight: '700', textTransform: 'none',
      color: '#FAF7F0', bg: 'rgba(12,12,12,.58)', border: '1px solid rgba(250,247,240,.22)', radius: '8px', padding: '4px 10px',
      shadow: '0 2px 10px rgba(0,0,0,.55)',
      curBg: 'rgba(240,168,90,.28)', curColor: '#FFE2B8'
    },
    'neon-outline': {
      id: 'neon-outline', label: 'Neon Outline',
      fontFamily: 'var(--mono)', fontWeight: '800', textTransform: 'uppercase',
      color: '#67E8F9', bg: 'rgba(4,16,24,.45)', border: '1px solid rgba(103,232,249,.45)', radius: '6px', padding: '3px 8px',
      shadow: '0 0 10px rgba(6,182,212,.9), 0 0 22px rgba(6,182,212,.55), 0 2px 4px rgba(0,0,0,.9)',
      curBg: 'rgba(236,72,153,.35)', curColor: '#FCE7F3'
    },
    'minimal-pill': {
      id: 'minimal-pill', label: 'Minimal Pill',
      fontFamily: 'var(--body)', fontWeight: '800', textTransform: 'none',
      color: '#111815', bg: 'rgba(255,255,255,.94)', border: '1px solid rgba(0,0,0,.1)', radius: '999px', padding: '4px 12px',
      shadow: 'none',
      curBg: '#111815', curColor: '#FFFFFF'
    },
    'box-highlight': {
      id: 'box-highlight', label: 'Box Highlight',
      fontFamily: 'var(--display)', fontWeight: '800', textTransform: 'uppercase',
      color: '#FFFFFF', bg: 'rgba(10,16,12,.86)', border: '1.5px solid rgba(88,204,2,.55)', radius: '7px', padding: '4px 9px',
      shadow: '0 4px 16px rgba(0,0,0,.5)',
      curBg: '#58CC02', curColor: '#0A1C00'
    }
  };

  const FADE_CURVES = [
    { id: 'linear', label: 'Linear' },
    { id: 'log', label: 'Log' },
    { id: 's-curve', label: 'S-Curve' }
  ];
  const FADE_CURVE_IDS = new Set(FADE_CURVES.map((f) => f.id));

  const SHORTCUTS = [
    { keys: 'Space', label: 'Play / Pause' },
    { keys: 'J / K / L', label: 'Shuttle back / pause / forward (1×→1.5×→2×)' },
    { keys: '← / →', label: 'Step backward / forward 1 frame' },
    { keys: 'I / O', label: 'Trim segment In / Out at playhead' },
    { keys: 'S', label: 'Split selected SFX clip or video at playhead' },
    { keys: 'B', label: 'Drop beat / edit marker at playhead' },
    { keys: '[ / ]', label: 'Jump to previous / next marker' },
    { keys: 'F', label: 'Capture freeze frame snapshot' },
    { keys: 'M', label: 'Mute selected clip or video audio' },
    { keys: 'Del / Bksp', label: 'Delete selected SFX clip or keyframe' },
    { keys: 'Ctrl / Cmd + Z', label: 'Undo' },
    { keys: 'Ctrl / Cmd + Shift + Z', label: 'Redo' },
    { keys: '?', label: 'Open / close this shortcuts cheatsheet' }
  ];

  const COMPOSITING_DEFAULTS = Object.freeze({
    opacity: 1,
    blendMode: 'normal',
    flipH: false,
    flipV: false,
    blurPx: 0,
    maskShape: 'none',
    maskFeather: 0
  });

  const DUCKING_DEFAULTS = Object.freeze({
    enabled: false,
    amountDb: -8,
    attackS: 0.15,
    releaseS: 0.35
  });

  function clamp(v, lo, hi) {
    const n = Number(v);
    if (!Number.isFinite(n)) return lo;
    return Math.max(lo, Math.min(hi, n));
  }

  function round3(v) {
    return Math.round((Number(v) || 0) * 1000) / 1000;
  }

  function normalizeCompositing(c) {
    const src = (c && typeof c === 'object') ? c : {};
    const blend = BLEND_MODES.includes(String(src.blendMode || '')) ? String(src.blendMode) : 'normal';
    const mask = MASK_SHAPES.includes(String(src.maskShape || '')) ? String(src.maskShape) : 'none';
    return {
      opacity: round3(clamp(src.opacity != null ? src.opacity : 1, 0, 1)),
      blendMode: blend,
      flipH: !!src.flipH,
      flipV: !!src.flipV,
      blurPx: round3(clamp(src.blurPx != null ? src.blurPx : 0, 0, 20)),
      maskShape: mask,
      maskFeather: round3(clamp(src.maskFeather != null ? src.maskFeather : 0, 0, 40))
    };
  }

  function buildMaskClipPath(shape, featherPx) {
    const s = MASK_SHAPES.includes(shape) ? shape : 'none';
    const insetPad = featherPx > 0 ? Math.min(4, round3(featherPx * 0.04)) : 0;
    if (s === 'circle') return 'circle(' + (48 - insetPad) + '% at 50% 50%)';
    if (s === 'rounded') return 'inset(' + (4 + insetPad) + '% round 16%)';
    if (s === 'split-left') return 'inset(0 50% 0 0)';
    if (s === 'split-right') return 'inset(0 0 0 50%)';
    if (s === 'cinematic-21x9') return 'inset(12% 0 12% 0)';
    return 'none';
  }

  function buildMaskMaskCss(shape, featherPx) {
    const s = MASK_SHAPES.includes(shape) ? shape : 'none';
    const f = clamp(featherPx, 0, 40);
    if (s === 'none' || f <= 0) return 'none';
    if (s === 'circle') {
      const inner = Math.max(20, 48 - f * 0.55);
      return 'radial-gradient(circle at 50% 50%, #000 ' + inner + '%, transparent 50%)';
    }
    if (s === 'split-left') {
      const stop = Math.max(25, 50 - f * 0.4);
      return 'linear-gradient(to right, #000 ' + stop + '%, transparent 50%)';
    }
    if (s === 'split-right') {
      const stop = Math.min(75, 50 + f * 0.4);
      return 'linear-gradient(to right, transparent 50%, #000 ' + stop + '%)';
    }
    if (s === 'cinematic-21x9') {
      const edge = 12 + f * 0.25;
      return 'linear-gradient(to bottom, transparent 12%, #000 ' + edge + '%, #000 ' + (100 - edge) + '%, transparent 88%)';
    }
    return 'none';
  }

  function normalizeTransition(tr) {
    const src = (tr && typeof tr === 'object') ? tr : {};
    const inId = TRANSITION_IDS.has(String(src.in || '')) ? String(src.in) : 'none';
    const outId = TRANSITION_IDS.has(String(src.out || '')) ? String(src.out) : 'none';
    return {
      in: inId,
      out: outId,
      durS: round3(clamp(src.durS != null ? src.durS : 0.4, 0.15, 1.5))
    };
  }

  function evalSingleTransition(kind, progress01, isOut) {
    const p = clamp(progress01, 0, 1); // 0 = edge of clip, 1 = settled
    const eased = 1 - Math.pow(1 - p, 2);
    const inv = 1 - eased;
    const out = { opacity: 1, scale: 1, txPct: 0, wipePct: 0, overlayColor: '', overlayAlpha: 0 };
    if (kind === 'none') return out;
    if (kind === 'fade-black') { out.overlayColor = '#000000'; out.overlayAlpha = round3(inv); return out; }
    if (kind === 'fade-white') { out.overlayColor = '#FFFFFF'; out.overlayAlpha = round3(inv); return out; }
    if (kind === 'flash') { out.overlayColor = '#FFFFFF'; out.overlayAlpha = round3(Math.pow(inv, 2)); out.scale = round3(1 + inv * 0.06); return out; }
    if (kind === 'cross-dissolve') { out.opacity = round3(eased); return out; }
    if (kind === 'zoom-in') { out.opacity = round3(Math.min(1, eased * 1.15)); out.scale = round3(isOut ? 1 + inv * 0.35 : 0.72 + eased * 0.28); return out; }
    if (kind === 'zoom-out') { out.opacity = round3(Math.min(1, eased * 1.15)); out.scale = round3(isOut ? 1 - inv * 0.25 : 1.35 - eased * 0.35); return out; }
    if (kind === 'slide-left') { out.txPct = round3((isOut ? -1 : 1) * inv * 45); out.opacity = round3(Math.min(1, eased * 1.2)); return out; }
    if (kind === 'slide-right') { out.txPct = round3((isOut ? 1 : -1) * inv * 45); out.opacity = round3(Math.min(1, eased * 1.2)); return out; }
    if (kind === 'wipe-left') { out.wipePct = round3(inv * 100); return out; }
    return out;
  }

  function evalTransitionAt(localT, clipDurSec, tr) {
    const nt = normalizeTransition(tr);
    const dur = Math.max(0.05, Number(clipDurSec) || 0.05);
    const effDur = Math.min(nt.durS, dur * 0.48);
    const t = clamp(localT, 0, dur);
    if (nt.in !== 'none' && t < effDur) {
      return evalSingleTransition(nt.in, t / effDur, false);
    }
    if (nt.out !== 'none' && t > dur - effDur) {
      return evalSingleTransition(nt.out, (dur - t) / effDur, true);
    }
    return { opacity: 1, scale: 1, txPct: 0, wipePct: 0, overlayColor: '', overlayAlpha: 0 };
  }

  function normalizeSpeedCurveId(id) {
    const key = String(id || 'normal');
    return Object.prototype.hasOwnProperty.call(SPEED_CURVES, key) ? key : 'normal';
  }

  function evalSpeedCurve(normT, id) {
    const curve = SPEED_CURVES[normalizeSpeedCurveId(id)];
    const pts = curve.knots;
    const x = clamp(normT, 0, 1);
    for (let i = 0; i < pts.length - 1; i++) {
      const a = pts[i], b = pts[i + 1];
      if (x <= b[0] || i === pts.length - 2) {
        const span = Math.max(1e-6, b[0] - a[0]);
        const frac = clamp((x - a[0]) / span, 0, 1);
        return round3(clamp(a[1] + (b[1] - a[1]) * frac, 0.25, 4));
      }
    }
    return 1;
  }

  function buildSpeedCurveSvgPoints(id, w, h) {
    const width = Math.max(20, Number(w) || 180);
    const height = Math.max(16, Number(h) || 44);
    const samples = 24;
    const pts = [];
    for (let i = 0; i <= samples; i++) {
      const u = i / samples;
      const spd = evalSpeedCurve(u, id); // 0.4..2.0 typical
      const px = round3(u * width);
      const normY = clamp((spd - 0.35) / 1.75, 0, 1);
      const py = round3(height - 4 - normY * (height - 8));
      pts.push(px + ',' + py);
    }
    return pts.join(' ');
  }

  function normalizeCaptionStyle(id) {
    const key = String(id || 'bold-capcut');
    return Object.prototype.hasOwnProperty.call(CAPTION_STYLES, key) ? key : 'bold-capcut';
  }

  function getCaptionStyleDef(id) {
    return CAPTION_STYLES[normalizeCaptionStyle(id)];
  }

  function normalizeFadeCurve(id) {
    const key = String(id || 'linear');
    return FADE_CURVE_IDS.has(key) ? key : 'linear';
  }

  function evalFadeCurve(normX, id) {
    const x = clamp(normX, 0, 1);
    const kind = normalizeFadeCurve(id);
    if (kind === 'log') return round3(Math.log10(1 + 9 * x));
    if (kind === 's-curve') return round3(x * x * (3 - 2 * x));
    return round3(x);
  }

  function normalizeDucking(d) {
    const src = (d && typeof d === 'object') ? d : {};
    return {
      enabled: !!src.enabled,
      amountDb: round3(clamp(src.amountDb != null ? src.amountDb : -8, -18, -2)),
      attackS: round3(clamp(src.attackS != null ? src.attackS : 0.15, 0.02, 1)),
      releaseS: round3(clamp(src.releaseS != null ? src.releaseS : 0.35, 0.05, 2))
    };
  }

  function wordsToSpeechIntervals(words, gapMergeS) {
    if (!Array.isArray(words) || !words.length) return [];
    const merge = Number.isFinite(Number(gapMergeS)) ? Number(gapMergeS) : 0.28;
    const raw = words
      .map((w) => [Number(w.start), Number(w.end)])
      .filter((p) => Number.isFinite(p[0]) && Number.isFinite(p[1]) && p[1] > p[0])
      .sort((a, b) => a[0] - b[0]);
    if (!raw.length) return [];
    const out = [raw[0].slice()];
    for (let i = 1; i < raw.length; i++) {
      const prev = out[out.length - 1];
      if (raw[i][0] <= prev[1] + merge) prev[1] = Math.max(prev[1], raw[i][1]);
      else out.push(raw[i].slice());
    }
    return out;
  }

  function computeAutoDuckGain(tSec, intervals, duckCfg) {
    const cfg = normalizeDucking(duckCfg);
    if (!cfg.enabled || !Array.isArray(intervals) || !intervals.length) return 1;
    const t = Number(tSec) || 0;
    const duckLin = Math.pow(10, cfg.amountDb / 20);
    let minGain = 1;
    for (let i = 0; i < intervals.length; i++) {
      const st = Number(intervals[i][0]);
      const en = Number(intervals[i][1]);
      if (!Number.isFinite(st) || !Number.isFinite(en)) continue;
      if (t >= st && t <= en) return round3(duckLin);
      if (t >= st - cfg.attackS && t < st) {
        const f = (t - (st - cfg.attackS)) / cfg.attackS;
        minGain = Math.min(minGain, 1 - f * (1 - duckLin));
      } else if (t > en && t <= en + cfg.releaseS) {
        const f = (t - en) / cfg.releaseS;
        minGain = Math.min(minGain, duckLin + f * (1 - duckLin));
      }
    }
    return round3(clamp(minGain, 0.05, 1));
  }

  function normalizeMarkers(list) {
    if (!Array.isArray(list)) return [];
    return list
      .filter((m) => m && Number.isFinite(Number(m.t)))
      .map((m, i) => ({
        id: String(m.id || ('mk-' + i)).slice(0, 32),
        t: round3(Math.max(0, Number(m.t))),
        label: String(m.label || 'Marker').slice(0, 40),
        color: /^#[0-9a-f]{3,8}$/i.test(String(m.color || '')) ? String(m.color) : '#F59E0B'
      }))
      .sort((a, b) => a.t - b.t);
  }

  function addMarker(list, tSec, label, color) {
    const clean = normalizeMarkers(list);
    const t = round3(Math.max(0, Number(tSec) || 0));
    const dupIdx = clean.findIndex((m) => Math.abs(m.t - t) < 0.04);
    if (dupIdx >= 0) return clean;
    clean.push({
      id: 'mk-' + Math.round(t * 1000),
      t,
      label: String(label || ('M' + (clean.length + 1))).slice(0, 40),
      color: color || '#F59E0B'
    });
    clean.sort((a, b) => a.t - b.t);
    return clean;
  }

  function removeMarkerAt(list, idx) {
    const clean = normalizeMarkers(list);
    if (Number.isInteger(idx) && idx >= 0 && idx < clean.length) clean.splice(idx, 1);
    return clean;
  }

  function findAdjacentMarker(list, tSec, dir) {
    const clean = normalizeMarkers(list);
    if (!clean.length) return null;
    const t = Number(tSec) || 0;
    if (dir < 0) {
      for (let i = clean.length - 1; i >= 0; i--) {
        if (clean[i].t < t - 0.05) return clean[i];
      }
      return clean[0];
    }
    for (let i = 0; i < clean.length; i++) {
      if (clean[i].t > t + 0.05) return clean[i];
    }
    return clean[clean.length - 1];
  }

  function createAttributesClipboard() {
    let saved = null;
    return {
      hasData: () => saved !== null,
      copy: (session) => {
        if (!session) return null;
        const clone = (v) => (v == null ? v : JSON.parse(JSON.stringify(v)));
        saved = {
          videoGrade: clone(session.videoGrade),
          videoTransform: clone(session.videoTransform),
          compositing: normalizeCompositing(session.compositing),
          transition: normalizeTransition(session.transition),
          speedCurve: normalizeSpeedCurveId(session.speedCurve),
          fadeCurve: normalizeFadeCurve(session.fadeCurve),
          capStyle: normalizeCaptionStyle(session.capStyle),
          captionBandY: clamp(session.captionBandY != null ? session.captionBandY : 0.54, 0.2, 0.85),
          pitchSemitones: clamp(session.pitchSemitones != null ? session.pitchSemitones : 0, -12, 12)
        };
        return clone(saved);
      },
      paste: (session) => {
        if (!saved || !session) return false;
        const clone = (v) => (v == null ? v : JSON.parse(JSON.stringify(v)));
        if (saved.videoGrade) session.videoGrade = clone(saved.videoGrade);
        if (saved.videoTransform) session.videoTransform = clone(saved.videoTransform);
        session.compositing = normalizeCompositing(saved.compositing);
        session.transition = normalizeTransition(saved.transition);
        session.speedCurve = normalizeSpeedCurveId(saved.speedCurve);
        session.fadeCurve = normalizeFadeCurve(saved.fadeCurve);
        session.capStyle = normalizeCaptionStyle(saved.capStyle);
        session.captionBandY = saved.captionBandY;
        session.pitchSemitones = saved.pitchSemitones;
        return true;
      },
      clear: () => { saved = null; }
    };
  }

  function resolveSwarmBadge(activeCount, mode) {
    const n = Math.max(0, Math.min(10, Math.floor(Number(activeCount) || 0)));
    const m = String(mode || 'idle');
    if (n > 0) {
      return {
        count: n,
        isActive: true,
        label: 'Swarm · ' + n + ' active',
        title: n + ' specialist agent' + (n === 1 ? '' : 's') + ' active (on-demand 0–10)'
      };
    }
    if (m === 'connecting') {
      return { count: 0, isActive: false, label: 'Swarm · Connecting', title: 'Connecting to swarm relay' };
    }
    if (m === 'error') {
      return { count: 0, isActive: false, label: 'Swarm · Offline', title: 'Swarm relay offline (on-demand 0–10)' };
    }
    return {
      count: 0,
      isActive: false,
      label: 'Swarm · Idle',
      title: 'On-demand AI Swarm (0–10 agents — only summoned when needed)'
    };
  }

  return {
    BLEND_MODES,
    MASK_SHAPES,
    TRANSITIONS,
    SPEED_CURVES,
    CAPTION_STYLES,
    FADE_CURVES,
    SHORTCUTS,
    COMPOSITING_DEFAULTS,
    DUCKING_DEFAULTS,
    normalizeCompositing,
    buildMaskClipPath,
    buildMaskMaskCss,
    normalizeTransition,
    evalTransitionAt,
    normalizeSpeedCurveId,
    evalSpeedCurve,
    buildSpeedCurveSvgPoints,
    normalizeCaptionStyle,
    getCaptionStyleDef,
    normalizeFadeCurve,
    evalFadeCurve,
    normalizeDucking,
    wordsToSpeechIntervals,
    computeAutoDuckGain,
    normalizeMarkers,
    addMarker,
    removeMarkerAt,
    findAdjacentMarker,
    createAttributesClipboard,
    resolveSwarmBadge
  };
});
