// Turn a folder of audio files into a catalog the trainer can grade.
// Pure functions only: the browser owns decoding, blob URLs and IndexedDB.
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.SFX_PACK = api;
})(typeof self !== 'undefined' ? self : this, function () {
  const AUDIO_EXT = /\.(wav|wave|mp3|m4a|aac|ogg|oga|flac|opus|webm|aif|aiff)$/i;
  const MAX_FILES = 250;

  const KIND_LABEL = {
    punctuation: 'Text punctuation',
    transition: 'Transitions',
    confirmation: 'Confirmation',
    texture: 'Texture',
    impact: 'Impact'
  };
  const GROUP_LABEL = {
    pop: 'Pop',
    mechanical: 'Mechanical',
    connector: 'Connector',
    reveal: 'Reveal',
    riser: 'Riser',
    hit: 'Hit'
  };

  const RULES = [
    [/riser|rise.?up|build.?up|tension|swell/i, 'transition', 'riser'],
    [/hit|impact|boom|thud|slam|punch|stamp|shutter|drop/i, 'impact', 'hit'],
    [/whoosh|swoosh|swish|swipe|sweep|transition|wipe|slide|zoom|fly/i, 'transition', 'connector'],
    [/room.?tone|ambien|drone|texture|noise.?bed/i, 'texture', 'connector'],
    [/pop|bubble|blip|pluck|accent/i, 'punctuation', 'pop'],
    [/click|key|tap|tick|switch|toggle|latch|gear|typ(e|ing)|mouse|button|paper/i, 'punctuation', 'mechanical'],
    [/reveal|sparkle|shimmer|chime|bell|ping|notify|notification|confirm|success|unlock|appear|flare/i, 'confirmation', 'reveal']
  ];

  function stemOf(name) {
    return String(name || '').replace(/\.[^.]+$/, '');
  }

  function kindFor(name) {
    for (const [pattern, kind, group] of RULES) {
      if (pattern.test(String(name || ''))) {
        return { kind, kindLabel: KIND_LABEL[kind], selectionGroup: group, role: stemOf(name).slice(0, 48) };
      }
    }
    return { kind: 'punctuation', kindLabel: KIND_LABEL.punctuation, selectionGroup: 'pop', role: stemOf(name).slice(0, 48) };
  }

  function isAudioFile(name) {
    return AUDIO_EXT.test(String(name || ''));
  }

  function newId() {
    return 'p-' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
  }

  function uniqueName(name, used) {
    if (!used.has(name)) return name;
    const dot = name.lastIndexOf('.');
    const stem = dot > 0 ? name.slice(0, dot) : name;
    const ext = dot > 0 ? name.slice(dot) : '';
    let n = 2;
    while (used.has(stem + '-' + n + ext)) n++;
    return stem + '-' + n + ext;
  }

  function normalizeFiles(files, opts) {
    const options = opts || {};
    const used = new Set();
    const entries = [];
    const skipped = [];
    let capped = false;
    for (const file of Array.from(files || [])) {
      const raw = file && file.name ? String(file.name) : '';
      if (!raw) continue;
      const base = raw.split(/[\\/]/).pop();
      if (!isAudioFile(base)) {
        skipped.push({ name: base, reason: 'not audio' });
        continue;
      }
      if (entries.length >= MAX_FILES) {
        capped = true;
        skipped.push({ name: base, reason: 'over the ' + MAX_FILES + ' file cap' });
        continue;
      }
      const name = uniqueName(base, used);
      used.add(name);
      const kind = kindFor(name);
      entries.push({
        id: String(entries.length + 1),
        name,
        file: file && typeof file === 'object' && typeof file.name === 'string' && file.size != null ? file : null,
        kind: kind.kind,
        kindLabel: kind.kindLabel,
        role: kind.role,
        selectionGroup: kind.selectionGroup,
        duration: null,
        candidate: true,
        note: 'Imported from ' + (options.name || 'your pack') + '.',
        license: options.license || 'Declared by the uploader',
        author: options.author || '',
        origin: 'Imported pack - not the house catalog'
      });
    }
    if (!entries.length) return null;
    return {
      id: newId(),
      name: options.name || 'Your pack',
      createdAt: new Date().toISOString(),
      author: options.author || '',
      license: options.license || '',
      entries,
      skipped,
      capped
    };
  }

  function packRef(pack, name) {
    return 'pack://' + pack.id + '/' + encodeURIComponent(name);
  }

  function toCatalog(pack, urlFor) {
    const sounds = {};
    for (const entry of pack.entries || []) {
      sounds[entry.name] = {
        id: 'pack-' + entry.id,
        label: entry.name.replace(/\.[^.]+$/, ''),
        path: packRef(pack, entry.name),
        ref: packRef(pack, entry.name),
        src: typeof urlFor === 'function' ? urlFor(entry.name) : '',
        kind: entry.kind,
        kindLabel: entry.kindLabel,
        role: entry.role,
        note: entry.note,
        duration: entry.duration,
        origin: entry.origin,
        license: entry.license,
        author: entry.author,
        neighbors: [],
        candidate: entry.candidate !== false,
        selectionGroup: entry.selectionGroup,
        onsetSec: 0
      };
    }
    return sounds;
  }

  function summarize(pack) {
    const entries = (pack && pack.entries) || [];
    const groups = {};
    let seconds = 0;
    let grouped = 0;
    for (const entry of entries) {
      if (entry.selectionGroup) {
        groups[entry.selectionGroup] = (groups[entry.selectionGroup] || 0) + 1;
        grouped++;
      }
      seconds += Number(entry.duration) || 0;
    }
    return {
      count: entries.length,
      groups,
      grouped,
      seconds: Math.round(seconds * 100) / 100,
      skipped: (pack && pack.skipped ? pack.skipped.length : 0),
      capped: !!(pack && pack.capped)
    };
  }

  return { AUDIO_EXT, MAX_FILES, KIND_LABEL, GROUP_LABEL, kindFor, isAudioFile, normalizeFiles, toCatalog, summarize, packRef };
});
