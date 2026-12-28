'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');

const ROOT = path.resolve(__dirname, '..');
const SE = require(path.join(ROOT, 'scene-engine.js'));
const PB = require(path.join(ROOT, 'pipeline-bridge.js'));

test('scene-engine normalizes scenes, resolves 4-phase choreography, and eases camera keyframes', () => {
  const scenes = SE.normalizeScenes([
    {
      id: 'act-2',
      start: 14.4,
      end: 21.4,
      backdrop: 'obsidian',
      accent: '#CCFC16',
      camera: [
        { t: 0, scale: 1.0, panX: 0, panY: 0, rot: 0 },
        { t: 3.5, scale: 1.15, panX: -0.1, panY: 0.05, rot: -1.5 }
      ],
      elements: [
        { id: 't1', kind: 'editorial-title', lead: 'they ask', hero: 'too deep', underline: true, start: 0.2, enter: 'slide-up' },
        { id: 'm1', kind: 'thermometer', topLabel: 'TOO DEEP', bottomLabel: 'CASUAL', from: 0.1, to: 0.92, start: 0.4 }
      ]
    },
    {
      id: 'act-1',
      start: 5.9,
      end: 8.4,
      backdrop: '#0A0D0A',
      elements: [{ id: 'p1', kind: 'bar-pillar', start: 0 }]
    }
  ]);

  assert.equal(scenes.length, 2);
  assert.equal(scenes[0].id, 'act-1', 'scenes sort chronologically');
  assert.equal(scenes[1].camera[1].panX, -10, 'normalized fraction panX converts to percent');
  assert.equal(scenes[1].camera[1].panY, 5, 'normalized fraction panY converts to percent');

  assert.equal(SE.findActiveScene(scenes, 2.0), null);
  const hit1 = SE.findActiveScene(scenes, 14.8);
  assert.equal(hit1.scene.id, 'act-2');
  assert.equal(hit1.phase, 'anticipate');
  assert.equal(SE.findActiveScene(scenes, 17.0).phase, 'action');
  assert.equal(SE.findActiveScene(scenes, 19.5).phase, 'impact');
  assert.equal(SE.findActiveScene(scenes, 21.0).phase, 'settle');

  const midCam = SE.evalCameraAt(scenes[1].camera, 1.75);
  assert.ok(midCam.scale > 1.06 && midCam.scale < 1.09);
  assert.ok(midCam.panX < -4 && midCam.panX > -6);

  const hidden = SE.evalElementState(scenes[1].elements[0], 0.05, 7.0);
  assert.equal(hidden.visible, false);
  const shown = SE.evalElementState(scenes[1].elements[0], 1.0, 7.0);
  assert.equal(shown.visible, true);
  assert.equal(shown.alpha, 1);
});

test('pipeline-bridge preserves declarative scenes[] alongside groups and cues', () => {
  const proj = PB.importProject({
    plan: {
      source: 'clip.mp4',
      duration: 34.2,
      emphasis_ink: '#CCFC16',
      groups: [{ i: 0, start: 0.2, end: 1.5, lead: 'the best', hero: 'sneaker.' }],
      cues: [{ id: 'c1', t: 0.1, event_t: 0.15, track: 1, file: 'reels/02_ui_modern_highlight_tap.wav', role: 'micro_foley', fader_db: -9 }],
      scenes: [{ id: 'sc-1', start: 5.9, end: 8.4, backdrop: 'obsidian', elements: [] }]
    }
  });
  assert.equal(proj.scenes.length, 1);
  assert.equal(proj.scenes[0].id, 'sc-1');
  assert.equal(proj.emphasisInk, '#CCFC16');
  assert.equal(proj.clips[0].track, 1);
});
