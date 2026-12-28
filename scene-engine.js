/**
 * SOUNDFIT Declarative Scene / Infinite-Canvas Cutaway Engine (soundfit-scenes/v1)
 * Pure UMD module (zero external deps, Node unit-testable + browser global).
 * Renders plane-layered Dark-Mode Vox / Paper-Cutout / Kinetic Cutaways directly
 * inside the editor stage at any resolution (cqw / % coordinates) while keeping
 * the underlying A-roll video audio track playing seamlessly in sync.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.SFX_SCENE_ENGINE = factory();
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  const SCHEMA = 'soundfit-scenes/v1';

  const VALID_KINDS = new Set([
    'editorial-title', 'text',
    'bar-pillar',
    'card-stack',
    'starburst',
    'thermometer',
    'speech-bubble',
    'alert-triangle',
    'cutout',
    'polaroid',
    'polaroid-fan',
    'search-bar',
    'dashed-connector',
    'pixel-frill'
  ]);

  const BACKDROPS = {
    obsidian: '#0A0D0A',
    noir: '#0D1012',
    maroon: '#24030D',
    navy: '#09111F',
    moss: '#0B160F',
    paper: '#F4F1EA'
  };

  function clamp(v, lo, hi) {
    const n = Number(v);
    if (!Number.isFinite(n)) return lo;
    return Math.max(lo, Math.min(hi, n));
  }

  function round3(n) {
    return Math.round((Number(n) || 0) * 1000) / 1000;
  }

  function esc(s) {
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function safeColor(val, fallback) {
    const s = String(val == null ? '' : val).trim();
    if (/^#[0-9a-f]{3,8}$/i.test(s)) return s;
    if (/^rgba?\(\s*\d{1,3}\s*,\s*\d{1,3}\s*,\s*\d{1,3}(?:\s*,\s*(?:0|1|0?\.\d+))?\s*\)$/i.test(s)) return s;
    return fallback !== undefined ? fallback : '#CCFC16';
  }

  function finiteOrNull(v) {
    if (v === null || v === undefined || v === '') return null;
    const n = Number(v);
    return Number.isFinite(n) ? n : null;
  }

  function safeUrl(u) {
    const s = String(u || '').trim();
    if (!s) return '';
    if (typeof globalThis !== 'undefined' && globalThis.SFX_SCENE_ASSETS && typeof globalThis.SFX_SCENE_ASSETS === 'object') {
      const base = s.split(/[\\/]/).pop().toLowerCase();
      if (globalThis.SFX_SCENE_ASSETS[base]) return globalThis.SFX_SCENE_ASSETS[base];
      if (globalThis.SFX_SCENE_ASSETS[s.toLowerCase()]) return globalThis.SFX_SCENE_ASSETS[s.toLowerCase()];
    }
    if (/^(data:image\/(png|jpeg|jpg|webp|gif|svg\+xml);|blob:|https?:\/\/|assets\/|\.\/)/i.test(s)) {
      return s;
    }
    return '';
  }

  function easeOutCubic(u) {
    const t = clamp(u, 0, 1);
    return 1 - Math.pow(1 - t, 3);
  }

  function easeInOutQuad(u) {
    const t = clamp(u, 0, 1);
    return t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
  }

  function easeBackOut(u) {
    const t = clamp(u, 0, 1);
    const c1 = 1.70158;
    const c3 = c1 + 1;
    return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2);
  }

  function normalizeCamera(rawCam) {
    if (!Array.isArray(rawCam) || !rawCam.length) return [];
    const nonZero = [];
    for (const k of rawCam) {
      if (!k) continue;
      if (Number.isFinite(Number(k.panX)) && Math.abs(Number(k.panX)) > 1e-6) nonZero.push(Math.abs(Number(k.panX)));
      if (Number.isFinite(Number(k.panY)) && Math.abs(Number(k.panY)) > 1e-6) nonZero.push(Math.abs(Number(k.panY)));
    }
    const looksNorm = nonZero.length > 0 && nonZero.every((v) => v <= 0.6);
    return rawCam
      .filter((k) => k && Number.isFinite(Number(k.t)))
      .map((k) => ({
        t: Math.max(0, round3(Number(k.t))),
        scale: clamp(k.scale != null ? Number(k.scale) : 1, 0.4, 3.0),
        panX: clamp((Number(k.panX) || 0) * (looksNorm ? 100 : 1), -150, 150),
        panY: clamp((Number(k.panY) || 0) * (looksNorm ? 100 : 1), -150, 150),
        rot: clamp(Number(k.rot != null ? k.rot : (k.rotateDeg || 0)), -25, 25)
      }))
      .sort((a, b) => a.t - b.t);
  }

  function normalizeElement(raw, idx) {
    if (!raw || typeof raw !== 'object') return null;
    const rawKind = String(raw.kind || raw.type || 'text').toLowerCase().trim();
    const kind = VALID_KINDS.has(rawKind) ? rawKind : 'text';
    const start = Math.max(0, round3(Number(raw.start != null ? raw.start : (raw.t || 0))));
    const endRaw = Number(raw.end);
    const end = Number.isFinite(endRaw) && endRaw > start ? round3(endRaw) : null;
    const xVal = finiteOrNull(raw.x);
    const yVal = finiteOrNull(raw.y);
    const wVal = finiteOrNull(raw.w);
    const hVal = finiteOrNull(raw.h);
    const scVal = finiteOrNull(raw.scale);
    const rotVal = finiteOrNull(raw.rot != null ? raw.rot : raw.rotateDeg);
    const enterVal = finiteOrNull(raw.enterDur);
    const zVal = finiteOrNull(raw.z);
    const sizeVal = finiteOrNull(raw.size);
    return Object.assign({}, raw, {
      id: String(raw.id || ('el-' + idx)),
      kind,
      start,
      end,
      x: xVal != null ? clamp(xVal, -100, 200) : 50,
      y: yVal != null ? clamp(yVal, -100, 200) : 50,
      w: wVal != null ? clamp(wVal, 4, 220) : null,
      h: hVal != null ? clamp(hVal, 4, 220) : null,
      size: sizeVal != null ? clamp(sizeVal, 2, 40) : 10,
      scale: scVal != null ? clamp(scVal, 0.2, 3) : 1,
      rot: rotVal != null ? clamp(rotVal, -45, 45) : 0,
      color: raw.color != null ? safeColor(raw.color, '') : '',
      enterDur: enterVal != null ? clamp(enterVal, 0.05, 2.5) : 0.34,
      enter: String(raw.enter || 'pop').toLowerCase(),
      z: zVal != null ? zVal : idx + 1
    });
  }

  function normalizeScene(raw, idx) {
    if (!raw || typeof raw !== 'object') return null;
    const sRaw = finiteOrNull(raw.start);
    const start = Math.max(0, round3(sRaw != null ? sRaw : 0));
    const eRaw = finiteOrNull(raw.end);
    const end = round3(Math.max(start + 0.1, eRaw != null ? eRaw : (start + 2.5)));
    const bgKey = String(raw.backdrop || raw.world || 'obsidian').toLowerCase().trim();
    const bgColor = Object.prototype.hasOwnProperty.call(BACKDROPS, bgKey)
      ? BACKDROPS[bgKey]
      : safeColor(bgKey, BACKDROPS.obsidian);
    const accent = safeColor(raw.accent, '#CCFC16');
    const elements = Array.isArray(raw.elements)
      ? raw.elements.map((e, i) => normalizeElement(e, i)).filter(Boolean)
      : [];
    return {
      schema: SCHEMA,
      id: String(raw.id || ('scene-' + (idx + 1))),
      label: String(raw.label || ('Scene ' + (idx + 1))),
      mode: String(raw.mode || 'cutaway').toLowerCase() === 'overlay' ? 'overlay' : 'cutaway',
      start,
      end,
      duration: round3(end - start),
      backdrop: bgKey,
      bgColor,
      accent,
      transitionIn: String(raw.transitionIn || 'whip-left').toLowerCase(),
      transitionOut: String(raw.transitionOut || 'fade').toLowerCase(),
      camera: normalizeCamera(raw.camera),
      elements,
      raw: raw
    };
  }

  function normalizeScenes(rawScenes) {
    if (!Array.isArray(rawScenes) || !rawScenes.length) return [];
    return rawScenes
      .map((s, i) => normalizeScene(s, i))
      .filter(Boolean)
      .sort((a, b) => a.start - b.start);
  }

  function evalPhase(progress) {
    const p = clamp(progress, 0, 1);
    if (p < 0.2) return 'anticipate';
    if (p < 0.55) return 'action';
    if (p < 0.82) return 'impact';
    return 'settle';
  }

  function findActiveScene(scenes, tSec) {
    if (!Array.isArray(scenes) || !scenes.length) return null;
    const t = Math.max(0, Number(tSec) || 0);
    for (let i = 0; i < scenes.length; i++) {
      const sc = scenes[i];
      if (!sc) continue;
      if (t >= sc.start && t <= sc.end) {
        const localT = t - sc.start;
        const dur = Math.max(0.05, sc.end - sc.start);
        const progress = clamp(localT / dur, 0, 1);
        return { scene: sc, index: i, localT: round3(localT), duration: dur, progress: round3(progress), phase: evalPhase(progress) };
      }
    }
    return null;
  }

  function evalCameraAt(camera, localT) {
    if (!Array.isArray(camera) || !camera.length) {
      return { scale: 1, panX: 0, panY: 0, rot: 0 };
    }
    const t = Math.max(0, Number(localT) || 0);
    if (camera.length === 1 || t <= camera[0].t) {
      return { scale: camera[0].scale, panX: camera[0].panX, panY: camera[0].panY, rot: camera[0].rot };
    }
    const last = camera[camera.length - 1];
    if (t >= last.t) {
      return { scale: last.scale, panX: last.panX, panY: last.panY, rot: last.rot };
    }
    for (let i = 0; i < camera.length - 1; i++) {
      const a = camera[i];
      const b = camera[i + 1];
      if (t >= a.t && t <= b.t) {
        const u = easeInOutQuad((t - a.t) / Math.max(0.001, b.t - a.t));
        return {
          scale: round3(a.scale + (b.scale - a.scale) * u),
          panX: round3(a.panX + (b.panX - a.panX) * u),
          panY: round3(a.panY + (b.panY - a.panY) * u),
          rot: round3(a.rot + (b.rot - a.rot) * u)
        };
      }
    }
    return { scale: last.scale, panX: last.panX, panY: last.panY, rot: last.rot };
  }

  function evalElementState(el, localT, sceneDur) {
    const start = Number(el.start) || 0;
    const end = el.end != null ? Number(el.end) : sceneDur + 0.1;
    if (localT < start || localT > end) {
      return { visible: false, alpha: 0, enterU: 0, drawU: 0, tx: 0, ty: 0, scale: 0.85, rot: el.rot || 0 };
    }
    const elapsed = Math.max(0, localT - start);
    const enterDur = Math.max(0.05, Number(el.enterDur) || 0.34);
    const rawU = clamp(elapsed / enterDur, 0, 1);
    const easeU = easeOutCubic(rawU);
    const popU = easeBackOut(rawU);
    const remain = end - localT;
    const exitAlpha = remain < 0.18 ? clamp(remain / 0.18, 0, 1) : 1;
    let tx = 0;
    let ty = 0;
    let sc = el.scale || 1;
    if (el.enter === 'slide-up') { ty = (1 - easeU) * 18; }
    else if (el.enter === 'slide-down') { ty = -(1 - easeU) * 18; }
    else if (el.enter === 'slide-left') { tx = (1 - easeU) * 26; }
    else if (el.enter === 'slide-right') { tx = -(1 - easeU) * 26; }
    else if (el.enter === 'rise') { ty = (1 - easeU) * 28; sc = (el.scale || 1) * (0.94 + 0.06 * easeU); }
    else { sc = (el.scale || 1) * (0.62 + 0.38 * popU); }
    return {
      visible: true,
      alpha: round3(Math.min(easeU, exitAlpha)),
      enterU: round3(rawU),
      drawU: round3(easeU),
      tx: round3(tx),
      ty: round3(ty),
      scale: round3(sc),
      rot: round3(el.rot || 0)
    };
  }

  // Reusable clean SVG halftone / editorial silhouette illustrations (zero external dependencies)
  function svgFallback(variant, accent) {
    const ac = accent || '#CCFC16';
    if (variant === 'person-gesture') {
      return '<svg viewBox="0 0 120 140" class="se-svg-art"><g filter="none">' +
        '<path d="M18 134 C18 96 34 80 56 78 C78 80 86 92 94 74 C98 66 108 66 112 72 L106 84 C112 86 110 98 100 100 L88 106 L86 134 Z" fill="#d4d8dc" stroke="#fff" stroke-width="4" stroke-linejoin="round"/>' +
        '<circle cx="56" cy="46" r="24" fill="#e2e5e9" stroke="#fff" stroke-width="4"/>' +
        '<path d="M36 42 C38 22 76 18 76 40 C66 30 48 30 36 42 Z" fill="#2a2d31"/>' +
        '<circle cx="48" cy="48" r="2.2" fill="#181a1d"/><circle cx="64" cy="48" r="2.2" fill="#181a1d"/>' +
        '<path d="M48 60 Q56 66 64 58" fill="none" stroke="#181a1d" stroke-width="2.5" stroke-linecap="round"/>' +
        '<path d="M26 102 L84 102 M24 114 L82 114 M22 126 L80 126" stroke="#2f3338" stroke-width="2" opacity=".32"/></g></svg>';
    }
    if (variant === 'person-shock') {
      return '<svg viewBox="0 0 120 140" class="se-svg-art">' +
        '<path d="M20 134 C22 92 38 78 62 78 C84 78 98 96 100 134 Z" fill="#cfd3d8" stroke="#fff" stroke-width="4" stroke-linejoin="round"/>' +
        '<circle cx="60" cy="48" r="23" fill="#e6e8eb" stroke="#fff" stroke-width="4"/>' +
        '<path d="M34 52 C34 18 88 18 88 56 C78 36 44 36 34 52 Z" fill="#23262a"/>' +
        '<path d="M16 96 C26 76 38 70 42 84 C36 96 28 106 20 108 Z" fill="#e6e8eb" stroke="#fff" stroke-width="3"/>' +
        '<path d="M104 96 C94 76 82 70 78 84 C84 96 92 106 100 108 Z" fill="#e6e8eb" stroke="#fff" stroke-width="3"/>' +
        '<circle cx="52" cy="47" r="2.6" fill="#181a1d"/><circle cx="68" cy="47" r="2.6" fill="#181a1d"/>' +
        '<ellipse cx="60" cy="60" rx="5.5" ry="6.5" fill="#181a1d"/></svg>';
    }
    if (variant === 'brain-profile') {
      return '<svg viewBox="0 0 130 140" class="se-svg-art">' +
        '<path d="M32 134 L34 102 C18 92 14 68 20 48 C26 24 48 12 72 14 C96 16 112 36 110 60 L118 76 L108 82 L106 98 C104 108 94 114 82 114 L78 134 Z" fill="#e8e6df" stroke="#fff" stroke-width="4" stroke-linejoin="round"/>' +
        '<path d="M40 50 C44 30 74 24 88 38 C98 48 94 72 78 76 C64 80 48 76 40 64 Z" fill="#cbd0d4" stroke="#222528" stroke-width="2.5"/>' +
        '<path d="M48 48 Q58 38 68 48 T84 48 M46 60 Q58 52 70 60 T84 62 M58 38 Q62 54 56 70" fill="none" stroke="#222528" stroke-width="2" opacity=".7"/>' +
        '<circle cx="94" cy="62" r="2.2" fill="#222528"/></svg>';
    }
    if (variant === 'portrait-sad') {
      return '<svg viewBox="0 0 100 100" class="se-svg-art">' +
        '<rect width="100" height="100" fill="#2b2f35"/>' +
        '<circle cx="50" cy="40" r="18" fill="#adb3bc"/>' +
        '<path d="M18 100 C20 72 34 62 50 62 C66 62 80 72 82 100 Z" fill="#7c828c"/>' +
        '<path d="M32 36 C34 18 68 18 68 38 C60 28 40 28 32 36 Z" fill="#22252a"/>' +
        '<circle cx="44" cy="40" r="1.8" fill="#1b1d20"/><circle cx="56" cy="40" r="1.8" fill="#1b1d20"/>' +
        '<path d="M43 50 Q50 45 57 50" fill="none" stroke="#1b1d20" stroke-width="2" stroke-linecap="round"/></svg>';
    }
    if (variant === 'portrait-smile' || variant === 'photo-a' || variant === 'photo-b' || variant === 'photo-c') {
      const bg = variant === 'photo-a' ? '#3d4f3a' : (variant === 'photo-b' ? '#5c4b37' : (variant === 'photo-c' ? '#2c4654' : '#4a3d2e'));
      return '<svg viewBox="0 0 100 100" class="se-svg-art">' +
        '<rect width="100" height="100" fill="' + bg + '"/>' +
        '<circle cx="76" cy="24" r="16" fill="' + ac + '" opacity=".28"/>' +
        '<circle cx="50" cy="42" r="16" fill="#f0c8a8"/>' +
        '<path d="M20 100 C24 72 36 62 50 62 C64 62 76 72 80 100 Z" fill="#d9a066"/>' +
        '<path d="M32 36 C36 18 66 18 68 38 C58 28 42 28 32 36 Z" fill="#3a281d"/>' +
        '<circle cx="44" cy="41" r="1.8" fill="#1f140d"/><circle cx="56" cy="41" r="1.8" fill="#1f140d"/>' +
        '<path d="M42 49 Q50 56 58 49" fill="none" stroke="#1f140d" stroke-width="2" stroke-linecap="round"/></svg>';
    }
    return '<svg viewBox="0 0 100 100" class="se-svg-art"><rect width="100" height="100" rx="14" fill="#1f2428" stroke="' + ac + '" stroke-width="3"/><circle cx="50" cy="50" r="22" fill="' + ac + '" opacity=".2"/></svg>';
  }

  function buildElementHtml(el, accent) {
    const k = el.kind;
    const col = safeColor(el.color, safeColor(accent, '#CCFC16'));
    const fSize = clamp(finiteOrNull(el.size) != null ? el.size : 10, 2, 40);
    if (k === 'editorial-title' || k === 'text') {
      const lead = el.lead ? '<div class="se-lead">' + esc(el.lead) + '</div>' : '';
      const heroCls = 'se-hero' + (el.underline ? ' is-underlined' : '') + (el.italic !== false ? ' is-italic' : '') + (el.pill ? ' is-pill' : '');
      const plus = el.plus ? '<span class="se-plus">+</span>' : '';
      const heroTxt = el.hero != null ? el.hero : (el.text || '');
      const hero = heroTxt ? '<div class="' + heroCls + '">' + plus + '<span>' + esc(heroTxt) + '</span>' + plus + '</div>' : '';
      const sub = el.sub ? '<div class="se-sub">' + esc(el.sub) + '</div>' : '';
      return '<div class="se-el se-title" data-se-id="' + esc(el.id) + '" style="--se-ac:' + col + ';font-size:' + fSize + 'cqw;">' + lead + hero + sub + '</div>';
    }
    if (k === 'bar-pillar') {
      return '<div class="se-el se-pillar" data-se-id="' + esc(el.id) + '" style="--se-ac:' + col + ';width:' + clamp(finiteOrNull(el.w) != null ? el.w : 11, 2, 120) + 'cqw;height:' + clamp(finiteOrNull(el.h) != null ? el.h : 78, 2, 120) + '%;"><div class="se-pillar-fill"></div></div>';
    }
    if (k === 'card-stack') {
      const title = el.title ? '<div class="se-cs-title">' + esc(el.title) + '</div>' : '';
      const items = Array.isArray(el.items) ? el.items : [];
      const rows = items.map((it, i) => '<div class="se-cs-row" data-cs-i="' + i + '">' + esc(it) + '</div>').join('');
      return '<div class="se-el se-card-stack" data-se-id="' + esc(el.id) + '" style="width:' + (el.w || 74) + '%;">' + title + rows + '</div>';
    }
    if (k === 'starburst') {
      const rays = Array.from({ length: 12 }, (_, i) => '<line x1="50" y1="6" x2="50" y2="18" transform="rotate(' + (i * 30) + ' 50 50)" stroke="' + esc(el.color || accent) + '" stroke-width="2.6" stroke-linecap="round"/>').join('');
      return '<div class="se-el se-starburst" data-se-id="' + esc(el.id) + '" style="--se-ac:' + esc(el.color || accent) + ';width:' + (el.w || 36) + 'cqw;">' +
        '<svg viewBox="0 0 100 100" class="se-burst-svg">' + rays + '</svg>' +
        '<div class="se-burst-main">' + esc(el.text || '#1') + '</div>' +
        (el.sub ? '<div class="se-burst-sub">' + esc(el.sub) + '</div>' : '') + '</div>';
    }
    if (k === 'thermometer') {
      return '<div class="se-el se-meter" data-se-id="' + esc(el.id) + '" style="--se-ac:' + esc(el.color || accent) + ';width:' + (el.w || 16) + 'cqw;height:' + (el.h || 42) + '%;">' +
        '<div class="se-meter-top">' + esc(el.topLabel || 'HIGH') + '</div>' +
        '<div class="se-meter-tube"><div class="se-meter-fill"></div><div class="se-meter-ticks"></div></div>' +
        '<div class="se-meter-bulb"></div>' +
        '<div class="se-meter-bot">' + esc(el.bottomLabel || 'LOW') + '</div></div>';
    }
    if (k === 'speech-bubble') {
      const isAc = el.variant === 'accent';
      const lead = el.lead ? '<div class="se-sb-lead">' + esc(el.lead) + '</div>' : '';
      const text = el.text ? '<div class="se-sb-text">' + esc(el.text) + '</div>' : '';
      const tailCls = 'se-sb-tail' + (el.tail === 'right' ? ' is-right' : '');
      return '<div class="se-el se-bubble' + (isAc ? ' is-accent' : '') + '" data-se-id="' + esc(el.id) + '" style="--se-ac:' + esc(el.color || accent) + ';max-width:' + (el.w || 60) + '%;">' + lead + text + '<span class="' + tailCls + '"></span></div>';
    }
    if (k === 'alert-triangle') {
      return '<div class="se-el se-alert" data-se-id="' + esc(el.id) + '" style="--se-ac:' + esc(el.color || accent) + ';width:' + (el.w || 13) + 'cqw;">' +
        '<svg viewBox="0 0 60 54"><polygon points="30,4 56,50 4,50" fill="' + esc(el.color || accent) + '" stroke="#0A0D0A" stroke-width="3" stroke-linejoin="round"/><text x="30" y="42" text-anchor="middle" font-size="28" font-weight="900" fill="#0A0D0A">!</text></svg></div>';
    }
    if (k === 'cutout') {
      const src = safeUrl(el.src || el.asset);
      const inner = src
        ? '<img src="' + esc(src) + '" alt="" class="se-cutout-img" draggable="false">'
        : svgFallback(el.variant || 'person-gesture', accent);
      return '<div class="se-el se-sticker" data-se-id="' + esc(el.id) + '" style="width:' + (el.w || 42) + 'cqw;">' + inner + '</div>';
    }
    if (k === 'polaroid') {
      const src = safeUrl(el.src || el.asset);
      const img = src
        ? '<img src="' + esc(src) + '" alt="" class="se-pol-img' + (el.grayscale ? ' is-bw' : '') + '" draggable="false">'
        : svgFallback(el.variant || (el.grayscale ? 'portrait-sad' : 'portrait-smile'), accent);
      return '<div class="se-el se-polaroid" data-se-id="' + esc(el.id) + '" style="width:' + (el.w || 52) + 'cqw;">' +
        '<span class="se-tape se-tape-a"></span><span class="se-tape se-tape-b"></span>' +
        (el.topTag ? '<span class="se-pol-tag is-top">' + esc(el.topTag) + '</span>' : '') +
        '<div class="se-pol-frame">' + img + '</div>' +
        (el.caption ? '<div class="se-pol-cap">' + esc(el.caption) + '</div>' : '') + '</div>';
    }
    if (k === 'polaroid-fan') {
      const rawCards = Array.isArray(el.cards) ? el.cards.filter((c) => c && typeof c === 'object') : [];
      const cards = rawCards.length ? rawCards : [{ variant: 'photo-a' }, { variant: 'photo-b' }, { variant: 'photo-c' }];
      const inner = cards.slice(0, 3).map((c, i) => {
        const src = safeUrl(c.src || c.asset);
        const media = src ? '<img src="' + esc(src) + '" alt="" class="se-pol-img" draggable="false">' : svgFallback(c.variant || ('photo-' + ['a', 'b', 'c'][i]), col);
        return '<div class="se-fan-card is-f' + i + '"><div class="se-pol-frame">' + media + '</div></div>';
      }).join('');
      return '<div class="se-el se-polaroid-fan" data-se-id="' + esc(el.id) + '" style="--se-ac:' + col + ';width:' + clamp(finiteOrNull(el.w) != null ? el.w : 84, 10, 140) + '%;">' +
        '<div class="se-fan-halo"></div>' + inner + '</div>';
    }
    if (k === 'search-bar') {
      return '<div class="se-el se-search" data-se-id="' + esc(el.id) + '" data-query="' + esc(el.query || '') + '" style="--se-ac:' + esc(el.color || accent) + ';width:' + (el.w || 74) + '%;">' +
        '<span class="se-search-txt"></span><span class="se-search-cursor"></span>' +
        '<span class="se-search-icon"><svg viewBox="0 0 24 24" width="1em" height="1em" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"><circle cx="11" cy="11" r="7"/><line x1="20" y1="20" x2="16.2" y2="16.2"/></svg></span></div>';
    }
    if (k === 'dashed-connector') {
      return '<div class="se-el se-dash" data-se-id="' + esc(el.id) + '" style="--se-ac:' + esc(el.color || accent) + ';width:' + (el.w || 80) + '%;"></div>';
    }
    if (k === 'pixel-frill') {
      return '<div class="se-el se-pixels" data-se-id="' + esc(el.id) + '" style="--se-ac:' + esc(el.color || accent) + ';width:' + (el.w || 46) + 'cqw;height:' + (el.h || 18) + '%;">' +
        '<span class="px p1"></span><span class="px p2"></span><span class="px p3"></span><span class="px p4"></span><span class="px p5"></span></div>';
    }
    return '';
  }

  function renderInto(layerEl, rawScenes, tSec) {
    if (!layerEl) return null;
    const scenes = Array.isArray(rawScenes) ? rawScenes : [];
    const hit = findActiveScene(scenes, tSec);
    if (!hit) {
      if (layerEl.dataset.activeScene) {
        layerEl.innerHTML = '';
        layerEl.dataset.activeScene = '';
      }
      layerEl.classList.add('hidden');
      return null;
    }
    const { scene, localT, duration } = hit;
    layerEl.classList.remove('hidden');

    if (layerEl.dataset.activeScene !== scene.id) {
      layerEl.dataset.activeScene = scene.id;
      const elsHtml = scene.elements.map((e) => buildElementHtml(e, scene.accent)).join('');
      layerEl.innerHTML =
        '<div class="se-scene' + (scene.mode === 'overlay' ? ' is-overlay' : '') + '" style="--se-bg:' + esc(scene.bgColor) + ';--se-ac:' + esc(scene.accent) + ';">' +
        '<div class="se-world">' + elsHtml + '</div>' +
        '<div class="se-grain" aria-hidden="true"></div></div>';
    }

    const scEl = layerEl.querySelector('.se-scene');
    const worldEl = layerEl.querySelector('.se-world');
    if (scEl) {
      // Smooth enter/exit transition on scene boundaries
      let op = 1;
      let extraTx = 0;
      if (localT < 0.22) {
        const u = easeOutCubic(localT / 0.22);
        op = scene.mode === 'overlay' ? u : Math.max(0.2, u);
        if (scene.transitionIn === 'whip-left') extraTx = (1 - u) * 18;
        else if (scene.transitionIn === 'whip-right') extraTx = -(1 - u) * 18;
      } else if (duration - localT < 0.18) {
        op = clamp((duration - localT) / 0.18, 0, 1);
      }
      scEl.style.opacity = op.toFixed(3);
      if (worldEl) {
        const cam = evalCameraAt(scene.camera, localT);
        worldEl.style.transform =
          'translate(' + (cam.panX + extraTx).toFixed(2) + '%, ' + cam.panY.toFixed(2) + '%) ' +
          'scale(' + cam.scale.toFixed(3) + ') rotate(' + cam.rot.toFixed(2) + 'deg)';
      }
    }

    const elsArr = Array.isArray(scene.elements) ? scene.elements : [];
    const nodeMap = new Map();
    layerEl.querySelectorAll('[data-se-id]').forEach((n) => nodeMap.set(n.dataset.seId, n));
    const boilTick = Math.floor(localT * 10) % 3;
    for (let i = 0; i < elsArr.length; i++) {
      const el = elsArr[i];
      if (!el) continue;
      const node = nodeMap.get(el.id);
      if (!node) continue;
      const st = evalElementState(el, localT, duration);
      if (!st.visible) {
        node.style.opacity = '0';
        node.style.visibility = 'hidden';
        continue;
      }
      node.style.visibility = 'visible';
      node.style.opacity = String(st.alpha);
      node.style.left = el.x + '%';
      node.style.top = el.y + '%';
      node.style.zIndex = String(el.z);
      const jitter = (el.kind === 'cutout' || el.kind === 'polaroid') ? (boilTick - 1) * 0.65 : 0;
      node.style.transform =
        'translate(-50%, -50%) translate(' + st.tx + '%, ' + st.ty + '%) ' +
        'scale(' + st.scale + ') rotate(' + (st.rot + jitter).toFixed(2) + 'deg)';

      if (el.kind === 'bar-pillar') {
        const fill = node.querySelector('.se-pillar-fill');
        if (fill) fill.style.transform = 'scaleY(' + st.drawU.toFixed(3) + ')';
      } else if (el.kind === 'thermometer') {
        const fill = node.querySelector('.se-meter-fill');
        const from = Number.isFinite(Number(el.from)) ? clamp(Number(el.from), 0, 1) : 0.15;
        const to = Number.isFinite(Number(el.to)) ? clamp(Number(el.to), 0, 1) : 0.92;
        const rise = from + (to - from) * easeOutCubic(clamp((localT - el.start) / Math.max(0.3, Number(el.animDur) || 1.2), 0, 1));
        if (fill) fill.style.height = (rise * 100).toFixed(1) + '%';
      } else if (el.kind === 'card-stack') {
        node.querySelectorAll('.se-cs-row').forEach((r, ri) => {
          const cu = clamp((localT - el.start - ri * 0.18) / 0.28, 0, 1);
          const e = easeOutCubic(cu);
          r.style.opacity = e.toFixed(2);
          r.style.transform = 'translateY(' + ((1 - e) * 14).toFixed(1) + 'px)';
        });
      } else if (el.kind === 'search-bar') {
        const q = node.dataset.query || '';
        const txtEl = node.querySelector('.se-search-txt');
        const typeU = clamp((localT - el.start - 0.12) / Math.max(0.3, Number(el.typeDur) || 0.95), 0, 1);
        const chars = Math.round(q.length * typeU);
        if (txtEl) txtEl.textContent = q.slice(0, chars);
      } else if (el.kind === 'polaroid-fan') {
        const fanU = easeBackOut(clamp((localT - el.start) / 0.55, 0, 1));
        const f0 = node.querySelector('.is-f0');
        const f1 = node.querySelector('.is-f1');
        const f2 = node.querySelector('.is-f2');
        if (f0) { f0.style.zIndex = '1'; f0.style.transform = 'translate(' + (-62 * fanU).toFixed(1) + '%, ' + (10 * fanU).toFixed(1) + '%) rotate(' + (-11 * fanU).toFixed(1) + 'deg) scale(0.92)'; }
        if (f1) { f1.style.zIndex = '3'; f1.style.transform = 'translate(0%, ' + (-6 * fanU).toFixed(1) + '%) scale(' + (0.86 + 0.18 * fanU).toFixed(3) + ')'; }
        if (f2) { f2.style.zIndex = '2'; f2.style.transform = 'translate(' + (62 * fanU).toFixed(1) + '%, ' + (10 * fanU).toFixed(1) + '%) rotate(' + (11 * fanU).toFixed(1) + 'deg) scale(0.92)'; }
      } else if (el.kind === 'pixel-frill') {
        node.dataset.boil = String(boilTick);
      }
    }
    return hit;
  }

  return {
    SCHEMA,
    VALID_KINDS,
    BACKDROPS,
    normalizeScene,
    normalizeScenes,
    evalPhase,
    findActiveScene,
    evalCameraAt,
    evalElementState,
    renderInto
  };
});
