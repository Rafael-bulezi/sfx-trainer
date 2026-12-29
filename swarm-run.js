/**
 * SOUNDFIT Closed-Loop Swarm Run, ACK & Watch Core (soundfit-swarm-run/v1)
 * Pure UMD module (zero deps) shared by:
 *   - Browser (swarm-overlay.js / index.html / agent-api.js)
 *   - Local SSE relay (server/swarm-relay.js)
 *   - Cloudflare Durable Object (server/project-room.js)
 *   - External coordinator CLI (server/swarm-coordinator.js)
 *
 * Implements:
 *   - Stage-gated crew lifecycle (plan -> prep -> place -> polish -> critique -> patch -> review -> done)
 *   - Two-kind ACK tracking (staged_ack vs applied_ack vs blocked_ack) so review-first mode never deadlocks
 *   - Single-slot Watch artifact bounds (WebP/JPEG <= 160 KB, telemetry < 4 KB)
 *   - Revision-guarded S12 Vera Critique cards (stale expectedDomainRev downgrades to 'stale')
 *   - Deterministic zero-cost Watch signal evaluation (timing drift, black flashes, contrast, audio, cut luma)
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory(require('./swarm-coordination.js'));
  } else {
    root.SFX_SWARM_RUN = factory(root.SFX_SWARM_COORD);
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function (CO) {
  'use strict';

  const SCHEMA = 'soundfit-swarm-run/v1';
  const PHASES = ['plan', 'prep', 'place', 'polish', 'critique', 'patch', 'review', 'done', 'failed'];
  const AGENT_STATUSES = ['standby', 'queued', 'working', 'done', 'blocked', 'error'];
  const ACK_KINDS = ['staged_ack', 'applied_ack', 'blocked_ack'];
  const SEVERITIES = ['blocker', 'warn', 'polish'];
  const MAX_WATCH_DATA_URL_BYTES = 160000;
  const MAX_TELEMETRY_BYTES = 4096;
  const MAX_WATCH_FRAMES = 12;
  const MAX_CRITIQUES = 60;
  const WATCH_TTL_MS = 60000;

  const ROSTER = (CO && Array.isArray(CO.ROSTER)) ? CO.ROSTER : [];
  const AGENT_IDS = ROSTER.map((r) => r.id);

  function utf8Bytes(str) {
    const s = String(str == null ? '' : str);
    if (typeof Buffer !== 'undefined' && typeof Buffer.byteLength === 'function') return Buffer.byteLength(s, 'utf8');
    if (typeof TextEncoder !== 'undefined') return new TextEncoder().encode(s).length;
    return s.length * 3;
  }

  function decodeBase64Prefix(b64, maxBytes) {
    const clean = String(b64 || '').slice(0, Math.ceil((maxBytes + 3) / 3) * 4);
    try {
      if (typeof atob === 'function') {
        const bin = atob(clean);
        const out = new Uint8Array(Math.min(maxBytes, bin.length));
        for (let i = 0; i < out.length; i++) out[i] = bin.charCodeAt(i);
        return out;
      }
      if (typeof Buffer !== 'undefined') {
        const buf = Buffer.from(clean, 'base64');
        return new Uint8Array(buf.buffer, buf.byteOffset, Math.min(maxBytes, buf.length));
      }
    } catch (_) {}
    return null;
  }

  function sanitizeWatchMeta(raw) {
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
    const metrics = (raw.metrics && typeof raw.metrics === 'object' && !Array.isArray(raw.metrics)) ? raw.metrics : {};
    if (utf8Bytes(JSON.stringify(metrics)) > MAX_TELEMETRY_BYTES) return null;
    return {
      waveId: cleanStr(raw.waveId || 'latest', 64),
      pass: Math.max(1, Math.min(3, Math.floor(Number(raw.pass) || 1))),
      cols: Math.max(1, Math.min(6, Math.floor(Number(raw.cols) || 4))),
      rows: Math.max(1, Math.min(4, Math.floor(Number(raw.rows) || 3))),
      times: Array.isArray(raw.times) ? raw.times.slice(0, MAX_WATCH_FRAMES).map((n) => Math.max(0, Math.round(Number(n) * 1000) / 1000)).filter((n) => Number.isFinite(n)) : [],
      metrics,
      sheetBytes: Math.max(0, Math.min(MAX_WATCH_DATA_URL_BYTES, Math.floor(Number(raw.sheetBytes) || 0))),
      ts: Number(raw.ts) > 0 ? Number(raw.ts) : Date.now()
    };
  }

  function cleanStr(v, maxLen) {
    return String(v == null ? '' : v)
      .replace(/[\u0000-\u001f\u007f]/g, ' ')
      .trim()
      .slice(0, maxLen || 160);
  }

  function createEmptyAgentStates(invitedSet) {
    const out = {};
    for (const r of ROSTER) {
      const invited = invitedSet ? invitedSet.has(r.id) : false;
      out[r.id] = {
        id: r.id,
        name: r.name,
        shortRole: r.shortRole || r.name,
        stage: r.stage || 'place',
        domain: r.domain,
        invited,
        status: invited ? 'queued' : 'standby',
        task: invited ? ('Waiting for ' + r.stage) : ('Standby · ' + r.shortRole),
        staged: 0,
        applied: 0,
        blocked: 0,
        skipped: 0,
        updatedAt: 0
      };
    }
    return out;
  }

  function createRunState(initial) {
    const src = (initial && typeof initial === 'object') ? initial : {};
    const now = Date.now();
    const invited = Array.isArray(src.invitedAgents)
      ? Array.from(new Set(src.invitedAgents.map((a) => String(a || '').toUpperCase()).filter((a) => AGENT_IDS.includes(a))))
      : [];
    const invitedSet = invited.length ? new Set(invited) : null;
    const baseAgents = createEmptyAgentStates(invitedSet);
    if (src.agents && typeof src.agents === 'object') {
      for (const id of AGENT_IDS) {
        const a = src.agents[id];
        if (!a || typeof a !== 'object') continue;
        baseAgents[id] = Object.assign(baseAgents[id], {
          invited: typeof a.invited === 'boolean' ? a.invited : baseAgents[id].invited,
          status: AGENT_STATUSES.includes(a.status) ? a.status : baseAgents[id].status,
          task: a.task != null ? cleanStr(a.task, 120) : baseAgents[id].task,
          staged: Math.max(0, Math.floor(Number(a.staged) || 0)),
          applied: Math.max(0, Math.floor(Number(a.applied) || 0)),
          blocked: Math.max(0, Math.floor(Number(a.blocked) || 0)),
          skipped: Math.max(0, Math.floor(Number(a.skipped) || 0)),
          updatedAt: Number(a.updatedAt) || 0
        });
      }
    }
    const phase = PHASES.includes(src.phase) ? src.phase : 'plan';
    const maxPasses = Math.max(1, Math.min(3, Math.floor(Number(src.maxPasses) || 2)));
    const pass = Math.max(1, Math.min(maxPasses, Math.floor(Number(src.pass) || 1)));
    return {
      schema: SCHEMA,
      runId: cleanStr(src.runId || ('run_' + now.toString(36)), 64),
      goal: cleanStr(src.goal || '', 240),
      phase,
      activeStage: ['plan', 'prep', 'place', 'polish', 'critique'].includes(src.activeStage)
        ? src.activeStage
        : (phase === 'patch' ? 'place' : (phase === 'review' || phase === 'done' ? 'critique' : phase)),
      pass,
      maxPasses,
      invitedAgents: invited,
      checkpointRev: Number.isFinite(Number(src.checkpointRev)) ? Math.max(0, Math.floor(Number(src.checkpointRev))) : 0,
      ackSummary: {
        staged: Math.max(0, Math.floor(Number(src.ackSummary && src.ackSummary.staged) || 0)),
        applied: Math.max(0, Math.floor(Number(src.ackSummary && src.ackSummary.applied) || 0)),
        blocked: Math.max(0, Math.floor(Number(src.ackSummary && src.ackSummary.blocked) || 0)),
        skipped: Math.max(0, Math.floor(Number(src.ackSummary && src.ackSummary.skipped) || 0))
      },
      agents: baseAgents,
      critiques: Array.isArray(src.critiques)
        ? src.critiques.map((c) => normalizeCritique(c)).filter(Boolean).slice(0, MAX_CRITIQUES)
        : [],
      watchMeta: sanitizeWatchMeta(src.watchMeta),
      createdAt: Number(src.createdAt) || now,
      updatedAt: Number(src.updatedAt) || now
    };
  }

  function normalizeAck(raw, opts) {
    if (!raw || typeof raw !== 'object') return { ok: false, error: 'Invalid ACK body' };
    const viewerOnly = !!(opts && opts.viewerOnly);
    const agent = viewerOnly ? 'BROWSER' : String(raw.agent || '').toUpperCase().trim();
    if (!AGENT_IDS.includes(agent) && agent !== 'HUMAN' && agent !== 'BROWSER') {
      return { ok: false, error: 'Invalid agent on ACK' };
    }
    const kind = ACK_KINDS.includes(raw.ackKind) ? raw.ackKind : (raw.blocked ? 'blocked_ack' : (raw.applied ? 'applied_ack' : 'staged_ack'));
    const clampCnt = (v, fallback) => {
      const n = Math.max(0, Math.floor(Number(v != null ? v : fallback) || 0));
      return viewerOnly ? Math.min(1, n) : Math.min(1000, n);
    };
    return {
      ok: true,
      ack: {
        runId: cleanStr(raw.runId || '', 64),
        taskId: cleanStr(raw.taskId || '', 64),
        agent,
        op: cleanStr(raw.op || '', 48),
        ackKind: kind,
        applied: clampCnt(raw.applied, kind === 'applied_ack' ? 1 : 0),
        staged: clampCnt(raw.staged, kind === 'staged_ack' ? 1 : 0),
        blocked: clampCnt(raw.blocked, kind === 'blocked_ack' ? 1 : 0),
        skipped: clampCnt(raw.skipped, 0),
        reason: cleanStr(raw.reason || '', 120),
        localRev: Number.isFinite(Number(raw.localRev)) ? Math.max(0, Math.floor(Number(raw.localRev))) : 0,
        ts: Number(raw.ts) > 0 ? Number(raw.ts) : Date.now()
      }
    };
  }

  function applyAckToRun(runState, ack) {
    if (!runState || !ack) return runState;
    if (ack.runId && runState.runId && ack.runId !== runState.runId) {
      return runState;
    }
    runState.ackSummary.staged += ack.staged;
    runState.ackSummary.applied += ack.applied;
    runState.ackSummary.blocked += ack.blocked;
    runState.ackSummary.skipped += ack.skipped;
    const slot = runState.agents[ack.agent];
    if (slot) {
      slot.invited = true;
      slot.staged += ack.staged;
      slot.applied += ack.applied;
      slot.blocked += ack.blocked;
      slot.skipped += ack.skipped;
      slot.updatedAt = ack.ts || Date.now();
      if (ack.blocked > 0 && ack.applied === 0 && ack.staged === 0) {
        slot.status = 'blocked';
        slot.task = ack.reason || 'Held by lock';
      } else if (ack.applied > 0) {
        slot.status = 'done';
        slot.task = 'Applied ' + slot.applied + (slot.blocked ? (' · ' + slot.blocked + ' held') : '');
      } else if (ack.staged > 0 && slot.status !== 'done' && slot.status !== 'blocked') {
        slot.status = 'queued';
        slot.task = 'Staged ' + slot.staged + ' for review';
      }
    }
    runState.updatedAt = Date.now();
    return runState;
  }

  function normalizeWatchPayload(raw, waveId) {
    if (!raw || typeof raw !== 'object') return { ok: false, error: 'Invalid watch payload' };
    const sheetDataUrl = raw.sheetDataUrl ? String(raw.sheetDataUrl) : '';
    if (sheetDataUrl) {
      const m = /^data:image\/(webp|jpeg);base64,([A-Za-z0-9+/=]+)$/.exec(sheetDataUrl);
      if (!m) {
        return { ok: false, error: 'sheetDataUrl must be base64 webp or jpeg (no PNG bloat)' };
      }
      if (m[2].length % 4 !== 0) {
        return { ok: false, error: 'sheetDataUrl base64 length invalid' };
      }
      if (utf8Bytes(sheetDataUrl) > MAX_WATCH_DATA_URL_BYTES) {
        return { ok: false, error: 'sheetDataUrl exceeds 160 KB cap' };
      }
      const head = decodeBase64Prefix(m[2], 12);
      if (!head || head.length < 3) {
        return { ok: false, error: 'sheetDataUrl image header truncated' };
      }
      if (m[1] === 'webp') {
        const isRiff = head.length >= 12 && head[0] === 0x52 && head[1] === 0x49 && head[2] === 0x46 && head[3] === 0x46 && head[8] === 0x57 && head[9] === 0x45 && head[10] === 0x42 && head[11] === 0x50;
        const isMinimalRiff = head.length >= 4 && head[0] === 0x52 && head[1] === 0x49 && head[2] === 0x46 && head[3] === 0x46;
        if (!isRiff && !(head.length < 12 && isMinimalRiff)) {
          return { ok: false, error: 'sheetDataUrl WebP magic bytes invalid' };
        }
      } else {
        if (!(head[0] === 0xff && head[1] === 0xd8 && head[2] === 0xff)) {
          return { ok: false, error: 'sheetDataUrl JPEG magic bytes invalid' };
        }
      }
    }
    const metricsRaw = (raw.metrics && typeof raw.metrics === 'object' && !Array.isArray(raw.metrics)) ? raw.metrics : {};
    const metricsJson = JSON.stringify(metricsRaw);
    if (utf8Bytes(metricsJson) > MAX_TELEMETRY_BYTES) {
      return { ok: false, error: 'Watch telemetry exceeds 4 KB cap' };
    }
    const times = Array.isArray(raw.times)
      ? raw.times.slice(0, MAX_WATCH_FRAMES).map((n) => Math.max(0, Math.round(Number(n) * 1000) / 1000)).filter((n) => Number.isFinite(n))
      : [];
    const now = Date.now();
    return {
      ok: true,
      artifact: {
        schema: SCHEMA,
        waveId: cleanStr(waveId || raw.waveId || 'latest', 64),
        runId: cleanStr(raw.runId || '', 64),
        pass: Math.max(1, Math.min(3, Math.floor(Number(raw.pass) || 1))),
        cols: Math.max(1, Math.min(6, Math.floor(Number(raw.cols) || 4))),
        rows: Math.max(1, Math.min(4, Math.floor(Number(raw.rows) || 3))),
        times,
        metrics: metricsRaw,
        sheetDataUrl,
        sheetBytes: sheetDataUrl.length,
        ts: now,
        expiresAt: now + WATCH_TTL_MS
      }
    };
  }

  function normalizeCritique(raw, domainRevMap) {
    if (!raw || typeof raw !== 'object') return null;
    const owner = String(raw.agentOwner || raw.owner || 'S09').toUpperCase().trim();
    const validOwner = AGENT_IDS.includes(owner) ? owner : 'S12';
    const domain = (CO && CO.AGENT_BY_ID && CO.AGENT_BY_ID[validOwner]) ? CO.AGENT_BY_ID[validOwner].domain : 'qa';
    const severity = SEVERITIES.includes(raw.severity) ? raw.severity : 'warn';
    const status = ['open', 'fixed', 'dismissed', 'stale'].includes(raw.status) ? raw.status : 'open';
    const expected = raw.expectedDomainRev != null && Number.isFinite(Number(raw.expectedDomainRev))
      ? Math.max(0, Math.floor(Number(raw.expectedDomainRev)))
      : (domainRevMap && Number.isFinite(Number(domainRevMap[domain])) ? Math.max(0, Math.floor(Number(domainRevMap[domain]))) : 0);
    const findingId = cleanStr(raw.findingId || raw.id || ('f_' + Math.random().toString(36).slice(2, 8)), 64);
    let suggestedOp = (raw.suggestedOp && typeof raw.suggestedOp === 'object' && !Array.isArray(raw.suggestedOp))
      ? raw.suggestedOp
      : null;
    if (suggestedOp && utf8Bytes(JSON.stringify(suggestedOp)) > 2048) {
      suggestedOp = null;
    }
    return {
      findingId,
      runId: cleanStr(raw.runId || '', 64),
      pass: Math.max(1, Math.min(3, Math.floor(Number(raw.pass) || 1))),
      severity,
      rule: cleanStr(raw.rule || '', 48),
      time: Number.isFinite(Number(raw.time)) ? Math.max(0, Math.round(Number(raw.time) * 100) / 100) : 0,
      agentOwner: validOwner,
      domain,
      message: cleanStr(raw.message || 'Check frame', 200),
      evidenceSlot: Number.isInteger(raw.evidenceSlot) ? raw.evidenceSlot : -1,
      expectedDomainRev: expected,
      suggestedOp,
      status,
      ts: Number(raw.ts) > 0 ? Number(raw.ts) : Date.now()
    };
  }

  function applyCritiqueAction(critique, action, currentDomainRev) {
    if (!critique) return { ok: false, reason: 'missing' };
    if (action === 'dismiss') {
      critique.status = 'dismissed';
      return { ok: true, critique };
    }
    if (action === 'apply') {
      if (Number.isFinite(Number(currentDomainRev)) && critique.expectedDomainRev !== Math.floor(Number(currentDomainRev))) {
        critique.status = 'stale';
        return { ok: false, status: 409, reason: 'stale_domain_revision', critique };
      }
      critique.status = 'fixed';
      return { ok: true, critique };
    }
    return { ok: false, reason: 'invalid_action' };
  }

  function planWatchTimes(opts) {
    const dur = Math.max(0.4, Number(opts && opts.duration) || 10);
    const maxFrames = Math.max(4, Math.min(MAX_WATCH_FRAMES, Math.floor(Number(opts && opts.maxFrames) || 12)));
    const anchors = [];
    const pushT = (v) => {
      const n = Number(v);
      if (Number.isFinite(n) && n >= 0 && n <= dur) anchors.push(Math.round(Math.min(dur - 0.04, Math.max(0.02, n)) * 1000) / 1000);
    };
    pushT(0.1);
    const cuts = Array.isArray(opts && opts.cuts) ? opts.cuts : [];
    cuts.forEach((c) => { pushT(c.start); pushT(c.end); });
    const clips = Array.isArray(opts && opts.clips) ? opts.clips : [];
    clips.forEach((c) => pushT(c.startTime != null ? c.startTime : c.t));
    const groups = Array.isArray(opts && opts.groups) ? opts.groups : [];
    groups.forEach((g) => pushT(g.start != null ? g.start : g.t));
    pushT(dur * 0.5);
    pushT(Math.max(0.1, dur - 0.12));

    anchors.sort((a, b) => a - b);
    const dedup = [];
    for (const t of anchors) {
      if (!dedup.length || Math.abs(t - dedup[dedup.length - 1]) >= 0.25) dedup.push(t);
    }
    if (dedup.length < maxFrames) {
      for (let i = 0; i < maxFrames && dedup.length < maxFrames; i++) {
        const t = Math.round(((i + 0.5) / maxFrames) * Math.max(0.2, dur - 0.06) * 1000) / 1000;
        if (!dedup.some((x) => Math.abs(x - t) < 0.22)) dedup.push(t);
      }
      dedup.sort((a, b) => a - b);
    }
    if (dedup.length <= maxFrames) return dedup;
    const picked = [];
    for (let i = 0; i < maxFrames; i++) {
      const idx = Math.round((i / (maxFrames - 1)) * (dedup.length - 1));
      picked.push(dedup[idx]);
    }
    return picked;
  }

  /**
   * Evaluates Gemini's 5 cheap zero-cost deterministic Watch signals into
   * crisp structured Vera (S12) Critique cards.
   */
  function evaluateWatchSignals(metrics, domainRevMap) {
    const m = (metrics && typeof metrics === 'object') ? metrics : {};
    const out = [];
    if (Number(m.maxTimingDriftMs) > 60) {
      out.push(normalizeCritique({
        severity: 'warn',
        rule: 'TIMING_DRIFT',
        time: Number(m.worstDriftTime) || 0,
        agentOwner: 'S09',
        message: 'SFX onset drifts ' + Math.round(Number(m.maxTimingDriftMs)) + ' ms off its target anchor.'
      }, domainRevMap));
    }
    if (Array.isArray(m.blackFlashTimes) && m.blackFlashTimes.length) {
      out.push(normalizeCritique({
        severity: 'blocker',
        rule: 'BLACK_FLASH',
        time: Number(m.blackFlashTimes[0]) || 0,
        agentOwner: 'S07',
        message: 'Detected ' + m.blackFlashTimes.length + ' dark flash frame(s) (mean luma < 8).'
      }, domainRevMap));
    }
    if (m.captionContrastRatio != null && Number(m.captionContrastRatio) > 0 && Number(m.captionContrastRatio) < 4.5) {
      out.push(normalizeCritique({
        severity: 'warn',
        rule: 'LOW_CAPTION_CONTRAST',
        time: Number(m.captionSampleTime) || 0,
        agentOwner: 'S03',
        message: 'Caption contrast ' + Number(m.captionContrastRatio).toFixed(1) + ':1 is below 4.5:1 — tighten shadow or plate.'
      }, domainRevMap));
    }
    if (m.safeZoneOk === false) {
      out.push(normalizeCritique({
        severity: 'warn',
        rule: 'SAFE_ZONE',
        time: Number(m.captionSampleTime) || 0,
        agentOwner: 'S03',
        message: 'Caption or overlay crosses the vertical platform safe-zone margin.'
      }, domainRevMap));
    }
    if (Number(m.sfxPileupCount) > 0) {
      out.push(normalizeCritique({
        severity: 'polish',
        rule: 'SFX_PILEUP',
        time: Number(m.sfxPileupTime) || 0,
        agentOwner: 'S09',
        message: 'More than 2 SFX cues land inside 400 ms — trim or spread hits.'
      }, domainRevMap));
    }
    if (Number(m.shortFadeCount) > 0) {
      out.push(normalizeCritique({
        severity: 'polish',
        rule: 'ABRUPT_TAIL',
        time: Number(m.shortFadeTime) || 0,
        agentOwner: 'S09',
        message: m.shortFadeCount + ' cue(s) have fade-out under 15 ms (risk of tail click).'
      }, domainRevMap));
    }
    if (Number(m.maxCutLumaJump) > 0.25) {
      out.push(normalizeCritique({
        severity: 'polish',
        rule: 'CUT_LUMA_JUMP',
        time: Number(m.worstCutJumpTime) || 0,
        agentOwner: 'S08',
        message: 'Cut exposure jumps ' + Math.round(Number(m.maxCutLumaJump) * 100) + '% — balance color grade.'
      }, domainRevMap));
    }
    return out.filter(Boolean);
  }

  return {
    SCHEMA,
    PHASES,
    AGENT_STATUSES,
    ACK_KINDS,
    SEVERITIES,
    MAX_WATCH_DATA_URL_BYTES,
    MAX_TELEMETRY_BYTES,
    MAX_WATCH_FRAMES,
    MAX_CRITIQUES,
    WATCH_TTL_MS,
    createEmptyAgentStates,
    createRunState,
    normalizeAck,
    applyAckToRun,
    normalizeWatchPayload,
    sanitizeWatchMeta,
    utf8Bytes,
    normalizeCritique,
    applyCritiqueAction,
    planWatchTimes,
    evaluateWatchSignals
  };
});