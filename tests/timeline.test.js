// SFX Timeline unit test suite (Cinematic multi-track target)
// Marker: SFXTIME-3c8c
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const catalog = JSON.parse(fs.readFileSync(path.join(ROOT, 'catalog.json'), 'utf8'));
const timeline = require(path.join(ROOT, 'timeline.js'));

test('timeline module exports expected API methods', () => {
  assert.strictEqual(typeof timeline.init, 'function');
  assert.strictEqual(typeof timeline.play, 'function');
  assert.strictEqual(typeof timeline.pause, 'function');
  assert.strictEqual(typeof timeline.seek, 'function');
  assert.strictEqual(typeof timeline.setZoom, 'function');
  assert.strictEqual(typeof timeline.extractPeaks, 'function');
  assert.strictEqual(typeof timeline.parseWavPCM, 'function');
  assert.strictEqual(typeof timeline.toggleCollapse, 'function');
  assert.strictEqual(typeof timeline.selectClip, 'function');
  assert.strictEqual(typeof timeline.deselectClip, 'function');
});

test('real WAV files decode with accurate durations and sample rates', () => {
  const starterIds = ['swoosh-quick.wav', 'bubble-pop.wav', 'hf-whoosh.wav', 'hf-pop.wav'];
  for (const id of starterIds) {
    const meta = catalog.sounds[id];
    assert.ok(meta, 'catalog has ' + id);
    const buf = fs.readFileSync(path.join(ROOT, meta.path));
    const pcm = timeline.parseWavPCM(buf);
    assert.ok(pcm, 'parsed PCM for ' + id);
    assert.strictEqual(pcm.sampleRate, 48000, 'sample rate 48kHz');
    assert.ok(pcm.channelData.length > 0, 'non-empty channel data');

    // Verify calculated duration against catalog duration within 0.05s tolerance
    const diff = Math.abs(pcm.duration - meta.duration);
    assert.ok(diff < 0.05, `Duration for ${id}: catalog=${meta.duration} vs pcm=${pcm.duration.toFixed(3)}`);
  }
});

test('peak extraction produces non-zero real peaks matching audio envelope', () => {
  const buf = fs.readFileSync(path.join(ROOT, 'assets/sfx/swoosh-quick.wav'));
  const pcm = timeline.parseWavPCM(buf);
  const peaks = timeline.extractPeaks(pcm.channelData, 100);

  assert.strictEqual(peaks.length, 100);
  const maxPeak = Math.max(...peaks);
  assert.ok(maxPeak > 0.4, 'max peak is substantial (> 0.4): ' + maxPeak);

  const nonZero = Array.from(peaks).filter(p => p > 0.001);
  assert.ok(nonZero.length > 50, 'more than 50 non-zero peak bins');
});

test('peak extraction with trimming recalculates active slice', () => {
  const buf = fs.readFileSync(path.join(ROOT, 'assets/sfx/swoosh-quick.wav'));
  const pcm = timeline.parseWavPCM(buf);
  const fullPeaks = timeline.extractPeaks(pcm.channelData, 60, 0, 0);
  const trimmedPeaks = timeline.extractPeaks(pcm.channelData, 60, 0.2, 0.2);

  assert.strictEqual(trimmedPeaks.length, 60);
  assert.notDeepStrictEqual(fullPeaks, trimmedPeaks);
});

test('time formatting works correctly', () => {
  assert.strictEqual(timeline.formatTime(0), '00:00.00');
  assert.strictEqual(timeline.formatTime(1.5), '00:01.50');
  assert.strictEqual(timeline.formatTime(65.2), '01:05.20');
});

test('getRenderWidth extends ruler and tracks continuously across viewport', () => {
  assert.strictEqual(typeof timeline.getRenderWidth, 'function');
  const width = timeline.getRenderWidth();
  assert.ok(width >= 1200, 'render width is at least 1200px: ' + width);
});

test('handleDroppedAudioFile decodes buffer and adds a valid custom audio clip', async () => {
  assert.strictEqual(typeof timeline.handleDroppedAudioFile, 'function');

  // Create a mock audio file object with arrayBuffer()
  const wavBuf = fs.readFileSync(path.join(ROOT, 'assets/sfx/bubble-pop.wav'));
  const pcm = timeline.parseWavPCM(wavBuf);

  // Setup minimal global AudioContext mock for node environment
  const origAudioCtx = global.AudioContext;
  global.AudioContext = class MockAudioContext {
    constructor() { this.state = 'running'; }
    async decodeAudioData(ab) {
      return {
        duration: pcm.duration,
        sampleRate: pcm.sampleRate,
        numberOfChannels: 1,
        getChannelData: () => pcm.channelData
      };
    }
  };

  try {
    const mockFile = {
      name: 'my-custom-drop.wav',
      type: 'audio/wav',
      arrayBuffer: async () => wavBuf.buffer.slice(wavBuf.byteOffset, wavBuf.byteOffset + wavBuf.byteLength)
    };

    const clip = await timeline.handleDroppedAudioFile(mockFile, 1, 200);
    assert.ok(clip, 'clip was created');
    assert.strictEqual(clip.name, 'my-custom-drop');
    assert.strictEqual(clip.track, 1);
    assert.ok(clip.duration > 0, 'clip has valid duration');
    assert.ok(clip.id.startsWith('custom-'), 'clip has custom id');
    assert.strictEqual(clip.isCustom, true);

    const st = timeline.getState();
    assert.ok(st.clips.some(c => c.id === clip.id), 'clip exists in timeline state');
  } finally {
    global.AudioContext = origAudioCtx;
  }
});

test('getAdaptiveRulerSteps and formatRulerLabel produce 00:00..40:00 CapCut steps when zoomed out', () => {
  assert.strictEqual(typeof timeline.getAdaptiveRulerSteps, 'function');
  assert.strictEqual(typeof timeline.formatRulerLabel, 'function');

  const zoomedOut = timeline.getAdaptiveRulerSteps(18);
  assert.strictEqual(zoomedOut.majorStep, 10, 'majorStep at pps=18 should be 10s');
  assert.strictEqual(zoomedOut.subdivisions, 10, 'subdivisions for 10s step should be 10 (1s minor ticks)');
  assert.strictEqual(zoomedOut.minorStep, 1);

  assert.strictEqual(timeline.formatRulerLabel(0), '00:00');
  assert.strictEqual(timeline.formatRulerLabel(10), '10:00');
  assert.strictEqual(timeline.formatRulerLabel(20), '20:00');
  assert.strictEqual(timeline.formatRulerLabel(30), '30:00');
  assert.strictEqual(timeline.formatRulerLabel(40), '40:00');
  assert.strictEqual(timeline.formatRulerLabel(0.5), '00:15');
});

test('dropTileAtPoint places sound clip and getCalibrationData returns timing metrics', () => {
  assert.strictEqual(typeof timeline.dropTileAtPoint, 'function');
  assert.strictEqual(typeof timeline.getCalibrationData, 'function');

  timeline.setZoom(100);
  const res = timeline.dropTileAtPoint('swoosh-quick.wav', 250, 0);
  assert.ok(res && res.clip, 'dropTileAtPoint returned clip');
  assert.strictEqual(res.clip.id, 'swoosh-quick.wav');
  assert.strictEqual(res.startTime, 2.5);
  assert.strictEqual(res.track, 0);

  const cal = timeline.getCalibrationData();
  const entry = cal.find(c => c.clipId === 'swoosh-quick.wav' && Math.abs(c.startTime - 2.5) < 0.01);
  assert.ok(entry, 'calibration entry present');
  assert.strictEqual(typeof entry.transientLandSec, 'number');
  assert.strictEqual(typeof entry.duration, 'number');
  assert.strictEqual(entry.fps, 30);
  assert.strictEqual(entry.startFrame, 75);
  assert.strictEqual(entry.start_s, 2.5);
  assert.strictEqual(typeof entry.onset_in_clip_s, 'number');
  assert.strictEqual(typeof entry.gain_db, 'number');
});

test('frame-level zoom scales up to 2400 px/s with 1f/2f/5f/10f 30fps ruler steps and frame labels', () => {
  assert.strictEqual(typeof timeline.formatFrameTime, 'function');
  assert.strictEqual(timeline.formatFrameTime(0), '00:00:00');
  assert.strictEqual(timeline.formatFrameTime(1.5), '00:01:15');
  assert.strictEqual(timeline.formatFrameTime(65 + 7 / 30), '01:05:07');

  const step10f = timeline.getAdaptiveRulerSteps(270, 30);
  assert.strictEqual(step10f.isFrameMode, true);
  assert.ok(Math.abs(step10f.majorStep - 10 / 30) < 1e-6);
  assert.strictEqual(timeline.formatRulerLabel(10 / 30, step10f.majorStep, 30), '10f');

  const step5f = timeline.getAdaptiveRulerSteps(450, 30);
  assert.strictEqual(step5f.isFrameMode, true);
  assert.ok(Math.abs(step5f.majorStep - 5 / 30) < 1e-6);
  assert.ok(Math.abs(step5f.minorStep - 1 / 30) < 1e-6);
  assert.strictEqual(timeline.formatRulerLabel(5 / 30, step5f.majorStep, 30), '05f');

  const step1f = timeline.getAdaptiveRulerSteps(1800, 30);
  assert.strictEqual(step1f.isFrameMode, true);
  assert.ok(Math.abs(step1f.majorStep - 1 / 30) < 1e-6);
  assert.strictEqual(timeline.formatRulerLabel(0, step1f.majorStep, 30), '00:00');
  assert.strictEqual(timeline.formatRulerLabel(1 / 30, step1f.majorStep, 30), '01f');
  assert.strictEqual(timeline.formatRulerLabel(2 / 30, step1f.majorStep, 30), '02f');
  assert.strictEqual(timeline.formatRulerLabel(1.0, step1f.majorStep, 30), '01:00');

  timeline.setZoom(1800);
  assert.strictEqual(timeline.getState().pixelsPerSecond, 1800);
  assert.strictEqual(timeline.getState().isFrameZoom, true);

  // Slider exponential mapping round-trip
  assert.strictEqual(timeline.sliderToPps(0), 15);
  assert.strictEqual(timeline.sliderToPps(100), 2400);
});

test('per-clip dB gain handle clamps to -24..+6 dB (0.5 dB steps) and updates calibration net dB', () => {
  assert.strictEqual(typeof timeline.setClipGain, 'function');
  assert.strictEqual(typeof timeline.clampGainDb, 'function');
  assert.strictEqual(typeof timeline.formatGainDb, 'function');

  timeline.setZoom(100);
  const clip = timeline.addClip('bubble-pop.wav', 0, 1.2);
  const idx = timeline.getState().clips.indexOf(clip);
  assert.ok(idx >= 0, 'clip index present');
  assert.strictEqual(clip.gainDb, 0);

  timeline.setClipGain(idx, -9.5);
  assert.strictEqual(timeline.getState().clips[idx].gainDb, -9.5);
  assert.strictEqual(timeline.formatGainDb(-9.5), '-9.5 dB');

  // Clamping out-of-range and rounding to 0.5 dB increments
  assert.strictEqual(timeline.setClipGain(idx, -40), -24);
  assert.strictEqual(timeline.setClipGain(idx, 12), 6);
  assert.strictEqual(timeline.formatGainDb(6), '+6.0 dB');

  timeline.setClipGain(idx, -6.5);
  const cal = timeline.getCalibrationData().find(c => c.clipId === 'bubble-pop.wav' && Math.abs(c.startTime - 1.2) < 0.01);
  assert.ok(cal, 'calibration entry present');
  assert.strictEqual(cal.gainDb, -6.5);
  assert.strictEqual(cal.trackGainDb, -1.4); // track 0 default vol 0.85 => 20*log10(0.85) = -1.4 dB
  assert.strictEqual(cal.gain_db, -7.9);
});

test('setLaneHeight clamps between 36 and 110 px and reflects in getState', () => {
  assert.strictEqual(timeline.getState().laneHeight, 52);
  assert.strictEqual(timeline.setLaneHeight(88), 88);
  assert.strictEqual(timeline.getState().laneHeight, 88);
  assert.strictEqual(timeline.setLaneHeight(12), 36);
  assert.strictEqual(timeline.setLaneHeight(240), 110);
  assert.strictEqual(timeline.setLaneHeight(52), 52);
});

test('video-stage decoder extracts spike timing/zone and normalizes companion manifests', () => {
  const vs = require(path.join(ROOT, 'video-stage.js'));
  assert.strictEqual(vs.isVideoFile('clip.mp4'), true);
  assert.strictEqual(vs.isVideoFile('cue.wav'), false);

  const frames = [
    { t: 0.0, mad: 0.4, areaFrac: 0.01, bbox: [0.4, 0.4, 0.6, 0.6] },
    { t: 0.25, mad: 0.5, areaFrac: 0.01, bbox: [0.4, 0.4, 0.6, 0.6] },
    { t: 0.5, mad: 0.3, areaFrac: 0.01, bbox: [0.4, 0.4, 0.6, 0.6] },
    { t: 0.75, mad: 0.6, areaFrac: 0.02, bbox: [0.4, 0.4, 0.6, 0.6] },
    { t: 1.0, mad: 24.0, areaFrac: 0.35, bbox: [0.2, 0.2, 0.7, 0.6] },
    { t: 1.25, mad: 1.2, areaFrac: 0.02, bbox: [0.4, 0.4, 0.6, 0.6] },
    { t: 1.5, mad: 0.4, areaFrac: 0.01, bbox: [0.4, 0.4, 0.6, 0.6] },
    { t: 1.75, mad: 0.5, areaFrac: 0.01, bbox: [0.4, 0.4, 0.6, 0.6] },
    { t: 2.0, mad: 0.4, areaFrac: 0.01, bbox: [0.4, 0.4, 0.6, 0.6] },
    { t: 2.5, mad: 31.0, areaFrac: 0.72, bbox: [0.0, 0.0, 1.0, 1.0] }
  ];
  const events = vs.detectEventsFromFrameStats(frames, 4.0, 1080, 1920);
  assert.ok(events.length >= 2, 'detects major spikes');
  assert.strictEqual(events[0].t, 1.0);
  assert.deepStrictEqual(events[0].zone, [173, 307, 799, 1229]);
  assert.strictEqual(events[1].motionType, 'element-pass');

  // Verify overlay.js fallback handles legacy camera-push and unknown motionTypes safely with non-empty all[]
  const overlayMod = require(path.join(ROOT, 'overlay.js'));
  const validIds = new Set(catalog.motionTypes.map(m => m.id));
  events.forEach(ev => assert.ok(validIds.has(ev.motionType), `valid motionType: ${ev.motionType}`));
  const legRes = overlayMod.candidates({
    overlay: { id: 'legacy-test', events: [{ id: 'b1', motionType: 'camera-push' }] },
    event: { id: 'b1', motionType: 'camera-push' },
    catalog,
    ratings: [],
    limit: 5
  });
  assert.ok(Array.isArray(legRes.all) && legRes.all.length > 0, 'legacy camera-push resolves non-empty candidates');
  const nullRes = overlayMod.candidates({ overlay: null, event: null, catalog });
  assert.deepStrictEqual(nullRes.all, []);

  // Verify 50s multi-scale rolling local baseline catches localized overlays even beside massive 200 MAD scene cuts
  const longFrames = [];
  for (let sec = 0; sec <= 49.5; sec += 0.25) {
    let mad = 0.5, areaFrac = 0.01, bbox = [0.4, 0.4, 0.6, 0.6], localPeak = 0.6, localAreaFrac = 0.01, localBbox = [0.4, 0.4, 0.6, 0.6];
    if (Math.abs(sec - 3.0) < 0.01) {
      mad = 8.0; areaFrac = 0.08; localPeak = 28.0; localAreaFrac = 0.08; localBbox = [0.16, 0.7, 0.84, 0.8];
    } else if (Math.abs(sec - 9.0) < 0.01 || Math.abs(sec - 31.0) < 0.01) {
      mad = 210.0; areaFrac = 0.99; bbox = [0, 0, 1, 1]; localPeak = 210.0; localAreaFrac = 0.99; localBbox = [0, 0, 1, 1];
    } else if (Math.abs(sec - 46.5) < 0.01) {
      mad = 7.5; areaFrac = 0.09; localPeak = 26.0; localAreaFrac = 0.09; localBbox = [0.3, 0.3, 0.7, 0.5];
    }
    longFrames.push({ t: sec, mad, areaFrac, bbox, localPeak, localAreaFrac, localBbox });
  }
  const longEvs = vs.detectEventsFromFrameStats(longFrames, 49.79, 1080, 1920);
  assert.ok(longEvs.some(e => Math.abs(e.t - 3.0) < 0.2 && e.motionType === 'type-rise'), 'catches 3s localized overlay despite 210 MAD cuts');
  assert.ok(longEvs.some(e => Math.abs(e.t - 46.5) < 0.2 && e.zone[3] < 1400), 'catches 46.5s localized pop near end with tight zone');

  const manifest = vs.normalizeStageManifest({
    label: 'R6 Sample',
    fps: 30,
    cues: [
      { idx: 1, at: 0.45, role: 'whoosh', anchor: 'Headline slide' },
      { idx: 2, at: 1.80, role: 'hit', anchor: 'Stat card lock' }
    ]
  }, { fileName: 'r6_master.mp4', width: 1080, height: 1920, durationSec: 5.0 });
  assert.strictEqual(manifest.label, 'R6 Sample');
  assert.strictEqual(manifest.events.length, 2);
  assert.strictEqual(manifest.events[0].label, 'Headline slide');
  assert.strictEqual(manifest.events[1].motionType, 'stack-in');

  // Verify extractTightComponent hugs crisp popped text without absorbing continuous head motion
  const w = 96, h = 170;
  const diffMap = new Float32Array(w * h);
  const edgeGain = new Float32Array(w * h);
  const prevDiff = new Float32Array(w * h);
  // Broad talking head moving continuously at y=30..65 (low edgeGain, ongoing prevDiff)
  for (let y = 30; y < 65; y++) {
    for (let x = 30; x < 60; x++) {
      const p = y * w + x;
      diffMap[p] = 45;
      prevDiff[p] = 40;
      edgeGain[p] = 8;
    }
  }
  // Crisp popped text strip at y=90..98, x=24..72 (high edgeGain, static prevDiff)
  for (let y = 90; y < 98; y++) {
    for (let x = 24; x < 72; x++) {
      const p = y * w + x;
      diffMap[p] = 65;
      prevDiff[p] = 2;
      edgeGain[p] = 75;
    }
  }
  const tight = vs.extractTightComponent(diffMap, edgeGain, prevDiff, w, h);
  assert.ok(tight && Array.isArray(tight.bbox), 'tight component extracted');
  assert.ok(tight.bbox[1] >= 0.48 && tight.bbox[3] <= 0.62, `text height kept tight: ${tight.bbox.join(',')}`);
  assert.ok((tight.bbox[3] - tight.bbox[1]) < 0.12, 'does not stretch across talking head');

  // Verify 7-12s settled split helper avoids active animation spikes and slices clean windows
  const splitFrames = [];
  for (let sec = 0; sec <= 24.0; sec += 0.25) {
    const isActiveAnim = (sec >= 9.0 && sec <= 10.0) || (sec >= 18.0 && sec <= 19.0);
    splitFrames.push({ t: sec, mad: isActiveAnim ? 42.0 : 0.6, localPeak: isActiveAnim ? 65.0 : 1.0 });
  }
  const splits = vs.findSettledSplitPoints(splitFrames, 24.0);
  assert.ok(splits.length >= 2, 'produces settled 7-12s windows');
  splits.slice(0, -1).forEach(sp => {
    assert.ok(sp.durationSec >= 7.0 && sp.durationSec <= 12.0, `chunk inside 7-12s window: ${sp.durationSec}`);
    assert.ok(!(sp.t >= 9.0 && sp.t <= 10.0), `split avoids active 9-10s animation: ${sp.t}`);
  });
});

test('timeline keyboard action exports: select, mute, split, duplicate, delete, undo/redo', () => {
  timeline.resetStarter();
  const baseCount = timeline.getState().clips.length;
  timeline.addClip('swoosh-quick.wav', 0, 2.0);
  assert.strictEqual(timeline.getState().clips.length, baseCount + 1);
  timeline.selectClip(baseCount);
  assert.strictEqual(timeline.getState().selectedClipIndex, baseCount);

  assert.strictEqual(timeline.toggleMuteSelected(), true);
  assert.strictEqual(timeline.getState().clips[baseCount].muted, true);

  assert.strictEqual(timeline.duplicateSelected(), true);
  assert.strictEqual(timeline.getState().clips.length, baseCount + 2);

  timeline.selectClip(baseCount);
  assert.strictEqual(timeline.deleteSelected(), true);
  assert.strictEqual(timeline.getState().clips.length, baseCount + 1);

  timeline.undo();
  assert.strictEqual(timeline.getState().clips.length, baseCount + 2);
  timeline.redo();
  assert.strictEqual(timeline.getState().clips.length, baseCount + 1);
});
