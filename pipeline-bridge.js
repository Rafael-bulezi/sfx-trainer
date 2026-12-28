/**
 * SOUNDFIT <-> AI Video Editing Pipeline Bridge
 * Pure UMD module (zero DOM deps, Node unit-testable).
 * Provides lossless plan.json / words.json round-tripping, canonical lib_sfx
 * role-to-track mapping, and live QA linting against .agents/rules/video-editing-and-sfx.md.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.SFX_PIPELINE_BRIDGE = factory();
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  const PROJECT_SCHEMA = 'soundfit-pipeline-project/v1';

  // Canonical 4 SFX lanes matching Gemini/pipeline studio design
  const PIPELINE_TRACKS = [
    { id: 0, label: 'M', name: 'movement',    colorDark: '#38BDF8', colorLight: '#0A72A3', bgDark: 'rgba(24,58,86,0.9)',  bgLight: 'rgba(28,176,246,0.18)', borderDark: '#1CB0F6', borderLight: '#0E86BE', volume: 0.85, muted: false, visible: true },
    { id: 1, label: 'F', name: 'micro_foley', colorDark: '#6EEB1A', colorLight: '#2E7D00', bgDark: 'rgba(34,76,46,0.9)',  bgLight: 'rgba(88,204,2,0.18)',   borderDark: '#58CC02', borderLight: '#2E7D00', volume: 0.85, muted: false, visible: true },
    { id: 2, label: 'I', name: 'impact',      colorDark: '#FFB03A', colorLight: '#A24B00', bgDark: 'rgba(82,48,18,0.9)',  bgLight: 'rgba(255,150,0,0.18)',  borderDark: '#FF9600', borderLight: '#C56F00', volume: 0.85, muted: false, visible: true },
    { id: 3, label: 'U', name: 'ui',          colorDark: '#D896FF', colorLight: '#772CE8', bgDark: 'rgba(62,36,92,0.9)',  bgLight: 'rgba(206,130,255,0.18)', borderDark: '#CE82FF', borderLight: '#8A3FFC', volume: 0.80, muted: false, visible: true }
  ];

  // lib_sfx.py ROLE_TARGET defaults (dB)
  const ROLE_TARGET_DB = {
    whoosh: -12.0,
    movement: -12.0,
    pop: -6.5,
    click: -7.0,
    micro_foley: -7.0,
    impact: -5.0,
    riser: -5.0,
    sting: -6.5,
    ui: -6.5,
    bed: -19.0
  };

  const ROLE_TO_TRACK = {
    movement: 0, whoosh: 0, transition: 0, swoosh: 0, swipe: 0, riser: 0, swell: 0, camera: 0,
    micro_foley: 1, foley: 1, click: 1, pop: 1, typing: 1, tick: 1, cloth: 1, paper: 1, shutter: 1,
    impact: 2, hit: 2, slam: 2, sub: 2, drop: 2, boom: 2,
    ui: 3, sting: 3, chime: 3, bell: 3, ping: 3, confirmation: 3, reveal: 3, bed: 3, music: 3
  };

  const TRACK_DEFAULT_ROLE = ['movement', 'micro_foley', 'impact', 'ui'];
  const WHOOSH_RX = /whoosh|swoosh|swipe|sweep|air_trans|vacuum/i;
  const CLINICAL_RX = /(#[0-9a-f]{3,8}\b|\b\d+\s*px\b|\b\d+\s*fps\b|\bTODO\b|\b0\d\s*\/\s*STEP\b)/i;

  function round3(n) {
    return Math.round((Number(n) || 0) * 1000) / 1000;
  }

  function deepClone(obj) {
    if (obj == null) return obj;
    return JSON.parse(JSON.stringify(obj));
  }

  function basenameOf(p) {
    const s = String(p || '');
    const parts = s.split(/[\\/]/);
    return parts[parts.length - 1] || s;
  }

  function detectPipelineJson(obj) {
    if (!obj || typeof obj !== 'object' || Array.isArray(obj)) return null;
    if (Array.isArray(obj.groups) && Array.isArray(obj.cues)) return 'plan';
    if (Array.isArray(obj.words) && ('silence_cut' in obj || Array.isArray(obj.segments))) return 'words';
    return null;
  }

  function roleToTrackIndex(role, file) {
    const r = String(role || '').toLowerCase().trim();
    if (Object.prototype.hasOwnProperty.call(ROLE_TO_TRACK, r)) {
      return ROLE_TO_TRACK[r];
    }
    const f = String(file || '').toLowerCase();
    if (WHOOSH_RX.test(f) || /riser|swell/.test(f)) return 0;
    if (/impact|hit|slam|sub|drop|boom/.test(f)) return 2;
    if (/chime|bell|ding|ping|reveal|ui|tone|alert/.test(f)) return 3;
    return 1;
  }

  function trackIndexToRole(trackIndex) {
    const idx = Math.max(0, Math.min(3, Math.floor(Number(trackIndex) || 0)));
    return TRACK_DEFAULT_ROLE[idx];
  }

  function isSynthesizedOwnFile(fileOrId) {
    const base = basenameOf(fileOrId);
    return /^own-/i.test(base);
  }

  function resolveCatalogSound(catalog, fileOrName) {
    const sounds = (catalog && catalog.sounds) ? catalog.sounds : {};
    if (!fileOrName) return { key: null, entry: null };
    if (sounds[fileOrName]) return { key: fileOrName, entry: sounds[fileOrName] };
    const base = basenameOf(fileOrName);
    if (sounds[base]) return { key: base, entry: sounds[base] };
    const noExt = base.replace(/\.(wav|mp3|ogg|m4a|flac|webm)$/i, '');
    const stemStripped = base.replace(/\.(mp3|ogg|m4a|flac|webm)\.wav$/i, '.$1');
    if (sounds[stemStripped]) return { key: stemStripped, entry: sounds[stemStripped] };
    for (const [k, entry] of Object.entries(sounds)) {
      const kBase = basenameOf(k);
      if (kBase === base || kBase === stemStripped) return { key: k, entry };
      if (entry && entry.path && basenameOf(entry.path) === base) return { key: k, entry };
    }
    // Fuzzy stem match (e.g. fs562083_thud... vs reels/...)
    for (const [k, entry] of Object.entries(sounds)) {
      const kNoExt = basenameOf(k).replace(/\.(wav|mp3|ogg|m4a|flac|webm)$/i, '');
      if (kNoExt === noExt) return { key: k, entry };
    }
    return { key: null, entry: null };
  }

  function normalizeWords(rawWords, rawPlan) {
    if (rawWords && Array.isArray(rawWords.words) && rawWords.words.length) {
      return rawWords.words.map((w, idx) => ({
        index: idx,
        w: String(w.w != null ? w.w : (w.t || '')),
        start: Number(w.start) || 0,
        end: Number(w.end) || ((Number(w.start) || 0) + 0.12),
        seg: w.seg != null ? w.seg : null,
        conf: w.conf != null ? Number(w.conf) : null
      }));
    }
    if (rawPlan && Array.isArray(rawPlan.groups)) {
      const out = [];
      for (const g of rawPlan.groups) {
        if (!Array.isArray(g.words)) continue;
        for (const w of g.words) {
          out.push({
            index: out.length,
            w: String(w.t != null ? w.t : (w.w || '')),
            start: Number(w.start) || 0,
            end: Number(w.end) || ((Number(w.start) || 0) + 0.12),
            seg: g.i != null ? g.i : null,
            emphasis: g.emphasis_word && String(w.t || w.w || '').toLowerCase() === String(g.emphasis_word).toLowerCase(),
            numeric: !!g.numeric
          });
        }
      }
      return out;
    }
    return [];
  }

  function cueToClip(cue, index, catalog) {
    const file = String(cue.file || basenameOf(cue.path || '') || ('cue-' + index));
    const catHit = resolveCatalogSound(catalog, file);
    const catEntry = catHit.entry;
    const catDur = catEntry && Number(catEntry.duration) > 0 ? Number(catEntry.duration) : 0.45;
    const eventT = Number.isFinite(Number(cue.event_t)) ? Number(cue.event_t) : null;
    const rawT = Number.isFinite(Number(cue.t)) ? Number(cue.t) : null;
    const catOnset = catEntry && Number.isFinite(Number(catEntry.onsetSec)) ? Number(catEntry.onsetSec) : 0;
    const onsetSec = (eventT != null && rawT != null)
      ? Math.max(0, round3(eventT - rawT))
      : Math.max(0, round3(catOnset));
    const startTime = rawT != null ? Math.max(0, round3(rawT)) : (eventT != null ? Math.max(0, round3(eventT - onsetSec)) : 0);
    const gainDb = Number.isFinite(Number(cue.fader_db))
      ? Number(cue.fader_db)
      : (Number.isFinite(Number(cue.gain_db)) ? Number(cue.gain_db) : (ROLE_TARGET_DB[cue.role] || 0));
    const track = (Number.isInteger(cue.track) && cue.track >= 0 && cue.track <= 3)
      ? cue.track
      : roleToTrackIndex(cue.role, file);
    const uid = cue.id || ('plan-cue-' + index);

    return {
      id: catHit.key || file,
      name: basenameOf(file).replace(/\.(wav|mp3|ogg|m4a|flac|webm)$/i, ''),
      path: (catEntry && (catEntry.src || catEntry.path)) || '',
      originalDuration: catDur,
      onsetSec: onsetSec,
      duration: catDur,
      startTime: startTime,
      track: track,
      trimStart: 0,
      trimEnd: 0,
      muted: !!cue.muted,
      gainDb: Math.max(-24, Math.min(6, Math.round(gainDb * 2) / 2)),
      fadeInMs: Math.max(0, Math.min(5000, Math.round(Number(cue.fade_in_ms != null ? cue.fade_in_ms : cue.fadeInMs) || 0))),
      fadeOutMs: Math.max(0, Math.min(5000, Math.round(Number(cue.fade_out_ms != null ? cue.fade_out_ms : cue.fadeOutMs) || 0))),
      voiceFx: String(cue.voice_fx || cue.voiceFx || 'none'),
      keyframes: Array.isArray(cue.keyframes)
        ? cue.keyframes.filter((k) => k && Number.isFinite(Number(k.t))).map((k) => ({ t: round3(Math.max(0, Number(k.t))), gainDb: round3(Number(k.gainDb != null ? k.gainDb : k.gain_db) || 0) }))
        : [],
      layerType: (cue.role === 'bed' || cue.role === 'music') ? 'music' : 'sfx',
      isDetailExpanded: false,
      eventId: uid,
      beatTime: eventT != null ? round3(eventT) : round3(startTime + onsetSec),
      planCue: deepClone(cue),
      planPath: cue.path != null ? String(cue.path) : file,
      planRole: cue.role != null ? String(cue.role) : trackIndexToRole(track),
      planTrackInitial: track,
      planMissingAsset: !catHit.key
    };
  }

  function importProject(opts) {
    const rawPlan = opts && opts.plan ? deepClone(opts.plan) : null;
    const rawWords = opts && opts.words ? deepClone(opts.words) : null;
    const catalog = (opts && opts.catalog) || null;
    const fps = (rawPlan && Number(rawPlan.fps) > 0) ? Number(rawPlan.fps) : 30;
    const durationSec = (rawPlan && Number(rawPlan.duration) > 0)
      ? Number(rawPlan.duration)
      : ((rawWords && Number(rawWords.duration) > 0) ? Number(rawWords.duration) : 7);
    const groups = rawPlan && Array.isArray(rawPlan.groups) ? rawPlan.groups : [];
    const inserts = rawPlan && Array.isArray(rawPlan.inserts) ? rawPlan.inserts : [];
    const scenes = rawPlan && Array.isArray(rawPlan.scenes) ? rawPlan.scenes : [];
    const words = normalizeWords(rawWords, rawPlan);
    const cues = rawPlan && Array.isArray(rawPlan.cues) ? rawPlan.cues : [];
    const clips = cues.map((cue, idx) => cueToClip(cue, idx, catalog));

    return {
      schema: PROJECT_SCHEMA,
      rawPlan,
      rawWords,
      sourceName: (rawPlan && rawPlan.source ? basenameOf(rawPlan.source) : (rawWords && rawWords.source ? basenameOf(rawWords.source) : '')),
      width: (rawPlan && Number(rawPlan.width) > 0) ? Number(rawPlan.width) : 1080,
      height: (rawPlan && Number(rawPlan.height) > 0) ? Number(rawPlan.height) : 1920,
      fps,
      durationSec,
      captionBandY: (rawPlan && Number.isFinite(Number(rawPlan.caption_band_y))) ? Number(rawPlan.caption_band_y) : null,
      emphasisInk: (rawPlan && rawPlan.emphasis_ink) ? String(rawPlan.emphasis_ink) : '#58CC02',
      groups,
      inserts,
      scenes,
      words,
      clips
    };
  }

  function nearestGroupBeatId(groups, timeSec) {
    if (!Array.isArray(groups) || !groups.length) return 'B00';
    let best = groups[0];
    let bestDist = Infinity;
    for (const g of groups) {
      const gs = Number(g.start) || 0;
      const ge = Number(g.end) || gs;
      const dist = timeSec < gs ? gs - timeSec : (timeSec > ge ? timeSec - ge : 0);
      if (dist < bestDist) {
        bestDist = dist;
        best = g;
      }
    }
    const idx = best && best.i != null ? Number(best.i) + 1 : 1;
    return 'B' + String(idx).padStart(2, '0');
  }

  function exportPlanJson(project, timelineState, opts) {
    const base = (project && project.rawPlan) ? deepClone(project.rawPlan) : {
      width: (project && project.width) || 1080,
      height: (project && project.height) || 1920,
      fps: (project && project.fps) || 30,
      duration: (project && project.durationSec) || 7,
      groups: (project && project.groups) || [],
      inserts: (project && project.inserts) || [],
      cues: [],
      sfx_refused: [],
      attribution_owed: [],
      stats: {},
      references: []
    };

    const clips = (timelineState && Array.isArray(timelineState.clips)) ? timelineState.clips : [];
    const groups = Array.isArray(base.groups) ? base.groups : [];
    const nextCues = [];

    const applyCueMeta = (target, clip) => {
      const fIn = Math.max(0, Math.min(5000, Math.round(Number(clip.fadeInMs) || 0)));
      const fOut = Math.max(0, Math.min(5000, Math.round(Number(clip.fadeOutMs) || 0)));
      if (fIn > 0) target.fade_in_ms = fIn;
      else delete target.fade_in_ms;
      if (fOut > 0) target.fade_out_ms = fOut;
      else delete target.fade_out_ms;
      const vfx = String(clip.voiceFx || 'none');
      if (vfx && vfx !== 'none') target.voice_fx = vfx;
      else delete target.voice_fx;
      if (Array.isArray(clip.keyframes) && clip.keyframes.length) {
        target.keyframes = clip.keyframes
          .filter((k) => k && Number.isFinite(Number(k.t)))
          .map((k) => ({ t: round3(Math.max(0, Number(k.t))), gain_db: round3(Number(k.gainDb != null ? k.gainDb : k.gain_db) || 0) }));
      } else {
        delete target.keyframes;
      }
      if (clip.muted) target.muted = true;
      else if (Object.prototype.hasOwnProperty.call(target, 'muted')) delete target.muted;
    };

    for (let i = 0; i < clips.length; i++) {
      const clip = clips[i];
      if (!clip) continue;
      const startTime = round3(Math.max(0, Number(clip.startTime) || 0));
      const onsetSec = Math.max(0, Number.isFinite(Number(clip.onsetSec)) ? Number(clip.onsetSec) : 0);
      const gainDb = round3(Number.isFinite(Number(clip.gainDb)) ? Number(clip.gainDb) : 0);

      if (clip.planCue && typeof clip.planCue === 'object') {
        const merged = deepClone(clip.planCue);
        const origT = Number.isFinite(Number(merged.t)) ? Number(merged.t) : startTime;
        const origEventT = Number.isFinite(Number(merged.event_t)) ? Number(merged.event_t) : round3(origT + onsetSec);
        const delta = startTime - origT;
        merged.t = startTime;
        merged.event_t = round3(Math.max(0, origEventT + delta));
        if (clip.planPath != null && clip.planPath !== '') merged.path = clip.planPath;
        const laneChanged = typeof clip.planTrackInitial === 'number' && Number(clip.track || 0) !== clip.planTrackInitial;
        merged.role = laneChanged ? trackIndexToRole(clip.track) : (clip.planRole || merged.role || trackIndexToRole(clip.track));
        if (Object.prototype.hasOwnProperty.call(merged, 'fader_db')) merged.fader_db = gainDb;
        if (Object.prototype.hasOwnProperty.call(merged, 'gain_db') || !Object.prototype.hasOwnProperty.call(merged, 'fader_db')) {
          merged.gain_db = gainDb;
        }
        applyCueMeta(merged, clip);
        nextCues.push(merged);
      } else {
        const file = String(clip.id || clip.name || ('clip-' + i));
        const role = trackIndexToRole(clip.track);
        const out = {
          id: clip.eventId || ('cue-ui-' + (i + 1)),
          beat_id: nearestGroupBeatId(groups, startTime),
          t: startTime,
          event_t: round3(startTime + onsetSec),
          file: file,
          path: (clip.planPath || clip.path || file),
          role: clip.planRole || role,
          fader_db: gainDb,
          gain_db: gainDb,
          reason: 'manual_studio_edit',
          origin_verified_real_foley: !isSynthesizedOwnFile(file)
        };
        applyCueMeta(out, clip);
        nextCues.push(out);
      }
    }

    nextCues.sort((a, b) => (Number(a.t) || 0) - (Number(b.t) || 0));
    base.cues = nextCues;
    const va = (opts && opts.videoAudio) || (project && project.videoAudio) || null;
    if (va && typeof va === 'object') {
      base.video_audio = deepClone(va);
    }
    const gr = (opts && opts.grade) || (project && project.grade) || null;
    if (gr && typeof gr === 'object') {
      base.grade = deepClone(gr);
    }
    base.mastering = Object.assign(
      { target_lufs: -16.0, true_peak_dbtp: -1.5 },
      (opts && opts.mastering && typeof opts.mastering === 'object') ? opts.mastering : {}
    );
    return base;
  }

  function hasInsertNear(inserts, t, padSec) {
    if (!Array.isArray(inserts) || !inserts.length) return false;
    const pad = padSec == null ? 0.25 : padSec;
    for (const ins of inserts) {
      if (!ins || typeof ins !== 'object') continue;
      const st = Number(ins.start != null ? ins.start : (ins.t != null ? ins.t : NaN));
      const en = Number(ins.end != null ? ins.end : (Number.isFinite(st) ? st + (Number(ins.dur || ins.duration) || 0.3) : NaN));
      if (!Number.isFinite(st)) continue;
      if (t >= st - pad && t <= (Number.isFinite(en) ? en : st) + pad) return true;
    }
    return false;
  }

  function lintPipelinePlan(project, timelineState, catalog) {
    const items = [];
    const clips = (timelineState && Array.isArray(timelineState.clips))
      ? timelineState.clips
      : ((project && Array.isArray(project.clips)) ? project.clips : []);
    const groups = (project && Array.isArray(project.groups)) ? project.groups : [];
    const inserts = (project && Array.isArray(project.inserts)) ? project.inserts : [];
    const activeEntries = [];

    for (let i = 0; i < clips.length; i++) {
      const clip = clips[i];
      if (!clip || clip.muted) continue;
      const cue = clip.planCue || {};
      const file = String(cue.file || clip.id || clip.name || '');
      const role = String(clip.planRole || cue.role || trackIndexToRole(clip.track)).toLowerCase();
      const t = Number(clip.startTime) || 0;
      const onsetSec = Number.isFinite(Number(clip.onsetSec))
        ? Number(clip.onsetSec)
        : (catalog && catalog.sounds && catalog.sounds[clip.id] ? (Number(catalog.sounds[clip.id].onsetSec) || 0) : 0);
      const eventT = Number.isFinite(Number(clip.beatTime))
        ? Number(clip.beatTime)
        : (Number.isFinite(Number(cue.event_t)) ? Number(cue.event_t) : round3(t + onsetSec));
      const gainDb = Number.isFinite(Number(clip.gainDb))
        ? Number(clip.gainDb)
        : (Number.isFinite(Number(cue.fader_db)) ? Number(cue.fader_db) : 0);

      activeEntries.push({ clipIndex: i, t, eventT, file, role, gainDb });

      // 1. REAL_FOLEY_ONLY (Error)
      if (cue.origin_verified_real_foley === false || isSynthesizedOwnFile(file)) {
        items.push({
          id: 'foley-' + i,
          rule: 'REAL_FOLEY_ONLY',
          severity: 'error',
          t: round3(t),
          clipIndex: i,
          message: 'Synthesized or unverified SFX "' + basenameOf(file) + '" cannot ship in final mixes.',
          fixHint: 'Replace with verified real foley from the Reels/Quarantine/library catalog.'
        });
      }

      // 2. NO_WHOOSH_ON_TEXT (Error)
      const isWhoosh = role === 'whoosh' || role === 'movement' || WHOOSH_RX.test(file);
      if (isWhoosh && groups.length) {
        const hitGroup = groups.find(g => {
          const gs = Number(g.start);
          const ge = Number(g.emphasis_start);
          return (Number.isFinite(gs) && Math.abs(eventT - gs) <= 0.12) ||
            (Number.isFinite(ge) && Math.abs(eventT - ge) <= 0.12);
        });
        if (hitGroup && !hasInsertNear(inserts, eventT, 0.22)) {
          items.push({
            id: 'whoosh-text-' + i,
            rule: 'NO_WHOOSH_ON_TEXT',
            severity: 'error',
            t: round3(t),
            clipIndex: i,
            message: 'Whoosh/movement cue "' + basenameOf(file) + '" lands on text onset "' + String(hitGroup.text || '').slice(0, 28) + '" without an insert/wipe.',
            fixHint: 'Swap to a dry click/pop/foley cue or reserve whooshes for cuts/slides.'
          });
        }
      }

      // 3. ONSET_LOCK_DRIFT (Warn)
      const catEntry = catalog && catalog.sounds ? (resolveCatalogSound(catalog, file).entry) : null;
      const expectedOnset = catEntry && Number.isFinite(Number(catEntry.onsetSec)) ? Number(catEntry.onsetSec) : null;
      if (expectedOnset != null && Number.isFinite(eventT)) {
        const actualOnset = eventT - t;
        if (Math.abs(actualOnset - expectedOnset) > 0.04) {
          items.push({
            id: 'onset-' + i,
            rule: 'ONSET_LOCK_DRIFT',
            severity: 'warn',
            t: round3(t),
            clipIndex: i,
            message: 'Onset offset is ' + Math.round(actualOnset * 1000) + ' ms (expected ~' + Math.round(expectedOnset * 1000) + ' ms for ' + basenameOf(file) + ').',
            fixHint: 'Align clip start to event_t - onset_s.'
          });
        }
      }

      // 4. LOUDNESS_HEADROOM (Warn)
      if (gainDb > -2.0) {
        items.push({
          id: 'loud-' + i,
          rule: 'LOUDNESS_HEADROOM',
          severity: 'warn',
          t: round3(t),
          clipIndex: i,
          message: 'Clip "' + basenameOf(file) + '" is hot at ' + (gainDb > 0 ? '+' : '') + gainDb.toFixed(1) + ' dB (risks masking voice).',
          fixHint: 'Keep SFX between -9.0 dB and -4.0 dB under dialogue.'
        });
      }
    }

    // 4b. LOUDNESS_HEADROOM density (>3 simultaneous cues within 80ms)
    const sorted = activeEntries.slice().sort((a, b) => a.t - b.t);
    for (let i = 0; i < sorted.length; i++) {
      let cluster = 1;
      for (let j = i + 1; j < sorted.length && sorted[j].t - sorted[i].t <= 0.08; j++) cluster++;
      if (cluster > 3) {
        items.push({
          id: 'density-' + i,
          rule: 'LOUDNESS_HEADROOM',
          severity: 'warn',
          t: round3(sorted[i].t),
          clipIndex: sorted[i].clipIndex,
          message: cluster + ' cues fire within 80 ms at ' + sorted[i].t.toFixed(2) + 's (crowded transient pileup).',
          fixHint: 'Thin or stagger overlapping SFX by at least 80–120 ms.'
        });
        i += cluster - 1;
      }
    }

    // 5. OVERLAY_ZONE_CAP (Error: >2 simultaneous inserts + active caption groups)
    if (inserts.length) {
      const checkTimes = new Set();
      for (const ins of inserts) {
        const st = Number(ins && (ins.start != null ? ins.start : ins.t));
        if (Number.isFinite(st)) checkTimes.add(round3(st + 0.01));
      }
      for (const ts of checkTimes) {
        const activeInserts = inserts.filter(ins => {
          const st = Number(ins && (ins.start != null ? ins.start : ins.t));
          const en = Number(ins && (ins.end != null ? ins.end : (st + (Number(ins.dur || ins.duration) || 0.3))));
          return Number.isFinite(st) && ts >= st && ts <= en;
        });
        const activeGroups = groups.filter(g => ts >= (Number(g.start) || 0) && ts <= (Number(g.end) || 0));
        const zoneCount = activeInserts.length + (activeGroups.length ? 1 : 0);
        if (zoneCount > 2) {
          items.push({
            id: 'zones-' + String(ts).replace('.', '_'),
            rule: 'OVERLAY_ZONE_CAP',
            severity: 'error',
            t: ts,
            clipIndex: -1,
            message: zoneCount + ' simultaneous overlay zones at ' + ts.toFixed(2) + 's (strictly max 1–2 per beat).',
            fixHint: 'Drop or stagger an insert so the frame stays uncluttered.'
          });
        }
      }
    }

    // 6. NO_CLINICAL_COPY (Warn)
    for (let gi = 0; gi < groups.length; gi++) {
      const g = groups[gi];
      const txt = String((g && g.text) || '');
      const m = CLINICAL_RX.exec(txt);
      if (m) {
        items.push({
          id: 'copy-g-' + gi,
          rule: 'NO_CLINICAL_COPY',
          severity: 'warn',
          t: round3(Number(g.start) || 0),
          clipIndex: -1,
          message: 'Caption group #' + (gi + 1) + ' contains clinical/hex token "' + m[0] + '".',
          fixHint: 'Remove hex codes and technical labels from viewer-facing text.'
        });
      }
    }
    for (let ii = 0; ii < inserts.length; ii++) {
      const ins = inserts[ii];
      const raw = String((ins && (ins.text || ins.label || ins.title || '')) || '');
      const m = CLINICAL_RX.exec(raw);
      if (m) {
        items.push({
          id: 'copy-ins-' + ii,
          rule: 'NO_CLINICAL_COPY',
          severity: 'warn',
          t: round3(Number(ins && (ins.start != null ? ins.start : ins.t)) || 0),
          clipIndex: -1,
          message: 'Insert #' + (ii + 1) + ' contains clinical/hex token "' + m[0] + '".',
          fixHint: 'Remove hex codes and technical labels from visual overlays.'
        });
      }
    }

    items.sort((a, b) => (a.severity === b.severity ? a.t - b.t : (a.severity === 'error' ? -1 : 1)));
    const errors = items.filter(it => it.severity === 'error').length;
    const warnings = items.filter(it => it.severity === 'warn').length;
    return { errors, warnings, items };
  }

  return {
    PROJECT_SCHEMA,
    PIPELINE_TRACKS,
    ROLE_TARGET_DB,
    detectPipelineJson,
    roleToTrackIndex,
    trackIndexToRole,
    isSynthesizedOwnFile,
    resolveCatalogSound,
    importProject,
    exportPlanJson,
    lintPipelinePlan
  };
});
