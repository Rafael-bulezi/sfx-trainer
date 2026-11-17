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
    { id: 0, label: '1', name: 'SFX A', colorDark: '#58CC02', colorLight: '#3E9B00', bgDark: 'rgba(30,56,38,0.7)', bgLight: 'rgba(88,204,2,0.15)', borderDark: 'rgba(88,204,2,0.85)', borderLight: '#58CC02', volume: 0.85, muted: false, visible: true },
    { id: 1, label: '2', name: 'SFX B', colorDark: '#1CB0F6', colorLight: '#0E86BE', bgDark: 'rgba(18,51,70,0.7)', bgLight: 'rgba(28,176,246,0.15)', borderDark: 'rgba(28,176,246,0.85)', borderLight: '#0E86BE', volume: 0.80, muted: false, visible: true },
    { id: 2, label: '3', name: 'SFX C', colorDark: '#CE82FF', colorLight: '#8A3FFC', bgDark: 'rgba(46,27,69,0.7)', bgLight: 'rgba(206,130,255,0.15)', borderDark: 'rgba(206,130,255,0.85)', borderLight: '#8A3FFC', volume: 0.75, muted: false, visible: true }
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
        (buffer[pos + 4] | (buffer[pos + 5] << 8) | (buffer[pos + 6] << 16) | (buffer[pos + 7] << 24));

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
      pos += 8 + chunkSize;
    }

    if (dataPos < 0) return null;
    const bytesPerSample = bitsPerSample / 8;
    const numSamples = Math.floor(dataLen / (channels * bytesPerSample));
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

  // State
  const state = {
    clips: [],
    tracks: JSON.parse(JSON.stringify(TRACK_CONFIG)),
    playheadTime: 0.0,
    pixelsPerSecond: 100, // 40 to 240
    isCollapsed: false,
    isPlaying: false,
    snapEnabled: true,
    selectedClipIndex: -1,
    history: [],
    redoStack: [],
    audioCtx: null,
    audioBuffers: new Map(),
    customAudioBuffers: new Map(),
    rawPcmMap: new Map(),
    activeSources: [],
    animFrameId: null,
    timerId: null,
    playbackStartPerfTime: 0,
    playbackStartPlayhead: 0,
    dom: {}
  };

  function getAudioContext() {
    if (!state.audioCtx) {
      const AudioCtx = (typeof window !== 'undefined' && (window.AudioContext || window.webkitAudioContext)) || (typeof AudioContext !== 'undefined' ? AudioContext : null);
      if (AudioCtx) state.audioCtx = new AudioCtx();
    }
    return state.audioCtx;
  }

  function resolveSoundMeta(soundId) {
    let cat = null;
    if (typeof window !== 'undefined' && window.SFX_CATALOG && window.SFX_CATALOG.sounds) {
      cat = window.SFX_CATALOG.sounds;
    }
    const key = soundId.endsWith('.wav') ? soundId : (soundId + '.wav');
    const entry = (cat && cat[key]) || {};
    return {
      id: key,
      name: entry.label || entry.id || soundId.replace('.wav', ''),
      path: entry.path || ('assets/sfx/' + key),
      duration: entry.duration || 1.0,
      kindLabel: entry.kindLabel || 'SFX'
    };
  }

  function snapshotHistory() {
    state.history.push(JSON.stringify({
      clips: state.clips,
      tracks: state.tracks
    }));
    if (state.history.length > 30) state.history.shift();
    state.redoStack = [];
  }

  function undo() {
    if (!state.history.length) return;
    state.redoStack.push(JSON.stringify({
      clips: state.clips,
      tracks: state.tracks
    }));
    const prev = JSON.parse(state.history.pop());
    state.clips = prev.clips;
    state.tracks = prev.tracks;
    persistState();
    renderAll();
  }

  function redo() {
    if (!state.redoStack.length) return;
    state.history.push(JSON.stringify({
      clips: state.clips,
      tracks: state.tracks
    }));
    const next = JSON.parse(state.redoStack.pop());
    state.clips = next.clips;
    state.tracks = next.tracks;
    persistState();
    renderAll();
  }

  function loadPersistedState() {
    if (typeof localStorage === 'undefined') return;
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const data = JSON.parse(raw);
        if (Array.isArray(data.clips) && data.clips.length) {
          state.clips = data.clips.map(c => {
            if (c.id && c.id.startsWith('custom-')) {
              return {
                id: c.id,
                name: c.name || 'Custom Audio',
                path: c.id,
                originalDuration: typeof c.duration === 'number' ? c.duration : 1.0,
                duration: typeof c.duration === 'number' ? c.duration : 1.0,
                startTime: Math.max(0, typeof c.startTime === 'number' ? c.startTime : 0.0),
                track: Math.min(2, Math.max(0, typeof c.track === 'number' ? c.track : 0)),
                trimStart: c.trimStart || 0,
                trimEnd: c.trimEnd || 0,
                muted: !!c.muted,
                isDetailExpanded: !!c.isDetailExpanded,
                isCustom: true
              };
            }
            const meta = resolveSoundMeta(c.id);
            return {
              id: meta.id,
              name: meta.name,
              path: meta.path,
              originalDuration: meta.duration,
              duration: typeof c.duration === 'number' ? c.duration : meta.duration,
              startTime: Math.max(0, typeof c.startTime === 'number' ? c.startTime : 0.0),
              track: Math.min(2, Math.max(0, typeof c.track === 'number' ? c.track : 0)),
              trimStart: c.trimStart || 0,
              trimEnd: c.trimEnd || 0,
              muted: !!c.muted,
              isDetailExpanded: !!c.isDetailExpanded
            };
          });
        }
        if (Array.isArray(data.tracks) && data.tracks.length === 3) {
          state.tracks = data.tracks;
        }
        if (typeof data.pixelsPerSecond === 'number') {
          state.pixelsPerSecond = Math.max(40, Math.min(240, data.pixelsPerSecond));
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

    if (!state.clips.length) {
      state.clips = STARTER_CLIPS.map(c => {
        const meta = resolveSoundMeta(c.id);
        return {
          id: meta.id,
          name: meta.name,
          path: meta.path,
          originalDuration: meta.duration,
          duration: meta.duration,
          startTime: c.startTime,
          track: c.track || 0,
          trimStart: 0,
          trimEnd: 0,
          muted: false,
          isDetailExpanded: false
        };
      });
    }
  }

  function persistState() {
    if (typeof localStorage === 'undefined') return;
    try {
      const payload = {
        clips: state.clips.map(c => ({
          id: c.id,
          startTime: Math.round(c.startTime * 1000) / 1000,
          duration: Math.round(c.duration * 1000) / 1000,
          track: c.track || 0,
          trimStart: Math.round((c.trimStart || 0) * 1000) / 1000,
          trimEnd: Math.round((c.trimEnd || 0) * 1000) / 1000,
          muted: !!c.muted,
          isDetailExpanded: !!c.isDetailExpanded
        })),
        tracks: state.tracks,
        pixelsPerSecond: state.pixelsPerSecond,
        isCollapsed: state.isCollapsed,
        snapEnabled: state.snapEnabled
      };
      localStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
    } catch (e) {
      // ignore
    }
  }

  async function fetchAndDecodeBuffer(path) {
    if (state.audioBuffers.has(path)) return state.audioBuffers.get(path);
    const ctx = getAudioContext();
    if (!ctx) return null;
    const resp = await fetch(path);
    if (!resp.ok) throw new Error('HTTP ' + resp.status + ' loading ' + path);
    const arrayBuffer = await resp.arrayBuffer();
    const audioBuffer = await ctx.decodeAudioData(arrayBuffer);
    state.audioBuffers.set(path, audioBuffer);
    state.rawPcmMap.set(path, audioBuffer.getChannelData(0));
    return audioBuffer;
  }

  async function getClipPeaks(clip, numBins) {
    const bins = numBins || 100;
    let pcm = state.rawPcmMap.get(clip.path);
    if (!pcm && clip.path && !clip.path.startsWith('custom-')) {
      try {
        await fetchAndDecodeBuffer(clip.path);
        pcm = state.rawPcmMap.get(clip.path);
      } catch (e) {
        // ignore
      }
    }
    if (!pcm) return new Float32Array(bins);

    const orig = clip.originalDuration || clip.duration;
    const trimStartRatio = Math.max(0, Math.min(0.9, (clip.trimStart || 0) / orig));
    const trimEndRatio = Math.max(0, Math.min(0.9, (clip.trimEnd || 0) / orig));

    return extractPeaks(pcm, bins, trimStartRatio, trimEndRatio);
  }

  function formatTime(sec) {
    const s = Math.max(0, sec || 0);
    const m = Math.floor(s / 60);
    const rem = (s % 60).toFixed(2);
    return (m < 10 ? '0' : '') + m + ':' + (rem < 10 ? '0' : '') + rem;
  }

  function getTotalDuration() {
    let maxEnd = 7.0; // match 7.00s reference duration
    for (const c of state.clips) {
      const end = c.startTime + c.duration;
      if (end > maxEnd) maxEnd = end;
    }
    return Math.ceil(maxEnd * 2) / 2; // snap to nearest half second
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

  // Draw waveform with discrete vertical amplitude bars (CapCut style)
  function drawWaveformOnCanvas(canvas, peaks, trackIndex, isDark) {
    if (!canvas) return;
    const dpr = typeof window !== 'undefined' ? (window.devicePixelRatio || 1) : 1;
    const w = canvas.clientWidth || canvas.width || 100;
    const h = canvas.clientHeight || canvas.height || 26;

    canvas.width = Math.max(10, Math.floor(w * dpr));
    canvas.height = Math.max(10, Math.floor(h * dpr));

    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.scale(dpr, dpr);
    ctx.clearRect(0, 0, w, h);

    if (!peaks || !peaks.length) return;

    const centerY = h / 2;
    const maxBarHeight = Math.max(2, (h / 2) - 3);
    const barWidth = 2;
    const barGap = 1.5;
    const step = barWidth + barGap;
    const numBars = Math.max(1, Math.floor((w - 2) / step));

    const trackCfg = TRACK_CONFIG[trackIndex % TRACK_CONFIG.length];
    ctx.fillStyle = isDark ? trackCfg.colorDark : trackCfg.colorLight;

    for (let b = 0; b < numBars; b++) {
      const x = 1 + b * step;
      const peakIdx = Math.min(peaks.length - 1, Math.floor((b / numBars) * peaks.length));
      const amp = Math.max(0.08, Math.min(1, peaks[peakIdx]));
      const barH = Math.max(2, amp * maxBarHeight);

      const topY = centerY - barH;
      const totalH = barH * 2;
      const r = Math.min(barWidth / 2, barH);

      ctx.beginPath();
      if (typeof ctx.roundRect === 'function') {
        ctx.roundRect(x, topY, barWidth, totalH, r);
      } else {
        ctx.rect(x, topY, barWidth, totalH);
      }
      ctx.fill();
    }
  }

  function renderRuler(rulerEl, totalDuration, pps) {
    if (!rulerEl) return;
    rulerEl.innerHTML = '';
    const renderWidth = getRenderWidth();
    rulerEl.style.width = renderWidth + 'px';

    const renderDuration = renderWidth / pps;
    const majorStep = pps >= 150 ? 0.5 : 1.0;
    const minorStep = majorStep / 5;

    for (let t = 0; t <= renderDuration + 0.01; t += minorStep) {
      const rounded = Math.round(t * 100) / 100;
      const isMajor = Math.abs(rounded % majorStep) < 0.01 || Math.abs((rounded % majorStep) - majorStep) < 0.01;
      const x = rounded * pps;

      const tick = document.createElement('div');
      tick.className = 'tl-ruler-tick ' + (isMajor ? 'major' : 'minor');
      tick.style.left = x + 'px';
      rulerEl.appendChild(tick);

      if (isMajor) {
        const lbl = document.createElement('span');
        lbl.className = 'tl-ruler-label';
        lbl.style.left = x + 'px';
        lbl.textContent = rounded.toFixed(1) + 's';
        rulerEl.appendChild(lbl);
      }
    }
  }

  // Render Lane Headers
  function renderLaneHeaders(laneHeadersEl) {
    if (!laneHeadersEl) return;
    laneHeadersEl.innerHTML = '';

    state.tracks.forEach((track, idx) => {
      const header = document.createElement('div');
      header.className = 'tl-lane-header';
      header.dataset.trackIndex = String(idx);

      header.innerHTML = `
        <span class="tl-lane-handle" title="Drag track handle">::</span>
        <span class="tl-lane-num" title="Track ${track.label}">${track.label}</span>
        <button type="button" class="tl-lane-btn tl-eye-btn ${track.visible ? 'on' : 'off'}" title="Toggle lane visibility">
          <svg viewBox="0 0 24 24" width="12" height="12" fill="none" stroke="currentColor" stroke-width="2.2"><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/><circle cx="12" cy="12" r="3"/></svg>
        </button>
        <button type="button" class="tl-lane-btn tl-spk-btn ${track.muted ? 'muted' : 'on'}" title="Mute/unmute lane">
          <svg viewBox="0 0 24 24" width="12" height="12" fill="none" stroke="currentColor" stroke-width="2.2"><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"/><path d="M15.54 8.46a5 5 0 0 1 0 7.07"/></svg>
        </button>
        <input type="range" class="tl-lane-vol" min="0" max="1" step="0.05" value="${track.volume}" title="Volume ${Math.round(track.volume * 100)}%">
        <div class="tl-level-meter" title="Level meter">
          <span class="tl-meter-bar tl-meter-l"></span>
          <span class="tl-meter-bar tl-meter-r"></span>
        </div>
      `;

      // Event handlers
      const eyeBtn = header.querySelector('.tl-eye-btn');
      eyeBtn.addEventListener('click', () => {
        track.visible = !track.visible;
        eyeBtn.className = 'tl-lane-btn tl-eye-btn ' + (track.visible ? 'on' : 'off');
        persistState();
        renderLanes();
      });

      const spkBtn = header.querySelector('.tl-spk-btn');
      spkBtn.addEventListener('click', () => {
        track.muted = !track.muted;
        spkBtn.className = 'tl-lane-btn tl-spk-btn ' + (track.muted ? 'muted' : 'on');
        persistState();
      });

      const volInput = header.querySelector('.tl-lane-vol');
      volInput.addEventListener('input', (e) => {
        track.volume = parseFloat(e.target.value);
        volInput.title = 'Volume ' + Math.round(track.volume * 100) + '%';
        persistState();
      });

      laneHeadersEl.appendChild(header);
    });
  }

  // Render Lanes and multi-track clips
  function renderLanes() {
    if (!state.dom.lanesContainer) return;
    state.dom.lanesContainer.innerHTML = '';
    const renderWidth = getRenderWidth();
    const isDark = isCurrentDarkTheme();

    state.tracks.forEach((track, trackIdx) => {
      if (!track.visible) return;

      const lane = document.createElement('div');
      lane.className = 'tl-lane track-' + trackIdx;
      lane.dataset.track = String(trackIdx);
      lane.style.width = renderWidth + 'px';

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

  function createClipElement(clip, index, trackIdx, isDark) {
    const clipEl = document.createElement('div');
    clipEl.className = 'tl-clip track-' + trackIdx +
      (state.selectedClipIndex === index ? ' is-selected' : '') +
      (clip.isDetailExpanded ? ' is-detail-expanded' : '') +
      (clip.muted ? ' is-muted' : '');
    clipEl.dataset.index = String(index);

    const pps = state.pixelsPerSecond;
    const leftPx = clip.startTime * pps;
    const widthPx = clip.duration * pps;

    clipEl.style.left = leftPx + 'px';
    clipEl.style.width = widthPx + 'px';
    if (widthPx < 65) {
      clipEl.classList.add('is-narrow');
    }

    const trackCfg = TRACK_CONFIG[trackIdx % TRACK_CONFIG.length];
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
          <span class="tl-clip-dur">${clip.duration.toFixed(2)}s</span>
        </div>
        <canvas class="tl-clip-canvas"></canvas>
      </div>
      <div class="tl-clip-handle tl-handle-right" title="Trim end">
        <span class="tl-handle-grip"></span>
      </div>
      <button type="button" class="tl-clip-expand-grip" title="${clip.isDetailExpanded ? 'Collapse clip detail' : 'Expand clip detail'}">
        <svg viewBox="0 0 24 24" width="8" height="8" fill="currentColor"><path d="M12 16l-6-6h12z"/></svg>
      </button>
    `;

    const canvas = clipEl.querySelector('.tl-clip-canvas');

    // Async decode and draw peaks
    getClipPeaks(clip, Math.min(160, Math.max(30, Math.floor(widthPx / 2))))
      .then(peaks => {
        clip.peaks = peaks;
        drawWaveformOnCanvas(canvas, peaks, trackIdx, isDark);
      })
      .catch(err => {
        console.warn('[SFX-TIMELINE] Could not decode clip peaks:', clip.id, err);
      });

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
      selectClip(index, clipEl);
      try { leftHandle.setPointerCapture(e.pointerId); } catch (_) {}
      snapshotHistory();
      state.isInteracting = true;
      document.body.style.cursor = 'ew-resize';

      const startX = e.clientX;
      const initialStartTime = clip.startTime;
      const initialDur = clip.duration;
      const origDur = clip.originalDuration || initialDur;
      const initialTrimStart = clip.trimStart || 0;

      function onMove(ev) {
        const deltaX = ev.clientX - startX;
        const deltaSec = deltaX / state.pixelsPerSecond;
        const newTrimStart = Math.max(0, Math.min(origDur - 0.05, initialTrimStart + deltaSec));
        const appliedTrimChange = newTrimStart - initialTrimStart;

        clip.trimStart = newTrimStart;
        clip.startTime = initialStartTime + appliedTrimChange;
        clip.duration = Math.max(0.05, initialDur - appliedTrimChange);

        clipEl.style.left = (clip.startTime * state.pixelsPerSecond) + 'px';
        clipEl.style.width = (clip.duration * state.pixelsPerSecond) + 'px';
        clipEl.classList.toggle('is-narrow', clip.duration * state.pixelsPerSecond < 65);
        clipEl.querySelector('.tl-clip-dur').textContent = clip.duration.toFixed(2) + 's';

        getClipPeaks(clip, Math.min(160, Math.max(30, Math.floor(clip.duration * state.pixelsPerSecond / 2))))
          .then(p => drawWaveformOnCanvas(canvas, p, trackIdx, isDark));
      }

      function onUp() {
        state.isInteracting = false;
        document.body.style.cursor = '';
        try { leftHandle.releasePointerCapture(e.pointerId); } catch (_) {}
        window.removeEventListener('pointermove', onMove);
        window.removeEventListener('pointerup', onUp);
        leftHandle.removeEventListener('pointermove', onMove);
        leftHandle.removeEventListener('pointerup', onUp);
        persistState();
        updateTimelineWidth();
      }

      window.addEventListener('pointermove', onMove);
      window.addEventListener('pointerup', onUp);
      leftHandle.addEventListener('pointermove', onMove);
      leftHandle.addEventListener('pointerup', onUp);
    });

    // Right trim handle interaction
    const rightHandle = clipEl.querySelector('.tl-handle-right');
    rightHandle.addEventListener('pointerdown', (e) => {
      e.stopPropagation();
      selectClip(index, clipEl);
      try { rightHandle.setPointerCapture(e.pointerId); } catch (_) {}
      snapshotHistory();
      state.isInteracting = true;
      document.body.style.cursor = 'ew-resize';

      const startX = e.clientX;
      const initialDur = clip.duration;
      const origDur = clip.originalDuration || initialDur;
      const initialTrimEnd = clip.trimEnd || 0;

      function onMove(ev) {
        const deltaX = ev.clientX - startX;
        const deltaSec = deltaX / state.pixelsPerSecond;
        const maxAllowedDur = origDur - (clip.trimStart || 0);
        const newDur = Math.max(0.05, Math.min(maxAllowedDur, initialDur + deltaSec));

        clip.duration = newDur;
        clip.trimEnd = Math.max(0, origDur - (clip.trimStart || 0) - newDur);

        clipEl.style.width = (clip.duration * state.pixelsPerSecond) + 'px';
        clipEl.classList.toggle('is-narrow', clip.duration * state.pixelsPerSecond < 65);
        clipEl.querySelector('.tl-clip-dur').textContent = clip.duration.toFixed(2) + 's';

        getClipPeaks(clip, Math.min(160, Math.max(30, Math.floor(clip.duration * state.pixelsPerSecond / 2))))
          .then(p => drawWaveformOnCanvas(canvas, p, trackIdx, isDark));
      }

      function onUp() {
        state.isInteracting = false;
        document.body.style.cursor = '';
        try { rightHandle.releasePointerCapture(e.pointerId); } catch (_) {}
        window.removeEventListener('pointermove', onMove);
        window.removeEventListener('pointerup', onUp);
        rightHandle.removeEventListener('pointermove', onMove);
        rightHandle.removeEventListener('pointerup', onUp);
        persistState();
        updateTimelineWidth();
      }

      window.addEventListener('pointermove', onMove);
      window.addEventListener('pointerup', onUp);
      rightHandle.addEventListener('pointermove', onMove);
      rightHandle.addEventListener('pointerup', onUp);
    });

    // Clip body click and drag
    clipEl.addEventListener('pointerdown', (e) => {
      if (e.target.closest('.tl-clip-handle') || e.target.closest('.tl-clip-expand-grip')) return;
      if (e.button !== 0) return;

      selectClip(index, clipEl);

      const startX = e.clientX;
      const initialStartTime = clip.startTime;
      let hasDragged = false;
      state.isInteracting = true;
      clipEl.setPointerCapture(e.pointerId);

      function onMove(ev) {
        const deltaX = ev.clientX - startX;
        if (Math.abs(deltaX) > 3) hasDragged = true;
        let newStartTime = Math.max(0, initialStartTime + (deltaX / state.pixelsPerSecond));
        document.body.style.cursor = 'move';

        // Snapping magnet
        if (state.snapEnabled) {
          newStartTime = Math.round(newStartTime * 20) / 20; // 0.05s snap
        }

        clip.startTime = newStartTime;
        clipEl.style.left = (newStartTime * state.pixelsPerSecond) + 'px';
        updateTimelineWidth();
        positionPopover(clipEl);
      }

      function onUp() {
        state.isInteracting = false;
        document.body.style.cursor = '';
        try { clipEl.releasePointerCapture(e.pointerId); } catch (_) {}
        window.removeEventListener('pointermove', onMove);
        window.removeEventListener('pointerup', onUp);
        clipEl.removeEventListener('pointermove', onMove);
        clipEl.removeEventListener('pointerup', onUp);
        if (hasDragged) {
          snapshotHistory();
          persistState();
        }
      }

      window.addEventListener('pointermove', onMove);
      window.addEventListener('pointerup', onUp);
      clipEl.addEventListener('pointermove', onMove);
      clipEl.addEventListener('pointerup', onUp);
    });

    return clipEl;
  }

  // Clip Popover beside selected clip
  function selectClip(index, clipEl) {
    state.selectedClipIndex = index;
    const clip = state.clips[index];
    if (!clip) return;

    // Highlight
    if (state.dom.lanesContainer) {
      state.dom.lanesContainer.querySelectorAll('.tl-clip').forEach(el => {
        el.classList.toggle('is-selected', parseInt(el.dataset.index, 10) === index);
      });
    }

    showPopover(clip, clipEl);
  }

  function deselectClip() {
    state.selectedClipIndex = -1;
    if (state.dom.lanesContainer) {
      state.dom.lanesContainer.querySelectorAll('.tl-clip').forEach(el => {
        el.classList.remove('is-selected');
      });
    }
    hidePopover();
  }

  function showPopover(clip, clipEl) {
    if (typeof document === 'undefined') return;
    let popover = state.dom.popover;
    if (!popover) {
      popover = document.createElement('div');
      popover.className = 'tl-popover';
      popover.setAttribute('role', 'menu');
      document.body.appendChild(popover);
      state.dom.popover = popover;
    }

    popover.innerHTML = `
      <div class="tl-popover-title">${clip.name}</div>
      <button type="button" class="tl-pop-action" id="tlPopPlay">
        <svg viewBox="0 0 24 24" width="11" height="11" fill="currentColor"><polygon points="6,4 20,12 6,20"/></svg>
        Play from here
      </button>
      <button type="button" class="tl-pop-action" id="tlPopDup">
        <svg viewBox="0 0 24 24" width="11" height="11" fill="none" stroke="currentColor" stroke-width="2"><rect x="9" y="9" width="13" height="13" rx="2" ry="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/></svg>
        Duplicate
      </button>
      <button type="button" class="tl-pop-action" id="tlPopMute">
        <svg viewBox="0 0 24 24" width="11" height="11" fill="none" stroke="currentColor" stroke-width="2"><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"/><line x1="23" y1="9" x2="17" y2="15"/><line x1="17" y1="9" x2="23" y2="15"/></svg>
        ${clip.muted ? 'Unmute' : 'Mute'}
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
    popover.querySelector('#tlPopPlay').onclick = () => {
      seek(clip.startTime);
      play();
      hidePopover();
    };
    popover.querySelector('#tlPopDup').onclick = () => {
      snapshotHistory();
      const newClip = JSON.parse(JSON.stringify(clip));
      newClip.startTime = clip.startTime + clip.duration + 0.1;
      state.clips.push(newClip);
      persistState();
      renderAll();
      hidePopover();
    };
    popover.querySelector('#tlPopMute').onclick = () => {
      snapshotHistory();
      clip.muted = !clip.muted;
      persistState();
      renderLanes();
      hidePopover();
    };
    popover.querySelector('#tlPopRazor').onclick = () => {
      snapshotHistory();
      splitClipAtTime(state.selectedClipIndex, state.playheadTime);
      hidePopover();
    };
    popover.querySelector('#tlPopDelete').onclick = () => {
      snapshotHistory();
      removeClip(state.selectedClipIndex);
      hidePopover();
    };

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

  function splitClipAtTime(clipIndex, splitTime) {
    const clip = state.clips[clipIndex];
    if (!clip) return;
    const localSplit = splitTime - clip.startTime;
    if (localSplit <= 0.05 || localSplit >= clip.duration - 0.05) {
      // fallback split in half if playhead is not inside clip
      const half = clip.duration / 2;
      const clipB = JSON.parse(JSON.stringify(clip));
      clip.duration = half;
      clipB.startTime = clip.startTime + half;
      clipB.duration = half;
      state.clips.push(clipB);
    } else {
      const clipB = JSON.parse(JSON.stringify(clip));
      clipB.startTime = splitTime;
      clipB.duration = clip.duration - localSplit;
      clipB.trimStart = (clip.trimStart || 0) + localSplit;
      clip.duration = localSplit;
      clip.trimEnd = (clip.trimEnd || 0) + clipB.duration;
      state.clips.push(clipB);
    }
    persistState();
    renderAll();
  }

  function updateTimelineWidth() {
    const totalDuration = getTotalDuration();
    const renderWidth = getRenderWidth();
    if (state.dom.ruler) {
      renderRuler(state.dom.ruler, totalDuration, state.pixelsPerSecond);
    }
    if (state.dom.lanesContainer) {
      state.dom.lanesContainer.querySelectorAll('.tl-lane').forEach(lane => {
        lane.style.width = renderWidth + 'px';
      });
    }
    updateTimeReadout();
  }

  function updateTimeReadout() {
    if (state.dom.timeReadout) {
      state.dom.timeReadout.textContent = formatTime(state.playheadTime) + ' / ' + formatTime(getTotalDuration());
    }
    if (state.dom.durChip) {
      state.dom.durChip.textContent = '~ ' + getTotalDuration().toFixed(2) + 's';
    }
  }

  function updatePlayheadUI() {
    if (state.dom.playhead) {
      const x = state.playheadTime * state.pixelsPerSecond;
      state.dom.playhead.style.left = x + 'px';
    }
    updateTimeReadout();
  }

  function redrawAllWaveforms() {
    if (!state.dom.lanesContainer) return;
    const isDark = isCurrentDarkTheme();
    state.clips.forEach((clip, idx) => {
      const el = state.dom.lanesContainer.querySelector('.tl-clip[data-index="' + idx + '"]');
      if (el && clip.peaks) {
        const canvas = el.querySelector('.tl-clip-canvas');
        drawWaveformOnCanvas(canvas, clip.peaks, clip.track || 0, isDark);
      }
    });
  }

  function renderAll() {
    const isDark = isCurrentDarkTheme();
    updateTimelineWidth();
    renderLaneHeaders(state.dom.laneHeaders);
    renderLanes();
    updatePlayheadUI();
    redrawAllWaveforms();
  }

  // Playback engine
  async function play() {
    const totalDuration = getTotalDuration();
    if (state.playheadTime >= totalDuration - 0.05) {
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

    state.isPlaying = true;
    const nowMs = typeof performance !== 'undefined' ? performance.now() : Date.now();
    state.playbackStartPerfTime = nowMs;
    const startPlayhead = state.playheadTime;
    state.playbackStartPlayhead = startPlayhead;

    if (state.dom.playBtn) {
      state.dom.playBtn.innerHTML = '<svg width="12" height="12" viewBox="0 0 24 24" fill="currentColor"><rect x="6" y="4" width="4" height="16"/><rect x="14" y="4" width="4" height="16"/></svg> Pause';
    }

    // Tick function
    function updateTick() {
      if (!state.isPlaying) return;
      const currentNow = typeof performance !== 'undefined' ? performance.now() : Date.now();
      const elapsedSec = (currentNow - state.playbackStartPerfTime) / 1000;
      const current = state.playbackStartPlayhead + elapsedSec;

      if (current >= totalDuration) {
        pause();
        state.playheadTime = 0.0;
        updatePlayheadUI();
        return;
      }

      state.playheadTime = current;
      updatePlayheadUI();
    }

    function loop() {
      if (!state.isPlaying) return;
      updateTick();
      state.animFrameId = requestAnimationFrame(loop);
    }
    state.animFrameId = requestAnimationFrame(loop);
    state.timerId = setInterval(updateTick, 25);

    // Audio scheduling
    const ctx = getAudioContext();
    if (ctx) {
      if (ctx.state === 'suspended') {
        try { await ctx.resume(); } catch (e) { /* ignore */ }
      }
      if (!state.isPlaying) return;

      const startAudioTime = ctx.currentTime;
      state.playbackStartAudioTime = startAudioTime;

      for (const clip of state.clips) {
        if (clip.muted) continue;
        const trackCfg = state.tracks[clip.track || 0];
        if (trackCfg && trackCfg.muted) continue;

        const clipEnd = clip.startTime + clip.duration;
        if (clipEnd <= startPlayhead) continue;

        try {
          let buf = state.customAudioBuffers.get(clip.path);
          if (!buf) {
            buf = await fetchAndDecodeBuffer(clip.path);
          }
          if (!state.isPlaying) return;
          if (!buf) continue;

          let delay = 0;
          let offset = clip.trimStart || 0;
          let playDuration = clip.duration;

          if (clip.startTime >= startPlayhead) {
            delay = clip.startTime - startPlayhead;
          } else {
            delay = 0;
            offset += (startPlayhead - clip.startTime);
            playDuration -= (startPlayhead - clip.startTime);
          }

          if (playDuration <= 0) continue;

          const source = ctx.createBufferSource();
          source.buffer = buf;

          const gainNode = ctx.createGain();
          const trackVol = trackCfg ? trackCfg.volume : 0.8;
          gainNode.gain.value = trackVol;

          source.connect(gainNode);
          gainNode.connect(ctx.destination);

          source.start(startAudioTime + delay, offset, playDuration);
          state.activeSources.push(source);
        } catch (err) {
          console.warn('[SFX-TIMELINE] Error playing clip:', clip.id, err);
        }
      }
    }
  }

  function stopAudioSources() {
    for (const src of state.activeSources) {
      try { src.stop(); } catch (e) { /* ignore */ }
    }
    state.activeSources = [];
  }

  function pause() {
    state.isPlaying = false;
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
      state.dom.playBtn.innerHTML = '<svg width="12" height="12" viewBox="0 0 24 24" fill="currentColor"><polygon points="6,4 20,12 6,20"/></svg> Play';
    }
  }

  function seek(time) {
    const totalDuration = getTotalDuration();
    const clamped = Math.max(0, Math.min(totalDuration, time));
    const wasPlaying = state.isPlaying;
    if (wasPlaying) pause();
    state.playheadTime = clamped;
    updatePlayheadUI();
    if (wasPlaying) play();
  }

  function setZoom(pps) {
    state.pixelsPerSecond = Math.max(40, Math.min(240, pps));
    if (state.dom.zoomSlider) state.dom.zoomSlider.value = String(state.pixelsPerSecond);
    persistState();
    renderAll();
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
        ? '<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2.2"><path d="M15 3h6v6M9 21H3v-6M21 3l-7 7M3 21l7-7"/></svg>'
        : '<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2.2"><path d="M4 14h6v6M20 10h-6V4M14 10l7-7M10 14l-7 7"/></svg>';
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

  function addClip(soundId, trackIndex, startTime) {
    snapshotHistory();
    const meta = resolveSoundMeta(soundId);
    const trk = typeof trackIndex === 'number' ? trackIndex : 0;
    const start = typeof startTime === 'number' ? startTime : state.playheadTime;
    state.clips.push({
      id: meta.id,
      name: meta.name,
      path: meta.path,
      originalDuration: meta.duration,
      duration: meta.duration,
      startTime: Math.round(start * 20) / 20,
      track: trk,
      trimStart: 0,
      trimEnd: 0,
      muted: false,
      isDetailExpanded: false
    });
    persistState();
    renderAll();
  }

  function removeClip(index) {
    if (index >= 0 && index < state.clips.length) {
      snapshotHistory();
      state.clips.splice(index, 1);
      state.selectedClipIndex = -1;
      persistState();
      renderAll();
    }
  }

  function resetStarter() {
    snapshotHistory();
    state.clips = STARTER_CLIPS.map(c => {
      const meta = resolveSoundMeta(c.id);
      return {
        id: meta.id,
        name: meta.name,
        path: meta.path,
        originalDuration: meta.duration,
        duration: meta.duration,
        startTime: c.startTime,
        track: c.track || 0,
        trimStart: 0,
        trimEnd: 0,
        muted: false,
        isDetailExpanded: false
      };
    });
    persistState();
    renderAll();
  }

  // DOM initialization
  function init(containerEl) {
    if (!containerEl) return;
    state.dom.container = containerEl;
    loadPersistedState();

    containerEl.className = 'sfx-timeline' + (state.isCollapsed ? ' is-collapsed' : '');
    containerEl.innerHTML = `
      <!-- Timeline Header Row: undo redo razor add duration snap zoom expand -->
      <div class="tl-header-row">
        <div class="tl-header-group tl-header-left">
          <button type="button" class="tl-tool-btn" id="tlUndoBtn" title="Undo">
            <svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2.2"><path d="M3 7v6h6"/><path d="M21 17a9 9 0 0 0-9-9 9 9 0 0 0-6 2.3L3 13"/></svg>
          </button>
          <button type="button" class="tl-tool-btn" id="tlRedoBtn" title="Redo">
            <svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2.2"><path d="M21 7v6h-6"/><path d="M3 17a9 9 0 0 1 9-9 9 9 0 0 1 6 2.3L21 13"/></svg>
          </button>
          <button type="button" class="tl-tool-btn" id="tlRazorBtn" title="Razor / Split at playhead">
            <svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2.2"><circle cx="6" cy="6" r="3"/><circle cx="6" cy="18" r="3"/><line x1="20" y1="4" x2="8.12" y2="15.88"/><line x1="14.47" y1="14.48" x2="20" y2="20"/><line x1="8.12" y1="8.12" x2="12" y2="12"/></svg>
          </button>
          <button type="button" class="tl-tool-btn" id="tlAddBtn" title="Add sound from current pairing or catalog">
            <svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2.5"><line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/></svg>
          </button>
          <span class="tl-dur-chip mono" id="tlDurChip">~ 7.00s</span>
          <button type="button" class="tl-tool-btn ${state.snapEnabled ? 'is-active' : ''}" id="tlSnapBtn" title="Toggle magnetic snapping">
            <svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2.2"><path d="M6 3v7a6 6 0 0 0 12 0V3"/><line x1="6" y1="7" x2="18" y2="7"/></svg>
          </button>
        </div>

        <div class="tl-header-group tl-header-center">
          <button type="button" class="tl-play-pill" id="tlPlayBtn">
            <svg viewBox="0 0 24 24" width="11" height="11" fill="currentColor"><polygon points="6,4 20,12 6,20"/></svg> Play
          </button>
          <span class="tl-time-readout mono" id="tlTimeReadout">00:00.00 / 00:07.00</span>
        </div>

        <div class="tl-header-group tl-header-right">
          <div class="tl-zoom-group">
            <button type="button" class="tl-tool-btn" id="tlZoomOut" title="Zoom out">
              <svg viewBox="0 0 24 24" width="12" height="12" fill="none" stroke="currentColor" stroke-width="2.2"><circle cx="11" cy="11" r="7"/><line x1="21" y1="21" x2="16.65" y2="16.65"/><line x1="8" y1="11" x2="14" y2="11"/></svg>
            </button>
            <input type="range" class="tl-zoom-slider" id="tlZoomSlider" min="40" max="240" step="10" value="${state.pixelsPerSecond}" title="Zoom level">
            <button type="button" class="tl-tool-btn" id="tlZoomIn" title="Zoom in">
              <svg viewBox="0 0 24 24" width="12" height="12" fill="none" stroke="currentColor" stroke-width="2.2"><circle cx="11" cy="11" r="7"/><line x1="21" y1="21" x2="16.65" y2="16.65"/><line x1="11" y1="8" x2="11" y2="14"/><line x1="8" y1="11" x2="14" y2="11"/></svg>
            </button>
          </div>
          <button type="button" class="tl-tool-btn" id="tlResetBtn" title="Reset starter arrangement">
            <svg viewBox="0 0 24 24" width="12" height="12" fill="none" stroke="currentColor" stroke-width="2.2"><path d="M21.5 2v6h-6M21.34 15.57a10 10 0 1 1-.57-8.38l5.67-5.67"/></svg>
          </button>
          <button type="button" class="tl-tool-btn tl-expand-toggle" id="tlExpandBtn" title="Collapse / Expand timeline">
            <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2.2"><path d="M4 14h6v6M20 10h-6V4M14 10l7-7M10 14l-7 7"/></svg>
          </button>
        </div>
      </div>

      <!-- Main Editor Surface: Left Lane Headers & Right Scrollable Grid -->
      <div class="tl-body">
        <div class="tl-editor-grid">
          <!-- Fixed Lane Headers on the Left -->
          <div class="tl-headers-column" id="tlHeadersColumn">
            <div class="tl-headers-corner"></div>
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
    state.dom.lanesContainer = containerEl.querySelector('#tlLanesContainer');
    state.dom.playhead = containerEl.querySelector('#tlPlayhead');

    // Attach Toolbar Listeners
    state.dom.playBtn.addEventListener('click', () => {
      if (state.isPlaying) pause();
      else play();
    });

    state.dom.expandBtn.addEventListener('click', toggleCollapse);

    state.dom.zoomSlider.addEventListener('input', (e) => {
      setZoom(parseInt(e.target.value, 10));
    });

    state.dom.zoomIn.addEventListener('click', () => setZoom(state.pixelsPerSecond + 20));
    state.dom.zoomOut.addEventListener('click', () => setZoom(state.pixelsPerSecond - 20));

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
      if (!e.target.closest('.tl-popover') && !e.target.closest('.tl-clip') && !e.target.closest('.tl-canvas-wrap')) {
        deselectClip();
      }
    });

    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') deselectClip();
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
        const timeSec = Math.max(0, mouseX / state.pixelsPerSecond);
        hoverIndicator.classList.add('is-visible');
        hoverIndicator.style.left = mouseX + 'px';
        hoverTime.textContent = formatTime(timeSec);
      });

      state.dom.canvasWrap.addEventListener('pointerleave', () => {
        hoverIndicator.classList.remove('is-visible');
      });
    }

    // Audio file Drag & Drop support
    initAudioDragAndDrop(state.dom.scrollViewport);

    // Window resize observer to keep ruler and tracks continuously full-width
    window.addEventListener('resize', () => {
      updateTimelineWidth();
    });

    applyCollapseUI();
    renderAll();
  }

  function initAudioDragAndDrop(viewport) {
    if (!viewport) return;

    function getTrackIndexFromY(clientY) {
      if (!state.dom.lanesContainer) return 0;
      const lanes = Array.from(state.dom.lanesContainer.querySelectorAll('.tl-lane'));
      for (const lane of lanes) {
        const r = lane.getBoundingClientRect();
        if (clientY >= r.top && clientY <= r.bottom) {
          return parseInt(lane.dataset.track, 10) || 0;
        }
      }
      return 0;
    }

    function clearDragHighlights() {
      viewport.classList.remove('is-drag-over');
      if (state.dom.lanesContainer) {
        state.dom.lanesContainer.querySelectorAll('.tl-lane').forEach(l => l.classList.remove('is-drop-target'));
      }
    }

    viewport.addEventListener('dragenter', (e) => {
      e.preventDefault();
      viewport.classList.add('is-drag-over');
    });

    viewport.addEventListener('dragover', (e) => {
      e.preventDefault();
      if (e.dataTransfer) e.dataTransfer.dropEffect = 'copy';
      viewport.classList.add('is-drag-over');

      const targetTrack = getTrackIndexFromY(e.clientY);
      if (state.dom.lanesContainer) {
        state.dom.lanesContainer.querySelectorAll('.tl-lane').forEach(l => {
          l.classList.toggle('is-drop-target', parseInt(l.dataset.track, 10) === targetTrack);
        });
      }
    });

    viewport.addEventListener('dragleave', (e) => {
      if (!viewport.contains(e.relatedTarget)) {
        clearDragHighlights();
      }
    });

    viewport.addEventListener('drop', async (e) => {
      e.preventDefault();
      const targetTrack = getTrackIndexFromY(e.clientY);
      clearDragHighlights();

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

  async function handleDroppedAudioFile(file, trackIndex, clientX) {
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
      state.rawPcmMap.set(customId, audioBuffer.getChannelData(0));

      const rect = state.dom.lanesContainer ? state.dom.lanesContainer.getBoundingClientRect() : { left: 0 };
      const dropX = (typeof clientX === 'number' ? clientX : 0) - rect.left;
      let startTime = Math.max(0, dropX / state.pixelsPerSecond);
      if (state.snapEnabled) {
        startTime = Math.round(startTime * 20) / 20;
      }

      const cleanName = (file.name || 'custom-audio').replace(/\.[^/.]+$/, '');
      const newClip = {
        id: customId,
        name: cleanName,
        path: customId,
        originalDuration: audioBuffer.duration,
        duration: audioBuffer.duration,
        startTime: startTime,
        track: Math.min(2, Math.max(0, typeof trackIndex === 'number' ? trackIndex : 0)),
        trimStart: 0,
        trimEnd: 0,
        muted: false,
        isDetailExpanded: false,
        isCustom: true
      };

      snapshotHistory();
      state.clips.push(newClip);
      persistState();
      renderAll();
      selectClip(state.clips.length - 1);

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

  // Public exports
  return {
    init,
    play,
    pause,
    seek,
    setZoom,
    toggleCollapse,
    addClip,
    removeClip,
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
      isPlaying: state.isPlaying,
      isCollapsed: state.isCollapsed,
      snapEnabled: state.snapEnabled,
      selectedClipIndex: state.selectedClipIndex,
      totalDuration: getTotalDuration()
    }),
    getPeaks: (clipOrPath, bins) => typeof clipOrPath === 'string' ? getClipPeaks({ path: clipOrPath }, bins) : getClipPeaks(clipOrPath, bins),
    extractPeaks,
    parseWavPCM,
    formatTime,
    getRenderWidth,
    handleDroppedAudioFile
  };
});
