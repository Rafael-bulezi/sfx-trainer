'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.resolve(__dirname, '..');
const VED = require(path.join(ROOT, 'video-editor.js'));
const timeline = require(path.join(ROOT, 'timeline.js'));

test('video-editor module exports expected API including DSP & Agent Summary helpers', () => {
  for (const fn of [
    'createSession',
    'getEditedDuration',
    'getSegmentTimelineRanges',
    'timelineToSource',
    'sourceToTimeline',
    'trimSegment',
    'trimInAtPlayhead',
    'trimOutAtPlayhead',
    'splitAtTime',
    'deleteSegment',
    'toggleSegmentMute',
    'pushHistory',
    'undoSegments',
    'redoSegments',
    'buildSegmentBoundaryEvents',
    'buildEDL',
    'buildAgentSummaryMarkdown',
    'downloadAgentSummary',
    'sanitizeFilename',
    'applyClipFadeEnvelope',
    'createMasterLimiter',
    'exportWebM'
  ]) {
    assert.equal(typeof VED[fn], 'function', `Expected export ${fn}`);
  }
});

test('session initialization, trim in/out, clamping, and NaN safety guards', () => {
  const session = VED.createSession({ id: 'clip-a', name: 'Demo.mp4', duration: 10, fps: 30 });
  assert.equal(session.segments.length, 1);
  assert.equal(session.videoVoiceFx, 'none');
  assert.equal(VED.getEditedDuration(session.segments), 10);

  const r1 = VED.trimSegment(session.segments, 0, { srcStart: 2.0, srcEnd: 8.5 }, 10);
  assert.equal(r1.didChange, true);
  assert.equal(VED.getEditedDuration(r1.segments), 6.5);

  const r2 = VED.trimSegment(r1.segments, 0, { srcStart: 9.99, srcEnd: 12.0 }, 10);
  assert.ok(r2.segments[0].srcEnd <= 10);
  assert.ok(r2.segments[0].srcEnd - r2.segments[0].srcStart >= VED.MIN_SEGMENT_SEC - 1e-6);

  // NaN index & bounds safety
  assert.equal(VED.trimSegment(session.segments, NaN, { srcStart: 1 }, 10).didChange, false);
  assert.equal(VED.deleteSegment(session.segments, NaN).didDelete, false);
  assert.equal(VED.toggleSegmentMute(session.segments, NaN).didChange, false);
  const rNan = VED.trimSegment(session.segments, 0, { srcEnd: NaN }, 10);
  assert.equal(rNan.segments[0].srcEnd, 10);
});

test('split, delete segment, ripple duration, and timeline<->source mapping', () => {
  const session = VED.createSession({ id: 'clip-b', name: 'Cut.mp4', duration: 10, fps: 30 });
  const s1 = VED.splitAtTime(session.segments, 3.0);
  assert.equal(s1.didSplit, true);
  const s2 = VED.splitAtTime(s1.segments, 7.0);
  assert.equal(s2.segments.length, 3);

  const d1 = VED.deleteSegment(s2.segments, 1);
  assert.equal(d1.didDelete, true);
  assert.equal(VED.getEditedDuration(d1.segments), 6);

  const mapped = VED.timelineToSource(d1.segments, 4.5);
  assert.equal(mapped.segmentIndex, 1);
  assert.equal(mapped.sourceTime, 8.5);
  assert.equal(VED.sourceToTimeline(d1.segments, 1, 8.5), 4.5);

  const d2 = VED.deleteSegment(d1.segments, 0);
  const d3 = VED.deleteSegment(d2.segments, 0);
  assert.equal(d3.didDelete, false);
});

test('trimInAtPlayhead, trimOutAtPlayhead, undo and redo', () => {
  const session = VED.createSession({ id: 'clip-c', name: 'Trim.mp4', duration: 8, fps: 30 });
  VED.pushHistory(session);
  session.segments = VED.trimInAtPlayhead(session.segments, 1.5, 8).segments;
  assert.equal(VED.getEditedDuration(session.segments), 6.5);

  VED.pushHistory(session);
  session.segments = VED.trimOutAtPlayhead(session.segments, 4.0, 8).segments;
  assert.equal(VED.getEditedDuration(session.segments), 4.0);

  assert.equal(VED.undoSegments(session), true);
  assert.equal(VED.getEditedDuration(session.segments), 6.5);
  assert.equal(VED.redoSegments(session), true);
  assert.equal(VED.getEditedDuration(session.segments), 4.0);
});

test('buildEDL and buildAgentSummaryMarkdown escape pipes, respect muted tracks, and include Voice FX & keyframes', () => {
  const session = VED.createSession({ id: 'podcast', name: 'Podcast.mp4', duration: 7, width: 1024, height: 1536, fps: 30 });
  session.videoVoiceFx = 'bass';

  const tlState = {
    tracks: [
      { id: 'sfx-1', name: 'SFX 1', volume: 0.85, muted: false },
      { id: 'sfx-2', name: 'SFX 2', volume: 0.85, muted: true },
      { id: 'sfx-3', name: 'Music', volume: 0.85, muted: false }
    ],
    clips: [
      { id: 'c1', name: 'Pop|Bang', path: 'assets/sfx/hf-pop.wav', layerType: 'sfx', track: 0, startTime: 1.2, trimStart: 0, duration: 0.25, gainDb: -2, fadeInMs: 40, fadeOutMs: 80, voiceFx: 'loud', keyframes: [{ t: 0.1, gainDb: -4 }], muted: false },
      { id: 'c-muted-track', name: 'Hidden', path: 'assets/sfx/hf-pop.wav', layerType: 'sfx', track: 1, startTime: 2.0, trimStart: 0, duration: 0.2, gainDb: 0, muted: false },
      { id: 'm1', name: 'Ambient | Bed.mp3', path: 'custom-music-1', layerType: 'music', track: 2, startTime: 0, trimStart: 0, duration: 7, gainDb: -12, fadeInMs: 1200, fadeOutMs: 2500, voiceFx: 'harmonious', keyframes: [{ t: 3.0, gainDb: -18 }], muted: false }
    ]
  };

  const edl = VED.buildEDL(session, tlState);
  assert.equal(edl.schema, 'soundfit-video-edl/v1');
  assert.equal(edl.agentSchema, 'soundfit-agent-mix/v2');
  assert.equal(edl.videoAudio.voiceFx, 'bass');

  const md = VED.buildAgentSummaryMarkdown(session, tlState);
  assert.ok(md.includes('# SOUNDFIT Agent Audio Mix Summary'));
  assert.ok(md.includes('1 SFX · 1 Music'), 'Muted track clip must be excluded from active count');
  assert.ok(!md.includes('Hidden'));
  assert.ok(md.includes('Ambient \\| Bed.mp3'), 'Pipes in filenames must be escaped');
  assert.ok(md.includes('1200ms / 2500ms'));
  assert.ok(md.includes('`harmonious`'));
  assert.ok(md.includes('-16 LUFS'));
});

test('timeline.js supports 5000ms fades, disposable Voice FX chains, auditionClip (+2s auto-stop), keyframes, and onClipSelect', () => {
  assert.equal(typeof timeline.getAudioBuffer, 'function');
  assert.equal(typeof timeline.setClipFades, 'function');
  assert.equal(typeof timeline.setClipMuted, 'function');
  assert.equal(typeof timeline.setClipVoiceFx, 'function');
  assert.equal(typeof timeline.auditionClip, 'function');
  assert.equal(typeof timeline.cancelAutoStop, 'function');
  assert.equal(typeof timeline.addClipKeyframe, 'function');
  assert.equal(typeof timeline.removeClipKeyframe, 'function');
  assert.equal(typeof timeline.decodeAudioFile, 'function');
  assert.equal(typeof timeline.addCustomAudioFile, 'function');
  assert.equal(typeof timeline.connectVoiceFxChain, 'function');
  assert.ok(timeline.VOICE_FX_PRESETS && timeline.VOICE_FX_PRESETS.harmonious && timeline.VOICE_FX_PRESETS.whisper);

  // Verify disposable connectVoiceFxChain contract (bypass mode)
  let connectedTo = null;
  const mockSrc = { connect(dest) { connectedTo = dest; }, disconnect() {} };
  const mockDest = { id: 'dest' };
  const chain = timeline.connectVoiceFxChain({}, mockSrc, mockDest, 'none');
  assert.equal(connectedTo, mockDest);
  assert.equal(typeof chain.dispose, 'function');
  assert.doesNotThrow(() => chain.dispose());

  assert.equal(timeline.clampFadeMs(-50), 0);
  assert.equal(timeline.clampFadeMs(2500), 2500);
  assert.equal(timeline.clampFadeMs(9999), 5000);

  const selections = [];
  timeline.configureStageSync({ onClipSelect: (p) => selections.push(p) });
  timeline.resetStarter();
  timeline.addClip('hf-pop.wav', 0, 1.5);
  const idx = timeline.getState().clips.length - 1;

  // Audition seeks to clip.startTime and targets clipEnd + 2.0s
  const aud = timeline.auditionClip(idx, { tailSec: 2.0 });
  assert.equal(aud.auditioned, true);
  assert.equal(aud.startTime, 1.5);
  assert.ok(aud.stopAt >= aud.clipEnd && aud.stopAt <= aud.clipEnd + 2.01);
  timeline.pause();

  assert.deepEqual(timeline.setClipFades(idx, 600, 1500), { fadeInMs: 600, fadeOutMs: 1500 });
  assert.equal(timeline.setClipVoiceFx(idx, 'distorted'), 'distorted');
  const kfs = timeline.addClipKeyframe(idx, 0.12, -6);
  assert.equal(kfs.length, 1);
  assert.equal(kfs[0].gainDb, -6);
  assert.equal(timeline.removeClipKeyframe(idx, 0).length, 0);

  // Muted clip skips audition cleanly
  assert.equal(timeline.setClipMuted(idx, true), true);
  const audMuted = timeline.auditionClip(idx, { tailSec: 2.0 });
  assert.equal(audMuted.auditioned, false);
  assert.equal(audMuted.reason, 'clip-muted');

  timeline.selectClip(idx);
  timeline.deselectClip();
  assert.ok(selections.some((s) => s && s.index === idx));
  assert.ok(selections.some((s) => s && s.index === -1));

  // Verify addClip preserves fadeInMs/fadeOutMs/layerType/voiceFx and auto-selects when requested
  const added = timeline.addClip('hf-pop.wav', 1, 2.25, { fadeInMs: 300, fadeOutMs: 500, layerType: 'music', voiceFx: 'bass', select: true });
  assert.equal(added.fadeInMs, 300);
  assert.equal(added.fadeOutMs, 500);
  assert.equal(added.layerType, 'music');
  assert.equal(added.voiceFx, 'bass');
  assert.equal(timeline.getState().selectedClipIndex, timeline.getState().clips.length - 1);

  // Verify createMasterLimiter connects compressor to destNode and exposes .input
  let limiterDest = null;
  const mockComp = {
    threshold: { setValueAtTime() {} },
    knee: { setValueAtTime() {} },
    ratio: { setValueAtTime() {} },
    attack: { setValueAtTime() {} },
    release: { setValueAtTime() {} },
    connect(d) { limiterDest = d; }
  };
  const bus = VED.createMasterLimiter({ currentTime: 0, createDynamicsCompressor: () => mockComp }, mockDest);
  assert.equal(bus.input, mockComp);
  assert.equal(limiterDest, mockDest);
});

test('index.html wires Round-3 Split-View Editor, Home Ambient Dots, Card SVG Animations, EXP Removal, Auto-Audition, and parses cleanly', () => {
  const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
  assert.ok(html.includes('id="editorBtn"'));
  assert.ok(html.includes('id="editorScreen"'));
  assert.ok(html.includes('id="edTimelineSlot"'));

  // EXP gauge surgically removed
  assert.ok(!html.includes('id="startXp"'), 'Top-right EXP chip must be removed');
  assert.ok(!html.includes('class="xp-chip"'), 'xp-chip markup must be removed');
  assert.ok(!html.includes('function renderXp'), 'renderXp must be removed');

  // Home ambient rising dots + animated card SVGs (without breaking mode-art count)
  assert.ok(html.includes('class="start-ambient"'));
  assert.ok(html.includes('@keyframes startDotRise'));
  assert.ok(html.includes('@keyframes startOrbFloatUp'));
  assert.ok(html.includes('class="ma-cap-word"'));
  assert.ok(html.includes('class="ma-ov-badge ma-ov-b1"'));
  assert.ok(html.includes('class="ma-mo-beats"'));
  assert.ok(html.includes('class="ma-ed-play"'));
  assert.equal((html.match(/class="mode-art"/g) || []).length, 4, 'Must preserve exact 4 mode-art spans for selection.test.js');

  const edStart = html.indexOf('id="editorScreen"');
  const edEnd = html.indexOf('id="edVideoFileInput"', edStart);
  const edHtml = html.slice(edStart, edEnd);

  // Full-height left split-view layout (like Overlay)
  assert.ok(edHtml.includes('class="ed-workspace"'));
  assert.ok(edHtml.includes('class="ed-studio-col"'));
  assert.ok(edHtml.includes('class="ed-studio-top"'));
  assert.ok(html.includes('@container ed-stage'));
  assert.ok(html.includes('--ed-ar'));

  // Single Export button + Export Popover
  assert.ok(edHtml.includes('id="edExportBtn"'));
  assert.ok(edHtml.includes('id="edExportPop"'));
  assert.ok(edHtml.includes('id="edExportDetails"'));
  assert.ok(edHtml.includes('id="edExportCopyBtn"'));

  // Left 3-tab Audio Sidebar (SFX | Music | ★ Favs)
  assert.ok(edHtml.includes('id="edAudioTabs"'));
  assert.ok(edHtml.includes('data-audio-tab="sfx"'));
  assert.ok(edHtml.includes('data-audio-tab="music"'));
  assert.ok(edHtml.includes('data-audio-tab="favs"'));
  assert.ok(!edHtml.includes('data-audio-tab="voicefx"'));
  assert.equal((edHtml.match(/data-audio-tab="/g) || []).length, 3);

  // Right Inspector 2-tab sector navigation (Basic | Voice FX) + Auto-Audition wiring
  assert.ok(edHtml.includes('id="edInspTabs"'));
  assert.ok(edHtml.includes('data-insp-tab="basic"'));
  assert.ok(edHtml.includes('data-insp-tab="voicefx"'));
  assert.ok(edHtml.includes('id="edInspVoiceFxBody"'));
  assert.ok(edHtml.includes('id="edVfxGrid"'));
  assert.ok(html.includes('window.SFX_TIMELINE.auditionClip'));

  // App script parses cleanly
  const scripts = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)];
  const appScript = scripts[scripts.length - 1][1];
  assert.doesNotThrow(() => new Function(appScript), 'App inline script must parse cleanly');

  // Hover-expand (>1.2s) & direct tile keyframe delete styles/hooks
  assert.ok(html.includes('.tl-clip.is-hover-expanded'));
  assert.ok(html.includes('.tl-kf-del-btn'));
  const tlSrc = fs.readFileSync(path.join(ROOT, 'timeline.js'), 'utf8');
  assert.ok(tlSrc.includes('HOVER_EXPAND_DELAY_MS = 1200'));
  assert.ok(tlSrc.includes("btn.addEventListener('contextmenu'"));
  assert.ok(tlSrc.includes('getTrackIndexFromY(ev.clientY)'));
});

test('non-stacking track placement prevents overlapping clips on the same layer', () => {
  timeline.resetStarter();
  timeline.setZoom(100);

  // Fill Track 0..2 at t=5.0s via repeated addClip at same timestamp/track
  const cA = timeline.addClip('bubble-pop.wav', 0, 6.0);
  const cB = timeline.addClip('bubble-pop.wav', 0, 6.0);
  const cC = timeline.addClip('bubble-pop.wav', 0, 6.0);
  const cD = timeline.addClip('bubble-pop.wav', 0, 6.0);

  assert.strictEqual(cA.track, 0);
  assert.strictEqual(cB.track, 1);
  assert.strictEqual(cC.track, 2);
  // 4th clip at same time cannot stack on Track 0..2 so it shifts cleanly past cA
  assert.ok(cD.startTime >= cA.startTime + cA.duration - 0.002, '4th clip slides to free slot without stacking');

  // Verify no two clips on any single track overlap
  const all = timeline.getState().clips;
  for (let trk = 0; trk < 3; trk++) {
    const lane = all.filter((c) => (c.track || 0) === trk).sort((a, b) => a.startTime - b.startTime);
    for (let i = 1; i < lane.length; i++) {
      assert.ok(
        lane[i].startTime >= lane[i - 1].startTime + lane[i - 1].duration - 0.002,
        `Track ${trk} clips ${i - 1} & ${i} must not overlap`
      );
    }
  }

  // Test resolveAllTrackOverlaps unstacks deliberately colliding clips
  const collided = [
    { id: 'hf-pop.wav', startTime: 1.0, duration: 0.72, track: 0 },
    { id: 'hf-click.wav', startTime: 1.1, duration: 0.37, track: 0 },
    { id: 'swoosh-quick.wav', startTime: 1.15, duration: 0.75, track: 0 }
  ];
  timeline.resolveAllTrackOverlaps(collided);
  assert.strictEqual(new Set(collided.map((c) => c.track)).size, 3, 'colliding clips spread across Tracks 0, 1, 2');
});

test('resolveSoundMeta and resolveFetchUrl handle custom pack blob URLs, house fallback, and non-wav extensions', () => {
  const prevWindow = global.window;
  global.window = {
    SFX_CATALOG: {
      sounds: {
        'mixkit-click.wav': {
          label: 'mixkit-click',
          path: 'pack://p-test/mixkit-click.wav',
          ref: 'pack://p-test/mixkit-click.wav',
          src: 'blob:http://127.0.0.1:8777/fake-blob-id',
          duration: 0.24
        }
      }
    },
    SFX_HOUSE_SOUNDS: {
      'hf-click.wav': { label: 'hf-click', path: 'assets/sfx/hf-click.wav', duration: 0.37 },
      'reels/kenney-ui_click1.ogg': { label: 'kenney-ui_click1', path: 'assets/sfx/reels/kenney-ui_click1.ogg', duration: 0.12 },
      'reels/ytsfx_1-click-mouse.mp3': { label: 'ytsfx_1-click-mouse', path: 'assets/sfx/reels/ytsfx_1-click-mouse.mp3', duration: 0.18 }
    }
  };
  try {
    const packMeta = timeline.resolveSoundMeta('mixkit-click.wav');
    assert.strictEqual(packMeta.path, 'blob:http://127.0.0.1:8777/fake-blob-id');
    assert.strictEqual(timeline.resolveFetchUrl('pack://p-test/mixkit-click.wav'), 'blob:http://127.0.0.1:8777/fake-blob-id');

    const houseMeta = timeline.resolveSoundMeta('hf-click.wav');
    assert.strictEqual(houseMeta.path, 'assets/sfx/hf-click.wav');

    const oggMeta = timeline.resolveSoundMeta('reels/kenney-ui_click1.ogg');
    assert.strictEqual(oggMeta.id, 'reels/kenney-ui_click1.ogg');
    assert.strictEqual(oggMeta.path, 'assets/sfx/reels/kenney-ui_click1.ogg');

    const mp3Meta = timeline.resolveSoundMeta('reels/ytsfx_1-click-mouse.mp3');
    assert.strictEqual(mp3Meta.id, 'reels/ytsfx_1-click-mouse.mp3');
    assert.strictEqual(mp3Meta.path, 'assets/sfx/reels/ytsfx_1-click-mouse.mp3');
  } finally {
    global.window = prevWindow;
  }
});

test('persistent editor memory, selected-clip drag hitbox, customId audio, and local blob export guards are wired', async () => {
  const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
  assert.ok(html.includes("ED_MEDIA_DB = 'soundfit-editor-media-v1'"));
  assert.ok(html.includes("ED_PROJECTS_KEY = 'soundfit-editor-projects-v1'"));
  assert.ok(html.includes('function edSaveCurrentProject()'));
  assert.ok(html.includes('async function edRestorePersistedMedia()'));
  assert.ok(html.includes('function edStableFileId('));

  const gainWrapIdx = html.indexOf('\n.tl-clip-gain-wrap {');
  assert.ok(gainWrapIdx > 0);
  assert.ok(html.slice(gainWrapIdx, gainWrapIdx + 240).includes('pointer-events: none'));
  const gainLineIdx = html.indexOf('\n.tl-clip-gain-line {');
  assert.ok(gainLineIdx > 0);
  assert.ok(html.slice(gainLineIdx, gainLineIdx + 260).includes('pointer-events: auto'));

  const vedSrc = fs.readFileSync(path.join(ROOT, 'video-editor.js'), 'utf8');
  assert.ok(vedSrc.includes("String(session.source.src || '').startsWith('blob:') ? null : 'anonymous'") || vedSrc.includes("session.source.isLocal || String(session.source.src || '').startsWith('blob:')"), 'local/blob video omits crossOrigin=anonymous during export');

  assert.strictEqual(typeof timeline.registerCustomAudio, 'function');
  const wavBuf = fs.readFileSync(path.join(ROOT, 'assets/sfx/bubble-pop.wav'));
  const pcm = timeline.parseWavPCM(wavBuf);
  const origAudioCtx = global.AudioContext;
  global.AudioContext = class MockAudioContext {
    constructor() { this.state = 'running'; }
    async decodeAudioData() {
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
      name: 'persisted-music.wav',
      arrayBuffer: async () => wavBuf.buffer.slice(wavBuf.byteOffset, wavBuf.byteOffset + wavBuf.byteLength)
    };
    const added = await timeline.addCustomAudioFile(mockFile, 2, 0.5, { customId: 'custom-m-fixed123', layerType: 'music' });
    assert.ok(added, 'customId music clip created');
    assert.strictEqual(added.id, 'custom-m-fixed123');
    assert.strictEqual(added.path, 'custom-m-fixed123');
  } finally {
    global.AudioContext = origAudioCtx;
  }
});

test('editor UI preferences, music favorites key matching, M mute save, and custom clip hydration persist cleanly', () => {
  const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
  assert.ok(html.includes("const ED_PREFS_KEY = 'soundfit-editor-prefs-v1';"));
  assert.ok(html.includes('function edLoadPrefs()'));
  assert.ok(html.includes('function edSavePrefs()'));
  assert.ok(html.includes('function edApplyPrefsToUi()'));
  assert.ok(html.includes('edApplyPrefsToUi();'));
  assert.ok(!html.includes("edFavs.has('music:' + (m.sig || m.id))"), 'Must use edIsMusicFav(m) instead of mismatched m.sig lookup');
  assert.ok(html.includes('function edMusicFavKey(m)'));
  assert.ok(html.includes('function edIsMusicFav(m)'));
  assert.ok(html.includes("else if (edSession) { edSession.videoMuted = !edSession.videoMuted; edApplyAudioProps(); edSaveCurrentProject(); }"));

  const scripts = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)];
  const appScript = scripts[scripts.length - 1][1];
  assert.doesNotThrow(() => new Function(appScript), 'App inline script must still parse cleanly');

  const tlSrc = fs.readFileSync(path.join(ROOT, 'timeline.js'), 'utf8');
  const hydStart = tlSrc.indexOf('function hydrateClip(c) {');
  const hydCustomEnd = tlSrc.indexOf('const meta = resolveSoundMeta(c.id);', hydStart);
  assert.ok(hydStart > 0 && hydCustomEnd > hydStart);
  const customBranch = tlSrc.slice(hydStart, hydCustomEnd);
  for (const field of ['fadeInMs', 'fadeOutMs', 'voiceFx', 'keyframes', 'layerType']) {
    assert.ok(customBranch.includes(field + ':'), `custom- hydrateClip branch must preserve ${field}`);
  }
});

test('Gemini bug-hunt regressions: unique clip labels, splitClipAtTime trim & keyframe shift, exportWebM timelineState, and UI/a11y guards', () => {
  // 1. Duplicate video segment labels after delete + split
  const sess = VED.createSession({ id: 'lbl', name: 'Labels.mp4', duration: 9, fps: 30 });
  const sp1 = VED.splitAtTime(sess.segments, 3);
  const sp2 = VED.splitAtTime(sp1.segments, 6); // Clip 1, Clip 2, Clip 3
  const del = VED.deleteSegment(sp2.segments, 1); // Clip 1, Clip 3
  const sp3 = VED.splitAtTime(del.segments, 1.5);
  const labels = sp3.segments.map((s) => s.label);
  assert.strictEqual(new Set(labels).size, labels.length, 'Split after delete must produce unique clip labels: ' + labels.join(', '));

  // 2. splitClipAtTime fallback half-split updates trimStart/trimEnd & partitions/shifts keyframes
  timeline.resetStarter();
  timeline.setZoom(100);
  timeline.addClip('hf-pop.wav', 0, 2.0);
  const cIdx = timeline.getState().clips.length - 1;
  const baseDur = timeline.getState().clips[cIdx].duration;
  const half = baseDur / 2;
  timeline.addClipKeyframe(cIdx, half * 0.4, -4);
  timeline.addClipKeyframe(cIdx, half * 1.5, -8);
  timeline.seek(0); // outside clip -> triggers fallback half-split
  timeline.selectClip(cIdx);
  assert.strictEqual(timeline.splitSelected(), true);
  const clipsAfter = timeline.getState().clips;
  const rightHalf = clipsAfter[clipsAfter.length - 1];
  const leftHalf = clipsAfter[cIdx];
  assert.ok(Math.abs((rightHalf.trimStart || 0) - half) < 0.02, 'Fallback split right half advances trimStart');
  assert.ok(Math.abs((leftHalf.trimEnd || 0) - half) < 0.02, 'Fallback split left half advances trimEnd');
  assert.strictEqual(leftHalf.keyframes.length, 1);
  assert.strictEqual(rightHalf.keyframes.length, 1);
  assert.ok(rightHalf.keyframes[0].t < half, 'Right half keyframe time shifted by -splitOffset');

  // 3. exportWebM defines timelineState via timeline.getState() and video-stage guards Infinity duration
  const vedSrc = fs.readFileSync(path.join(ROOT, 'video-editor.js'), 'utf8');
  assert.ok(vedSrc.includes('const timelineState = (opts && opts.timelineState) || (timeline && typeof timeline.getState === \'function\' ? timeline.getState() : null);'));
  const vsSrc = fs.readFileSync(path.join(ROOT, 'video-stage.js'), 'utf8');
  assert.ok(vsSrc.includes('Number.isFinite(video.duration) && video.duration > 0'));
  assert.ok(vsSrc.includes('clearTimeout(timer)'));

  // 4. Key HTML/CSS/a11y/logic guards in index.html
  const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
  assert.ok(!html.includes("syncBtn.textContent = sendBusy ? 'Sending…' : 'Send report'"));
  assert.ok(html.includes('const uniqExcluded = new Set(removed);'));
  assert.ok(html.includes('data-cap-star='));
  assert.ok(html.includes('aria-label="\' + (starred ? \'Unstar \' : \'Star \')'));
  assert.ok(html.includes('function trapDialogFocus('));
  assert.ok(html.includes('.pack-dialog{position:fixed;inset:0;z-index:150;'));
  assert.ok(html.includes('id="mapClearFocusBtn"'));
  assert.ok(html.includes('const cleanDef = Object.assign({}, def, { video: \'\' });'));
  assert.ok(!html.includes("Object.assign({}, def, { video: '', poster: '' })"));

  const scripts = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)];
  assert.doesNotThrow(() => new Function(scripts[scripts.length - 1][1]), 'App inline script must parse cleanly');
});

test('video-editor transform, color grade, and playback speed helpers clamp and flow into EDL', () => {
  assert.equal(typeof VED.normalizeTransform, 'function');
  assert.equal(typeof VED.normalizeGrade, 'function');
  assert.equal(typeof VED.buildCssTransform, 'function');
  assert.equal(typeof VED.buildCssFilter, 'function');

  assert.equal(VED.buildCssTransform({ scale: 1, panX: 0, panY: 0, rotateDeg: 0 }), 'none');
  assert.equal(VED.buildCssFilter({ brightness: 1, contrast: 1, saturate: 1, sepia: 0 }), 'none');

  const tr = VED.normalizeTransform({ scale: 5, panX: -99, panY: 20, rotateDeg: 45 });
  assert.deepEqual(tr, { scale: 2, panX: -40, panY: 20, rotateDeg: 15 });
  assert.ok(VED.buildCssTransform(tr).includes('scale(2)'));

  const gr = VED.normalizeGrade({ brightness: 1.1, contrast: 1.2, saturate: 2.5, sepia: 0.9 });
  assert.equal(gr.version, 2);
  assert.deepEqual(
    { brightness: gr.brightness, contrast: gr.contrast, saturate: gr.saturate, sepia: gr.sepia },
    { brightness: 1.1, contrast: 1.2, saturate: 2, sepia: 0.6 }
  );
  assert.ok(VED.buildCssFilter(gr).includes('contrast(1.2)'));

  const sess = VED.createSession({ id: 'tr-test', name: 'Tr.mp4', duration: 6, fps: 30 });
  sess.videoTransform = { scale: 1.25, panX: 0, panY: -4, rotateDeg: 0 };
  sess.videoGrade = { brightness: 1.04, contrast: 1.18, saturate: 1.22, sepia: 0 };
  sess.playbackRate = 1.5;
  const edl = VED.buildEDL(sess, { clips: [], tracks: [] });
  assert.equal(edl.videoTransform.scale, 1.25);
  assert.equal(edl.videoGrade.contrast, 1.18);
  assert.equal(edl.playbackRate, 1.5);
});
