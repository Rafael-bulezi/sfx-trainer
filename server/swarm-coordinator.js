#!/usr/bin/env node
/**
 * Real External 12-Agent Swarm Coordinator CLI for SOUNDFIT.
 * Zero external dependencies — talks directly to either:
 *   - Local relay:      http://127.0.0.1:8792
 *   - Cloudflare live:  https://sfx-trainer-sync.bulezi-watch7q.workers.dev
 *
 * Reads a real DAG edit plan JSON, groups independent disjoint-domain tasks
 * into parallel waves (with S11 topology barrier before downstream writers and
 * S12 QA Critic gate last), acquires hierarchical leases per agent, posts ops
 * with per-domain baseDomainRev, retries 409 conflicts with jitter, releases
 * leases in finally, and emits structured ACK/reject receipts.
 *
 * Usage:
 *   node server/swarm-coordinator.js --url http://127.0.0.1:8792 --room my-job --plan plan.json [--key TOKEN] [--out receipt.json]
 */
'use strict';

const fs = require('node:fs');
const path = require('node:path');
const CO = require(path.join(__dirname, '..', 'swarm-coordination.js'));

function parseArgs(argv) {
  const out = {};
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a.startsWith('--') && i + 1 < argv.length) {
      out[a.slice(2)] = argv[++i];
    }
  }
  return out;
}

async function reqJson(url, opts) {
  const res = await fetch(url, opts);
  let data = null;
  try { data = await res.json(); } catch (_) {}
  return { status: res.status, ok: res.ok, data };
}

function sleep(ms) {
  return new Promise((r) => setTimeout(r, ms));
}

async function runCoordinatorPlan(cfg) {
  const baseUrl = String(cfg.url || '').replace(/\/+$/, '');
  const room = String(cfg.room || 'default');
  const key = cfg.key ? String(cfg.key) : '';
  const source = String(cfg.source || 'swarm-cli');
  const maxRetries = Math.max(0, Math.min(6, Number(cfg.maxRetries != null ? cfg.maxRetries : 3)));
  const waveDelayMs = Math.max(0, Math.min(10000, Number(cfg.waveDelayMs != null ? cfg.waveDelayMs : 0)));
  const tasks = Array.isArray(cfg.tasks) ? cfg.tasks : [];

  const planned = CO.planWaves(tasks);
  if (!planned.ok) return { ok: false, error: planned.error };

  const headers = { 'Content-Type': 'application/json' };
  if (key) headers.Authorization = 'Bearer ' + key;

  const roomBase = baseUrl + '/api/room/' + encodeURIComponent(room);
  const receipts = [];
  let conflicts = 0;
  let rejected = 0;

  const stateRes = await reqJson(roomBase + '/state', { method: 'GET', headers });
  if (!stateRes.ok) {
    return { ok: false, error: 'Failed to read room state: HTTP ' + stateRes.status, detail: stateRes.data };
  }
  const domainRev = Object.assign(CO.createEmptyDomainRev(), stateRes.data && stateRes.data.domainRev);

  // Stage-gated Run tracking: invite only the specialists needed by this plan.
  const invitedAgents = Array.from(new Set(tasks.map((t) => String(t.agent || 'S01').toUpperCase())));
  const runId = String(cfg.runId || ('run_' + Date.now().toString(36)));
  const postRun = async (patch) => {
    try {
      await reqJson(roomBase + '/run', {
        method: 'POST',
        headers,
        body: JSON.stringify(Object.assign({ runId, invitedAgents, goal: cfg.goal || 'Swarm edit pass' }, patch))
      });
    } catch (_) {}
  };
  await postRun({
    reset: true,
    phase: 'plan',
    activeStage: 'plan',
    pass: Number(cfg.pass) || 1,
    maxPasses: Math.min(3, Math.max(1, Number(cfg.maxPasses) || 2)),
    checkpointRev: (stateRes.data && stateRes.data.rev) || 0
  });

  for (let wi = 0; wi < planned.waves.length; wi++) {
    const wave = planned.waves[wi];
    const stageCounts = {};
    wave.forEach((t) => {
      const st = CO.stageForAgent ? CO.stageForAgent(t.agent) : 'place';
      stageCounts[st] = (stageCounts[st] || 0) + 1;
    });
    const waveStage = Object.keys(stageCounts).sort((a, b) => stageCounts[b] - stageCounts[a])[0] || 'place';
    const agentUpdates = {};
    wave.forEach((t) => {
      agentUpdates[t.agent] = {
        invited: true,
        status: 'working',
        task: t.status || (t.op + ' [' + t.domain + ']'),
        updatedAt: Date.now()
      };
    });
    await postRun({ phase: waveStage, activeStage: waveStage, agents: agentUpdates });
    const waveResults = await Promise.all(wave.map(async (task) => {
      let attempt = 0;
      let leased = false;
      try {
        while (attempt <= maxRetries) {
          attempt++;
          if (!CO.READ_ONLY_DOMAINS.has(task.domain)) {
            const lRes = await reqJson(roomBase + '/lease', {
              method: 'POST',
              headers,
              body: JSON.stringify({ agent: task.agent, domain: task.domain, clipId: task.clipId, ttlMs: 15000 })
            });
            if (lRes.status === 423) {
              rejected++;
              return { id: task.id, wave: wi, agent: task.agent, op: task.op, ok: false, status: 423, reason: 'human_lock_active' };
            }
            if (!lRes.ok) {
              conflicts++;
              if (attempt > maxRetries) {
                rejected++;
                return { id: task.id, wave: wi, agent: task.agent, op: task.op, ok: false, status: lRes.status, reason: (lRes.data && lRes.data.reason) || 'lease_conflict' };
              }
              await sleep(30 + Math.floor(Math.random() * 50) * attempt);
              continue;
            }
            leased = true;
            if (lRes.data && lRes.data.domainRev) Object.assign(domainRev, lRes.data.domainRev);
          }

          const evBody = {
            agent: task.agent,
            source,
            type: task.op === 'qa_check' ? 'done' : 'op',
            op: task.op,
            domain: task.domain,
            clipId: task.clipId === '*' ? '' : task.clipId,
            anchor: task.anchor || null,
            payload: task.payload || {},
            status: task.status || (task.op + ' [' + task.domain + ']'),
            thought: task.thought || '',
            baseDomainRev: domainRev[task.domain] || 0
          };
          const eRes = await reqJson(roomBase + '/event', {
            method: 'POST',
            headers,
            body: JSON.stringify(evBody)
          });
          if (eRes.status === 423) {
            rejected++;
            return { id: task.id, wave: wi, agent: task.agent, op: task.op, ok: false, status: 423, reason: 'human_lock_active' };
          }
          if (eRes.status === 409) {
            conflicts++;
            if (eRes.data && Number.isFinite(Number(eRes.data.currentDomainRev))) {
              domainRev[task.domain] = Number(eRes.data.currentDomainRev);
            }
            if (attempt > maxRetries) {
              rejected++;
              return { id: task.id, wave: wi, agent: task.agent, op: task.op, ok: false, status: 409, reason: eRes.data && eRes.data.reason };
            }
            await sleep(25 + Math.floor(Math.random() * 45) * attempt);
            continue;
          }
          if (!eRes.ok) {
            rejected++;
            return { id: task.id, wave: wi, agent: task.agent, op: task.op, ok: false, status: eRes.status, reason: (eRes.data && eRes.data.error) || 'event_failed' };
          }
          if (eRes.data && Number.isFinite(Number(eRes.data.domainRev))) {
            domainRev[task.domain] = Number(eRes.data.domainRev);
          }
          return {
            id: task.id,
            wave: wi,
            agent: task.agent,
            op: task.op,
            domain: task.domain,
            ok: true,
            status: 200,
            attempts: attempt,
            rev: eRes.data && eRes.data.rev,
            domainRev: eRes.data && eRes.data.domainRev
          };
        }
      } finally {
        if (leased) {
          try {
            await reqJson(roomBase + '/release', {
              method: 'POST',
              headers,
              body: JSON.stringify({ agent: task.agent, domain: task.domain, clipId: task.clipId })
            });
          } catch (_) {}
        }
      }
      return { id: task.id, wave: wi, agent: task.agent, op: task.op, ok: false, status: 500, reason: 'unexpected' };
    }));
    receipts.push(...waveResults);
    const doneAgents = {};
    waveResults.forEach((r) => {
      doneAgents[r.agent] = {
        invited: true,
        status: r.ok ? 'done' : (r.status === 423 ? 'blocked' : 'error'),
        task: r.ok ? (r.op + ' · ok') : (r.reason || ('HTTP ' + r.status)),
        updatedAt: Date.now()
      };
    });
    await postRun({ agents: doneAgents });
    if (waveDelayMs > 0 && wi < planned.waves.length - 1) {
      await sleep(waveDelayMs);
    }
  }

  const finalState = await reqJson(roomBase + '/state', { method: 'GET', headers });
  await postRun({ phase: rejected === 0 ? 'review' : 'critique', activeStage: 'critique' });
  return {
    ok: rejected === 0,
    runId,
    room,
    invitedAgents,
    waveCount: planned.waves.length,
    accepted: receipts.filter((r) => r.ok).length,
    rejected,
    conflicts,
    finalRev: finalState.ok && finalState.data ? finalState.data.rev : null,
    domainRev: finalState.ok && finalState.data ? finalState.data.domainRev : domainRev,
    receipts
  };
}

if (require.main === module) {
  const args = parseArgs(process.argv.slice(2));
  if (!args.url || !args.plan) {
    console.error('Usage: node server/swarm-coordinator.js --url <baseUrl> --room <id> --plan <plan.json> [--key <token>] [--out <receipt.json>]');
    process.exit(1);
  }
  const rawPlan = JSON.parse(fs.readFileSync(args.plan, 'utf8'));
  const tasks = Array.isArray(rawPlan) ? rawPlan : (rawPlan.tasks || []);
  runCoordinatorPlan({
    url: args.url,
    room: args.room || rawPlan.room || 'default',
    key: args.key || process.env.SWARM_ROOM_KEY || '',
    source: args.source || 'swarm-cli',
    waveDelayMs: Number(args['wave-delay-ms']) || 0,
    tasks
  }).then((res) => {
    const outText = JSON.stringify(res, null, 2);
    if (args.out) fs.writeFileSync(args.out, outText + '\n');
    console.log(outText);
    process.exit(res.ok ? 0 : 1);
  }).catch((err) => {
    console.error(err);
    process.exit(1);
  });
}

module.exports = { runCoordinatorPlan };
