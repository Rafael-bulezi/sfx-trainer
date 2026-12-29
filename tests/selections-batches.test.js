'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.resolve(__dirname, '..');
const { loadAppHtml } = require('./helpers/load-app-sources');
const html = loadAppHtml(ROOT);
const pack = require(path.join(ROOT, 'pack.js'));

test('pack.js raises MAX_FILES to 250 for larger SFX batches', () => {
  assert.ok(pack.MAX_FILES >= 250, 'Expected MAX_FILES >= 250, got ' + pack.MAX_FILES);
});

test('selectionScreen exposes isolated named selections, modal creation, audio upload, and IndexedDB store', () => {
  for (const id of ['selBatchBar', 'selBatchSelect', 'selNewBtn', 'selAddFilesBtn', 'selAddDirBtn', 'selDelBtn', 'selNewDialog', 'selNewName', 'selNewDrop', 'selAudioInput', 'selDirInput']) {
    assert.ok(html.includes('id="' + id + '"'), 'Missing element #' + id);
  }
  assert.ok(html.includes("indexedDB.open(ED_MEDIA_DB, 3)"), 'ED_MEDIA_DB must bump to v3');
  assert.ok(html.includes("'selection-audio'"), 'Missing selection-audio object store');
  assert.ok(html.includes('function activeCustomSelection('));
  assert.ok(html.includes('function addFilesToSelection('));
  assert.ok(html.includes('function deleteActiveSelection('));
  assert.ok(html.includes('function selectionCatalogBatches('));
  assert.ok(html.includes('if (externalPackActive() || customSelectionActive())'), 'Local custom selections must not upload to house server');
  assert.ok(html.includes('if (!customSelectionActive()) {'), 'Custom selection picks must not mark house report dirty');
});
