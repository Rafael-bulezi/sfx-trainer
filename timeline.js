/**
 * SOUNDFIT SFX Timeline Module (Cinematic Target)
 * Marker: SFXTIME-3c8c
 * Dual-theme cinematic audio timeline with 3 stacked tracks, lane headers, level meters,
 * edge trimming grips, clip popover actions, full-height playhead, and responsive density.
 */

(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.SFX_TIMELINE = root.sfxTimeline = factory();
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  const STORAGE_KEY = 'sfx-trainer-timeline';

  // 3-Track starter arrangement matching docs/refs/timeline-cinematic-reference.png
  const STARTER_CLIPS = [
    // Track 0: Green
    { id: 'swoosh-quick.wav', startTime: 0.2, track: 0 },
    { id: 'bubble-pop.wav', startTime: 2.3, track: 0 },
    { id: 'hf-pop.wav', startTime: 4.8, track: 0 },
    // Track 1: Teal
    { id: 'hf-whoosh.wav', startTime: 1.6, track: 1 },
    { id: 'own-click-crisp.wav', startTime: 3.4, track: 1 },
    // Track 2: Violet
    { id: 'own-swoosh-fast.wav', startTime: 3.0, track: 2 }
  ];

  const TRACK_CONFIG = [
    { id: 0, label: '1', name: 'SFX A', colorDark: '#6EEB1A', colorLight: '#368700', bgDark: 'rgba(34,76,46,0.9)', bgLight: 'rgba(88,204,2,0.18)', borderDark: '#58CC02', borderLight: '#3E9B00', volume: 0.85, muted: false, visible: true },
    { id: 1, label: '2', name: 'SFX B', colorDark: '#38BDF8', colorLight: '#0A72A3', bgDark: 'rgba(24,58,86,0.9)', bgLight: 'rgba(28,176,246,0.18)', borderDark: '#1CB0F6', borderLight: '#0E86BE', volume: 0.80, muted: false, visible: true },
    { id: 2, label: '3', name: 'SFX C', colorDark: '#D896FF', colorLight: '#772CE8', bgDark: 'rgba(62,36,92,0.9)', bgLight: 'rgba(206,130,255,0.18)', borderDark: '#CE82FF', borderLight: '#8A3FFC', volume: 0.75, muted: false, visible: true }
  ];

  // Pure WAV parser for Node / offline tests
  function parseWavPCM(buffer) {
    if (!buffer || buffer.length < 44) return null;
    let pos = 12;
    let dataPos = -1;
    let dataLen = 0;
    let channels = 1;
    let sampleRate = 44100;
    let bitsPerSample = 16;

    while (pos < buffer.length - 8) {
      const chunkId = buffer.toString ? buffer.toString('ascii', pos, pos + 4) :
        String.fromCharCode(buffer[pos], buffer[pos + 1], buffer[pos + 2], buffer[pos + 3]);
      const chunkSize = buffer.readUInt32LE ? buffer.readUInt32LE(pos + 4) :
        ((buffer[pos + 4] | (buffer[pos + 5] << 8) | (buffer[pos + 6] << 16) | (buffer[pos + 7] << 24)) >>> 0);

      if (chunkId === 'fmt ') {
        channels = buffer.readUInt16LE ? buffer.readUInt16LE(pos + 10) :
          (buffer[pos + 10] | (buffer[pos + 11] << 8));
        sampleRate = buffer.readUInt32LE ? buffer.readUInt32LE(pos + 12) :
          (buffer[pos + 12] | (buffer[pos + 13] << 8) | (buffer[pos + 14] << 16) | (buffer[pos + 15] << 24));
        bitsPerSample = buffer.readUInt16LE ? buffer.readUInt16LE(pos + 22) :
          (buffer[pos + 22] | (buffer[pos + 23] << 8));
      } else if (chunkId === 'data') {
        dataPos = pos + 8;
        dataLen = chunkSize;
        break;
      }
      pos += 8 + chunkSize + (chunkSize & 1);
    }

    if (dataPos < 0 || dataLen <= 0 || channels <= 0 || bitsPerSample <= 0 || sampleRate <= 0) return null;
    const bytesPerSample = bitsPerSample / 8;
    const availBytes = Math.min(dataLen, Math.max(0, buffer.length - dataPos));
    const numSamples = Math.floor(availBytes / (channels * bytesPerSample));
    const channelData = new Float32Array(numSamples);

    for (let i = 0; i < numSamples; i++) {
      const offset = dataPos + i * channels * bytesPerSample;
      if (offset + bytesPerSample > buffer.length) break;
      let sample = 0;
      if (bitsPerSample === 16) {
        sample = buffer.readInt16LE ? (buffer.readInt16LE(offset) / 32768.0) :
          (((buffer[offset] | (buffer[offset + 1] << 8)) << 16) >> 16) / 32768.0;
      } else if (bitsPerSample === 24) {
        const b0 = buffer[offset];
        const b1 = buffer[offset + 1];
        const b2 = buffer[offset + 2];
        let val = (b0 | (b1 << 8) | (b2 << 16));
        if (val & 0x800000) val |= 0xFF000000;
        sample = val / 8388608.0;
      } else if (bitsPerSample === 32 && buffer.readFloatLE) {
        sample = buffer.readFloatLE(offset);
      }
      channelData[i] = sample;
    }

    return { channelData, sampleRate, duration: numSamples / sampleRate };
  }

  // Peak extraction
  function extractPeaks(channelData, numBins, trimStartRatio, trimEndRatio) {
    const bins = Math.max(20, numBins || 100);
    const peaks = new Float32Array(bins);
    if (!channelData || !channelData.length) return peaks;

    const startIdx = Math.floor((trimStartRatio || 0) * channelData.length);
    const endIdx = Math.floor((1 - (trimEndRatio || 0)) * channelData.length);
    const activeLen = Math.max(1, endIdx - startIdx);
    const step = Math.max(1, Math.floor(activeLen / bins));

    for (let i = 0; i < bins; i++) {
      const start = startIdx + i * step;
      const end = Math.min(start + step, endIdx);
      let max = 0;
      for (let j = start; j < end; j++) {
        const val = Math.abs(channelData[j]);
        if (val > max) max = val;
      }
      peaks[i] = max;
    }
    return peaks;
  }

  const MIN_PPS = 15;
  const MAX_PPS = 2400;
  const DEFAULT_FPS = 30;
  const FRAME_ZOOM_THRESHOLD = 240;
  const MIN_GAIN_DB = -24;
  const MAX_GAIN_DB = 6;
  const MIN_LANE_H = 36;
  const MAX_LANE_H = 110;
  const DEFAULT_LANE_H = 36;
  const PEAK_OVERVIEW_BINS = 4096;

  function buildPeakOverview(channelData) {
    if (!channelData || !channelData.length) return null;
    return extractPeaks(channelData, PEAK_OVERVIEW_BINS, 0, 0);
  }

  function sliceOverviewPeaks(overview, numBins, trimStartRatio, trimEndRatio) {
    const bins = Math.max(20, numBins || 100);
    const peaks = new Float32Array(bins);
    if (!overview || !overview.length) return peaks;
    const len = overview.length;
    const startIdx = Math.floor((trimStartRatio || 0) * len);
    const endIdx = Math.max(startIdx + 1, Math.floor((1 - (trimEndRatio || 0)) * len));
    const span = endIdx - startIdx;
    for (let i = 0; i < bins; i++) {
      const s = startIdx + Math.floor((i / bins) * span);
      const e = Math.min(endIdx, Math.max(s + 1, startIdx + Math.floor(((i + 1) / bins) * span)));
      let max = 0;
      for (let j = s; j < e; j++) {
        if (overview[j] > max) max = overview[j];
      }
      peaks[i] = max;
    }
    return peaks;
  }

  function clampGainDb(db) {
    const num = Number(db);
    if (!Number.isFinite(num)) return 0;
    const clamped = Math.max(MIN_GAIN_DB, Math.min(MAX_GAIN_DB, num));
    return Math.round(clamped * 2) / 2;
  }

  function dbToLinear(db) {
    return Math.pow(10, (Number(db) || 0) / 20);
  }

  const MIN_FADE_MS = 0;
  const MAX_FADE_MS = 5000;

  function clampFadeMs(ms) {
    const n = Number(ms);
    if (!Number.isFinite(n) || n <= 0) return 0;
    return Math.round(Math.max(MIN_FADE_MS, Math.min(MAX_FADE_MS, n)));
  }

  function applyClipFadeEnvelope(gainParam, targetGain, startAudioTime, clipDurationSec, fadeInMs, fadeOutMs, playheadOffsetSec) {
    const gain = Math.max(0, Number(targetGain) || 0);
    const dur = Math.max(0.001, Number(clipDurationSec) || 0);
    const off = Math.max(0, Math.min(dur, Number(playheadOffsetSec) || 0));
    const rem = dur - off;
    const t0 = Number(startAudioTime) || 0;
    if (rem <= 0 || gain === 0) {
      gainParam.setValueAtTime(0, t0);
      return;
    }
    let fin = clampFadeMs(fadeInMs) / 1000;
    let fout = clampFadeMs(fadeOutMs) / 1000;
    if (fin + fout > dur) {
      const scale = dur / (fin + fout);
      fin *= scale;
      fout *= scale;
    }
    const envAt = (localT) => {
      let m = 1;
      if (fin > 0 && localT < fin) m = Math.min(m, localT / fin);
      if (fout > 0 && localT > dur - fout) m = Math.min(m, (dur - localT) / fout);
      return Math.max(0, Math.min(1, m));
    };
    const tEnd = t0 + rem;
    gainParam.setValueAtTime(gain * envAt(off), t0);
    if (fin > 0 && off < fin) {
      gainParam.linearRampToValueAtTime(gain, t0 + (fin - off));
    }
    if (fout > 0) {
      const fadeOutLocalStart = dur - fout;
      if (off < fadeOutLocalStart && fadeOutLocalStart > fin + 1e-6) {
        gainParam.setValueAtTime(gain, t0 + (fadeOutLocalStart - off));
      }
      gainParam.linearRampToValueAtTime(0, tEnd);
    }
  }

  const VOICE_FX_PRESETS = {
    none:       { id: 'none',       label: 'Clean',      desc: 'No voice filter',                 ffmpegHint: 'anull' },
    harmonious: { id: 'harmonious', label: 'Harmonious', desc: 'Lush chorus doubler + air',       ffmpegHint: 'chorus=0.5:0.9:45|60:0.4|0.32:0.25|0.4:2|2.3,treble=g=3' },
    bass:       { id: 'bass',       label: 'Warm Bass',  desc: 'Deep +10dB low-end warmth',       ffmpegHint: 'bass=g=10:f=120:w=0.6' },
    loud:       { id: 'loud',       label: 'Loud',       desc: 'Punchy broadcast presence',       ffmpegHint: 'acompressor=threshold=-16dB:ratio=4:attack=5:release=80,equalizer=f=3000:t=q:w=1.2:g=4,volume=3dB' },
    whisper:    { id: 'whisper',    label: 'Whisper',    desc: 'Airy high-pass intimate tone',    ffmpegHint: 'highpass=f=750,treble=g=6:f=5000,volume=-4dB' },
    distorted:  { id: 'distorted',  label: 'Distorted',  desc: 'Gritty overdrive saturation',     ffmpegHint: 'acrusher=bits=8:mode=log:aa=1,asoftclip=type=atan:param=2.5,lowpass=f=4200' },
    deep:       { id: 'deep',       label: 'Deep',       desc: 'Heavy low-mid cinematic voice',   ffmpegHint: 'bass=g=8:f=95:w=0.7,lowpass=f=2800' },
    radio:      { id: 'radio',      label: 'Radio / Lo-Fi', desc: 'Bandpass vintage transmission', ffmpegHint: 'highpass=f=380,lowpass=f=2600,acompressor=threshold=-18dB:ratio=6' },
    echo:       { id: 'echo',       label: 'Echo / Room', desc: '180ms rhythmic slapback echo',  ffmpegHint: 'aecho=0.8:0.7:180:0.35' }
  };

  function makeDistortionCurve(amount) {
    const k = typeof amount === 'number' ? amount : 45;
    const n = 2048;
    const curve = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      const x = (i * 2) / n - 1;
      curve[i] = ((3 + k) * x * 20 * (Math.PI / 180)) / (Math.PI + k * Math.abs(x));
    }
    return curve;
  }

  function connectVoiceFxChain(ctx, inputNode, outputNode, presetId) {
    const id = VOICE_FX_PRESETS[presetId] ? presetId : 'none';
    const nodes = [];
    const track = (node) => { nodes.push(node); return node; };
    let disposed = false;

    const dispose = () => {
      if (disposed) return;
      disposed = true;
      for (let i = 0; i < nodes.length; i++) {
        const n = nodes[i];
        try {
          if (n && n.gain && typeof n.gain.setValueAtTime === 'function' && ctx) {
            n.gain.cancelScheduledValues(ctx.currentTime);
            n.gain.setValueAtTime(0, ctx.currentTime);
          }
        } catch (e) { /* ignore */ }
        try { n.disconnect(); } catch (e) { /* ignore */ }
      }
      nodes.length = 0;
    };

    if (!ctx || id === 'none') {
      inputNode.connect(outputNode);
      return { presetId: 'none', nodes, dispose };
    }
    if (id === 'bass') {
      const eq = track(ctx.createBiquadFilter());
      eq.type = 'lowshelf'; eq.frequency.value = 125; eq.gain.value = 10;
      inputNode.connect(eq); eq.connect(outputNode);
      return { presetId: id, nodes, dispose };
    }
    if (id === 'loud') {
      const comp = track(ctx.createDynamicsCompressor());
      comp.threshold.value = -18; comp.ratio.value = 4.5; comp.attack.value = 0.004; comp.release.value = 0.08;
      const pres = track(ctx.createBiquadFilter());
      pres.type = 'peaking'; pres.frequency.value = 3000; pres.Q.value = 1.1; pres.gain.value = 4.5;
      const makeup = track(ctx.createGain()); makeup.gain.value = 1.35;
      inputNode.connect(comp); comp.connect(pres); pres.connect(makeup); makeup.connect(outputNode);
      return { presetId: id, nodes, dispose };
    }
    if (id === 'whisper') {
      const hp = track(ctx.createBiquadFilter()); hp.type = 'highpass'; hp.frequency.value = 750;
      const air = track(ctx.createBiquadFilter()); air.type = 'highshelf'; air.frequency.value = 4500; air.gain.value = 6;
      const soft = track(ctx.createGain()); soft.gain.value = 0.72;
      inputNode.connect(hp); hp.connect(air); air.connect(soft); soft.connect(outputNode);
      return { presetId: id, nodes, dispose };
    }
    if (id === 'distorted') {
      const shaper = track(ctx.createWaveShaper());
      shaper.curve = makeDistortionCurve(55); shaper.oversample = '2x';
      const lp = track(ctx.createBiquadFilter()); lp.type = 'lowpass'; lp.frequency.value = 4200;
      const trim = track(ctx.createGain()); trim.gain.value = 0.78;
      inputNode.connect(shaper); shaper.connect(lp); lp.connect(trim); trim.connect(outputNode);
      return { presetId: id, nodes, dispose };
    }
    if (id === 'deep') {
      const low = track(ctx.createBiquadFilter()); low.type = 'lowshelf'; low.frequency.value = 100; low.gain.value = 8.5;
      const lp = track(ctx.createBiquadFilter()); lp.type = 'lowpass'; lp.frequency.value = 2600;
      inputNode.connect(low); low.connect(lp); lp.connect(outputNode);
      return { presetId: id, nodes, dispose };
    }
    if (id === 'radio') {
      const bp = track(ctx.createBiquadFilter()); bp.type = 'bandpass'; bp.frequency.value = 1300; bp.Q.value = 1.2;
      const shaper = track(ctx.createWaveShaper()); shaper.curve = makeDistortionCurve(18);
      inputNode.connect(bp); bp.connect(shaper); shaper.connect(outputNode);
      return { presetId: id, nodes, dispose };
    }
    if (id === 'echo') {
      const dry = track(ctx.createGain()); dry.gain.value = 0.85;
      const wet = track(ctx.createGain()); wet.gain.value = 0.42;
      const delay = track(ctx.createDelay(1.0)); delay.delayTime.value = 0.18;
      const fb = track(ctx.createGain()); fb.gain.value = 0.34;
      inputNode.connect(dry); dry.connect(outputNode);
      inputNode.connect(delay); delay.connect(fb); fb.connect(delay);
      delay.connect(wet); wet.connect(outputNode);
      return { presetId: id, nodes, dispose };
    }
    if (id === 'harmonious') {
      const dry = track(ctx.createGain()); dry.gain.value = 0.78;
      const d1 = track(ctx.createDelay(0.1)); d1.delayTime.value = 0.022;
      const d2 = track(ctx.createDelay(0.1)); d2.delayTime.value = 0.037;
      const w1 = track(ctx.createGain()); w1.gain.value = 0.36;
      const w2 = track(ctx.createGain()); w2.gain.value = 0.28;
      const air = track(ctx.createBiquadFilter()); air.type = 'highshelf'; air.frequency.value = 3800; air.gain.value = 3.5;
      inputNode.connect(dry); dry.connect(air);
      inputNode.connect(d1); d1.connect(w1); w1.connect(air);
      inputNode.connect(d2); d2.connect(w2); w2.connect(air);
      air.connect(outputNode);
      return { presetId: id, nodes, dispose };
    }
    inputNode.connect(outputNode);
    return { presetId: 'none', nodes, dispose };
  }


  function formatGainDb(db) {
    const val = clampGainDb(db);
    return (val > 0 ? '+' : '') + val.toFixed(1) + ' dB';
  }

  function gainDbToPercent(db) {
    const val = clampGainDb(db);
    const ratio = (MAX_GAIN_DB - val) / (MAX_GAIN_DB - MIN_GAIN_DB);
    return 8 + ratio * 84;
  }

  function ppsToSlider(pps) {
    const clamped = Math.max(MIN_PPS, Math.min(MAX_PPS, Number(pps) || 100));
    const u = Math.log(clamped / MIN_PPS) / Math.log(MAX_PPS / MIN_PPS);
    return Math.round(u * 100);
  }

  function sliderToPps(val) {
    const u = Math.max(0, Math.min(100, Number(val) || 0)) / 100;
    return Math.round(MIN_PPS * Math.pow(MAX_PPS / MIN_PPS, u));
  }

  // State
  const state = {
    clips: [],
    clipsBySlot: {},
    activeSlot: null,
    stageKey: 'overlay',
    stageDuration: 7.0,
    stageFps: DEFAULT_FPS,
    stageEvents: [],
    tracks: JSON.parse(JSON.stringify(TRACK_CONFIG)),
    pipelineMode: false,
    legacyTracks: null,
    wordRuler: { words: [], groups: [], lintMarkers: [], emphasisInk: '#58CC02' },
    onWordDblClick: null,
    onViewportSync: null,
    lastWordRulerKey: '',
    playheadTime: 0.0,
    pixelsPerSecond: 100, // MIN_PPS (15) to MAX_PPS (2400)
    laneHeight: DEFAULT_LANE_H,
    isCollapsed: false,
    isPlaying: false,
    isInteracting: false,
    snapEnabled: true,
    selectedClipIndex: -1,
    selectedKeyframe: { clipIndex: -1, kfIndex: -1 },
    hoverExpandTimerId: null,
    hoverRedrawTimerId: null,
    hoverExpandedClipEl: null,
    hoveredClipEl: null,
    history: [],
    redoStack: [],
    audioCtx: null,
    audioBuffers: new Map(),
    customAudioBuffers: new Map(),
    rawPcmMap: new Map(),
    peakOverviewMap: new Map(),
    pendingFetches: new Map(),
    activeSources: [],
    activeFxChains: [],
    pendingFxTimers: new Set(),
    persistTimerId: null,
    playToken: 0,
    autoStopAt: null,
    autoStopTimerId: null,
    autoStopClipId: null,
    lastRulerKey: '',
    animFrameId: null,
    timerId: null,
    playbackStartPerfTime: 0,
    playbackStartPlayhead: 0,
    onSeekVideo: null,
    onPlayVideo: null,
    onPauseVideo: null,
    onClipChange: null,
    onClipSelect: null,
    getVideoTime: null,
    dom: {}
  };

  function getAudioContext() {
    if (!state.audioCtx || state.audioCtx.state === 'closed') {
      const AudioCtx = (typeof window !== 'undefined' && (window.AudioContext || window.webkitAudioContext)) || (typeof AudioContext !== 'undefined' ? AudioContext : null);
      if (AudioCtx) state.audioCtx = new AudioCtx();
    }
    return state.audioCtx;
  }

  function resolveSoundMeta(soundId) {
    const cat = (typeof window !== 'undefined' && window.SFX_CATALOG && window.SFX_CATALOG.sounds) ? window.SFX_CATALOG.sounds : null;
    const house = (typeof window !== 'undefined' && window.SFX_HOUSE_SOUNDS) ? window.SFX_HOUSE_SOUNDS : null;
    const extra = (typeof window !== 'undefined' && window.SFX_EXTRA_SOUNDS) ? window.SFX_EXTRA_SOUNDS : null;
    const raw = String(soundId || '');
    const hasAudioExt = /\.(wav|mp3|ogg|m4a|flac|webm)$/i.test(raw);
    let key = raw;
    let entry = (cat && cat[raw]) || (house && house[raw]) || (extra && extra[raw]) || null;
    if (!entry && !hasAudioExt) {
      const wavKey = raw + '.wav';
      entry = (cat && cat[wavKey]) || (house && house[wavKey]) || (extra && extra[wavKey]) || null;
      key = wavKey;
    }
    entry = entry || {};
    const resolvedPath = entry.src || entry.path || ('assets/sfx/' + key);
    return {
      id: key,
      name: entry.label || entry.id || key.replace(/\.(wav|mp3|ogg|m4a|flac|webm)$/i, ''),
      path: resolvedPath,
      duration: entry.duration || 1.0,
      onsetSec: Number.isFinite(Number(entry.onsetSec)) ? Number(entry.onsetSec) : 0,
      kindLabel: entry.kindLabel || 'SFX'
    };
  }

  const OVERLAP_EPS = 0.002;

  function intervalsOverlap(aStart, aDur, bStart, bDur, eps) {
    const margin = typeof eps === 'number' ? eps : OVERLAP_EPS;
    return (aStart + Math.max(0.02, aDur)) > (bStart + margin) && (bStart + Math.max(0.02, bDur)) > (aStart + margin);
  }

  function hasTrackConflict(trackIdx, startTime, duration, excludeIndex, listRef) {
    const list = listRef || state.clips;
    for (let i = 0; i < list.length; i++) {
      if (i === excludeIndex) continue;
      const other = list[i];
      if (!other || (other.track || 0) !== trackIdx) continue;
      if (intervalsOverlap(startTime, duration, other.startTime || 0, other.duration || 0.05)) {
        return other;
      }
    }
    return null;
  }

  function findNearestValidStartOnTrack(trackIdx, targetStart, duration, excludeIndex, listRef) {
    const list = listRef || state.clips;
    const dur = Math.max(0.02, Number(duration) || 0.2);
    const req = Math.max(0, Math.round((Number(targetStart) || 0) * 1000) / 1000);
    if (!hasTrackConflict(trackIdx, req, dur, excludeIndex, list)) return req;

    const siblings = list
      .map((c, idx) => ({ c, idx }))
      .filter(({ c, idx }) => idx !== excludeIndex && c && (c.track || 0) === trackIdx)
      .sort((a, b) => (a.c.startTime || 0) - (b.c.startTime || 0));

    let bestCand = null;
    let bestDist = Infinity;
    let cursor = 0;

    for (let s = 0; s <= siblings.length; s++) {
      const gapEnd = s < siblings.length ? Math.max(cursor, siblings[s].c.startTime || 0) : Infinity;
      if (gapEnd - cursor >= dur - OVERLAP_EPS) {
        const maxStart = gapEnd === Infinity ? Infinity : Math.max(cursor, gapEnd - dur);
        const cand = Math.max(cursor, Math.min(maxStart, req));
        if (!hasTrackConflict(trackIdx, cand, dur, excludeIndex, list)) {
          const d = Math.abs(cand - req);
          if (d < bestDist - 1e-6) {
            bestDist = d;
            bestCand = cand;
          }
        }
      }
      if (s < siblings.length) {
        const sc = siblings[s].c;
        cursor = Math.max(cursor, (sc.startTime || 0) + Math.max(0.02, sc.duration || 0.05));
      }
    }

    return Math.round(Math.max(0, bestCand !== null ? bestCand : req) * 1000) / 1000;
  }

  function resolveClipPlacement(startTime, duration, preferredTrack, opts) {
    const trackCount = state.tracks ? state.tracks.length : 3;
    const pref = Math.max(0, Math.min(trackCount - 1, Number(preferredTrack) || 0));
    const excludeIdx = opts && typeof opts.excludeIndex === 'number' ? opts.excludeIndex : -1;
    const listRef = (opts && opts.listRef) || state.clips;
    const dur = Math.max(0.02, Number(duration) || 0.2);
    const reqStart = Math.max(0, Math.round((Number(startTime) || 0) * 1000) / 1000);

    if (!hasTrackConflict(pref, reqStart, dur, excludeIdx, listRef)) {
      return { track: pref, startTime: reqStart };
    }
    if (opts && opts.keepTrack) {
      return { track: pref, startTime: findNearestValidStartOnTrack(pref, reqStart, dur, excludeIdx, listRef) };
    }

    for (let offset = 1; offset < trackCount; offset++) {
      const alt = (pref + offset) % trackCount;
      if (state.tracks[alt] && state.tracks[alt].visible === false) continue;
      if (!hasTrackConflict(alt, reqStart, dur, excludeIdx, listRef)) {
        return { track: alt, startTime: reqStart };
      }
    }

    let bestTrack = pref;
    let bestStart = findNearestValidStartOnTrack(pref, reqStart, dur, excludeIdx, listRef);
    let bestDist = Math.abs(bestStart - reqStart);
    for (let offset = 1; offset < trackCount; offset++) {
      const alt = (pref + offset) % trackCount;
      if (state.tracks[alt] && state.tracks[alt].visible === false) continue;
      const cand = findNearestValidStartOnTrack(alt, reqStart, dur, excludeIdx, listRef);
      const d = Math.abs(cand - reqStart);
      if (d < bestDist - 0.01) {
        bestDist = d;
        bestStart = cand;
        bestTrack = alt;
      }
    }
    return { track: bestTrack, startTime: bestStart };
  }

  function resolveAllTrackOverlaps(listRef) {
    const list = listRef || state.clips;
    if (!Array.isArray(list) || list.length <= 1) return;
    const placed = [];
    for (let i = 0; i < list.length; i++) {
      const c = list[i];
      if (!c) continue;
      const trk = Math.max(0, Math.min((state.tracks ? state.tracks.length : 3) - 1, c.track || 0));
      const res = resolveClipPlacement(c.startTime || 0, c.duration || 0.2, trk, { listRef: placed });
      c.track = res.track;
      c.startTime = res.startTime;
      placed.push(c);
    }
  }

  function serializeSnapshot() {
    const cleanClips = state.clips.map((c) => {
      const copy = Object.assign({}, c);
      delete copy.peaks;
      if (Array.isArray(c.keyframes)) {
        copy.keyframes = c.keyframes.map((k) => ({ t: k.t, gainDb: k.gainDb }));
      }
      return copy;
    });
    return JSON.stringify({
      clips: cleanClips,
      tracks: state.tracks
    });
  }

  function snapshotHistory() {
    state.history.push(serializeSnapshot());
    if (state.history.length > 30) state.history.shift();
    state.redoStack = [];
  }

  function notifyClipChange(type, clip) {
    if (state.activeSlot) {
      state.clipsBySlot[state.activeSlot] = state.clips;
    }
    if (typeof state.onClipChange === 'function') {
      state.onClipChange({ type: type || 'edit', clip: clip || null, index: state.selectedClipIndex, clips: state.clips.slice() });
    }
  }

  function notifyClipSelect() {
    if (typeof state.onClipSelect === 'function') {
      const idx = state.selectedClipIndex;
      state.onClipSelect({ index: idx, clip: (idx >= 0 && state.clips[idx]) ? state.clips[idx] : null });
    }
  }

  function notifyClipLiveUpdate(type, index, clip) {
    if (typeof state.onClipLiveUpdate === 'function') {
      state.onClipLiveUpdate({ type: type || 'edit', index, clip: clip || null });
    }
  }

  function undo() {
    if (!state.history.length) return;
    state.redoStack.push(serializeSnapshot());
    if (state.redoStack.length > 30) state.redoStack.shift();
    const prev = JSON.parse(state.history.pop());
    state.clips = prev.clips;
    state.tracks = prev.tracks;
    if (state.selectedClipIndex >= state.clips.length) state.selectedClipIndex = -1;
    hidePopover();
    persistState();
    renderAll();
    notifyClipChange('undo', null);
  }

  function redo() {
    if (!state.redoStack.length) return;
    state.history.push(serializeSnapshot());
    if (state.history.length > 30) state.history.shift();
    const next = JSON.parse(state.redoStack.pop());
    state.clips = next.clips;
    state.tracks = next.tracks;
    if (state.selectedClipIndex >= state.clips.length) state.selectedClipIndex = -1;
    hidePopover();
    persistState();
    renderAll();
    notifyClipChange('redo', null);
  }

  function getTrackCfg(idx) {
    const list = (state.tracks && state.tracks.length) ? state.tracks : TRACK_CONFIG;
    return list[idx] || TRACK_CONFIG[idx % TRACK_CONFIG.length];
  }

  function hydrateClip(c) {
    const maxTrack = Math.max(0, (state.tracks ? state.tracks.length : 3) - 1);
    const preservePlanFields = (target, src) => {
      if (src.planCue !== undefined) target.planCue = src.planCue;
      if (src.planPath !== undefined) target.planPath = src.planPath;
      if (src.planRole !== undefined) target.planRole = src.planRole;
      if (typeof src.planTrackInitial === 'number') target.planTrackInitial = src.planTrackInitial;
      if (src.planMissingAsset !== undefined) target.planMissingAsset = !!src.planMissingAsset;
      if (typeof src.onsetSec === 'number') target.onsetSec = src.onsetSec;
      return target;
    };
    if (c.planCue || c.planMissingAsset) {
      const catMeta = (!c.planMissingAsset && c.id) ? resolveSoundMeta(c.id) : null;
      const dur = typeof c.duration === 'number' ? c.duration : (catMeta ? catMeta.duration : 0.45);
      const out = {
        id: c.id || (catMeta ? catMeta.id : 'plan-cue'),
        name: c.name || (catMeta ? catMeta.name : 'Cue'),
        path: c.planMissingAsset ? '' : (c.path !== undefined ? c.path : (catMeta ? catMeta.path : '')),
        originalDuration: typeof c.originalDuration === 'number' ? c.originalDuration : dur,
        onsetSec: typeof c.onsetSec === 'number' ? c.onsetSec : (catMeta ? catMeta.onsetSec : 0),
        duration: dur,
        startTime: Math.max(0, typeof c.startTime === 'number' ? c.startTime : 0.0),
        track: Math.min(maxTrack, Math.max(0, typeof c.track === 'number' ? c.track : 0)),
        trimStart: c.trimStart || 0,
        trimEnd: c.trimEnd || 0,
        muted: !!c.muted,
        gainDb: clampGainDb(typeof c.gainDb === 'number' ? c.gainDb : 0),
        fadeInMs: clampFadeMs(c.fadeInMs),
        fadeOutMs: clampFadeMs(c.fadeOutMs),
        voiceFx: c.voiceFx || 'none',
        keyframes: Array.isArray(c.keyframes) ? c.keyframes.map((k) => ({ t: Number(k.t) || 0, gainDb: clampGainDb(k.gainDb) })) : [],
        layerType: c.layerType || 'sfx',
        isDetailExpanded: !!c.isDetailExpanded,
        eventId: c.eventId || null,
        beatTime: typeof c.beatTime === 'number' ? c.beatTime : null
      };
      return preservePlanFields(out, c);
    }
    if (c.id && c.id.startsWith('custom-')) {
      return preservePlanFields({
        id: c.id,
        name: c.name || 'Custom Audio',
        path: c.id,
        originalDuration: typeof c.duration === 'number' ? c.duration : 1.0,
        duration: typeof c.duration === 'number' ? c.duration : 1.0,
        startTime: Math.max(0, typeof c.startTime === 'number' ? c.startTime : 0.0),
        track: Math.min(maxTrack, Math.max(0, typeof c.track === 'number' ? c.track : 0)),
        trimStart: c.trimStart || 0,
        trimEnd: c.trimEnd || 0,
        muted: !!c.muted,
        gainDb: clampGainDb(typeof c.gainDb === 'number' ? c.gainDb : 0),
        fadeInMs: clampFadeMs(c.fadeInMs),
        fadeOutMs: clampFadeMs(c.fadeOutMs),
        voiceFx: c.voiceFx || 'none',
        keyframes: Array.isArray(c.keyframes) ? c.keyframes.map((k) => ({ t: Number(k.t) || 0, gainDb: clampGainDb(k.gainDb) })) : [],
        layerType: c.layerType || 'sfx',
        isDetailExpanded: !!c.isDetailExpanded,
        isCustom: true,
        eventId: c.eventId || null,
        beatTime: typeof c.beatTime === 'number' ? c.beatTime : null
      }, c);
    }
    const meta = resolveSoundMeta(c.id);
    return preservePlanFields({
      id: meta.id,
      name: meta.name,
      path: meta.path,
      originalDuration: meta.duration,
      onsetSec: meta.onsetSec,
      duration: typeof c.duration === 'number' ? c.duration : meta.duration,
      startTime: Math.max(0, typeof c.startTime === 'number' ? c.startTime : 0.0),
      track: Math.min(maxTrack, Math.max(0, typeof c.track === 'number' ? c.track : 0)),
      trimStart: c.trimStart || 0,
      trimEnd: c.trimEnd || 0,
      muted: !!c.muted,
      gainDb: clampGainDb(typeof c.gainDb === 'number' ? c.gainDb : 0),
      fadeInMs: clampFadeMs(c.fadeInMs),
      fadeOutMs: clampFadeMs(c.fadeOutMs),
      voiceFx: c.voiceFx || 'none',
      keyframes: Array.isArray(c.keyframes) ? c.keyframes.map((k) => ({ t: Number(k.t) || 0, gainDb: clampGainDb(k.gainDb) })) : [],
      layerType: c.layerType || 'sfx',
      isDetailExpanded: !!c.isDetailExpanded,
      eventId: c.eventId || null,
      beatTime: typeof c.beatTime === 'number' ? c.beatTime : null
    }, c);
  }

  function serializeClip(c) {
    const out = {
      id: c.id,
      name: c.name,
      startTime: Math.round(c.startTime * 1000) / 1000,
      duration: Math.round(c.duration * 1000) / 1000,
      track: c.track || 0,
      trimStart: Math.round((c.trimStart || 0) * 1000) / 1000,
      trimEnd: Math.round((c.trimEnd || 0) * 1000) / 1000,
      muted: !!c.muted,
      gainDb: clampGainDb(typeof c.gainDb === 'number' ? c.gainDb : 0),
      fadeInMs: clampFadeMs(c.fadeInMs),
      fadeOutMs: clampFadeMs(c.fadeOutMs),
      voiceFx: c.voiceFx || 'none',
      keyframes: Array.isArray(c.keyframes) ? c.keyframes.map((k) => ({ t: Number(k.t) || 0, gainDb: clampGainDb(k.gainDb) })) : [],
      layerType: c.layerType || 'sfx',
      isDetailExpanded: !!c.isDetailExpanded,
      eventId: c.eventId || null,
      beatTime: typeof c.beatTime === 'number' ? Math.round(c.beatTime * 1000) / 1000 : null
    };
    if (typeof c.onsetSec === 'number') out.onsetSec = Math.round(c.onsetSec * 1000) / 1000;
    if (c.planCue !== undefined) out.planCue = c.planCue;
    if (c.planPath !== undefined) out.planPath = c.planPath;
    if (c.planRole !== undefined) out.planRole = c.planRole;
    if (typeof c.planTrackInitial === 'number') out.planTrackInitial = c.planTrackInitial;
    if (c.planMissingAsset) out.planMissingAsset = true;
    return out;
  }

  function loadPersistedState() {
    if (typeof localStorage === 'undefined') return;
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const data = JSON.parse(raw);
        if (data.clipsBySlot && typeof data.clipsBySlot === 'object' && !Array.isArray(data.clipsBySlot)) {
          state.clipsBySlot = {};
          for (const [k, list] of Object.entries(data.clipsBySlot)) {
            if (Array.isArray(list)) state.clipsBySlot[k] = list.map(hydrateClip);
          }
        }
        if (Array.isArray(data.clips) && data.clips.length) {
          state.clips = data.clips.map(hydrateClip);
        }
        if (Array.isArray(data.tracks) && data.tracks.length === 3) {
          state.tracks = data.tracks;
        }
        if (typeof data.pixelsPerSecond === 'number') {
          state.pixelsPerSecond = Math.max(MIN_PPS, Math.min(MAX_PPS, data.pixelsPerSecond));
        }
        if (typeof data.laneHeight === 'number') {
          state.laneHeight = Math.max(MIN_LANE_H, Math.min(MAX_LANE_H, Math.round(data.laneHeight)));
        }
        if (typeof data.isCollapsed === 'boolean') {
          state.isCollapsed = data.isCollapsed;
        }
        if (typeof data.snapEnabled === 'boolean') {
          state.snapEnabled = data.snapEnabled;
        }
      }
    } catch (e) {
      // fallback
    }

    if (!state.clips.length && !state.activeSlot) {
      state.clips = STARTER_CLIPS.map(c => hydrateClip(c));
    }
    resolveAllTrackOverlaps(state.clips);
    if (state.clipsBySlot) {
      Object.values(state.clipsBySlot).forEach(list => resolveAllTrackOverlaps(list));
    }
  }

  function writePersistedStateNow() {
    if (typeof localStorage === 'undefined') return;
    try {
      if (state.activeSlot) {
        state.clipsBySlot[state.activeSlot] = state.clips;
      }
      const serializedSlots = {};
      for (const [k, list] of Object.entries(state.clipsBySlot || {})) {
        if (Array.isArray(list)) serializedSlots[k] = list.map(serializeClip);
      }
      const payload = {
        clips: state.clips.map(serializeClip),
        clipsBySlot: serializedSlots,
        tracks: state.tracks,
        pixelsPerSecond: state.pixelsPerSecond,
        laneHeight: state.laneHeight,
        isCollapsed: state.isCollapsed,
        snapEnabled: state.snapEnabled
      };
      localStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
    } catch (e) {
      // ignore
    }
  }

  let persistUnloadWired = false;
  function flushPersistState() {
    if (state.persistTimerId) {
      clearTimeout(state.persistTimerId);
      state.persistTimerId = null;
    }
    writePersistedStateNow();
  }

  function persistState(immediate) {
    if (typeof localStorage === 'undefined') return;
    if (typeof window !== 'undefined' && !persistUnloadWired) {
      persistUnloadWired = true;
      window.addEventListener('pagehide', flushPersistState);
      window.addEventListener('beforeunload', flushPersistState);
    }
    if (immediate) {
      flushPersistState();
      return;
    }
    if (state.persistTimerId) clearTimeout(state.persistTimerId);
    state.persistTimerId = setTimeout(() => {
      state.persistTimerId = null;
      writePersistedStateNow();
    }, 200);
  }

  function resolveFetchUrl(pathOrId) {
    if (!pathOrId || typeof pathOrId !== 'string') return pathOrId;
    if (pathOrId.startsWith('blob:') || pathOrId.startsWith('data:') || pathOrId.startsWith('http://') || pathOrId.startsWith('https://')) {
      return pathOrId;
    }
    const cat = (typeof window !== 'undefined' && window.SFX_CATALOG && window.SFX_CATALOG.sounds) ? window.SFX_CATALOG.sounds : null;
    const house = (typeof window !== 'undefined' && window.SFX_HOUSE_SOUNDS) ? window.SFX_HOUSE_SOUNDS : null;
    const extra = (typeof window !== 'undefined' && window.SFX_EXTRA_SOUNDS) ? window.SFX_EXTRA_SOUNDS : null;
    if (pathOrId.startsWith('pack://')) {
      if (cat) {
        const tail = pathOrId.slice(pathOrId.lastIndexOf('/') + 1);
        let decodedTail = tail;
        try { decodedTail = decodeURIComponent(tail); } catch (_) {}
        for (const [k, entry] of Object.entries(cat)) {
          if (!entry || !entry.src) continue;
          if (entry.path === pathOrId || entry.ref === pathOrId || k === tail || k === decodedTail) {
            return entry.src;
          }
        }
      }
      return pathOrId;
    }
    if (cat && cat[pathOrId] && (cat[pathOrId].src || cat[pathOrId].path)) {
      return resolveFetchUrl(cat[pathOrId].src || cat[pathOrId].path);
    }
    if (house && house[pathOrId] && (house[pathOrId].src || house[pathOrId].path)) {
      return house[pathOrId].src || house[pathOrId].path;
    }
    if (extra && extra[pathOrId] && (extra[pathOrId].src || extra[pathOrId].path)) {
      return extra[pathOrId].src || extra[pathOrId].path;
    }
    return pathOrId.replace(/\.(ogg|mp3|m4a|flac|webm)\.wav$/i, '.$1');
  }

  function cachePeakOverview(key, audioBuffer, aliasKey) {
    if (!key || !audioBuffer || typeof audioBuffer.getChannelData !== 'function') return null;
    const ch0 = audioBuffer.getChannelData(0);
    const overview = buildPeakOverview(ch0);
    if (overview) {
      state.peakOverviewMap.set(key, overview);
      if (aliasKey && aliasKey !== key) state.peakOverviewMap.set(aliasKey, overview);
    }
    return overview;
  }

  async function fetchAndDecodeBuffer(path) {
    const fetchUrl = resolveFetchUrl(path);
    if (state.audioBuffers.has(path)) return state.audioBuffers.get(path);
    if (fetchUrl !== path && state.audioBuffers.has(fetchUrl)) {
      const cached = state.audioBuffers.get(fetchUrl);
      state.audioBuffers.set(path, cached);
      if (state.peakOverviewMap.has(fetchUrl)) state.peakOverviewMap.set(path, state.peakOverviewMap.get(fetchUrl));
      else if (state.rawPcmMap.has(fetchUrl)) state.rawPcmMap.set(path, state.rawPcmMap.get(fetchUrl));
      return cached;
    }
    if (state.pendingFetches && state.pendingFetches.has(path)) return state.pendingFetches.get(path);
    const ctx = getAudioContext();
    if (!ctx) return null;
    const p = (async () => {
      try {
        const resp = await fetch(fetchUrl);
        if (!resp.ok) throw new Error('HTTP ' + resp.status + ' loading ' + fetchUrl);
        const arrayBuffer = await resp.arrayBuffer();
        const audioBuffer = await ctx.decodeAudioData(arrayBuffer);
        state.audioBuffers.set(path, audioBuffer);
        if (fetchUrl !== path) state.audioBuffers.set(fetchUrl, audioBuffer);
        cachePeakOverview(path, audioBuffer, fetchUrl);
        return audioBuffer;
      } finally {
        if (state.pendingFetches) state.pendingFetches.delete(path);
      }
    })();
    if (state.pendingFetches) state.pendingFetches.set(path, p);
    return p;
  }

  function syncClipLivePath(c) {
    if (!c || c.isCustom) return;
    const cat = (typeof window !== 'undefined' && window.SFX_CATALOG && window.SFX_CATALOG.sounds) ? window.SFX_CATALOG.sounds : null;
    const extra = (typeof window !== 'undefined' && window.SFX_EXTRA_SOUNDS) ? window.SFX_EXTRA_SOUNDS : null;
    const entry = (cat && c.id ? cat[c.id] : null) || (extra && c.id ? extra[c.id] : null);
    if (entry && entry.src) {
      c.path = entry.src;
    } else if (entry && entry.path && (!c.path || c.path === c.id)) {
      c.path = entry.path;
    } else if (c.path && c.path.startsWith('pack://')) {
      const next = resolveFetchUrl(c.path);
      if (next && next !== c.path) c.path = next;
    }
  }

  function refreshPackAudio() {
    for (const key of Array.from(state.audioBuffers.keys())) {
      if (typeof key === 'string' && key.startsWith('pack://')) state.audioBuffers.delete(key);
    }
    for (const key of Array.from(state.rawPcmMap.keys())) {
      if (typeof key === 'string' && key.startsWith('pack://')) state.rawPcmMap.delete(key);
    }
    for (const key of Array.from(state.peakOverviewMap.keys())) {
      if (typeof key === 'string' && key.startsWith('pack://')) state.peakOverviewMap.delete(key);
    }
    const lists = [];
    if (Array.isArray(state.clips)) lists.push(state.clips);
    if (state.clipsBySlot) {
      for (const list of Object.values(state.clipsBySlot)) {
        if (Array.isArray(list)) lists.push(list);
      }
    }
    for (const list of lists) {
      for (const c of list) syncClipLivePath(c);
    }
    if (state.dom && state.dom.lanesContainer) {
      renderLanes();
    }
  }

  async function getClipPeaks(clip, numBins) {
    const bins = numBins || 100;
    syncClipLivePath(clip);
    let overview = state.peakOverviewMap.get(clip.path);
    if (!overview) {
      const buf = (clip.path && (state.customAudioBuffers.get(clip.path) || state.audioBuffers.get(clip.path))) || null;
      if (buf) {
        overview = cachePeakOverview(clip.path, buf);
      } else if (clip.path && !clip.path.startsWith('custom-')) {
        try {
          const fetched = await fetchAndDecodeBuffer(clip.path);
          overview = state.peakOverviewMap.get(clip.path) || (fetched ? cachePeakOverview(clip.path, fetched) : null);
        } catch (e) {
          // ignore
        }
      }
    }

    const orig = clip.originalDuration || clip.duration;
    const trimStartRatio = Math.max(0, Math.min(0.9, (clip.trimStart || 0) / orig));
    const trimEndRatio = Math.max(0, Math.min(0.9, (clip.trimEnd || 0) / orig));

    if (overview) {
      return sliceOverviewPeaks(overview, bins, trimStartRatio, trimEndRatio);
    }
    const pcm = state.rawPcmMap.get(clip.path);
    if (!pcm) return new Float32Array(bins);
    return extractPeaks(pcm, bins, trimStartRatio, trimEndRatio);
  }

  function formatTime(sec) {
    const s = Math.max(0, sec || 0);
    const m = Math.floor(s / 60);
    const rem = (s % 60).toFixed(2);
    return (m < 10 ? '0' : '') + m + ':' + (rem < 10 ? '0' : '') + rem;
  }

  function getActiveFps(fpsOverride) {
    return Math.max(1, Math.round(fpsOverride || state.stageFps || DEFAULT_FPS));
  }

  function isFrameZoom(pps) {
    const val = typeof pps === 'number' ? pps : state.pixelsPerSecond;
    return val >= FRAME_ZOOM_THRESHOLD;
  }

  function formatFrameTime(sec, fps) {
    const safeFps = getActiveFps(fps);
    const totalFrames = Math.max(0, Math.round((sec || 0) * safeFps));
    const frames = totalFrames % safeFps;
    const totalSec = Math.floor(totalFrames / safeFps);
    const m = Math.floor(totalSec / 60);
    const s = totalSec % 60;
    return String(m).padStart(2, '0') + ':' + String(s).padStart(2, '0') + ':' + String(frames).padStart(2, '0');
  }

  function quantizeTime(sec, fps) {
    const s = Math.max(0, sec || 0);
    if (isFrameZoom()) {
      const safeFps = getActiveFps(fps);
      return Math.round(s * safeFps) / safeFps;
    }
    return Math.round(s * 20) / 20;
  }

  function getTotalDuration() {
    if (String(state.stageKey || '').startsWith('caption:') && state.stageDuration > 0) {
      return Number(state.stageDuration);
    }
    let maxEnd = state.stageDuration || 7.0;
    for (const c of state.clips) {
      const end = c.startTime + c.duration;
      if (end > maxEnd) maxEnd = end;
    }
    return Math.ceil(maxEnd * 2) / 2;
  }

  function isCurrentDarkTheme() {
    if (typeof document === 'undefined') return true;
    return document.documentElement.dataset.theme === 'dark';
  }

  function getRenderWidth() {
    let vpWidth = 1200;
    if (state.dom.scrollViewport && state.dom.scrollViewport.clientWidth > 0) {
      vpWidth = state.dom.scrollViewport.clientWidth;
    } else if (typeof window !== 'undefined' && window.innerWidth > 0) {
      vpWidth = window.innerWidth;
    }
    const contentPixels = Math.ceil(getTotalDuration() * state.pixelsPerSecond);
    return Math.max(vpWidth, contentPixels, 1200);
  }

  // Adaptive ruler intervals matching CapCut from zoomed-out 10s/20s/30s down to 1f (1/fps)
  function getAdaptiveRulerSteps(pps, fps) {
    const safePps = Math.max(5, Number(pps) || 100);
    const safeFps = getActiveFps(fps);
    const table = [
      { majorStep: 1 / safeFps, subdivisions: 1, minPps: 45 * safeFps, isFrameMode: true },
      { majorStep: 2 / safeFps, subdivisions: 2, minPps: 25 * safeFps, isFrameMode: true },
      { majorStep: 5 / safeFps, subdivisions: 5, minPps: 12 * safeFps, isFrameMode: true },
      { majorStep: 10 / safeFps, subdivisions: 5, minPps: 8 * safeFps, isFrameMode: true },
      { majorStep: 15 / safeFps, subdivisions: 5, minPps: 5.5 * safeFps, isFrameMode: true },
      { majorStep: 1, subdivisions: 5, minPps: 90, isFrameMode: false },
      { majorStep: 2, subdivisions: 5, minPps: 50, isFrameMode: false },
      { majorStep: 5, subdivisions: 5, minPps: 23, isFrameMode: false },
      { majorStep: 10, subdivisions: 10, minPps: 11.5, isFrameMode: false },
      { majorStep: 20, subdivisions: 10, minPps: 5.75, isFrameMode: false },
      { majorStep: 30, subdivisions: 10, minPps: 3.8, isFrameMode: false },
      { majorStep: 60, subdivisions: 5, minPps: 0, isFrameMode: false }
    ];
    let chosen = table[table.length - 1];
    for (const row of table) {
      if (safePps >= row.minPps) {
        chosen = row;
        break;
      }
    }
    return {
      majorStep: chosen.majorStep,
      subdivisions: chosen.subdivisions,
      minorStep: chosen.majorStep / chosen.subdivisions,
      isFrameMode: chosen.isFrameMode,
      fps: safeFps
    };
  }

  function formatRulerLabel(sec, majorStep, fps) {
    const safeFps = getActiveFps(fps);
    const s = Math.max(0, sec || 0);
    const totalFrames = Math.round(s * safeFps);
    const totalSec = Math.floor(totalFrames / safeFps);
    const frames = totalFrames % safeFps;
    if (typeof majorStep === 'number' && majorStep < 1 && frames > 0) {
      return String(frames).padStart(2, '0') + 'f';
    }
    if (totalSec >= 60) {
      const m = Math.floor(totalSec / 60);
      const rem = totalSec % 60;
      return String(m).padStart(2, '0') + ':' + String(rem).padStart(2, '0') + ':' + String(frames).padStart(2, '0');
    }
    return String(totalSec).padStart(2, '0') + ':' + String(frames).padStart(2, '0');
  }

  function sampleClipEnvelopeGain(clipMeta, localFrac) {
    if (!clipMeta) return 1;
    const dur = Math.max(0.01, Number(clipMeta.duration) || 0.25);
    const tLocal = Math.max(0, Math.min(dur, localFrac * dur));
    let fadeMul = 1;
    const fInSec = Math.max(0, Number(clipMeta.fadeInMs) || 0) / 1000;
    const fOutSec = Math.max(0, Number(clipMeta.fadeOutMs) || 0) / 1000;
    if (fInSec > 0 && tLocal < fInSec) fadeMul *= (tLocal / fInSec);
    if (fOutSec > 0 && tLocal > dur - fOutSec) fadeMul *= Math.max(0, (dur - tLocal) / fOutSec);

    let kfScale = 1;
    const kfs = Array.isArray(clipMeta.keyframes) && clipMeta.keyframes.length ? clipMeta.keyframes : null;
    if (kfs) {
      const baseDb = clampGainDb(typeof clipMeta.gainDb === 'number' ? clipMeta.gainDb : 0);
      const pts = kfs.slice().sort((a, b) => a.t - b.t);
      let dbAt = baseDb;
      if (tLocal <= pts[0].t) {
        dbAt = pts[0].gainDb;
      } else if (tLocal >= pts[pts.length - 1].t) {
        dbAt = pts[pts.length - 1].gainDb;
      } else {
        for (let k = 0; k < pts.length - 1; k++) {
          if (tLocal >= pts[k].t && tLocal <= pts[k + 1].t) {
            const span = Math.max(1e-5, pts[k + 1].t - pts[k].t);
            const alpha = (tLocal - pts[k].t) / span;
            dbAt = pts[k].gainDb + alpha * (pts[k + 1].gainDb - pts[k].gainDb);
            break;
          }
        }
      }
      kfScale = dbToLinear(dbAt - baseDb);
    }
    return Math.max(0, fadeMul * kfScale);
  }

  // Draw waveform with high-resolution gamma-compressed vertical bars sculpted by gain/fades/keyframes
  function drawWaveformOnCanvas(canvas, peaks, trackIndex, isDark, gainDb, clipMeta, sizeHint) {
    if (!canvas) return;
    const dpr = typeof window !== 'undefined' ? (window.devicePixelRatio || 1) : 1;
    const w = (sizeHint && sizeHint.w > 0 ? sizeHint.w : 0) || canvas.clientWidth || canvas.width || 100;
    const h = (sizeHint && sizeHint.h > 0 ? sizeHint.h : 0) || canvas.clientHeight || canvas.height || 26;

    const maxCanvasPx = 8192;
    const rawTargetW = Math.max(10, Math.floor(w * dpr));
    const scaleX = rawTargetW > maxCanvasPx ? (maxCanvasPx / w) : dpr;
    const targetW = Math.max(10, Math.floor(w * scaleX));
    const targetH = Math.max(10, Math.floor(h * dpr));
    if (canvas.width !== targetW || canvas.height !== targetH) {
      canvas.width = targetW;
      canvas.height = targetH;
    }

    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.setTransform(scaleX, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);

    if (!peaks || !peaks.length) return;

    const centerY = h / 2;
    const maxBarHeight = Math.max(3, (h / 2) - 1);
    const barWidth = 1.8;
    const barGap = 0.8;
    const step = barWidth + barGap;
    const numBars = Math.max(1, Math.floor((w - 2) / step));
    const gainScale = Math.pow(dbToLinear(clampGainDb(typeof gainDb === 'number' ? gainDb : 0)), 0.52);

    let maxPeak = 0;
    for (let i = 0; i < peaks.length; i++) {
      if (peaks[i] > maxPeak) maxPeak = peaks[i];
    }
    const normBase = maxPeak > 0.008 ? maxPeak : 1;

    const trackCfg = getTrackCfg(trackIndex);
    ctx.fillStyle = isDark ? trackCfg.colorDark : trackCfg.colorLight;
    const useRound = typeof ctx.roundRect === 'function' && numBars <= 64;

    let transientBar = -1;
    for (let b = 0; b < numBars; b++) {
      const x = 1 + b * step;
      const frac = numBars > 1 ? (b / (numBars - 1)) : 0;
      const startIdx = Math.floor((b / numBars) * peaks.length);
      const endIdx = Math.min(peaks.length, Math.max(startIdx + 1, Math.floor(((b + 1) / numBars) * peaks.length)));
      let pVal = 0;
      for (let pi = startIdx; pi < endIdx; pi++) {
        if (peaks[pi] > pVal) pVal = peaks[pi];
      }
      if (transientBar < 0 && maxPeak > 0.04 && pVal >= 0.75 * maxPeak) {
        transientBar = b;
      }
      const norm = Math.min(1, pVal / normBase);
      const shaped = norm > 0.0006 ? Math.pow(norm, 0.36) : 0;
      const env = sampleClipEnvelopeGain(clipMeta, frac);
      const rawAmp = shaped * gainScale * env;
      const barH = rawAmp < 0.015 ? 0.75 : Math.max(1.2, Math.min(1, rawAmp) * maxBarHeight);

      const topY = centerY - barH;
      const totalH = barH * 2;

      if (useRound && barH > 1.2) {
        const r = Math.min(barWidth / 2, barH);
        ctx.beginPath();
        ctx.roundRect(x, topY, barWidth, totalH, r);
        ctx.fill();
      } else {
        ctx.fillRect(x, topY, barWidth, totalH);
      }
    }

    // Draw crisp transient marker line for visual beat calibration
    if (transientBar >= 0 && numBars > 2) {
      const tx = 1 + transientBar * step + barWidth / 2;
      ctx.save();
      ctx.fillStyle = isDark ? 'rgba(255, 255, 255, 0.72)' : 'rgba(17, 24, 20, 0.58)';
      ctx.fillRect(tx - 0.5, 1, 1, h - 2);
      ctx.restore();
    }
  }

  function renderRuler(rulerEl, totalDuration, pps) {
    if (!rulerEl) return;
    const renderWidth = getRenderWidth();
    const evSig = (state.stageEvents || []).map((e) => (e.t != null ? e.t : e.time) + ':' + (e.label || '')).join('|');
    const rKey = renderWidth + '|' + pps + '|' + getActiveFps() + '|' + evSig;
    if (state.lastRulerKey === rKey && rulerEl.childNodes.length > 0) return;
    state.lastRulerKey = rKey;
    rulerEl.innerHTML = '';
    rulerEl.style.width = renderWidth + 'px';

    const renderDuration = renderWidth / pps;
    const fps = getActiveFps();
    const { majorStep, subdivisions, minorStep, isFrameMode } = getAdaptiveRulerSteps(pps, fps);
    const maxTicks = Math.min(4000, Math.ceil((renderDuration + 1e-6) / minorStep));
    const frag = document.createDocumentFragment();

    for (let i = 0; i <= maxTicks; i++) {
      const t = i * minorStep;
      if (t > renderDuration + 1e-4) break;
      const isMajor = (i % subdivisions) === 0;
      const totalFrames = Math.round(t * fps);
      const isSecondBoundary = isFrameMode && (totalFrames % fps === 0);
      const x = t * pps;

      const tick = document.createElement('div');
      tick.className = 'tl-ruler-tick ' + (isMajor ? 'major' : 'minor') + (isSecondBoundary ? ' is-sec-mark' : '');
      tick.style.left = x + 'px';
      frag.appendChild(tick);

      if (isMajor) {
        const lbl = document.createElement('span');
        lbl.className = 'tl-ruler-label' + (isFrameMode && !isSecondBoundary ? ' is-frame-label' : '');
        lbl.style.left = x + 'px';
        lbl.textContent = formatRulerLabel(t, majorStep, fps);
        frag.appendChild(lbl);
      }
    }

    // Event beat markers synchronized to video events (1..N)
    if (Array.isArray(state.stageEvents) && state.stageEvents.length) {
      state.stageEvents.forEach((ev, idx) => {
        if (typeof ev.t !== 'number') return;
        const marker = document.createElement('button');
        marker.type = 'button';
        marker.className = 'tl-event-marker';
        marker.style.left = (ev.t * pps) + 'px';
        marker.textContent = String(idx + 1);
        marker.title = (idx + 1) + ' · ' + (ev.label || ev.id) + ' (' + ev.t.toFixed(2) + 's · f' + Math.round(ev.t * fps) + ')';
        marker.addEventListener('pointerdown', (e) => {
          e.stopPropagation();
          seek(ev.t);
        });
        frag.appendChild(marker);
      });
    }

    rulerEl.appendChild(frag);
  }

  const SVG_GRIP = '<svg viewBox="0 0 8 14" width="7" height="12" fill="currentColor" aria-hidden="true"><circle cx="2" cy="2.5" r="1.15"/><circle cx="6" cy="2.5" r="1.15"/><circle cx="2" cy="7" r="1.15"/><circle cx="6" cy="7" r="1.15"/><circle cx="2" cy="11.5" r="1.15"/><circle cx="6" cy="11.5" r="1.15"/></svg>';
  const SVG_EYE_ON = '<svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M1 12s4-7 11-7 11 7 11 7-4 7-11 7-11-7-11-7z"/><circle cx="12" cy="12" r="3"/></svg>';
  const SVG_EYE_OFF = '<svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M17.94 17.94A10.94 10.94 0 0 1 12 19c-7 0-11-7-11-7a21.77 21.77 0 0 1 5.06-5.94"/><path d="M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a21.8 21.8 0 0 1-2.16 3.19"/><line x1="1" y1="1" x2="23" y2="23"/></svg>';
  const SVG_SPK_ON = '<svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"/><path d="M15.54 8.46a5 5 0 0 1 0 7.07"/></svg>';
  const SVG_SPK_OFF = '<svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"/><line x1="22" y1="9" x2="16" y2="15"/><line x1="16" y1="9" x2="22" y2="15"/></svg>';

  function updateLevelMeters(playheadSec) {
    if (!state.dom.laneHeaders) return;
    const isPlaying = state.isPlaying;
    state.tracks.forEach((track, idx) => {
      const header = state.dom.laneHeaders.querySelector('.tl-lane-header[data-track-index="' + idx + '"]');
      if (!header) return;
      const fillL = header.querySelector('.tl-meter-l .tl-meter-fill');
      const fillR = header.querySelector('.tl-meter-r .tl-meter-fill');
      if (!fillL || !fillR) return;

      if (!isPlaying || track.muted || !track.visible) {
        fillL.style.height = '0%';
        fillR.style.height = '0%';
        return;
      }

      let peakVal = 0;
      for (const clip of state.clips) {
        if ((clip.track || 0) !== idx || clip.muted) continue;
        if (playheadSec < clip.startTime || playheadSec > clip.startTime + clip.duration) continue;
        const linGain = dbToLinear(typeof clip.gainDb === 'number' ? clip.gainDb : 0);
        if (clip.peaks && clip.peaks.length) {
          const frac = Math.max(0, Math.min(0.999, (playheadSec - clip.startTime) / Math.max(0.001, clip.duration)));
          const bin = Math.floor(frac * clip.peaks.length);
          peakVal = Math.max(peakVal, (clip.peaks[bin] || 0) * track.volume * linGain);
        }
      }
      const pctL = Math.min(100, Math.round(peakVal * 100));
      const pctR = Math.min(100, Math.round(peakVal * 94));
      fillL.style.height = pctL + '%';
      fillR.style.height = pctR + '%';
    });
  }

  // Render Lane Headers
  function renderLaneHeaders(laneHeadersEl) {
    if (!laneHeadersEl) return;
    laneHeadersEl.innerHTML = '';
    const isDark = isCurrentDarkTheme();

    state.tracks.forEach((track, idx) => {
      const header = document.createElement('div');
      header.className = 'tl-lane-header' + (!track.visible ? ' is-hidden-lane' : '') + (track.muted ? ' is-muted-lane' : '');
      header.dataset.trackIndex = String(idx);
      const trackCfg = getTrackCfg(idx);
      const accent = isDark ? trackCfg.colorDark : trackCfg.colorLight;
      const volPct = Math.round(track.volume * 100);
      header.style.setProperty('--lane-accent', accent);
      header.style.setProperty('--vol-pct', volPct + '%');

      header.innerHTML = `
        <span class="tl-lane-handle" title="${track.name || ('Track ' + track.label)}">${SVG_GRIP}</span>
        <span class="tl-lane-num" title="${track.name || ('Track ' + track.label)}">${track.label}</span>
        <button type="button" class="tl-lane-btn tl-eye-btn ${track.visible ? 'on' : 'off'}" title="${track.visible ? 'Hide lane' : 'Show lane'}">
          ${track.visible ? SVG_EYE_ON : SVG_EYE_OFF}
        </button>
        <button type="button" class="tl-lane-btn tl-spk-btn ${track.muted ? 'muted' : 'on'}" title="${track.muted ? 'Unmute lane' : 'Mute lane'}">
          ${track.muted ? SVG_SPK_OFF : SVG_SPK_ON}
        </button>
        <input type="range" class="tl-lane-vol" min="0" max="1" step="0.05" value="${track.volume}" title="Volume ${volPct}%">
        <div class="tl-level-meter" title="Track level">
          <span class="tl-meter-bar tl-meter-l"><span class="tl-meter-fill"></span></span>
          <span class="tl-meter-bar tl-meter-r"><span class="tl-meter-fill"></span></span>
        </div>
      `;

      // Event handlers
      const eyeBtn = header.querySelector('.tl-eye-btn');
      eyeBtn.addEventListener('click', () => {
        track.visible = !track.visible;
        eyeBtn.className = 'tl-lane-btn tl-eye-btn ' + (track.visible ? 'on' : 'off');
        eyeBtn.innerHTML = track.visible ? SVG_EYE_ON : SVG_EYE_OFF;
        eyeBtn.title = track.visible ? 'Hide lane' : 'Show lane';
        header.classList.toggle('is-hidden-lane', !track.visible);
        persistState();
        renderLanes();
      });

      const spkBtn = header.querySelector('.tl-spk-btn');
      spkBtn.addEventListener('click', () => {
        track.muted = !track.muted;
        spkBtn.className = 'tl-lane-btn tl-spk-btn ' + (track.muted ? 'muted' : 'on');
        spkBtn.innerHTML = track.muted ? SVG_SPK_OFF : SVG_SPK_ON;
        spkBtn.title = track.muted ? 'Unmute lane' : 'Mute lane';
        header.classList.toggle('is-muted-lane', track.muted);
        persistState();
      });

      const volInput = header.querySelector('.tl-lane-vol');
      volInput.addEventListener('input', (e) => {
        track.volume = parseFloat(e.target.value);
        const pct = Math.round(track.volume * 100);
        volInput.title = 'Volume ' + pct + '%';
        header.style.setProperty('--vol-pct', pct + '%');
        persistState();
      });

      laneHeadersEl.appendChild(header);
    });
  }

  const HOVER_EXPAND_DELAY_MS = 1200;

  function clearHoverTimers() {
    if (state.hoverExpandTimerId) {
      clearTimeout(state.hoverExpandTimerId);
      state.hoverExpandTimerId = null;
    }
    if (state.hoverRedrawTimerId) {
      clearTimeout(state.hoverRedrawTimerId);
      state.hoverRedrawTimerId = null;
    }
  }

  function redrawClipCanvasEl(clipEl, clip) {
    if (!clipEl || !clip || !clip.peaks) return;
    const canvas = clipEl.querySelector('.tl-clip-canvas');
    if (canvas) {
      drawWaveformOnCanvas(canvas, clip.peaks, clip.track || 0, isCurrentDarkTheme(), clip.gainDb, clip);
    }
  }

  function collapseHoverExpand(targetEl, immediate) {
    clearHoverTimers();
    const el = targetEl || state.hoverExpandedClipEl;
    if (!el) return;
    if (el.dataset.baseLeft !== undefined) el.style.left = el.dataset.baseLeft;
    if (el.dataset.baseWidth !== undefined) el.style.width = el.dataset.baseWidth;
    if (el.dataset.wasNarrow === '1') el.classList.add('is-narrow');
    if (el.dataset.wasGainHidden === '1') el.classList.add('is-gain-hidden');
    el.classList.remove('is-hover-expanded', 'is-expand-down', 'is-expand-center', 'is-expand-up');
    delete el.dataset.collapseOnUp;
    if (state.hoverExpandedClipEl === el) state.hoverExpandedClipEl = null;

    const idx = parseInt(el.dataset.index, 10);
    const clip = (!Number.isNaN(idx) && state.clips[idx]) ? state.clips[idx] : null;
    if (immediate) {
      redrawClipCanvasEl(el, clip);
    } else if (clip) {
      state.hoverRedrawTimerId = setTimeout(() => {
        state.hoverRedrawTimerId = null;
        if (el.isConnected && !el.classList.contains('is-hover-expanded')) {
          redrawClipCanvasEl(el, clip);
        }
      }, 250);
    }
  }

  function expandTileForHover(clipEl, clip) {
    if (!clipEl || !clipEl.isConnected || state.isInteracting || !clip) return;
    if (state.hoverExpandedClipEl && state.hoverExpandedClipEl !== clipEl) {
      collapseHoverExpand(state.hoverExpandedClipEl, true);
    }
    const lanes = state.dom.lanesContainer ? Array.from(state.dom.lanesContainer.querySelectorAll('.tl-lane')) : [];
    const visIdx = lanes.indexOf(clipEl.parentElement);
    const dirClass = (lanes.length <= 1 || visIdx <= 0)
      ? 'is-expand-down'
      : (visIdx >= lanes.length - 1 ? 'is-expand-up' : 'is-expand-center');

    const baseLeft = (clip.startTime || 0) * state.pixelsPerSecond;
    const baseWidth = Math.max(8, (clip.duration || 0.2) * state.pixelsPerSecond);
    const expWidth = baseWidth < 210
      ? Math.min(280, Math.max(180, Math.round(baseWidth * 2)))
      : Math.round(baseWidth * 1.12);
    const expLeft = Math.max(0, Math.round(baseLeft - (expWidth - baseWidth) / 2));

    clipEl.dataset.baseLeft = baseLeft + 'px';
    clipEl.dataset.baseWidth = baseWidth + 'px';
    clipEl.dataset.wasNarrow = clipEl.classList.contains('is-narrow') ? '1' : '0';
    clipEl.dataset.wasGainHidden = clipEl.classList.contains('is-gain-hidden') ? '1' : '0';

    clipEl.classList.remove('is-narrow', 'is-gain-hidden', 'is-expand-down', 'is-expand-center', 'is-expand-up');
    clipEl.classList.add('is-hover-expanded', dirClass);
    clipEl.style.left = expLeft + 'px';
    clipEl.style.width = expWidth + 'px';
    state.hoverExpandedClipEl = clipEl;

    redrawClipCanvasEl(clipEl, clip);
    state.hoverRedrawTimerId = setTimeout(() => {
      state.hoverRedrawTimerId = null;
      if (clipEl.isConnected && clipEl.classList.contains('is-hover-expanded')) {
        redrawClipCanvasEl(clipEl, clip);
      }
    }, 250);
  }

  // Render Lanes and multi-track clips
  function renderLanes() {
    collapseHoverExpand(null, true);
    if (!state.dom.lanesContainer) return;
    state.dom.lanesContainer.innerHTML = '';
    const renderWidth = getRenderWidth();
    if (state.dom.canvasWrap) state.dom.canvasWrap.style.width = renderWidth + 'px';
    state.dom.lanesContainer.style.width = renderWidth + 'px';
    const isDark = isCurrentDarkTheme();
    const fps = getActiveFps();
    const showFrameGrid = state.pixelsPerSecond >= 360;
    state.dom.lanesContainer.classList.toggle('is-frame-grid', showFrameGrid);
    if (showFrameGrid) {
      state.dom.lanesContainer.style.setProperty('--tl-frame-w', (state.pixelsPerSecond / fps).toFixed(3) + 'px');
      state.dom.lanesContainer.style.setProperty('--tl-sec-w', state.pixelsPerSecond.toFixed(3) + 'px');
    }

    state.tracks.forEach((track, trackIdx) => {
      const lane = document.createElement('div');
      lane.className = 'tl-lane track-' + trackIdx + (!track.visible ? ' is-hidden-lane' : '');
      lane.dataset.track = String(trackIdx);
      lane.style.width = renderWidth + 'px';
      if (!track.visible) {
        lane.style.opacity = '0.32';
        lane.style.pointerEvents = 'none';
        state.dom.lanesContainer.appendChild(lane);
        return;
      }

      // Drop support for dragging clips between tracks
      lane.addEventListener('dragover', (e) => e.preventDefault());

      state.dom.lanesContainer.appendChild(lane);

      // Render clips on this track
      const trackClips = state.clips
        .map((clip, originalIndex) => ({ clip, originalIndex }))
        .filter(item => (item.clip.track || 0) === trackIdx);

      trackClips.forEach(({ clip, originalIndex }) => {
        const clipEl = createClipElement(clip, originalIndex, trackIdx, isDark);
        lane.appendChild(clipEl);
      });
    });
  }

  function formatClipMetaText(clip) {
    const g = clampGainDb(typeof clip.gainDb === 'number' ? clip.gainDb : 0);
    if (Math.abs(g) < 0.05) return clip.duration.toFixed(2) + 's';
    return clip.duration.toFixed(2) + 's · ' + (g > 0 ? '+' : '') + g.toFixed(1).replace(/\.0$/, '') + 'dB';
  }

  function buildEnvelopeSvgMarkup(clip, dur) {
    const fInSec = Math.max(0, Math.min(dur, (Number(clip.fadeInMs) || 0) / 1000));
    const fOutSec = Math.max(0, Math.min(dur, (Number(clip.fadeOutMs) || 0) / 1000));
    const inPct = Math.min(96, (fInSec / dur) * 100);
    const outPct = Math.min(96, (fOutSec / dur) * 100);
    let svgParts = '';
    if (inPct > 0.2) {
      const cx = (inPct * 0.42).toFixed(2);
      const ix = inPct.toFixed(2);
      svgParts += `<path d="M 0 0 L ${ix} 0 Q ${cx} 12 0 40 Z" fill="rgba(0,0,0,0.44)"/>` +
        `<path d="M 0 40 Q ${cx} 12 ${ix} 0" fill="none" stroke="rgba(255,255,255,0.92)" stroke-width="1.8" vector-effect="non-scaling-stroke"/>`;
    }
    if (outPct > 0.2) {
      const xOut = Math.max(0, 100 - outPct);
      const cx = (100 - outPct * 0.42).toFixed(2);
      const ox = xOut.toFixed(2);
      svgParts += `<path d="M ${ox} 0 L 100 0 L 100 40 Q ${cx} 12 ${ox} 0 Z" fill="rgba(0,0,0,0.44)"/>` +
        `<path d="M ${ox} 0 Q ${cx} 12 100 40" fill="none" stroke="rgba(255,255,255,0.92)" stroke-width="1.8" vector-effect="non-scaling-stroke"/>`;
    }
    const kfs = Array.isArray(clip.keyframes) && clip.keyframes.length ? clip.keyframes.slice().sort((a, b) => a.t - b.t) : null;
    if (kfs) {
      const baseY = (gainDbToPercent(typeof clip.gainDb === 'number' ? clip.gainDb : 0) * 0.4);
      const polyPts = [`0,${(kfs[0].t <= 0.001 ? gainDbToPercent(kfs[0].gainDb) * 0.4 : baseY).toFixed(2)}`];
      for (const k of kfs) {
        const kx = Math.max(0, Math.min(100, (k.t / dur) * 100));
        const ky = gainDbToPercent(k.gainDb) * 0.4;
        polyPts.push(`${kx.toFixed(2)},${ky.toFixed(2)}`);
      }
      const lastY = (kfs[kfs.length - 1].t >= dur - 0.001 ? gainDbToPercent(kfs[kfs.length - 1].gainDb) * 0.4 : baseY);
      polyPts.push(`100,${lastY.toFixed(2)}`);
      svgParts += `<polyline points="${polyPts.join(' ')}" fill="none" stroke="#FFD43B" stroke-width="1.6" vector-effect="non-scaling-stroke" opacity="0.9"/>`;
    }
    return { svgParts, inPct, outPct };
  }

  function renderClipEnvelopeDOM(clipEl, clip, index) {
    if (!clipEl || !clip) return;
    const dur = Math.max(0.05, Number(clip.duration) || 0.25);
    const { svgParts, inPct, outPct } = buildEnvelopeSvgMarkup(clip, dur);

    const envSvg = clipEl.querySelector('.tl-clip-env');
    if (envSvg) envSvg.innerHTML = svgParts;

    const inHandle = clipEl.querySelector('.tl-fade-handle.in');
    if (inHandle) {
      inHandle.style.left = Math.max(4, Math.min(94, inPct)) + '%';
      inHandle.classList.toggle('has-fade', (clip.fadeInMs || 0) > 0);
      inHandle.title = `Drag Fade In (${Math.round(clip.fadeInMs || 0)} ms)`;
    }
    const outHandle = clipEl.querySelector('.tl-fade-handle.out');
    if (outHandle) {
      outHandle.style.left = Math.max(6, Math.min(96, 100 - outPct)) + '%';
      outHandle.classList.toggle('has-fade', (clip.fadeOutMs || 0) > 0);
      outHandle.title = `Drag Fade Out (${Math.round(clip.fadeOutMs || 0)} ms)`;
    }

    const waveArea = clipEl.querySelector('.tl-clip-wave-area');
    if (waveArea) {
      waveArea.querySelectorAll('.tl-kf-anchor, .tl-kf-diamond').forEach(el => el.remove());
      const kfs = Array.isArray(clip.keyframes) ? clip.keyframes : [];
      kfs.forEach((kf, kfIdx) => {
        const leftPct = Math.max(3, Math.min(97, (kf.t / dur) * 100));
        const topPct = gainDbToPercent(kf.gainDb);
        const isActiveKf = state.selectedKeyframe &&
          state.selectedKeyframe.clipIndex === index &&
          state.selectedKeyframe.kfIndex === kfIdx;

        const anchor = document.createElement('div');
        anchor.className = 'tl-kf-anchor' + (isActiveKf ? ' is-active-kf' : '');
        anchor.style.left = leftPct + '%';
        anchor.style.top = topPct.toFixed(1) + '%';

        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'tl-kf-diamond';
        btn.title = `Keyframe ${(clip.startTime + kf.t).toFixed(2)}s · ${formatGainDb(kf.gainDb)} (Drag · Right-click, × or Del to delete)`;

        const delBtn = document.createElement('button');
        delBtn.type = 'button';
        delBtn.className = 'tl-kf-del-btn' + (topPct < 30 ? ' flip-below' : '') + (leftPct > 78 ? ' flip-left' : '');
        delBtn.textContent = '×';
        delBtn.title = 'Delete keyframe';
        delBtn.setAttribute('aria-label', 'Delete keyframe');
        delBtn.addEventListener('pointerdown', (e) => e.stopPropagation());
        delBtn.addEventListener('click', (e) => {
          e.stopPropagation();
          removeClipKeyframe(index, kfIdx);
        });

        btn.addEventListener('contextmenu', (e) => {
          e.preventDefault();
          e.stopPropagation();
          removeClipKeyframe(index, kfIdx);
        });
        btn.addEventListener('dblclick', (e) => {
          e.stopPropagation();
          removeClipKeyframe(index, kfIdx);
        });
        btn.addEventListener('pointerdown', (e) => {
          if (e.button === 2) {
            e.stopPropagation();
            return;
          }
          if (e.button !== 0) return;
          e.stopPropagation();
          state.selectedKeyframe = { clipIndex: index, kfIndex };
          selectClip(index, clipEl);
          waveArea.querySelectorAll('.tl-kf-anchor').forEach((el, ai) => {
            el.classList.toggle('is-active-kf', ai === kfIdx);
          });
          try { btn.focus({ preventScroll: true }); } catch (_) {}
          snapshotHistory();
          state.isInteracting = true;
          btn.classList.add('is-dragging');
          const waveRect = waveArea.getBoundingClientRect();
          function onMove(ev) {
            const rx = Math.max(0, Math.min(1, (ev.clientX - waveRect.left) / Math.max(12, waveRect.width)));
            const ry = Math.max(0, Math.min(1, (ev.clientY - waveRect.top) / Math.max(12, waveRect.height)));
            const nextT = Math.round(rx * dur * 1000) / 1000;
            const rawDb = MAX_GAIN_DB - ry * (MAX_GAIN_DB - MIN_GAIN_DB);
            const nextDb = clampGainDb(Math.abs(rawDb) < 0.35 ? 0 : rawDb);
            kf.t = nextT;
            kf.gainDb = nextDb;
            const nx = Math.max(3, Math.min(97, (nextT / dur) * 100));
            const ny = gainDbToPercent(nextDb);
            anchor.style.left = nx + '%';
            anchor.style.top = ny.toFixed(1) + '%';
            delBtn.classList.toggle('flip-below', ny < 30);
            delBtn.classList.toggle('flip-left', nx > 78);
            if (envSvg) {
              envSvg.innerHTML = buildEnvelopeSvgMarkup(clip, dur).svgParts;
            }
            const canvas = clipEl.querySelector('.tl-clip-canvas');
            if (canvas && clip.peaks) drawWaveformOnCanvas(canvas, clip.peaks, clip.track || 0, isCurrentDarkTheme(), clip.gainDb, clip);
          }
          function onUp() {
            state.isInteracting = false;
            btn.classList.remove('is-dragging');
            window.removeEventListener('pointermove', onMove);
            window.removeEventListener('pointerup', onUp);
            if (Array.isArray(clip.keyframes)) {
              const movedKf = kf;
              clip.keyframes.sort((a, b) => a.t - b.t);
              state.selectedKeyframe = { clipIndex: index, kfIndex: clip.keyframes.indexOf(movedKf) };
            }
            renderClipEnvelopeDOM(clipEl, clip, index);
            persistState();
            notifyClipChange('keyframe', clip);
            if (clipEl.dataset.collapseOnUp === '1' && state.hoveredClipEl !== clipEl) {
              collapseHoverExpand(clipEl);
            }
          }
          window.addEventListener('pointermove', onMove);
          window.addEventListener('pointerup', onUp);
        });
        anchor.appendChild(btn);
        anchor.appendChild(delBtn);
        waveArea.appendChild(anchor);
      });
    }
  }

  function applyClipGainDOM(index, isDark) {
    const clip = state.clips[index];
    if (!clip) return;
    const gainDb = clampGainDb(typeof clip.gainDb === 'number' ? clip.gainDb : 0);
    clip.gainDb = gainDb;
    const themeDark = typeof isDark === 'boolean' ? isDark : isCurrentDarkTheme();

    if (state.dom.lanesContainer) {
      const clipEl = state.dom.lanesContainer.querySelector('.tl-clip[data-index="' + index + '"]');
      if (clipEl) {
        clipEl.classList.toggle('has-gain', Math.abs(gainDb) >= 0.05);
        clipEl.title = clip.name + ' (' + formatGainDb(gainDb) + ')';
        const durEl = clipEl.querySelector('.tl-clip-dur');
        if (durEl) durEl.textContent = formatClipMetaText(clip);
        const lineEl = clipEl.querySelector('.tl-clip-gain-line');
        if (lineEl) lineEl.style.top = gainDbToPercent(gainDb).toFixed(1) + '%';
        const badgeEl = clipEl.querySelector('.tl-clip-gain-badge');
        if (badgeEl) badgeEl.textContent = formatGainDb(gainDb);
        renderClipEnvelopeDOM(clipEl, clip, index);
        const canvas = clipEl.querySelector('.tl-clip-canvas');
        if (canvas && clip.peaks) {
          drawWaveformOnCanvas(canvas, clip.peaks, clip.track || 0, themeDark, gainDb, clip);
        }
      }
    }

    if (state.selectedClipIndex === index && state.dom.popover && state.dom.popover.style.display !== 'none') {
      const slider = state.dom.popover.querySelector('#tlPopGainSlider');
      const valBtn = state.dom.popover.querySelector('#tlPopGainReset');
      if (slider) slider.value = String(gainDb);
      if (valBtn) {
        valBtn.textContent = formatGainDb(gainDb);
        valBtn.classList.toggle('is-modified', Math.abs(gainDb) >= 0.05);
      }
    }
  }

  function setClipGain(index, gainDb, opts) {
    const clip = state.clips[index];
    if (!clip) return null;
    if (!(opts && opts.skipHistory)) snapshotHistory();
    clip.gainDb = clampGainDb(gainDb);
    applyClipGainDOM(index);
    if (!(opts && opts.skipPersist)) persistState();
    if (!(opts && opts.skipNotify)) notifyClipChange('gain', clip);
    else notifyClipLiveUpdate('gain', index, clip);
    return clip.gainDb;
  }

  function setClipFades(index, fadeInMs, fadeOutMs, opts) {
    const clip = state.clips[index];
    if (!clip) return null;
    if (!(opts && opts.skipHistory)) snapshotHistory();
    if (fadeInMs !== undefined) clip.fadeInMs = clampFadeMs(fadeInMs);
    if (fadeOutMs !== undefined) clip.fadeOutMs = clampFadeMs(fadeOutMs);
    if (state.dom.lanesContainer) {
      const clipEl = state.dom.lanesContainer.querySelector('.tl-clip[data-index="' + index + '"]');
      if (clipEl) {
        renderClipEnvelopeDOM(clipEl, clip, index);
        const canvas = clipEl.querySelector('.tl-clip-canvas');
        if (canvas && clip.peaks) drawWaveformOnCanvas(canvas, clip.peaks, clip.track || 0, isCurrentDarkTheme(), clip.gainDb, clip);
      }
    }
    if (!(opts && opts.skipPersist)) persistState();
    if (!(opts && opts.skipNotify)) notifyClipChange('fade', clip);
    else notifyClipLiveUpdate('fade', index, clip);
    return { fadeInMs: clip.fadeInMs, fadeOutMs: clip.fadeOutMs };
  }

  function setClipMuted(index, muted, opts) {
    const clip = state.clips[index];
    if (!clip) return null;
    if (!(opts && opts.skipHistory)) snapshotHistory();
    clip.muted = !!muted;
    if (state.dom.lanesContainer) {
      const el = state.dom.lanesContainer.querySelector('.tl-clip[data-index="' + index + '"]');
      if (el) el.classList.toggle('is-muted', clip.muted);
    }
    if (!(opts && opts.skipPersist)) persistState();
    if (!(opts && opts.skipNotify)) notifyClipChange('mute', clip);
    return clip.muted;
  }

  function setClipVoiceFx(index, presetId, opts) {
    const clip = state.clips[index];
    if (!clip) return null;
    if (!(opts && opts.skipHistory)) snapshotHistory();
    clip.voiceFx = VOICE_FX_PRESETS[presetId] ? presetId : 'none';
    if (!(opts && opts.skipPersist)) persistState();
    if (!(opts && opts.skipNotify)) notifyClipChange('voiceFx', clip);
    return clip.voiceFx;
  }

  function addClipKeyframe(index, localTimeSec, gainDb, opts) {
    const clip = state.clips[index];
    if (!clip) return null;
    if (!(opts && opts.skipHistory)) snapshotHistory();
    if (!Array.isArray(clip.keyframes)) clip.keyframes = [];
    const t = Math.round(Math.max(0, Math.min(clip.duration || 0, Number(localTimeSec) || 0)) * 1000) / 1000;
    const g = clampGainDb(gainDb);
    const existing = clip.keyframes.findIndex(k => Math.abs(k.t - t) < 0.04);
    if (existing >= 0) clip.keyframes[existing].gainDb = g;
    else clip.keyframes.push({ t, gainDb: g });
    clip.keyframes.sort((a, b) => a.t - b.t);
    if (state.dom.lanesContainer) {
      const clipEl = state.dom.lanesContainer.querySelector('.tl-clip[data-index="' + index + '"]');
      if (clipEl) {
        renderClipEnvelopeDOM(clipEl, clip, index);
        const canvas = clipEl.querySelector('.tl-clip-canvas');
        if (canvas && clip.peaks) drawWaveformOnCanvas(canvas, clip.peaks, clip.track || 0, isCurrentDarkTheme(), clip.gainDb, clip);
      }
    }
    if (!(opts && opts.skipPersist)) persistState();
    if (!(opts && opts.skipNotify)) notifyClipChange('keyframe', clip);
    return clip.keyframes.slice();
  }

  function removeClipKeyframe(index, kfIndex, opts) {
    const clip = state.clips[index];
    if (!clip || !Array.isArray(clip.keyframes)) return null;
    if (kfIndex < 0 || kfIndex >= clip.keyframes.length) return clip.keyframes.slice();
    if (!(opts && opts.skipHistory)) snapshotHistory();
    clip.keyframes.splice(kfIndex, 1);
    if (state.selectedKeyframe && state.selectedKeyframe.clipIndex === index) {
      state.selectedKeyframe = { clipIndex: -1, kfIndex: -1 };
    }
    if (state.dom.lanesContainer) {
      const clipEl = state.dom.lanesContainer.querySelector('.tl-clip[data-index="' + index + '"]');
      if (clipEl) {
        renderClipEnvelopeDOM(clipEl, clip, index);
        const canvas = clipEl.querySelector('.tl-clip-canvas');
        if (canvas && clip.peaks) drawWaveformOnCanvas(canvas, clip.peaks, clip.track || 0, isCurrentDarkTheme(), clip.gainDb, clip);
      }
    }
    if (!(opts && opts.skipPersist)) persistState();
    if (!(opts && opts.skipNotify)) notifyClipChange('keyframe', clip);
    return clip.keyframes.slice();
  }

  function createClipElement(clip, index, trackIdx, isDark) {
    const gainDb = clampGainDb(typeof clip.gainDb === 'number' ? clip.gainDb : 0);
    clip.gainDb = gainDb;

    const clipEl = document.createElement('div');
    clipEl.className = 'tl-clip track-' + trackIdx +
      (state.selectedClipIndex === index ? ' is-selected' : '') +
      (clip.isDetailExpanded ? ' is-detail-expanded' : '') +
      (Math.abs(gainDb) >= 0.05 ? ' has-gain' : '') +
      (clip.muted ? ' is-muted' : '');
    clipEl.dataset.index = String(index);
    clipEl.dataset.clipId = String(clip.eventId || clip.id || ('clip-' + index));
    clipEl.dataset.role = String(clip.planRole || (clip.layerType === 'music' ? 'music' : 'sfx'));
    clipEl.dataset.locked = 'false';
    clipEl.dataset.startS = Number(clip.startTime || 0).toFixed(3);
    clipEl.title = clip.name + ' (' + formatGainDb(gainDb) + ')';

    const pps = state.pixelsPerSecond;
    const leftPx = clip.startTime * pps;
    const widthPx = clip.duration * pps;

    clipEl.style.left = leftPx + 'px';
    clipEl.style.width = widthPx + 'px';
    if (widthPx < 65) {
      clipEl.classList.add('is-narrow');
    }
    if (widthPx < 24) {
      clipEl.classList.add('is-gain-hidden');
    }

    const trackCfg = getTrackCfg(trackIdx);
    clipEl.style.setProperty('--clip-accent', isDark ? trackCfg.colorDark : trackCfg.colorLight);
    clipEl.style.setProperty('--clip-bg', isDark ? trackCfg.bgDark : trackCfg.bgLight);
    clipEl.style.setProperty('--clip-border', isDark ? trackCfg.borderDark : trackCfg.borderLight);

    clipEl.innerHTML = `
      <div class="tl-clip-handle tl-handle-left" title="Trim start">
        <span class="tl-handle-grip"></span>
      </div>
      <div class="tl-clip-content">
        <div class="tl-clip-head">
          <span class="tl-clip-label">${clip.name}</span>
          <span class="tl-clip-dur">${formatClipMetaText(clip)}</span>
          <button type="button" class="tl-clip-kf-btn" title="Add Keyframe ◇ at playhead">+◇</button>
        </div>
        <div class="tl-clip-wave-area">
          <canvas class="tl-clip-canvas"></canvas>
          <svg class="tl-clip-env" viewBox="0 0 100 40" preserveAspectRatio="none"></svg>
          <div class="tl-clip-gain-wrap" title="Drag vertically for dB gain · Double-click wave to add Keyframe ◇">
            <div class="tl-clip-gain-line" style="top: ${gainDbToPercent(gainDb).toFixed(1)}%">
              <span class="tl-clip-gain-handle"></span>
              <span class="tl-clip-gain-badge">${formatGainDb(gainDb)}</span>
            </div>
          </div>
          <button type="button" class="tl-fade-handle in" title="Drag Fade In"></button>
          <button type="button" class="tl-fade-handle out" title="Drag Fade Out"></button>
        </div>
      </div>
      <div class="tl-clip-handle tl-handle-right" title="Trim end">
        <span class="tl-handle-grip"></span>
      </div>
      <button type="button" class="tl-clip-expand-grip" title="${clip.isDetailExpanded ? 'Collapse clip detail' : 'Expand clip detail'}">
        <svg viewBox="0 0 24 24" width="8" height="8" fill="currentColor"><path d="M12 16l-6-6h12z"/></svg>
      </button>
    `;

    const canvas = clipEl.querySelector('.tl-clip-canvas');
    renderClipEnvelopeDOM(clipEl, clip, index);

    // Async decode and draw peaks only if visible (scroll redraw fills off-screen clips on demand)
    const sizeHint = {
      w: Math.max(16, widthPx - 8),
      h: Math.max(14, (state.laneHeight || DEFAULT_LANE_H) - 18)
    };
    const vp = state.dom.scrollViewport;
    const isVisible = !vp || vp.clientWidth <= 0 ||
      ((leftPx + widthPx >= vp.scrollLeft - 140) && (leftPx <= vp.scrollLeft + vp.clientWidth + 140));
    if (isVisible) {
      getClipPeaks(clip, Math.min(600, Math.max(30, Math.floor(widthPx / 2))))
        .then(peaks => {
          clip.peaks = peaks;
          drawWaveformOnCanvas(canvas, peaks, trackIdx, isDark, clip.gainDb, clip, sizeHint);
          canvas.dataset.drawnKey = pps + '|' + isDark + '|' + clip.gainDb + '|' + (clip.fadeInMs || 0) + '|' + (clip.fadeOutMs || 0) + '|' + sizeHint.h;
        })
        .catch(err => {
          console.warn('[SFX-TIMELINE] Could not decode clip peaks:', clip.id, err);
        });
    }

    // Quick Keyframe "+◇" pill directly on clip header
    const kfBtn = clipEl.querySelector('.tl-clip-kf-btn');
    if (kfBtn) {
      kfBtn.addEventListener('pointerdown', (e) => e.stopPropagation());
      kfBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        const dur = Math.max(0.05, Number(clip.duration) || 0.25);
        const inside = state.playheadTime >= clip.startTime && state.playheadTime <= clip.startTime + dur;
        const localT = inside ? (state.playheadTime - clip.startTime) : (dur * 0.5);
        addClipKeyframe(index, localT, clampGainDb(typeof clip.gainDb === 'number' ? clip.gainDb : 0));
      });
    }

    // Hover > 1.2s subtle 2x calibration expansion
    clipEl.addEventListener('pointerenter', () => {
      state.hoveredClipEl = clipEl;
      if (state.isInteracting) return;
      clearHoverTimers();
      state.hoverExpandTimerId = setTimeout(() => {
        state.hoverExpandTimerId = null;
        if (!state.isInteracting && state.hoveredClipEl === clipEl) {
          expandTileForHover(clipEl, clip);
        }
      }, HOVER_EXPAND_DELAY_MS);
    });
    clipEl.addEventListener('pointerleave', () => {
      if (state.hoveredClipEl === clipEl) state.hoveredClipEl = null;
      if (state.hoverExpandTimerId) {
        clearTimeout(state.hoverExpandTimerId);
        state.hoverExpandTimerId = null;
      }
      if (state.isInteracting) {
        if (clipEl.classList.contains('is-hover-expanded')) clipEl.dataset.collapseOnUp = '1';
        return;
      }
      if (clipEl.classList.contains('is-hover-expanded')) {
        state.hoverExpandTimerId = setTimeout(() => {
          state.hoverExpandTimerId = null;
          if (!state.isInteracting && state.hoveredClipEl !== clipEl) {
            collapseHoverExpand(clipEl);
          }
        }, 120);
      }
    });

    // Draggable CapCut Fade In / Fade Out corner handles inside the clip wave area
    ['in', 'out'].forEach((side) => {
      const fh = clipEl.querySelector('.tl-fade-handle.' + side);
      if (!fh) return;
      fh.addEventListener('pointerdown', (e) => {
        if (e.button !== 0) return;
        e.stopPropagation();
        selectClip(index, clipEl);
        snapshotHistory();
        state.isInteracting = true;
        fh.classList.add('is-dragging');
        const waveBox = clipEl.querySelector('.tl-clip-wave-area') || clipEl;
        const clipRect = waveBox.getBoundingClientRect();
        const dur = Math.max(0.05, Number(clip.duration) || 0.25);
        function onMove(ev) {
          const ms = side === 'in'
            ? Math.round(Math.max(0, Math.min(dur, (ev.clientX - clipRect.left) / Math.max(12, clipRect.width) * dur)) * 1000 / 50) * 50
            : Math.round(Math.max(0, Math.min(dur, (clipRect.right - ev.clientX) / Math.max(12, clipRect.width) * dur)) * 1000 / 50) * 50;
          if (side === 'in') setClipFades(index, ms, undefined, { skipHistory: true, skipPersist: true, skipNotify: true });
          else setClipFades(index, undefined, ms, { skipHistory: true, skipPersist: true, skipNotify: true });
        }
        function onUp() {
          state.isInteracting = false;
          fh.classList.remove('is-dragging');
          window.removeEventListener('pointermove', onMove);
          window.removeEventListener('pointerup', onUp);
          window.removeEventListener('pointercancel', onUp);
          persistState();
          notifyClipChange('fade', clip);
          if (clipEl.dataset.collapseOnUp === '1' && state.hoveredClipEl !== clipEl) {
            collapseHoverExpand(clipEl);
          }
        }
        window.addEventListener('pointermove', onMove);
        window.addEventListener('pointerup', onUp);
        window.addEventListener('pointercancel', onUp);
      });
    });

    // Direct vertical dB gain line drag + double-click on wave area to add Keyframe ◇ (or dblclick gain line to reset 0dB)
    const waveAreaEl = clipEl.querySelector('.tl-clip-wave-area');
    const gainLine = clipEl.querySelector('.tl-clip-gain-line');
    if (waveAreaEl) {
      waveAreaEl.addEventListener('dblclick', (e) => {
        e.stopPropagation();
        if (e.target && e.target.closest && e.target.closest('.tl-kf-anchor, .tl-kf-diamond, .tl-kf-del-btn, .tl-fade-handle')) return;
        if (e.target && e.target.closest && e.target.closest('.tl-clip-gain-line, .tl-clip-gain-handle')) {
          setClipGain(index, 0);
          return;
        }
        const waveRect = waveAreaEl.getBoundingClientRect();
        const dur = Math.max(0.05, Number(clip.duration) || 0.25);
        const rx = Math.max(0, Math.min(1, (e.clientX - waveRect.left) / Math.max(12, waveRect.width)));
        const ry = Math.max(0, Math.min(1, (e.clientY - waveRect.top) / Math.max(12, waveRect.height)));
        const rawDb = MAX_GAIN_DB - ry * (MAX_GAIN_DB - MIN_GAIN_DB);
        const snapDb = clampGainDb(Math.abs(rawDb) < 0.35 ? 0 : rawDb);
        addClipKeyframe(index, rx * dur, snapDb);
      });
    }
    if (gainLine) {
      gainLine.addEventListener('pointerdown', (e) => {
        if (e.button !== 0) return;
        e.stopPropagation();
        try { gainLine.setPointerCapture(e.pointerId); } catch (_) {}
        snapshotHistory();
        state.isInteracting = true;
        clipEl.classList.add('is-adjusting-gain');
        document.body.style.cursor = 'ns-resize';

        const startY = e.clientY;
        const initialGain = clampGainDb(typeof clip.gainDb === 'number' ? clip.gainDb : 0);

        function onMove(ev) {
          const deltaY = ev.clientY - startY;
          const rawNext = initialGain - (deltaY / 3);
          const snappedZero = Math.abs(rawNext) < 0.35 ? 0 : rawNext;
          setClipGain(index, snappedZero, { skipHistory: true, skipPersist: true, skipNotify: true });
        }

        function onUp() {
          state.isInteracting = false;
          clipEl.classList.remove('is-adjusting-gain');
          document.body.style.cursor = '';
          try { gainLine.releasePointerCapture(e.pointerId); } catch (_) {}
          window.removeEventListener('pointermove', onMove);
          window.removeEventListener('pointerup', onUp);
          window.removeEventListener('pointercancel', onUp);
          persistState();
          notifyClipChange('gain', clip);
          if (clipEl.dataset.collapseOnUp === '1' && state.hoveredClipEl !== clipEl) {
            collapseHoverExpand(clipEl);
          }
        }

        window.addEventListener('pointermove', onMove);
        window.addEventListener('pointerup', onUp);
        window.addEventListener('pointercancel', onUp);
      });
    }

    // Detail expand / collapse toggle button
    const expandGrip = clipEl.querySelector('.tl-clip-expand-grip');
    expandGrip.addEventListener('click', (e) => {
      e.stopPropagation();
      snapshotHistory();
      clip.isDetailExpanded = !clip.isDetailExpanded;
      persistState();
      renderLanes();
    });

    // Left trim handle interaction
    const leftHandle = clipEl.querySelector('.tl-handle-left');
    leftHandle.addEventListener('pointerdown', (e) => {
      e.stopPropagation();
      collapseHoverExpand(clipEl, true);
      selectClip(index, clipEl);
      try { leftHandle.setPointerCapture(e.pointerId); } catch (_) {}
      snapshotHistory();
      state.isInteracting = true;
      clipEl.classList.add('is-interacting');
      document.body.style.cursor = 'ew-resize';

      const startX = e.clientX;
      const initialStartTime = clip.startTime;
      const initialDur = clip.duration;
      const origDur = clip.originalDuration || initialDur;
      const initialTrimStart = clip.trimStart || 0;
      const fps = getActiveFps();
      const minDur = isFrameZoom() ? (1 / fps) : 0.05;
      const prevEndLimit = state.clips.reduce((acc, other, oi) => {
        if (oi === index || !other || (other.track || 0) !== (clip.track || 0)) return acc;
        const otherEnd = (other.startTime || 0) + (other.duration || 0);
        return (otherEnd <= initialStartTime + OVERLAP_EPS && otherEnd > acc) ? otherEnd : acc;
      }, 0);

      function onMove(ev) {
        const deltaX = ev.clientX - startX;
        let deltaSec = deltaX / state.pixelsPerSecond;
        if (state.snapEnabled && isFrameZoom()) {
          deltaSec = Math.round(deltaSec * fps) / fps;
        }
        const minTrimForNeighbor = initialTrimStart + (prevEndLimit - initialStartTime);
        const newTrimStart = Math.max(Math.max(0, minTrimForNeighbor), Math.min(origDur - minDur - (clip.trimEnd || 0), initialTrimStart + deltaSec));
        const appliedTrimChange = newTrimStart - initialTrimStart;

        clip.trimStart = newTrimStart;
        clip.startTime = Math.max(prevEndLimit, initialStartTime + appliedTrimChange);
        clip.duration = Math.max(minDur, initialDur - appliedTrimChange);

        clipEl.style.left = (clip.startTime * state.pixelsPerSecond) + 'px';
        clipEl.style.width = (clip.duration * state.pixelsPerSecond) + 'px';
        clipEl.classList.toggle('is-narrow', clip.duration * state.pixelsPerSecond < 65);
        clipEl.classList.toggle('is-gain-hidden', clip.duration * state.pixelsPerSecond < 24);
        clipEl.querySelector('.tl-clip-dur').textContent = formatClipMetaText(clip);

        getClipPeaks(clip, Math.min(600, Math.max(30, Math.floor(clip.duration * state.pixelsPerSecond / 2))))
          .then(p => drawWaveformOnCanvas(canvas, p, clip.track || 0, isDark, clip.gainDb, clip, { w: Math.max(16, clip.duration * state.pixelsPerSecond - 8), h: Math.max(14, (state.laneHeight || DEFAULT_LANE_H) - 18) }));
      }

      function onUp() {
        state.isInteracting = false;
        clipEl.classList.remove('is-interacting');
        document.body.style.cursor = '';
        try { leftHandle.releasePointerCapture(e.pointerId); } catch (_) {}
        window.removeEventListener('pointermove', onMove);
        window.removeEventListener('pointerup', onUp);
        window.removeEventListener('pointercancel', onUp);
        persistState();
        updateTimelineWidth();
        notifyClipChange('trim', clip);
      }

      window.addEventListener('pointermove', onMove);
      window.addEventListener('pointerup', onUp);
      window.addEventListener('pointercancel', onUp);
    });

    // Right trim handle interaction
    const rightHandle = clipEl.querySelector('.tl-handle-right');
    rightHandle.addEventListener('pointerdown', (e) => {
      e.stopPropagation();
      collapseHoverExpand(clipEl, true);
      selectClip(index, clipEl);
      try { rightHandle.setPointerCapture(e.pointerId); } catch (_) {}
      snapshotHistory();
      state.isInteracting = true;
      clipEl.classList.add('is-interacting');
      document.body.style.cursor = 'ew-resize';

      const startX = e.clientX;
      const initialDur = clip.duration;
      const origDur = clip.originalDuration || initialDur;
      const initialTrimEnd = clip.trimEnd || 0;
      const fps = getActiveFps();
      const minDur = isFrameZoom() ? (1 / fps) : 0.05;
      const nextStartLimit = state.clips.reduce((acc, other, oi) => {
        if (oi === index || !other || (other.track || 0) !== (clip.track || 0)) return acc;
        const otherStart = other.startTime || 0;
        return (otherStart >= clip.startTime + initialDur - OVERLAP_EPS && otherStart < acc) ? otherStart : acc;
      }, Infinity);

      function onMove(ev) {
        const deltaX = ev.clientX - startX;
        let deltaSec = deltaX / state.pixelsPerSecond;
        if (state.snapEnabled && isFrameZoom()) {
          deltaSec = Math.round(deltaSec * fps) / fps;
        }
        const neighborCap = Number.isFinite(nextStartLimit) ? Math.max(minDur, nextStartLimit - clip.startTime) : Infinity;
        const maxAllowedDur = Math.min(origDur - (clip.trimStart || 0), neighborCap);
        const newDur = Math.max(minDur, Math.min(maxAllowedDur, initialDur + deltaSec));

        clip.duration = newDur;
        clip.trimEnd = Math.max(0, origDur - (clip.trimStart || 0) - newDur);

        clipEl.style.width = (clip.duration * state.pixelsPerSecond) + 'px';
        clipEl.classList.toggle('is-narrow', clip.duration * state.pixelsPerSecond < 65);
        clipEl.classList.toggle('is-gain-hidden', clip.duration * state.pixelsPerSecond < 24);
        clipEl.querySelector('.tl-clip-dur').textContent = formatClipMetaText(clip);

        getClipPeaks(clip, Math.min(600, Math.max(30, Math.floor(clip.duration * state.pixelsPerSecond / 2))))
          .then(p => drawWaveformOnCanvas(canvas, p, clip.track || 0, isDark, clip.gainDb, clip, { w: Math.max(16, clip.duration * state.pixelsPerSecond - 8), h: Math.max(14, (state.laneHeight || DEFAULT_LANE_H) - 18) }));
      }

      function onUp() {
        state.isInteracting = false;
        clipEl.classList.remove('is-interacting');
        document.body.style.cursor = '';
        try { rightHandle.releasePointerCapture(e.pointerId); } catch (_) {}
        window.removeEventListener('pointermove', onMove);
        window.removeEventListener('pointerup', onUp);
        window.removeEventListener('pointercancel', onUp);
        persistState();
        updateTimelineWidth();
        notifyClipChange('trim', clip);
      }

      window.addEventListener('pointermove', onMove);
      window.addEventListener('pointerup', onUp);
      window.addEventListener('pointercancel', onUp);
    });

    // Clip body click and drag (supports horizontal timing + vertical layer shift + zero stacking)
    clipEl.addEventListener('pointerdown', (e) => {
      if (e.target.closest('.tl-clip-handle, .tl-clip-expand-grip, .tl-clip-gain-line, .tl-fade-handle, .tl-kf-anchor, .tl-kf-diamond, .tl-kf-del-btn, .tl-clip-kf-btn')) return;
      if (e.button !== 0) return;

      collapseHoverExpand(clipEl, true);
      selectClip(index, clipEl, true);

      const startX = e.clientX;
      const startY = e.clientY;
      const initialStartTime = clip.startTime;
      const initialTrack = clip.track || 0;
      let currentTrack = initialTrack;
      let hasDragged = false;
      let historyTaken = false;
      state.isInteracting = true;
      clipEl.classList.add('is-interacting');
      try { clipEl.setPointerCapture(e.pointerId); } catch (_) {}

      function snapTime(sec, trackTarget) {
        if (!state.snapEnabled) return sec;
        const magThresh = Math.min(0.06, 12 / state.pixelsPerSecond);
        if (Array.isArray(state.stageEvents)) {
          const onset = clip.onsetSec || 0;
          for (const ev of state.stageEvents) {
            if (typeof ev.t === 'number') {
              const beatAligned = Math.max(0, ev.t - onset);
              if (Math.abs(sec - beatAligned) < magThresh) return beatAligned;
              if (Math.abs(sec - ev.t) < magThresh) return ev.t;
            }
          }
        }
        const dur = clip.duration || 0.2;
        for (let oi = 0; oi < state.clips.length; oi++) {
          if (oi === index) continue;
          const other = state.clips[oi];
          if (!other) continue;
          const oStart = other.startTime || 0;
          const oEnd = oStart + (other.duration || 0);
          if (Math.abs(sec - oEnd) < magThresh) return oEnd;
          if (Math.abs((sec + dur) - oStart) < magThresh) return Math.max(0, oStart - dur);
          if ((other.track || 0) !== trackTarget && Math.abs(sec - oStart) < magThresh) return oStart;
        }
        return quantizeTime(sec);
      }

      function applyClipTrackVisuals(trkIdx) {
        clipEl.classList.remove('track-0', 'track-1', 'track-2', 'track-3');
        clipEl.classList.add('track-' + trkIdx);
        const trkCfg = getTrackCfg(trkIdx);
        const darkNow = isCurrentDarkTheme();
        clipEl.style.setProperty('--clip-accent', darkNow ? trkCfg.colorDark : trkCfg.colorLight);
        clipEl.style.setProperty('--clip-bg', darkNow ? trkCfg.bgDark : trkCfg.bgLight);
        clipEl.style.setProperty('--clip-border', darkNow ? trkCfg.borderDark : trkCfg.borderLight);
        const canvas = clipEl.querySelector('.tl-clip-canvas');
        if (canvas && clip.peaks) {
          drawWaveformOnCanvas(canvas, clip.peaks, trkIdx, darkNow, clip.gainDb, clip);
        }
        if (state.dom.lanesContainer) {
          const targetLane = state.dom.lanesContainer.querySelector('.tl-lane[data-track="' + trkIdx + '"]');
          if (targetLane && clipEl.parentElement !== targetLane) {
            targetLane.appendChild(clipEl);
          }
          state.dom.lanesContainer.querySelectorAll('.tl-lane').forEach((l) => {
            l.classList.toggle('is-drop-target', parseInt(l.dataset.track, 10) === trkIdx && trkIdx !== initialTrack);
          });
        }
      }

      function onMove(ev) {
        const deltaX = ev.clientX - startX;
        const deltaY = ev.clientY - startY;
        if (!hasDragged && Math.hypot(deltaX, deltaY) > 3) {
          hasDragged = true;
          if (!historyTaken) {
            snapshotHistory();
            historyTaken = true;
          }
        }
        if (!hasDragged) return;

        let candidateTrack = currentTrack;
        if (Math.abs(deltaY) > 6 || currentTrack !== initialTrack) {
          const hoveredTrack = getTrackIndexFromY(ev.clientY);
          const laneCount = state.tracks ? state.tracks.length : 3;
          candidateTrack = Math.max(0, Math.min(laneCount - 1, hoveredTrack));
        }

        let rawStart = Math.max(0, initialStartTime + (deltaX / state.pixelsPerSecond));
        rawStart = snapTime(rawStart, candidateTrack);
        const resolvedStart = findNearestValidStartOnTrack(candidateTrack, rawStart, clip.duration, index);

        document.body.style.cursor = 'move';
        clip.startTime = resolvedStart;
        clip.track = candidateTrack;
        clipEl.style.left = (resolvedStart * state.pixelsPerSecond) + 'px';
        if (candidateTrack !== currentTrack) {
          currentTrack = candidateTrack;
          applyClipTrackVisuals(candidateTrack);
        }
        updateTimelineWidth();
        positionPopover(clipEl);
      }

      function onUp() {
        state.isInteracting = false;
        clipEl.classList.remove('is-interacting');
        document.body.style.cursor = '';
        if (state.dom.lanesContainer) {
          state.dom.lanesContainer.querySelectorAll('.tl-lane').forEach(l => l.classList.remove('is-drop-target'));
        }
        try { clipEl.releasePointerCapture(e.pointerId); } catch (_) {}
        window.removeEventListener('pointermove', onMove);
        window.removeEventListener('pointerup', onUp);
        window.removeEventListener('pointercancel', onUp);
        if (hasDragged && (clip.startTime !== initialStartTime || (clip.track || 0) !== initialTrack)) {
          persistState();
          renderAll();
          const newIdx = state.clips.indexOf(clip);
          if (newIdx >= 0) selectClip(newIdx, null, true);
          notifyClipChange('move', clip);
        }
      }

      window.addEventListener('pointermove', onMove);
      window.addEventListener('pointerup', onUp);
      window.addEventListener('pointercancel', onUp);
    });

    return clipEl;
  }

  // Clip Popover beside selected clip
  function selectClip(index, clipEl, showMenu) {
    if (!clipEl && state.dom.lanesContainer && typeof index === 'number' && index >= 0) {
      clipEl = state.dom.lanesContainer.querySelector('.tl-clip[data-index="' + index + '"]');
    }
    if (state.selectedClipIndex !== index) {
      state.selectedKeyframe = { clipIndex: -1, kfIndex: -1 };
    }
    state.selectedClipIndex = index;
    const clip = state.clips[index];
    if (!clip) return;

    // Highlight
    if (state.dom.lanesContainer) {
      state.dom.lanesContainer.querySelectorAll('.tl-clip').forEach(el => {
        el.classList.toggle('is-selected', parseInt(el.dataset.index, 10) === index);
      });
    }

    const edScr = typeof document !== 'undefined' ? document.getElementById('editorScreen') : null;
    const inEditor = !!(edScr && !edScr.classList.contains('hidden'));
    if (!inEditor) {
      showPopover(clip, clipEl, false);
    } else if (showMenu) {
      showPopover(clip, clipEl, true);
    } else {
      hidePopover();
    }
    notifyClipSelect();
  }

  function deselectClip() {
    state.selectedClipIndex = -1;
    state.selectedKeyframe = { clipIndex: -1, kfIndex: -1 };
    if (state.dom.lanesContainer) {
      state.dom.lanesContainer.querySelectorAll('.tl-clip').forEach(el => {
        el.classList.remove('is-selected');
        el.querySelectorAll('.tl-kf-anchor.is-active-kf').forEach(a => a.classList.remove('is-active-kf'));
      });
    }
    hidePopover();
    notifyClipSelect();
  }

  const SVG_POP_OFF = '<svg viewBox="0 0 24 24" width="11" height="11" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19m-6.72-1.07a3 3 0 1 1-4.24-4.24"/><line x1="1" y1="1" x2="23" y2="23"/></svg>';
  const SVG_POP_ON = '<svg viewBox="0 0 24 24" width="11" height="11" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/><circle cx="12" cy="12" r="3"/></svg>';

  function showPopover(clip, clipEl, compact) {
    if (typeof document === 'undefined') return;
    let popover = state.dom.popover;
    if (!popover) {
      popover = document.createElement('div');
      popover.className = 'tl-popover';
      popover.setAttribute('role', 'menu');
      document.body.appendChild(popover);
      state.dom.popover = popover;
    }
    popover.classList.toggle('is-compact', !!compact);

    const gainDb = clampGainDb(typeof clip.gainDb === 'number' ? clip.gainDb : 0);
    clip.gainDb = gainDb;

    popover.innerHTML = `
      <div class="tl-popover-title">${clip.name}${clip.muted ? ' · OFF' : ''}</div>
      <button type="button" class="tl-pop-action tl-pop-toggle ${clip.muted ? 'is-off' : ''}" id="tlPopToggle" role="menuitem">
        ${clip.muted ? SVG_POP_ON : SVG_POP_OFF}
        ${clip.muted ? 'Activate SFX' : 'Deactivate SFX'}
      </button>
      <div class="tl-pop-gain" ${compact ? 'hidden' : ''}>
        <div class="tl-pop-gain-head">
          <span class="tl-pop-gain-label">Gain</span>
          <button type="button" class="tl-pop-gain-val ${Math.abs(gainDb) >= 0.05 ? 'is-modified' : ''}" id="tlPopGainReset" title="Click to reset to 0.0 dB">${formatGainDb(gainDb)}</button>
        </div>
        <input type="range" class="tl-pop-gain-slider" id="tlPopGainSlider" min="${MIN_GAIN_DB}" max="${MAX_GAIN_DB}" step="0.5" value="${gainDb}" aria-label="Clip gain in dB">
      </div>
      <button type="button" class="tl-pop-action" id="tlPopPlay">
        <svg viewBox="0 0 24 24" width="11" height="11" fill="currentColor"><polygon points="6,4 20,12 6,20"/></svg>
        Play from here
      </button>
      <button type="button" class="tl-pop-action" id="tlPopDup">
        <svg viewBox="0 0 24 24" width="11" height="11" fill="none" stroke="currentColor" stroke-width="2"><rect x="9" y="9" width="13" height="13" rx="2" ry="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/></svg>
        Duplicate
      </button>
      <button type="button" class="tl-pop-action" id="tlPopRazor">
        <svg viewBox="0 0 24 24" width="11" height="11" fill="none" stroke="currentColor" stroke-width="2"><circle cx="6" cy="6" r="3"/><circle cx="6" cy="18" r="3"/><line x1="20" y1="4" x2="8.12" y2="15.88"/><line x1="14.47" y1="14.48" x2="20" y2="20"/><line x1="8.12" y1="8.12" x2="12" y2="12"/></svg>
        Split at playhead
      </button>
      <button type="button" class="tl-pop-action danger" id="tlPopDelete">
        <svg viewBox="0 0 24 24" width="11" height="11" fill="none" stroke="currentColor" stroke-width="2"><polyline points="3 6 5 6 21 6"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/></svg>
        Delete
      </button>
    `;

    // Handlers
    const gainSlider = popover.querySelector('#tlPopGainSlider');
    const gainResetBtn = popover.querySelector('#tlPopGainReset');
    let sliderSnapshotTaken = false;
    if (gainSlider) {
      gainSlider.addEventListener('pointerdown', () => {
        sliderSnapshotTaken = false;
      });
      gainSlider.addEventListener('input', (e) => {
        if (!sliderSnapshotTaken) {
          snapshotHistory();
          sliderSnapshotTaken = true;
        }
        setClipGain(state.selectedClipIndex, parseFloat(e.target.value), { skipHistory: true, skipPersist: true, skipNotify: true });
      });
      gainSlider.addEventListener('change', (e) => {
        setClipGain(state.selectedClipIndex, parseFloat(e.target.value), { skipHistory: true });
        sliderSnapshotTaken = false;
      });
    }
    if (gainResetBtn) {
      gainResetBtn.onclick = () => {
        setClipGain(state.selectedClipIndex, 0);
      };
    }

    popover.querySelector('#tlPopPlay').onclick = () => {
      seek(clip.startTime);
      play();
      hidePopover();
    };
    popover.querySelector('#tlPopDup').onclick = duplicateSelectedClip;
    popover.querySelector('#tlPopToggle').onclick = toggleMuteSelectedClip;
    popover.querySelector('#tlPopRazor').onclick = splitSelectedClip;
    popover.querySelector('#tlPopDelete').onclick = deleteSelectedClip;

    popover.style.display = 'flex';
    positionPopover(clipEl);
  }

  function positionPopover(clipEl) {
    const popover = state.dom.popover;
    if (!popover || popover.style.display === 'none' || !clipEl) return;
    const rect = clipEl.getBoundingClientRect();
    const popRect = popover.getBoundingClientRect();

    let top = rect.top - popRect.height - 6;
    if (top < 10) top = rect.bottom + 6;
    let left = rect.left + 10;
    if (left + popRect.width > window.innerWidth - 10) {
      left = window.innerWidth - popRect.width - 10;
    }

    popover.style.top = top + 'px';
    popover.style.left = left + 'px';
  }

  function hidePopover() {
    if (state.dom.popover) {
      state.dom.popover.style.display = 'none';
    }
  }

  function deleteSelectedClip() {
    if (state.selectedClipIndex < 0 || !state.clips[state.selectedClipIndex]) return false;
    removeClip(state.selectedClipIndex);
    hidePopover();
    return true;
  }

  function duplicateSelectedClip() {
    const clip = state.clips[state.selectedClipIndex];
    if (!clip) return false;
    snapshotHistory();
    const newClip = JSON.parse(JSON.stringify(clip));
    const placed = resolveClipPlacement(clip.startTime + clip.duration + 0.1, newClip.duration, clip.track || 0);
    newClip.startTime = placed.startTime;
    newClip.track = placed.track;
    newClip.eventId = null;
    state.clips.push(newClip);
    persistState();
    renderAll();
    hidePopover();
    notifyClipChange('duplicate', newClip);
    return true;
  }

  function toggleMuteSelectedClip() {
    const clip = state.clips[state.selectedClipIndex];
    if (!clip) return false;
    snapshotHistory();
    clip.muted = !clip.muted;
    if (clip.eventId) clip.userMuted = clip.muted;
    persistState();
    renderAll();
    const keepIdx = state.clips.indexOf(clip);
    if (keepIdx >= 0 && state.popoverOpen !== false) selectClip(keepIdx, null, true);
    notifyClipChange('mute', clip);
    return true;
  }

  function splitSelectedClip() {
    if (state.selectedClipIndex < 0 || !state.clips[state.selectedClipIndex]) return false;
    snapshotHistory();
    splitClipAtTime(state.selectedClipIndex, state.playheadTime);
    hidePopover();
    return true;
  }

  function toggleSnap() {
    state.snapEnabled = !state.snapEnabled;
    if (state.dom.snapBtn) state.dom.snapBtn.classList.toggle('is-active', state.snapEnabled);
    persistState();
    return state.snapEnabled;
  }

  function splitClipAtTime(clipIndex, splitTime) {
    const clip = state.clips[clipIndex];
    if (!clip) return;
    const origDur = Math.max(0.02, Number(clip.duration) || 0.02);
    const localSplit = splitTime - clip.startTime;
    const actualSplit = (localSplit <= 0.05 || localSplit >= origDur - 0.05)
      ? (origDur / 2)
      : localSplit;
    const clipB = JSON.parse(JSON.stringify(clip));
    clipB.eventId = null;

    clipB.startTime = clip.startTime + actualSplit;
    clipB.duration = Math.max(0.01, origDur - actualSplit);
    clipB.trimStart = (clip.trimStart || 0) + actualSplit;
    clip.duration = Math.max(0.01, actualSplit);
    clip.trimEnd = (clip.trimEnd || 0) + clipB.duration;

    if (Array.isArray(clip.keyframes) && clip.keyframes.length) {
      const leftKfs = [];
      const rightKfs = [];
      for (const kf of clip.keyframes) {
        const kt = Number(kf && kf.t) || 0;
        if (kt < actualSplit - 1e-4) {
          leftKfs.push({ t: Math.round(Math.max(0, kt) * 1000) / 1000, gainDb: kf.gainDb });
        } else {
          rightKfs.push({ t: Math.round(Math.max(0, kt - actualSplit) * 1000) / 1000, gainDb: kf.gainDb });
        }
      }
      clip.keyframes = leftKfs;
      clipB.keyframes = rightKfs;
    }

    clip.fadeOutMs = 0;
    clipB.fadeInMs = 0;
    state.clips.push(clipB);
    persistState();
    renderAll();
    notifyClipChange('split', clipB);
  }

  function updateTimelineWidth() {
    const totalDuration = getTotalDuration();
    const renderWidth = getRenderWidth();
    if (state.dom.canvasWrap) {
      state.dom.canvasWrap.style.width = renderWidth + 'px';
    }
    if (state.dom.ruler) {
      renderRuler(state.dom.ruler, totalDuration, state.pixelsPerSecond);
    }
    if (state.dom.lanesContainer) {
      state.dom.lanesContainer.style.width = renderWidth + 'px';
      state.dom.lanesContainer.querySelectorAll('.tl-lane').forEach(lane => {
        lane.style.width = renderWidth + 'px';
      });
    }
    updateTimeReadout();
  }

  const SVG_PLAY = '<svg width="13" height="13" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><polygon points="7,4 20,12 7,20"/></svg>';
  const SVG_PAUSE = '<svg width="13" height="13" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><rect x="6" y="4" width="4.5" height="16" rx="1"/><rect x="13.5" y="4" width="4.5" height="16" rx="1"/></svg>';

  function updateTimeReadout() {
    const fps = getActiveFps();
    const frameMode = isFrameZoom();
    const curText = frameMode ? formatFrameTime(state.playheadTime, fps) : formatTime(state.playheadTime);
    const totText = frameMode ? formatFrameTime(getTotalDuration(), fps) : formatTime(getTotalDuration());
    if (state.dom.timeReadout) {
      const curEl = state.dom.timeReadout.querySelector('.tl-time-cur');
      const totEl = state.dom.timeReadout.querySelector('.tl-time-tot');
      if (curEl && totEl) {
        curEl.textContent = curText;
        totEl.textContent = totText;
      } else {
        state.dom.timeReadout.textContent = curText + ' | ' + totText;
      }
    }
    if (state.dom.durChip) {
      state.dom.durChip.textContent = '~ ' + getTotalDuration().toFixed(2) + 's';
    }
    if (state.dom.zoomSlider) {
      const pxPerFrame = (state.pixelsPerSecond / fps).toFixed(1);
      state.dom.zoomSlider.title = frameMode
        ? ('Zoom: ' + state.pixelsPerSecond + ' px/s (' + pxPerFrame + ' px/f · Frame mode)')
        : ('Zoom: ' + state.pixelsPerSecond + ' px/s');
    }
  }

  function updatePlayheadUI() {
    const x = state.playheadTime * state.pixelsPerSecond;
    if (state.dom.playhead) {
      state.dom.playhead.style.left = x + 'px';
    }
    if (typeof state.onViewportSync === 'function') {
      state.onViewportSync({ scrollLeft: state.dom.scrollViewport ? state.dom.scrollViewport.scrollLeft : 0, pps: state.pixelsPerSecond, renderWidth: getRenderWidth(), playheadTime: state.playheadTime, scrollOnly: true });
    }
    const vp = state.dom.scrollViewport;
    if (vp && state.isPlaying && vp.clientWidth > 0) {
      if (x > vp.scrollLeft + vp.clientWidth - 48 || x < vp.scrollLeft) {
        vp.scrollLeft = Math.max(0, Math.round(x - 120));
      }
    }
    updateTimeReadout();
  }

  function redrawAllWaveforms() {
    if (!state.dom.lanesContainer) return;
    const isDark = isCurrentDarkTheme();
    const pps = state.pixelsPerSecond;
    const laneH = Math.max(14, (state.laneHeight || DEFAULT_LANE_H) - 18);
    const vp = state.dom.scrollViewport;
    const hasVp = !!(vp && vp.clientWidth > 0);
    const vpLeft = hasVp ? (vp.scrollLeft - 140) : -Infinity;
    const vpRight = hasVp ? (vp.scrollLeft + vp.clientWidth + 140) : Infinity;

    const elByIdx = new Map();
    state.dom.lanesContainer.querySelectorAll('.tl-clip').forEach((el) => {
      elByIdx.set(Number(el.dataset.index), el);
    });

    state.clips.forEach((clip, idx) => {
      const el = elByIdx.get(idx);
      if (!el) return;
      renderClipEnvelopeDOM(el, clip, idx);
      const x0 = (clip.startTime || 0) * pps;
      const wPx = Math.max(16, (clip.duration || 0.1) * pps - 8);
      if (x0 + wPx < vpLeft || x0 > vpRight) return;
      const canvas = el.querySelector('.tl-clip-canvas');
      if (!canvas) return;
      const dKey = pps + '|' + isDark + '|' + (clip.gainDb || 0) + '|' + (clip.fadeInMs || 0) + '|' + (clip.fadeOutMs || 0) + '|' + laneH;
      if (clip.peaks) {
        if (canvas.dataset.drawnKey !== dKey) {
          drawWaveformOnCanvas(canvas, clip.peaks, clip.track || 0, isDark, clip.gainDb, clip, { w: wPx, h: laneH });
          canvas.dataset.drawnKey = dKey;
        }
      } else {
        getClipPeaks(clip, Math.min(600, Math.max(30, Math.floor(wPx / 2))))
          .then((peaks) => {
            clip.peaks = peaks;
            drawWaveformOnCanvas(canvas, peaks, clip.track || 0, isDark, clip.gainDb, clip, { w: wPx, h: laneH });
            canvas.dataset.drawnKey = dKey;
          })
          .catch(() => {});
      }
    });
  }

  function renderWordRuler() {
    const el = state.dom && state.dom.wordRuler;
    if (!el) return;
    const wr = state.wordRuler || { words: [], groups: [], lintMarkers: [], emphasisInk: '#58CC02' };
    const words = Array.isArray(wr.words) ? wr.words : [];
    const lintMarkers = Array.isArray(wr.lintMarkers) ? wr.lintMarkers : [];
    const hasContent = words.length > 0 || lintMarkers.length > 0;
    el.classList.toggle('hidden', !hasContent);
    if (state.dom.container) state.dom.container.classList.toggle('has-word-ruler', hasContent);
    if (!hasContent) {
      if (el.childNodes.length) el.innerHTML = '';
      state.lastWordRulerKey = '';
      return;
    }

    const renderWidth = getRenderWidth();
    const pps = state.pixelsPerSecond;
    const vp = state.dom.scrollViewport;
    const hasVp = !!(vp && vp.clientWidth > 0);
    const vpLeft = hasVp ? Math.max(0, vp.scrollLeft - 80) : 0;
    const vpRight = hasVp ? (vp.scrollLeft + vp.clientWidth + 80) : renderWidth;
    const lintSig = lintMarkers.length + ':' + (lintMarkers.length ? (lintMarkers[0].t + '_' + lintMarkers[lintMarkers.length - 1].t) : '');
    const key = renderWidth + '|' + pps + '|' + words.length + '|' + lintSig + '|' + Math.floor(vpLeft / 80) + '|' + Math.floor(vpRight / 80) + '|' + (wr.emphasisInk || '');
    el.style.width = renderWidth + 'px';
    if (state.lastWordRulerKey === key && el.childNodes.length > 0) return;
    state.lastWordRulerKey = key;

    const frag = document.createDocumentFragment();
    const groups = Array.isArray(wr.groups) ? wr.groups : [];
    const emSet = new Set();
    for (const g of groups) {
      if (g && g.emphasis_word) emSet.add(String(g.emphasis_word).toLowerCase().replace(/[^a-z0-9]/g, ''));
    }

    if (typeof document !== 'undefined') {
      for (let i = 0; i < words.length; i++) {
        const w = words[i];
        if (!w) continue;
        const st = Number(w.start) || 0;
        const en = Number(w.end) > st ? Number(w.end) : (st + 0.14);
        const x = st * pps;
        const nextW = (i + 1 < words.length) ? words[i + 1] : null;
        const nextSt = (nextW && Number(nextW.start) > st) ? Number(nextW.start) : Infinity;
        const rawSpanPx = Math.max(12, (en - st) * pps - 2);
        const slotPx = Number.isFinite(nextSt) ? Math.max(0, (nextSt - st) * pps - 2) : Math.max(rawSpanPx, 40);
        if (slotPx < 6) continue;
        const widthPx = Math.max(6, Math.min(Number.isFinite(nextSt) ? slotPx : Math.max(rawSpanPx, 20), Math.max(rawSpanPx, Math.min(slotPx, rawSpanPx + 16))));
        if (x + widthPx < vpLeft || x > vpRight) continue;
        const cleanWord = String(w.w || '').toLowerCase().replace(/[^a-z0-9]/g, '');
        const isEm = !!(w.emphasis || (cleanWord && emSet.has(cleanWord)));

        const pill = document.createElement('button');
        pill.type = 'button';
        pill.dataset.wordIndex = String(i);
        pill.className = 'tl-word-pill' + (isEm ? ' is-em' : '') + (widthPx < 20 ? ' is-tight' : '');
        pill.style.left = x + 'px';
        pill.style.width = Math.floor(widthPx) + 'px';
        if (isEm && wr.emphasisInk) pill.style.setProperty('--em-ink', wr.emphasisInk);
        pill.textContent = widthPx >= 16 ? String(w.w || '') : '';
        pill.title = String(w.w || '') + ' (' + st.toFixed(2) + 's) · Click to seek, double-click to drop SFX';
        pill.addEventListener('pointerdown', (e) => e.stopPropagation());
        pill.addEventListener('click', (e) => {
          e.stopPropagation();
          seek(st);
        });
        pill.addEventListener('dblclick', (e) => {
          e.stopPropagation();
          if (typeof state.onWordDblClick === 'function') state.onWordDblClick(w);
        });
        frag.appendChild(pill);
      }

      for (let i = 0; i < lintMarkers.length; i++) {
        const m = lintMarkers[i];
        if (!m || !Number.isFinite(Number(m.t))) continue;
        const mt = Number(m.t);
        const mx = mt * pps;
        if (mx < vpLeft - 16 || mx > vpRight + 16) continue;
        const dot = document.createElement('button');
        dot.type = 'button';
        dot.className = 'tl-lint-tick ' + (m.severity === 'error' ? 'is-error' : 'is-warn');
        dot.style.left = mx + 'px';
        dot.title = (m.rule || 'Lint') + ': ' + (m.message || '') + ' (' + mt.toFixed(2) + 's)';
        dot.setAttribute('aria-label', dot.title);
        dot.addEventListener('pointerdown', (e) => e.stopPropagation());
        dot.addEventListener('click', (e) => {
          e.stopPropagation();
          seek(mt);
          if (typeof m.clipIndex === 'number' && m.clipIndex >= 0 && state.clips[m.clipIndex]) {
            selectClip(m.clipIndex);
          }
        });
        frag.appendChild(dot);
      }
    }

    el.innerHTML = '';
    el.appendChild(frag);
  }

  function renderAll() {
    updateTimelineWidth();
    renderWordRuler();
    renderLaneHeaders(state.dom.laneHeaders);
    renderLanes();
    updatePlayheadUI();
  }

  // Playback engine synchronized with video
  function clearAutoStop() {
    state.autoStopAt = null;
    state.autoStopClipId = null;
    if (state.autoStopTimerId) {
      clearTimeout(state.autoStopTimerId);
      state.autoStopTimerId = null;
    }
  }

  function getEffectiveClipDuration(clip) {
    if (!clip) return 0;
    const trimStart = Math.max(0, Number(clip.trimStart) || 0);
    const trimmedDur = Math.max(0, Number(clip.duration) || 0);
    const buf = (clip.path && (state.customAudioBuffers.get(clip.path) || state.audioBuffers.get(clip.path))) || null;
    const sourceDur = buf
      ? buf.duration
      : (Number(clip.originalDuration) > 0 ? Number(clip.originalDuration) : null);
    if (sourceDur != null && Number.isFinite(sourceDur)) {
      const remainingInSource = Math.max(0, sourceDur - trimStart);
      return Math.min(trimmedDur, remainingInSource);
    }
    return trimmedDur;
  }

  function scheduleAutoStopFallback(token) {
    if (state.autoStopTimerId) {
      clearTimeout(state.autoStopTimerId);
      state.autoStopTimerId = null;
    }
    if (state.autoStopAt == null || !state.isPlaying) return;
    const remainingSec = Math.max(0, state.autoStopAt - state.playheadTime);
    const delayMs = Math.ceil(remainingSec * 1000) + 45;
    state.autoStopTimerId = setTimeout(() => {
      state.autoStopTimerId = null;
      if (!state.isPlaying || token !== state.playToken || state.autoStopAt == null) return;
      const vTime = typeof state.getVideoTime === 'function' ? state.getVideoTime() : null;
      const cur = (vTime != null && Number.isFinite(vTime) && state.playbackStartPlayhead < (state.stageDuration || 7))
        ? vTime
        : state.playheadTime;
      if (cur < state.autoStopAt - 0.05) {
        scheduleAutoStopFallback(token);
        return;
      }
      const stopTarget = state.autoStopAt;
      clearAutoStop();
      state.playheadTime = stopTarget;
      updatePlayheadUI();
      pause();
    }, delayMs);
  }

  async function play(opts) {
    const totalDuration = getTotalDuration();
    const hasAutoStop = !!(opts && Number.isFinite(opts.autoStopAt));

    if (!hasAutoStop && state.playheadTime >= totalDuration - 0.05) {
      state.playheadTime = 0.0;
    }

    stopAudioSources();
    if (state.animFrameId) {
      cancelAnimationFrame(state.animFrameId);
      state.animFrameId = null;
    }
    if (state.timerId) {
      clearInterval(state.timerId);
      state.timerId = null;
    }

    clearAutoStop();
    const token = ++state.playToken;

    if (hasAutoStop) {
      state.autoStopAt = Math.max(0, Math.min(totalDuration, Number(opts.autoStopAt)));
      state.autoStopClipId = opts.auditionClipId || null;
    }

    state.isPlaying = true;
    const nowMs = typeof performance !== 'undefined' ? performance.now() : Date.now();
    state.playbackStartPerfTime = nowMs;
    const startPlayhead = state.playheadTime;
    state.playbackStartPlayhead = startPlayhead;

    if (state.dom.playBtn) {
      state.dom.playBtn.innerHTML = SVG_PAUSE;
      state.dom.playBtn.setAttribute('aria-label', 'Pause');
      state.dom.playBtn.title = 'Pause';
    }

    if (!(opts && opts.fromVideo) && typeof state.onPlayVideo === 'function') {
      state.onPlayVideo(startPlayhead);
    }

    if (hasAutoStop) {
      scheduleAutoStopFallback(token);
    }

    function updateTick() {
      if (!state.isPlaying || token !== state.playToken) return;
      let current;
      const vTime = typeof state.getVideoTime === 'function' ? state.getVideoTime() : null;
      if (vTime != null && Number.isFinite(vTime) && startPlayhead < (state.stageDuration || 7)) {
        current = vTime;
      } else {
        const currentNow = typeof performance !== 'undefined' ? performance.now() : Date.now();
        const elapsedSec = (currentNow - state.playbackStartPerfTime) / 1000;
        current = state.playbackStartPlayhead + elapsedSec;
      }

      if (state.autoStopAt != null && current >= state.autoStopAt - 0.01) {
        const stopTarget = state.autoStopAt;
        clearAutoStop();
        state.playheadTime = stopTarget;
        updatePlayheadUI();
        pause(opts);
        return;
      }

      const liveTotal = getTotalDuration();
      if (current >= liveTotal) {
        const synced = typeof state.getVideoTime === 'function';
        if (synced) {
          state.playheadTime = liveTotal;
          updatePlayheadUI();
          pause(opts);
        } else {
          pause(opts);
          state.playheadTime = 0.0;
          updatePlayheadUI();
        }
        return;
      }

      state.playheadTime = current;
      updatePlayheadUI();
      updateLevelMeters(current);
    }

    function loop() {
      if (!state.isPlaying || token !== state.playToken) return;
      updateTick();
      if (state.isPlaying && token === state.playToken) {
        state.animFrameId = requestAnimationFrame(loop);
      }
    }
    if (typeof requestAnimationFrame === 'function') {
      state.animFrameId = requestAnimationFrame(loop);
    } else {
      state.timerId = setInterval(updateTick, 33);
    }

    const ctx = getAudioContext();
    if (ctx) {
      if (ctx.state !== 'running') {
        try { await ctx.resume(); } catch (e) { /* ignore */ }
      }
      if (!state.isPlaying || token !== state.playToken || ctx.state !== 'running') return;

      const playable = [];
      for (const clip of state.clips) {
        if (clip.muted) continue;
        const trackCfg = state.tracks[clip.track || 0];
        if (trackCfg && trackCfg.muted) continue;
        const effectiveDur = getEffectiveClipDuration(clip);
        if (clip.startTime + effectiveDur <= startPlayhead) continue;
        playable.push({ clip, trackCfg, effectiveDur });
      }

      const decodedPairs = await Promise.all(playable.map(async (item) => {
        try {
          syncClipLivePath(item.clip);
          let buf = state.customAudioBuffers.get(item.clip.path);
          if (!buf && item.clip.path && !item.clip.path.startsWith('custom-')) {
            buf = await fetchAndDecodeBuffer(item.clip.path);
          }
          return { ...item, buf };
        } catch (err) {
          return { ...item, buf: null };
        }
      }));

      if (!state.isPlaying || token !== state.playToken) return;

      const startAudioTime = ctx.currentTime;
      state.playbackStartAudioTime = startAudioTime;
      const decodeNowMs = typeof performance !== 'undefined' ? performance.now() : Date.now();
      const decodeElapsed = Math.max(0, (decodeNowMs - state.playbackStartPerfTime) / 1000);
      const effectivePlayhead = startPlayhead + decodeElapsed;

      for (const { clip, trackCfg, effectiveDur, buf } of decodedPairs) {
        if (!buf) continue;
        try {
          let delay = 0;
          let offset = clip.trimStart || 0;
          let playDuration = Math.min(effectiveDur, Math.max(0, buf.duration - offset));

          if (clip.startTime >= effectivePlayhead) {
            delay = clip.startTime - effectivePlayhead;
          } else {
            delay = 0;
            offset += (effectivePlayhead - clip.startTime);
            playDuration -= (effectivePlayhead - clip.startTime);
          }

          if (playDuration <= 0.001) continue;

          const source = ctx.createBufferSource();
          source.buffer = buf;

          const kfGain = ctx.createGain();
          const fadeGain = ctx.createGain();
          const trackVol = trackCfg ? trackCfg.volume : 0.8;
          const clipGainLin = dbToLinear(typeof clip.gainDb === 'number' ? clip.gainDb : 0);
          const targetGain = trackVol * clipGainLin;
          const schedStart = startAudioTime + delay;
          const clipElapsed = clip.startTime < effectivePlayhead ? (effectivePlayhead - clip.startTime) : 0;

          kfGain.gain.setValueAtTime(targetGain, schedStart);
          if (Array.isArray(clip.keyframes) && clip.keyframes.length) {
            const sortedKfs = clip.keyframes.slice().sort((a, b) => (Number(a.t) || 0) - (Number(b.t) || 0));
            for (const kf of sortedKfs) {
              if (Number.isFinite(kf.t) && kf.t >= clipElapsed && kf.t <= clipElapsed + playDuration) {
                const kfLin = trackVol * dbToLinear(kf.gainDb);
                kfGain.gain.linearRampToValueAtTime(kfLin, schedStart + (kf.t - clipElapsed));
              }
            }
          }
          applyClipFadeEnvelope(fadeGain.gain, 1, schedStart, clipElapsed + playDuration, clip.fadeInMs, clip.fadeOutMs, clipElapsed);

          source.connect(kfGain);
          kfGain.connect(fadeGain);
          const fxPreset = clip.voiceFx || 'none';
          const fxChain = connectVoiceFxChain(ctx, fadeGain, ctx.destination, fxPreset);
          if (fxChain) state.activeFxChains.push(fxChain);

          const tailMs = fxPreset === 'echo' ? 1500 : (fxPreset === 'harmonious' ? 100 : 0);
          const entry = { source, kfGain, fadeGain, fxChain, stopped: false, tailTimerId: 0 };
          const cleanupFxChain = () => {
            if (!fxChain) return;
            const fi = state.activeFxChains.indexOf(fxChain);
            if (fi >= 0) state.activeFxChains.splice(fi, 1);
            try { if (typeof fxChain.dispose === 'function') fxChain.dispose(); } catch (_) {}
          };
          source.onended = () => {
            try { source.disconnect(); } catch (_) {}
            try { kfGain.disconnect(); } catch (_) {}
            try { fadeGain.disconnect(); } catch (_) {}
            const i = state.activeSources.indexOf(entry);
            if (i >= 0) state.activeSources.splice(i, 1);
            if (entry.stopped || tailMs <= 0) {
              cleanupFxChain();
            } else {
              entry.tailTimerId = setTimeout(() => {
                state.pendingFxTimers.delete(entry.tailTimerId);
                entry.tailTimerId = 0;
                cleanupFxChain();
              }, tailMs);
              state.pendingFxTimers.add(entry.tailTimerId);
            }
          };

          source.start(schedStart, offset, playDuration);
          state.activeSources.push(entry);
        } catch (err) {
          console.warn('[SFX-TIMELINE] Error playing clip:', clip.id, err);
        }
      }
    }
  }

  function stopAudioSources() {
    for (const timerId of state.pendingFxTimers) {
      try { clearTimeout(timerId); } catch (_) {}
    }
    state.pendingFxTimers.clear();
    for (const entry of state.activeSources) {
      if (entry) {
        entry.stopped = true;
        if (entry.tailTimerId) {
          clearTimeout(entry.tailTimerId);
          entry.tailTimerId = 0;
        }
      }
      try {
        const srcNode = entry && entry.source ? entry.source : entry;
        if (srcNode && typeof srcNode.stop === 'function') srcNode.stop();
        if (srcNode && typeof srcNode.disconnect === 'function') srcNode.disconnect();
        if (entry && entry.kfGain) entry.kfGain.disconnect();
        if (entry && entry.fadeGain) entry.fadeGain.disconnect();
      } catch (e) { /* ignore */ }
    }
    state.activeSources = [];
    for (const chain of state.activeFxChains) {
      try { if (chain && typeof chain.dispose === 'function') chain.dispose(); } catch (e) { /* ignore */ }
    }
    state.activeFxChains = [];
  }

  function pause(opts) {
    const wasPlaying = state.isPlaying;
    state.isPlaying = false;
    state.playToken++;
    clearAutoStop();
    stopAudioSources();
    if (state.timerId) {
      clearInterval(state.timerId);
      state.timerId = null;
    }
    if (state.animFrameId) {
      cancelAnimationFrame(state.animFrameId);
      state.animFrameId = null;
    }
    if (state.dom.playBtn) {
      state.dom.playBtn.innerHTML = SVG_PLAY;
      state.dom.playBtn.setAttribute('aria-label', 'Play');
      state.dom.playBtn.title = 'Play';
    }
    updateLevelMeters(state.playheadTime);
    if (wasPlaying && !(opts && opts.fromVideo) && typeof state.onPauseVideo === 'function') {
      state.onPauseVideo();
    }
  }

  function seek(time, opts) {
    clearAutoStop();
    const totalDuration = getTotalDuration();
    const clamped = Math.max(0, Math.min(totalDuration, time));
    const wasPlaying = state.isPlaying;
    if (wasPlaying) pause(opts);
    state.playheadTime = clamped;
    updatePlayheadUI();
    const vp = state.dom.scrollViewport;
    if (vp && vp.clientWidth > 0) {
      const x = clamped * state.pixelsPerSecond;
      if (x < vp.scrollLeft || x > vp.scrollLeft + vp.clientWidth - 24) {
        vp.scrollLeft = Math.max(0, Math.round(x - vp.clientWidth * 0.35));
      }
    }
    if (!(opts && opts.fromVideo) && typeof state.onSeekVideo === 'function') {
      state.onSeekVideo(clamped);
    }
    if (wasPlaying && !(opts && opts.skipResume)) play(opts);
  }

  function auditionClip(index, opts) {
    const clip = state.clips[index];
    if (!clip) {
      clearAutoStop();
      return { auditioned: false, reason: 'missing-clip' };
    }
    const trackCfg = state.tracks[clip.track || 0];
    if (clip.muted) {
      clearAutoStop();
      return { auditioned: false, reason: 'clip-muted' };
    }
    if (trackCfg && trackCfg.muted) {
      clearAutoStop();
      return { auditioned: false, reason: 'track-muted' };
    }
    const totalDuration = getTotalDuration();
    const clipStart = Math.max(0, Math.min(totalDuration, Number(clip.startTime) || 0));
    const effectiveDur = getEffectiveClipDuration(clip);
    if (effectiveDur <= 0.001) {
      clearAutoStop();
      return { auditioned: false, reason: 'empty-clip' };
    }
    const tailSec = (opts && Number.isFinite(Number(opts.tailSec))) ? Math.max(0, Number(opts.tailSec)) : 2.0;
    const clipEnd = clipStart + effectiveDur;
    const maxBound = (opts && Number.isFinite(Number(opts.maxDurationSec)) && Number(opts.maxDurationSec) > 0)
      ? Math.min(totalDuration, Number(opts.maxDurationSec))
      : totalDuration;
    const stopAt = Math.min(maxBound, clipEnd + tailSec);

    clearAutoStop();
    if (state.isPlaying) pause();
    seek(clipStart, { skipResume: true });
    play({ autoStopAt: stopAt, auditionClipId: clip.id });

    return { auditioned: true, startTime: clipStart, clipEnd, stopAt };
  }

  function setZoom(pps, anchorOpt) {
    const oldPps = state.pixelsPerSecond || 100;
    const vp = state.dom.scrollViewport;
    let anchorTime = null;
    let anchorOffsetPx = null;

    if (anchorOpt && typeof anchorOpt.timeSec === 'number' && typeof anchorOpt.viewportOffsetPx === 'number') {
      anchorTime = anchorOpt.timeSec;
      anchorOffsetPx = anchorOpt.viewportOffsetPx;
    } else if (vp && vp.clientWidth > 0) {
      const sl = vp.scrollLeft;
      const vw = vp.clientWidth;
      const phX = state.playheadTime * oldPps;
      if (phX >= sl && phX <= sl + vw) {
        anchorTime = state.playheadTime;
        anchorOffsetPx = phX - sl;
      } else {
        anchorTime = (sl + vw / 2) / oldPps;
        anchorOffsetPx = vw / 2;
      }
    }

    state.pixelsPerSecond = Math.max(MIN_PPS, Math.min(MAX_PPS, Math.round(Number(pps) || 100)));
    if (state.dom.zoomSlider) state.dom.zoomSlider.value = String(ppsToSlider(state.pixelsPerSecond));
    persistState();
    renderAll();

    if (vp && anchorTime != null && anchorOffsetPx != null && vp.scrollWidth > vp.clientWidth) {
      vp.scrollLeft = Math.max(0, Math.round(anchorTime * state.pixelsPerSecond - anchorOffsetPx));
    }
    if (typeof state.onViewportSync === 'function') {
      state.onViewportSync({ scrollLeft: vp ? vp.scrollLeft : 0, pps: state.pixelsPerSecond, renderWidth: getRenderWidth(), playheadTime: state.playheadTime, scrollOnly: false });
    }
  }

  function applyLaneHeight() {
    if (!state.dom.container) return;
    const h = Math.max(MIN_LANE_H, Math.min(MAX_LANE_H, Math.round(state.laneHeight || DEFAULT_LANE_H)));
    state.laneHeight = h;
    state.dom.container.style.setProperty('--tl-lane-h', h + 'px');
    state.dom.container.classList.toggle('is-compact-lanes', h <= 42);
  }

  function setLaneHeight(h, opts) {
    state.laneHeight = Math.max(MIN_LANE_H, Math.min(MAX_LANE_H, Math.round(Number(h) || DEFAULT_LANE_H)));
    applyLaneHeight();
    redrawAllWaveforms();
    if (!(opts && opts.skipPersist)) persistState();
    return state.laneHeight;
  }

  function toggleCollapse() {
    state.isCollapsed = !state.isCollapsed;
    persistState();
    applyCollapseUI();
  }

  function applyCollapseUI() {
    if (!state.dom.container) return;
    state.dom.container.classList.toggle('is-collapsed', state.isCollapsed);

    // Expand toggle icon
    if (state.dom.expandBtn) {
      state.dom.expandBtn.innerHTML = state.isCollapsed
        ? '<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2.35" stroke-linecap="round" stroke-linejoin="round"><path d="M15 3h6v6M9 21H3v-6M21 3l-7 7M3 21l7-7"/></svg>'
        : '<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2.35" stroke-linecap="round" stroke-linejoin="round"><path d="M4 14h6v6M20 10h-6V4M14 10l7-7M10 14l-7 7"/></svg>';
      state.dom.expandBtn.title = state.isCollapsed ? 'Expand timeline editor' : 'Collapse to compact strip';
    }

    // Coordinated bottom action row visibility rule:
    // When expanded, the app's bottom action row (Hide all, Mute all, Report, Play) must hide
    // When collapsed, the action row returns!
    const ovFoot = document.querySelector('.ov-foot');
    if (ovFoot) {
      ovFoot.classList.toggle('hidden-by-timeline', !state.isCollapsed);
    }
    document.body.classList.toggle('timeline-is-expanded', !state.isCollapsed);
  }

  function addClip(soundId, trackIndex, startTime, extraMeta) {
    snapshotHistory();
    const meta = resolveSoundMeta(soundId);
    const reqTrack = typeof trackIndex === 'number' ? trackIndex : 0;
    const reqStart = typeof startTime === 'number' ? startTime : state.playheadTime;
    const placed = resolveClipPlacement(reqStart, meta.duration, reqTrack, {
      keepTrack: !!(extraMeta && extraMeta.keepTrack)
    });
    const newClip = {
      id: meta.id,
      name: meta.name,
      path: meta.path,
      originalDuration: meta.duration,
      onsetSec: meta.onsetSec,
      duration: meta.duration,
      startTime: placed.startTime,
      track: placed.track,
      trimStart: 0,
      trimEnd: 0,
      muted: false,
      gainDb: clampGainDb((extraMeta && typeof extraMeta.gainDb === 'number') ? extraMeta.gainDb : 0),
      fadeInMs: (extraMeta && extraMeta.fadeInMs !== undefined) ? clampFadeMs(extraMeta.fadeInMs) : 0,
      fadeOutMs: (extraMeta && extraMeta.fadeOutMs !== undefined) ? clampFadeMs(extraMeta.fadeOutMs) : 0,
      layerType: (extraMeta && extraMeta.layerType === 'music') ? 'music' : 'sfx',
      voiceFx: (extraMeta && VOICE_FX_PRESETS[extraMeta.voiceFx]) ? extraMeta.voiceFx : 'none',
      keyframes: (extraMeta && Array.isArray(extraMeta.keyframes)) ? extraMeta.keyframes.slice() : [],
      isCustom: !!(extraMeta && extraMeta.isCustom),
      isDetailExpanded: false,
      eventId: (extraMeta && extraMeta.eventId) || null,
      beatTime: (extraMeta && typeof extraMeta.beatTime === 'number') ? extraMeta.beatTime : null
    };
    state.clips.push(newClip);
    if (extraMeta && extraMeta.select) {
      state.selectedClipIndex = state.clips.length - 1;
    }
    persistState();
    renderAll();
    if (extraMeta && extraMeta.select && typeof state.onClipSelect === 'function') {
      state.onClipSelect({ index: state.selectedClipIndex, clip: newClip });
    }
    notifyClipChange('add', newClip);
    return newClip;
  }

  function removeClip(index, opts) {
    if (index >= 0 && index < state.clips.length) {
      if (!(opts && opts.skipHistory)) snapshotHistory();
      const [removed] = state.clips.splice(index, 1);
      state.selectedClipIndex = -1;
      if (!(opts && opts.skipPersist)) persistState();
      renderAll();
      if (!(opts && opts.skipNotify)) notifyClipChange('delete', removed);
      return removed;
    }
    return null;
  }

  function moveClip(index, startTime, trackIdx, opts) {
    const clip = state.clips[index];
    if (!clip) return null;
    if (!(opts && opts.skipHistory)) snapshotHistory();
    const maxTrack = Math.max(0, (state.tracks ? state.tracks.length : 3) - 1);
    const nextTrack = (typeof trackIdx === 'number' && Number.isFinite(trackIdx))
      ? Math.max(0, Math.min(maxTrack, Math.floor(trackIdx)))
      : (clip.track || 0);
    const nextStart = Math.max(0, Number(startTime) || 0);
    const placed = resolveClipPlacement(nextStart, clip.duration || 0.2, nextTrack, {
      excludeIndex: index,
      keepTrack: !!(opts && opts.keepTrack)
    });
    clip.startTime = placed.startTime;
    clip.track = placed.track;
    if (!(opts && opts.skipPersist)) persistState();
    renderAll();
    if (!(opts && opts.skipNotify)) notifyClipChange('move', clip);
    return clip;
  }

  function replaceClip(index, soundId, extraMeta) {
    const clip = state.clips[index];
    if (!clip) return null;
    if (!(extraMeta && extraMeta.skipHistory)) snapshotHistory();
    const meta = resolveSoundMeta(soundId);
    const maxTrack = Math.max(0, (state.tracks ? state.tracks.length : 3) - 1);
    clip.id = meta.id;
    clip.name = meta.name;
    clip.path = meta.path;
    clip.originalDuration = meta.duration;
    clip.onsetSec = meta.onsetSec;
    clip.duration = (extraMeta && typeof extraMeta.duration === 'number') ? Math.max(0.05, extraMeta.duration) : meta.duration;
    clip.trimStart = 0;
    clip.trimEnd = 0;
    clip.peaks = null;
    clip.planMissingAsset = false;
    if (extraMeta && typeof extraMeta.startTime === 'number') {
      clip.startTime = Math.max(0, extraMeta.startTime);
    }
    if (extraMeta && typeof extraMeta.track === 'number') {
      clip.track = Math.max(0, Math.min(maxTrack, Math.floor(extraMeta.track)));
    }
    if (extraMeta && typeof extraMeta.gainDb === 'number') {
      clip.gainDb = clampGainDb(extraMeta.gainDb);
    }
    if (extraMeta && typeof extraMeta.role === 'string') {
      clip.planRole = extraMeta.role;
    }
    if (!(extraMeta && extraMeta.skipPersist)) persistState();
    renderAll();
    if (!(extraMeta && extraMeta.skipNotify)) notifyClipChange('replace', clip);
    return clip;
  }

  function resetStarter() {
    snapshotHistory();
    if (state.stageEvents && state.stageEvents.length) {
      state.clips = [];
    } else {
      state.clips = STARTER_CLIPS.map(c => hydrateClip(c));
    }
    persistState();
    renderAll();
    notifyClipChange('reset', null);
  }

  // DOM initialization
  function init(containerEl) {
    if (!containerEl) return;
    state.dom.container = containerEl;
    loadPersistedState();

    containerEl.className = 'sfx-timeline' + (state.isCollapsed ? ' is-collapsed' : '');
    containerEl.innerHTML = `
      <div class="tl-resize-handle" id="tlResizeHandle" title="Drag up/down to resize timeline height (double-click to reset)" role="separator" aria-orientation="horizontal" aria-label="Resize timeline height"><span class="tl-resize-pill"></span></div>
      <!-- Timeline Header Row: box-free CapCut-style toolbar strip -->
      <div class="tl-header-row">
        <div class="tl-header-group tl-header-left">
          <button type="button" class="tl-tool-btn" id="tlUndoBtn" title="Undo" aria-label="Undo">
            <svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2.35" stroke-linecap="round" stroke-linejoin="round"><path d="M3 7v6h6"/><path d="M21 17a9 9 0 0 0-9-9 9 9 0 0 0-6 2.3L3 13"/></svg>
          </button>
          <button type="button" class="tl-tool-btn" id="tlRedoBtn" title="Redo" aria-label="Redo">
            <svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2.35" stroke-linecap="round" stroke-linejoin="round"><path d="M21 7v6h-6"/><path d="M3 17a9 9 0 0 1 9-9 9 9 0 0 1 6 2.3L21 13"/></svg>
          </button>
          <span class="tl-header-sep" aria-hidden="true"></span>
          <button type="button" class="tl-tool-btn" id="tlRazorBtn" title="Split clip at playhead" aria-label="Split clip">
            <svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2.35" stroke-linecap="round" stroke-linejoin="round"><circle cx="6" cy="6" r="3"/><circle cx="6" cy="18" r="3"/><line x1="20" y1="4" x2="8.12" y2="15.88"/><line x1="14.47" y1="14.48" x2="20" y2="20"/><line x1="8.12" y1="8.12" x2="12" y2="12"/></svg>
          </button>
          <button type="button" class="tl-tool-btn" id="tlAddBtn" title="Add sound from selected event or tile" aria-label="Add clip">
            <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/></svg>
          </button>
          <span class="tl-header-sep" aria-hidden="true"></span>
          <span class="tl-dur-chip mono" id="tlDurChip">~ 7.00s</span>
          <button type="button" class="tl-tool-btn ${state.snapEnabled ? 'is-active' : ''}" id="tlSnapBtn" title="Toggle magnetic snapping" aria-label="Toggle snapping">
            <svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2.35" stroke-linecap="round" stroke-linejoin="round"><path d="M6 3v7a6 6 0 0 0 12 0V3"/><line x1="6" y1="7" x2="18" y2="7"/></svg>
          </button>
        </div>

        <div class="tl-header-group tl-header-center">
          <button type="button" class="tl-play-pill" id="tlPlayBtn" title="Play" aria-label="Play">
            ${SVG_PLAY}
          </button>
          <span class="tl-time-readout mono" id="tlTimeReadout"><span class="tl-time-cur">00:00.00</span><span class="tl-time-sep">|</span><span class="tl-time-tot">00:07.00</span></span>
        </div>

        <div class="tl-header-group tl-header-right">
          <div class="tl-zoom-group">
            <button type="button" class="tl-tool-btn" id="tlZoomOut" title="Zoom out" aria-label="Zoom out">
              <svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2.35" stroke-linecap="round"><circle cx="11" cy="11" r="7"/><line x1="21" y1="21" x2="16.65" y2="16.65"/><line x1="8" y1="11" x2="14" y2="11"/></svg>
            </button>
            <input type="range" class="tl-zoom-slider" id="tlZoomSlider" min="0" max="100" step="1" value="${ppsToSlider(state.pixelsPerSecond)}" title="Zoom level">
            <button type="button" class="tl-tool-btn" id="tlZoomIn" title="Zoom in" aria-label="Zoom in">
              <svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2.35" stroke-linecap="round"><circle cx="11" cy="11" r="7"/><line x1="21" y1="21" x2="16.65" y2="16.65"/><line x1="11" y1="8" x2="11" y2="14"/><line x1="8" y1="11" x2="14" y2="11"/></svg>
            </button>
          </div>
          <span class="tl-header-sep" aria-hidden="true"></span>
          <button type="button" class="tl-tool-btn" id="tlResetBtn" title="Reset arrangement" aria-label="Reset">
            <svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2.35" stroke-linecap="round" stroke-linejoin="round"><path d="M21.5 2v6h-6M21.34 15.57a10 10 0 1 1-.57-8.38l5.67-5.67"/></svg>
          </button>
          <button type="button" class="tl-tool-btn tl-expand-toggle" id="tlExpandBtn" title="Collapse / Expand timeline" aria-label="Toggle timeline">
            <svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2.35" stroke-linecap="round" stroke-linejoin="round"><path d="M4 14h6v6M20 10h-6V4M14 10l7-7M10 14l-7 7"/></svg>
          </button>
        </div>
      </div>

      <!-- Main Editor Surface: Left Lane Headers & Right Scrollable Grid -->
      <div class="tl-body">
        <div class="tl-editor-grid">
          <!-- Fixed Lane Headers on the Left -->
          <div class="tl-headers-column" id="tlHeadersColumn">
            <div class="tl-headers-corner"><span class="tl-headers-title">TRACKS</span></div>
            <div class="tl-headers-word-spacer" id="tlWordSpacer" aria-hidden="true">WORDS</div>
            <div class="tl-lane-headers" id="tlLaneHeaders"></div>
          </div>

          <!-- Horizontally Scrollable Timeline Track Area -->
          <div class="tl-scroll-viewport" id="tlScrollViewport">
            <div class="tl-canvas-wrap" id="tlCanvasWrap">
              <!-- Themed Hover Guideline & Time Tooltip ("tool time") -->
              <div class="tl-hover-indicator" id="tlHoverIndicator">
                <div class="tl-hover-time" id="tlHoverTime">00:00.00</div>
                <div class="tl-hover-line"></div>
              </div>
              <!-- Time Ruler with full-height playhead -->
              <div class="tl-ruler" id="tlRuler"></div>
              <!-- Transcript Word & Lint Ruler (shown when words.json / plan.json active) -->
              <div class="tl-word-ruler hidden" id="tlWordRuler" aria-label="Transcript word ruler"></div>
              <!-- Track Lanes -->
              <div class="tl-lanes-container" id="tlLanesContainer"></div>
              <!-- Playhead line and handle -->
              <div class="tl-playhead" id="tlPlayhead">
                <div class="tl-playhead-handle" title="Drag playhead"></div>
                <div class="tl-playhead-line"></div>
              </div>
            </div>
          </div>
        </div>
      </div>
    `;

    // Cache DOM refs
    state.dom.resizeHandle = containerEl.querySelector('#tlResizeHandle');
    state.dom.playBtn = containerEl.querySelector('#tlPlayBtn');
    state.dom.timeReadout = containerEl.querySelector('#tlTimeReadout');
    state.dom.durChip = containerEl.querySelector('#tlDurChip');
    state.dom.zoomSlider = containerEl.querySelector('#tlZoomSlider');
    state.dom.zoomIn = containerEl.querySelector('#tlZoomIn');
    state.dom.zoomOut = containerEl.querySelector('#tlZoomOut');
    state.dom.snapBtn = containerEl.querySelector('#tlSnapBtn');
    state.dom.undoBtn = containerEl.querySelector('#tlUndoBtn');
    state.dom.redoBtn = containerEl.querySelector('#tlRedoBtn');
    state.dom.razorBtn = containerEl.querySelector('#tlRazorBtn');
    state.dom.addBtn = containerEl.querySelector('#tlAddBtn');
    state.dom.resetBtn = containerEl.querySelector('#tlResetBtn');
    state.dom.expandBtn = containerEl.querySelector('#tlExpandBtn');
    state.dom.laneHeaders = containerEl.querySelector('#tlLaneHeaders');
    state.dom.scrollViewport = containerEl.querySelector('#tlScrollViewport');
    state.dom.canvasWrap = containerEl.querySelector('#tlCanvasWrap');
    state.dom.ruler = containerEl.querySelector('#tlRuler');
    state.dom.wordRuler = containerEl.querySelector('#tlWordRuler');
    state.dom.lanesContainer = containerEl.querySelector('#tlLanesContainer');
    state.dom.playhead = containerEl.querySelector('#tlPlayhead');

    // Attach Toolbar Listeners
    state.dom.playBtn.addEventListener('click', () => {
      if (state.isPlaying) pause();
      else play();
    });

    state.dom.expandBtn.addEventListener('click', toggleCollapse);

    if (state.dom.resizeHandle) {
      state.dom.resizeHandle.addEventListener('dblclick', (e) => {
        e.stopPropagation();
        setLaneHeight(DEFAULT_LANE_H);
      });
      state.dom.resizeHandle.addEventListener('pointerdown', (e) => {
        if (e.button !== 0 || state.isCollapsed) return;
        e.preventDefault();
        e.stopPropagation();
        try { state.dom.resizeHandle.setPointerCapture(e.pointerId); } catch (_) {}
        state.isInteracting = true;
        state.dom.resizeHandle.classList.add('is-dragging');
        document.body.style.cursor = 'ns-resize';
        const startY = e.clientY;
        const startLaneH = state.laneHeight || DEFAULT_LANE_H;
        const visibleLanes = Math.max(1, state.tracks.filter(t => t.visible).length);

        function onMove(ev) {
          const deltaY = ev.clientY - startY;
          const nextH = startLaneH - (deltaY / visibleLanes);
          setLaneHeight(nextH, { skipPersist: true });
        }
        function onUp() {
          state.isInteracting = false;
          state.dom.resizeHandle.classList.remove('is-dragging');
          document.body.style.cursor = '';
          try { state.dom.resizeHandle.releasePointerCapture(e.pointerId); } catch (_) {}
          window.removeEventListener('pointermove', onMove);
          window.removeEventListener('pointerup', onUp);
          window.removeEventListener('pointercancel', onUp);
          persistState();
        }
        window.addEventListener('pointermove', onMove);
        window.addEventListener('pointerup', onUp);
        window.addEventListener('pointercancel', onUp);
      });
    }

    state.dom.zoomSlider.addEventListener('input', (e) => {
      setZoom(sliderToPps(parseInt(e.target.value, 10)));
    });

    state.dom.zoomIn.addEventListener('click', () => {
      const next = Math.max(state.pixelsPerSecond + 5, Math.round(state.pixelsPerSecond * 1.35));
      setZoom(next);
    });
    state.dom.zoomOut.addEventListener('click', () => {
      const next = Math.min(state.pixelsPerSecond - 5, Math.round(state.pixelsPerSecond / 1.35));
      setZoom(next);
    });

    if (state.dom.scrollViewport) {
      let scrollRedrawRaf = 0;
      state.dom.scrollViewport.addEventListener('scroll', () => {
        if (typeof state.onViewportSync === 'function') {
          state.onViewportSync({ scrollLeft: state.dom.scrollViewport.scrollLeft, pps: state.pixelsPerSecond, renderWidth: getRenderWidth(), playheadTime: state.playheadTime, scrollOnly: true });
        }
        if (scrollRedrawRaf) return;
        const schedule = typeof requestAnimationFrame === 'function' ? requestAnimationFrame : (fn => setTimeout(fn, 16));
        scrollRedrawRaf = schedule(() => {
          scrollRedrawRaf = 0;
          redrawAllWaveforms();
          renderWordRuler();
        });
      }, { passive: true });
      state.dom.scrollViewport.addEventListener('wheel', (e) => {
        if (!e.ctrlKey && !e.altKey) return;
        e.preventDefault();
        const vp = state.dom.scrollViewport;
        const vpRect = vp.getBoundingClientRect();
        const offsetPx = e.clientX - vpRect.left;
        const timeAtCursor = Math.max(0, (vp.scrollLeft + offsetPx) / state.pixelsPerSecond);
        const factor = e.deltaY < 0 ? 1.2 : (1 / 1.2);
        const nextPps = e.deltaY < 0
          ? Math.max(state.pixelsPerSecond + 2, Math.round(state.pixelsPerSecond * factor))
          : Math.min(state.pixelsPerSecond - 2, Math.round(state.pixelsPerSecond * factor));
        setZoom(nextPps, { timeSec: timeAtCursor, viewportOffsetPx: offsetPx });
      }, { passive: false });
    }

    state.dom.snapBtn.addEventListener('click', () => {
      state.snapEnabled = !state.snapEnabled;
      state.dom.snapBtn.classList.toggle('is-active', state.snapEnabled);
      persistState();
    });

    state.dom.undoBtn.addEventListener('click', undo);
    state.dom.redoBtn.addEventListener('click', redo);

    state.dom.razorBtn.addEventListener('click', () => {
      if (state.selectedClipIndex >= 0) {
        snapshotHistory();
        splitClipAtTime(state.selectedClipIndex, state.playheadTime);
      }
    });

    state.dom.addBtn.addEventListener('click', () => {
      if (typeof window !== 'undefined' && window.SFX_GET_CURRENT_SOUND) {
        const cur = window.SFX_GET_CURRENT_SOUND();
        if (cur) addClip(cur, 0, state.playheadTime);
      }
    });

    state.dom.resetBtn.addEventListener('click', resetStarter);

    // Ruler click: deselects and seeks playhead
    state.dom.ruler.addEventListener('pointerdown', (e) => {
      deselectClip();
      const rect = state.dom.ruler.getBoundingClientRect();
      const clickX = e.clientX - rect.left;
      seek(Math.max(0, clickX / state.pixelsPerSecond));
    });

    // Empty canvas click: deselects and seeks playhead
    if (state.dom.lanesContainer) {
      state.dom.lanesContainer.addEventListener('pointerdown', (e) => {
        if (e.target.closest('.tl-clip')) return;
        deselectClip();
        const rect = state.dom.lanesContainer.getBoundingClientRect();
        const clickX = e.clientX - rect.left;
        seek(Math.max(0, clickX / state.pixelsPerSecond));
      });
    }

    if (state.dom.canvasWrap) {
      state.dom.canvasWrap.addEventListener('pointerdown', (e) => {
        if (e.target.closest('.tl-clip') || e.target.closest('.tl-ruler') || e.target.closest('.tl-lanes-container') || e.target.closest('.tl-playhead')) return;
        deselectClip();
        const rect = state.dom.lanesContainer ? state.dom.lanesContainer.getBoundingClientRect() : state.dom.canvasWrap.getBoundingClientRect();
        const clickX = e.clientX - rect.left;
        seek(Math.max(0, clickX / state.pixelsPerSecond));
      });
    }

    const playheadHandle = containerEl.querySelector('.tl-playhead-handle');
    if (playheadHandle) {
      playheadHandle.addEventListener('pointerdown', (e) => {
        e.stopPropagation();
        deselectClip();
        try { playheadHandle.setPointerCapture(e.pointerId); } catch (_) {}

        function onMove(ev) {
          const rect = state.dom.ruler.getBoundingClientRect();
          const clickX = ev.clientX - rect.left;
          seek(Math.max(0, clickX / state.pixelsPerSecond));
        }
        function onUp() {
          try { playheadHandle.releasePointerCapture(e.pointerId); } catch (_) {}
          window.removeEventListener('pointermove', onMove);
          window.removeEventListener('pointerup', onUp);
          playheadHandle.removeEventListener('pointermove', onMove);
          playheadHandle.removeEventListener('pointerup', onUp);
        }
        window.addEventListener('pointermove', onMove);
        window.addEventListener('pointerup', onUp);
        playheadHandle.addEventListener('pointermove', onMove);
        playheadHandle.addEventListener('pointerup', onUp);
      });
    }

    // Dismiss popover and selection on outside click or Escape
    document.addEventListener('pointerdown', (e) => {
      if (!e.target.closest('.tl-popover') && !e.target.closest('.tl-clip') && !e.target.closest('.tl-canvas-wrap') && !(state.keepSelectionSelector && e.target.closest(state.keepSelectionSelector))) {
        deselectClip();
      }
    });

    document.addEventListener('keydown', (e) => {
      if (e._sfxHandled) return;
      if (e.key === 'Escape') {
        deselectClip();
        return;
      }
      if (!state.dom.container || state.dom.container.offsetParent === null) return;
      const active = document.activeElement;
      if (active && (active.tagName === 'INPUT' || active.tagName === 'TEXTAREA' || active.tagName === 'SELECT' || active.isContentEditable)) return;

      const fps = getActiveFps();
      if ((e.key === 'Backspace' || e.key === 'Delete') && !e.ctrlKey && !e.metaKey && !e.altKey) {
        if (state.selectedKeyframe &&
            state.selectedKeyframe.clipIndex === state.selectedClipIndex &&
            state.selectedKeyframe.clipIndex >= 0 &&
            state.clips[state.selectedKeyframe.clipIndex] &&
            Array.isArray(state.clips[state.selectedKeyframe.clipIndex].keyframes) &&
            state.selectedKeyframe.kfIndex >= 0 &&
            state.selectedKeyframe.kfIndex < state.clips[state.selectedKeyframe.clipIndex].keyframes.length) {
          e.preventDefault();
          removeClipKeyframe(state.selectedKeyframe.clipIndex, state.selectedKeyframe.kfIndex);
          return;
        }
        if (deleteSelectedClip()) {
          e.preventDefault();
          return;
        }
      }
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        if (e.shiftKey) redo();
        else undo();
        return;
      }
      if (!e.ctrlKey && !e.metaKey && !e.altKey && (e.key === ',' || e.key === '.')) {
        e.preventDefault();
        const dir = e.key === '.' ? 1 : -1;
        const curFrame = Math.round(state.playheadTime * fps);
        seek(Math.max(0, (curFrame + dir) / fps));
        return;
      }
      if ((e.altKey || e.shiftKey) && (e.key === 'ArrowLeft' || e.key === 'ArrowRight')) {
        if (state.selectedClipIndex >= 0 && state.clips[state.selectedClipIndex]) {
          e.preventDefault();
          const clip = state.clips[state.selectedClipIndex];
          const dir = e.key === 'ArrowRight' ? 1 : -1;
          snapshotHistory();
          clip.startTime = Math.max(0, Math.round((clip.startTime + dir / fps) * 1000) / 1000);
          persistState();
          renderAll();
          const el = state.dom.lanesContainer ? state.dom.lanesContainer.querySelector('.tl-clip[data-index="' + state.selectedClipIndex + '"]') : null;
          if (el) selectClip(state.selectedClipIndex, el);
          notifyClipChange('move', clip);
        } else {
          e.preventDefault();
          const dir = e.key === 'ArrowRight' ? 1 : -1;
          const curFrame = Math.round(state.playheadTime * fps);
          seek(Math.max(0, (curFrame + dir) / fps));
        }
      }
    });

    // Theme observer
    if (typeof MutationObserver !== 'undefined' && document.documentElement) {
      const observer = new MutationObserver((mutations) => {
        for (const m of mutations) {
          if (m.type === 'attributes' && m.attributeName === 'data-theme') {
            renderAll();
          }
        }
      });
      observer.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
    }

    // Themed hover guideline & time tooltip ("tool time")
    const hoverIndicator = containerEl.querySelector('#tlHoverIndicator');
    const hoverTime = containerEl.querySelector('#tlHoverTime');

    if (state.dom.canvasWrap && hoverIndicator && hoverTime) {
      state.dom.canvasWrap.addEventListener('pointermove', (e) => {
        if (state.isInteracting || e.buttons > 0) {
          hoverIndicator.classList.remove('is-visible');
          return;
        }
        const rect = state.dom.canvasWrap.getBoundingClientRect();
        const mouseX = e.clientX - rect.left;
        if (mouseX < 0 || mouseX > state.dom.canvasWrap.scrollWidth) {
          hoverIndicator.classList.remove('is-visible');
          return;
        }
        const rawSec = Math.max(0, mouseX / state.pixelsPerSecond);
        const fps = getActiveFps();
        hoverIndicator.classList.add('is-visible');
        if (isFrameZoom()) {
          const snappedSec = Math.round(rawSec * fps) / fps;
          const frameIdx = Math.round(snappedSec * fps);
          hoverIndicator.style.left = (snappedSec * state.pixelsPerSecond) + 'px';
          hoverTime.textContent = formatFrameTime(snappedSec, fps) + ' · ' + frameIdx + 'f';
        } else {
          hoverIndicator.style.left = mouseX + 'px';
          hoverTime.textContent = formatTime(rawSec);
        }
      });

      state.dom.canvasWrap.addEventListener('pointerleave', () => {
        hoverIndicator.classList.remove('is-visible');
      });
    }

    // Audio file Drag & Drop support
    initAudioDragAndDrop(state.dom.scrollViewport);

    // Window & container resize observer to keep ruler and tracks continuously full-width
    window.addEventListener('resize', () => {
      updateTimelineWidth();
    });
    if (typeof ResizeObserver === 'function' && state.dom.scrollViewport) {
      const ro = new ResizeObserver(() => {
        updateTimelineWidth();
      });
      ro.observe(state.dom.scrollViewport);
    }

    applyLaneHeight();
    applyCollapseUI();
    renderAll();
  }

  function getTrackIndexFromY(clientY) {
    if (!state.dom.lanesContainer) return 0;
    const lanes = Array.from(state.dom.lanesContainer.querySelectorAll('.tl-lane'));
    for (const lane of lanes) {
      const r = lane.getBoundingClientRect();
      if (clientY >= r.top && clientY <= r.bottom) {
        return parseInt(lane.dataset.track, 10) || 0;
      }
    }
    if (lanes.length) {
      const last = lanes[lanes.length - 1];
      if (clientY > last.getBoundingClientRect().bottom) {
        return parseInt(last.dataset.track, 10) || 0;
      }
    }
    return 0;
  }

  function getTimeFromClientX(clientX, applySnap, onsetSec) {
    const rect = state.dom.lanesContainer
      ? state.dom.lanesContainer.getBoundingClientRect()
      : (state.dom.canvasWrap ? state.dom.canvasWrap.getBoundingClientRect() : { left: 0 });
    const dropX = (typeof clientX === 'number' ? clientX : 0) - rect.left;
    let t = Math.max(0, dropX / state.pixelsPerSecond);
    if (applySnap) {
      let snappedToBeat = false;
      const magThresh = Math.min(0.08, 14 / state.pixelsPerSecond);
      if (Array.isArray(state.stageEvents)) {
        const onset = Number(onsetSec) || 0;
        for (const ev of state.stageEvents) {
          if (typeof ev.t === 'number') {
            const aligned = Math.max(0, ev.t - onset);
            if (Math.abs(t - aligned) < magThresh) {
              t = aligned;
              snappedToBeat = true;
              break;
            }
            if (Math.abs(t - ev.t) < magThresh) {
              t = ev.t;
              snappedToBeat = true;
              break;
            }
          }
        }
      }
      if (!snappedToBeat) {
        t = quantizeTime(t);
      }
    }
    return t;
  }

  function isPointInTimeline(clientX, clientY) {
    if (state.isCollapsed || !state.dom.container) return false;
    const target = state.dom.scrollViewport || state.dom.container;
    const r = target.getBoundingClientRect();
    if (!r.width || !r.height) return false;
    return clientX >= r.left && clientX <= r.right && clientY >= r.top && clientY <= r.bottom;
  }

  function clearTileHover() {
    if (state.dom.scrollViewport) state.dom.scrollViewport.classList.remove('is-drag-over');
    if (state.dom.lanesContainer) {
      state.dom.lanesContainer.querySelectorAll('.tl-lane').forEach(l => l.classList.remove('is-drop-target'));
    }
    if (state.dom.container) {
      const hoverInd = state.dom.container.querySelector('#tlHoverIndicator');
      if (hoverInd) hoverInd.classList.remove('is-visible');
    }
  }

  function previewTileHover(clientX, clientY, soundId) {
    if (!state.dom.scrollViewport) return;
    state.dom.scrollViewport.classList.add('is-drag-over');
    const targetTrack = getTrackIndexFromY(clientY);
    if (state.dom.lanesContainer) {
      state.dom.lanesContainer.querySelectorAll('.tl-lane').forEach(l => {
        l.classList.toggle('is-drop-target', parseInt(l.dataset.track, 10) === targetTrack);
      });
    }
    const meta = soundId ? resolveSoundMeta(soundId) : { onsetSec: 0 };
    const t = getTimeFromClientX(clientX, state.snapEnabled, meta.onsetSec);
    if (state.dom.container) {
      const hoverInd = state.dom.container.querySelector('#tlHoverIndicator');
      const hoverTime = state.dom.container.querySelector('#tlHoverTime');
      if (hoverInd && hoverTime) {
        hoverInd.classList.add('is-visible');
        hoverInd.style.left = (t * state.pixelsPerSecond) + 'px';
        if (isFrameZoom()) {
          const fps = getActiveFps();
          hoverTime.textContent = formatFrameTime(t, fps) + ' · ' + Math.round(t * fps) + 'f';
        } else {
          hoverTime.textContent = formatTime(t);
        }
      }
    }
  }

  function dropTileAtPoint(soundId, clientX, clientY, fallbackEventId) {
    if (!soundId) return null;
    clearTileHover();
    const meta = resolveSoundMeta(soundId);
    const maxTrackIdx = Math.max(0, (state.tracks ? state.tracks.length : 3) - 1);
    const targetTrack = Math.min(maxTrackIdx, Math.max(0, getTrackIndexFromY(clientY)));
    const startTime = getTimeFromClientX(clientX, state.snapEnabled, meta.onsetSec);

    let targetEvent = null;
    if (Array.isArray(state.stageEvents) && state.stageEvents.length) {
      let best = null;
      let bestDist = Infinity;
      const landTime = startTime + (meta.onsetSec || 0);
      for (const ev of state.stageEvents) {
        const d = Math.abs(ev.t - landTime);
        if (d < bestDist) {
          bestDist = d;
          best = ev;
        }
      }
      if (best && bestDist <= 0.15) {
        targetEvent = best.id;
      } else if (fallbackEventId) {
        targetEvent = fallbackEventId;
      } else if (best) {
        targetEvent = best.id;
      }
    }

    const evObj = targetEvent && Array.isArray(state.stageEvents)
      ? state.stageEvents.find(e => e.id === targetEvent)
      : null;

    snapshotHistory();
    let clip = null;
    let clipIdx = targetEvent ? state.clips.findIndex(c => c.eventId === targetEvent) : -1;
    const placed = resolveClipPlacement(startTime, meta.duration, targetTrack, { excludeIndex: clipIdx });
    if (clipIdx >= 0) {
      clip = Object.assign(state.clips[clipIdx], {
        id: meta.id,
        name: meta.name,
        path: meta.path,
        originalDuration: meta.duration,
        onsetSec: meta.onsetSec,
        duration: meta.duration,
        startTime: placed.startTime,
        track: placed.track,
        trimStart: 0,
        trimEnd: 0,
        muted: false,
        gainDb: 0,
        eventId: targetEvent,
        beatTime: evObj ? evObj.t : null
      });
    } else {
      clip = {
        id: meta.id,
        name: meta.name,
        path: meta.path,
        originalDuration: meta.duration,
        onsetSec: meta.onsetSec,
        duration: meta.duration,
        startTime: placed.startTime,
        track: placed.track,
        trimStart: 0,
        trimEnd: 0,
        muted: false,
        gainDb: 0,
        isDetailExpanded: false,
        eventId: targetEvent,
        beatTime: evObj ? evObj.t : null
      };
      state.clips.push(clip);
      clipIdx = state.clips.length - 1;
    }

    persistState();
    renderAll();
    const el = state.dom.lanesContainer ? state.dom.lanesContainer.querySelector('.tl-clip[data-index="' + clipIdx + '"]') : null;
    selectClip(clipIdx, el);
    notifyClipChange('drop', clip);

    return {
      clip,
      eventId: targetEvent,
      startTime: clip.startTime,
      track: clip.track
    };
  }

  function configureStageSync(opts) {
    if (!opts || typeof opts !== 'object') return;
    if (typeof opts.onSeekVideo === 'function') state.onSeekVideo = opts.onSeekVideo;
    if (typeof opts.onPlayVideo === 'function') state.onPlayVideo = opts.onPlayVideo;
    if (typeof opts.onPauseVideo === 'function') state.onPauseVideo = opts.onPauseVideo;
    if (typeof opts.onClipChange === 'function') state.onClipChange = opts.onClipChange;
    if (typeof opts.getVideoTime === 'function') state.getVideoTime = opts.getVideoTime;
    if (typeof opts.onClipSelect === 'function') state.onClipSelect = opts.onClipSelect;
    if (typeof opts.onClipLiveUpdate === 'function') state.onClipLiveUpdate = opts.onClipLiveUpdate;
    if (typeof opts.onWordDblClick === 'function') state.onWordDblClick = opts.onWordDblClick;
    if (typeof opts.onViewportSync === 'function') state.onViewportSync = opts.onViewportSync;
    if (typeof opts.keepSelectionSelector === 'string') state.keepSelectionSelector = opts.keepSelectionSelector;
  }

  function setPipelineMode(enabled, opts) {
    if (enabled) {
      if (!state.pipelineMode) {
        state.legacyTracks = JSON.parse(JSON.stringify(state.tracks));
      }
      state.pipelineMode = true;
      state.tracks = (opts && Array.isArray(opts.tracks) && opts.tracks.length)
        ? JSON.parse(JSON.stringify(opts.tracks))
        : JSON.parse(JSON.stringify(TRACK_CONFIG));
    } else {
      state.pipelineMode = false;
      state.tracks = (Array.isArray(state.legacyTracks) && state.legacyTracks.length === 3)
        ? state.legacyTracks
        : JSON.parse(JSON.stringify(TRACK_CONFIG));
      state.legacyTracks = null;
      const maxIdx = Math.max(0, state.tracks.length - 1);
      if (Array.isArray(state.clips)) {
        state.clips.forEach((c) => {
          if (c && (c.track || 0) > maxIdx) c.track = maxIdx;
        });
      }
    }
    state.lastRulerKey = '';
    state.lastWordRulerKey = '';
    if (state.dom && state.dom.container) {
      state.dom.container.classList.toggle('is-pipeline-mode', !!state.pipelineMode);
      renderAll();
    }
    return state.tracks.slice();
  }

  function setWordRulerData(data) {
    const d = (data && typeof data === 'object') ? data : {};
    state.wordRuler = {
      words: Array.isArray(d.words) ? d.words : [],
      groups: Array.isArray(d.groups) ? d.groups : [],
      lintMarkers: Array.isArray(d.lintMarkers) ? d.lintMarkers : [],
      emphasisInk: d.emphasisInk || '#58CC02'
    };
    state.lastWordRulerKey = '';
    renderWordRuler();
  }

  function loadPipelineClips(clips, durationSec, fps) {
    if (Number.isFinite(Number(durationSec)) && Number(durationSec) > 0) {
      state.stageDuration = Number(durationSec);
    }
    if (Number.isFinite(Number(fps)) && Number(fps) > 0) {
      state.stageFps = Math.round(Number(fps));
    }
    state.clips = Array.isArray(clips) ? clips.map((c) => hydrateClip(Object.assign({}, c))) : [];
    state.selectedClipIndex = -1;
    state.selectedKeyframe = { clipIndex: -1, kfIndex: -1 };
    state.lastRulerKey = '';
    state.lastWordRulerKey = '';
    if (state.dom && state.dom.container) {
      hidePopover();
      renderAll();
    }
    notifyClipChange('pipeline-load', null);
    return state.clips.slice();
  }

  function syncStageCues(opts) {
    if (!opts) return;
    if (state.activeSlot) {
      state.clipsBySlot[state.activeSlot] = state.clips;
    }
    const stageKey = opts.stageKey || 'overlay';
    const prevStageKey = state.stageKey;
    const variantId = opts.variantId || 'default';
    const newSlot = stageKey + ':' + variantId;

    state.stageKey = stageKey;
    state.stageDuration = Number.isFinite(Number(opts.durationSec)) ? Number(opts.durationSec) : 7.0;
    state.stageFps = Number.isFinite(Number(opts.fps)) && Number(opts.fps) > 0 ? Math.round(Number(opts.fps)) : DEFAULT_FPS;
    state.stageEvents = Array.isArray(opts.events) ? opts.events.slice() : [];
    state.activeSlot = newSlot;

    if (prevStageKey !== stageKey && state.stageDuration > 12) {
      const vp = state.dom.scrollViewport;
      const vpW = (vp && vp.clientWidth > 120) ? vp.clientWidth : 720;
      const fitPps = Math.max(20, Math.min(100, Math.round(vpW / Math.min(state.stageDuration, 20))));
      state.pixelsPerSecond = fitPps;
      if (state.dom.zoomSlider) state.dom.zoomSlider.value = String(ppsToSlider(fitPps));
      if (vp) vp.scrollLeft = 0;
    }

    const existingList = Array.isArray(state.clipsBySlot[newSlot]) ? state.clipsBySlot[newSlot] : [];
    const picks = opts.picks || {};
    const mutedIds = opts.mutedIds instanceof Set ? opts.mutedIds : new Set(Array.isArray(opts.mutedIds) ? opts.mutedIds : []);

    const nextClips = existingList.filter(c => c.isCustom || !c.eventId);

    state.stageEvents.forEach((ev, idx) => {
      const sound = picks[ev.id];
      if (!sound) return;
      const meta = resolveSoundMeta(sound);
      const prev = existingList.find(c => c.eventId === ev.id);
      const isMuted = mutedIds.has(ev.id);

      if (prev && prev.id === meta.id) {
        prev.muted = isMuted || !!prev.userMuted;
        prev.gainDb = clampGainDb(typeof prev.gainDb === 'number' ? prev.gainDb : 0);
        prev.beatTime = ev.t;
        prev.onsetSec = meta.onsetSec;
        nextClips.push(prev);
      } else {
        const playAt = Math.max(0, Number((ev.t - (meta.onsetSec || 0)).toFixed(3)));
        nextClips.push({
          id: meta.id,
          name: meta.name,
          path: meta.path,
          originalDuration: meta.duration,
          onsetSec: meta.onsetSec,
          duration: meta.duration,
          startTime: playAt,
          track: prev ? prev.track : (idx % 3),
          trimStart: 0,
          trimEnd: 0,
          muted: isMuted,
          gainDb: prev && typeof prev.gainDb === 'number' ? clampGainDb(prev.gainDb) : 0,
          isDetailExpanded: prev ? !!prev.isDetailExpanded : false,
          eventId: ev.id,
          beatTime: ev.t
        });
      }
    });

    nextClips.sort((a, b) => a.startTime - b.startTime || a.track - b.track);
    resolveAllTrackOverlaps(nextClips);
    state.clips = nextClips;
    state.clipsBySlot[newSlot] = nextClips;
    if (state.selectedClipIndex >= state.clips.length) {
      state.selectedClipIndex = -1;
      hidePopover();
    }
    persistState();
    renderAll();
  }

  function getCalibrationData() {
    const fps = getActiveFps();
    const eventsById = new Map((state.stageEvents || []).map(ev => [ev.id, ev]));
    return state.clips.map(clip => {
      const ev = clip.eventId ? eventsById.get(clip.eventId) : null;
      const beatTime = ev ? ev.t : (typeof clip.beatTime === 'number' ? clip.beatTime : null);
      const rawOnset = Number.isFinite(clip.onsetSec) ? clip.onsetSec : 0;
      const effectiveOnset = Math.max(0, rawOnset - (clip.trimStart || 0));
      const transientLandSec = Number((clip.startTime + effectiveOnset).toFixed(3));
      const offsetFromBeatSec = beatTime != null ? Number((transientLandSec - beatTime).toFixed(3)) : null;
      const trackCfg = state.tracks[clip.track || 0];
      const trackVol = trackCfg ? trackCfg.volume : 0.8;
      const trackGainDb = Number((20 * Math.log10(Math.max(0.01, trackVol))).toFixed(1));
      const clipGainDb = clampGainDb(typeof clip.gainDb === 'number' ? clip.gainDb : 0);
      const netGainDb = Number((trackGainDb + clipGainDb).toFixed(1));
      const startFrame = Math.round(clip.startTime * fps);
      const beatFrame = beatTime != null ? Math.round(beatTime * fps) : null;
      const transientFrame = Math.round(transientLandSec * fps);
      const offsetFrames = offsetFromBeatSec != null ? Math.round(offsetFromBeatSec * fps) : null;
      return {
        clipId: clip.id,
        name: clip.name,
        eventId: clip.eventId || null,
        fps: fps,
        beatTime: beatTime,
        startTime: Number(clip.startTime.toFixed(3)),
        duration: Number(clip.duration.toFixed(3)),
        trimStart: Number((clip.trimStart || 0).toFixed(3)),
        trimEnd: Number((clip.trimEnd || 0).toFixed(3)),
        onsetSec: rawOnset,
        transientLandSec: transientLandSec,
        offsetFromBeatSec: offsetFromBeatSec,
        startFrame: startFrame,
        beatFrame: beatFrame,
        transientFrame: transientFrame,
        offsetFrames: offsetFrames,
        at: beatTime != null ? Number(beatTime.toFixed(3)) : transientLandSec,
        start_s: Number(clip.startTime.toFixed(3)),
        end_s: Number((clip.startTime + clip.duration).toFixed(3)),
        dur_s: Number(clip.duration.toFixed(3)),
        onset_in_clip_s: Number(effectiveOnset.toFixed(4)),
        gainDb: clipGainDb,
        trackGainDb: trackGainDb,
        gain_db: netGainDb,
        track: clip.track || 0,
        trackVolume: trackVol,
        muted: !!(clip.muted || (trackCfg && trackCfg.muted)),
        isCustom: !!clip.isCustom
      };
    });
  }

  function initAudioDragAndDrop(viewport) {
    if (!viewport) return;

    viewport.addEventListener('dragenter', (e) => {
      e.preventDefault();
      viewport.classList.add('is-drag-over');
    });

    viewport.addEventListener('dragover', (e) => {
      e.preventDefault();
      if (e.dataTransfer) e.dataTransfer.dropEffect = 'copy';
      previewTileHover(e.clientX, e.clientY, null);
    });

    viewport.addEventListener('dragleave', (e) => {
      if (!viewport.contains(e.relatedTarget)) {
        clearTileHover();
      }
    });

    viewport.addEventListener('drop', async (e) => {
      e.preventDefault();
      e.stopPropagation();
      const targetTrack = getTrackIndexFromY(e.clientY);
      clearTileHover();

      const files = Array.from((e.dataTransfer && e.dataTransfer.files) || []);
      const audioFile = files.find(f => (f.type && f.type.startsWith('audio/')) || /\.(wav|mp3|ogg|m4a|aac|flac)$/i.test(f.name));
      if (!audioFile) {
        if (typeof window !== 'undefined' && window.showToast) {
          window.showToast('Please drop an audio file (.wav, .mp3, .ogg)');
        }
        return;
      }

      await handleDroppedAudioFile(audioFile, targetTrack, e.clientX);
    });
  }

  async function handleDroppedAudioFile(file, trackIndex, clientX, extraMeta) {
    const ctx = getAudioContext();
    if (!ctx) return;
    if (ctx.state === 'suspended') {
      try { await ctx.resume(); } catch (_) {}
    }

    try {
      const arrayBuffer = await file.arrayBuffer();
      const audioBuffer = await ctx.decodeAudioData(arrayBuffer);
      const customId = 'custom-' + Date.now() + '-' + Math.random().toString(36).slice(2, 6);

      state.customAudioBuffers.set(customId, audioBuffer);
      cachePeakOverview(customId, audioBuffer);

      const startTime = getTimeFromClientX(clientX, state.snapEnabled, 0);
      const placed = resolveClipPlacement(startTime, audioBuffer.duration, trackIndex, { keepTrack: true });

      const cleanName = (file.name || 'custom-audio').replace(/\.[^/.]+$/, '');
      const newClip = {
        id: customId,
        name: cleanName,
        path: customId,
        originalDuration: audioBuffer.duration,
        onsetSec: 0,
        duration: audioBuffer.duration,
        startTime: placed.startTime,
        track: placed.track,
        trimStart: 0,
        trimEnd: 0,
        muted: false,
        gainDb: 0,
        isDetailExpanded: false,
        isCustom: true,
        layerType: (extraMeta && extraMeta.layerType === 'music') ? 'music' : 'sfx',
        fadeInMs: clampFadeMs(extraMeta && extraMeta.fadeInMs),
        fadeOutMs: clampFadeMs(extraMeta && extraMeta.fadeOutMs),
        voiceFx: 'none',
        keyframes: [],
        eventId: null,
        beatTime: null
      };

      snapshotHistory();
      state.clips.push(newClip);
      persistState();
      renderAll();
      selectClip(state.clips.length - 1);
      notifyClipChange('add', newClip);

      if (typeof window !== 'undefined' && window.showToast) {
        window.showToast('Added audio: ' + cleanName + ' (' + audioBuffer.duration.toFixed(2) + 's)');
      }
      return newClip;
    } catch (err) {
      console.warn('[SFX-TIMELINE] Failed to decode dropped audio:', err);
      if (typeof window !== 'undefined' && window.showToast) {
        window.showToast('Could not decode audio file: ' + (file.name || ''));
      }
      return null;
    }
  }

  async function decodeAudioFile(file) {
    if (!file) return null;
    const ctx = getAudioContext();
    if (!ctx) return null;
    const arrayBuffer = await file.arrayBuffer();
    return await ctx.decodeAudioData(arrayBuffer);
  }

  async function registerCustomAudio(customId, fileOrBlob) {
    if (!customId || !fileOrBlob) return null;
    try {
      const audioBuffer = await decodeAudioFile(fileOrBlob);
      if (!audioBuffer) return null;
      state.customAudioBuffers.set(String(customId), audioBuffer);
      cachePeakOverview(String(customId), audioBuffer);
      const usedInClips = Array.isArray(state.clips) && state.clips.some(c => c && (c.id === customId || c.path === customId));
      if (usedInClips && state.dom && state.dom.lanesContainer) {
        renderLanes();
      }
      return audioBuffer;
    } catch (e) {
      return null;
    }
  }

  async function addCustomAudioFile(file, trackIdx, startTimeSec, extraMeta) {
    if (!file) return null;
    try {
      const audioBuffer = (extraMeta && extraMeta.audioBuffer) ? extraMeta.audioBuffer : await decodeAudioFile(file);
      if (!audioBuffer) return null;
      const customId = (extraMeta && extraMeta.customId) ? String(extraMeta.customId) : ('custom-' + Date.now() + '-' + Math.random().toString(36).slice(2, 6));
      state.customAudioBuffers.set(customId, audioBuffer);
      cachePeakOverview(customId, audioBuffer);

      const cleanName = (file.name || 'Custom Audio').replace(/\.[^/.]+$/, '');
      const tIdx = Math.max(0, Math.min(state.tracks.length - 1, Number(trackIdx) || 0));
      const startSec = Math.max(0, Number(startTimeSec) || 0);
      const isMusic = extraMeta && extraMeta.layerType === 'music';
      const maxDur = (extraMeta && Number(extraMeta.maxDurationSec) > 0) ? Number(extraMeta.maxDurationSec) : audioBuffer.duration;
      const clipDur = Math.max(0.1, Math.min(audioBuffer.duration, maxDur));
      const maxFade = Math.floor(clipDur * 350);
      const fin = clampFadeMs(extraMeta && extraMeta.fadeInMs !== undefined ? Math.min(extraMeta.fadeInMs, maxFade) : (isMusic ? Math.min(600, maxFade) : 0));
      const fout = clampFadeMs(extraMeta && extraMeta.fadeOutMs !== undefined ? Math.min(extraMeta.fadeOutMs, maxFade) : (isMusic ? Math.min(1000, maxFade) : 0));
      const placed = resolveClipPlacement(startSec, clipDur, tIdx, { keepTrack: !!(extraMeta && extraMeta.keepTrack) });

      const newClip = {
        id: customId,
        name: cleanName,
        path: customId,
        track: placed.track,
        startTime: placed.startTime,
        duration: Math.round(clipDur * 1000) / 1000,
        originalDuration: audioBuffer.duration,
        trimStart: 0,
        trimEnd: Math.max(0, audioBuffer.duration - clipDur),
        muted: false,
        gainDb: isMusic ? -8 : 0,
        fadeInMs: fin,
        fadeOutMs: fout,
        voiceFx: 'none',
        layerType: isMusic ? 'music' : 'sfx',
        keyframes: [],
        isDetailExpanded: false,
        isCustom: true,
        eventId: null,
        beatTime: null
      };

      snapshotHistory();
      state.clips.push(newClip);
      persistState();
      renderAll();
      selectClip(state.clips.length - 1);
      notifyClipChange('add', newClip);
      return newClip;
    } catch (err) {
      console.warn('[SFX-TIMELINE] Failed to add custom audio:', err);
      return null;
    }
  }

  // Public exports
  return {
    init,
    play,
    pause,
    seek,
    setZoom,
    setLaneHeight,
    toggleCollapse,
    toggleSnap,
    undo,
    redo,
    addClip,
    removeClip,
    moveClip,
    replaceClip,
    deleteSelected: deleteSelectedClip,
    duplicateSelected: duplicateSelectedClip,
    toggleMuteSelected: toggleMuteSelectedClip,
    splitSelected: splitSelectedClip,
    resetStarter,
    splitClipAtTime,
    selectClip: (idx) => {
      if (typeof idx === 'number' && state.clips[idx]) {
        const el = state.dom.lanesContainer ? state.dom.lanesContainer.querySelector('.tl-clip[data-index="' + idx + '"]') : null;
        selectClip(idx, el);
      }
    },
    deselectClip,
    getState: () => ({
      clips: state.clips.slice(),
      tracks: state.tracks.slice(),
      playheadTime: state.playheadTime,
      pixelsPerSecond: state.pixelsPerSecond,
      laneHeight: state.laneHeight,
      isPlaying: state.isPlaying,
      isCollapsed: state.isCollapsed,
      snapEnabled: state.snapEnabled,
      selectedClipIndex: state.selectedClipIndex,
      totalDuration: getTotalDuration(),
      stageKey: state.stageKey,
      stageDuration: state.stageDuration,
      stageFps: state.stageFps,
      isFrameZoom: isFrameZoom()
    }),
    getPeaks: (clipOrPath, bins) => typeof clipOrPath === 'string' ? getClipPeaks({ path: clipOrPath }, bins) : getClipPeaks(clipOrPath, bins),
    extractPeaks,
    parseWavPCM,
    formatTime,
    formatFrameTime,
    getAdaptiveRulerSteps,
    formatRulerLabel,
    getRenderWidth,
    ppsToSlider,
    sliderToPps,
    setClipGain,
    setClipFades,
    setClipMuted,
    setClipVoiceFx,
    auditionClip,
    cancelAutoStop: clearAutoStop,
    addClipKeyframe,
    removeClipKeyframe,
    hasTrackConflict,
    findNearestValidStartOnTrack,
    resolveClipPlacement,
    resolveAllTrackOverlaps,
    resolveSoundMeta,
    resolveFetchUrl,
    refreshPackAudio,
    VOICE_FX_PRESETS,
    connectVoiceFxChain,
    clampFadeMs,
    applyClipFadeEnvelope,
    clampGainDb,
    formatGainDb,
    handleDroppedAudioFile,
    decodeAudioFile,
    registerCustomAudio,
    addCustomAudioFile,
    configureStageSync,
    syncStageCues,
    setPipelineMode,
    setWordRulerData,
    loadPipelineClips,
    isPointInTimeline,
    previewTileHover,
    clearTileHover,
    dropTileAtPoint,
    getCalibrationData,
    getAudioBuffer: async (path) => {
      if (!path) return null;
      if (state.customAudioBuffers && state.customAudioBuffers.has(path)) {
        return state.customAudioBuffers.get(path);
      }
      if (state.audioBuffers && state.audioBuffers.has(path)) {
        return state.audioBuffers.get(path);
      }
      if (typeof path === 'string' && !path.startsWith('custom-')) {
        try { return await fetchAndDecodeBuffer(path); } catch (e) { return null; }
      }
      return null;
    }
  };
});
