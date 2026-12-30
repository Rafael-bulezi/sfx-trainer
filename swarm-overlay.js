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

  const STAGES = [
    { id: 'plan',     label: 'Plan',       short: 'Plan' },
    { id: 'prep',     label: 'Cut & Time', short: 'Prep' },
    { id: 'place',    label: 'Build',      short: 'Build' },
    { id: 'polish',   label: 'Polish',     short: 'Polish' },
    { id: 'critique', label: 'Critique',   short: 'Critique' }
  ];

  const AGENTS = [
    { id: 'S01', name: 'Mila',   shortRole: 'Director',       stage: 'plan',     color: '#F59E0B', ink: '#1f1200', domain: 'director',    module: null,     brief: 'Plans the brief, invites only needed crew & sets wave order.' },
    { id: 'S02', name: 'Theo',   shortRole: 'Transcript',     stage: 'prep',     color: '#38BDF8', ink: '#041d2e', domain: 'transcript',  module: null,     brief: 'Times speech words and locks rhythm beats.' },
    { id: 'S03', name: 'Nico',   shortRole: 'Typographer',    stage: 'place',    color: '#84CC16', ink: '#102400', domain: 'captions',    module: null,     brief: 'Styles captions, emphasis & kinetic typography.' },
    { id: 'S04', name: 'Juno',   shortRole: 'Camera Rig',     stage: 'place',    color: '#A855F7', ink: '#1e0638', domain: 'camera',      module: 'rig',    brief: 'Sets framing angles & camera keyframes.' },
    { id: 'S05', name: 'Kael',   shortRole: 'Motion',         stage: 'place',    color: '#06B6D4', ink: '#002129', domain: 'motion',      module: 'motion', brief: 'Drives T1-T7 curves, pan & speed ramps.' },
    { id: 'S06', name: 'Sophie', shortRole: 'Designer',       stage: 'place',    color: '#FBBF24', ink: '#261700', domain: 'props',       module: null,     brief: 'Places props, lower-thirds & visual cards.' },
    { id: 'S07', name: 'Iris',   shortRole: 'Compositor',     stage: 'polish',   color: '#EC4899', ink: '#2d061b', domain: 'compositing', module: 'scopes', brief: 'Balances masks, blends & safe transitions.' },
    { id: 'S08', name: 'Dante',  shortRole: 'Colorist',       stage: 'polish',   color: '#E879F9', ink: '#2b0930', domain: 'color',       module: 'color',  brief: 'Applies LUTs, exposure & color grade.' },
    { id: 'S09', name: 'Star',   shortRole: 'Sound Designer', stage: 'place',    color: '#10B981', ink: '#002618', domain: 'sfx',         module: 'sfx',    brief: 'Places SFX hits, beds & smooth fades.' },
    { id: 'S10', name: 'Bram',   shortRole: 'Voice DSP',      stage: 'polish',   color: '#F97316', ink: '#2c1000', domain: 'dsp',         module: 'audio',  brief: 'Shapes EQ, denoise, reverb & LUFS target.' },
    { id: 'S11', name: 'Otto',   shortRole: 'Pacing Cuts',    stage: 'prep',     color: '#14B8A6', ink: '#032622', domain: 'topology',    module: null,     brief: 'Locks cuts & trims before downstream edits.' },
    { id: 'S12', name: 'Vera',   shortRole: 'Critic',         stage: 'critique', color: '#EF4444', ink: '#2c0505', domain: 'qa',          module: null,     brief: 'Watches frame sheet & audio signals during Critique.' }
  ];

  function stageLabel(stageId) {
    const f = STAGES.find((s) => s.id === stageId);
    return f ? f.label : 'Build';
  }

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
      thought: raw.thought ? String(raw.thought).slice(0, 260) : '',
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

  function computeSliderThumbPoint(rect, min, max, value) {
    if (!rect || !(rect.width > 0) || !(rect.height > 0)) return null;
    const lo = Number.isFinite(Number(min)) ? Number(min) : 0;
    const hi = Number.isFinite(Number(max)) ? Number(max) : 1;
    const v = Number.isFinite(Number(value)) ? Number(value) : lo;
    const frac = hi > lo ? clamp((v - lo) / (hi - lo), 0, 1) : 0;
    return {
      x: rect.left + frac * rect.width,
      y: rect.top + rect.height * 0.5,
      frac
    };
  }

  function expandSyncPlanToOps(plan) {
    if (!plan || typeof plan !== 'object') return [];
    const ops = [];
    let t = 0;
    const push = (agent, op, payload, status, extra) => {
      ops.push(Object.assign({ agent, type: 'op', op, payload: payload || {}, status: status || op, ts: t }, extra || {}));
      t += 380;
    };
    if (plan.source) {
      ops.push({ agent: 'S01', type: 'status', op: 'bind_source', status: 'Opening ' + String(plan.source).slice(0, 28), payload: { source: plan.source }, ts: t });
      t += 260;
    }
    if (plan.caption_style || plan.caption_band_y != null) {
      push('S03', 'set_caption_style', { style: plan.caption_style || 'bold-capcut', bandY: plan.caption_band_y }, 'Styling captions');
    }
    const numFinite = (v) => (v !== null && v !== undefined && v !== '' && typeof v !== 'boolean' && Number.isFinite(Number(v)));
    if (plan.colorGrade && typeof plan.colorGrade === 'object') {
      const g = plan.colorGrade;
      if (g.preset) push('S08', 'set_grade', { preset: g.preset }, 'Picking ' + g.preset + ' LUT');
      if (numFinite(g.brightness)) push('S08', 'set_grade', { brightness: Number(g.brightness) }, 'Sliding Bright → ' + Number(g.brightness).toFixed(2));
      if (numFinite(g.contrast)) push('S08', 'set_grade', { contrast: Number(g.contrast) }, 'Sliding Contrast → ' + Number(g.contrast).toFixed(2));
      if (numFinite(g.saturate)) push('S08', 'set_grade', { saturate: Number(g.saturate) }, 'Sliding Saturate → ' + Number(g.saturate).toFixed(2));
      const warmVal = g.sepia != null ? g.sepia : g.warm;
      if (numFinite(warmVal)) {
        const w = Number(warmVal);
        push('S08', 'set_grade', { warm: w }, 'Sliding Warm → ' + w.toFixed(2));
      }
    }
    if (plan.dsp && typeof plan.dsp === 'object') {
      if (numFinite(plan.dsp.hpfHz)) push('S10', 'set_dsp', { hpfHz: Number(plan.dsp.hpfHz), label: 'HPF ' + plan.dsp.hpfHz + 'Hz' }, 'Sliding HPF → ' + plan.dsp.hpfHz + 'Hz');
      if (plan.dsp.reverb && numFinite(plan.dsp.reverb.mix)) push('S10', 'set_dsp', { reverb: { mix: Number(plan.dsp.reverb.mix) }, label: 'Room' }, 'Sliding Room → ' + Math.round(Number(plan.dsp.reverb.mix) * 100) + '%');
    }
    if (Array.isArray(plan.cuts) && plan.cuts.length > 1) {
      plan.cuts.forEach((c, i) => {
        if (i === 0) return;
        push('S11', 'seek', { time: Number(c.start) || 0 }, 'Checking cut ' + (i + 1) + ' @ ' + (Number(c.start) || 0).toFixed(1) + 's', { anchor: { surface: 'timeline', time: Number(c.start) || 0, track: 0 } });
      });
    }
    if (Array.isArray(plan.videoKeyframes) && plan.videoKeyframes.length > 1) {
      const peak = plan.videoKeyframes.reduce((a, b) => ((Number(b.scale) || 1) > (Number(a.scale) || 1) ? b : a), plan.videoKeyframes[0]);
      push('S05', 'set_rig_curve', { curve: 'T7' }, 'Setting T7 Drift curve');
      if (numFinite(peak.scale)) push('S05', 'set_transform', { scale: Number(peak.scale) }, 'Sliding Scale → ' + Math.round(Number(peak.scale) * 100) + '%');
      if (numFinite(peak.panX) || numFinite(peak.panY)) push('S05', 'set_transform', { panX: numFinite(peak.panX) ? Number(peak.panX) : 0, panY: numFinite(peak.panY) ? Number(peak.panY) : 0 }, 'Dragging XY Pan');
    }
    if (Array.isArray(plan.cues) && plan.cues.length) {
      plan.cues.forEach((cue) => {
        const ct = Number(cue.t) || 0;
        push('S09', 'add_cue', cue, 'Placing ' + String(cue.file || 'cue').replace(/\.(wav|ogg|mp3)$/i, '') + ' @ ' + ct.toFixed(1) + 's', { clipId: cue.id || '', anchor: { surface: 'timeline', time: ct, track: Number(cue.track) || 0 } });
      });
    }
    ops.push({ agent: 'S12', type: 'done', op: 'qa_check', status: 'Ready for Watch Now review', anchor: { surface: 'lint', rule: 'ONSET_LOCK_DRIFT' }, ts: t });
    return ops;
  }

  function isValidSheetDataUrl(url) {
    if (!url || typeof url !== 'string' || url.length > 160000) return false;
    const m = /^data:image\/(webp|jpeg);base64,([A-Za-z0-9+/=]+)$/.exec(url);
    return !!(m && m[2].length % 4 === 0);
  }

  function buildControlGesture(ev) {
    if (!ev || typeof ev !== 'object') return null;
    const op = String(ev.op || '').toLowerCase();
    const p = (ev.payload && typeof ev.payload === 'object') ? ev.payload : {};
    if (op === 'set_grade' || op === 'set_lut') {
      const map = [
        ['contrast', 'edGrCt'],
        ['brightness', 'edGrBr'],
        ['saturate', 'edGrSa'],
        ['sepia', 'edGrWa'],
        ['warm', 'edGrWa'],
        ['exposure', 'edGrExp'],
        ['temp', 'edGrTemp'],
        ['tint', 'edGrTint'],
        ['vibrance', 'edGrVib'],
        ['shadows', 'edGrShad'],
        ['highlights', 'edGrHigh'],
        ['vignette', 'edGrVig'],
        ['grain', 'edGrGrain']
      ];
      for (let i = 0; i < map.length; i++) {
        const key = map[i][0];
        if (p[key] != null && Number.isFinite(Number(p[key]))) {
          return { kind: 'slider', inputId: map[i][1], value: Number(p[key]), label: key };
        }
      }
      return null;
    }
    if (op === 'set_dsp') {
      if (p.hpfHz != null && Number.isFinite(Number(p.hpfHz))) {
        return { kind: 'slider', inputId: 'edDspHpf', value: Number(p.hpfHz), label: 'HPF' };
      }
      if (p.denoise && typeof p.denoise === 'object' && Number.isFinite(Number(p.denoise.mix))) {
        return { kind: 'slider', inputId: 'edDspDnMix', value: Number(p.denoise.mix), label: 'Denoise' };
      }
      if (p.reverb && typeof p.reverb === 'object' && Number.isFinite(Number(p.reverb.mix))) {
        return { kind: 'slider', inputId: 'edDspReverbMix', value: Number(p.reverb.mix), label: 'Reverb' };
      }
      if (Array.isArray(p.eq)) {
        for (let i = 0; i < Math.min(4, p.eq.length); i++) {
          if (Number.isFinite(Number(p.eq[i]))) {
            return { kind: 'slider', inputId: 'edDspEq' + i, value: Number(p.eq[i]), label: 'EQ' + (i + 1) };
          }
        }
      }
      return null;
    }
    if (op === 'set_transform') {
      if (p.panX != null || p.panY != null) {
        return {
          kind: 'xy',
          panX: Number.isFinite(Number(p.panX)) ? clamp(Number(p.panX), -40, 40) : 0,
          panY: Number.isFinite(Number(p.panY)) ? clamp(Number(p.panY), -40, 40) : 0,
          label: 'XY Pan'
        };
      }
      if (p.rotateDeg != null && Number.isFinite(Number(p.rotateDeg))) {
        return { kind: 'slider', inputId: 'edTrRot', value: Number(p.rotateDeg), label: 'Rotate' };
      }
      if (p.scale != null || p.zoom != null) {
        const sc = Number(p.scale != null ? p.scale : p.zoom);
        if (Number.isFinite(sc)) return { kind: 'slider', inputId: 'edTrScale', value: sc, label: 'Scale' };
      }
    }
    return null;
  }

  function resolveOpTarget(ev) {
    if (!ev || typeof ev !== 'object') return null;
    const op = String(ev.op || '').toLowerCase();
    const p = (ev.payload && typeof ev.payload === 'object') ? ev.payload : {};
    const shortFile = (f) => String(f || '').split(/[\\/]/).pop().replace(/\.(wav|mp3|ogg|m4a|flac|webm)$/i, '').slice(0, 22);
    const gesture = buildControlGesture(ev);
    if (op === 'set_grade' || op === 'set_lut') {
      const preset = String(p.preset || p.lut || '').toLowerCase().replace(/[^a-z0-9-]/g, '');
      const ctrlSels = (gesture && gesture.inputId)
        ? ['[data-dial-for="' + gesture.inputId + '"] .ed-scrub-rail', '[data-fader-for="' + gesture.inputId + '"] .ed-fader-track', '#' + gesture.inputId]
        : [];
      const fallbackSels = preset ? ['[data-ed-lut="' + preset + '"]', '#edGradePresets', '#edLeftDock'] : ['#edGradePresets', '#edLeftDock'];
      return {
        module: 'color',
        gesture,
        selectors: ctrlSels.concat(fallbackSels),
        label: gesture ? ('Slide · ' + gesture.label) : (preset ? ('Grade · ' + preset) : 'Color Grade')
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
      const ctrlSels = (gesture && gesture.inputId)
        ? ['[data-dial-for="' + gesture.inputId + '"] .ed-scrub-rail', '[data-fader-for="' + gesture.inputId + '"] .ed-fader-track', '#' + gesture.inputId]
        : [];
      const sel = op === 'camera_kf'
        ? ['#edRigAddKfBtn', '#edRigStage', '#edStageInner']
        : ctrlSels.concat(p.panX != null || p.panY != null ? ['#edXyPad', '#edTransformCard', '#edStageInner'] : ['#edTransformCard', '#edStageInner']);
      return {
        module: op === 'camera_kf' ? 'rig' : 'motion',
        gesture: op === 'camera_kf' ? null : gesture,
        selectors: sel,
        label: gesture ? ('Drag · ' + gesture.label) : (sc ? ('Rig · ' + sc.toFixed(2) + '×') : '2.5D Rig')
      };
    }
    if (op === 'set_dsp') {
      const ctrlSels = (gesture && gesture.inputId)
        ? ['[data-dial-for="' + gesture.inputId + '"] .ed-scrub-rail', '[data-fader-for="' + gesture.inputId + '"] .ed-fader-track', '#' + gesture.inputId]
        : [];
      const sel = ctrlSels.concat(p.hpfHz != null ? ['#edDspHpf', '#edDspCard']
        : (p.denoise != null ? ['#edDspDnBtn', '#edDspCard']
          : (p.deesser != null ? ['#edDspDsBtn', '#edDspCard']
            : (p.multiband != null ? ['#edDspMbBtn', '#edDspCard']
              : (p.reverb != null ? ['#edDspReverbSel', '#edDspCard'] : ['#edEqCurveSvg', '#edDspCard'])))));
      return { module: 'audio', gesture, selectors: sel, label: 'DSP · ' + (p.label || (gesture && gesture.label) || 'Voice chain') };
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
    if (!ev || ev.type !== 'op') return { blocked: false, reason: '' };
    if (ev.agent === 'HUMAN' && ev._trustedHuman === true) return { blocked: false, reason: '' };
    if (!MUTATING_OPS.has(ev.op)) return { blocked: false, reason: '' };
    if (ev.op === 'sync_plan' && locksMap) {
      const lockCount = locksMap instanceof Map ? locksMap.size : Object.keys(locksMap).length;
      if (lockCount > 0) return { blocked: true, reason: 'Human override lock active — sync_plan blocked' };
    }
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
      { agent: 'S01', type: 'status', ts: t0 + 0,    anchor: { surface: 'viewport', normX: 0.50, normY: 0.22 }, status: 'Scoping brief & stage order', thought: 'Short vertical talking-head edit. Inviting only the crew needed for cuts, captions, rig, design, sound, polish, and final critique.' },
      { agent: 'S11', type: 'op',     ts: t0 + 360,  op: 'split_video', anchor: { surface: 'timeline', time: tAt(0.12), track: 0 }, status: 'Locking hook cuts first', thought: 'Splitting source segments first as a barrier so caption and SFX timestamps stay locked underneath downstream crew.' },
      { agent: 'S02', type: 'op',     ts: t0 + 700,  op: 'index_words', anchor: { surface: 'word', wordIndex: wordIdx(0.08), time: tAt(0.08) }, status: 'Indexing word timings', thought: 'Mapping speech onset anchors across the opening hook so Nico and Star snap cleanly to real syllables.' },
      { agent: 'S03', type: 'op',     ts: t0 + 1120, op: 'emphasis', anchor: { surface: 'word', wordIndex: wordIdx(0.22), time: tAt(0.22) }, status: 'Styling kinetic caption hook', thought: 'Keeping the hook caption bold with dark backing plate so contrast stays well above 4.5:1 over bright backgrounds.' },
      { agent: 'S04', type: 'op',     ts: t0 + 1380, op: 'set_rig_angle', payload: { angle: 'E' }, anchor: { surface: 'viewport', normX: 0.50, normY: 0.34 }, status: 'Locking E · Close eye-line', thought: 'Switching to Angle E close crop to punch attention during the opening statement while keeping eye-line steady.' },
      { agent: 'S05', type: 'op',     ts: t0 + 1620, op: 'set_rig_curve', payload: { curve: 'T7' }, anchor: { surface: 'viewport', normX: 0.72, normY: 0.55 }, status: 'Applying S-Curve drift', thought: 'Choosing T7 ease-in-out drift so motion eases softly rather than snapping linearly on frame boundaries.' },
      { agent: 'S06', type: 'op',     ts: t0 + 1860, op: 'prop', anchor: { surface: 'viewport', normX: 0.28, normY: 0.62 }, status: 'Placing lower-third badge', thought: 'Positioning the badge inside the safe-zone lower third so vertical platform buttons never cover it.' },
      { agent: 'S09', type: 'op',     ts: t0 + 2100, op: 'add_cue', clipId: 'demo-cue-1', anchor: { surface: 'timeline', time: tAt(0.18), track: Math.min(1, maxTracks - 1) }, payload: { id: 'demo-cue-1', file: 'reels/kenney-ui_click1.ogg', t: tAt(0.18), role: 'micro_foley', fader_db: -7.0 }, status: 'Placing micro-foley click', thought: 'Adding a dry subtle click at -7 dB right on the hook emphasis beat to keep speech intelligible.' },
      { agent: 'S09', type: 'op',     ts: t0 + 2360, op: 'add_cue', clipId: 'demo-cue-2', anchor: { surface: 'timeline', time: tAt(0.42), track: 0 }, payload: { id: 'demo-cue-2', file: 'hf-whoosh.wav', t: tAt(0.42), role: 'movement', fader_db: -12.0 }, status: 'Aligning slide whoosh', thought: 'Trying a soft whoosh at -12 dB under the transition; Vera will verify it does not sit on static text.' },
      { agent: 'S07', type: 'op',     ts: t0 + 2780, op: 'compose', anchor: { surface: 'viewport', normX: 0.50, normY: 0.535 }, status: 'Checking caption band clearance', thought: 'Verifying captions, lower-third badge, and speaker face all have clean vertical separation.' },
      { agent: 'S08', type: 'op',     ts: t0 + 3020, op: 'set_grade', payload: { preset: 'cinema' }, status: 'Grading cinema LUT base', thought: 'Applying subtle cinema base LUT to lift midtone skin separation without crushing shadow detail.' },
      { agent: 'S10', type: 'op',     ts: t0 + 3280, op: 'set_dsp', payload: { hpfHz: 95, label: 'HPF 95Hz' }, status: 'Tuning HPF + LUFS target', thought: 'High-passing below 95 Hz removes laptop desk rumble before limiting toward broadcast target.' },
      { agent: 'S12', type: 'op',     ts: t0 + 3720, op: 'qa_check', anchor: { surface: 'lint', rule: 'NO_WHOOSH_ON_TEXT', time: tAt(0.42) }, status: 'Watching frames & checking whoosh', thought: 'Flagged whoosh landing on static text at 42% mark. Routing targeted swap back to Star.' },
      { agent: 'S09', type: 'op',     ts: t0 + 4080, op: 'replace_cue', clipId: 'demo-cue-2', anchor: { surface: 'timeline', time: tAt(0.42), track: Math.min(1, maxTracks - 1) }, payload: { id: 'demo-cue-2', file: 'reels/kenney-ui_click5.ogg', role: 'micro_foley', fader_db: -7.0 }, status: 'Swapping whoosh to dry click', thought: 'Following Vera critique: swapped the movement whoosh for a tight dry click so audio matches static text.' },
      { agent: 'S10', type: 'op',     ts: t0 + 4360, op: 'set_gain', clipId: 'demo-cue-1', anchor: { surface: 'inspector', control: 'gain' }, payload: { id: 'demo-cue-1', fader_db: -6.5 }, status: 'Checking -16 LUFS / -1.5 dBTP', thought: 'Confirming overall voice and foley headroom stays cleanly under -1.5 dBTP true peak.' },
      { agent: 'S12', type: 'done',   ts: t0 + 4700, op: 'qa_check', anchor: { surface: 'lint', rule: 'ONSET_LOCK_DRIFT' }, status: 'QA gate green · ready to review', thought: 'Re-checked timing drift, flashes, safe zone, and whoosh rule — all checks clear for human sign-off.' },
      { agent: 'S01', type: 'done',   ts: t0 + 4940, anchor: { surface: 'viewport', normX: 0.50, normY: 0.18 }, status: 'Wave complete · review ready', thought: 'All active stages completed cleanly within pass 1. Handing timeline back to you.' }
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
      activeTab: 'crew',
      selectedAgent: '',
      detailTab: 'thinking',
      expandedSteps: new Set(),
      activeStage: 'plan',
      runPass: 1,
      runMaxPasses: 2,
      runGoal: '',
      runId: '',
      crewState: {},
      critiques: [],
      watchData: null,
      dom: {}
    };

    function formatPayloadChip(ev) {
      if (!ev || !ev.op) return '';
      const p = ev.payload || {};
      const parts = [ev.op];
      if (p.file) parts.push(String(p.file).split(/[\\/]/).pop());
      if (p.preset) parts.push(String(p.preset));
      if (p.angle) parts.push('Angle ' + p.angle);
      if (p.curve) parts.push('Curve ' + p.curve);
      if (p.hpfHz != null) parts.push(p.hpfHz + ' Hz');
      if (p.t != null && Number.isFinite(Number(p.t))) parts.push('@ ' + Number(p.t).toFixed(2) + 's');
      if (p.fader_db != null && Number.isFinite(Number(p.fader_db))) parts.push(Number(p.fader_db).toFixed(1) + ' dB');
      if (ev.anchor && ev.anchor.rule) parts.push(String(ev.anchor.rule));
      return parts.join(' · ');
    }

    function resetCrewState() {
      const next = {};
      AGENTS.forEach((a) => {
        next[a.id] = {
          status: 'standby',
          task: a.stage === 'critique' ? 'Standby · wakes in Critique' : ('Standby · ' + stageLabel(a.stage)),
          staged: 0,
          applied: 0,
          blocked: 0,
          skipped: 0,
          ops: [],
          steps: [],
          history: [],
          updatedAt: 0
        };
      });
      rt.crewState = next;
      rt.expandedSteps.clear();
      rt.activeStage = 'plan';
      rt.runPass = 1;
    }
    resetCrewState();

    function postAck(ev, ackRes) {
      if (!rt.roomUrl || !rt.projectId || typeof fetch !== 'function' || !ev) return;
      const isApplied = !!(ackRes && ackRes.applied);
      const isBlocked = !!(ackRes && ackRes.blocked);
      const isFailed = !isApplied && !isBlocked && !!(ackRes && ackRes.reason && ackRes.reason !== 'staged');
      const isReadToken = typeof rt.roomKey === 'string' && rt.roomKey.startsWith('sfv_');
      const body = {
        runId: rt.runId || '',
        agent: isReadToken ? 'BROWSER' : (ev.agent || 'BROWSER'),
        op: ev.op || ev.type || '',
        ackKind: isBlocked ? 'blocked_ack' : (isApplied ? 'applied_ack' : 'staged_ack'),
        applied: isApplied ? 1 : 0,
        staged: (!isApplied && !isBlocked && !isFailed) ? 1 : 0,
        blocked: isBlocked ? 1 : 0,
        skipped: isFailed ? 1 : 0,
        reason: (ackRes && ackRes.reason) || ''
      };
      const hdrs = { 'Content-Type': 'application/json' };
      if (rt.roomKey) hdrs.Authorization = 'Bearer ' + rt.roomKey;
      const httpBase = rt.roomUrl.replace(/^ws/i, 'http');
      fetch(httpBase + '/api/room/' + encodeURIComponent(rt.projectId) + '/ack', {
        method: 'POST',
        headers: hdrs,
        body: JSON.stringify(body)
      }).catch(() => {});
    }

    function applyRunEnvelope(msg) {
      if (!msg || typeof msg !== 'object') return false;
      if (msg.type === 'run_update' && msg.run) {
        const r = msg.run;
        rt.runId = r.runId || rt.runId;
        rt.runGoal = r.goal || rt.runGoal;
        rt.runPass = r.pass || rt.runPass;
        rt.runMaxPasses = r.maxPasses || rt.runMaxPasses;
        if (r.activeStage) rt.activeStage = r.activeStage;
        if (Array.isArray(r.critiques)) rt.critiques = r.critiques;
        if (r.agents && typeof r.agents === 'object') {
          AGENTS.forEach((a) => {
            const ra = r.agents[a.id];
            if (!ra) return;
            const cur = rt.crewState[a.id] || { ops: [], steps: [], history: [] };
            rt.crewState[a.id] = Object.assign({}, cur, {
              status: ra.status || cur.status,
              task: ra.task || cur.task,
              staged: ra.staged || 0,
              applied: ra.applied || 0,
              blocked: ra.blocked || 0,
              skipped: ra.skipped || 0,
              steps: Array.isArray(ra.steps) ? ra.steps.slice(-30) : (cur.steps || []),
              history: Array.isArray(ra.history) ? ra.history.slice(-12) : (cur.history || []),
              updatedAt: ra.updatedAt || Date.now()
            });
          });
        }
        renderPanel();
        return true;
      }
      if (msg.type === 'critique_update' && Array.isArray(msg.critiques)) {
        rt.critiques = msg.critiques;
        if (msg.run) return applyRunEnvelope({ type: 'run_update', run: msg.run });
        renderPanel();
        return true;
      }
      if (msg.type === 'watch_update' && msg.watchMeta) {
        rt.watchData = Object.assign({}, rt.watchData || {}, msg.watchMeta);
        if (rt.roomUrl && rt.projectId && typeof fetch === 'function') {
          const hdrs = rt.roomKey ? { Authorization: 'Bearer ' + rt.roomKey } : {};
          const httpBase = rt.roomUrl.replace(/^ws/i, 'http');
          fetch(httpBase + '/api/room/' + encodeURIComponent(rt.projectId) + '/watch/latest', { headers: hdrs })
            .then((r) => (r.ok ? r.json() : null))
            .then((d) => { if (d && d.watch) { rt.watchData = d.watch; renderPanel(); } })
            .catch(() => {});
        }
        renderPanel();
        return true;
      }
      if (msg.type === 'ack_update') return true;
      return false;
    }

    function updateCrewFromEvent(ev, note, outcome) {
      if (!ev || ev.agent === 'HUMAN') return;
      const meta = AGENT_MAP.get(ev.agent);
      if (!meta) return;
      const prev = rt.crewState[ev.agent] || { status: 'standby', task: '', staged: 0, applied: 0, blocked: 0, skipped: 0, ops: [], steps: [], history: [], updatedAt: 0 };
      const st = Object.assign({}, prev);
      const steps = Array.isArray(prev.steps) ? prev.steps.slice() : [];
      const history = Array.isArray(prev.history) ? prev.history.slice() : [];
      const toolLabel = formatPayloadChip(ev);
      const stepId = ev.agent + '_' + (steps.length + 1) + '_' + Math.round(ev.ts || Date.now());
      const now = Date.now();
      const timeSec = ev.anchor && ev.anchor.time != null ? Number(ev.anchor.time) : (ev.payload && ev.payload.t != null ? Number(ev.payload.t) : null);

      if (ev.type === 'done') {
        st.status = 'done';
        st.task = note || ev.status || 'Done';
        steps.push({ id: stepId, kind: 'check', status: 'done', title: st.task, detail: ev.thought || 'Finished assigned stage checks cleanly.', tool: toolLabel, timeSec, ts: now });
        history.unshift({ pass: rt.runPass, stage: stageLabel(meta.stage), summary: st.task, applied: st.applied || 0, staged: st.staged || 0, blocked: st.blocked || 0, ts: now });
      } else if (outcome && outcome.blocked) {
        st.status = 'blocked';
        st.blocked = (st.blocked || 0) + 1;
        st.task = note || 'Held by lock';
        steps.push({ id: stepId, kind: 'blocked', status: 'blocked', title: 'Action held by lock', detail: ev.thought || (note || 'Waiting for lock release before modifying this item.'), tool: toolLabel, timeSec, ts: now });
      } else {
        // Demote previous stage's working agents cleanly to done when a new stage wakes up.
        if (meta.stage && rt.activeStage !== meta.stage) {
          AGENTS.forEach((other) => {
            if (other.id !== meta.id && rt.crewState[other.id] && rt.crewState[other.id].status === 'working' && other.stage !== meta.stage) {
              rt.crewState[other.id].status = 'done';
            }
          });
          rt.activeStage = meta.stage;
        }
        st.status = ev.type === 'op' ? 'working' : (st.status === 'done' ? 'done' : 'working');
        st.task = note || ev.status || ev.op || 'Working…';
        if (ev.type === 'op') {
          if (outcome && outcome.applied) st.applied = (st.applied || 0) + 1;
          else if (outcome && outcome.skipped) st.skipped = (st.skipped || 0) + 1;
          else st.staged = (st.staged || 0) + 1;
          st.ops = [String(ev.op || '') + (ev.status ? (' · ' + ev.status) : '')].concat(st.ops || []).slice(0, 8);
          steps.push({
            id: stepId,
            kind: 'action',
            status: (outcome && outcome.applied) ? 'done' : 'active',
            title: note || ev.status || ev.op,
            detail: ev.thought || ('Running ' + (ev.op || 'step') + ' in ' + stageLabel(meta.stage) + ' stage.'),
            tool: toolLabel,
            timeSec,
            ts: now
          });
        } else {
          steps.push({
            id: stepId,
            kind: 'thought',
            status: 'done',
            title: note || ev.status || 'Thinking',
            detail: ev.thought || 'Reviewing current context and planning next action.',
            tool: '',
            timeSec,
            ts: now
          });
        }
      }
      st.steps = steps.slice(-30);
      st.history = history.slice(0, 10);
      st.updatedAt = now;
      rt.crewState[ev.agent] = st;
    }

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
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
    }

    function findVisibleControlTrack(inputId) {
      if (!isBrowser() || !inputId) return null;
      const input = document.getElementById(inputId);
      if (!input) return null;
      const candidates = [
        document.querySelector('[data-dial-for="' + inputId + '"] .ed-scrub-rail'),
        document.querySelector('[data-fader-for="' + inputId + '"] .ed-fader-track'),
        input
      ];
      for (let i = 0; i < candidates.length; i++) {
        const el = candidates[i];
        if (!el) continue;
        const r = el.getBoundingClientRect();
        if (r.width > 4 && r.height > 4) return { el, input, rect: r };
      }
      return null;
    }

    function scrollTargetIntoView(el, c) {
      if (!isBrowser() || !el || typeof el.scrollIntoView !== 'function') return;
      try {
        el.scrollIntoView({ behavior: 'smooth', block: 'center', inline: 'center' });
        if (c && c.el) {
          c.el.classList.add('is-scrolling');
          c.scrollUntil = (typeof performance !== 'undefined' ? performance.now() : Date.now()) + 280;
        }
      } catch (_) {}
    }

    function beginControlGesture(c, job, now) {
      if (!job || !job.gesture) return false;
      const g = job.gesture;
      if (g.kind === 'slider') {
        const hit = findVisibleControlTrack(g.inputId);
        if (!hit || !hit.input || hit.input.isConnected === false) return false;
        const min = Number(hit.input.min !== '' ? hit.input.min : 0);
        const max = Number(hit.input.max !== '' ? hit.input.max : 1);
        if (!Number.isFinite(min) || !Number.isFinite(max) || !Number.isFinite(Number(g.value))) return false;
        const startVal = Number.isFinite(Number(hit.input.value)) ? Number(hit.input.value) : min;
        const targetVal = clamp(Number(g.value), min, max);
        scrollTargetIntoView(hit.el, c);
        const liveRect = hit.el.getBoundingClientRect();
        if (!(liveRect.width > 4 && liveRect.height > 4)) return false;
        const pStart = computeSliderThumbPoint(liveRect, min, max, startVal);
        if (pStart) { c.x = pStart.x; c.y = pStart.y; c.tx = pStart.x; c.ty = pStart.y; }
        job.phase = 'dragging';
        job.dragStart = now;
        job.dragDur = 420;
        job.dragMeta = { kind: 'slider', input: hit.input, trackEl: hit.el, min, max, startVal, targetVal };
        if (c.el) c.el.classList.add('is-grabbing');
        return true;
      }
      if (g.kind === 'xy') {
        const pad = document.getElementById('edXyPad');
        const tx = document.getElementById('edTrX');
        const ty = document.getElementById('edTrY');
        if (!pad || !tx || !ty) return false;
        const r = pad.getBoundingClientRect();
        if (!(r.width > 8 && r.height > 8)) return false;
        scrollTargetIntoView(pad, c);
        const sx = Number(tx.value) || 0;
        const sy = Number(ty.value) || 0;
        job.phase = 'dragging';
        job.dragStart = now;
        job.dragDur = 440;
        job.dragMeta = { kind: 'xy', pad, tx, ty, sx, sy, ex: g.panX, ey: g.panY };
        if (c.el) c.el.classList.add('is-grabbing');
        return true;
      }
      return false;
    }

    function stepControlGesture(c, job, now) {
      const dm = job.dragMeta;
      if (!dm) return true;
      const u = clamp((now - job.dragStart) / Math.max(1, job.dragDur), 0, 1);
      const e = quinticInOut(u);
      if (dm.kind === 'slider') {
        if (!dm.input || dm.input.isConnected === false || !dm.trackEl || dm.trackEl.isConnected === false) return true;
        const val = dm.startVal + (dm.targetVal - dm.startVal) * e;
        const step = Number(dm.input.step || 0.01);
        const fixed = step >= 1 ? Math.round(val) : Number(val.toFixed(3));
        dm.input.value = String(fixed);
        try { dm.input.dispatchEvent(new Event('input', { bubbles: true })); } catch (_) {}
        const r = dm.trackEl.getBoundingClientRect();
        const pt = computeSliderThumbPoint(r, dm.min, dm.max, fixed);
        if (pt) {
          c.x = pt.x; c.y = pt.y; c.tx = pt.x; c.ty = pt.y;
          c.trail.push({ x: c.x, y: c.y, t: now });
          if (c.trail.length > 18) c.trail.shift();
          c.boxEl.classList.remove('hidden');
          c.boxEl.style.left = Math.round(r.left - 3) + 'px';
          c.boxEl.style.top = Math.round(r.top - 5) + 'px';
          c.boxEl.style.width = Math.round(r.width + 6) + 'px';
          c.boxEl.style.height = Math.round(r.height + 10) + 'px';
        }
        return u >= 1;
      }
      if (dm.kind === 'xy') {
        if (!dm.pad || dm.pad.isConnected === false || !dm.tx || dm.tx.isConnected === false || !dm.ty || dm.ty.isConnected === false) return true;
        const cx = Math.round(dm.sx + (dm.ex - dm.sx) * e);
        const cy = Math.round(dm.sy + (dm.ey - dm.sy) * e);
        dm.tx.value = String(cx);
        dm.ty.value = String(cy);
        try {
          dm.tx.dispatchEvent(new Event('input', { bubbles: true }));
          dm.ty.dispatchEvent(new Event('input', { bubbles: true }));
        } catch (_) {}
        const r = dm.pad.getBoundingClientRect();
        const px = r.left + clamp(0.5 + (cx / 40) * 0.44, 0.06, 0.94) * r.width;
        const py = r.top + clamp(0.5 + (cy / 40) * 0.44, 0.06, 0.94) * r.height;
        c.x = px; c.y = py; c.tx = px; c.ty = py;
        c.trail.push({ x: c.x, y: c.y, t: now });
        if (c.trail.length > 18) c.trail.shift();
        c.boxEl.classList.remove('hidden');
        c.boxEl.style.left = Math.round(r.left) + 'px';
        c.boxEl.style.top = Math.round(r.top) + 'px';
        c.boxEl.style.width = Math.round(r.width) + 'px';
        c.boxEl.style.height = Math.round(r.height) + 'px';
        return u >= 1;
      }
      return true;
    }

    function collectLayout(forceFresh) {
      if (!isBrowser()) return null;
      const nowT = typeof performance !== 'undefined' ? performance.now() : Date.now();
      if (!forceFresh && rt.layoutCache && (nowT - rt.layoutCacheAt) < 60) {
        return rt.layoutCache;
      }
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

      const out = {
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
      rt.layoutCache = out;
      rt.layoutCacheAt = nowT;
      return out;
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

    function flashTargetElement(selectors, color) {
      if (!isBrowser() || !Array.isArray(selectors)) return;
      for (let i = 0; i < selectors.length; i++) {
        const sel = selectors[i];
        if (!sel) continue;
        let el = null;
        try { el = document.querySelector(sel); } catch (_) { el = null; }
        if (!el) continue;
        const r = el.getBoundingClientRect();
        if (!(r && r.width > 4 && r.height > 4)) continue;
        try {
          el.style.setProperty('--sw-press-color', color || '#58CC02');
          el.classList.remove('sw-dom-press');
          void el.offsetWidth;
          el.classList.add('sw-dom-press');
          if (!rt.trackedTimers) rt.trackedTimers = new Set();
          const tid = setTimeout(() => {
            rt.trackedTimers.delete(tid);
            try { el.classList.remove('sw-dom-press'); } catch (_) {}
          }, 360);
          rt.trackedTimers.add(tid);
        } catch (_) {}
        return;
      }
    }

    function isMobileViewport() {
      return isBrowser() && typeof window.innerWidth === 'number' && window.innerWidth > 0 && window.innerWidth <= 900;
    }

    function updateLiveTicker(ev, label) {
      if (!isBrowser()) return;
      if (isMobileViewport()) {
        if (rt.dom.ticker) rt.dom.ticker.classList.add('hidden');
        return;
      }
      if (!rt.dom.ticker && document.body) {
        const tk = document.createElement('div');
        tk.id = 'swLiveTicker';
        tk.className = 'sw-live-ticker hidden';
        tk.innerHTML = '<span class="sw-live-ticker-dot"></span><span class="sw-live-ticker-txt"></span>';
        document.body.appendChild(tk);
        rt.dom.ticker = tk;
      }
      const tk = rt.dom.ticker;
      if (!tk) return;
      const dot = tk.querySelector('.sw-live-ticker-dot');
      const txt = tk.querySelector('.sw-live-ticker-txt');
      const meta = AGENT_MAP.get(ev.agent) || { name: ev.name || ev.agent, color: ev.color || '#58CC02' };
      tk.style.setProperty('--sw-color', ev.color || meta.color);
      if (dot) dot.style.background = ev.color || meta.color;
      if (txt) txt.textContent = ev.agent + ' ' + meta.name + ' · ' + String(label || ev.status || ev.op || 'Working');
      tk.classList.remove('hidden');
      clearTimeout(rt.tickerTimer);
      rt.tickerTimer = setTimeout(() => { if (rt.dom.ticker) rt.dom.ticker.classList.add('hidden'); }, 3200);
    }

    function stopAnimLoop() {
      if (rt.rafId && typeof cancelAnimationFrame === 'function') {
        cancelAnimationFrame(rt.rafId);
        rt.rafId = 0;
      }
      if (rt.fallbackTimer) {
        clearTimeout(rt.fallbackTimer);
        rt.fallbackTimer = 0;
      }
    }

    function startAnimLoop() {
      if (rt.rafId || rt.fallbackTimer || !isBrowser() || isMobileViewport()) return;
      const scheduleNext = () => {
        if (rt.rafId || rt.fallbackTimer) return;
        let ran = false;
        const fire = (nowTs) => {
          if (ran) return;
          ran = true;
          stopAnimLoop();
          tick(nowTs != null ? nowTs : (typeof performance !== 'undefined' ? performance.now() : Date.now()));
        };
        if (typeof requestAnimationFrame === 'function') {
          rt.rafId = requestAnimationFrame((ts) => fire(ts));
        }
        rt.fallbackTimer = setTimeout(() => fire(typeof performance !== 'undefined' ? performance.now() : Date.now()), 48);
      };
      const tick = (now) => {
        rt.rafId = 0;
        rt.fallbackTimer = 0;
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
            if (job.phase === 'dragging') {
              const rcDrag = shouldBlockOp(job.ev, rt.locks);
              const plDrag = typeof rt.opts.isProjectLocked === 'function' && rt.opts.isProjectLocked() && job.ev.op !== 'seek';
              if (rcDrag.blocked || plDrag) {
                c.el.classList.remove('is-grabbing');
                const holdReason = plDrag ? 'project_qa_locked' : rcDrag.reason;
                c.busyJob = null;
                updateCrewFromEvent(job.ev, holdReason, { blocked: true });
                postAck(job.ev, { blocked: true, reason: holdReason });
                pushFeed(job.ev, 'HELD · ' + holdReason, true);
              } else if (stepControlGesture(c, job, now)) {
                c.el.classList.remove('is-grabbing');
                job.phase = 'commit';
                job.commitAt = now;
              }
            }
            if (job.phase !== 'dragging' && now >= job.commitAt) {
              if (job.phase !== 'commit' && job.gesture && job.ev && job.ev.type === 'op') {
                const rcPre = shouldBlockOp(job.ev, rt.locks);
                const plPre = typeof rt.opts.isProjectLocked === 'function' && rt.opts.isProjectLocked() && job.ev.op !== 'seek';
                if (!rcPre.blocked && !plPre && beginControlGesture(c, job, now)) {
                  c.el.classList.remove('is-hovering');
                  if (c.ghostEl) c.ghostEl.classList.add('hidden');
                  activeArr.push(c);
                  return;
                }
              }
              c.el.classList.remove('is-hovering');
              c.el.classList.remove('is-grabbing');
              if (c.ghostEl) c.ghostEl.classList.add('hidden');
              c.rippleUntil = now + 480;
              c.boxUntil = now + 900;
              c.rippleEl.classList.remove('is-popping');
              void c.rippleEl.offsetWidth;
              c.rippleEl.classList.add('is-popping');
              const commitEv = job.ev;
              if (commitEv && commitEv.type === 'op' && c.targetSelector) flashTargetElement(c.targetSelector, c.color);
              c.busyJob = null;
              if (commitEv && commitEv.type === 'op') {
                const recheck = shouldBlockOp(commitEv, rt.locks);
                const projLocked = typeof rt.opts.isProjectLocked === 'function' && rt.opts.isProjectLocked() && commitEv.op !== 'seek';
                if (recheck.blocked || projLocked) {
                  const holdReason = projLocked ? 'project_qa_locked' : recheck.reason;
                  updateCrewFromEvent(commitEv, holdReason, { blocked: true });
                  postAck(commitEv, { blocked: true, reason: holdReason });
                  pushFeed(commitEv, 'HELD · ' + holdReason, true);
                } else {
                  let ackRes = null;
                  rt.applyingAgentOp = true;
                  try { ackRes = applyTimelineOp(commitEv); } finally { rt.applyingAgentOp = false; }
                  updateCrewFromEvent(commitEv, commitEv.status || commitEv.op, ackRes);
                  postAck(commitEv, ackRes);
                }
              }
              while (c.queue.length) {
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
                  break;
                }
                if (nextJob.ev && nextJob.ev.type === 'op') {
                  const rc2 = shouldBlockOp(nextJob.ev, rt.locks);
                  const pl2 = typeof rt.opts.isProjectLocked === 'function' && rt.opts.isProjectLocked() && nextJob.ev.op !== 'seek';
                  if (rc2.blocked || pl2) {
                    const hr2 = pl2 ? 'project_qa_locked' : rc2.reason;
                    updateCrewFromEvent(nextJob.ev, hr2, { blocked: true });
                    postAck(nextJob.ev, { blocked: true, reason: hr2 });
                    pushFeed(nextJob.ev, 'HELD · ' + hr2, true);
                  } else {
                    let ack2 = null;
                    rt.applyingAgentOp = true;
                    try { ack2 = applyTimelineOp(nextJob.ev); } finally { rt.applyingAgentOp = false; }
                    updateCrewFromEvent(nextJob.ev, nextJob.ev.status || nextJob.ev.op, ack2);
                    postAck(nextJob.ev, ack2);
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
          if (c.scrollUntil && now >= c.scrollUntil) { c.el.classList.remove('is-scrolling'); c.scrollUntil = 0; }
          activeArr.push(c);
        });

        const freeArr = activeArr.filter((c) => !(c.busyJob && c.busyJob.phase === 'dragging'));
        const freeOffsets = spreadCursors(freeArr, 28);
        const offsetMap = new Map();
        freeArr.forEach((c, idx) => offsetMap.set(c, freeOffsets[idx] || { ox: 0, oy: 0 }));
        const vw = typeof window !== 'undefined' ? window.innerWidth : 1280;
        const vh = typeof window !== 'undefined' ? window.innerHeight : 720;
        for (let i = 0; i < activeArr.length; i++) {
          const c = activeArr[i];
          const off = offsetMap.get(c) || { ox: 0, oy: 0 };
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
          scheduleNext();
        }
      };
      scheduleNext();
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
      if (!rt.applyOps || !isBrowser()) return { applied: false };
      if (ev.op === 'seek' && window.SFX_TIMELINE && ev.anchor && ev.anchor.time != null) {
        window.SFX_TIMELINE.seek(ev.anchor.time);
        return { applied: true, action: 'seek' };
      }
      // Route all mutating ops through SFX_AGENT_API.executeRawOp (locks + QA guard + undo snapshot) when wired.
      if (typeof rt.opts.onExecuteOp === 'function') {
        try {
          const out = rt.opts.onExecuteOp(ev);
          if (out && typeof out === 'object' && out.reason !== 'unsupported-op') return out;
        } catch (err) {
          return { applied: false, reason: err && err.message ? err.message : 'exec_failed' };
        }
      }
      if (!window.SFX_TIMELINE) return { applied: false, reason: 'timeline-missing' };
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
      if (typeof rt.opts.onExecuteOp === 'function') {
        try {
          const out = rt.opts.onExecuteOp(ev);
          if (out && typeof out === 'object') return out;
        } catch (err) {
          return { applied: false, reason: err && err.message ? err.message : 'exec_failed' };
        }
      }
      return { applied: false, reason: 'unsupported-op' };
    }

    function ingestEvent(raw, opts) {
      const ev = normalizeEvent(raw);
      if (!ev) return null;
      if (!(opts && opts.skipLog)) {
        rt.log.push(ev);
        if (rt.log.length > 2000) rt.log.shift();
      }

      if (ev.type === 'lock' && ev.clipId) {
        if (!(raw && raw._trustedHuman === true)) {
          pushFeed(ev, 'REJECTED · untrusted remote lock', true);
          return ev;
        }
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
        if (!(raw && raw._trustedHuman === true)) {
          pushFeed(ev, 'REJECTED · untrusted remote unlock', true);
          return ev;
        }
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
        updateCrewFromEvent(ev, guard.reason, { blocked: true });
        postAck(ev, { blocked: true, reason: guard.reason });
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
      if (isBrowser() && rt.visible && ev.agent !== 'HUMAN' && (ev.type === 'op' || ev.type === 'status' || ev.type === 'done')) {
        updateLiveTicker(ev, (opMeta && opMeta.label) || ev.status || ev.op);
      }
      if (isBrowser() && rt.visible && ev.agent !== 'HUMAN' && opMeta && opMeta.module && typeof rt.opts.onEnsureControlVisible === 'function' && ev.type === 'op' && ev.op !== 'sync_plan') {
        try { rt.opts.onEnsureControlVisible(opMeta.module); } catch (_) {}
      }
      const effAnchor = (opMeta && opMeta.anchor) ? opMeta.anchor : ev.anchor;
      const shouldChoreograph = isBrowser() && rt.visible && rt.dom.layer && ev.agent !== 'HUMAN' && ev.type === 'op' && ev.op !== 'sync_plan' && rt.mode !== 'replay' && !(opts && opts.visualOnly);
      let directAck = null;

      if (!shouldChoreograph && ev.type === 'op' && !(opts && opts.visualOnly)) {
        rt.applyingAgentOp = true;
        try {
          directAck = applyTimelineOp(ev);
        } finally {
          rt.applyingAgentOp = false;
        }
        postAck(ev, directAck);
        // After hydrating a full sync_plan, visibly run specialist cursors through the real UI controls so edits feel alive!
        if (ev.op === 'sync_plan' && directAck && directAck.applied && !(opts && opts.instant) && isBrowser() && rt.visible && ev.payload) {
          playSwarmReel(ev.payload, { visualOnly: true, intervalMs: 260 });
        }
      }
      updateCrewFromEvent(ev, ev.status || ev.op || ev.type, directAck || null);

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
              gesture: opMeta && opMeta.gesture ? opMeta.gesture : null,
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
        if (c.el) { c.el.style.opacity = '0'; c.el.classList.remove('is-hovering', 'is-grabbing', 'is-scrolling'); }
        if (c.boxEl) c.boxEl.classList.add('hidden');
        if (c.ghostEl) c.ghostEl.classList.add('hidden');
      });
    }

    function resetReplay() {
      stopReplayTimer();
      rt.replayIdx = 0;
      rt.mode = 'idle';
      rt.modeLabel = rt.log.length ? ('Ready (' + rt.log.length + ')') : 'Idle';
      resetCrewState();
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
      resetCrewState();
      rt.activeTab = 'crew';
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
      stopAnimLoop();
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
            if (applyRunEnvelope(d)) return;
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
            if (applyRunEnvelope(d)) return;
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
        fetch(httpBase + '/api/room/' + encodeURIComponent(projectId) + '/run', { headers: hdrs, signal: ac ? ac.signal : undefined })
          .then((r) => (r.ok ? r.json() : null))
          .then((data) => {
            if (mySeq !== rt.connectSeq) return;
            if (data && data.run) applyRunEnvelope({ type: 'run_update', run: data.run });
          })
          .catch(() => {});
      }
    }

    function sendHumanLock(clipId, action) {
      if (!clipId) return;
      const ev = {
        agent: 'HUMAN',
        _trustedHuman: true,
        name: 'You',
        type: action === 'unlock' ? 'unlock' : 'lock',
        clipId: String(clipId),
        status: (action === 'unlock' ? 'Unlocked ' : 'Holding ') + clipId,
        ts: Date.now()
      };
      ingestEvent(ev);
      if (rt.roomUrl && rt.projectId && typeof fetch === 'function') {
        const httpBase = rt.roomUrl.replace(/^ws/i, 'http');
        const ownerToken = (rt.ownerWriteKey || (!String(rt.roomKey || '').startsWith('sfv_') ? rt.roomKey : ''));
        if (!ownerToken) return;
        const wireEv = { agent: 'HUMAN', name: 'You', type: ev.type, clipId: ev.clipId, status: ev.status, ts: ev.ts };
        fetch(httpBase + '/api/room/' + encodeURIComponent(rt.projectId) + '/event', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + ownerToken },
          body: JSON.stringify(wireEv)
        }).catch(() => {});
      }
    }

    function lockClip(clipId) { sendHumanLock(clipId, 'lock'); }
    function unlockClip(clipId) { sendHumanLock(clipId, 'unlock'); }
    function clearLocks() { rt.locks.clear(); renderPanel(); }
    function setApplyOps(flag) {
      rt.applyOps = !!flag;
      if (rt.applyOps && rt.locks.size === 0 && rt.latestSyncPlan && typeof rt.opts.onSyncPlan === 'function') {
        try { rt.opts.onSyncPlan(rt.latestSyncPlan, null, { autoApply: true }); } catch (_) {}
      }
      renderPanel();
    }
    function clearTrackedTimers() {
      if (rt.trackedTimers) {
        rt.trackedTimers.forEach((tid) => clearTimeout(tid));
        rt.trackedTimers.clear();
      }
    }
    function syncViewportGate() {
      const mobile = isMobileViewport();
      const show = rt.visible && !mobile;
      if (rt.dom.layer) rt.dom.layer.classList.toggle('hidden', !show);
      if (rt.dom.ghostLayer) rt.dom.ghostLayer.classList.toggle('hidden', !show);
      if (rt.dom.trailCanvas) rt.dom.trailCanvas.classList.toggle('hidden', !show);
      if (rt.dom.ticker && !show) rt.dom.ticker.classList.add('hidden');
      if (rt.dom.root) rt.dom.root.classList.toggle('hidden', !show);
      if (rt.dom.toggleBtn) rt.dom.toggleBtn.classList.toggle('hidden', mobile || !!rt.opts.hideFloatingPill);
      if (mobile && rt.panelOpen) {
        rt.panelOpen = false;
        if (rt.dom.panel) rt.dom.panel.classList.add('hidden');
        if (rt.dom.toggleBtn) rt.dom.toggleBtn.setAttribute('aria-expanded', 'false');
      }
      if (show) startAnimLoop();
      else {
        stopAnimLoop();
        clearTimeout(rt.tickerTimer);
        if (mobile) clearTrackedTimers();
      }
    }
    function setVisible(flag) {
      rt.visible = !!flag;
      syncViewportGate();
    }
    function setPanelOpen(open) {
      if (open && isMobileViewport()) {
        rt.panelOpen = false;
        if (rt.dom.panel) rt.dom.panel.classList.add('hidden');
        if (rt.dom.toggleBtn) rt.dom.toggleBtn.setAttribute('aria-expanded', 'false');
        return;
      }
      rt.panelOpen = !!open;
      if (rt.dom.panel) rt.dom.panel.classList.toggle('hidden', !rt.panelOpen);
      if (rt.dom.toggleBtn) rt.dom.toggleBtn.setAttribute('aria-expanded', String(rt.panelOpen));
      renderPanel();
      if (isBrowser() && typeof window.dispatchEvent === 'function' && typeof CustomEvent === 'function') {
        try { window.dispatchEvent(new CustomEvent('sfx-swarm-panel', { detail: { open: rt.panelOpen } })); } catch (_) {}
      }
    }

    function buildOrbHtml(agent, status, size) {
      const szCls = size === 'sm' ? ' is-sm' : (size === 'lg' ? ' is-lg' : '');
      return (
        '<div class="sw-orb' + szCls + ' is-' + escapeHtml(status || 'standby') + '" style="--sw-color:' + escapeHtml(agent.color) + '" aria-hidden="true">' +
          '<span class="sw-orb-aura"></span>' +
          '<span class="sw-orb-orbit"></span>' +
          '<span class="sw-orb-core">' +
            '<span class="sw-orb-eyes"><i></i><i></i></span>' +
          '</span>' +
          (status === 'done' ? '<span class="sw-orb-badge is-done">✓</span>' : (status === 'blocked' ? '<span class="sw-orb-badge is-blocked">!</span>' : '')) +
        '</div>'
      );
    }

    function setTab(tab) {
      rt.activeTab = (tab === 'review' || tab === 'connect') ? tab : 'crew';
      renderPanel();
    }

    function renderPanel() {
      if (!rt.mounted) return;
      const workingCount = AGENTS.filter((a) => (rt.crewState[a.id] && (rt.crewState[a.id].status === 'working' || rt.crewState[a.id].status === 'blocked'))).length;
      const isLive = workingCount > 0 || rt.mode === 'live' || rt.mode === 'replay';
      if (rt.dom.dot) {
        rt.dom.dot.className = 'sw-dot is-' + (workingCount > 0 && rt.mode === 'idle' ? 'live' : rt.mode);
      }
      if (rt.dom.modeText) {
        rt.dom.modeText.textContent = (workingCount > 0 && rt.mode === 'idle')
          ? (stageLabel(rt.activeStage) + ' · ' + workingCount + ' working')
          : rt.modeLabel;
        rt.dom.modeText.className = 'sw-mode-pill' + (isLive ? ' is-live' : '');
      }
      const doneCount = AGENTS.filter((a) => (rt.crewState[a.id] && rt.crewState[a.id].status === 'done')).length;
      const activeCount = Math.max(workingCount, Array.from(rt.cursors.values()).filter((c) => c.active).length);
      if (rt.dom.badge) {
        rt.dom.badge.textContent = workingCount > 0 ? (workingCount + ' active') : (activeCount > 0 ? (activeCount + ' live') : 'Idle');
      }
      if (typeof rt.opts.onStatusChange === 'function') {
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
      if (rt.dom.playBtn) rt.dom.playBtn.textContent = rt.mode === 'replay' ? 'Pause' : 'Replay';
      if (rt.dom.connectBtn) rt.dom.connectBtn.textContent = rt.source ? 'Stop' : 'Live';
      if (rt.dom.applyChk) rt.dom.applyChk.checked = rt.applyOps;
      if (rt.dom.progress) {
        const pct = rt.log.length ? Math.round((rt.replayIdx / rt.log.length) * 100) : 0;
        rt.dom.progress.style.width = pct + '%';
      }
      if (rt.dom.tabBar) {
        rt.dom.tabBar.querySelectorAll('[data-sw-tab]').forEach((b) => {
          const isAct = b.dataset.swTab === rt.activeTab;
          b.classList.toggle('is-active', isAct);
          b.setAttribute('aria-selected', String(isAct));
        });
      }
      const openFindings = rt.critiques.filter((c) => c && c.status === 'open').length;
      if (rt.dom.reviewBadge) {
        rt.dom.reviewBadge.textContent = openFindings > 0 ? String(openFindings) : '';
        rt.dom.reviewBadge.classList.toggle('hidden', openFindings === 0);
      }
      if (rt.dom.tabCrew) rt.dom.tabCrew.classList.toggle('hidden', rt.activeTab !== 'crew');
      if (rt.dom.tabReview) rt.dom.tabReview.classList.toggle('hidden', rt.activeTab !== 'review');
      if (rt.dom.tabConnect) rt.dom.tabConnect.classList.toggle('hidden', rt.activeTab !== 'connect');
      if (rt.dom.footerBar) rt.dom.footerBar.classList.toggle('hidden', rt.activeTab !== 'crew');

      if (rt.dom.missionGoal) {
        rt.dom.missionGoal.textContent = rt.runGoal || (workingCount > 0 ? ('Running ' + stageLabel(rt.activeStage) + ' stage') : (doneCount > 0 ? 'Run complete — ready to review' : 'Crew standing by'));
      }
      if (rt.dom.passPill) {
        rt.dom.passPill.textContent = 'Pass ' + rt.runPass + '/' + rt.runMaxPasses;
      }
      if (rt.dom.stageBar) {
        const activeIdx = STAGES.findIndex((s) => s.id === rt.activeStage);
        rt.dom.stageBar.innerHTML = STAGES.map((s, idx) => {
          const cls = idx === activeIdx ? 'is-active' : (idx < activeIdx && (rt.mode !== 'idle' || doneCount > 0 || workingCount > 0) ? 'is-done' : '');
          return '<button type="button" class="sw-stage-step ' + cls + '" data-sw-stage="' + s.id + '">' + escapeHtml(s.short) + '</button>';
        }).join('');
      }
      if (rt.dom.crewGrid) {
        const stageOrder = {};
        STAGES.forEach((s, i) => { stageOrder[s.id] = i; });
        const ordered = AGENTS.slice().sort((a, b) => (stageOrder[a.stage] || 0) - (stageOrder[b.stage] || 0));
        const activeList = ordered.filter((a) => {
          const s = (rt.crewState[a.id] && rt.crewState[a.id].status) || 'standby';
          return s === 'working' || s === 'blocked' || s === 'error';
        });
        const doneList = ordered.filter((a) => (rt.crewState[a.id] && rt.crewState[a.id].status) === 'done');
        const restList = ordered.filter((a) => {
          const s = (rt.crewState[a.id] && rt.crewState[a.id].status) || 'standby';
          return s === 'standby' || s === 'queued';
        });

        let html = '';
        if (activeList.length) {
          html += '<div class="sw-sec-label"><span>Working now</span><span>' + activeList.length + '</span></div>';
          html += '<div class="sw-hero-stack">' + activeList.map((a) => {
            const st = rt.crewState[a.id] || {};
            const isSel = rt.selectedAgent === a.id;
            const metaParts = [];
            if (st.applied) metaParts.push(st.applied + ' applied');
            if (st.staged) metaParts.push(st.staged + ' staged');
            if (st.blocked) metaParts.push(st.blocked + ' held');
            return (
              '<button type="button" class="sw-hero-card' + (isSel ? ' is-selected' : '') + '" data-sw-agent="' + a.id + '" style="--sw-color:' + a.color + '">' +
                buildOrbHtml(a, st.status, 'lg') +
                '<span class="sw-hero-body">' +
                  '<span class="sw-hero-top">' +
                    '<strong class="sw-hero-name">' + escapeHtml(a.name) + '</strong>' +
                    '<span class="sw-hero-role">' + escapeHtml(a.shortRole) + '</span>' +
                    '<span class="sw-live-dot">' + (st.status === 'blocked' ? 'Held' : 'Active') + '</span>' +
                  '</span>' +
                  '<span class="sw-hero-task">' + escapeHtml(st.task || a.brief) + '</span>' +
                  (metaParts.length ? '<span class="sw-hero-meta">' + escapeHtml(metaParts.join(' · ')) + '</span>' : '') +
                '</span>' +
              '</button>'
            );
          }).join('') + '</div>';
        } else if (!doneList.length) {
          html += '<div class="sw-watch-empty">Only the crew needed for each stage wakes up — press <b>Preview</b> below to watch Mila, Theo, Otto, Nico, Sophie, Star, and Vera hand off cleanly.</div>';
        }

        if (doneList.length) {
          html += '<div class="sw-sec-label"><span>Completed</span><span>' + doneList.length + '</span></div>';
          html += '<div class="sw-done-list">' + doneList.map((a) => {
            const st = rt.crewState[a.id] || {};
            const isSel = rt.selectedAgent === a.id;
            return (
              '<button type="button" class="sw-done-row' + (isSel ? ' is-selected' : '') + '" data-sw-agent="' + a.id + '">' +
                buildOrbHtml(a, 'done', 'sm') +
                '<span class="sw-done-name">' + escapeHtml(a.name) + '</span>' +
                '<span class="sw-done-role">' + escapeHtml(a.shortRole) + '</span>' +
                '<span class="sw-done-task">' + escapeHtml(st.task || 'Done') + '</span>' +
              '</button>'
            );
          }).join('') + '</div>';
        }

        if (restList.length) {
          html += '<div class="sw-sec-label"><span>Resting · Click to inspect</span><span>' + restList.length + '</span></div>';
          html += '<div class="sw-rest-dock">' + restList.map((a) => {
            const st = rt.crewState[a.id] || { status: 'standby' };
            const isSel = rt.selectedAgent === a.id;
            return (
              '<button type="button" class="sw-rest-btn' + (isSel ? ' is-selected' : '') + '" data-sw-agent="' + a.id + '" title="' + escapeHtml(a.name + ' · ' + a.shortRole + ' (' + stageLabel(a.stage) + ')') + '">' +
                buildOrbHtml(a, st.status, 'sm') +
                '<span class="sw-rest-lbl">' + escapeHtml(a.name) + '</span>' +
              '</button>'
            );
          }).join('') + '</div>';
        }
        rt.dom.crewGrid.innerHTML = html;
      }
      if (rt.dom.crewGrid) {
        rt.dom.crewGrid.classList.toggle('hidden', !!rt.selectedAgent);
      }
      if (rt.dom.missionWrap) {
        rt.dom.missionWrap.classList.toggle('hidden', !!rt.selectedAgent);
      }
      if (rt.dom.locksRow && rt.selectedAgent) rt.dom.locksRow.classList.add('hidden');
      if (rt.dom.feedList && rt.selectedAgent) rt.dom.feedList.classList.add('hidden');
      if (rt.dom.crewDetail) {
        const selMeta = rt.selectedAgent ? AGENT_MAP.get(rt.selectedAgent) : null;
        if (!selMeta) {
          rt.dom.crewDetail.classList.add('hidden');
        } else {
          const st = rt.crewState[selMeta.id] || { status: 'standby', staged: 0, applied: 0, blocked: 0, skipped: 0, steps: [], history: [], ops: [] };
          const steps = Array.isArray(st.steps) ? st.steps : [];
          const history = Array.isArray(st.history) ? st.history : [];
          const dt = rt.detailTab === 'scores' ? 'scores' : 'thinking';
          const statusLbl = st.status === 'working' ? 'Active' : (st.status === 'done' ? 'Done' : (st.status === 'blocked' ? 'Held' : (st.status === 'error' ? 'Error' : 'Resting')));
          rt.dom.crewDetail.classList.remove('hidden');

          // Domain-scoped real Watch metrics (never invent unmeasured numbers)
          const wm = (rt.watchData && rt.watchData.metrics) ? rt.watchData.metrics : null;
          const domainChecks = [];
          if (selMeta.id === 'S03' || selMeta.id === 'S12') {
            domainChecks.push({ lbl: 'Caption contrast', val: wm && wm.captionContrastRatio != null ? (Number(wm.captionContrastRatio).toFixed(1) + ':1') : '—', bad: wm && wm.captionContrastRatio != null && Number(wm.captionContrastRatio) < 4.5 });
            domainChecks.push({ lbl: 'Safe zone', val: wm && wm.safeZoneOk != null ? (wm.safeZoneOk ? 'Pass' : 'Outside margin') : '—', bad: wm && wm.safeZoneOk === false });
          }
          if (selMeta.id === 'S09' || selMeta.id === 'S12') {
            domainChecks.push({ lbl: 'Timing drift', val: wm && wm.maxTimingDriftMs != null ? (Math.round(wm.maxTimingDriftMs) + ' ms') : '—', bad: wm && Number(wm.maxTimingDriftMs) > 60 });
            domainChecks.push({ lbl: 'SFX pile-ups', val: wm && wm.sfxPileupCount != null ? String(wm.sfxPileupCount) : '—', bad: wm && Number(wm.sfxPileupCount) > 0 });
            domainChecks.push({ lbl: 'Short fades (<15ms)', val: wm && wm.shortFadeCount != null ? String(wm.shortFadeCount) : '—', bad: wm && Number(wm.shortFadeCount) > 0 });
          }
          if (selMeta.id === 'S07' || selMeta.id === 'S12') {
            domainChecks.push({ lbl: 'Black flash frames', val: wm && Array.isArray(wm.blackFlashTimes) ? String(wm.blackFlashTimes.length) : '—', bad: wm && Array.isArray(wm.blackFlashTimes) && wm.blackFlashTimes.length > 0 });
          }
          if (selMeta.id === 'S08' || selMeta.id === 'S12') {
            domainChecks.push({ lbl: 'Cut luma jump', val: wm && wm.maxCutLumaJump != null ? (Math.round(Number(wm.maxCutLumaJump) * 100) + '%') : '—', bad: wm && Number(wm.maxCutLumaJump) > 0.25 });
          }
          if (!domainChecks.length) {
            domainChecks.push({ lbl: 'Stage gate', val: st.status === 'done' ? 'Completed' : (st.status === 'working' ? 'In progress' : 'Not run yet'), bad: false });
          }

          let bodyHtml = '';
          if (dt === 'thinking') {
            if (!steps.length) {
              bodyHtml =
                '<div class="sw-watch-empty">' +
                  '<strong>' + escapeHtml(selMeta.name) + ' has not run in this session yet.</strong><br>' +
                  'Wakes in <b>' + escapeHtml(stageLabel(selMeta.stage)) + '</b> stage — click <b>Preview</b> below or run a real edit to see each thinking step.' +
                '</div>';
            } else {
              bodyHtml = '<div class="sw-trace">' + steps.map((sp, idx) => {
                const isLatest = idx >= steps.length - 2;
                const isOpen = rt.expandedSteps.has(sp.id) || (isLatest && !rt.expandedSteps.has('!' + sp.id));
                const iconCls = sp.kind === 'blocked' ? 'is-blocked' : (sp.kind === 'check' ? 'is-done' : (sp.status === 'active' ? 'is-active' : (sp.kind === 'thought' ? 'is-thought' : 'is-done')));
                const iconGlyph = sp.kind === 'blocked' ? '!' : (sp.kind === 'thought' ? '•' : (sp.status === 'active' ? '' : '✓'));
                const timeBadge = (sp.timeSec != null && Number.isFinite(sp.timeSec))
                  ? ('<span class="sw-step-time">' + sp.timeSec.toFixed(2) + 's</span>')
                  : '';
                return (
                  '<div class="sw-trace-item ' + (isOpen ? 'is-open' : '') + '" style="--sw-color:' + selMeta.color + '">' +
                    '<span class="sw-trace-node ' + iconCls + '">' + iconGlyph + '</span>' +
                    '<div class="sw-trace-card">' +
                      '<button type="button" class="sw-trace-head" data-sw-step-toggle="' + escapeHtml(sp.id) + '" data-sw-step-default="' + (isLatest ? '1' : '0') + '">' +
                        '<span class="sw-trace-title">' + escapeHtml(sp.title || 'Step') + '</span>' +
                        timeBadge +
                        '<span class="sw-trace-chev">' + (isOpen ? '▾' : '▸') + '</span>' +
                      '</button>' +
                      (isOpen
                        ? ('<div class="sw-trace-body">' +
                            (sp.detail ? ('<p class="sw-trace-thought">' + escapeHtml(sp.detail) + '</p>') : '') +
                            (sp.tool ? ('<div class="sw-trace-tool">' + escapeHtml(sp.tool) + '</div>') : '') +
                          '</div>')
                        : '') +
                    '</div>' +
                  '</div>'
                );
              }).join('') + '</div>';
            }
          } else {
            const totalOps = Math.max(1, (st.applied || 0) + (st.staged || 0) + (st.blocked || 0) + (st.skipped || 0));
            const barRow = (lbl, val, color) =>
              '<div class="sw-score-row">' +
                '<div class="sw-score-top"><span>' + lbl + '</span><b>' + val + '</b></div>' +
                '<div class="sw-score-bar"><i style="width:' + (val > 0 ? Math.max(6, Math.round((val / totalOps) * 100)) : 0) + '%;background:' + color + '"></i></div>' +
              '</div>';
            bodyHtml =
              '<div class="sw-score-card">' +
                '<div class="sw-sec-label"><span>Execution scorecard</span><span>' + ((st.applied || 0) + (st.staged || 0) + (st.blocked || 0) + (st.skipped || 0)) + ' total</span></div>' +
                barRow('Applied to timeline', st.applied || 0, '#58CC02') +
                barRow('Staged for review', st.staged || 0, '#38BDF8') +
                barRow('Held by lock', st.blocked || 0, '#F59E0B') +
                barRow('Skipped', st.skipped || 0, '#6B7280') +
              '</div>' +
              '<div class="sw-score-card">' +
                '<div class="sw-sec-label"><span>Quality checks</span><span>' + (wm ? 'Measured' : 'No watch yet') + '</span></div>' +
                '<div class="sw-check-list">' +
                  domainChecks.map((ck) =>
                    '<div class="sw-check-item' + (ck.val === '—' ? '' : (ck.bad ? ' is-warn' : ' is-ok')) + '">' +
                      '<span>' + escapeHtml(ck.lbl) + '</span><b>' + escapeHtml(ck.val) + '</b>' +
                    '</div>'
                  ).join('') +
                '</div>' +
              '</div>' +
              '<div class="sw-score-card">' +
                '<div class="sw-sec-label"><span>Pass history</span><span>' + history.length + '</span></div>' +
                (history.length
                  ? history.map((h) =>
                      '<div class="sw-hist-row"><strong>Pass ' + (Number(h.pass) || 1) + ' · ' + escapeHtml(h.stage) + '</strong><span>' + escapeHtml(h.summary) + '</span><small>' + (Number(h.applied) || 0) + ' applied · ' + (Number(h.staged) || 0) + ' staged · ' + (Number(h.blocked) || 0) + ' held</small></div>'
                    ).join('')
                  : '<div class="sw-feed-empty">Completed pass summaries appear here once this crew member finishes a wave.</div>') +
              '</div>';
          }

          rt.dom.crewDetail.innerHTML =
            '<div class="sw-detail-nav">' +
              '<button type="button" class="sw-back-btn" data-sw-close-detail="1">← Back to Crew</button>' +
              '<span class="sw-mode-pill">' + escapeHtml(stageLabel(selMeta.stage)) + '</span>' +
            '</div>' +
            '<div class="sw-detail-hero" style="--sw-color:' + selMeta.color + '">' +
              buildOrbHtml(selMeta, st.status, 'lg') +
              '<div class="sw-detail-meta">' +
                '<div class="sw-hero-top"><strong>' + escapeHtml(selMeta.name) + '</strong><span class="sw-hero-role">' + escapeHtml(selMeta.shortRole) + '</span><span class="sw-mode-pill' + (st.status === 'working' ? ' is-live' : '') + '">' + statusLbl + '</span></div>' +
                '<div class="sw-detail-brief">' + escapeHtml(selMeta.brief) + '</div>' +
              '</div>' +
            '</div>' +
            '<div class="sw-subtabs">' +
              '<button type="button" class="sw-subtab' + (dt === 'thinking' ? ' is-active' : '') + '" data-sw-detail-tab="thinking">Thinking <b>' + steps.length + '</b></button>' +
              '<button type="button" class="sw-subtab' + (dt === 'scores' ? ' is-active' : '') + '" data-sw-detail-tab="scores">Scores</button>' +
            '</div>' +
            bodyHtml;
        }
      }
      if (rt.dom.watchBox) {
        const w = rt.watchData;
        if (!w || (!w.sheetDataUrl && !w.metrics)) {
          rt.dom.watchBox.innerHTML = '<div class="sw-watch-empty">Press <b>Watch Now</b> to have Vera sample 12 key frames and inspect contrast, flashes, timing drift, and audio pile-ups.</div>';
        } else {
          const cols = Math.max(1, Number(w.cols) || 4);
          const rows = Math.max(1, Number(w.rows) || 3);
          const times = Array.isArray(w.times) ? w.times.slice(0, cols * rows) : [];
          let gridHtml = '';
          if (w.sheetDataUrl && isValidSheetDataUrl(w.sheetDataUrl) && times.length) {
            gridHtml = '<div class="sw-frame-grid" style="grid-template-columns:repeat(' + cols + ',1fr)">' +
              times.map((t, idx) => {
                const col = idx % cols;
                const row = Math.floor(idx / cols);
                const px = cols > 1 ? (col / (cols - 1)) * 100 : 0;
                const py = rows > 1 ? (row / (rows - 1)) * 100 : 0;
                return (
                  '<button type="button" class="sw-frame-tile" data-sw-seek="' + Number(t).toFixed(2) + '" title="Jump to ' + Number(t).toFixed(2) + 's" ' +
                    'style="background-image:url(\'' + w.sheetDataUrl + '\');background-size:' + (cols * 100) + '% ' + (rows * 100) + '%;background-position:' + px.toFixed(2) + '% ' + py.toFixed(2) + '%;">' +
                    '<span class="sw-frame-time">' + Number(t).toFixed(1) + 's</span>' +
                  '</button>'
                );
              }).join('') +
            '</div>';
          }
          const m = w.metrics || {};
          const gateChip = (lbl, val, bad) => '<span class="sw-gate-chip' + (val === '—' ? '' : (bad ? ' is-warn' : ' is-ok')) + '">' + escapeHtml(lbl) + ' <b>' + escapeHtml(val) + '</b></span>';
          const gates =
            '<div class="sw-gate-row">' +
              gateChip('Drift', m.maxTimingDriftMs != null ? (Math.round(m.maxTimingDriftMs) + 'ms') : '—', Number(m.maxTimingDriftMs) > 60) +
              gateChip('Flash', Array.isArray(m.blackFlashTimes) ? String(m.blackFlashTimes.length) : '—', Array.isArray(m.blackFlashTimes) && m.blackFlashTimes.length > 0) +
              gateChip('Contrast', m.captionContrastRatio != null ? (Number(m.captionContrastRatio).toFixed(1) + ':1') : '—', m.captionContrastRatio != null && Number(m.captionContrastRatio) < 4.5) +
              gateChip('Safe', m.safeZoneOk == null ? '—' : (m.safeZoneOk ? 'OK' : 'Edge'), m.safeZoneOk === false) +
              gateChip('Pile-up', m.sfxPileupCount != null ? String(m.sfxPileupCount) : '—', Number(m.sfxPileupCount) > 0) +
            '</div>';
          rt.dom.watchBox.innerHTML = gridHtml + gates;
        }
      }
      if (rt.dom.critiqueList) {
        if (!rt.critiques.length) {
          rt.dom.critiqueList.innerHTML = '<div class="sw-feed-empty">All quiet — no findings from Vera yet.</div>';
        } else {
          rt.dom.critiqueList.innerHTML = rt.critiques.map((c) => {
            const owner = AGENT_MAP.get(c.agentOwner) || AGENT_MAP.get('S12');
            return (
              '<div class="sw-crit-card is-' + escapeHtml(c.severity || 'warn') + ' is-st-' + escapeHtml(c.status || 'open') + '">' +
                '<div class="sw-crit-head">' +
                  '<span class="sw-crit-sev">' + escapeHtml(c.severity || 'warn') + '</span>' +
                  '<button type="button" class="sw-time-chip" data-sw-seek="' + Number(c.time || 0).toFixed(2) + '">' + Number(c.time || 0).toFixed(2) + 's</button>' +
                  '<span class="sw-crit-owner" style="--sw-color:' + escapeHtml(owner.color) + '"><i></i>' + escapeHtml(owner.name) + ' · ' + escapeHtml(owner.shortRole) + '</span>' +
                '</div>' +
                '<div class="sw-crit-msg">' + escapeHtml(c.message || '') + '</div>' +
                (c.status === 'open'
                  ? ('<div class="sw-crit-actions">' +
                      (c.suggestedOp ? ('<button type="button" class="sw-btn is-primary" data-sw-crit-apply="' + escapeHtml(c.findingId) + '">Apply Fix</button>') : '') +
                      '<button type="button" class="sw-btn" data-sw-crit-dismiss="' + escapeHtml(c.findingId) + '">Dismiss</button>' +
                    '</div>')
                  : ('<div class="sw-hero-meta">' + escapeHtml(c.status) + '</div>')) +
              '</div>'
            );
          }).join('');
        }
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
          rt.dom.feedList.innerHTML = '';
          rt.dom.feedList.classList.add('hidden');
        } else {
          rt.dom.feedList.classList.remove('hidden');
          rt.dom.feedList.innerHTML = '<div class="sw-sec-label"><span>Recent activity</span></div>' + rt.feed.slice(0, 4).map((f) => {
            const meta = AGENT_MAP.get(f.agent);
            const label = meta ? meta.name : f.agent;
            return (
              '<div class="sw-feed-item' + (f.blocked ? ' is-blocked' : '') + '">' +
                '<span class="sw-feed-chip" style="--sw-color:' + escapeHtml(f.color) + '">' + escapeHtml(label) + '</span>' +
                '<span class="sw-feed-msg">' + escapeHtml(f.status) + '</span>' +
              '</div>'
            );
          }).join('');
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
      const veraMeta = AGENT_MAP.get('S12');
      root.innerHTML =
        '<div id="swPanel" class="sw-panel hidden" role="dialog" aria-label="AI Crew">' +
          '<div class="sw-panel-head">' +
            '<span class="sw-panel-brand"><span id="swDot" class="sw-dot is-idle"></span><span class="sw-panel-title">AI Crew</span><span id="swModeText" class="sw-mode-pill">Idle</span></span>' +
            '<button type="button" id="swCloseBtn" class="sw-icon-btn" aria-label="Collapse crew panel">×</button>' +
          '</div>' +
          '<div class="sw-tabs" id="swTabBar" role="tablist">' +
            '<button type="button" class="sw-tab is-active" role="tab" data-sw-tab="crew" aria-selected="true">Crew</button>' +
            '<button type="button" class="sw-tab" role="tab" data-sw-tab="review" aria-selected="false">Review <span id="swReviewBadge" class="sw-tab-badge hidden"></span></button>' +
            '<button type="button" class="sw-tab" role="tab" data-sw-tab="connect" aria-selected="false">Connect</button>' +
          '</div>' +
          '<div id="swTabCrew" class="sw-tab-pane">' +
            '<div id="swMissionWrap" class="sw-mission">' +
              '<div class="sw-mission-top"><span id="swMissionGoal" class="sw-mission-goal">Crew standing by</span><span id="swPassPill" class="sw-pass-pill">Pass 1/2</span></div>' +
              '<div id="swStageBar" class="sw-stage-bar"></div>' +
              '<div class="sw-prog-track"><i id="swProgress"></i></div>' +
            '</div>' +
            '<div id="swCrewGrid" class="sw-hero-stack"></div>' +
            '<div id="swCrewDetail" class="sw-crew-detail hidden"></div>' +
            '<div id="swLocksRow" class="sw-locks-row hidden"></div>' +
            '<div id="swFeedList" class="sw-feed-list hidden"></div>' +
          '</div>' +
          '<div id="swTabReview" class="sw-tab-pane hidden">' +
            '<div class="sw-review-head">' +
              buildOrbHtml(veraMeta, 'queued', 'lg') +
              '<div class="sw-review-title"><strong>Vera · Critic</strong><span>Inspects 12 key frames &amp; audio gates</span></div>' +
              '<button type="button" id="swWatchNowBtn" class="sw-btn is-primary">Watch Now</button>' +
            '</div>' +
            '<div id="swWatchBox" class="sw-hero-stack"></div>' +
            '<div id="swCritiqueList" class="sw-critique-list"></div>' +
          '</div>' +
          '<div id="swTabConnect" class="sw-tab-pane hidden">' +
            '<div class="sw-group">' +
              '<div class="sw-sec-label"><span>Private pairing</span></div>' +
              '<div class="sw-pair-box">' +
                '<div class="sw-pair-row">' +
                  '<button type="button" id="swGenKeyBtn" class="sw-btn is-primary">Generate Key</button>' +
                  '<button type="button" id="swCopyPromptBtn" class="sw-btn" disabled>Copy Prompt</button>' +
                  '<button type="button" id="swRevokeBtn" class="sw-btn" disabled>Revoke</button>' +
                '</div>' +
                '<div id="swPairInfo" class="sw-pair-info">Mint a private key so external agents can edit live.</div>' +
              '</div>' +
            '</div>' +
            '<div class="sw-group">' +
              '<div class="sw-sec-label"><span>Replay &amp; local relay</span></div>' +
              '<div class="sw-controls">' +
                '<button type="button" id="swPlayBtn" class="sw-btn">Replay</button>' +
                '<button type="button" id="swResetBtn" class="sw-btn">Reset</button>' +
                '<button type="button" id="swJsonlBtn" class="sw-btn">JSONL</button>' +
                '<button type="button" id="swConnectBtn" class="sw-btn">Live</button>' +
              '</div>' +
              '<div class="sw-speed-row" id="swSpeedRow">' +
                '<button type="button" class="sw-speed is-active" data-sw-speed="1">1×</button>' +
                '<button type="button" class="sw-speed" data-sw-speed="2">2×</button>' +
                '<button type="button" class="sw-speed" data-sw-speed="5">5×</button>' +
              '</div>' +
              '<div class="sw-connect-row">' +
                '<input id="swRoomInput" class="sw-input" type="text" placeholder="Relay URL" value="' + escapeHtml(initRelay) + '" aria-label="Swarm relay URL">' +
                '<input id="swProjectInput" class="sw-input" type="text" placeholder="rm_..." value="' + escapeHtml(initProj) + '" aria-label="Swarm project id">' +
              '</div>' +
              '<input id="swKeyInput" class="sw-input" type="password" placeholder="Paste room key (sfv_ read or sfk_ write)" aria-label="Swarm room key" autocomplete="off">' +
              '<input id="swJsonlInput" class="hidden" type="file" accept=".jsonl,.ndjson,.json,text/plain">' +
            '</div>' +
            '<div class="sw-group">' +
              '<div class="sw-sec-label"><span>Runtime status</span></div>' +
              '<div id="swTelemetryBar" class="sw-telemetry-bar">' +
                '<span id="swAgentSees" class="sw-telem-chip">Agent sees: 00:00.00</span>' +
                '<span id="swBridgeChip" class="sw-bridge-chip is-off">PC Bridge · Off</span>' +
              '</div>' +
            '</div>' +
          '</div>' +
          '<div id="swFooterBar" class="sw-footer">' +
            '<button type="button" id="swDemoBtn" class="sw-btn is-primary">Preview</button>' +
            '<button type="button" id="swUndoWaveBtn" class="sw-btn">Undo</button>' +
            '<label class="sw-apply-lbl"><input type="checkbox" id="swApplyChk" class="sw-switch"> Auto-apply</label>' +
          '</div>' +
        '</div>' +
        '<button type="button" id="swToggleBtn" class="sw-pill-toggle" aria-expanded="false" aria-controls="swPanel">' +
          '<span class="sw-dot-mini"></span><span>Crew</span><span id="swBadge" class="sw-badge">Idle</span>' +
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
        tabBar: root.querySelector('#swTabBar'),
        reviewBadge: root.querySelector('#swReviewBadge'),
        tabCrew: root.querySelector('#swTabCrew'),
        tabReview: root.querySelector('#swTabReview'),
        tabConnect: root.querySelector('#swTabConnect'),
        footerBar: root.querySelector('#swFooterBar'),
        missionWrap: root.querySelector('#swMissionWrap'),
        missionGoal: root.querySelector('#swMissionGoal'),
        passPill: root.querySelector('#swPassPill'),
        stageBar: root.querySelector('#swStageBar'),
        crewGrid: root.querySelector('#swCrewGrid'),
        crewDetail: root.querySelector('#swCrewDetail'),
        undoWaveBtn: root.querySelector('#swUndoWaveBtn'),
        watchNowBtn: root.querySelector('#swWatchNowBtn'),
        watchBox: root.querySelector('#swWatchBox'),
        critiqueList: root.querySelector('#swCritiqueList'),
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
      const syncPairTokens = () => {
        rt.ownerWriteKey = (activePair && activePair.projectId === rt.projectId) ? (activePair.ownerKey || activePair.writeKey || '') : '';
      };
      const syncPairUi = () => {
        syncPairTokens();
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
      if (rt.dom.tabBar) {
        rt.dom.tabBar.addEventListener('click', (e) => {
          const b = e.target.closest('[data-sw-tab]');
          if (b) setTab(b.dataset.swTab);
        });
      }
      if (rt.dom.stageBar) {
        rt.dom.stageBar.addEventListener('click', (e) => {
          const b = e.target.closest('[data-sw-stage]');
          if (b) { rt.activeStage = b.dataset.swStage; renderPanel(); }
        });
      }
      if (rt.dom.crewGrid) {
        rt.dom.crewGrid.addEventListener('click', (e) => {
          const c = e.target.closest('[data-sw-agent]');
          if (!c) return;
          rt.selectedAgent = c.dataset.swAgent;
          rt.detailTab = 'thinking';
          if (rt.dom.tabCrew) rt.dom.tabCrew.scrollTop = 0;
          renderPanel();
        });
      }
      if (rt.dom.crewDetail) {
        rt.dom.crewDetail.addEventListener('click', (e) => {
          if (e.target.closest('[data-sw-close-detail]')) {
            rt.selectedAgent = '';
            renderPanel();
            return;
          }
          const dTab = e.target.closest('[data-sw-detail-tab]');
          if (dTab) {
            rt.detailTab = dTab.dataset.swDetailTab === 'scores' ? 'scores' : 'thinking';
            renderPanel();
            return;
          }
          const stepBtn = e.target.closest('[data-sw-step-toggle]');
          if (stepBtn) {
            const id = stepBtn.dataset.swStepToggle;
            const defOpen = stepBtn.dataset.swStepDefault === '1';
            const currentlyOpen = rt.expandedSteps.has(id) || (defOpen && !rt.expandedSteps.has('!' + id));
            if (currentlyOpen) {
              rt.expandedSteps.delete(id);
              if (defOpen) rt.expandedSteps.add('!' + id);
            } else {
              rt.expandedSteps.delete('!' + id);
              rt.expandedSteps.add(id);
            }
            renderPanel();
          }
        });
      }
      if (rt.dom.undoWaveBtn) {
        rt.dom.undoWaveBtn.addEventListener('click', () => {
          if (typeof rt.opts.onUndoWave === 'function') rt.opts.onUndoWave();
        });
      }
      if (rt.dom.watchNowBtn) {
        rt.dom.watchNowBtn.addEventListener('click', async () => {
          if (typeof rt.opts.onWatchNow !== 'function') return;
          rt.dom.watchNowBtn.disabled = true;
          rt.dom.watchNowBtn.textContent = 'Watching…';
          rt.activeStage = 'critique';
          if (rt.crewState.S12) {
            rt.crewState.S12.status = 'working';
            rt.crewState.S12.task = 'Sampling frame sheet…';
          }
          renderPanel();
          try {
            const res = await rt.opts.onWatchNow();
            if (res && res.ok) {
              rt.watchData = res;
              if (Array.isArray(res.critiques)) rt.critiques = res.critiques;
              if (rt.crewState.S12) {
                const crits = Array.isArray(res.critiques) ? res.critiques : [];
                rt.crewState.S12.status = 'done';
                rt.crewState.S12.task = crits.length ? (crits.length + ' finding(s)') : 'All checks green';
                const nowTs = Date.now();
                const s12Steps = Array.isArray(rt.crewState.S12.steps) ? rt.crewState.S12.steps.slice() : [];
                s12Steps.push({ id: 'S12_watch_' + nowTs, kind: 'check', status: 'done', title: rt.crewState.S12.task, detail: 'Sampled ' + ((res.times && res.times.length) || 0) + ' key frames and checked flashes, contrast, safe zone, drift, and SFX pile-ups.', tool: 'watch_latest', timeSec: null, ts: nowTs });
                rt.crewState.S12.steps = s12Steps.slice(-30);
                const s12Hist = Array.isArray(rt.crewState.S12.history) ? rt.crewState.S12.history.slice() : [];
                s12Hist.unshift({ pass: rt.runPass, stage: 'Critique', summary: rt.crewState.S12.task, applied: crits.length, staged: 0, blocked: 0, ts: nowTs });
                rt.crewState.S12.history = s12Hist.slice(0, 10);
              }
              const watchToken = (activePair && activePair.projectId === rt.projectId && (activePair.writeKey || activePair.ownerKey))
                ? (activePair.writeKey || activePair.ownerKey)
                : (!String(rt.roomKey || '').startsWith('sfv_') ? rt.roomKey : '');
              if (rt.roomUrl && rt.projectId && watchToken && typeof fetch === 'function') {
                const httpBase = rt.roomUrl.replace(/^ws/i, 'http');
                fetch(httpBase + '/api/room/' + encodeURIComponent(rt.projectId) + '/watch/latest', {
                  method: 'POST',
                  headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + watchToken },
                  body: JSON.stringify({
                    runId: rt.runId || '',
                    pass: rt.runPass,
                    cols: res.cols || 4,
                    rows: res.rows || 3,
                    times: res.times || [],
                    metrics: res.metrics || {},
                    sheetDataUrl: res.sheetDataUrl || ''
                  })
                }).catch(() => {});
              }
            } else if (rt.crewState.S12) {
              rt.crewState.S12.status = 'error';
              rt.crewState.S12.task = (res && res.error) || 'Load a video first';
            }
          } finally {
            rt.dom.watchNowBtn.disabled = false;
            rt.dom.watchNowBtn.textContent = 'Watch Now';
            renderPanel();
          }
        });
      }
      if (rt.dom.tabReview) {
        rt.dom.tabReview.addEventListener('click', (e) => {
          const seekBtn = e.target.closest('[data-sw-seek]');
          if (seekBtn && typeof rt.opts.onSeek === 'function') {
            rt.opts.onSeek(Number(seekBtn.dataset.swSeek) || 0);
            return;
          }
          const applyBtn = e.target.closest('[data-sw-crit-apply]');
          if (applyBtn) {
            const id = applyBtn.dataset.swCritApply;
            const c = rt.critiques.find((x) => x.findingId === id);
            if (!c) return;
            if (typeof rt.opts.onApplyCritique === 'function') {
              const out = rt.opts.onApplyCritique(c);
              if (out && out.stale) c.status = 'stale';
              else if (out && out.applied) c.status = 'fixed';
            }
            renderPanel();
            return;
          }
          const disBtn = e.target.closest('[data-sw-crit-dismiss]');
          if (disBtn) {
            const id = disBtn.dataset.swCritDismiss;
            const c = rt.critiques.find((x) => x.findingId === id);
            if (c) c.status = 'dismissed';
            renderPanel();
          }
        });
      }

      rt.mounted = true;
      if (isBrowser() && typeof window.addEventListener === 'function' && !rt.onViewportResize) {
        rt.onViewportResize = () => {
          clearTimeout(rt.resizeGateTimer);
          rt.resizeGateTimer = setTimeout(syncViewportGate, 100);
        };
        window.addEventListener('resize', rt.onViewportResize, { passive: true });
      }
      syncViewportGate();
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
        activeTab: rt.activeTab,
        activeStage: rt.activeStage,
        logCount: rt.log.length,
        replayIdx: rt.replayIdx,
        replaySpeed: rt.replaySpeed,
        lockCount: rt.locks.size,
        critiqueCount: rt.critiques.length,
        hasWatch: !!rt.watchData,
        boundSource: rt.boundSource,
        hasSyncPlan: !!rt.latestSyncPlan,
        activeCursors: Array.from(rt.cursors.values()).filter((c) => c.active).map((c) => c.id)
      };
    }

    function playSwarmReel(plan, opts) {
      const ops = expandSyncPlanToOps(plan);
      if (!ops.length) return 0;
      const stepMs = Math.max(80, Number(opts && opts.intervalMs) || 340);
      const visualOnly = !(opts && opts.visualOnly === false);
      if (!rt.trackedTimers) rt.trackedTimers = new Set();
      ops.forEach((op, idx) => {
        const tid = setTimeout(() => {
          rt.trackedTimers.delete(tid);
          ingestEvent(op, { skipLog: visualOnly, visualOnly, quiet: visualOnly });
        }, idx * stepMs);
        rt.trackedTimers.add(tid);
      });
      return ops.length;
    }

    function destroy() {
      disconnect();
      stopReplayTimer();
      stopAnimLoop();
      clearTimeout(rt.tickerTimer);
      clearTimeout(rt.resizeGateTimer);
      if (isBrowser() && rt.onViewportResize && typeof window.removeEventListener === 'function') {
        try { window.removeEventListener('resize', rt.onViewportResize); } catch (_) {}
      }
      rt.onViewportResize = null;
      clearTrackedTimers();
      if (rt.dom.ticker) rt.dom.ticker.remove();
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
      setTab,
      selectAgent: (id, subTab) => {
        rt.selectedAgent = id ? String(id).toUpperCase() : '';
        if (subTab === 'scores' || subTab === 'thinking') rt.detailTab = subTab;
        renderPanel();
      },
      setWatchData: (data) => { rt.watchData = data || null; renderPanel(); },
      setCritiques: (list) => { rt.critiques = Array.isArray(list) ? list : []; renderPanel(); },
      setRunState: (run) => { applyRunEnvelope({ type: 'run_update', run }); },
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
        if (rt.locks.size > 0) return false;
        if (rt.latestSyncPlan && typeof rt.opts.onSyncPlan === 'function') {
          return rt.opts.onSyncPlan(rt.latestSyncPlan, null, { autoApply: true });
        }
        return false;
      },
      playSwarmReel,
      getState,
      destroy
    };
  }

  const defaultController = createController();

  return Object.assign({
    SCHEMA,
    STAGES,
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
    buildControlGesture,
    expandSyncPlanToOps,
    computeSliderThumbPoint,
    isValidSheetDataUrl,
    requiredModuleForOp,
    MUTATING_OPS,
    createController
  }, defaultController);
});
