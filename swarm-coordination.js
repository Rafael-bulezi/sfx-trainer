/**
 * SOUNDFIT 12-Agent Swarm Coordination Core (soundfit-swarm-coord/v1)
 * Pure UMD module (zero deps) shared by:
 *   - Browser (swarm-overlay.js / index.html)
 *   - Local SSE relay (server/swarm-relay.js)
 *   - Cloudflare Durable Object (server/project-room.js)
 *   - Real external coordinator CLI (server/swarm-coordinator.js)
 *
 * Guarantees:
 *   - Hierarchical lease conflict checks (domain-wide vs clip-level)
 *   - Global topology barrier (S11 segment splits/trims never break timestamps
 *     underneath S03/S04/S05/S06/S09)
 *   - Per-domain monotonic revisions (parallel disjoint waves avoid 409 storms)
 *   - Read-only QA Critic (S12 never blocks writers)
 *   - DAG cycle validation & wave planner
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.SFX_SWARM_COORD = factory();
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  const SCHEMA = 'soundfit-swarm-coord/v1';

  const STAGE_ORDER = ['plan', 'prep', 'place', 'polish', 'critique'];
  const STAGES = [
    { id: 'plan',     label: 'Plan',     order: 1, hint: 'Scope brief & pick crew' },
    { id: 'prep',     label: 'Cut & Time', order: 2, hint: 'Lock cuts & word timings' },
    { id: 'place',    label: 'Build',    order: 3, hint: 'Type, rig, design & SFX' },
    { id: 'polish',   label: 'Polish',   order: 4, hint: 'Blend, color & voice' },
    { id: 'critique', label: 'Critique', order: 5, hint: 'Watch frames & QA gate' }
  ];
  const STAGE_BY_ID = Object.create(null);
  STAGES.forEach((s) => { STAGE_BY_ID[s.id] = s; });

  const ROSTER = [
    { id: 'S01', name: 'Mila',   shortRole: 'Director',       stage: 'plan',     domain: 'director',    color: '#F59E0B', ink: '#1f1200', module: null,     role: 'Plans brief, picks crew & wave order' },
    { id: 'S02', name: 'Theo',   shortRole: 'Transcript',     stage: 'prep',     domain: 'transcript',  color: '#38BDF8', ink: '#041d2e', module: null,     role: 'Word timings & speech rhythm' },
    { id: 'S03', name: 'Nico',   shortRole: 'Typographer',    stage: 'place',    domain: 'captions',    color: '#84CC16', ink: '#102400', module: null,     role: 'Captions & kinetic typography' },
    { id: 'S04', name: 'Juno',   shortRole: 'Camera Rig',     stage: 'place',    domain: 'camera',      color: '#A855F7', ink: '#1e0638', module: 'rig',    role: 'Angles & camera keyframes' },
    { id: 'S05', name: 'Kael',   shortRole: 'Motion',         stage: 'place',    domain: 'motion',      color: '#06B6D4', ink: '#002129', module: 'motion', role: 'T1-T7 curves, pan & speed' },
    { id: 'S06', name: 'Sophie', shortRole: 'Designer',       stage: 'place',    domain: 'props',       color: '#FBBF24', ink: '#261700', module: null,     role: 'Props, cards & visual inserts' },
    { id: 'S07', name: 'Iris',   shortRole: 'Compositor',     stage: 'polish',   domain: 'compositing', color: '#EC4899', ink: '#2d061b', module: 'scopes', role: 'Masks, blend & transitions' },
    { id: 'S08', name: 'Dante',  shortRole: 'Colorist',       stage: 'polish',   domain: 'color',       color: '#E879F9', ink: '#2b0930', module: 'color',  role: 'LUTs, grade & exposure' },
    { id: 'S09', name: 'Star',   shortRole: 'Sound Designer', stage: 'place',    domain: 'sfx',         color: '#10B981', ink: '#002618', module: 'sfx',    role: 'SFX cues, beds & fades' },
    { id: 'S10', name: 'Bram',   shortRole: 'Voice DSP',      stage: 'polish',   domain: 'dsp',         color: '#F97316', ink: '#2c1000', module: 'audio',  role: 'EQ, denoise, reverb & LUFS' },
    { id: 'S11', name: 'Otto',   shortRole: 'Pacing Cuts',    stage: 'prep',     domain: 'topology',    color: '#14B8A6', ink: '#032622', module: null,     role: 'Cuts, trims & dead-air barrier' },
    { id: 'S12', name: 'Vera',   shortRole: 'Critic',         stage: 'critique', domain: 'qa',          color: '#EF4444', ink: '#2c0505', module: null,     role: 'Watches frames, audio & QA gate' }
  ];

  function stageForAgent(id) {
    const ag = AGENT_BY_ID[String(id || '').toUpperCase().trim()];
    return ag ? ag.stage : 'plan';
  }

  const VALID_AGENTS = new Set(ROSTER.map((r) => r.id).concat(['HUMAN']));
  const AGENT_BY_ID = Object.create(null);
  ROSTER.forEach((r) => { AGENT_BY_ID[r.id] = r; });

  const DOMAINS = ROSTER.map((r) => r.domain);
  const VALID_DOMAINS = new Set(DOMAINS);
  const READ_ONLY_DOMAINS = new Set(['qa']);
  const TOPOLOGY_DEPENDENT_DOMAINS = new Set(['transcript', 'captions', 'camera', 'motion', 'props', 'sfx']);

  const OP_DOMAIN = {
    set_workspace_modules: 'director',
    add_marker: 'director',
    sync_plan: 'director',
    bind_source: 'director',
    index_words: 'transcript',
    set_caption_style: 'captions',
    set_rig_angle: 'camera',
    camera_kf: 'camera',
    set_rig_curve: 'motion',
    set_transform: 'motion',
    set_speed: 'motion',
    set_speed_curve: 'motion',
    add_prop: 'props',
    set_compositing: 'compositing',
    set_transition: 'compositing',
    set_grade: 'color',
    set_lut: 'color',
    add_cue: 'sfx',
    move_cue: 'sfx',
    replace_cue: 'sfx',
    swap_cue: 'sfx',
    delete_cue: 'sfx',
    set_gain: 'sfx',
    set_fade: 'sfx',
    mute_cue: 'sfx',
    set_ducking: 'sfx',
    set_voice_fx: 'dsp',
    set_dsp: 'dsp',
    set_video_audio: 'dsp',
    split_video: 'topology',
    trim_video: 'topology',
    qa_check: 'qa',
    seek: 'qa'
  };

  const OP_MODULE = {
    set_rig_angle: 'rig',
    camera_kf: 'rig',
    set_rig_curve: 'motion',
    set_transform: 'motion',
    set_grade: 'color',
    set_lut: 'color',
    set_compositing: 'scopes',
    set_voice_fx: 'audio',
    set_dsp: 'audio',
    set_video_audio: 'audio',
    add_cue: 'sfx',
    move_cue: 'sfx',
    replace_cue: 'sfx',
    swap_cue: 'sfx'
  };

  const MUTATING_OP_SET = new Set([
    'add_cue', 'move_cue', 'delete_cue', 'set_gain', 'mute_cue',
    'replace_cue', 'swap_cue', 'set_fade', 'set_voice_fx', 'set_dsp',
    'set_grade', 'set_lut', 'set_transform', 'set_rig_angle', 'set_rig_curve',
    'camera_kf', 'set_speed', 'set_compositing', 'set_transition',
    'set_speed_curve', 'set_caption_style', 'set_ducking', 'add_marker',
    'split_video', 'trim_video', 'set_video_audio', 'sync_plan',
    'index_words', 'add_prop'
  ]);

  const DEFAULT_LEASE_TTL_MS = 15000;
  const MIN_LEASE_TTL_MS = 1000;
  const MAX_LEASE_TTL_MS = 60000;

  function clampTtl(raw) {
    const n = Number(raw);
    if (!Number.isFinite(n) || n <= 0) return DEFAULT_LEASE_TTL_MS;
    return Math.max(MIN_LEASE_TTL_MS, Math.min(MAX_LEASE_TTL_MS, Math.round(n)));
  }

  function normClipScope(clipId) {
    const s = String(clipId == null ? '' : clipId).trim();
    return (!s || s === '*') ? '*' : s.slice(0, 140);
  }

  function domainForOp(op, fallbackAgent) {
    const k = String(op || '').trim().toLowerCase();
    if (OP_DOMAIN[k]) return OP_DOMAIN[k];
    const ag = AGENT_BY_ID[String(fallbackAgent || '').toUpperCase()];
    return ag ? ag.domain : 'director';
  }

  function requiredModuleForOp(op) {
    const k = String(op || '').trim().toLowerCase();
    return OP_MODULE[k] || null;
  }

  function isMutatingOp(op) {
    return MUTATING_OP_SET.has(String(op || '').trim().toLowerCase());
  }

  function createEmptyDomainRev() {
    const out = {};
    for (const d of DOMAINS) out[d] = 0;
    return out;
  }

  /**
   * Hierarchical conflict predicate between an existing active lease and a
   * candidate request/op.
   * - QA read-only leases never conflict with writers.
   * - Topology barrier (S11) conflicts with all timestamp-dependent domains.
   * - Domain-wide ('*') conflicts with every clip-level lease in that domain.
   */
  function leasesConflict(existing, candidate) {
    if (!existing || !candidate) return false;
    if (existing.agent === candidate.agent) return false;
    if (READ_ONLY_DOMAINS.has(existing.domain) || READ_ONLY_DOMAINS.has(candidate.domain)) return false;

    const eTopo = existing.domain === 'topology';
    const cTopo = candidate.domain === 'topology';
    if (eTopo && TOPOLOGY_DEPENDENT_DOMAINS.has(candidate.domain)) return true;
    if (cTopo && TOPOLOGY_DEPENDENT_DOMAINS.has(existing.domain)) return true;
    if (eTopo && cTopo) return true;

    if (existing.domain !== candidate.domain) return false;
    const eScope = normClipScope(existing.clipId);
    const cScope = normClipScope(candidate.clipId);
    if (eScope === '*' || cScope === '*') return true;
    return eScope === cScope;
  }

  function purgeExpiredLeases(leaseList, now) {
    const t = Number.isFinite(Number(now)) ? Number(now) : Date.now();
    return (Array.isArray(leaseList) ? leaseList : []).filter((l) => l && l.expiresAt > t);
  }

  function findConflictingLease(leaseList, req, now) {
    const active = purgeExpiredLeases(leaseList, now);
    for (const l of active) {
      if (leasesConflict(l, req)) return l;
    }
    return null;
  }

  function createCoordState(initial) {
    const src = initial && typeof initial === 'object' ? initial : {};
    const domainRev = createEmptyDomainRev();
    if (src.domainRev && typeof src.domainRev === 'object') {
      for (const d of DOMAINS) {
        if (Number.isFinite(Number(src.domainRev[d]))) domainRev[d] = Math.max(0, Math.floor(Number(src.domainRev[d])));
      }
    }
    return {
      rev: Number.isFinite(Number(src.rev)) ? Math.max(0, Math.floor(Number(src.rev))) : 0,
      domainRev,
      leases: purgeExpiredLeases(src.leases, Date.now()),
      humanLocks: new Set(Array.isArray(src.humanLocks) ? src.humanLocks.map(String) : [])
    };
  }

  function acquireLease(coordState, req, now, authOpts) {
    const t = Number.isFinite(Number(now)) ? Number(now) : Date.now();
    coordState.leases = purgeExpiredLeases(coordState.leases, t);
    const agent = String(req && req.agent || '').toUpperCase().trim();
    const isOwner = !!(authOpts && authOpts.isOwner === true);
    const isPrivilegedHuman = agent === 'HUMAN' && isOwner;
    if (agent === 'HUMAN' && !isPrivilegedHuman) {
      return { ok: false, status: 403, reason: 'human_role_requires_owner' };
    }
    const domain = String(req && req.domain || '').toLowerCase().trim();
    if (!VALID_AGENTS.has(agent)) return { ok: false, status: 400, reason: 'invalid_agent' };
    if (!VALID_DOMAINS.has(domain)) return { ok: false, status: 400, reason: 'invalid_domain' };
    const clipId = normClipScope(req.clipId);
    const ttlMs = clampTtl(req.ttlMs);

    if (!isPrivilegedHuman && (coordState.humanLocks.has(clipId) || coordState.humanLocks.has('domain:' + domain))) {
      return { ok: false, status: 423, locked: true, reason: 'human_lock_active', domain, clipId };
    }

    const candidate = { agent, domain, clipId };
    if (!READ_ONLY_DOMAINS.has(domain)) {
      const conflict = findConflictingLease(coordState.leases, candidate, t);
      if (conflict) {
        return {
          ok: false,
          status: 409,
          conflict: true,
          reason: 'lease_conflict',
          holder: { agent: conflict.agent, domain: conflict.domain, clipId: conflict.clipId, expiresAt: conflict.expiresAt }
        };
      }
    }

    // Renew existing identical lease in-place
    const existingIdx = coordState.leases.findIndex((l) => l.agent === agent && l.domain === domain && normClipScope(l.clipId) === clipId);
    const lease = {
      agent,
      domain,
      clipId,
      readOnly: READ_ONLY_DOMAINS.has(domain),
      acquiredAt: existingIdx >= 0 ? coordState.leases[existingIdx].acquiredAt : t,
      expiresAt: t + ttlMs
    };
    if (existingIdx >= 0) coordState.leases[existingIdx] = lease;
    else coordState.leases.push(lease);

    return { ok: true, status: 200, lease, rev: coordState.rev, domainRev: Object.assign({}, coordState.domainRev) };
  }

  function releaseLease(coordState, req, authOpts) {
    const agent = String(req && req.agent || '').toUpperCase().trim();
    const isOwner = !!(authOpts && authOpts.isOwner === true);
    if (agent === 'HUMAN' && !isOwner) {
      return { ok: false, status: 403, reason: 'human_role_requires_owner', released: 0, remaining: coordState.leases.length };
    }
    const force = !!(req && req.force && isOwner) || (agent === 'HUMAN' && isOwner);
    const domain = req && req.domain ? String(req.domain).toLowerCase().trim() : '';
    const clipId = req && req.clipId != null ? normClipScope(req.clipId) : '';
    const before = coordState.leases.length;
    coordState.leases = coordState.leases.filter((l) => {
      if (domain && l.domain !== domain) return true;
      if (clipId && normClipScope(l.clipId) !== clipId) return true;
      if (force) return false;
      return l.agent !== agent;
    });
    return { ok: true, released: before - coordState.leases.length, remaining: coordState.leases.length };
  }

  function evaluateEventWrite(coordState, ev, opts, now, authOpts) {
    const t = Number.isFinite(Number(now)) ? Number(now) : Date.now();
    coordState.leases = purgeExpiredLeases(coordState.leases, t);
    const options = opts || {};
    const type = String(ev && ev.type || 'status').toLowerCase();
    const agent = String(ev && ev.agent || '').toUpperCase();
    const isOwner = authOpts && typeof authOpts.isOwner === 'boolean' ? authOpts.isOwner : false;
    const isPrivilegedHuman = agent === 'HUMAN' && isOwner;
    if (agent === 'HUMAN' && !isPrivilegedHuman && (type === 'lock' || type === 'unlock' || type === 'op')) {
      return { ok: false, status: 403, reason: 'human_role_requires_owner' };
    }
    const op = String(ev && ev.op || '').trim();
    const opKey = op.toLowerCase();
    const knownOpDomain = Object.prototype.hasOwnProperty.call(OP_DOMAIN, opKey) ? OP_DOMAIN[opKey] : '';
    const requestedDomain = String(ev && ev.domain || '').toLowerCase().trim();
    const domain = knownOpDomain || (VALID_DOMAINS.has(requestedDomain) ? requestedDomain : domainForOp(op, agent));
    const clipId = normClipScope(ev && ev.clipId);
    const mutating = type === 'op' && isMutatingOp(op);

    if (mutating && (READ_ONLY_DOMAINS.has(domain) || (requestedDomain && READ_ONLY_DOMAINS.has(requestedDomain) && !READ_ONLY_DOMAINS.has(knownOpDomain)))) {
      return { ok: false, status: 403, reason: 'read_only_domain_forbidden', domain };
    }

    // Handle explicit human lock / unlock events (owner role strictly required)
    if (type === 'lock' && isPrivilegedHuman) {
      const key = (ev.clipId && clipId !== '*') ? clipId : ('domain:' + domain);
      coordState.humanLocks.add(key);
      coordState.rev++;
      coordState.domainRev[domain] = (coordState.domainRev[domain] || 0) + 1;
      return { ok: true, domain, mutating: true, rev: coordState.rev, domainRev: coordState.domainRev[domain] };
    }
    if (type === 'unlock' && isPrivilegedHuman) {
      const key = (ev.clipId && clipId !== '*') ? clipId : ('domain:' + domain);
      coordState.humanLocks.delete(key);
      coordState.rev++;
      coordState.domainRev[domain] = (coordState.domainRev[domain] || 0) + 1;
      return { ok: true, domain, mutating: true, rev: coordState.rev, domainRev: coordState.domainRev[domain] };
    }

    if (mutating && !isPrivilegedHuman) {
      if (coordState.humanLocks.has(clipId) || coordState.humanLocks.has('domain:' + domain)) {
        return { ok: false, status: 423, locked: true, reason: 'human_lock_active', domain, clipId };
      }
      const conflict = findConflictingLease(coordState.leases, { agent, domain, clipId }, t);
      if (conflict) {
        return {
          ok: false,
          status: 409,
          conflict: true,
          reason: 'lease_conflict',
          domain,
          holder: { agent: conflict.agent, domain: conflict.domain, clipId: conflict.clipId, expiresAt: conflict.expiresAt }
        };
      }
      // Optimistic revision checks: prefer baseDomainRev for parallel waves
      if (options.baseDomainRev != null && Number.isFinite(Number(options.baseDomainRev))) {
        const expected = Math.floor(Number(options.baseDomainRev));
        const cur = coordState.domainRev[domain] || 0;
        if (expected !== cur) {
          return { ok: false, status: 409, conflict: true, reason: 'stale_domain_revision', domain, expectedRev: expected, currentDomainRev: cur, currentRev: coordState.rev };
        }
      } else if (options.baseRev != null && Number.isFinite(Number(options.baseRev))) {
        const expected = Math.floor(Number(options.baseRev));
        if (expected !== coordState.rev) {
          return { ok: false, status: 409, conflict: true, reason: 'stale_revision', domain, expectedRev: expected, currentRev: coordState.rev, currentDomainRev: coordState.domainRev[domain] || 0 };
        }
      }
    }

    if (mutating) {
      coordState.rev++;
      coordState.domainRev[domain] = (coordState.domainRev[domain] || 0) + 1;
    }
    return {
      ok: true,
      status: 200,
      domain,
      mutating,
      targetModule: requiredModuleForOp(op),
      rev: coordState.rev,
      domainRev: coordState.domainRev[domain] || 0
    };
  }

  /**
   * Validates task DAG and groups non-conflicting tasks into ordered waves.
   * Topology tasks (S11) automatically become a barrier wave before any
   * timestamp-dependent task, and QA tasks (S12) always run last.
   */
  function planWaves(tasks) {
    if (!Array.isArray(tasks) || !tasks.length) return { ok: true, waves: [] };
    const byId = new Map();
    const norm = [];
    for (let i = 0; i < tasks.length; i++) {
      const raw = tasks[i];
      if (!raw || typeof raw !== 'object') return { ok: false, error: 'Task at index ' + i + ' is not an object' };
      const id = String(raw.id || ('t' + (i + 1)));
      if (byId.has(id)) return { ok: false, error: 'Duplicate task id: ' + id };
      const agent = String(raw.agent || 'S01').toUpperCase();
      if (!VALID_AGENTS.has(agent)) return { ok: false, error: 'Invalid agent on task ' + id + ': ' + agent };
      const op = String(raw.op || '');
      const domain = VALID_DOMAINS.has(String(raw.domain || '').toLowerCase())
        ? String(raw.domain).toLowerCase()
        : domainForOp(op, agent);
      const t = {
        id,
        agent,
        op,
        domain,
        clipId: raw.clipId != null ? normClipScope(raw.clipId) : '*',
        anchor: raw.anchor || null,
        payload: raw.payload || {},
        status: raw.status || '',
        thought: raw.thought ? String(raw.thought).slice(0, 260) : '',
        deps: Array.isArray(raw.deps) ? raw.deps.map(String) : []
      };
      byId.set(id, t);
      norm.push(t);
    }
    for (const t of norm) {
      for (const d of t.deps) {
        if (!byId.has(d)) return { ok: false, error: 'Task ' + t.id + ' depends on missing task ' + d };
      }
    }

    // Add implicit barrier edges: topology -> dependent domains, all writers -> qa
    // Skip implicit edge when target is already a transitive ancestor of source (prevents cycle deadlock e.g. S11 -> S02).
    const dependsOn = (fromId, targetId, seen) => {
      if (fromId === targetId) return true;
      const vis = seen || new Set();
      if (vis.has(fromId)) return false;
      vis.add(fromId);
      const node = byId.get(fromId);
      if (!node) return false;
      for (const d of node.deps) {
        if (dependsOn(d, targetId, vis)) return true;
      }
      return false;
    };
    const topoIds = norm.filter((t) => t.domain === 'topology').map((t) => t.id);
    const writerIds = norm.filter((t) => !READ_ONLY_DOMAINS.has(t.domain)).map((t) => t.id);
    for (const t of norm) {
      if (TOPOLOGY_DEPENDENT_DOMAINS.has(t.domain)) {
        for (const tid of topoIds) {
          if (tid !== t.id && !t.deps.includes(tid) && !dependsOn(tid, t.id)) t.deps.push(tid);
        }
      }
      if (READ_ONLY_DOMAINS.has(t.domain)) {
        for (const wid of writerIds) {
          if (wid !== t.id && !t.deps.includes(wid) && !dependsOn(wid, t.id)) t.deps.push(wid);
        }
      }
    }

    const done = new Set();
    const waves = [];
    let guard = norm.length + 2;
    while (done.size < norm.length && guard-- > 0) {
      const ready = norm.filter((t) => !done.has(t.id) && t.deps.every((d) => done.has(d)));
      if (!ready.length) return { ok: false, error: 'Cycle detected in task DAG' };
      const wave = [];
      for (const t of ready) {
        const collides = wave.some((w) => leasesConflict(w, t));
        if (!collides) wave.push(t);
      }
      if (!wave.length) wave.push(ready[0]);
      waves.push(wave);
      for (const t of wave) done.add(t.id);
    }
    if (done.size < norm.length) return { ok: false, error: 'Could not schedule all tasks' };
    return { ok: true, waves };
  }

  return {
    SCHEMA,
    STAGE_ORDER,
    STAGES,
    STAGE_BY_ID,
    ROSTER,
    VALID_AGENTS,
    AGENT_BY_ID,
    DOMAINS,
    VALID_DOMAINS,
    READ_ONLY_DOMAINS,
    TOPOLOGY_DEPENDENT_DOMAINS,
    OP_DOMAIN,
    OP_MODULE,
    DEFAULT_LEASE_TTL_MS,
    MIN_LEASE_TTL_MS,
    MAX_LEASE_TTL_MS,
    clampTtl,
    normClipScope,
    stageForAgent,
    domainForOp,
    requiredModuleForOp,
    isMutatingOp,
    createEmptyDomainRev,
    leasesConflict,
    purgeExpiredLeases,
    findConflictingLease,
    createCoordState,
    acquireLease,
    releaseLease,
    evaluateEventWrite,
    planWaves
  };
});
