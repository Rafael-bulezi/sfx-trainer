/**
 * SOUNDFIT AI Swarm Cursor Overlay
 * Pure UMD module (zero external deps, Node unit-testable + live browser DOM).
 * Resolves semantic anchors (timeline, word, viewport, lint, inspector) into
 * spring-interpolated specialist cursors (S01..S12) with click ripples, human
 * override locks, live SSE/WebSocket rooms, and 60fps JSONL replay.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.SFX_SWARM = factory();
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  const SCHEMA = 'soundfit-swarm-event/v1';

  const AGENTS = [
    { id: 'S01', name: 'Director',     color: '#F59E0B', ink: '#1f1200', domain: 'director',    module: null },
    { id: 'S02', name: 'Transcriber',  color: '#38BDF8', ink: '#041d2e', domain: 'transcript',  module: null },
    { id: 'S03', name: 'Typographer',  color: '#84CC16', ink: '#102400', domain: 'captions',    module: null },
    { id: 'S04', name: 'Camera Rig',   color: '#A855F7', ink: '#1e0638', domain: 'camera',      module: 'rig' },
    { id: 'S05', name: 'Motion',       color: '#06B6D4', ink: '#002129', domain: 'motion',      module: 'motion' },
    { id: 'S06', name: 'Props',        color: '#FBBF24', ink: '#261700', domain: 'props',       module: null },
    { id: 'S07', name: 'Compositor',   color: '#EC4899', ink: '#2d061b', domain: 'compositing', module: 'scopes' },
    { id: 'S08', name: 'Colorist',     color: '#E879F9', ink: '#2b0930', domain: 'color',       module: 'color' },
    { id: 'S09', name: 'SFX Foley',    color: '#10B981', ink: '#002618', domain: 'sfx',         module: 'sfx' },
    { id: 'S10', name: 'Voice DSP',    color: '#F97316', ink: '#2c1000', domain: 'dsp',         module: 'audio' },
    { id: 'S11', name: 'Pacing Cuts',  color: '#14B8A6', ink: '#032622', domain: 'topology',    module: null },
    { id: 'S12', name: 'QA Critic',    color: '#EF4444', ink: '#2c0505', domain: 'qa',          module: null }
  ];

  const AGENT_MAP = new Map(AGENTS.map((a) => [a.id, a]));
  const VALID_TYPES = new Set(['op', 'cursor', 'lock', 'unlock', 'status', 'done']);
  const VALID_SURFACES = new Set(['timeline', 'word', 'viewport', 'lint', 'inspector']);
  const MUTATING_OPS = new Set(['add_cue', 'move_cue', 'delete_cue', 'set_gain', 'mute_cue', 'replace_cue', 'swap_cue', 'set_fade', 'set_voice_fx', 'set_dsp', 'set_grade', 'set_lut', 'set_transform', 'set_rig_angle', 'set_rig_curve', 'camera_kf', 'set_speed', 'set_compositing', 'set_transition', 'set_speed_curve', 'set_caption_style', 'set_ducking', 'add_marker', 'split_video', 'trim_video', 'set_video_audio', 'sync_plan']);
  const OP_MODULE = {
    set_rig_angle: 'rig', camera_kf: 'rig',
    set_rig_curve: 'motion', set_transform: 'motion',
    set_grade: 'color', set_lut: 'color',
    set_compositing: 'scopes',
    set_voice_fx: 'audio', set_dsp: 'audio', set_video_audio: 'audio',
    add_cue: 'sfx', move_cue: 'sfx', replace_cue: 'sfx', swap_cue: 'sfx'
  };
  function requiredModuleForOp(op) {
    return OP_MODULE[String(op || '').trim().toLowerCase()] || null;
  }
  const PRESENCE_CHANNEL = 'soundfit-swarm-presence';
  const STATUS_TTL_MS = 3800;
  const CURSOR_HOLD_MS = 25000;
  const CURSOR_FADE_MS = 5000;

  function getAgent(id) {
    const key = String(id || '').toUpperCase().trim();
    if (key === 'HUMAN' || key === 'YOU') {
      return { id: 'HUMAN', name: 'You', color: '#FFFFFF', ink: '#0b140e' };
    }
    return AGENT_MAP.get(key) || {
      id: key || 'S00',
      name: 'Agent',
      color: '#58CC02',
      ink: '#0d2200'
    };
  }

  function normalizeAnchor(raw) {
    if (!raw || typeof raw !== 'object') return null;
    const surface = String(raw.surface || '').toLowerCase().trim();
    if (!VALID_SURFACES.has(surface)) return null;
    if (surface === 'timeline') {
      const time = Number(raw.time);
      const track = Number.isFinite(Number(raw.track)) ? Math.max(0, Math.floor(Number(raw.track))) : 0;
      if (!Number.isFinite(time)) return null;
      return { surface: 'timeline', time: Math.max(0, Math.round(time * 1000) / 1000), track };
    }
    if (surface === 'word') {
      const out = { surface: 'word' };
      if (Number.isFinite(Number(raw.wordIndex))) out.wordIndex = Math.max(0, Math.floor(Number(raw.wordIndex)));
      if (Number.isFinite(Number(raw.time))) out.time = Math.max(0, Math.round(Number(raw.time) * 1000) / 1000);
      if (out.wordIndex == null && out.time == null) return null;
      return out;
    }
    if (surface === 'viewport') {
      const nx = Number(raw.normX);
      const ny = Number(raw.normY);
      if (!Number.isFinite(nx) || !Number.isFinite(ny)) return null;
      return {
        surface: 'viewport',
        normX: Math.max(0, Math.min(1, nx)),
        normY: Math.max(0, Math.min(1, ny))
      };
    }
    if (surface === 'lint') {
      return {
        surface: 'lint',
        rule: String(raw.rule || '').slice(0, 64),
        time: Number.isFinite(Number(raw.time)) ? Math.max(0, Number(raw.time)) : undefined
      };
    }
    return {
      surface: 'inspector',
      control: String(raw.control || 'basic').slice(0, 32)
    };
  }

  function normalizeEvent(raw, fallbackTs) {
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
    const agentMeta = getAgent(raw.agent);
    const type = VALID_TYPES.has(String(raw.type || '').toLowerCase())
      ? String(raw.type).toLowerCase()
      : 'cursor';
    const tsRaw = raw.ts != null ? Number(raw.ts) : (typeof fallbackTs === 'number' ? fallbackTs : Date.now());
    const ts = Number.isFinite(tsRaw) ? tsRaw : Date.now();
    const anchor = normalizeAnchor(raw.anchor);
    const payload = (raw.payload && typeof raw.payload === 'object' && !Array.isArray(raw.payload))
      ? raw.payload
      : {};
    const clipId = raw.clipId != null
      ? String(raw.clipId).slice(0, 140)
      : (payload.id != null ? String(payload.id).slice(0, 140) : '');
    return {
      schema: SCHEMA,
      agent: agentMeta.id,
      name: String(raw.name || agentMeta.name).slice(0, 32),
      color: /^#[0-9a-f]{3,8}$/i.test(String(raw.color || '')) ? String(raw.color) : agentMeta.color,
      source: raw.source ? String(raw.source).toLowerCase().slice(0, 24) : '',
      type,
      op: raw.op ? String(raw.op).slice(0, 48) : '',
      anchor,
      payload,
      clipId,
      status: String(raw.status || '').slice(0, 120),
      ts
    };
  }

  function parseJsonl(text) {
    const events = [];
    let skipped = 0;
    const lines = String(text || '').split(/\r?\n/);
    for (let i = 0; i < lines.length; i++) {
      const line = lines[i].trim();
      if (!line || line.startsWith('#') || line.startsWith('//')) continue;
      try {
        const obj = JSON.parse(line);
        const ev = normalizeEvent(obj, i * 180);
        if (ev) events.push(ev);
        else skipped++;
      } catch (_) {
        skipped++;
      }
    }
    events.sort((a, b) => a.ts - b.ts);
    return { events, skipped };
  }

  function clamp(v, lo, hi) {
    return Math.max(lo, Math.min(hi, v));
  }

  function quinticInOut(u) {
    const t = clamp(u, 0, 1);
    return t < 0.5 ? 16 * t * t * t * t * t : 1 - Math.pow(-2 * t + 2, 5) / 2;
  }

  function buildArcPlan(from, to, agentId) {
    const x0 = Number(from && from.x) || 0;
    const y0 = Number(from && from.y) || 0;
    const x3 = Number(to && to.x) || 0;
    const y3 = Number(to && to.y) || 0;
    const dx = x3 - x0;
    const dy = y3 - y0;
    const dist = Math.hypot(dx, dy);
    const nx = dist > 1 ? -dy / dist : 0;
    const ny = dist > 1 ? dx / dist : 0;
    const idNum = parseInt(String(agentId || '1').replace(/\D/g, ''), 10) || 1;
    const sign = (idNum % 2 === 0 ? 1 : -1) * (dx >= 0 ? 1 : -1);
    const bow = dist > 28 ? sign * Math.min(0.18 * dist, 64) : 0;
    const durationMs = Math.round(clamp(180 + 0.45 * dist, 240, 620));
    return {
      p0: { x: x0, y: y0 },
      p1: { x: x0 + 0.30 * dx + nx * bow, y: y0 + 0.30 * dy + ny * bow },
      p2: { x: x0 + 0.72 * dx + nx * (bow * 0.45), y: y0 + 0.72 * dy + ny * (bow * 0.45) },
      p3: { x: x3, y: y3 },
      dist,
      durationMs
    };
  }

  function sampleBezierArc(plan, u) {
    const t = quinticInOut(u);
    const mt = 1 - t;
    const a = mt * mt * mt;
    const b = 3 * mt * mt * t;
    const c = 3 * mt * t * t;
    const d = t * t * t;
    return {
      x: a * plan.p0.x + b * plan.p1.x + c * plan.p2.x + d * plan.p3.x,
      y: a * plan.p0.y + b * plan.p1.y + c * plan.p2.y + d * plan.p3.y
    };
  }

  function spreadCursors(entries, minR) {
    const r = Math.max(12, Number(minR) || 28);
    const pts = (entries || []).map((e) => ({ x: Number(e.x) || 0, y: Number(e.y) || 0, ox: 0, oy: 0 }));
    for (let iter = 0; iter < 2; iter++) {
      for (let i = 0; i < pts.length; i++) {
        for (let j = i + 1; j < pts.length; j++) {
          const ax = pts[i].x + pts[i].ox;
          const ay = pts[i].y + pts[i].oy;
          const bx = pts[j].x + pts[j].ox;
          const by = pts[j].y + pts[j].oy;
          let dx = bx - ax;
          let dy = by - ay;
          let d = Math.hypot(dx, dy);
          if (d < r) {
            if (d < 0.01) {
              const ang = ((i * 7 + j * 13) % 12) * (Math.PI / 6);
              dx = Math.cos(ang);
              dy = Math.sin(ang);
              d = 1;
            }
            const push = (r - d) * 0.52;
            const ux = dx / d;
            const uy = dy / d;
            pts[i].ox -= ux * push;
            pts[i].oy -= uy * push;
            pts[j].ox += ux * push;
            pts[j].oy += uy * push;
          }
        }
      }
    }
    return pts.map((p) => ({ ox: Math.round(p.ox * 10) / 10, oy: Math.round(p.oy * 10) / 10 }));
  }

  function resolveOpTarget(ev) {
    if (!ev || typeof ev !== 'object') return null;
    const op = String(ev.op || '').toLowerCase();
    const p = (ev.payload && typeof ev.payload === 'object') ? ev.payload : {};
    const shortFile = (f) => String(f || '').split(/[\\/]/).pop().replace(/\.(wav|mp3|ogg|m4a|flac|webm)$/i, '').slice(0, 22);
    if (op === 'set_grade' || op === 'set_lut') {
      const preset = String(p.preset || p.lut || '').toLowerCase().replace(/[^a-z0-9-]/g, '');
      return {
        selectors: preset ? ['[data-ed-lut="' + preset + '"]', '#edGradePresets', '#edLeftDock'] : ['#edGradePresets', '#edLeftDock'],
        label: preset ? ('Grade · ' + preset) : 'Color Grade'
      };
    }
    if (op === 'set_speed' || op === 'set_speed_curve') {
      const spd = p.speed != null ? String(p.speed) : (p.playbackRate != null ? String(p.playbackRate) : '');
      return {
        selectors: spd ? ['[data-ed-speed="' + spd + '"]', '#edSpeedRow', '#edInspector'] : ['#edSpeedRow', '#edInspector'],
        label: spd ? ('Speed · ' + spd + '×') : 'Speed curve'
      };
    }
    if (op === 'set_caption_style') {
      return {
        selectors: ['#edLiveCaption', '#edGuideCapsBtn', '#edStageInner'],
        label: 'Caption · ' + String(p.style || 'editorial')
      };
    }
    if (op === 'set_rig_angle') {
      const ang = String(p.angle || '').toUpperCase().replace(/[^A-F]/g, '');
      return {
        module: 'rig',
        selectors: ang ? ['[data-rig-angle="' + ang + '"]', '#edRigAngles', '#edRigStage'] : ['#edRigAngles', '#edRigStage'],
        label: ang ? ('Angle · ' + ang) : '2.5D Rig'
      };
    }
    if (op === 'set_rig_curve') {
      const crv = String(p.curve || '').toUpperCase().replace(/[^T1-7]/g, '');
      return {
        module: 'motion',
        selectors: crv ? ['[data-rig-curve="' + crv + '"]', '#edRigCurves', '#edTransformCard'] : ['#edRigCurves', '#edTransformCard'],
        label: crv ? ('Curve · ' + crv) : 'Motion Curve'
      };
    }
    if (op === 'set_transform' || op === 'camera_kf') {
      const sc = p.scale != null ? Number(p.scale) : (p.zoom != null ? Number(p.zoom) : null);
      const sel = op === 'camera_kf'
        ? ['#edRigAddKfBtn', '#edRigStage', '#edStageInner']
        : (p.rotateDeg != null ? ['#edTrRot', '#edTransformCard', '#edStageInner']
          : (p.panX != null || p.panY != null ? ['#edXyPad', '#edTransformCard', '#edStageInner'] : ['#edTrScale', '#edTransformCard', '#edStageInner']));
      return {
        module: op === 'camera_kf' ? 'rig' : 'motion',
        selectors: sel,
        label: sc ? ('Rig · ' + sc.toFixed(2) + '×') : '2.5D Rig'
      };
    }
    if (op === 'set_dsp') {
      const sel = p.hpfHz != null ? ['#edDspHpf', '#edDspCard']
        : (p.denoise != null ? ['#edDspDnBtn', '#edDspCard']
          : (p.deesser != null ? ['#edDspDsBtn', '#edDspCard']
            : (p.multiband != null ? ['#edDspMbBtn', '#edDspCard']
              : (p.reverb != null ? ['#edDspReverbSel', '#edDspCard'] : ['#edEqCurveSvg', '#edDspCard']))));
      return { module: 'audio', selectors: sel, label: 'DSP · ' + (p.label || 'Voice chain') };
    }
    if (op === 'set_voice_fx' || op === 'set_video_audio') {
      return {
        module: 'audio',
        selectors: [p.voiceFx ? '[data-vfx-pick="' + String(p.voiceFx).replace(/[^a-z0-9-]/gi, '') + '"]' : '', '#edDspCard', '#edInspector'].filter(Boolean),
        label: 'Voice · ' + String(p.voiceFx || p.preset || 'FX')
      };
    }
    if (op === 'split_video' || op === 'trim_video') {
      return {
        selectors: ['#edSplitBtn', '#edSetInBtn', '#edTimelineSlot'],
        label: op === 'split_video' ? 'Cut · Split' : 'Cut · Trim'
      };
    }
    if (op === 'set_workspace_modules') {
      return { selectors: ['#edBoxModeBtn', '#edGuidesBar'], label: 'Layout · ' + (p.boxMode === '4' ? '4-Box' : '2-Box') };
    }
    if (op === 'qa_check') {
      return { selectors: ['#edPlayBtn', '#edStageInner'], label: 'QA · Verify' };
    }
    if (op === 'set_transition' || op === 'set_compositing' || op === 'set_ducking') {
      return { selectors: ['#edStageInner', '#edInspector'], label: op.replace('set_', '') };
    }
    if (op === 'bind_source') {
      return { selectors: ['#edVideosBtn', '#edSwarmHeaderBtn'], label: 'Bound · ' + shortFile(p.source || 'clip') };
    }
    if (op === 'sync_plan') {
      return { selectors: ['#edStageInner', '#edSwarmHeaderBtn'], label: 'Sync Full Plan' };
    }
    if (op === 'add_cue' || op === 'move_cue' || op === 'replace_cue' || op === 'swap_cue' || op === 'delete_cue') {
      const t = Number(p.t != null ? p.t : (ev.anchor && ev.anchor.time));
      const trk = Number.isInteger(p.track) ? p.track : (ev.anchor && Number.isInteger(ev.anchor.track) ? ev.anchor.track : 0);
      return {
        anchor: Number.isFinite(t) ? { surface: 'timeline', time: t, track: trk } : null,
        selectors: ['#tlScrollViewport', '#edTimelineSlot'],
        label: (op === 'delete_cue' ? '− ' : '+ ') + shortFile(p.file || ev.clipId || 'cue') + (Number.isFinite(t) ? (' @ ' + t.toFixed(1) + 's') : ''),
        isClipGhost: op === 'add_cue' || op === 'move_cue'
      };
    }
    if (op === 'add_marker') {
      const t = Number(p.t != null ? p.t : (ev.anchor && ev.anchor.time));
      return {
        anchor: Number.isFinite(t) ? { surface: 'timeline', time: t, track: 0 } : null,
        selectors: ['#tlRuler', '#tlScrollViewport'],
        label: '◆ ' + String(p.label || (Number.isFinite(t) ? (t.toFixed(1) + 's') : 'Marker'))
      };
    }
    if (ev.type === 'done') {
      return { selectors: ['#edPlayBtn', '#edStageInner'], label: 'Ready · Play' };
    }
    return null;
  }

  /**
   * Pure semantic-to-viewport coordinate resolver.
   * Zero raw pixels in event payloads: zooming, scrolling, or resizing the window
   * always recomputes live cursor targets cleanly.
   */
  function resolveAnchor(anchor, layout) {
    if (!anchor || !layout) return null;

    if (anchor.surface === 'timeline' && layout.timelineRect && layout.timelineRect.width > 0) {
      const tr = layout.timelineRect;
      const pps = Math.max(1, Number(layout.pps) || 100);
      const scrollLeft = Number(layout.scrollLeft) || 0;
      const rawX = tr.left + (anchor.time * pps) - scrollLeft;
      const x = clamp(rawX, tr.left + 8, tr.left + tr.width - 10);
      const laneRect = (layout.laneRects && layout.laneRects[anchor.track]) || null;
      let y = tr.top + tr.height * 0.5;
      let box = null;
      if (laneRect && laneRect.height > 0) {
        y = laneRect.top + laneRect.height * 0.5;
        if (rawX >= tr.left - 24 && rawX <= tr.left + tr.width + 24) {
          box = { left: x - 18, top: laneRect.top + 2, width: 36, height: Math.max(12, laneRect.height - 4) };
        }
      }
      return { x, y, box, inView: rawX >= tr.left && rawX <= tr.left + tr.width };
    }

    if (anchor.surface === 'word') {
      const wr = layout.wordRulerRect;
      if (anchor.wordIndex != null && layout.wordRects && layout.wordRects[anchor.wordIndex]) {
        const w = layout.wordRects[anchor.wordIndex];
        return {
          x: w.left + w.width * 0.5,
          y: w.top + w.height * 0.5,
          box: { left: w.left - 2, top: w.top - 2, width: w.width + 4, height: w.height + 4 },
          inView: true
        };
      }
      if (wr && wr.width > 0 && anchor.time != null) {
        const pps = Math.max(1, Number(layout.pps) || 100);
        const scrollLeft = Number(layout.scrollLeft) || 0;
        const rawX = wr.left + (anchor.time * pps) - scrollLeft;
        const x = clamp(rawX, wr.left + 8, wr.left + wr.width - 10);
        return { x, y: wr.top + wr.height * 0.5, box: null, inView: rawX >= wr.left && rawX <= wr.left + wr.width };
      }
      if (layout.timelineRect) {
        return resolveAnchor({ surface: 'timeline', time: anchor.time || 0, track: 0 }, layout);
      }
      return null;
    }

    if (anchor.surface === 'viewport' && layout.viewportRect && layout.viewportRect.width > 0) {
      const vr = layout.viewportRect;
      const x = vr.left + clamp(anchor.normX, 0, 1) * vr.width;
      const y = vr.top + clamp(anchor.normY, 0, 1) * vr.height;
      return {
        x,
        y,
        box: { left: x - 20, top: y - 20, width: 40, height: 40 },
        inView: true
      };
    }

    if (anchor.surface === 'lint') {
      const ruleKey = String(anchor.rule || '').toUpperCase();
      if (ruleKey && layout.lintRects && layout.lintRects[ruleKey]) {
        const lr = layout.lintRects[ruleKey];
        return {
          x: lr.left + Math.min(lr.width * 0.65, 180),
          y: lr.top + lr.height * 0.5,
          box: { left: lr.left - 2, top: lr.top - 2, width: lr.width + 4, height: lr.height + 4 },
          inView: true
        };
      }
      if (layout.lintTabRect && layout.lintTabRect.width > 0) {
        const t = layout.lintTabRect;
        return {
          x: t.left + t.width * 0.5,
          y: t.top + t.height * 0.5,
          box: { left: t.left - 2, top: t.top - 2, width: t.width + 4, height: t.height + 4 },
          inView: true
        };
      }
      return null;
    }

    if (anchor.surface === 'inspector' && layout.inspectorRect && layout.inspectorRect.width > 0) {
      const ir = layout.inspectorRect;
      return {
        x: ir.left + ir.width * 0.5,
        y: ir.top + Math.min(ir.height * 0.35, 120),
        box: null,
        inView: true
      };
    }

    return null;
  }

  function shouldBlockOp(ev, locksMap) {
    if (!ev || ev.agent === 'HUMAN' || ev.type !== 'op') return { blocked: false, reason: '' };
    if (!MUTATING_OPS.has(ev.op)) return { blocked: false, reason: '' };
    const cid = ev.clipId || (ev.payload && ev.payload.id) || '';
    if (!cid || !locksMap) return { blocked: false, reason: '' };
    const lock = locksMap instanceof Map ? locksMap.get(cid) : locksMap[cid];
    if (lock && lock.agent === 'HUMAN') {
      return { blocked: true, reason: 'Human override lock on "' + cid + '"' };
    }
    return { blocked: false, reason: '' };
  }

  function findClipIndex(clips, clipId, payload) {
    if (!Array.isArray(clips) || !clips.length) return -1;
    const targetId = String(clipId || (payload && payload.id) || '').trim();
    if (!targetId) return -1;
    return clips.findIndex((c) => c && (c.eventId === targetId || c.id === targetId || c.name === targetId));
  }

  function buildDemoSequence(opts) {
    const dur = Math.max(4, Math.min(60, Number(opts && opts.durationSec) || 12));
    const words = Array.isArray(opts && opts.words) ? opts.words : [];
    const maxTracks = Math.max(1, Number(opts && opts.trackCount) || 4);
    const tAt = (frac) => Math.round(clamp(frac, 0.04, 0.96) * dur * 100) / 100;
    const wordIdx = (frac) => (words.length ? Math.min(words.length - 1, Math.floor(frac * words.length)) : 0);
    const t0 = 0;
    const seq = [
      { agent: 'S01', type: 'status', ts: t0 + 0,    anchor: { surface: 'viewport', normX: 0.50, normY: 0.22 }, status: 'Briefing 12 specialists for pass 1' },
      { agent: 'S11', type: 'op',     ts: t0 + 180,  op: 'split_video', anchor: { surface: 'timeline', time: tAt(0.12), track: 0 }, status: 'Topology barrier: locking hook cuts' },
      { agent: 'S02', type: 'op',     ts: t0 + 380,  op: 'index_words', anchor: { surface: 'word', wordIndex: wordIdx(0.08), time: tAt(0.08) }, status: 'Indexing word onset timings' },
      { agent: 'S03', type: 'op',     ts: t0 + 580,  op: 'emphasis', anchor: { surface: 'word', wordIndex: wordIdx(0.22), time: tAt(0.22) }, status: 'Marking kinetic emphasis beat' },
      { agent: 'S04', type: 'op',     ts: t0 + 760,  op: 'set_rig_angle', payload: { angle: 'E' }, anchor: { surface: 'viewport', normX: 0.50, normY: 0.34 }, status: 'Locking E · Close eye-line' },
      { agent: 'S05', type: 'op',     ts: t0 + 960,  op: 'set_rig_curve', payload: { curve: 'T7' }, anchor: { surface: 'viewport', normX: 0.72, normY: 0.55 }, status: 'Applying S-Curve drift' },
      { agent: 'S06', type: 'op',     ts: t0 + 1160, op: 'prop', anchor: { surface: 'viewport', normX: 0.28, normY: 0.62 }, status: 'Placing lower-third badge zone' },
      { agent: 'S07', type: 'op',     ts: t0 + 1340, op: 'compose', anchor: { surface: 'viewport', normX: 0.50, normY: 0.535 }, status: 'Checking caption band clearance' },
      { agent: 'S08', type: 'op',     ts: t0 + 1520, op: 'set_grade', payload: { preset: 'cinema' }, status: 'Grading cinema LUT base' },
      { agent: 'S09', type: 'op',     ts: t0 + 1700, op: 'add_cue', clipId: 'demo-cue-1', anchor: { surface: 'timeline', time: tAt(0.18), track: Math.min(1, maxTracks - 1) }, payload: { id: 'demo-cue-1', file: 'reels/kenney-ui_click1.ogg', t: tAt(0.18), role: 'micro_foley', fader_db: -7.0 }, status: 'Locking micro-foley click' },
      { agent: 'S10', type: 'op',     ts: t0 + 1900, op: 'set_dsp', payload: { hpfHz: 95, label: 'HPF 95Hz' }, status: 'Trimming rumble + LUFS target' },
      { agent: 'S09', type: 'op',     ts: t0 + 2160, op: 'add_cue', clipId: 'demo-cue-2', anchor: { surface: 'timeline', time: tAt(0.42), track: 0 }, payload: { id: 'demo-cue-2', file: 'hf-whoosh.wav', t: tAt(0.42), role: 'movement', fader_db: -12.0 }, status: 'Aligning slide whoosh onset' },
      { agent: 'S12', type: 'op',     ts: t0 + 2420, op: 'qa_check', anchor: { surface: 'lint', rule: 'NO_WHOOSH_ON_TEXT', time: tAt(0.42) }, status: 'Auditing NO_WHOOSH_ON_TEXT' },
      { agent: 'S09', type: 'op',     ts: t0 + 2660, op: 'replace_cue', clipId: 'demo-cue-2', anchor: { surface: 'timeline', time: tAt(0.42), track: Math.min(1, maxTracks - 1) }, payload: { id: 'demo-cue-2', file: 'reels/kenney-ui_click5.ogg', role: 'micro_foley', fader_db: -7.0 }, status: 'Swapping whoosh to dry click' },
      { agent: 'S10', type: 'op',     ts: t0 + 2920, op: 'set_gain', clipId: 'demo-cue-1', anchor: { surface: 'inspector', control: 'gain' }, payload: { id: 'demo-cue-1', fader_db: -6.5 }, status: 'Checking -16 LUFS / -1.5 dBTP' },
      { agent: 'S12', type: 'done',   ts: t0 + 3240, op: 'qa_check', anchor: { surface: 'lint', rule: 'ONSET_LOCK_DRIFT' }, status: 'QA gate green' },
      { agent: 'S01', type: 'done',   ts: t0 + 3500, anchor: { surface: 'viewport', normX: 0.50, normY: 0.18 }, status: '12-agent swarm wave complete' }
    ];
    return seq.map((e) => normalizeEvent(e));
  }

  // ---------- Browser Runtime Controller ----------
  function createController() {
    const rt = {
      mounted: false,
      panelOpen: false,
      visible: true,
      applyOps: false,
      mode: 'idle', // idle | connecting | live | replay | paused | error
      modeLabel: 'Idle',
      roomUrl: '',
      projectId: '',
      roomKey: '',
      source: null, // EventSource | WebSocket
      log: [],
      feed: [],
      locks: new Map(),
      cursors: new Map(), // agentId -> { x, y, tx, ty, vx, vy, el, ringEl, boxEl, status, lastTs, rippleUntil, active }
      replayTimer: 0,
      replayIdx: 0,
      replaySpeed: 1,
      replayBaseTs: 0,
      replayStartPerf: 0,
      rafId: 0,
      opts: {},
      presenceBc: null,
      applyingAgentOp: false,
      boundSource: null,
      latestSyncPlan: null,
      dom: {}
    };

    function broadcastPresence(ev) {
      if (!isBrowser() || typeof BroadcastChannel === 'undefined') return;
      try {
        if (!rt.presenceBc) rt.presenceBc = new BroadcastChannel(PRESENCE_CHANNEL);
        const activeAgents = Array.from(rt.cursors.values()).filter((c) => c.active).map((c) => c.id);
        rt.presenceBc.postMessage({
          room: rt.projectId || 'local-editor',
          relay: rt.roomUrl || '',
          source: (ev && ev.source) || (rt.mode === 'replay' ? 'replay' : 'swarm'),
          activeCount: activeAgents.length,
          agents: activeAgents,
          lastAgent: ev ? ev.agent : '',
          lastStatus: ev ? ev.status : '',
          ts: Date.now()
        });
      } catch (_) {}
    }

    function isBrowser() {
      return typeof window !== 'undefined' && typeof document !== 'undefined';
    }

    function escapeHtml(s) {
      return String(s == null ? '' : s)
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;');
    }

    function collectLayout() {
      if (!isBrowser()) return null;
      const vp = document.getElementById('tlScrollViewport');
      const lanesEl = document.getElementById('tlLanesContainer');
      const wrEl = document.getElementById('tlWordRuler');
      const vidEl = document.getElementById('edVideo');
      const stageEl = document.getElementById('edViewport');
      const inspEl = document.getElementById('edInspector');
      const lintTab = document.querySelector('[data-insp-tab="lint"]');

      const tlState = (window.SFX_TIMELINE && window.SFX_TIMELINE.getState) ? window.SFX_TIMELINE.getState() : null;
      const laneRects = {};
      if (lanesEl) {
        lanesEl.querySelectorAll('.tl-lane').forEach((el) => {
          const idx = parseInt(el.dataset.track, 10);
          if (!Number.isNaN(idx)) laneRects[idx] = el.getBoundingClientRect();
        });
      }

      const wordRects = {};
      if (wrEl && !wrEl.classList.contains('hidden')) {
        wrEl.querySelectorAll('.tl-word-pill').forEach((el, domIdx) => {
          const idxAttr = el.dataset.wordIndex;
          const idx = idxAttr != null ? parseInt(idxAttr, 10) : domIdx;
          wordRects[idx] = el.getBoundingClientRect();
        });
      }

      const lintRects = {};
      document.querySelectorAll('#edInspLintList .ed-lint-item').forEach((el) => {
        const ruleEl = el.querySelector('.ed-lint-rule');
        const key = ruleEl ? ruleEl.textContent.trim().toUpperCase() : '';
        if (key && !lintRects[key]) lintRects[key] = el.getBoundingClientRect();
      });

      const videoVisible = vidEl && !vidEl.classList.contains('hidden') && vidEl.getBoundingClientRect().width > 20;
      const stageRect = videoVisible ? vidEl.getBoundingClientRect() : (stageEl ? stageEl.getBoundingClientRect() : null);

      return {
        timelineRect: vp ? vp.getBoundingClientRect() : null,
        scrollLeft: vp ? vp.scrollLeft : 0,
        scrollWidth: vp ? vp.scrollWidth : 0,
        pps: (tlState && tlState.pixelsPerSecond) || 100,
        laneRects,
        wordRulerRect: (wrEl && !wrEl.classList.contains('hidden')) ? wrEl.getBoundingClientRect() : null,
        wordRects,
        viewportRect: stageRect,
        lintRects,
        lintTabRect: lintTab ? lintTab.getBoundingClientRect() : null,
        inspectorRect: inspEl ? inspEl.getBoundingClientRect() : null
      };
    }

    function ensureCursorDom(agentId) {
      if (rt.cursors.has(agentId)) return rt.cursors.get(agentId);
      const meta = getAgent(agentId);
      const layer = rt.dom.layer;
      if (!layer) return null;

      const el = document.createElement('div');
      el.className = 'sw-cursor';
      el.dataset.agent = meta.id;
      el.style.setProperty('--sw-color', meta.color);
      el.style.setProperty('--sw-ink', meta.ink);
      el.innerHTML =
        '<svg class="sw-arrow" viewBox="0 0 20 20" width="18" height="18" aria-hidden="true">' +
          '<path d="M2.2 1.8 L17.6 8.2 L10.7 10.6 L8.1 17.5 Z" fill="var(--sw-color)" stroke="rgba(9,13,11,0.9)" stroke-width="1.4" stroke-linejoin="round"/>' +
        '</svg>' +
        '<div class="sw-pill"><span class="sw-id">' + escapeHtml(meta.id) + '</span><span class="sw-name">' + escapeHtml(meta.name) + '</span></div>' +
        '<div class="sw-status hidden"></div>' +
        '<div class="sw-ripple"></div>';
      layer.appendChild(el);

      const boxEl = document.createElement('div');
      boxEl.className = 'sw-target-box hidden';
      boxEl.style.setProperty('--sw-color', meta.color);
      layer.appendChild(boxEl);

      const ghostEl = document.createElement('div');
      ghostEl.className = 'sw-ghost-chip hidden';
      ghostEl.style.setProperty('--sw-color', meta.color);
      (rt.dom.ghostLayer || layer).appendChild(ghostEl);

      const cx = (typeof window !== 'undefined' ? window.innerWidth * 0.5 : 400);
      const cy = (typeof window !== 'undefined' ? window.innerHeight * 0.5 : 300);
      const st = {
        id: meta.id,
        color: meta.color,
        x: cx,
        y: cy,
        tx: cx,
        ty: cy,
        hasSpawned: false,
        el,
        statusEl: el.querySelector('.sw-status'),
        rippleEl: el.querySelector('.sw-ripple'),
        boxEl,
        ghostEl,
        anchor: null,
        targetSelector: null,
        arc: null,
        arcStart: 0,
        trail: [],
        queue: [],
        busyJob: null,
        hoverUntil: 0,
        lastTs: 0,
        active: false,
        rippleUntil: 0,
        boxUntil: 0
      };
      rt.cursors.set(agentId, st);
      return st;
    }

    function queryLiveTargetRect(selectors) {
      if (!isBrowser() || !Array.isArray(selectors)) return null;
      const vw = window.innerWidth || 0;
      const vh = window.innerHeight || 0;
      for (let i = 0; i < selectors.length; i++) {
        const sel = selectors[i];
        if (!sel) continue;
        let el = null;
        try { el = document.querySelector(sel); } catch (_) { el = null; }
        if (!el) continue;
        const r = el.getBoundingClientRect();
        if (!r || r.width <= 4 || r.height <= 4) continue;
        let left = Math.max(0, r.left), top = Math.max(0, r.top);
        let right = Math.min(vw, r.right), bottom = Math.min(vh, r.bottom);
        let anc = el.parentElement;
        while (anc && anc !== document.body && anc !== document.documentElement) {
          const cs = window.getComputedStyle ? window.getComputedStyle(anc) : null;
          if (cs && /(auto|scroll|hidden|clip)/.test(cs.overflow + cs.overflowX + cs.overflowY)) {
            const ar = anc.getBoundingClientRect();
            if (ar.width > 0 && ar.height > 0) {
              left = Math.max(left, ar.left);
              top = Math.max(top, ar.top);
              right = Math.min(right, ar.right);
              bottom = Math.min(bottom, ar.bottom);
            }
          }
          anc = anc.parentElement;
        }
        if (right - left > 4 && bottom - top > 4) {
          return {
            x: (left + right) * 0.5,
            y: (top + bottom) * 0.5,
            box: { left: left - 3, top: top - 3, width: (right - left) + 6, height: (bottom - top) + 6 },
            inView: true
          };
        }
      }
      return null;
    }

    function launchArc(c, pt, now, maxDurationMs) {
      const plan = buildArcPlan({ x: c.x, y: c.y }, { x: pt.x, y: pt.y }, c.id);
      if (maxDurationMs && plan.durationMs > maxDurationMs) plan.durationMs = maxDurationMs;
      c.arc = plan;
      c.arcStart = now;
      c.tx = pt.x;
      c.ty = pt.y;
      return plan.durationMs;
    }

    function drawTrails(now) {
      const cv = rt.dom.trailCanvas;
      if (!cv || !isBrowser()) return false;
      const vw = Math.max(1, window.innerWidth || 1);
      const vh = Math.max(1, window.innerHeight || 1);
      const rawDpr = Math.min(window.devicePixelRatio || 1, 2);
      const dpr = Math.min(rawDpr, 4096 / Math.max(vw, vh));
      const wantW = Math.round(vw * dpr);
      const wantH = Math.round(vh * dpr);
      if (cv.width !== wantW || cv.height !== wantH) {
        cv.width = wantW;
        cv.height = wantH;
      }
      const ctx = cv.getContext('2d');
      if (!ctx) return false;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, vw, vh);
      let any = false;
      rt.cursors.forEach((c) => {
        const tr = c.trail;
        if (!tr || tr.length < 2) return;
        while (tr.length && now - tr[0].t > 320) tr.shift();
        if (tr.length < 2) return;
        any = true;
        ctx.strokeStyle = c.color || '#58CC02';
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        for (let i = 1; i < tr.length; i++) {
          const a = tr[i - 1];
          const b = tr[i];
          const life = Math.max(0, 1 - (now - b.t) / 320);
          ctx.globalAlpha = life * 0.45 * (i / tr.length);
          ctx.lineWidth = Math.max(0.8, 3.2 * (i / tr.length));
          ctx.beginPath();
          ctx.moveTo(a.x, a.y);
          ctx.lineTo(b.x, b.y);
          ctx.stroke();
        }
      });
      ctx.globalAlpha = 1;
      return any;
    }

    function startAnimLoop() {
      if (rt.rafId || !isBrowser()) return;
      const tick = (now) => {
        rt.rafId = 0;
        let needMore = false;
        const layout = rt.visible ? collectLayout() : null;
        const activeArr = [];

        rt.cursors.forEach((c) => {
          if (!c.active) return;
          if (!rt.visible) {
            c.el.style.opacity = '0';
            c.boxEl.classList.add('hidden');
            if (c.ghostEl) c.ghostEl.classList.add('hidden');
            return;
          }
          if (c.busyJob) {
            needMore = true;
            const job = c.busyJob;
            if (job.phase === 'approach' && now >= job.commitAt - 90) {
              job.phase = 'hover';
              c.hoverUntil = job.commitAt + 40;
              c.el.classList.add('is-hovering');
            }
            if (now >= job.commitAt) {
              c.el.classList.remove('is-hovering');
              if (c.ghostEl) c.ghostEl.classList.add('hidden');
              c.rippleUntil = now + 480;
              c.boxUntil = now + 900;
              c.rippleEl.classList.remove('is-popping');
              void c.rippleEl.offsetWidth;
              c.rippleEl.classList.add('is-popping');
              const commitEv = job.ev;
              c.busyJob = null;
              if (commitEv && commitEv.type === 'op') {
                const recheck = shouldBlockOp(commitEv, rt.locks);
                const projLocked = typeof rt.opts.isProjectLocked === 'function' && rt.opts.isProjectLocked() && commitEv.op !== 'seek';
                if (recheck.blocked || projLocked) {
                  pushFeed(commitEv, 'HELD · ' + (projLocked ? 'project_qa_locked' : recheck.reason), true);
                } else {
                  rt.applyingAgentOp = true;
                  try { applyTimelineOp(commitEv); } finally { rt.applyingAgentOp = false; }
                }
              }
              if (c.queue.length) {
                const nextJob = c.queue.shift();
                const pt = nextJob.resolvePt(layout);
                if (pt) {
                  const fastCap = c.queue.length > 5 ? 160 : (c.queue.length > 2 ? 260 : 480);
                  const dMs = launchArc(c, pt, now, fastCap);
                  nextJob.pt = pt;
                  nextJob.commitAt = now + dMs + 90;
                  nextJob.phase = 'approach';
                  c.busyJob = nextJob;
                  c.lastTs = now;
                  if (c.ghostEl && nextJob.ghostLabel) {
                    c.ghostEl.textContent = nextJob.ghostLabel;
                    c.ghostEl.classList.toggle('is-clip', !!nextJob.isClipGhost);
                    c.ghostEl.style.left = Math.round(pt.x) + 'px';
                    c.ghostEl.style.top = Math.round(pt.y) + 'px';
                    c.ghostEl.classList.remove('hidden');
                  }
                  if (c.statusEl && nextJob.ev.status) {
                    c.statusEl.textContent = nextJob.ev.status;
                    c.statusEl.classList.remove('hidden');
                  }
                } else {
                  if (nextJob.ev && nextJob.ev.type === 'op') {
                    const rc2 = shouldBlockOp(nextJob.ev, rt.locks);
                    const pl2 = typeof rt.opts.isProjectLocked === 'function' && rt.opts.isProjectLocked() && nextJob.ev.op !== 'seek';
                    if (rc2.blocked || pl2) {
                      pushFeed(nextJob.ev, 'HELD · ' + (pl2 ? 'project_qa_locked' : rc2.reason), true);
                    } else {
                      rt.applyingAgentOp = true;
                      try { applyTimelineOp(nextJob.ev); } finally { rt.applyingAgentOp = false; }
                    }
                  }
                }
              }
            }
          }

          if (c.arc) {
            const u = (now - c.arcStart) / Math.max(1, c.arc.durationMs);
            if (u >= 1) {
              c.x = c.arc.p3.x;
              c.y = c.arc.p3.y;
              c.arc = null;
            } else {
              const p = sampleBezierArc(c.arc, u);
              c.x = p.x;
              c.y = p.y;
              needMore = true;
            }
            c.trail.push({ x: c.x, y: c.y, t: now });
            if (c.trail.length > 18) c.trail.shift();
          } else {
            const ptLive = (c.targetSelector && queryLiveTargetRect(c.targetSelector)) || (c.anchor && layout ? resolveAnchor(c.anchor, layout) : null);
            if (ptLive) {
              c.tx = ptLive.x;
              c.ty = ptLive.y;
              if (ptLive.box && now < c.boxUntil) {
                c.boxEl.classList.remove('hidden');
                c.boxEl.style.left = Math.round(ptLive.box.left) + 'px';
                c.boxEl.style.top = Math.round(ptLive.box.top) + 'px';
                c.boxEl.style.width = Math.round(ptLive.box.width) + 'px';
                c.boxEl.style.height = Math.round(ptLive.box.height) + 'px';
              } else {
                c.boxEl.classList.add('hidden');
              }
            }
            const dx = c.tx - c.x;
            const dy = c.ty - c.y;
            if (Math.abs(dx) > 0.3 || Math.abs(dy) > 0.3) {
              c.x += dx * 0.26;
              c.y += dy * 0.26;
              c.trail.push({ x: c.x, y: c.y, t: now });
              if (c.trail.length > 18) c.trail.shift();
              needMore = true;
            } else {
              c.x = c.tx;
              c.y = c.ty;
            }
          }
          if (now >= c.hoverUntil) c.el.classList.remove('is-hovering');
          activeArr.push(c);
        });

        const offsets = spreadCursors(activeArr, 28);
        const vw = typeof window !== 'undefined' ? window.innerWidth : 1280;
        const vh = typeof window !== 'undefined' ? window.innerHeight : 720;
        for (let i = 0; i < activeArr.length; i++) {
          const c = activeArr[i];
          const off = offsets[i] || { ox: 0, oy: 0 };
          const drawX = c.x + off.ox;
          const drawY = c.y + off.oy;
          const age = now - c.lastTs;
          const fade = age > CURSOR_HOLD_MS ? Math.max(0, 1 - (age - CURSOR_HOLD_MS) / CURSOR_FADE_MS) : 1;
          c.el.style.opacity = fade.toFixed(2);
          c.el.style.transform = 'translate3d(' + drawX.toFixed(1) + 'px,' + drawY.toFixed(1) + 'px,0)';
          c.el.classList.toggle('is-flip-x', drawX > vw - 185);
          c.el.classList.toggle('is-flip-y', drawY > vh - 82);
          if (c.statusEl && age > STATUS_TTL_MS && !c.offscreenHint && !c.busyJob) {
            c.statusEl.classList.add('hidden');
          }
          if (fade > 0 && age < CURSOR_HOLD_MS + CURSOR_FADE_MS + 200) needMore = true;
          else if (fade <= 0 && !c.busyJob) {
            c.active = false;
            c.boxEl.classList.add('hidden');
            if (c.ghostEl) c.ghostEl.classList.add('hidden');
          }
          if (now < c.rippleUntil) needMore = true;
          else c.rippleEl.classList.remove('is-popping');
        }

        if (drawTrails(now)) needMore = true;
        if (needMore) {
          rt.rafId = requestAnimationFrame(tick);
        }
      };
      rt.rafId = requestAnimationFrame(tick);
    }

    function pushFeed(ev, note, isBlocked) {
      rt.feed.unshift({
        agent: ev.agent,
        name: ev.name,
        color: ev.color,
        op: ev.op || ev.type,
        status: note || ev.status || ev.op || ev.type,
        blocked: !!isBlocked,
        ts: Date.now()
      });
      if (rt.feed.length > 40) rt.feed.length = 40;
      renderPanel();
    }

    function applyTimelineOp(ev) {
      if (!rt.applyOps || !isBrowser() || !window.SFX_TIMELINE) return { applied: false };
      const tl = window.SFX_TIMELINE;
      const st = tl.getState ? tl.getState() : { clips: [] };
      const clips = st.clips || [];
      const PB = window.SFX_PIPELINE_BRIDGE;
      const cid = ev.clipId || (ev.payload && ev.payload.id) || '';

      if (ev.op === 'add_cue' && ev.payload && ev.payload.file) {
        const t = Number(ev.payload.t != null ? ev.payload.t : (ev.anchor && ev.anchor.time)) || 0;
        const trk = PB ? PB.roleToTrackIndex(ev.payload.role, ev.payload.file) : ((ev.anchor && ev.anchor.track) || 0);
        const existingIdx = findClipIndex(clips, cid, ev.payload);
        if (existingIdx >= 0 && typeof tl.replaceClip === 'function') {
          tl.replaceClip(existingIdx, ev.payload.file, {
            startTime: t,
            track: trk,
            gainDb: Number.isFinite(Number(ev.payload.fader_db)) ? Number(ev.payload.fader_db) : -6.5,
            role: ev.payload.role
          });
          return { applied: true, action: 'dedup-update' };
        }
        tl.addClip(ev.payload.file, trk, t, {
          gainDb: Number.isFinite(Number(ev.payload.fader_db)) ? Number(ev.payload.fader_db) : -6.5,
          eventId: cid || undefined,
          keepTrack: true
        });
        return { applied: true, action: 'add' };
      }

      if ((ev.op === 'replace_cue' || ev.op === 'swap_cue') && ev.payload && ev.payload.file) {
        const idx = findClipIndex(clips, cid, ev.payload);
        if (idx >= 0 && typeof tl.replaceClip === 'function') {
          const trk = ev.payload.role && PB ? PB.roleToTrackIndex(ev.payload.role, ev.payload.file) : (ev.anchor && ev.anchor.track);
          tl.replaceClip(idx, ev.payload.file, {
            track: trk,
            gainDb: Number.isFinite(Number(ev.payload.fader_db)) ? Number(ev.payload.fader_db) : undefined,
            role: ev.payload.role
          });
          return { applied: true, action: 'replace' };
        }
        return { applied: false, reason: 'clip-not-found' };
      }

      if (ev.op === 'move_cue') {
        const idx = findClipIndex(clips, cid, ev.payload);
        if (idx >= 0 && typeof tl.moveClip === 'function') {
          const t = Number(ev.payload.t != null ? ev.payload.t : (ev.anchor && ev.anchor.time));
          const trk = (ev.anchor && typeof ev.anchor.track === 'number') ? ev.anchor.track : undefined;
          if (Number.isFinite(t)) {
            tl.moveClip(idx, t, trk, { keepTrack: trk !== undefined });
            return { applied: true, action: 'move' };
          }
        }
        return { applied: false, reason: 'clip-not-found' };
      }

      if (ev.op === 'delete_cue') {
        const idx = findClipIndex(clips, cid, ev.payload);
        if (idx >= 0 && typeof tl.removeClip === 'function') {
          tl.removeClip(idx);
          return { applied: true, action: 'delete' };
        }
        return { applied: false, reason: 'clip-not-found' };
      }

      if (ev.op === 'set_gain') {
        const idx = findClipIndex(clips, cid, ev.payload);
        const db = Number(ev.payload.fader_db != null ? ev.payload.fader_db : ev.payload.gainDb);
        if (idx >= 0 && Number.isFinite(db) && typeof tl.setClipGain === 'function') {
          tl.setClipGain(idx, db);
          return { applied: true, action: 'gain' };
        }
        return { applied: false, reason: 'clip-not-found' };
      }

      if (ev.op === 'mute_cue') {
        const idx = findClipIndex(clips, cid, ev.payload);
        if (idx >= 0 && typeof tl.setClipMuted === 'function') {
          tl.setClipMuted(idx, ev.payload.muted !== false);
          return { applied: true, action: 'mute' };
        }
        return { applied: false, reason: 'clip-not-found' };
      }

      if (ev.op === 'set_fade') {
        const idx = findClipIndex(clips, cid, ev.payload);
        if (idx >= 0 && typeof tl.setClipFades === 'function') {
          const cur = clips[idx] || {};
          const fIn = ev.payload.fadeInMs != null ? ev.payload.fadeInMs : (ev.payload.fade_in_ms != null ? ev.payload.fade_in_ms : cur.fadeInMs);
          const fOut = ev.payload.fadeOutMs != null ? ev.payload.fadeOutMs : (ev.payload.fade_out_ms != null ? ev.payload.fade_out_ms : cur.fadeOutMs);
          tl.setClipFades(idx, fIn, fOut);
          return { applied: true, action: 'set_fade' };
        }
        return { applied: false, reason: 'clip-not-found' };
      }

      if (ev.op === 'set_voice_fx') {
        const vfx = String((ev.payload && (ev.payload.voiceFx || ev.payload.voice_fx || ev.payload.preset)) || 'none');
        if (cid) {
          const idx = findClipIndex(clips, cid, ev.payload);
          if (idx >= 0 && typeof tl.setClipVoiceFx === 'function') {
            tl.setClipVoiceFx(idx, vfx);
            return { applied: true, action: 'set_voice_fx' };
          }
        }
        if (typeof rt.opts.onVoiceFxOp === 'function') {
          rt.opts.onVoiceFxOp(vfx, ev.payload || {}, ev);
          return { applied: true, action: 'set_video_voice_fx' };
        }
        return { applied: false, reason: 'clip-not-found' };
      }

      if ((ev.op === 'set_grade' || ev.op === 'set_lut') && typeof rt.opts.onGradeOp === 'function') {
        rt.opts.onGradeOp(ev.payload || {}, ev);
        return { applied: true, action: ev.op };
      }

      if (ev.op === 'set_speed' && typeof rt.opts.onSpeedOp === 'function') {
        rt.opts.onSpeedOp(Number(ev.payload && (ev.payload.speed != null ? ev.payload.speed : ev.payload.playbackRate)), ev);
        return { applied: true, action: 'set_speed' };
      }

      if (ev.op === 'seek' && ev.anchor && ev.anchor.time != null) {
        tl.seek(ev.anchor.time);
        return { applied: true, action: 'seek' };
      }
      if ((ev.op === 'camera_kf' || ev.op === 'set_transform') && typeof rt.opts.onCameraOp === 'function') {
        rt.opts.onCameraOp(ev.payload || {}, ev);
        return { applied: true, action: ev.op };
      }
      if ((ev.op === 'motion' || ev.op === 'prop' || ev.op === 'wipe') && typeof rt.opts.onStageOverlayOp === 'function') {
        rt.opts.onStageOverlayOp(ev);
        return { applied: true, action: ev.op };
      }
      if (ev.op === 'sync_plan' && ev.payload && typeof rt.opts.onSyncPlan === 'function') {
        rt.opts.onSyncPlan(ev.payload, ev, { autoApply: true });
        return { applied: true, action: 'sync_plan' };
      }
      return { applied: false };
    }

    function ingestEvent(raw, opts) {
      const ev = normalizeEvent(raw);
      if (!ev) return null;
      if (!(opts && opts.skipLog)) {
        rt.log.push(ev);
        if (rt.log.length > 2000) rt.log.shift();
      }

      if (ev.type === 'lock' && ev.clipId) {
        rt.locks.set(ev.clipId, { agent: ev.agent, name: ev.name, ts: ev.ts });
        if (isBrowser()) {
          document.querySelectorAll('.tl-clip[data-clip-id]').forEach((el) => {
            if (el.dataset.clipId === ev.clipId) el.dataset.locked = 'true';
          });
        }
        pushFeed(ev, 'Locked "' + ev.clipId + '"', false);
        return ev;
      }
      if (ev.type === 'unlock' && ev.clipId) {
        rt.locks.delete(ev.clipId);
        if (isBrowser()) {
          document.querySelectorAll('.tl-clip[data-clip-id]').forEach((el) => {
            if (el.dataset.clipId === ev.clipId) el.dataset.locked = 'false';
          });
        }
        pushFeed(ev, 'Unlocked "' + ev.clipId + '"', false);
        return ev;
      }

      const projLockedIn = typeof rt.opts.isProjectLocked === 'function' && rt.opts.isProjectLocked() && ev.type === 'op' && ev.op !== 'seek';
      const guard = projLockedIn ? { blocked: true, reason: 'project_qa_locked' } : shouldBlockOp(ev, rt.locks);
      if (guard.blocked) {
        pushFeed(ev, 'HELD · ' + guard.reason, true);
        return ev;
      }

      if (ev.op === 'bind_source' && ev.payload && typeof ev.payload === 'object') {
        rt.boundSource = ev.payload;
        if (typeof rt.opts.onBindSource === 'function') {
          try { rt.opts.onBindSource(ev.payload, ev); } catch (_) {}
        }
      }
      if (ev.op === 'sync_plan' && ev.payload && typeof ev.payload === 'object') {
        rt.latestSyncPlan = ev.payload;
        const allowAuto = ev.type === 'op' && rt.applyOps && rt.mode !== 'replay' && !(opts && opts.visualOnly);
        if (typeof rt.opts.onSyncPlan === 'function' && !allowAuto) {
          try { rt.opts.onSyncPlan(ev.payload, ev, { autoApply: false }); } catch (_) {}
        }
      }

      const opMeta = resolveOpTarget(ev);
      const effAnchor = (opMeta && opMeta.anchor) ? opMeta.anchor : ev.anchor;
      const shouldChoreograph = isBrowser() && rt.visible && rt.dom.layer && ev.agent !== 'HUMAN' && ev.type === 'op' && ev.op !== 'sync_plan' && rt.mode !== 'replay' && !(opts && opts.visualOnly);

      if (!shouldChoreograph && ev.type === 'op' && !(opts && opts.visualOnly)) {
        rt.applyingAgentOp = true;
        try {
          applyTimelineOp(ev);
        } finally {
          rt.applyingAgentOp = false;
        }
      }

      if (isBrowser() && rt.dom.layer && ev.agent !== 'HUMAN') {
        const c = ensureCursorDom(ev.agent);
        if (c) {
          const now = typeof performance !== 'undefined' ? performance.now() : Date.now();
          c.anchor = effAnchor || c.anchor;
          c.targetSelector = (opMeta && !opMeta.anchor && opMeta.selectors) ? opMeta.selectors : null;
          c.active = true;
          c.lastTs = now;
          const resolvePt = (lay) => {
            if (opMeta && opMeta.anchor && lay) {
              const p = resolveAnchor(opMeta.anchor, lay);
              if (p) return p;
            }
            if (opMeta && opMeta.selectors) {
              const r = queryLiveTargetRect(opMeta.selectors);
              if (r) return r;
            }
            if (ev.anchor && lay) return resolveAnchor(ev.anchor, lay);
            return null;
          };
          const layout = collectLayout();
          const pt = resolvePt(layout);

          if (shouldChoreograph && pt) {
            if (!c.hasSpawned) {
              c.x = Math.max(40, Math.min(window.innerWidth - 40, pt.x + (Math.random() > 0.5 ? -90 : 90)));
              c.y = Math.max(40, Math.min(window.innerHeight - 40, pt.y - 55));
              c.hasSpawned = true;
            }
            const job = {
              ev,
              resolvePt,
              ghostLabel: (opMeta && opMeta.label) || ev.status || ev.op,
              isClipGhost: !!(opMeta && opMeta.isClipGhost),
              phase: 'approach',
              commitAt: 0
            };
            if (c.busyJob) {
              c.queue.push(job);
            } else {
              const dMs = launchArc(c, pt, now, 480);
              job.commitAt = now + dMs + 90;
              c.busyJob = job;
              if (c.ghostEl && job.ghostLabel) {
                c.ghostEl.textContent = job.ghostLabel;
                c.ghostEl.classList.toggle('is-clip', job.isClipGhost);
                c.ghostEl.style.left = Math.round(pt.x) + 'px';
                c.ghostEl.style.top = Math.round(pt.y) + 'px';
                c.ghostEl.classList.remove('hidden');
              }
            }
          } else {
            if (shouldChoreograph && ev.type === 'op') {
              rt.applyingAgentOp = true;
              try { applyTimelineOp(ev); } finally { rt.applyingAgentOp = false; }
            }
            if (ev.type === 'op' || ev.type === 'done') {
              c.rippleUntil = now + 520;
              c.boxUntil = now + 1100;
              c.rippleEl.classList.remove('is-popping');
              void c.rippleEl.offsetWidth;
              c.rippleEl.classList.add('is-popping');
            }
            if (pt) {
              if (!c.hasSpawned) {
                c.x = Math.max(40, pt.x - 60);
                c.y = Math.max(40, pt.y - 40);
                c.hasSpawned = true;
              }
              launchArc(c, pt, now, 380);
              c.el.style.opacity = '1';
              if (pt.box && now < c.boxUntil) {
                c.boxEl.classList.remove('hidden');
                c.boxEl.style.left = Math.round(pt.box.left) + 'px';
                c.boxEl.style.top = Math.round(pt.box.top) + 'px';
                c.boxEl.style.width = Math.round(pt.box.width) + 'px';
                c.boxEl.style.height = Math.round(pt.box.height) + 'px';
              }
              c.offscreenHint = (!pt.inView && c.anchor && c.anchor.surface === 'timeline' && c.anchor.time != null);
              if (c.offscreenHint && c.statusEl) {
                c.statusEl.textContent = '→ ' + Number(c.anchor.time).toFixed(1) + 's ' + (ev.status ? '· ' + ev.status : '');
                c.statusEl.classList.remove('hidden');
              }
            }
          }
          if (c.statusEl && !c.offscreenHint) {
            if (ev.status) {
              c.statusEl.textContent = ev.status;
              c.statusEl.classList.remove('hidden');
            } else {
              c.statusEl.classList.add('hidden');
            }
          }
          startAnimLoop();
        }
      }

      if (!(opts && opts.quiet)) {
        pushFeed(ev, ev.status || ev.op || ev.type, false);
      }
      broadcastPresence(ev);
      return ev;
    }

    function ingestBatch(list, opts) {
      if (!Array.isArray(list)) return 0;
      let count = 0;
      for (const item of list) {
        if (ingestEvent(item, opts)) count++;
      }
      return count;
    }

    function stopReplayTimer() {
      if (rt.replayTimer) {
        clearTimeout(rt.replayTimer);
        rt.replayTimer = 0;
      }
    }

    function scheduleNextReplay() {
      stopReplayTimer();
      if (rt.mode !== 'replay') return;
      if (rt.replayIdx >= rt.log.length) {
        rt.mode = 'idle';
        rt.modeLabel = 'Done (' + rt.log.length + ')';
        renderPanel();
        return;
      }
      const ev = rt.log[rt.replayIdx];
      const relMs = Math.max(0, (ev.ts - rt.replayBaseTs) / Math.max(0.25, rt.replaySpeed));
      const elapsed = (typeof performance !== 'undefined' ? performance.now() : Date.now()) - rt.replayStartPerf;
      const waitMs = Math.max(0, Math.min(2500, relMs - elapsed));
      rt.replayTimer = setTimeout(() => {
        rt.replayTimer = 0;
        if (rt.mode !== 'replay') return;
        const cur = rt.log[rt.replayIdx++];
        if (cur) ingestEvent(cur, { skipLog: true, visualOnly: true });
        renderPanel();
        scheduleNextReplay();
      }, waitMs);
    }

    function startReplay(speed) {
      if (!rt.log.length) return;
      if (typeof speed === 'number' && speed > 0) rt.replaySpeed = speed;
      if (rt.replayIdx >= rt.log.length) rt.replayIdx = 0;
      rt.mode = 'replay';
      rt.modeLabel = 'Replay ' + rt.replaySpeed + '×';
      rt.replayBaseTs = rt.log[0].ts;
      const curOffset = rt.replayIdx < rt.log.length ? (rt.log[rt.replayIdx].ts - rt.replayBaseTs) : 0;
      rt.replayStartPerf = (typeof performance !== 'undefined' ? performance.now() : Date.now()) - (curOffset / rt.replaySpeed);
      renderPanel();
      scheduleNextReplay();
    }

    function pauseReplay() {
      stopReplayTimer();
      if (rt.mode === 'replay') {
        rt.mode = 'paused';
        rt.modeLabel = 'Paused';
        renderPanel();
      }
    }

    function clearCursorVisualsAndQueue() {
      rt.cursors.forEach((c) => {
        c.active = false;
        c.hasSpawned = false;
        c.arc = null;
        c.busyJob = null;
        if (Array.isArray(c.queue)) c.queue.length = 0;
        if (c.el) { c.el.style.opacity = '0'; c.el.classList.remove('is-hovering'); }
        if (c.boxEl) c.boxEl.classList.add('hidden');
        if (c.ghostEl) c.ghostEl.classList.add('hidden');
      });
    }

    function resetReplay() {
      stopReplayTimer();
      rt.replayIdx = 0;
      rt.mode = 'idle';
      rt.modeLabel = rt.log.length ? ('Ready (' + rt.log.length + ')') : 'Idle';
      clearCursorVisualsAndQueue();
      renderPanel();
    }

    function runDemo() {
      const tl = isBrowser() && window.SFX_TIMELINE && window.SFX_TIMELINE.getState ? window.SFX_TIMELINE.getState() : null;
      const wrEl = isBrowser() ? document.querySelectorAll('#tlWordRuler .tl-word-pill') : [];
      const seq = buildDemoSequence({
        durationSec: (tl && tl.stageDuration) || 12,
        words: wrEl.length ? Array.from(wrEl).map((_, i) => ({ index: i })) : [],
        trackCount: (tl && tl.tracks && tl.tracks.length) || 4
      });
      rt.log = seq;
      rt.feed = [];
      rt.replayIdx = 0;
      if (!rt.panelOpen) setPanelOpen(true);
      startReplay(1);
    }

    function loadJsonlText(text, label) {
      const parsed = parseJsonl(text);
      if (!parsed.events.length) {
        rt.modeLabel = 'No valid events';
        renderPanel();
        return { count: 0, skipped: parsed.skipped };
      }
      rt.log = parsed.events;
      rt.feed = [];
      rt.replayIdx = 0;
      rt.modeLabel = (label || 'JSONL') + ' (' + parsed.events.length + ')';
      if (!rt.panelOpen) setPanelOpen(true);
      startReplay(rt.replaySpeed);
      return { count: parsed.events.length, skipped: parsed.skipped };
    }

    function disconnect() {
      stopReplayTimer();
      rt.connectSeq = (rt.connectSeq || 0) + 1;
      if (rt.replayAbort) {
        try { rt.replayAbort.abort(); } catch (_) {}
        rt.replayAbort = null;
      }
      if (rt.source) {
        try { rt.source.close(); } catch (_) {}
        rt.source = null;
      }
      clearCursorVisualsAndQueue();
      if (rt.rafId && typeof cancelAnimationFrame === 'function') {
        cancelAnimationFrame(rt.rafId);
        rt.rafId = 0;
      }
      if (rt.mode === 'live' || rt.mode === 'connecting' || rt.mode === 'error') {
        rt.mode = 'idle';
        rt.modeLabel = 'Disconnected';
        renderPanel();
      }
    }

    function connect(opts) {
      if (!isBrowser()) return;
      disconnect();
      const base = String((opts && opts.url) || 'http://127.0.0.1:8792').replace(/\/+$/, '');
      const projectId = String((opts && opts.projectId) || 'default').replace(/[^a-zA-Z0-9_-]/g, '-').slice(0, 64) || 'default';
      const key = String((opts && opts.key) || '');
      rt.roomUrl = base;
      rt.projectId = projectId;
      rt.roomKey = key;
      if (rt.dom.roomInput) rt.dom.roomInput.value = base;
      if (rt.dom.projectInput) rt.dom.projectInput.value = projectId;
      if (rt.dom.keyInput && key) rt.dom.keyInput.value = key;
      rt.log = [];
      rt.feed = [];
      rt.replayIdx = 0;
      rt.mode = 'connecting';
      rt.modeLabel = 'Connecting…';
      renderPanel();

      const qp = key ? ('?key=' + encodeURIComponent(key)) : '';
      const isCloudflare = /^wss?:\/\//i.test(base) || /\.workers\.dev\b/i.test(base);
      const isWs = isCloudflare || (opts && opts.transport === 'ws');
      const httpBase = base.replace(/^ws/i, 'http');
      if (isWs) {
        const wsBase = base.replace(/^http/i, 'ws');
        const ws = new WebSocket(wsBase + '/api/room/' + encodeURIComponent(projectId) + '/ws' + qp);
        rt.source = ws;
        ws.onopen = () => { rt.mode = 'live'; rt.modeLabel = 'Live WS · ' + projectId; renderPanel(); };
        ws.onmessage = (m) => {
          try {
            const d = JSON.parse(m.data);
            if (Array.isArray(d.events)) ingestBatch(d.events);
            else ingestEvent(d);
          } catch (_) {}
        };
        ws.onerror = () => { rt.mode = 'error'; rt.modeLabel = 'WS error'; renderPanel(); };
        ws.onclose = () => { if (rt.source === ws) { rt.source = null; rt.mode = 'idle'; rt.modeLabel = 'Closed'; renderPanel(); } };
      } else {
        const es = new EventSource(base + '/api/room/' + encodeURIComponent(projectId) + '/stream' + qp);
        rt.source = es;
        es.onopen = () => { rt.mode = 'live'; rt.modeLabel = 'Live · ' + projectId; renderPanel(); };
        es.onmessage = (m) => {
          try {
            const d = JSON.parse(m.data);
            if (Array.isArray(d.events)) ingestBatch(d.events);
            else ingestEvent(d);
          } catch (_) {}
        };
        es.onerror = () => { rt.mode = 'error'; rt.modeLabel = 'Relay offline'; renderPanel(); };
      }
      // Pull existing history so late viewers immediately see recent agent activity
      if (typeof fetch === 'function') {
        const hdrs = key ? { Authorization: 'Bearer ' + key } : {};
        const mySeq = (rt.connectSeq = (rt.connectSeq || 0) + 1);
        const ac = typeof AbortController === 'function' ? new AbortController() : null;
        rt.replayAbort = ac;
        fetch(httpBase + '/api/room/' + encodeURIComponent(projectId) + '/replay', { headers: hdrs, signal: ac ? ac.signal : undefined })
          .then((r) => (r.ok ? r.json() : null))
          .then((data) => {
            if (mySeq !== rt.connectSeq) return;
            if (data && Array.isArray(data.events) && data.events.length && rt.log.length === 0) {
              rt.log = data.events.map((e) => normalizeEvent(e)).filter(Boolean);
              renderPanel();
            }
          })
          .catch(() => {});
      }
    }

    function sendHumanLock(clipId, action) {
      if (!clipId) return;
      const ev = {
        agent: 'HUMAN',
        name: 'You',
        type: action === 'unlock' ? 'unlock' : 'lock',
        clipId: String(clipId),
        status: (action === 'unlock' ? 'Unlocked ' : 'Holding ') + clipId,
        ts: Date.now()
      };
      ingestEvent(ev);
      if (rt.roomUrl && rt.projectId && typeof fetch === 'function') {
        const qp = rt.roomKey ? ('?key=' + encodeURIComponent(rt.roomKey)) : '';
        fetch(rt.roomUrl + '/api/room/' + encodeURIComponent(rt.projectId) + '/event' + qp, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(ev)
        }).catch(() => {});
      }
    }

    function lockClip(clipId) { sendHumanLock(clipId, 'lock'); }
    function unlockClip(clipId) { sendHumanLock(clipId, 'unlock'); }
    function clearLocks() { rt.locks.clear(); renderPanel(); }
    function setApplyOps(flag) {
      rt.applyOps = !!flag;
      if (rt.applyOps && rt.latestSyncPlan && typeof rt.opts.onSyncPlan === 'function') {
        try { rt.opts.onSyncPlan(rt.latestSyncPlan, null, { autoApply: true }); } catch (_) {}
      }
      renderPanel();
    }
    function setVisible(flag) {
      rt.visible = !!flag;
      if (rt.dom.layer) rt.dom.layer.classList.toggle('hidden', !rt.visible);
      if (rt.dom.root) rt.dom.root.classList.toggle('hidden', !rt.visible);
      if (rt.dom.toggleBtn) rt.dom.toggleBtn.classList.toggle('hidden', !!rt.opts.hideFloatingPill);
      if (rt.visible) startAnimLoop();
      else if (rt.rafId && typeof cancelAnimationFrame === 'function') {
        cancelAnimationFrame(rt.rafId);
        rt.rafId = 0;
      }
    }
    function setPanelOpen(open) {
      rt.panelOpen = !!open;
      if (rt.dom.panel) rt.dom.panel.classList.toggle('hidden', !rt.panelOpen);
      if (rt.dom.toggleBtn) rt.dom.toggleBtn.setAttribute('aria-expanded', String(rt.panelOpen));
      renderPanel();
      if (isBrowser() && typeof window.dispatchEvent === 'function' && typeof CustomEvent === 'function') {
        try { window.dispatchEvent(new CustomEvent('sfx-swarm-panel', { detail: { open: rt.panelOpen } })); } catch (_) {}
      }
    }

    function renderPanel() {
      if (!rt.mounted) return;
      if (rt.dom.dot) {
        rt.dom.dot.className = 'sw-dot is-' + rt.mode;
      }
      if (rt.dom.badge) {
        const activeCount = Array.from(rt.cursors.values()).filter((c) => c.active).length;
        rt.dom.badge.textContent = activeCount > 0 ? (activeCount + ' live') : 'Idle';
      }
      if (typeof rt.opts.onStatusChange === 'function') {
        const activeCount = Array.from(rt.cursors.values()).filter((c) => c.active).length;
        try {
          rt.opts.onStatusChange({
            activeCount,
            mode: rt.mode,
            modeLabel: rt.modeLabel,
            logCount: rt.log.length,
            lockCount: rt.locks.size
          });
        } catch (_) {}
      }
      if (rt.dom.modeText) rt.dom.modeText.textContent = rt.modeLabel;
      if (rt.dom.playBtn) rt.dom.playBtn.textContent = rt.mode === 'replay' ? 'Pause' : 'Replay';
      if (rt.dom.connectBtn) rt.dom.connectBtn.textContent = rt.source ? 'Stop' : 'Live';
      if (rt.dom.applyChk) rt.dom.applyChk.checked = rt.applyOps;
      if (rt.dom.progress) {
        const pct = rt.log.length ? Math.round((rt.replayIdx / rt.log.length) * 100) : 0;
        rt.dom.progress.style.width = pct + '%';
      }
      if (rt.dom.locksRow) {
        if (rt.locks.size === 0) {
          rt.dom.locksRow.innerHTML = '';
          rt.dom.locksRow.classList.add('hidden');
        } else {
          rt.dom.locksRow.classList.remove('hidden');
          const items = [];
          rt.locks.forEach((v, k) => {
            items.push('<button type="button" class="sw-lock-chip" data-sw-unlock="' + escapeHtml(k) + '" title="Click to unlock">Lock: ' + escapeHtml(k.slice(0, 18)) + ' ×</button>');
          });
          rt.dom.locksRow.innerHTML = items.join('');
        }
      }
      if (rt.dom.feedList) {
        if (!rt.feed.length) {
          rt.dom.feedList.innerHTML = '<div class="sw-feed-empty">Connect a live room, import swarm_events.jsonl, or run Demo to watch S01–S12 cursors.</div>';
        } else {
          rt.dom.feedList.innerHTML = rt.feed.slice(0, 18).map((f) =>
            '<div class="sw-feed-item' + (f.blocked ? ' is-blocked' : '') + '">' +
              '<span class="sw-feed-chip" style="--sw-color:' + escapeHtml(f.color) + '">' + escapeHtml(f.agent) + '</span>' +
              '<span class="sw-feed-msg">' + escapeHtml(f.status) + '</span>' +
            '</div>'
          ).join('');
        }
      }
      if (rt.dom.speedRow) {
        rt.dom.speedRow.querySelectorAll('[data-sw-speed]').forEach((b) => {
          b.classList.toggle('is-active', Number(b.dataset.swSpeed) === rt.replaySpeed);
        });
      }
    }

    function init(opts) {
      if (opts && typeof opts === 'object') rt.opts = Object.assign({}, rt.opts, opts);
      if (!isBrowser()) return;
      if (rt.mounted) {
        if (rt.dom.toggleBtn) rt.dom.toggleBtn.classList.toggle('hidden', !!rt.opts.hideFloatingPill);
        renderPanel();
        return;
      }
      const host = (opts && opts.host) || document.body;

      const trailCanvas = document.createElement('canvas');
      trailCanvas.id = 'swTrailCanvas';
      trailCanvas.className = 'sw-trail-canvas';
      trailCanvas.setAttribute('aria-hidden', 'true');
      document.body.appendChild(trailCanvas);

      const ghostLayer = document.createElement('div');
      ghostLayer.id = 'swGhostLayer';
      ghostLayer.className = 'sw-ghost-layer';
      ghostLayer.setAttribute('aria-hidden', 'true');
      document.body.appendChild(ghostLayer);

      const layer = document.createElement('div');
      layer.id = 'swarmCursorLayer';
      layer.className = 'sw-cursor-layer';
      layer.setAttribute('aria-hidden', 'true');
      document.body.appendChild(layer);
      rt.dom.trailCanvas = trailCanvas;
      rt.dom.ghostLayer = ghostLayer;

      const root = document.createElement('div');
      root.id = 'swarmDock';
      root.className = 'sw-dock';
      const defaultRelay = (typeof location !== 'undefined' && (location.hostname === '127.0.0.1' || location.hostname === 'localhost'))
        ? 'http://127.0.0.1:8792'
        : 'https://sfx-trainer-sync.bulezi-watch7q.workers.dev';
      let savedPair = null;
      try { savedPair = JSON.parse(localStorage.getItem('soundfit-swarm-pair-v1') || 'null'); } catch (_) {}
      const initRelay = (savedPair && savedPair.relayBase) || defaultRelay;
      const initProj = (savedPair && savedPair.projectId) || 'job-1';
      root.innerHTML =
        '<div id="swPanel" class="sw-panel hidden" role="dialog" aria-label="AI Swarm Cursors">' +
          '<div class="sw-panel-head">' +
            '<span class="sw-panel-title"><span id="swDot" class="sw-dot is-idle"></span>AI Swarm <small id="swModeText">Idle</small></span>' +
            '<button type="button" id="swCloseBtn" class="sw-icon-btn" aria-label="Collapse swarm panel">×</button>' +
          '</div>' +
          '<div id="swTelemetryBar" class="sw-telemetry-bar">' +
            '<span id="swAgentSees" class="sw-telem-chip">Agent sees: 00:00.00</span>' +
            '<span id="swBridgeChip" class="sw-bridge-chip is-off" title="Local PC Companion Bridge (127.0.0.1:8793)">PC Bridge · Off</span>' +
          '</div>' +
          '<div class="sw-pair-box">' +
            '<div class="sw-pair-row">' +
              '<button type="button" id="swGenKeyBtn" class="sw-btn is-primary" title="Create a private room + scoped agent key (zero CLI)">Generate Key</button>' +
              '<button type="button" id="swCopyPromptBtn" class="sw-btn" title="Copy ready-to-paste Gemini / Python connection prompt" disabled>Copy Prompt</button>' +
              '<button type="button" id="swRevokeBtn" class="sw-btn" title="Rotate &amp; revoke leaked key immediately" disabled>Revoke</button>' +
            '</div>' +
            '<div id="swPairInfo" class="sw-pair-info">Generate a private key to let Gemini or Python edit live from anywhere.</div>' +
          '</div>' +
          '<div class="sw-roster">' +
            AGENTS.map((a) => '<span class="sw-agent-dot" style="--sw-color:' + a.color + '" title="' + a.id + ' · ' + a.name + '">' + a.id.slice(1) + '</span>').join('') +
          '</div>' +
          '<div class="sw-controls">' +
            '<button type="button" id="swDemoBtn" class="sw-btn" title="Play a 10-agent preview wave">Demo</button>' +
            '<button type="button" id="swPlayBtn" class="sw-btn">Replay</button>' +
            '<button type="button" id="swResetBtn" class="sw-btn">Reset</button>' +
            '<button type="button" id="swJsonlBtn" class="sw-btn" title="Load swarm_events.jsonl">JSONL</button>' +
          '</div>' +
          '<div class="sw-speed-row" id="swSpeedRow">' +
            '<button type="button" class="sw-speed is-active" data-sw-speed="1">1×</button>' +
            '<button type="button" class="sw-speed" data-sw-speed="2">2×</button>' +
            '<button type="button" class="sw-speed" data-sw-speed="5">5×</button>' +
            '<label class="sw-apply-lbl" title="Apply add_cue/seek ops onto timeline"><input type="checkbox" id="swApplyChk"> Apply ops</label>' +
          '</div>' +
          '<div class="sw-connect-row">' +
            '<input id="swRoomInput" class="sw-input" type="text" placeholder="https://sfx-trainer-sync.bulezi-watch7q.workers.dev" value="' + escapeHtml(initRelay) + '" aria-label="Swarm relay URL">' +
            '<input id="swProjectInput" class="sw-input sw-input-sm" type="text" placeholder="rm_..." value="' + escapeHtml(initProj) + '" aria-label="Swarm project id">' +
            '<button type="button" id="swConnectBtn" class="sw-btn">Live</button>' +
          '</div>' +
          '<input id="swKeyInput" class="sw-input" type="password" placeholder="Paste room key (sfv_ read or sfk_ write)" aria-label="Swarm room key" autocomplete="off">' +
          '<div class="sw-prog-track"><i id="swProgress"></i></div>' +
          '<div id="swLocksRow" class="sw-locks-row hidden"></div>' +
          '<div id="swFeedList" class="sw-feed-list"></div>' +
          '<input id="swJsonlInput" class="hidden" type="file" accept=".jsonl,.ndjson,.json,text/plain">' +
        '</div>' +
        '<button type="button" id="swToggleBtn" class="sw-pill-toggle" aria-expanded="false" aria-controls="swPanel">' +
          '<span class="sw-dot-mini"></span><span>Swarm</span><span id="swBadge" class="sw-badge">10</span>' +
        '</button>';
      host.appendChild(root);

      rt.dom = {
        layer,
        trailCanvas,
        ghostLayer,
        root,
        panel: root.querySelector('#swPanel'),
        toggleBtn: root.querySelector('#swToggleBtn'),
        closeBtn: root.querySelector('#swCloseBtn'),
        dot: root.querySelector('#swDot'),
        badge: root.querySelector('#swBadge'),
        modeText: root.querySelector('#swModeText'),
        genKeyBtn: root.querySelector('#swGenKeyBtn'),
        copyPromptBtn: root.querySelector('#swCopyPromptBtn'),
        revokeBtn: root.querySelector('#swRevokeBtn'),
        pairInfo: root.querySelector('#swPairInfo'),
        demoBtn: root.querySelector('#swDemoBtn'),
        playBtn: root.querySelector('#swPlayBtn'),
        resetBtn: root.querySelector('#swResetBtn'),
        jsonlBtn: root.querySelector('#swJsonlBtn'),
        jsonlInput: root.querySelector('#swJsonlInput'),
        speedRow: root.querySelector('#swSpeedRow'),
        applyChk: root.querySelector('#swApplyChk'),
        roomInput: root.querySelector('#swRoomInput'),
        projectInput: root.querySelector('#swProjectInput'),
        keyInput: root.querySelector('#swKeyInput'),
        connectBtn: root.querySelector('#swConnectBtn'),
        progress: root.querySelector('#swProgress'),
        locksRow: root.querySelector('#swLocksRow'),
        feedList: root.querySelector('#swFeedList')
      };

      const PAIR_KEY = 'soundfit-swarm-pair-v1';
      let activePair = savedPair;
      const syncPairUi = () => {
        const hasPair = !!(activePair && activePair.projectId && activePair.writeKey);
        if (rt.dom.copyPromptBtn) rt.dom.copyPromptBtn.disabled = !hasPair;
        if (rt.dom.revokeBtn) rt.dom.revokeBtn.disabled = !hasPair;
        if (rt.dom.pairInfo) {
          rt.dom.pairInfo.textContent = hasPair
            ? ('Paired: ' + activePair.projectId + ' · Viewer uses read-only sfv_ token. Copy Prompt to share write access.')
            : 'Generate a private key to let Gemini or Python edit live from anywhere.';
        }
      };
      syncPairUi();
      if (activePair && activePair.readKey && rt.dom.keyInput && !rt.dom.keyInput.value) {
        rt.dom.keyInput.value = activePair.readKey;
      }
      if (rt.dom.genKeyBtn) {
        rt.dom.genKeyBtn.addEventListener('click', async () => {
          const base = 'https://sfx-trainer-sync.bulezi-watch7q.workers.dev';
          rt.dom.genKeyBtn.disabled = true;
          rt.dom.pairInfo.textContent = 'Minting private room keys…';
          try {
            const res = await fetch(base + '/api/rooms/create', { method: 'POST' });
            const data = await res.json();
            if (!res.ok || !data.ok) throw new Error(data.error || ('HTTP ' + res.status));
            activePair = {
              relayBase: base,
              projectId: data.projectId,
              ownerKey: data.ownerKey,
              writeKey: data.writeKey,
              readKey: data.readKey,
              eventEndpoint: data.eventEndpoint,
              watchUrl: data.watchUrl
            };
            try { localStorage.setItem(PAIR_KEY, JSON.stringify(activePair)); } catch (_) {}
            syncPairUi();
            // Browser connects strictly with the read-only token (never exposes writeKey in WS URL).
            connect({ url: base, projectId: data.projectId, key: data.readKey, transport: 'ws' });
          } catch (err) {
            if (rt.dom.pairInfo) rt.dom.pairInfo.textContent = 'Key creation failed: ' + (err && err.message ? err.message : 'network error');
          } finally {
            rt.dom.genKeyBtn.disabled = false;
          }
        });
      }
      if (rt.dom.copyPromptBtn) {
        rt.dom.copyPromptBtn.addEventListener('click', async () => {
          if (!activePair) return;
          const prompt =
            'Connect to my live SOUNDFIT room ' + activePair.projectId +
            '. Never echo the bearer token in chat replies or logs. POST swarm events with header "Authorization: Bearer ' + activePair.writeKey +
            '" to ' + activePair.eventEndpoint +
            ' (agents S01..S12, source:"gemini"). ' +
            'Step 1: emit {"agent":"S01","source":"gemini","type":"status","op":"bind_source","status":"Bound source clip","payload":{"source":"<raw-filename.mp4>","width":<w>,"height":<h>,"fps":<fps>,"duration":<rawSec>,"bytes":<fileBytes>}}. ' +
            'Step 2: stream progress and MUTATING_OPS (add_cue with exact catalog IDs in cues[].file, set_grade, set_transform with panX/panY as -40..40 percent and rotateDeg, camera_kf, set_caption_style, add_marker). ' +
            'Step 3: finish with {"agent":"S12","source":"gemini","type":"op","op":"sync_plan","status":"Synced full edit plan","payload":<minified plan.json <=14KB with cuts in source time and groups/cues/videoKeyframes/inserts in edited timeline time; omit groups[].words on long reels>} followed by type:"done".';
          try {
            await navigator.clipboard.writeText(prompt);
            if (rt.dom.pairInfo) rt.dom.pairInfo.textContent = 'Copied! Paste into Gemini chat or your Python script.';
          } catch (_) {
            if (rt.dom.pairInfo) rt.dom.pairInfo.textContent = 'Room ' + activePair.projectId + ' ready — clipboard blocked.';
          }
        });
      }
      if (rt.dom.revokeBtn) {
        rt.dom.revokeBtn.addEventListener('click', async () => {
          if (!activePair || !(activePair.ownerKey || activePair.writeKey)) return;
          rt.dom.revokeBtn.disabled = true;
          try {
            const res = await fetch(activePair.relayBase + '/api/room/' + encodeURIComponent(activePair.projectId) + '/revoke', {
              method: 'POST',
              headers: { Authorization: 'Bearer ' + (activePair.ownerKey || activePair.writeKey) }
            });
            const data = await res.json();
            if (!res.ok || !data.ok) throw new Error(data.error || ('HTTP ' + res.status));
            activePair.writeKey = data.writeKey;
            activePair.readKey = data.readKey;
            try { localStorage.setItem(PAIR_KEY, JSON.stringify(activePair)); } catch (_) {}
            disconnect();
            connect({ url: activePair.relayBase, projectId: activePair.projectId, key: activePair.readKey, transport: 'ws' });
            syncPairUi();
            if (rt.dom.pairInfo) rt.dom.pairInfo.textContent = 'Old key revoked & rotated! Copy the new prompt for Gemini.';
          } catch (err) {
            if (rt.dom.pairInfo) rt.dom.pairInfo.textContent = 'Revoke failed: ' + (err && err.message ? err.message : 'error');
          } finally {
            syncPairUi();
          }
        });
      }

      rt.dom.toggleBtn.addEventListener('click', () => setPanelOpen(!rt.panelOpen));
      rt.dom.closeBtn.addEventListener('click', () => setPanelOpen(false));
      rt.dom.demoBtn.addEventListener('click', runDemo);
      rt.dom.playBtn.addEventListener('click', () => {
        if (rt.mode === 'replay') pauseReplay();
        else if (rt.log.length) startReplay(rt.replaySpeed);
        else runDemo();
      });
      rt.dom.resetBtn.addEventListener('click', resetReplay);
      rt.dom.jsonlBtn.addEventListener('click', () => rt.dom.jsonlInput.click());
      rt.dom.jsonlInput.addEventListener('change', async () => {
        const f = rt.dom.jsonlInput.files && rt.dom.jsonlInput.files[0];
        rt.dom.jsonlInput.value = '';
        if (!f) return;
        const text = await f.text();
        loadJsonlText(text, f.name);
      });
      rt.dom.speedRow.addEventListener('click', (e) => {
        const btn = e.target.closest('[data-sw-speed]');
        if (!btn) return;
        rt.replaySpeed = Number(btn.dataset.swSpeed) || 1;
        if (rt.mode === 'replay') startReplay(rt.replaySpeed);
        else renderPanel();
      });
      rt.dom.applyChk.addEventListener('change', () => setApplyOps(rt.dom.applyChk.checked));
      rt.dom.connectBtn.addEventListener('click', () => {
        if (rt.source) disconnect();
        else connect({
          url: rt.dom.roomInput.value.trim(),
          projectId: rt.dom.projectInput.value.trim(),
          key: rt.dom.keyInput ? rt.dom.keyInput.value.trim() : ''
        });
      });
      rt.dom.locksRow.addEventListener('click', (e) => {
        const b = e.target.closest('[data-sw-unlock]');
        if (b) unlockClip(b.dataset.swUnlock);
      });

      rt.mounted = true;
      if (rt.dom.toggleBtn) rt.dom.toggleBtn.classList.toggle('hidden', !!rt.opts.hideFloatingPill);
      renderPanel();
    }

    function getState() {
      return {
        mounted: rt.mounted,
        panelOpen: rt.panelOpen,
        visible: rt.visible,
        applyOps: rt.applyOps,
        mode: rt.mode,
        modeLabel: rt.modeLabel,
        projectId: rt.projectId,
        logCount: rt.log.length,
        replayIdx: rt.replayIdx,
        replaySpeed: rt.replaySpeed,
        lockCount: rt.locks.size,
        boundSource: rt.boundSource,
        hasSyncPlan: !!rt.latestSyncPlan,
        activeCursors: Array.from(rt.cursors.values()).filter((c) => c.active).map((c) => c.id)
      };
    }

    function destroy() {
      disconnect();
      stopReplayTimer();
      if (rt.rafId && typeof cancelAnimationFrame === 'function') {
        cancelAnimationFrame(rt.rafId);
        rt.rafId = 0;
      }
      if (rt.dom.layer) rt.dom.layer.remove();
      if (rt.dom.ghostLayer) rt.dom.ghostLayer.remove();
      if (rt.dom.trailCanvas) rt.dom.trailCanvas.remove();
      if (rt.dom.root) rt.dom.root.remove();
      if (rt.presenceBc && typeof rt.presenceBc.close === 'function') {
        try { rt.presenceBc.close(); } catch (_) {}
        rt.presenceBc = null;
      }
      rt.cursors.clear();
      rt.mounted = false;
    }

    return {
      init,
      setVisible,
      setPanelOpen,
      connect,
      disconnect,
      ingestEvent,
      ingestBatch,
      loadJsonlText,
      startReplay,
      pauseReplay,
      resetReplay,
      runDemo,
      lockClip,
      unlockClip,
      clearLocks,
      isLocked: (clipId) => rt.locks.has(String(clipId || '')),
      getLocks: () => new Map(rt.locks),
      setApplyOps,
      isApplyingOp: () => !!rt.applyingAgentOp,
      getBoundSource: () => rt.boundSource,
      getLatestPlan: () => rt.latestSyncPlan,
      applyLatestPlan: () => {
        if (rt.latestSyncPlan && typeof rt.opts.onSyncPlan === 'function') {
          return rt.opts.onSyncPlan(rt.latestSyncPlan, null, { autoApply: true });
        }
        return false;
      },
      getState,
      destroy
    };
  }

  const defaultController = createController();

  return Object.assign({
    SCHEMA,
    AGENTS,
    getAgent,
    normalizeAnchor,
    normalizeEvent,
    parseJsonl,
    resolveAnchor,
    shouldBlockOp,
    buildDemoSequence,
    findClipIndex,
    quinticInOut,
    buildArcPlan,
    sampleBezierArc,
    spreadCursors,
    resolveOpTarget,
    requiredModuleForOp,
    MUTATING_OPS,
    createController
  }, defaultController);
});
