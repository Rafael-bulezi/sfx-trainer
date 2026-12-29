/**
 * SOUNDFIT Agent-First API (soundfit-agent-api/v1)
 * Pure UMD module (zero external deps, Node unit-testable + browser global).
 * Keeps browser agents (Antigravity, Gemini Tasks, Claude/MCP) fully capable
 * even when human drawers are collapsed.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.SFX_AGENT_API = factory();
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  const SCHEMA = 'soundfit-agent-api/v1';

  const DEFAULT_MUTATING_OPS = new Set([
    'add_cue', 'move_cue', 'delete_cue', 'set_gain', 'mute_cue',
    'replace_cue', 'swap_cue', 'set_fade', 'set_voice_fx',
    'set_grade', 'set_lut', 'set_transform', 'camera_kf', 'set_speed',
    'set_compositing', 'set_transition', 'set_speed_curve',
    'set_caption_style', 'set_ducking', 'add_marker',
    'split_video', 'set_video_audio', 'sync_plan'
  ]);

  function deepClone(v) {
    if (v == null) return v;
    try { return JSON.parse(JSON.stringify(v)); } catch (_) { return v; }
  }

  function createAgentApi() {
    let host = null;
    const undoStack = [];
    const redoStack = [];
    const MAX_BATCHES = 50;

    function getSwarm() {
      return (host && host.swarm) || (typeof globalThis !== 'undefined' && globalThis.SFX_SWARM) || null;
    }

    function getMutatingSet() {
      const sw = getSwarm();
      if (sw && sw.MUTATING_OPS instanceof Set) return sw.MUTATING_OPS;
      return DEFAULT_MUTATING_OPS;
    }

    function registerHost(nextHost) {
      host = nextHost || null;
      return api;
    }

    function requireHost() {
      if (!host) throw new Error('SFX_AGENT_API host is not registered');
      return host;
    }

    function getState() {
      const h = requireHost();
      const raw = typeof h.getState === 'function' ? h.getState() : {};
      return Object.assign({ schema: SCHEMA }, raw);
    }

    function setView(opts) {
      const h = requireHost();
      if (typeof h.setView !== 'function') {
        return { ok: false, error: 'setView not implemented by host' };
      }
      const next = h.setView(opts || {});
      return Object.assign({ ok: true, schema: SCHEMA }, next || {});
    }

    function loadPipeline(opts) {
      const h = requireHost();
      if (typeof h.loadPipeline !== 'function') {
        return { ok: false, error: 'loadPipeline not implemented by host' };
      }
      const res = h.loadPipeline(opts || {});
      return Object.assign({ ok: true, schema: SCHEMA }, res || {});
    }

    function runLint() {
      const h = requireHost();
      if (typeof h.runLint !== 'function') {
        return { ok: false, errors: 0, warnings: 0, items: [] };
      }
      const res = h.runLint();
      return Object.assign({ ok: true, schema: SCHEMA }, res || {});
    }

    function exportBundle() {
      const h = requireHost();
      if (typeof h.exportBundle !== 'function') {
        return { ok: false, error: 'exportBundle not implemented by host' };
      }
      const res = h.exportBundle();
      return Object.assign({
        ok: true,
        schema: SCHEMA,
        masterTarget: { targetLufs: -16.0, truePeakDbtp: -1.5 }
      }, res || {});
    }

    function isOpBlocked(opObj, respectLocks) {
      if (!opObj) return { blocked: false, reason: '' };
      const opName = String(opObj.op || '');
      if (host && typeof host.isProjectLocked === 'function' && host.isProjectLocked() && opName !== 'seek') {
        return { blocked: true, reason: 'project_qa_locked' };
      }
      if (respectLocks === false) return { blocked: false, reason: '' };
      if (opName === 'lock_clip' || opName === 'unlock_clip') return { blocked: false, reason: '' };
      if (opObj._trustedHuman === true && opObj.agent === 'HUMAN') return { blocked: false, reason: '' };
      const sw = getSwarm();
      const mutSet = getMutatingSet();
      const cid = String(opObj.clipId || (opObj.payload && opObj.payload.id) || '');
      const locksMap = (sw && typeof sw.getLocks === 'function') ? sw.getLocks() : null;
      if (opName === 'sync_plan' && locksMap && locksMap.size > 0) {
        return { blocked: true, reason: 'Human override lock active — sync_plan cannot overwrite locked clips' };
      }
      if (sw && typeof sw.shouldBlockOp === 'function') {
        const res = sw.shouldBlockOp({
          agent: opObj.agent === 'HUMAN' ? 'AGENT' : (opObj.agent || 'AGENT'),
          type: 'op',
          op: opName,
          clipId: cid,
          payload: opObj.payload || {}
        }, locksMap);
        if (res && res.blocked) return res;
      }
      if (cid && (mutSet.has(opName) || DEFAULT_MUTATING_OPS.has(opName))) {
        const locked = (host && typeof host.isClipLocked === 'function' && host.isClipLocked(cid)) ||
          (sw && typeof sw.isLocked === 'function' && sw.isLocked(cid));
        if (locked) return { blocked: true, reason: 'Human override lock on "' + cid + '"' };
      }
      return { blocked: false, reason: '' };
    }

    /**
     * Apply one or more structured operations as a single undoable batch.
     * Supports: add_cue, replace_cue, swap_cue, move_cue, delete_cue, set_gain,
     * set_fade, mute_cue, set_voice_fx, set_grade, set_lut, set_transform,
     * camera_kf, set_speed, set_video_audio, split_video, seek, lock_clip, unlock_clip.
     */
    function applyOps(ops, opts) {
      const h = requireHost();
      const list = Array.isArray(ops) ? ops : (ops ? [ops] : []);
      const options = opts || {};
      const respectLocks = options.respectLocks !== false;
      const agent = String(options.agent || 'ANTIGRAVITY').toUpperCase();
      const source = String(options.source || 'agent-api').toLowerCase();

      if (!list.length) {
        return { ok: true, schema: SCHEMA, applied: 0, blocked: 0, skipped: 0, results: [] };
      }

      const beforeSnap = typeof h.captureSnapshot === 'function' ? deepClone(h.captureSnapshot()) : null;
      const results = [];
      let applied = 0;
      let blocked = 0;
      let skipped = 0;

      const exec = () => {
        for (let i = 0; i < list.length; i++) {
          const rawOp = list[i];
          if (!rawOp || typeof rawOp !== 'object' || !rawOp.op) {
            skipped++;
            results.push({ index: i, ok: false, status: 'skipped', reason: 'invalid-op' });
            continue;
          }
          const opName = String(rawOp.op).trim();
          const payload = (rawOp.payload && typeof rawOp.payload === 'object') ? rawOp.payload : rawOp;
          const clipId = rawOp.clipId != null ? String(rawOp.clipId) : (payload.id != null ? String(payload.id) : '');
          const normAgentRaw = String(agent).toUpperCase();
          const norm = {
            agent: (rawOp.agent && String(rawOp.agent).toUpperCase() === 'HUMAN') ? 'AGENT' : String(rawOp.agent || normAgentRaw).toUpperCase(),
            _trustedHuman: !!(options.trustedHuman === true && normAgentRaw === 'HUMAN'),
            source: String(rawOp.source || source).toLowerCase(),
            op: opName,
            clipId,
            anchor: rawOp.anchor || null,
            payload
          };

          const lockCheck = isOpBlocked(norm, respectLocks);
          if (lockCheck.blocked) {
            blocked++;
            results.push({ index: i, op: opName, clipId, ok: false, status: 'blocked', reason: lockCheck.reason });
            continue;
          }

          if (typeof h.executeOp !== 'function') {
            skipped++;
            results.push({ index: i, op: opName, clipId, ok: false, status: 'skipped', reason: 'no-executeOp-handler' });
            continue;
          }

          try {
            const out = h.executeOp(norm);
            if (out && out.applied) {
              applied++;
              results.push({ index: i, op: opName, clipId, ok: true, status: 'applied', action: out.action || opName });
            } else {
              skipped++;
              results.push({ index: i, op: opName, clipId, ok: false, status: 'skipped', reason: (out && out.reason) || 'not-applied' });
            }
          } catch (err) {
            skipped++;
            results.push({ index: i, op: opName, clipId, ok: false, status: 'error', reason: err && err.message ? err.message : String(err) });
          }
        }
      };

      if (typeof h.withAgentGuard === 'function') h.withAgentGuard(exec);
      else exec();

      const afterSnap = (applied > 0 && typeof h.captureSnapshot === 'function') ? deepClone(h.captureSnapshot()) : null;
      if (applied > 0 && beforeSnap && afterSnap) {
        undoStack.push({ before: beforeSnap, after: afterSnap, agent, source, opsCount: applied, ts: Date.now() });
        if (undoStack.length > MAX_BATCHES) undoStack.shift();
        redoStack.length = 0;
        if (typeof h.recordBatchUndo === 'function') h.recordBatchUndo('agent-batch');
      }

      if (applied > 0 && typeof h.afterBatch === 'function') {
        h.afterBatch({ applied, blocked, skipped, agent, source });
      }

      return { ok: true, schema: SCHEMA, applied, blocked, skipped, results, undoDepth: undoStack.length };
    }

    function undoBatch() {
      const h = requireHost();
      const entry = undoStack.pop();
      if (!entry || typeof h.restoreSnapshot !== 'function') return { ok: false, reason: 'empty' };
      h.restoreSnapshot(deepClone(entry.before));
      redoStack.push(entry);
      if (typeof h.afterBatch === 'function') h.afterBatch({ applied: 1, undo: true });
      return { ok: true, undoDepth: undoStack.length, redoDepth: redoStack.length };
    }

    function redoBatch() {
      const h = requireHost();
      const entry = redoStack.pop();
      if (!entry || typeof h.restoreSnapshot !== 'function') return { ok: false, reason: 'empty' };
      h.restoreSnapshot(deepClone(entry.after));
      undoStack.push(entry);
      if (typeof h.afterBatch === 'function') h.afterBatch({ applied: 1, redo: true });
      return { ok: true, undoDepth: undoStack.length, redoDepth: redoStack.length };
    }

    function resetHistory() {
      undoStack.length = 0;
      redoStack.length = 0;
    }

    async function captureWatchSheet(opts) {
      const h = requireHost();
      if (typeof h.captureWatchSheet !== 'function') {
        return { ok: false, error: 'captureWatchSheet not implemented by host' };
      }
      const res = await h.captureWatchSheet(opts || {});
      return Object.assign({ schema: SCHEMA }, res || {});
    }

    function executeRawOp(opObj) {
      const h = requireHost();
      if (!opObj || typeof h.executeOp !== 'function') return { applied: false, reason: 'no-executeOp-handler' };
      const gate = isOpBlocked(opObj, true);
      if (gate.blocked) return { applied: false, blocked: true, reason: gate.reason };
      const opName = String(opObj.op || '');
      const trackUndo = opName !== 'seek' && opName !== 'lock_clip' && opName !== 'unlock_clip' && opName !== 'sync_plan';
      const beforeSnap = (trackUndo && typeof h.captureSnapshot === 'function') ? deepClone(h.captureSnapshot()) : null;
      let res;
      if (typeof h.withAgentGuard === 'function') h.withAgentGuard(() => { res = h.executeOp(opObj); });
      else res = h.executeOp(opObj);
      if (trackUndo && res && res.applied && beforeSnap && typeof h.captureSnapshot === 'function') {
        const afterSnap = deepClone(h.captureSnapshot());
        undoStack.push({ before: beforeSnap, after: afterSnap, agent: String(opObj.agent || 'SWARM'), source: String(opObj.source || 'live'), opsCount: 1, ts: Date.now() });
        if (undoStack.length > MAX_BATCHES) undoStack.shift();
        redoStack.length = 0;
        if (typeof h.recordBatchUndo === 'function') h.recordBatchUndo('agent-op');
      }
      return res || { applied: false, reason: 'empty-result' };
    }

    const api = {
      SCHEMA,
      MUTATING_OPS: DEFAULT_MUTATING_OPS,
      registerHost,
      getState,
      setView,
      loadPipeline,
      applyOps,
      executeRawOp,
      undoBatch,
      redoBatch,
      resetHistory,
      captureWatchSheet,
      runLint,
      exportBundle
    };

    return api;
  }

  return Object.assign({ createAgentApi }, createAgentApi());
});
