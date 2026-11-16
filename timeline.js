/**
 * SOUNDFIT SFX Timeline Module
 * Marker: SFXTIME-3c8
 * Real-time audio waveform decoding, synchronized WebAudio playback, zoomable time ruler,
 * interactive clip sequencing and dual-theme native styling.
 */

(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.SFX_TIMELINE = factory();
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  const STORAGE_KEY = 'sfx-trainer-timeline';

  // Default starter arrangement from catalog
  const STARTER_CLIPS = [
    { id: 'swoosh-quick.wav', startTime: 0.0 },
    { id: 'bubble-pop.wav', startTime: 1.1 },
    { id: 'hf-whoosh.wav', startTime: 1.8 },
    { id: 'hf-pop.wav', startTime: 2.8 }
  ];

  // Pure WAV parser for Node / offline verification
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

  // Pure peak extraction from PCM channel data
  function extractPeaks(channelData, numBins) {
    const bins = Math.max(30, numBins || 120);
    const peaks = new Float32Array(bins);
    if (!channelData || !channelData.length) return peaks;

    const step = Math.max(1, Math.floor(channelData.length / bins));
    for (let i = 0; i < bins; i++) {
      const start = i * step;
      const end = Math.min(start + step, channelData.length);
      let max = 0;
      for (let j = start; j < end; j++) {
        const val = Math.abs(channelData[j]);
        if (val > max) max = val;
      }
      peaks[i] = max;
    }
    return peaks;
  }

  // Module state
  const state = {
    clips: [],
    playheadTime: 0.0,
    pixelsPerSecond: 100, // 40 to 240
    isCollapsed: false,
    isPlaying: false,
    selectedClipIndex: -1,
    audioCtx: null,
    audioBuffers: new Map(), // path -> AudioBuffer
    peaksMap: new Map(),     // path -> Float32Array
    activeSources: [],
    animFrameId: null,
    playbackStartAudioTime: 0,
    playbackStartPlayhead: 0,
    dom: {}
  };

  function getAudioContext() {
    if (typeof window === 'undefined') return null;
    if (!state.audioCtx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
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

  function loadPersistedState() {
    if (typeof localStorage === 'undefined') return;
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const data = JSON.parse(raw);
        if (Array.isArray(data.clips) && data.clips.length) {
          state.clips = data.clips.map(c => {
            const meta = resolveSoundMeta(c.id);
            return {
              id: meta.id,
              name: meta.name,
              path: meta.path,
              duration: meta.duration,
              startTime: Math.max(0, typeof c.startTime === 'number' ? c.startTime : 0.0),
              track: c.track || 0
            };
          });
        }
        if (typeof data.pixelsPerSecond === 'number') {
          state.pixelsPerSecond = Math.max(40, Math.min(240, data.pixelsPerSecond));
        }
        if (typeof data.isCollapsed === 'boolean') {
          state.isCollapsed = data.isCollapsed;
        }
      }
    } catch (e) {
      // ignore JSON errors and fallback
    }

    if (!state.clips.length) {
      state.clips = STARTER_CLIPS.map(c => {
        const meta = resolveSoundMeta(c.id);
        return {
          id: meta.id,
          name: meta.name,
          path: meta.path,
          duration: meta.duration,
          startTime: c.startTime,
          track: 0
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
          track: c.track || 0
        })),
        pixelsPerSecond: state.pixelsPerSecond,
        isCollapsed: state.isCollapsed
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
    return audioBuffer;
  }

  async function getClipPeaks(path, numBins) {
    const bins = numBins || 120;
    const cacheKey = path + '_' + bins;
    if (state.peaksMap.has(cacheKey)) return state.peaksMap.get(cacheKey);

    const buf = await fetchAndDecodeBuffer(path);
    if (!buf) return new Float32Array(bins);
    const channelData = buf.getChannelData(0);
    const peaks = extractPeaks(channelData, bins);
    state.peaksMap.set(cacheKey, peaks);
    return peaks;
  }

  function formatTime(sec) {
    const s = Math.max(0, sec || 0);
    const m = Math.floor(s / 60);
    const rem = (s % 60).toFixed(2);
    return (m < 10 ? '0' : '') + m + ':' + (rem < 10 ? '0' : '') + rem;
  }

  function getTotalDuration() {
    let maxEnd = 4.0;
    for (const c of state.clips) {
      const end = c.startTime + c.duration;
      if (end > maxEnd) maxEnd = end;
    }
    return Math.ceil(maxEnd * 2) / 2 + 0.5; // round to next half second plus margin
  }

  // Waveform canvas rendering
  function drawWaveformOnCanvas(canvas, peaks, isDark) {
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
    const maxAmp = h / 2 - 2;

    ctx.beginPath();
    // Top contour
    for (let i = 0; i < peaks.length; i++) {
      const x = (i / (peaks.length - 1)) * w;
      const amp = Math.min(1, peaks[i]);
      const y = centerY - (amp * maxAmp);
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    // Bottom contour
    for (let i = peaks.length - 1; i >= 0; i--) {
      const x = (i / (peaks.length - 1)) * w;
      const amp = Math.min(1, peaks[i]);
      const y = centerY + (amp * maxAmp);
      ctx.lineTo(x, y);
    }
    ctx.closePath();

    // Native theme color for waveform
    const waveformColor = isDark ? '#58CC02' : '#3E9B00';
    ctx.fillStyle = waveformColor;
    ctx.fill();
  }

  function isCurrentDarkTheme() {
    if (typeof document === 'undefined') return true;
    return document.documentElement.dataset.theme === 'dark';
  }

  function renderRuler(rulerEl, totalDuration, pps) {
    if (!rulerEl) return;
    rulerEl.innerHTML = '';
    const totalPixels = Math.ceil(totalDuration * pps);
    rulerEl.style.width = totalPixels + 'px';

    // Step between major ticks: 1.0s or 0.5s if zoomed in
    const majorStep = pps >= 150 ? 0.5 : 1.0;
    const minorStep = majorStep / 5;

    for (let t = 0; t <= totalDuration; t += minorStep) {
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

  function renderClips(tracksEl, clips, pps, isDark) {
    if (!tracksEl) return;
    tracksEl.innerHTML = '';
    const totalDuration = getTotalDuration();
    const totalWidth = Math.ceil(totalDuration * pps);

    const lane = document.createElement('div');
    lane.className = 'tl-lane';
    lane.style.width = totalWidth + 'px';
    tracksEl.appendChild(lane);

    clips.forEach((clip, index) => {
      const clipEl = document.createElement('div');
      clipEl.className = 'tl-clip' + (state.selectedClipIndex === index ? ' is-selected' : '');
      clipEl.dataset.index = String(index);

      const leftPx = clip.startTime * pps;
      const widthPx = clip.duration * pps;

      clipEl.style.left = leftPx + 'px';
      clipEl.style.width = widthPx + 'px';

      const headEl = document.createElement('div');
      headEl.className = 'tl-clip-head';
      headEl.innerHTML = '<span>' + clip.name + '</span><span>' + clip.duration.toFixed(2) + 's</span>';
      clipEl.appendChild(headEl);

      const canvas = document.createElement('canvas');
      canvas.className = 'tl-clip-canvas';
      clipEl.appendChild(canvas);

      // Drag handling
      clipEl.addEventListener('pointerdown', (e) => {
        if (e.button !== 0) return;
        state.selectedClipIndex = index;
        highlightSelectedClip();

        let startX = e.clientX;
        let initialStartTime = clip.startTime;
        clipEl.classList.add('is-dragging');
        clipEl.setPointerCapture(e.pointerId);

        function onPointerMove(ev) {
          const deltaX = ev.clientX - startX;
          let newStartTime = Math.max(0, initialStartTime + (deltaX / state.pixelsPerSecond));
          newStartTime = Math.round(newStartTime * 20) / 20; // 0.05s snap
          clip.startTime = newStartTime;
          clipEl.style.left = (newStartTime * state.pixelsPerSecond) + 'px';
          updateTimelineWidth();
        }

        function onPointerUp(ev) {
          clipEl.classList.remove('is-dragging');
          clipEl.removeEventListener('pointermove', onPointerMove);
          clipEl.removeEventListener('pointerup', onPointerUp);
          persistState();
          updateTimelineWidth();
        }

        clipEl.addEventListener('pointermove', onPointerMove);
        clipEl.addEventListener('pointerup', onPointerUp);
      });

      lane.appendChild(clipEl);

      // Async decode & draw real peaks
      getClipPeaks(clip.path, Math.min(160, Math.max(40, Math.floor(widthPx / 2))))
        .then(peaks => {
          clip.peaks = peaks;
          drawWaveformOnCanvas(canvas, peaks, isDark);
        })
        .catch(err => {
          console.warn('[SFX-TIMELINE] Could not decode clip audio:', clip.path, err);
        });
    });
  }

  function highlightSelectedClip() {
    if (!state.dom.tracks) return;
    const all = state.dom.tracks.querySelectorAll('.tl-clip');
    all.forEach((el, i) => {
      el.classList.toggle('is-selected', i === state.selectedClipIndex);
    });
  }

  function updateTimelineWidth() {
    const totalDuration = getTotalDuration();
    const totalPixels = Math.ceil(totalDuration * state.pixelsPerSecond);
    if (state.dom.ruler) {
      renderRuler(state.dom.ruler, totalDuration, state.pixelsPerSecond);
    }
    if (state.dom.tracks) {
      const lane = state.dom.tracks.querySelector('.tl-lane');
      if (lane) lane.style.width = totalPixels + 'px';
    }
    updateTimeReadout();
  }

  function updateTimeReadout() {
    if (state.dom.timeReadout) {
      state.dom.timeReadout.textContent = formatTime(state.playheadTime) + ' / ' + formatTime(getTotalDuration());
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
    if (!state.dom.tracks) return;
    const isDark = isCurrentDarkTheme();
    const clipElements = state.dom.tracks.querySelectorAll('.tl-clip');
    clipElements.forEach(el => {
      const idx = parseInt(el.dataset.index, 10);
      const clip = state.clips[idx];
      const canvas = el.querySelector('.tl-clip-canvas');
      if (clip && canvas && clip.peaks) {
        drawWaveformOnCanvas(canvas, clip.peaks, isDark);
      }
    });
  }

  // Transport audio playback
  async function play() {
    const totalDuration = getTotalDuration();
    if (state.playheadTime >= totalDuration - 0.05) {
      state.playheadTime = 0.0;
    }

    // Stop any existing sources and loops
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

    // Update play button text/icon immediately
    if (state.dom.playBtn) {
      state.dom.playBtn.innerHTML = '<svg width="12" height="12" viewBox="0 0 24 24" fill="currentColor"><rect x="6" y="4" width="4" height="16"/><rect x="14" y="4" width="4" height="16"/></svg> Pause';
    }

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
        const clipEnd = clip.startTime + clip.duration;
        if (clipEnd <= startPlayhead) continue; // already past

        try {
          const buf = await fetchAndDecodeBuffer(clip.path);
          if (!state.isPlaying) return; // stopped while waiting for decode
          if (!buf) continue;

          let delay = 0;
          let offset = 0;
          let playDuration = clip.duration;

          if (clip.startTime >= startPlayhead) {
            delay = clip.startTime - startPlayhead;
            offset = 0;
          } else {
            delay = 0;
            offset = startPlayhead - clip.startTime;
            playDuration = clip.duration - offset;
          }

          const source = ctx.createBufferSource();
          source.buffer = buf;
          source.connect(ctx.destination);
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
    if (state.dom.zoomVal) state.dom.zoomVal.textContent = state.pixelsPerSecond + ' px/s';
    persistState();

    const isDark = isCurrentDarkTheme();
    updateTimelineWidth();
    renderClips(state.dom.tracks, state.clips, state.pixelsPerSecond, isDark);
    updatePlayheadUI();
  }

  function toggleCollapse() {
    state.isCollapsed = !state.isCollapsed;
    persistState();
    applyCollapseUI();
  }

  function applyCollapseUI() {
    if (!state.dom.container) return;
    state.dom.container.classList.toggle('is-collapsed', state.isCollapsed);
    if (state.dom.collapseBtn) {
      state.dom.collapseBtn.innerHTML = state.isCollapsed
        ? '<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><polyline points="18 15 12 9 6 15"/></svg> Expand'
        : '<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><polyline points="6 9 12 15 18 9"/></svg> Collapse';
    }
  }

  function addClip(soundId, startTime) {
    const meta = resolveSoundMeta(soundId);
    const start = typeof startTime === 'number' ? startTime : getTotalDuration();
    state.clips.push({
      id: meta.id,
      name: meta.name,
      path: meta.path,
      duration: meta.duration,
      startTime: Math.round(start * 20) / 20,
      track: 0
    });
    persistState();
    updateTimelineWidth();
    renderClips(state.dom.tracks, state.clips, state.pixelsPerSecond, isCurrentDarkTheme());
  }

  function removeClip(index) {
    if (index >= 0 && index < state.clips.length) {
      state.clips.splice(index, 1);
      state.selectedClipIndex = -1;
      persistState();
      updateTimelineWidth();
      renderClips(state.dom.tracks, state.clips, state.pixelsPerSecond, isCurrentDarkTheme());
    }
  }

  function resetStarter() {
    state.clips = STARTER_CLIPS.map(c => {
      const meta = resolveSoundMeta(c.id);
      return {
        id: meta.id,
        name: meta.name,
        path: meta.path,
        duration: meta.duration,
        startTime: c.startTime,
        track: 0
      };
    });
    persistState();
    updateTimelineWidth();
    renderClips(state.dom.tracks, state.clips, state.pixelsPerSecond, isCurrentDarkTheme());
  }

  // DOM initialization
  function init(containerEl) {
    if (!containerEl) return;
    state.dom.container = containerEl;
    loadPersistedState();

    containerEl.className = 'sfx-timeline' + (state.isCollapsed ? ' is-collapsed' : '');
    containerEl.innerHTML = `
      <div class="tl-header">
        <div class="tl-header-left">
          <span class="tl-title-badge">SFX Timeline</span>
          <span class="tl-clip-count mono">${state.clips.length} clips</span>
        </div>
        <div class="tl-header-right">
          <button type="button" class="tl-btn-icon" id="tlAddPairBtn" title="Add current pairing sound to timeline">+ Add to Timeline</button>
          <button type="button" class="tl-btn-icon" id="tlResetBtn" title="Reset starter arrangement">Reset</button>
          <button type="button" class="tl-btn-icon" id="tlCollapseBtn" title="Collapse / expand timeline">
            <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><polyline points="6 9 12 15 18 9"/></svg> Collapse
          </button>
        </div>
      </div>
      <div class="tl-body">
        <div class="tl-tools">
          <div class="tl-transport-group">
            <button type="button" class="tl-play-btn" id="tlPlayBtn">
              <svg width="12" height="12" viewBox="0 0 24 24" fill="currentColor"><polygon points="6,4 20,12 6,20"/></svg> Play
            </button>
            <button type="button" class="tl-btn-icon" id="tlRewindBtn" title="Rewind to start">
              <svg width="12" height="12" viewBox="0 0 24 24" fill="currentColor"><polygon points="11,19 2,12 11,5"/><polygon points="22,19 13,12 22,5"/></svg>
            </button>
            <span class="tl-time-readout mono" id="tlTimeReadout">00:00.00 / 00:00.00</span>
          </div>
          <div class="tl-zoom-group">
            <span class="mono">Zoom</span>
            <button type="button" class="tl-btn-icon" id="tlZoomOut" title="Zoom out">-</button>
            <input type="range" class="tl-zoom-slider" id="tlZoomSlider" min="40" max="240" step="10" value="${state.pixelsPerSecond}">
            <button type="button" class="tl-btn-icon" id="tlZoomIn" title="Zoom in">+</button>
            <span class="mono tl-zoom-val" id="tlZoomVal">${state.pixelsPerSecond} px/s</span>
          </div>
        </div>
        <div class="tl-viewport" id="tlViewport">
          <div class="tl-canvas-wrap" id="tlCanvasWrap">
            <div class="tl-ruler" id="tlRuler"></div>
            <div class="tl-tracks" id="tlTracks"></div>
            <div class="tl-playhead" id="tlPlayhead">
              <div class="tl-playhead-head"></div>
            </div>
          </div>
        </div>
      </div>
    `;

    // Cache DOM refs
    state.dom.playBtn = containerEl.querySelector('#tlPlayBtn');
    state.dom.rewindBtn = containerEl.querySelector('#tlRewindBtn');
    state.dom.timeReadout = containerEl.querySelector('#tlTimeReadout');
    state.dom.zoomSlider = containerEl.querySelector('#tlZoomSlider');
    state.dom.zoomIn = containerEl.querySelector('#tlZoomIn');
    state.dom.zoomOut = containerEl.querySelector('#tlZoomOut');
    state.dom.zoomVal = containerEl.querySelector('#tlZoomVal');
    state.dom.collapseBtn = containerEl.querySelector('#tlCollapseBtn');
    state.dom.addPairBtn = containerEl.querySelector('#tlAddPairBtn');
    state.dom.resetBtn = containerEl.querySelector('#tlResetBtn');
    state.dom.viewport = containerEl.querySelector('#tlViewport');
    state.dom.canvasWrap = containerEl.querySelector('#tlCanvasWrap');
    state.dom.ruler = containerEl.querySelector('#tlRuler');
    state.dom.tracks = containerEl.querySelector('#tlTracks');
    state.dom.playhead = containerEl.querySelector('#tlPlayhead');

    // Attach event listeners
    state.dom.playBtn.addEventListener('click', () => {
      if (state.isPlaying) pause();
      else play();
    });

    state.dom.rewindBtn.addEventListener('click', () => {
      seek(0);
    });

    state.dom.collapseBtn.addEventListener('click', toggleCollapse);

    state.dom.zoomSlider.addEventListener('input', (e) => {
      setZoom(parseInt(e.target.value, 10));
    });

    state.dom.zoomIn.addEventListener('click', () => {
      setZoom(state.pixelsPerSecond + 20);
    });

    state.dom.zoomOut.addEventListener('click', () => {
      setZoom(state.pixelsPerSecond - 20);
    });

    state.dom.resetBtn.addEventListener('click', resetStarter);

    state.dom.addPairBtn.addEventListener('click', () => {
      if (typeof window !== 'undefined' && window.SFX_GET_CURRENT_SOUND) {
        const cur = window.SFX_GET_CURRENT_SOUND();
        if (cur) addClip(cur);
      }
    });

    // Ruler click seeking
    state.dom.ruler.addEventListener('pointerdown', (e) => {
      const rect = state.dom.ruler.getBoundingClientRect();
      const clickX = e.clientX - rect.left;
      seek(clickX / state.pixelsPerSecond);
    });

    // Theme observer
    if (typeof MutationObserver !== 'undefined' && document.documentElement) {
      const observer = new MutationObserver((mutations) => {
        for (const m of mutations) {
          if (m.type === 'attributes' && m.attributeName === 'data-theme') {
            redrawAllWaveforms();
          }
        }
      });
      observer.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
    }

    applyCollapseUI();
    updateTimelineWidth();
    renderClips(state.dom.tracks, state.clips, state.pixelsPerSecond, isCurrentDarkTheme());
    updatePlayheadUI();
  }

  // Public interface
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
    getState: () => ({
      clips: state.clips.slice(),
      playheadTime: state.playheadTime,
      pixelsPerSecond: state.pixelsPerSecond,
      isPlaying: state.isPlaying,
      isCollapsed: state.isCollapsed,
      totalDuration: getTotalDuration()
    }),
    getPeaks: (path, bins) => getClipPeaks(path, bins),
    extractPeaks,
    parseWavPCM,
    formatTime
  };
});
