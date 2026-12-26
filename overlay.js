/* Overlay SFX grading: rank catalog sounds for motion-graphics events.
 *
 * The trainer's text evidence is a quality prior, not a gate. A sound that is
 * "not for text" is often exactly right under motion, so the text status is
 * shown as context and never filters a candidate here.
 *
 * Ranking, in order:
 *   1. rated sounds before unrated ones,
 *   2. higher mean score,
 *   3. more fits,
 *   4. more ratings,
 *   5. shorter duration (tighter under a moving element),
 *   6. alphabetical id.
 * Eligibility is measurable: the sound's kind must belong to the motion type,
 * and its duration must fall inside the type's window.
 */
(function (root) {
  'use strict';

  function num(v) {
    const n = Number(v);
    return Number.isFinite(n) ? n : null;
  }

  function evidenceFor(sound, ratings) {
    let n = 0;
    let sum = 0;
    let fits = 0;
    let notForText = 0;
    for (const r of ratings || []) {
      if (!r || r.sound !== sound) continue;
      const sc = num(r.score);
      if (sc == null) continue;
      n++;
      sum += sc;
      if (r.verdict === 'fits') fits++;
      if (r.verdict === 'not-for-text') notForText++;
    }
    return { sound, n, mean: n ? sum / n : null, fits, notForText };
  }

  const MOTION_TYPE_ALIAS = { 'camera-push': 'element-pass' };
  const WARNED_UNKNOWN_MOTION_TYPES = new Set();

  function motionTypeFor(catalog, id) {
    const list = (catalog && catalog.motionTypes) || [];
    const mapped = MOTION_TYPE_ALIAS[id] || id;
    const found = list.find(t => t.id === mapped);
    if (found) return found;
    if (id && !WARNED_UNKNOWN_MOTION_TYPES.has(id) && typeof console !== 'undefined' && console.warn) {
      WARNED_UNKNOWN_MOTION_TYPES.add(id);
      console.warn('[SOUNDFIT overlay] Unknown motionType "' + id + '"; falling back to pop-in');
    }
    return list.find(t => t.id === 'pop-in') || list[0] || null;
  }

  function windowOf(type) {
    const min = num(type && type.minDurationSec);
    const max = num(type && type.maxDurationSec);
    return { min: min == null ? 0 : min, max: max == null ? Infinity : max };
  }

  function rankCompare(a, b) {
    if (a.rated !== b.rated) return a.rated ? -1 : 1;
    if (a.rated) {
      if (b.mean !== a.mean) return b.mean - a.mean;
      if (b.fits !== a.fits) return b.fits - a.fits;
      if (b.n !== a.n) return b.n - a.n;
    }
    const ad = a.duration == null ? Infinity : a.duration;
    const bd = b.duration == null ? Infinity : b.duration;
    if (ad !== bd) return ad - bd;
    return a.sound.localeCompare(b.sound);
  }

  function candidates(opts) {
    const overlay = opts && opts.overlay;
    const event = opts && opts.event;
    const catalog = (opts && opts.catalog) || {};
    const ratings = (opts && opts.ratings) || [];
    const limit = opts && Number.isFinite(opts.limit) ? opts.limit : 6;
    const exclude = (opts && opts.exclude) || null;
    const excludedByBin = name => !!(exclude && (typeof exclude.has === 'function' ? exclude.has(name) : false));
    if (!overlay || !event) return { motionType: null, ranked: [], all: [], eligible: 0, excluded: 0, binned: 0, pool: 0 };
    const type = motionTypeFor(catalog, event.motionType);
    if (!type) return { motionType: null, ranked: [], all: [], eligible: 0, excluded: 0, binned: 0, pool: 0 };
    const win = windowOf(type);
    const sounds = Object.entries(catalog.sounds || {});
    const rows = [];
    let excluded = 0;
    let binned = 0;
    for (const [name, s] of sounds) {
      if (excludedByBin(name)) { binned++; continue; }
      const kindOk = (type.kinds || []).indexOf(s.kind) >= 0;
      const d = num(s.duration);
      const durOk = d != null && d >= win.min && d <= win.max;
      if (!kindOk || !durOk) {
        if (kindOk || durOk) excluded++;
        continue;
      }
      const ev = evidenceFor(name, ratings);
      rows.push({
        sound: name,
        id: s.id,
        path: s.path,
        ref: s.ref,
        kind: s.kind,
        kindLabel: s.kindLabel,
        role: s.role,
        duration: d,
        n: ev.n,
        mean: ev.mean,
        fits: ev.fits,
        notForText: ev.notForText,
        rated: ev.n > 0
      });
    }
    rows.sort(rankCompare);
    return {
      motionType: type,
      window: win,
      pool: sounds.length,
      eligible: rows.length,
      excluded,
      binned,
      ranked: rows.slice(0, limit),
      all: rows
    };
  }

  function pickFor(eventId, picks) {
    return (picks && picks[eventId]) || null;
  }

  function cueSheet(overlay, picks, catalog) {
    const sounds = (catalog && catalog.sounds) || {};
    const events = ((overlay && overlay.events) || []).slice().sort((a, b) => a.t - b.t);
    const cues = events.map(ev => {
      const sound = pickFor(ev.id, picks);
      const meta = sound ? sounds[sound] : null;
      const onset = meta && num(meta.onsetSec) != null ? num(meta.onsetSec) : 0;
      return {
        t: ev.t,
        eventId: ev.id,
        label: ev.label,
        motionType: ev.motionType,
        optional: !!ev.optional,
        sound: sound || null,
        path: meta ? meta.path : null,
        catalogRef: meta ? meta.ref : null,
        duration: meta && num(meta.duration) != null ? num(meta.duration) : null,
        onsetSec: onset,
        // Fire before the visual beat by the measured onset so the audible
        // transient lands on the frame, not after it.
        playAt: Number(Math.max(0, ev.t - onset).toFixed(3))
      };
    });
    const missing = cues.filter(c => !c.optional && !c.sound).map(c => c.eventId);
    const used = Array.from(new Set(cues.map(c => c.sound).filter(Boolean)));
    return {
      overlayId: overlay ? overlay.id : null,
      label: overlay ? overlay.label : null,
      durationSec: overlay ? overlay.durationSec : null,
      fps: overlay ? overlay.fps : null,
      events: cues.length,
      cues,
      sounds: used,
      missingRequired: missing,
      covered: cues.length - cues.filter(c => !c.sound).length
    };
  }

  const api = { evidenceFor, motionTypeFor, candidates, cueSheet, pickFor };
  root.SFX_OVERLAY = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
