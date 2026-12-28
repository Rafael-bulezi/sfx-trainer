const test = require('node:test');
const assert = require('node:assert/strict');
const CC = require('../capcut-features.js');
const VED = require('../video-editor.js');

test('normalizeCompositing clamps values and sanitizes enums', () => {
  const c = CC.normalizeCompositing({
    opacity: 1.5,
    blendMode: 'invalid-mode',
    flipH: 1,
    flipV: 0,
    blurPx: 99,
    maskShape: 'circle',
    maskFeather: -10
  });
  assert.equal(c.opacity, 1);
  assert.equal(c.blendMode, 'normal');
  assert.equal(c.flipH, true);
  assert.equal(c.flipV, false);
  assert.equal(c.blurPx, 20);
  assert.equal(c.maskShape, 'circle');
  assert.equal(c.maskFeather, 0);
  assert.match(CC.buildMaskClipPath('circle', 0), /^circle\(/);
  assert.match(CC.buildMaskMaskCss('circle', 16), /radial-gradient/);
  assert.equal(CC.buildMaskClipPath('none', 0), 'none');
});

test('evalTransitionAt evaluates fade-black, zoom-in, and wipe-left cleanly', () => {
  const tr = CC.normalizeTransition({ in: 'fade-black', out: 'zoom-in', durS: 0.5 });
  const start = CC.evalTransitionAt(0, 4, tr);
  assert.equal(start.overlayColor, '#000000');
  assert.equal(start.overlayAlpha, 1);
  const mid = CC.evalTransitionAt(2, 4, tr);
  assert.equal(mid.opacity, 1);
  assert.equal(mid.overlayAlpha, 0);
  const end = CC.evalTransitionAt(4, 4, tr);
  assert.ok(end.scale > 1.2);
  const wipe = CC.evalTransitionAt(0, 3, { in: 'wipe-left', out: 'none', durS: 0.6 });
  assert.equal(wipe.wipePct, 100);
});

test('evalSpeedCurve and SVG polyline generation stay bounded', () => {
  for (const id of Object.keys(CC.SPEED_CURVES)) {
    const s0 = CC.evalSpeedCurve(0, id);
    const sMid = CC.evalSpeedCurve(0.5, id);
    const s1 = CC.evalSpeedCurve(1, id);
    assert.ok(s0 >= 0.25 && s0 <= 4);
    assert.ok(sMid >= 0.25 && sMid <= 4);
    assert.ok(s1 >= 0.25 && s1 <= 4);
    const pts = CC.buildSpeedCurveSvgPoints(id, 180, 44).split(' ');
    assert.equal(pts.length, 25);
  }
  assert.equal(CC.evalSpeedCurve(0.5, 'hero'), 0.4);
  assert.equal(CC.evalSpeedCurve(0.5, 'unknown'), 1);
});

test('caption styles and fade curves return expected definitions', () => {
  assert.equal(Object.keys(CC.CAPTION_STYLES).length, 6);
  assert.equal(CC.getCaptionStyleDef('hormozi-pop').color, '#FFE600');
  assert.equal(CC.getCaptionStyleDef('missing').id, 'bold-capcut');
  assert.equal(CC.evalFadeCurve(0, 's-curve'), 0);
  assert.equal(CC.evalFadeCurve(0.5, 's-curve'), 0.5);
  assert.equal(CC.evalFadeCurve(1, 'log'), 1);
  assert.ok(CC.evalFadeCurve(0.25, 'log') > 0.25);
});

test('auto-ducking computes speech attenuation and smooth attack/release', () => {
  const intervals = CC.wordsToSpeechIntervals([
    { start: 1.0, end: 1.5 },
    { start: 1.6, end: 2.2 },
    { start: 4.0, end: 4.5 }
  ], 0.25);
  assert.equal(intervals.length, 2);
  assert.equal(intervals[0][0], 1.0);
  assert.equal(intervals[0][1], 2.2);
  const cfg = { enabled: true, amountDb: -12, attackS: 0.2, releaseS: 0.4 };
  assert.equal(CC.computeAutoDuckGain(0.5, intervals, cfg), 1);
  const during = CC.computeAutoDuckGain(1.4, intervals, cfg);
  assert.ok(during < 0.27 && during > 0.24);
  const attack = CC.computeAutoDuckGain(0.9, intervals, cfg);
  assert.ok(attack < 1 && attack > during);
  const release = CC.computeAutoDuckGain(2.4, intervals, cfg);
  assert.ok(release < 1 && release > during);
  assert.equal(CC.computeAutoDuckGain(1.4, intervals, { enabled: false, amountDb: -12 }), 1);
});

test('markers add, dedupe, remove, and jump accurately', () => {
  let m = CC.addMarker([], 2.5, 'Hook');
  m = CC.addMarker(m, 2.52, 'Duplicate');
  m = CC.addMarker(m, 6.0, 'Payoff');
  m = CC.addMarker(m, 1.0, 'Intro');
  assert.equal(m.length, 3);
  assert.deepEqual(m.map((x) => x.t), [1, 2.5, 6]);
  assert.equal(CC.findAdjacentMarker(m, 2.5, 1).t, 6);
  assert.equal(CC.findAdjacentMarker(m, 2.5, -1).t, 1);
  m = CC.removeMarkerAt(m, 1);
  assert.equal(m.length, 2);
});

test('attributes clipboard copies and pastes video session attributes', () => {
  const cb = CC.createAttributesClipboard();
  assert.equal(cb.hasData(), false);
  const s1 = VED.createSession({ id: 'a', duration: 6 });
  s1.compositing = CC.normalizeCompositing({ opacity: 0.72, blendMode: 'overlay', flipH: true, blurPx: 4, maskShape: 'rounded' });
  s1.transition = CC.normalizeTransition({ in: 'flash', out: 'fade-black', durS: 0.6 });
  s1.speedCurve = 'hero';
  s1.capStyle = 'hormozi-pop';
  s1.captionBandY = 0.72;
  s1.pitchSemitones = -3;
  s1.fadeCurve = 's-curve';
  cb.copy(s1);
  assert.equal(cb.hasData(), true);

  const s2 = VED.createSession({ id: 'b', duration: 8 });
  assert.equal(cb.paste(s2), true);
  assert.equal(s2.compositing.blendMode, 'overlay');
  assert.equal(s2.compositing.flipH, true);
  assert.equal(s2.transition.in, 'flash');
  assert.equal(s2.speedCurve, 'hero');
  assert.equal(s2.capStyle, 'hormozi-pop');
  assert.equal(s2.captionBandY, 0.72);
  assert.equal(s2.pitchSemitones, -3);
  assert.equal(s2.fadeCurve, 's-curve');
});

test('resolveSwarmBadge reflects on-demand 0-10 agent counts', () => {
  assert.equal(CC.resolveSwarmBadge(0, 'idle').label, 'Swarm · Idle');
  assert.equal(CC.resolveSwarmBadge(0, 'idle').isActive, false);
  assert.equal(CC.resolveSwarmBadge(2, 'live').label, 'Swarm · 2 active');
  assert.equal(CC.resolveSwarmBadge(2, 'live').isActive, true);
  assert.equal(CC.resolveSwarmBadge(10, 'replay').label, 'Swarm · 10 active');
  assert.equal(CC.resolveSwarmBadge(99, 'live').count, 10);
});

test('video-editor buildEDL exports new CapCut-parity metadata and keeps splitSegmentAt working', () => {
  const sess = VED.createSession({ id: 'demo', duration: 10 });
  sess.compositing.flipH = true;
  sess.compositing.opacity = 0.85;
  sess.transition = { in: 'fade-black', out: 'none', durS: 0.5 };
  sess.speedCurve = 'montage';
  sess.ducking = { enabled: true, amountDb: -9, attackS: 0.15, releaseS: 0.35 };
  sess.markers = [{ id: 'mk-1', t: 3.2, label: 'Beat 1', color: '#F59E0B' }];
  sess.capStyle = 'editorial-serif';
  sess.captionBandY = 0.68;
  sess.pitchSemitones = 2;
  sess.fadeCurve = 'log';

  const splitOk = VED.splitSegmentAt(sess, 4.0);
  assert.equal(splitOk, true);
  assert.equal(sess.segments.length, 2);

  const edl = VED.buildEDL(sess, { tracks: [], clips: [] });
  assert.equal(edl.compositing.flipH, true);
  assert.equal(edl.transition.in, 'fade-black');
  assert.equal(edl.speedCurve, 'montage');
  assert.equal(edl.ducking.enabled, true);
  assert.equal(edl.markers.length, 1);
  assert.equal(edl.capStyle, 'editorial-serif');
  assert.equal(edl.captionBandY, 0.68);
  assert.equal(edl.pitchSemitones, 2);
  assert.equal(edl.fadeCurve, 'log');
});

test('all 6 new CapCut ops enforce human override locks in agent-api and swarm-overlay', () => {
  const API = require('../agent-api.js');
  const SWARM = require('../swarm-overlay.js');
  const newOps = ['set_compositing', 'set_transition', 'set_speed_curve', 'set_caption_style', 'set_ducking', 'add_marker'];
  for (const op of newOps) {
    assert.equal(API.MUTATING_OPS.has(op), true, 'agent-api missing ' + op);
    assert.equal(SWARM.MUTATING_OPS.has(op), true, 'swarm-overlay missing ' + op);
  }
});

test('drawFrameWithProps keeps source-over on standalone V1 without lower layer', () => {
  const ops = [];
  const ctx = {
    globalAlpha: 1,
    globalCompositeOperation: 'source-over',
    filter: 'none',
    fillStyle: '',
    save() {}, restore() {},
    fillRect() {}, beginPath() {}, rect() {}, arc() {}, clip() {},
    translate() {}, rotate() {}, scale() {},
    drawImage() { ops.push(this.globalCompositeOperation); }
  };
  const sess = VED.createSession({ id: 'blend-test', duration: 6 });
  sess.compositing.blendMode = 'multiply';
  VED.drawFrameWithProps(ctx, {}, 100, 100, sess, 1, 6, { hasLowerLayer: false });
  assert.equal(ops[0], 'source-over');
  VED.drawFrameWithProps(ctx, {}, 100, 100, sess, 1, 6, { hasLowerLayer: true });
  assert.equal(ops[1], 'multiply');
});
