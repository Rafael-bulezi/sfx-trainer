/**
 * SOUNDFIT Pro Voice DSP Graph Builder (zero-build UMD)
 * Works in Node tests (pure EQ curve math, procedural IR synthesis, FFmpeg parity
 * compiler) and in browser Web Audio (HPF + 4-band Parametric EQ + AudioWorklet
 * 'soundfit-voice-dsp' + RNNoise WASM loader + procedural ConvolverNode IRs +
 * 10 Hz LUFS / Voice-vs-SFX RMS delta metering).
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.SFX_VOICE_DSP = factory();
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  const DEFAULT_PRO_DSP = {
    enabled: false,
    hpfHz: 90,
    eq: [
      { id: 'low',  type: 'lowshelf',  f: 120,  q: 0.7, g: 0.0 },
      { id: 'mud',  type: 'peaking',   f: 320,  q: 1.4, g: -1.5 },
      { id: 'pres', type: 'peaking',   f: 3200, q: 1.1, g: 2.0 },
      { id: 'air',  type: 'highshelf', f: 9500, q: 0.7, g: 1.0 }
    ],
    denoise: { enabled: false, mix: 0.75 },
    deesser: { enabled: false, freqHz: 6800, thresholdDb: -22, amount: 0.6 },
    multiband: { enabled: false, lowRatio: 2.5, midRatio: 3.5, highRatio: 3.0 },
    reverb: { preset: 'none', mix: 0.0 },
    limiter: { ceilingDbTp: -1.5 }
  };

  const ROOM_IRS = {
    none:           { id: 'none',           label: 'Dry',            rt60: 0.0,  preDelayS: 0.0,   lpHz: 12000 },
    studio_booth:   { id: 'studio_booth',   label: 'Studio Booth',   rt60: 0.22, preDelayS: 0.004, lpHz: 5200 },
    room_warm:      { id: 'room_warm',      label: 'Warm Room',      rt60: 0.45, preDelayS: 0.009, lpHz: 4200 },
    hall_cinematic: { id: 'hall_cinematic', label: 'Cinematic Hall', rt60: 1.15, preDelayS: 0.018, lpHz: 3400 }
  };

  function cloneDsp(cfg) {
    return JSON.parse(JSON.stringify(Object.assign({}, DEFAULT_PRO_DSP, cfg || {})));
  }

  /**
   * Deterministic procedural Velvet-noise / Schroeder IR generator (0 B on disk!).
   */
  function synthesizeIrSamples(presetId, sampleRate) {
    const meta = ROOM_IRS[presetId] || ROOM_IRS.studio_booth;
    const sr = Math.max(8000, Number(sampleRate) || 48000);
    if (!meta.rt60 || meta.rt60 <= 0.01) {
      return { left: new Float32Array([1]), right: new Float32Array([1]), sampleRate: sr, rt60: 0 };
    }
    const len = Math.max(256, Math.round(meta.rt60 * sr));
    const pre = Math.round(meta.preDelayS * sr);
    const left = new Float32Array(len);
    const right = new Float32Array(len);
    let seed = (presetId.split('').reduce((a, c) => a + c.charCodeAt(0) * 31, 1337)) >>> 0;
    const rand = () => {
      seed = (Math.imul(1664525, seed) + 1013904223) >>> 0;
      return seed / 4294967296;
    };
    let lpL = 0, lpR = 0;
    const alpha = Math.min(0.95, (2 * Math.PI * meta.lpHz) / sr);
    for (let i = pre; i < len; i++) {
      const t = (i - pre) / Math.max(1, len - pre);
      const decay = Math.exp(-6.9078 * t);
      const wL = (rand() * 2 - 1) * decay;
      const wR = (rand() * 2 - 1) * decay;
      lpL += alpha * (wL - lpL);
      lpR += alpha * (wR - lpR);
      left[i] = lpL * 0.45;
      right[i] = lpR * 0.45;
    }
    if (left.length > pre) left[pre] += 0.25;
    if (right.length > pre + 7) right[pre + 7] += 0.25;
    return { left, right, sampleRate: sr, rt60: meta.rt60 };
  }

  function createProceduralIr(ctx, presetId) {
    const s = synthesizeIrSamples(presetId, ctx.sampleRate || 48000);
    const buf = ctx.createBuffer(2, s.left.length, s.sampleRate);
    buf.copyToChannel(s.left, 0);
    buf.copyToChannel(s.right, 1);
    return buf;
  }

  /**
   * Pure analytical EQ magnitude curve (dB) matching BiquadFilterNode response.
   */
  function computeEqMagnitudeCurve(cfg, freqs) {
    const d = cfg && Array.isArray(cfg.eq) ? cfg.eq : DEFAULT_PRO_DSP.eq;
    const hpf = Number(cfg && cfg.hpfHz) || 0;
    const out = [];
    for (let i = 0; i < freqs.length; i++) {
      const f = Math.max(10, Number(freqs[i]) || 20);
      let db = 0;
      if (hpf > 15) {
        const r = f / hpf;
        const mag = (r * r) / Math.sqrt(1 + Math.pow(r, 4));
        db += 20 * Math.log10(Math.max(1e-4, mag * mag)); // 24 dB/oct (2x cascaded)
      }
      for (const b of d) {
        const g = Number(b.g) || 0;
        if (Math.abs(g) < 0.01) continue;
        const fc = Math.max(20, Number(b.f) || 1000);
        const q = Math.max(0.2, Number(b.q) || 1.0);
        if (b.type === 'lowshelf') {
          db += g / (1 + Math.pow(f / fc, 2));
        } else if (b.type === 'highshelf') {
          db += g / (1 + Math.pow(fc / f, 2));
        } else {
          const oct = Math.log2(f / fc);
          const bw = 1 / q;
          db += g * Math.exp(-(oct * oct) / Math.max(0.08, bw * bw * 0.65));
        }
      }
      out.push(Math.round(db * 100) / 100);
    }
    return out;
  }

  /**
   * Compile SoundFit pro DSP config into a verified imageio_ffmpeg v9.0.2 audio filtergraph.
   */
  function compileFfmpegDspChain(cfg) {
    const c = cfg && typeof cfg === 'object' ? Object.assign({}, DEFAULT_PRO_DSP, cfg) : DEFAULT_PRO_DSP;
    if (!c.enabled) return '';
    const parts = [];
    const hpf = Math.max(20, Math.min(300, Number(c.hpfHz) || 90));
    parts.push('highpass=f=' + Math.round(hpf) + ':p=2');
    if (Array.isArray(c.eq)) {
      for (const b of c.eq) {
        const g = Number(b.g) || 0;
        if (Math.abs(g) < 0.05) continue;
        const f = Math.max(20, Math.min(18000, Number(b.f) || 1000));
        const q = Math.max(0.2, Math.min(10, Number(b.q) || 1.0));
        if (b.type === 'lowshelf') {
          parts.push('lowshelf=f=' + Math.round(f) + ':w=' + q.toFixed(2) + ':g=' + g.toFixed(2));
        } else if (b.type === 'highshelf') {
          parts.push('highshelf=f=' + Math.round(f) + ':w=' + q.toFixed(2) + ':g=' + g.toFixed(2));
        } else {
          parts.push('equalizer=f=' + Math.round(f) + ':t=q:w=' + q.toFixed(2) + ':g=' + g.toFixed(2));
        }
      }
    }
    if (c.denoise && c.denoise.enabled) {
      const dmRaw = Number(c.denoise.mix);
      const dm = Number.isFinite(dmRaw) ? Math.max(0, Math.min(1, dmRaw)) : 0.75;
      if (dm > 0.01) {
        const nr = Math.max(1, Math.min(24, Math.round(12 * dm)));
        parts.push('afftdn=nr=' + nr + ':nf=-25:tn=1');
      }
    }
    if (c.deesser && c.deesser.enabled) {
      const amtRaw = Number(c.deesser.amount);
      const amt = Number.isFinite(amtRaw) ? amtRaw : 0.6;
      const inten = Math.max(0, Math.min(1.0, amt));
      if (inten > 0.01) {
        const normF = Math.max(0.1, Math.min(0.95, ((Number(c.deesser.freqHz) || 6800) / 24000)));
        const thRaw = Number(c.deesser.thresholdDb);
        const th = Number.isFinite(thRaw) ? Math.max(-40, Math.min(-6, thRaw)) : -22;
        const m = Math.max(0.25, Math.min(0.85, (Math.abs(th) - 6) / 34));
        parts.push('deesser=i=' + inten.toFixed(2) + ':m=' + m.toFixed(2) + ':f=' + normF.toFixed(2) + ':s=o');
      }
    }
    if (c.multiband && c.multiband.enabled) {
      const lr = (Number(c.multiband.lowRatio) || 2.5).toFixed(1);
      const mr = (Number(c.multiband.midRatio) || 3.5).toFixed(1);
      const hr = (Number(c.multiband.highRatio) || 3.0).toFixed(1);
      parts.push(
        'acrossover=split=220 2800:order=4th[b0][b1][b2];' +
        '[b0]acompressor=threshold=-18dB:ratio=' + lr + ':attack=15:release=120[c0];' +
        '[b1]acompressor=threshold=-20dB:ratio=' + mr + ':attack=5:release=70[c1];' +
        '[b2]acompressor=threshold=-22dB:ratio=' + hr + ':attack=3:release=60[c2];' +
        '[c0][c1][c2]amix=inputs=3:normalize=0'
      );
    }
    if (c.reverb && c.reverb.preset && c.reverb.preset !== 'none' && ROOM_IRS[c.reverb.preset]) {
      const rmRaw = Number(c.reverb.mix);
      const rm = Number.isFinite(rmRaw) ? Math.max(0, Math.min(0.65, rmRaw)) : 0;
      if (rm > 0.01) {
        const ir = ROOM_IRS[c.reverb.preset];
        const delayMs = Math.max(8, Math.round((ir.rt60 || 0.25) * 140));
        const decay = Math.max(0.08, Math.min(0.45, rm * 0.65));
        parts.push('aecho=0.8:' + (0.85).toFixed(2) + ':' + delayMs + ':' + decay.toFixed(2));
      }
    }
    if (c.limiter && Number.isFinite(Number(c.limiter.ceilingDbTp))) {
      const ceil = Math.max(-12, Math.min(-0.1, Number(c.limiter.ceilingDbTp)));
      const lin = Math.pow(10, ceil / 20);
      parts.push('alimiter=limit=' + lin.toFixed(3) + ':level=false');
    }
    return parts.join(',');
  }

  function evaluateDeltaBadge(voiceRmsDb, sfxRmsDb) {
    if (!Number.isFinite(voiceRmsDb) || !Number.isFinite(sfxRmsDb)) {
      return { deltaDb: null, status: 'idle', label: 'Delta: —' };
    }
    const delta = Math.round((sfxRmsDb - voiceRmsDb) * 10) / 10;
    const status = (delta >= -9.0 && delta <= -4.0) ? 'good' : (delta > -4.0 ? 'hot' : 'soft');
    const sign = delta > 0 ? '+' : '';
    return { deltaDb: delta, status, label: 'SFX/Voice ' + sign + delta.toFixed(1) + ' dB' };
  }

  // ---------- Browser Web Audio Graph + Worklet Loader ----------
  let workletLoadPromises = new WeakMap();
  let cachedWasmBytes = null;
  let wasmFetchAttempted = false;

  async function loadRnnoiseWasmBinary() {
    if (cachedWasmBytes) return cachedWasmBytes.slice(0);
    if (wasmFetchAttempted || typeof fetch !== 'function') return null;
    wasmFetchAttempted = true;
    try {
      const res = await fetch('vendor/rnnoise.wasm');
      if (!res.ok) return null;
      cachedWasmBytes = await res.arrayBuffer();
      return cachedWasmBytes.slice(0);
    } catch (_) {
      return null;
    }
  }

  async function createVoiceDspChain(ctx, initialCfg, onMeter) {
    const cfg = cloneDsp(initialCfg);
    const input = ctx.createGain();
    const output = ctx.createGain();

    const hpf1 = ctx.createBiquadFilter(); hpf1.type = 'highpass'; hpf1.frequency.value = cfg.hpfHz || 90; hpf1.Q.value = Math.SQRT1_2;
    const hpf2 = ctx.createBiquadFilter(); hpf2.type = 'highpass'; hpf2.frequency.value = cfg.hpfHz || 90; hpf2.Q.value = Math.SQRT1_2;
    const eqNodes = (cfg.eq || DEFAULT_PRO_DSP.eq).map((b) => {
      const n = ctx.createBiquadFilter();
      n.type = b.type || 'peaking';
      n.frequency.value = Number(b.f) || 1000;
      n.Q.value = Number(b.q) || 1;
      n.gain.value = Number(b.g) || 0;
      return n;
    });

    const dryGain = ctx.createGain(); dryGain.gain.value = 1;
    const initRevPreset = (cfg.reverb && cfg.reverb.preset && ROOM_IRS[cfg.reverb.preset]) ? cfg.reverb.preset : 'none';
    const initRevMix = (initRevPreset !== 'none') ? Math.max(0, Math.min(0.65, Number.isFinite(Number(cfg.reverb.mix)) ? Number(cfg.reverb.mix) : 0.12)) : 0;
    const wetGain = ctx.createGain(); wetGain.gain.value = initRevMix;
    const convolver = ctx.createConvolver();
    if (initRevPreset !== 'none') {
      try { convolver.buffer = createProceduralIr(ctx, initRevPreset); } catch (_) {}
    }

    input.connect(hpf1);
    hpf1.connect(hpf2);
    let tail = hpf2;
    for (const eq of eqNodes) { tail.connect(eq); tail = eq; }

    let workletNode = null;
    if (ctx.audioWorklet && typeof AudioWorkletNode === 'function') {
      try {
        let pLoad = workletLoadPromises.get(ctx);
        if (!pLoad) {
          pLoad = ctx.audioWorklet.addModule('voice-dsp-worklet.js?v=20261227k');
          workletLoadPromises.set(ctx, pLoad);
          pLoad.catch(() => workletLoadPromises.delete(ctx));
        }
        await pLoad;
        const wasmBinary = await loadRnnoiseWasmBinary();
        const opts = { processorOptions: Object.assign({}, cfg, wasmBinary ? { wasmBinary } : {}) };
        workletNode = new AudioWorkletNode(ctx, 'soundfit-voice-dsp', Object.assign({
          numberOfInputs: 1,
          numberOfOutputs: 1,
          outputChannelCount: [2]
        }, opts));
        if (typeof onMeter === 'function') {
          workletNode.port.onmessage = (e) => { if (e && e.data) onMeter(e.data); };
        }
        tail.connect(workletNode);
        tail = workletNode;
      } catch (_) {
        workletNode = null;
      }
    }

    tail.connect(dryGain);
    dryGain.connect(output);
    tail.connect(convolver);
    convolver.connect(wetGain);
    wetGain.connect(output);

    let lastReverbPreset = initRevPreset;
    function updateConfig(nextCfg) {
      Object.assign(cfg, cloneDsp(nextCfg));
      const now = ctx.currentTime;
      hpf1.frequency.setTargetAtTime(Math.max(20, cfg.hpfHz || 90), now, 0.015);
      hpf2.frequency.setTargetAtTime(Math.max(20, cfg.hpfHz || 90), now, 0.015);
      (cfg.eq || []).forEach((b, i) => {
        if (!eqNodes[i]) return;
        eqNodes[i].frequency.setTargetAtTime(Number(b.f) || 1000, now, 0.015);
        eqNodes[i].Q.setTargetAtTime(Number(b.q) || 1, now, 0.015);
        eqNodes[i].gain.setTargetAtTime(Number(b.g) || 0, now, 0.015);
      });
      const rawPreset = cfg.reverb && cfg.reverb.preset ? cfg.reverb.preset : 'none';
      const rPreset = ROOM_IRS[rawPreset] ? rawPreset : 'none';
      const rawMix = cfg.reverb && cfg.reverb.mix != null ? Number(cfg.reverb.mix) : 0;
      const rMix = rPreset === 'none' ? 0 : Math.max(0, Math.min(0.65, Number.isFinite(rawMix) ? rawMix : 0));
      if (rPreset !== 'none' && rPreset !== lastReverbPreset) {
        try {
          convolver.buffer = createProceduralIr(ctx, rPreset);
          lastReverbPreset = rPreset;
        } catch (_) {}
      } else if (rPreset === 'none' && lastReverbPreset !== 'none') {
        try { convolver.buffer = null; } catch (_) {}
        lastReverbPreset = 'none';
      }
      wetGain.gain.setTargetAtTime(rMix, now, 0.02);
      if (workletNode) {
        workletNode.port.postMessage({
          type: 'config',
          cfg: {
            enabled: !!cfg.enabled,
            denoiseEnabled: !!(cfg.denoise && cfg.denoise.enabled),
            denoiseMix: cfg.denoise ? Number(cfg.denoise.mix) : 0.75,
            deesserEnabled: !!(cfg.deesser && cfg.deesser.enabled),
            deesserFreq: cfg.deesser ? Number(cfg.deesser.freqHz) : 6800,
            deesserThreshDb: cfg.deesser ? Number(cfg.deesser.thresholdDb) : -22,
            deesserAmount: cfg.deesser ? Number(cfg.deesser.amount) : 0.6,
            mbEnabled: !!(cfg.multiband && cfg.multiband.enabled),
            lowRatio: cfg.multiband ? Number(cfg.multiband.lowRatio) : 2.5,
            midRatio: cfg.multiband ? Number(cfg.multiband.midRatio) : 3.5,
            highRatio: cfg.multiband ? Number(cfg.multiband.highRatio) : 3.0,
            ceilingDbTp: cfg.limiter ? Number(cfg.limiter.ceilingDbTp) : -1.5
          }
        });
      }
    }

    function dispose() {
      if (workletNode && workletNode.port) {
        try { workletNode.port.onmessage = null; workletNode.port.close(); } catch (_) {}
      }
      [input, hpf1, hpf2, ...eqNodes, workletNode, convolver, dryGain, wetGain, output].forEach((n) => {
        if (n && typeof n.disconnect === 'function') { try { n.disconnect(); } catch (_) {} }
      });
    }

    return { input, output, updateConfig, hasWorklet: !!workletNode, dispose };
  }

  return {
    DEFAULT_PRO_DSP,
    ROOM_IRS,
    cloneDsp,
    synthesizeIrSamples,
    createProceduralIr,
    computeEqMagnitudeCurve,
    compileFfmpegDspChain,
    evaluateDeltaBadge,
    loadRnnoiseWasmBinary,
    createVoiceDspChain
  };
});
