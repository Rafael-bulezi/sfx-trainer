(() => {
  'use strict';

  const CATALOG = window.SFX_CATALOG || { captions: [], animations: {}, sounds: {} };
  const INFER = window.SFX_INFER || null;
  const ADAPT = window.SFX_ADAPT || null;
  const STORAGE_KEY = 'sfx-trainer-v1';
  const THEME_KEY = 'sfx-trainer-theme';
  const SYNC_KEY = 'sfx-trainer-sync-v1';
  const SYNC_URL = 'https://sfx-trainer-sync.bulezi-watch7q.workers.dev';
  const SYNC_BATCH = 100;
  const ROUND_ANIMATIONS = 6;
  const ROUND_SOUNDS = 10;
  const SWEEP_MIN = 8;
  const BREADTH_SOUNDS = 10;
  const BREADTH_ANIMATIONS = 4;
  const DEPTH_SOUNDS = 5;
  const DEPTH_ANIMATIONS = 4;

  const FALLBACK_ANIMATIONS = [
    { id: 'word-pop', label: 'Word-by-word pop', family: 'word' },
    { id: 'typewriter', label: 'Typewriter', family: 'type' },
    { id: 'slam', label: 'Slam', family: 'line' },
    { id: 'karaoke', label: 'Karaoke sweep', family: 'word' },
    { id: 'mask-up', label: 'Mask slide-up', family: 'line' },
    { id: 'bounce', label: 'Elastic bounce', family: 'line' },
    { id: 'blur-in', label: 'Blur in', family: 'line' },
    { id: 'split-open', label: 'Split open', family: 'word' },
    { id: 'flip-down', label: 'Flip down', family: 'line' },
    { id: 'tracking-in', label: 'Tracking in', family: 'line' },
    { id: 'letter-flip', label: 'Letter flip', family: 'type' },
    { id: 'marker-swipe', label: 'Marker swipe', family: 'accent' },
    { id: 'underline-draw', label: 'Underline draw', family: 'accent' },
    { id: 'stack-drop', label: 'Stack drop', family: 'word' },
    { id: 'glitch', label: 'Glitch cut', family: 'accent' },
    { id: 'wipe-down', label: 'Wipe down', family: 'line' },
    { id: 'word-rise', label: 'Word rise', family: 'word' },
    { id: 'slide-sides', label: 'Side slide', family: 'word' },
    { id: 'letter-drop', label: 'Letter drop', family: 'type' },
    { id: 'zoom-punch', label: 'Zoom punch', family: 'line' },
    { id: 'tilt-in', label: 'Tilt in', family: 'line' },
    { id: 'shutter-wipe', label: 'Shutter wipe', family: 'line' },
    { id: 'swing-in', label: 'Swing in', family: 'line' },
    { id: 'chroma-sweep', label: 'Chroma sweep', family: 'line' },
    { id: 'text-scramble', label: 'Text scramble', family: 'type' },
    { id: 'neon-flicker', label: 'Neon flicker', family: 'line' },
    { id: 'gradient-sweep', label: 'Gradient sweep', family: 'line' },
    { id: 'elastic-pop', label: 'Elastic pop', family: 'line' },
    { id: 'shadow-drop', label: 'Hard shadow drop', family: 'line' },
    { id: 'wave-rise', label: 'Wave rise', family: 'word' },
    { id: 'marquee-scroll', label: 'Marquee scroll', family: 'line' },
    { id: 'glitch-rgb', label: 'RGB glitch', family: 'accent' },
    { id: 'counter-roll', label: 'Counter roll', family: 'type' },
    { id: 'sticker-pop', label: 'Sticker pop', family: 'word' }
  ];
  const FALLBACK_CAPTIONS = [
    'THIS CHANGED [[EVERYTHING]]',
    'WAIT FOR [[IT]]',
    'NOBODY TALKS ABOUT [[THIS]]',
    'I WAS [[WRONG]]',
    'WATCH [[THIS]] PART',
    "THAT'S THE WHOLE [[TRICK]]",
    "HERE'S THE [[FIX]]",
    '3 THINGS NOBODY [[TELLS]] YOU',
    "YOU'RE DOING IT [[BACKWARDS]]",
    'THIS TOOK [[10]] SECONDS',
    'SAVE THIS [[ONE]]',
    'THE [[LAST]] ONE IS FREE',
    'PAUSE. [[LOOK]] CLOSER.',
    'THIS IS THE [[PART]] NOBODY SHOWS',
    'ONE SETTING. [[EVERYTHING]] CHANGES.',
    'I TESTED [[30]] OF THEM',
    'THE TIMING WAS [[WRONG]]',
    "DON'T SKIP THE [[LAST]] FRAME",
    "IT'S NOT THE [[TOOL]]",
    "THREE SECONDS. [[THAT'S IT.]]",
    'YOUR AUDIO IS [[TOO LOUD]]',
    'THE FIX TAKES [[5]] MINUTES',
    'STOP DOING THIS [[EVERY]] TIME',
    'THIS IS WHY IT FEELS [[CHEAP]]'
  ];
  const FALLBACK_STYLES = [
    { id: 'caps', label: 'Heavy caps', ref: 'catalog.json#typographyStyles/caps' },
    { id: 'editorial', label: 'Editorial serif', ref: 'catalog.json#typographyStyles/editorial' },
    { id: 'mono', label: 'Monospace', ref: 'catalog.json#typographyStyles/mono' },
    { id: 'outline', label: 'Outline', ref: 'catalog.json#typographyStyles/outline' },
    { id: 'poster', label: 'Poster inverse', ref: 'catalog.json#typographyStyles/poster' },
    { id: 'condensed', label: 'Condensed caps', ref: 'catalog.json#typographyStyles/condensed' }
  ];
  const FALLBACK_SOUNDS = [
    'hf-pop.wav',
    'hf-click.wav',
    'bubble-pop.wav',
    'swoosh-quick.wav',
    'hf-whoosh.wav',
    'hf-riser.wav',
    'bell-ding.wav',
    'hf-chime.wav'
  ];

  const CONFIG = {
    flaws: [
      { id: 'too-loud',     key: 'a', label: 'too loud' },
      { id: 'too-quiet',    key: 's', label: 'too quiet' },
      { id: 'too-slow',     key: 'd', label: 'too slow' },
      { id: 'too-fast',     key: 'f', label: 'too fast' },
      { id: 'wrong-mood',   key: 'g', label: 'wrong mood' },
      { id: 'too-cartoony', key: 'h', label: 'too cartoony' },
      { id: 'too-generic',  key: 'j', label: 'too generic' },
      { id: 'too-harsh',    key: 'k', label: 'too harsh' },
      { id: 'too-long',     key: 'l', label: 'too long' },
      { id: 'distracting',  key: ';', label: 'distracting' }
    ],
    likes: [
      { id: 'right-timing',   key: 'z', label: 'right timing' },
      { id: 'matches-mood',   key: 'x', label: 'matches mood' },
      { id: 'adds-impact',    key: 'c', label: 'adds impact' },
      { id: 'clean-short',    key: 'v', label: 'clean + short' },
      { id: 'sits-under-text', key: 'b', label: 'sits under text' },
      { id: 'makes-it-pop',   key: 'q', label: 'makes text pop' },
      { id: 'right-loudness', key: 'w', label: 'right loudness' },
      { id: 'texture-fits',   key: 't', label: 'texture fits' },
      { id: 'premium-feel',   key: 'y', label: 'premium feel' },
      { id: 'rewatchable',    key: 'u', label: 'rewatchable' }
    ]
  };

  // Read the real entrance timings from the stylesheet so "fast text" is
  // measured, not guessed (the deck gate uses RULES.fastTextMaxMs).
  function cssAnimationMs() {
    const out = {};
    for (const sheet of Array.from(document.styleSheets || [])) {
      let rules;
      try { rules = sheet.cssRules; } catch (e) { continue; }
      for (const rule of Array.from(rules || [])) {
        const sel = rule.selectorText;
        if (!sel) continue;
        const name = sel.match(/\.anim-([a-z-]+)/);
        if (!name || out[name[1]]) continue;
        const decl = (rule.style && (rule.style.animationDuration || rule.style.animation)) || '';
        const hit = String(decl).match(/(\d+(?:\.\d+)?)\s*(ms|s)\b/);
        if (!hit) continue;
        const ms = parseFloat(hit[1]) * (hit[2] === 's' ? 1000 : 1);
        if (Number.isFinite(ms) && ms > 0) out[name[1]] = ms;
      }
    }
    return out;
  }

  const ANIM_MS = cssAnimationMs();

  const ANIMATIONS = Object.keys(CATALOG.animations || {}).length
    ? Object.values(CATALOG.animations).map(a => ({
        id: a.id, label: a.label, family: a.family || 'line', ref: a.ref,
        durationMs: a.durationMs == null ? (ANIM_MS[a.id] || null) : a.durationMs
      }))
    : FALLBACK_ANIMATIONS.map(a => ({ ...a, ref: 'catalog.json#animations/' + a.id, durationMs: ANIM_MS[a.id] || null }));

  const CAPTIONS = Array.isArray(CATALOG.captions) && CATALOG.captions.length
    ? CATALOG.captions.map((c, i) => ({
        id: c.id || 'cap-' + String(i + 1).padStart(2, '0'),
        raw: c.raw,
        plain: c.plain || plainCaption(c.raw),
        ref: c.ref || 'catalog.json#captions/' + (c.id || 'cap-' + String(i + 1).padStart(2, '0'))
      }))
    : FALLBACK_CAPTIONS.map((raw, i) => {
        const id = 'cap-' + String(i + 1).padStart(2, '0');
        return { id, raw, plain: plainCaption(raw), ref: 'catalog.json#captions/' + id };
      });

  let SOUNDS = Object.keys(CATALOG.sounds || {}).length ? Object.keys(CATALOG.sounds) : FALLBACK_SOUNDS.slice();
  const STYLES = Array.isArray(CATALOG.typographyStyles) && CATALOG.typographyStyles.length
    ? CATALOG.typographyStyles.map(s => ({ ...s, ref: s.ref || ('catalog.json#typographyStyles/' + s.id) }))
    : FALLBACK_STYLES.slice();

  const CAPTION_MAP = new Map(CAPTIONS.map(c => [c.raw, c]));
  const ANIM_MAP = new Map(ANIMATIONS.map(a => [a.id, a]));
  const STYLE_MAP = new Map(STYLES.map(s => [s.id, s]));
  let SOUND_MAP = new Map(SOUNDS.map(name => [name, (CATALOG.sounds && CATALOG.sounds[name]) || {}]));
  const MOTION_TYPES = Array.isArray(CATALOG.motionTypes) ? CATALOG.motionTypes : [];
  const MOTION_MAP = new Map(MOTION_TYPES.map(t => [t.id, t]));
  const OVERLAYS = Object.values(CATALOG.overlays || {}).map(o => ({ ...o, ref: 'catalog.json#overlays/' + o.id }));
  const MOTIONS = Object.values(CATALOG.motion || {}).map(m => ({ ...m, ref: 'catalog.json#motion/' + m.id }));
  const OV = window.SFX_OVERLAY || null;
  // Fader roles from pipeline/lib_sfx.py ROLE_TARGET; the mixer owns the dB.
  const HOUSE_ROLE = { transition: 'whoosh', impact: 'impact', texture: 'bed', punctuation: 'click', confirmation: 'sting' };
  const flawMap = new Map(CONFIG.flaws.map(f => [f.id, f]));
  const flawByKey = new Map(CONFIG.flaws.map(f => [f.key, f]));
  const likeMap = new Map(CONFIG.likes.map(l => [l.id, l]));
  const likeByKey = new Map(CONFIG.likes.map(l => [l.key, l]));

  const $ = (sel, root = document) => root.querySelector(sel);

  const startScreen    = $('#startScreen');
  const trainerScreen  = $('#trainerScreen');
  const reportScreen   = $('#reportScreen');
  const startBtn       = $('#startBtn');
  const newRoundBtn    = $('#newRoundBtn');
  const reportBtn      = $('#reportBtn');
  const reportCloseBtn = $('#reportCloseBtn');
  const endBtn         = $('#endBtn');
  const audioStatus    = $('#audioStatus');
  const counterEl      = $('#counter');
  const progressEl     = $('#progressEl');
  const progressBar    = $('#progressBar');
  const pairNumberEl   = $('#pairNumber');
  const pairTotalEl    = $('#pairTotal');
  const stageEl        = $('#stage');
  const cardEl         = $('#card');
  const captionEl      = $('#caption');
  const animLabel      = $('#animLabel');
  const styleLabel     = $('#styleLabel');
  const textRefEl      = $('#textRef');
  const replayBtn      = $('#replayBtn');
  const cueStrip       = $('#cueStrip');
  const dotsEl         = $('#dots');
  const hintEl         = $('#hint');
  const startXp        = $('#startXp');
  const railXp         = $('#railXp');
  const reportTags     = $('#reportTags');
  const syncStatusEl   = $('#syncStatus');
  const critic         = $('#critic');
  const criticLine     = $('#criticLine');
  const criticScore    = $('#criticScore');
  const criticSound    = $('#criticSound');
  const criticTextRef  = $('#criticTextRef');
  const criticStyleRef = $('#criticStyleRef');
  const criticAudioRef = $('#criticAudioRef');
  const criticEvidence = $('#criticEvidenceText');
  const fitsBtn        = $('#fitsBtn');
  const nfBtn          = $('#nfBtn');
  const flawsEl        = $('#flaws');
  const flawsBlock     = $('#flawsBlock');
  const likesEl        = $('#likes');
  const likesBlock     = $('#likesBlock');
  const criticScores   = $('#criticScores');
  const saveBtn        = $('#saveBtn');
  const criticBackBtn  = $('#criticBackBtn');
  const noteInput      = $('#noteInput');
  const reportDate     = $('#reportDate');
  const reportStats    = $('#reportStats');
  const typeCount      = $('#typeCount');
  const typeList       = $('#typeList');
  const verdictCount   = $('#verdictCount');
  const verdictList    = $('#verdictList');
  const algoNote       = $('#algoNote');
  const complaintList  = $('#complaintList');
  const complaintCount = $('#complaintCount');
  const likeList       = $('#likeList');
  const likeCount      = $('#likeCount');
  const fitList        = $('#fitList');
  const fitCount       = $('#fitCount');
  const modelNote      = $('#modelNote');
  const modelMeta      = $('#modelMeta');
  const byAnimEl       = $('#byAnim');
  const bySoundEl      = $('#bySound');
  const packPanel      = $('#packPanel');
  const tabAnim        = $('#tabAnim');
  const tabSound       = $('#tabSound');
  const tabPack        = $('#tabPack');
  const copyBtn        = $('#copyBtn');
  const syncBtn        = $('#syncBtn');
  const sendStateEl    = $('#sendState');
  const jsonBtn        = $('#jsonBtn');
  const againBtn       = $('#againBtn');
  const resetBtn       = $('#resetBtn');
  const mapBtn        = $('#mapBtn');
  const boardBtn      = $('#boardBtn');
  const toastEl        = $('#toast');

  const mapScreen   = $('#mapScreen');
  const mapStrip   = $('#mapStrip');
  const mapGood    = $('#mapGood');
  const mapBad     = $('#mapBad');
  const mapPreview = $('#mapPreview');
  const mapMeta    = $('#mapMeta');
  const mapSearch  = $('#mapSearch');
  const zonePool   = $('#zonePool');
  const zoneGood   = $('#zoneGood');
  const zoneBad    = $('#zoneBad');
  const graphWrap  = $('#mapGraphWrap');
  const graphSvg   = $('#graphSvg');
  const modeBoard  = $('#modeBoard');
  const modeGraph  = $('#modeGraph');
  const mapFilters = $('#mapFilters');
  const mapCloseBtn = $('#mapCloseBtn');
  const poolCount  = $('#poolCount');
  const goodCount  = $('#goodCount');
  const badCount   = $('#badCount');

  const overlayScreen   = $('#overlayScreen');
  const overlayCloseBtn = $('#overlayCloseBtn');
  const ovRail          = $('#ovRail');
  const ovFrame         = $('#ovFrame');
  const ovVideo         = $('#ovVideo');
  const ovMark          = $('#ovMark');
  const ovHits          = $('#ovHits');
  const ovCues          = $('#ovCues');
  const ovScrub         = $('#ovScrub');
  const ovClock         = $('#ovClock');
  const ovTiles         = $('#ovTiles');
  const ovTileList      = $('#ovTileList');
  const ovTileCount     = $('#ovTileCount');
  const ovKind          = $('#ovKind');
  const ovSelectBar     = $('#ovSelectBar');
  const ovSelectAll     = $('#ovSelectAll');
  const ovSelectCount   = $('#ovSelectCount');
  const ovBinSelected   = $('#ovBinSelected');
  const ovReportBtn     = $('#ovReportBtn');
  const ovSendBtn       = $('#ovSendBtn');
  const ovPlayBtn       = $('#ovPlayBtn');
  const ovHideAll       = $('#ovHideAll');
  const ovMuteAll       = $('#ovMuteAll');
  const ovVariantChips  = $('#ovVariantChips');
  const ovVariantAdd    = $('#ovVariantAdd');
  const ovVariantRemove = $('#ovVariantRemove');
  const ovWork          = $('#ovWork');
  const ovBody          = $('#ovBody');
  const ovSidebarBtn    = $('#ovSidebarBtn');
  const ovSfxBtn        = $('#ovSfxBtn');
  const ovLayoutBtn     = $('#ovLayoutBtn');
  const ovLayoutLabel   = $('#ovLayoutLabel');
  const ovSettingsBtn   = $('#ovSettingsBtn');
  const ovSettingsDialog = $('#ovSettingsDialog');
  const ovSettingsClose = $('#ovSettingsClose');
  const ovSetThemeLight = $('#ovSetThemeLight');
  const ovSetThemeDark  = $('#ovSetThemeDark');
  const ovSetLayoutSplit = $('#ovSetLayoutSplit');
  const ovSetLayoutClassic = $('#ovSetLayoutClassic');
  const ovSetSidebarChk = $('#ovSetSidebarChk');
  const ovSetSfxChk     = $('#ovSetSfxChk');
  const ovSetSnapChk    = $('#ovSetSnapChk');
  const ovSetHeightSlider = $('#ovSetHeightSlider');
  const ovSetHeightVal  = $('#ovSetHeightVal');
  const ovKeyResetBtn   = $('#ovKeyResetBtn');
  const ovKeyList       = $('#ovKeyList');
  const ovComboWrap     = $('#ovComboWrap');
  const ovComboBtn      = $('#ovComboBtn');
  const ovComboBadge    = $('#ovComboBadge');
  const ovComboMenu     = $('#ovComboMenu');
  const ovVideoLibWrap  = $('#ovVideoLibWrap');
  const ovVideosBtn     = $('#ovVideosBtn');
  const ovVideosCount   = $('#ovVideosCount');
  const ovVideosProgress = $('#ovVideosProgress');
  const ovVideosMenu    = $('#ovVideosMenu');
  const ovImportCatSeg  = $('#ovImportCatSeg');
  const ovDecodeQueue   = $('#ovDecodeQueue');
  const ovVideosList    = $('#ovVideosList');
  const ovAddVideoBtn   = $('#ovAddVideoBtn');
  const ovVideoInput    = $('#ovVideoInput');
  const ovAddBeatBtn    = $('#ovAddBeatBtn');
  const overlayBtn      = $('#overlayBtn');
  const motionBtn       = $('#motionBtn');
  const selectionBtn    = $('#selectionBtn');
  const selectionScreen = $('#selectionScreen');
  const selectionCloseBtn = $('#selectionCloseBtn');
  const selGroups       = $('#selGroups');
  const selPills        = $('#selPills');
  const selSource       = $('#selSource');
  const selSearch       = $('#selSearch');
  let selFilter         = 'all';
  let selSourceFilter   = 'all';
  let selQuery          = '';
  const selMeta         = $('#selMeta');
  const selExportBtn    = $('#selExportBtn');
  const selBatchBar     = $('#selBatchBar');
  const selBatchSelect  = $('#selBatchSelect');
  const selNewBtn       = $('#selNewBtn');
  const selAddFilesBtn  = $('#selAddFilesBtn');
  const selAddDirBtn    = $('#selAddDirBtn');
  const selDelBtn       = $('#selDelBtn');
  const selIntro        = $('#selIntro');
  const selAudioInput   = $('#selAudioInput');
  const selDirInput     = $('#selDirInput');
  const selNewDialog    = $('#selNewDialog');
  const selNewName      = $('#selNewName');
  const selNewDrop      = $('#selNewDrop');
  const selNewQueued    = $('#selNewQueued');
  const selNewFilesBtn  = $('#selNewFilesBtn');
  const selNewDirBtn    = $('#selNewDirBtn');
  const selNewCancelBtn = $('#selNewCancelBtn');
  const selNewCreateBtn = $('#selNewCreateBtn');
  let selPendingFiles   = [];
  let selDelArmed       = false;
  let selDelTimer       = 0;
  let selAudioEl        = null;
  const selUrls         = new Map();
  let selHydrated       = false;
  const stageTabOverlay = $('#stageTabOverlay');
  const stageTabMotion  = $('#stageTabMotion');
  const stageMeta       = $('#stageMeta');
  const ovInfoWrap      = $('#ovInfoWrap');
  const ovInfoBtn       = $('#ovInfoBtn');
  const ovInfoPopover   = $('#ovInfoPopover');
  const ovInfoTitle     = $('#ovInfoTitle');
  const ovRedecodeBtn   = $('#ovRedecodeBtn');
  const ovInfoGrid      = $('#ovInfoGrid');
  const ovVideoSoundWrap = $('#ovVideoSoundWrap');
  const ovVideoMuteBtn  = $('#ovVideoMuteBtn');
  const ovVideoVolSlider = $('#ovVideoVolSlider');
  const ovVideoVolVal   = $('#ovVideoVolVal');
  const overlayFromReportBtn = $('#overlayFromReportBtn');
  const overlayReport   = $('#overlayReport');
  const overlayReportCount = $('#overlayReportCount');
  const motionReport    = $('#motionReport');
  const motionReportCount = $('#motionReportCount');
  const binReport       = $('#binReport');
  const binReportCount  = $('#binReportCount');
  const binDialog       = $('#binDialog');
  const binTitle        = $('#binTitle');
  const binCats         = $('#binCats');
  const binAll          = $('#binAll');
  const binCancelBtn    = $('#binCancelBtn');
  const binConfirmBtn   = $('#binConfirmBtn');
  const criticBinBtn    = $('#criticBinBtn');
  const packBtn         = $('#packBtn');
  const packChip        = $('#packChip');
  const packChipText    = $('#packChipText');
  const packChipBtn     = $('#packChipBtn');
  const packDialog      = $('#packDialog');
  const packDrop        = $('#packDrop');
  const packFacts       = $('#packFacts');
  const packFilesBtn    = $('#packFilesBtn');
  const packFolderBtn   = $('#packFolderBtn');
  const packRemoveBtn   = $('#packRemoveBtn');
  const packHouseBtn    = $('#packHouseBtn');
  const packCloseBtn    = $('#packCloseBtn');
  const packInput       = $('#packInput');
  const packDirInput    = $('#packDirInput');
  const dropVeil        = $('#dropVeil');

  const audioMap = new Map();
  const missingAudio = new Set();

  let state = loadState();
  let sync = loadSync();
  let syncBusy = false;
  let sendBusy = false;
  let pendingScore = null;
  let criticOpen = false;
  let selectedVerdict = null;
  let selectedFlaws = new Set();
  let selectedLikes = new Set();
  let committing = false;
  let toastTimer = 0;
  let previewName = null;

  /* ---------- references ---------- */

  function plainCaption(caption) {
    return String(caption || '').replace(/\[\[|\]\]/g, '');
  }

  function captionMeta(caption) {
    return CAPTION_MAP.get(caption) || {
      id: 'unmapped',
      raw: String(caption || ''),
      plain: plainCaption(caption),
      ref: null
    };
  }

  function animationMeta(id) {
    return ANIM_MAP.get(id) || { id: String(id || 'unknown'), label: String(id || 'unknown'), family: 'line', ref: null };
  }

  function styleMeta(id) {
    return STYLE_MAP.get(id) || STYLE_MAP.get('caps') || { id: 'caps', label: 'Heavy caps', ref: 'catalog.json#typographyStyles/caps' };
  }

  // Typography verdict, measured from the ratings: no style is called good
  // on fewer than 10 ratings, and the bands are fixed here so the app, the
  // exported report and the playbook doc always agree.
  function typographyVerdict(d) {
    const n = d ? d.n : 0;
    if (!n) return { id: 'nodata', label: 'NO DATA', advice: 'Not rated yet.' };
    if (n < 10) return { id: 'thin', label: 'THIN DATA', advice: 'Only ' + n + ' ratings — keep testing.' };
    const mean = d.mean;
    if (mean >= 5) return { id: 'works', label: 'WORKS', advice: 'Use by default.' };
    if (mean >= 4) return { id: 'usable', label: 'USABLE', advice: 'Use with restraint.' };
    return { id: 'weak', label: 'WEAK', advice: 'Avoid for now.' };
  }

  function soundMeta(name) {
    const m = SOUND_MAP.get(name) || {};
    return {
      sound: name,
      path: m.path || ('assets/sfx/' + name),
      ref: m.ref || ('catalog.json#sounds/' + name),
      kind: m.kind || 'unknown',
      kindLabel: m.kindLabel || 'Uncategorised',
      role: m.role || '',
      note: m.note || '',
      premium: !!m.premium,
      duration: m.duration == null ? null : m.duration,
      origin: m.origin || '',
      license: m.license || '',
      author: m.author || ''
    };
  }

  function textRefFor(caption, animation, style) {
    const c = captionMeta(caption);
    const a = animationMeta(animation);
    const t = styleMeta(style);
    return {
      captionId: c.id,
      caption: c.raw,
      captionPlain: c.plain,
      captionRef: c.ref || ('catalog.json#captions/' + c.id),
      animationId: a.id,
      animationLabel: a.label,
      animationRef: a.ref || ('catalog.json#animations/' + a.id),
      styleId: t.id,
      styleLabel: t.label,
      styleRef: t.ref || ('catalog.json#typographyStyles/' + t.id)
    };
  }

  function audioRefFor(name) {
    const s = soundMeta(name);
    return {
      sound: s.sound,
      path: s.path,
      catalogRef: s.ref,
      kind: s.kind,
      kindLabel: s.kindLabel,
      role: s.role
    };
  }

  function ratingTextRef(r) {
    const base = (r && r.textRef && r.textRef.captionId)
      ? r.textRef
      : textRefFor(r && r.caption, r && r.animation, r && r.style);
    if (base.styleId && base.styleRef) return base;
    const t = styleMeta(r && r.style);
    return {
      ...base,
      styleId: t.id,
      styleLabel: t.label,
      styleRef: t.ref || ('catalog.json#typographyStyles/' + t.id)
    };
  }

  function ratingAudioRef(r) {
    if (r && r.audioRef && r.audioRef.path) return r.audioRef;
    return audioRefFor(r && r.sound);
  }

  function verdictOf(r) {
    if (r && (r.verdict === 'fits' || r.verdict === 'off' || r.verdict === 'not-for-text')) return r.verdict;
    if (r && r.flaw) return 'off';
    if (r && Array.isArray(r.flaws) && r.flaws.length) return 'off';
    return null;
  }

  function isNotText(r) {
    return verdictOf(r) === 'not-for-text';
  }

  function modelFitFor(caption, sound) {
    const fit = window.SFX_FIT;
    if (!fit || !fit.captions) return null;
    const d = fit.captions[plainCaption(caption)];
    if (!d || !d.ranks) return null;
    const rank = Number(d.ranks[sound]);
    if (!Number.isFinite(rank)) return null;
    const z = d.z ? Number(d.z[sound]) : NaN;
    return { rank, z: Number.isFinite(z) ? z : null };
  }

  function inferenceNow() {
    return INFER ? INFER.inferAll(SOUNDS, state.ratings, CATALOG) : null;
  }

  function xpForRating(r) {
    let xp = 10;
    if (isNotText(r)) xp += 5;
    if (r && r.note && r.note.trim()) xp += 5;
    const tags = (Array.isArray(r.flaws) ? r.flaws.length : 0) + (Array.isArray(r.likes) ? r.likes.length : 0);
    xp += Math.min(5, tags);
    return xp;
  }



  function shortSound(name) {
    return String(name || '').replace(/\.wav$/i, '');
  }

  /* ---------- state ---------- */

  function randId(prefix) {
    return prefix + Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
  }

  function freshState() {
    return {
      version: 1,
      ratings: [],
      session: null,
      completed: [],
      pack: {},
      board: { good: {}, bad: {} },
      overlay: { ratings: [], picks: {}, hiddenChips: [], muted: [], variants: [], activeVariant: null },
      motion: { ratings: [], picks: {}, hiddenChips: [], muted: [], variants: [], activeVariant: null },
      curation: {},
      bins: { text: [], overlay: [], motion: [] },
      removed: [],
      stars: [],
      adaptive: { rounds: 0, lastSounds: [], lastAnimations: [], lastSelection: null, campaign: { stage: 0 } }
    };
  }

  function normalizeHistory(s) {
    if (!s.adaptive || typeof s.adaptive !== 'object') s.adaptive = {};
    if (!Number.isFinite(s.adaptive.rounds)) s.adaptive.rounds = 0;
    if (!Array.isArray(s.adaptive.lastSounds)) s.adaptive.lastSounds = [];
    if (!Array.isArray(s.adaptive.lastAnimations)) s.adaptive.lastAnimations = [];
    if (!s.adaptive.campaign || typeof s.adaptive.campaign !== 'object') s.adaptive.campaign = { stage: 0 };
    if (!Number.isFinite(s.adaptive.campaign.stage)) s.adaptive.campaign.stage = 0;

    s.ratings.forEach(r => {
      if (!r.id) r.id = randId('r-');
      if (!STYLE_MAP.has(r.style)) r.style = 'caps';
    });

    const sessions = new Map();
    s.ratings.forEach((r, i) => {
      const key = r.sessionId || 'legacy';
      const at = Date.parse(r.at);
      const stamp = Number.isFinite(at) ? at : i;
      const entry = sessions.get(key);
      if (!entry) sessions.set(key, { first: stamp, key });
      else if (stamp < entry.first) entry.first = stamp;
    });
    const legacyOrder = Array.from(sessions.values()).sort((a, b) => a.first - b.first);
    const base = s.ratings.reduce((max, r) => Number.isFinite(Number(r.round)) ? Math.max(max, Number(r.round)) : max, 0);
    const roundFor = new Map();
    legacyOrder.forEach((entry, i) => roundFor.set(entry.key, base + i + 1));
    s.ratings.forEach(r => {
      if (!Number.isFinite(Number(r.round))) r.round = roundFor.get(r.sessionId || 'legacy');
    });

    let highest = s.adaptive.rounds;
    s.ratings.forEach(r => {
      if (Number.isFinite(Number(r.round))) highest = Math.max(highest, Number(r.round));
    });

    if (s.session && Array.isArray(s.session.deck)) {
      if (!Number.isFinite(Number(s.session.round))) s.session.round = highest + 1;
      s.session.deck.forEach(card => {
        if (!STYLE_MAP.has(card.style)) card.style = 'caps';
        if (!Number.isFinite(Number(card.round))) card.round = s.session.round;
      });
      highest = Math.max(highest, Number(s.session.round) || 0);
    }
    s.adaptive.rounds = highest;
    return s;
  }

  function loadState() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return freshState();
      const s = JSON.parse(raw);
      if (!s || s.version !== 1) return freshState();
      if (!Array.isArray(s.ratings)) s.ratings = [];
      if (!Array.isArray(s.completed)) s.completed = [];
      if (!s.pack || typeof s.pack !== 'object' || Array.isArray(s.pack)) s.pack = {};
    if (!s.board || typeof s.board !== 'object' || Array.isArray(s.board)) s.board = { good: {}, bad: {} };
    if (!s.board.good || typeof s.board.good !== 'object' || Array.isArray(s.board.good)) s.board.good = {};
    if (!s.board.bad || typeof s.board.bad !== 'object' || Array.isArray(s.board.bad)) s.board.bad = {};
    if (!s.overlay || typeof s.overlay !== 'object' || Array.isArray(s.overlay)) s.overlay = { ratings: [], picks: {}, hiddenChips: [], muted: [], variants: [], activeVariant: null };
    if (!Array.isArray(s.overlay.ratings)) s.overlay.ratings = [];
    if (!s.overlay.picks || typeof s.overlay.picks !== 'object' || Array.isArray(s.overlay.picks)) s.overlay.picks = {};
    if (!Array.isArray(s.overlay.hiddenChips)) s.overlay.hiddenChips = [];
    if (!Array.isArray(s.overlay.muted)) s.overlay.muted = [];
    if (!Array.isArray(s.overlay.variants)) s.overlay.variants = [];
    if (s.overlay.activeVariant === undefined) s.overlay.activeVariant = null;
    if (!s.motion || typeof s.motion !== 'object' || Array.isArray(s.motion)) s.motion = { ratings: [], picks: {}, hiddenChips: [], muted: [], variants: [], activeVariant: null };
    if (!Array.isArray(s.motion.ratings)) s.motion.ratings = [];
    if (!s.motion.picks || typeof s.motion.picks !== 'object' || Array.isArray(s.motion.picks)) s.motion.picks = {};
    if (!Array.isArray(s.motion.hiddenChips)) s.motion.hiddenChips = [];
    if (!Array.isArray(s.motion.muted)) s.motion.muted = [];
    if (!Array.isArray(s.motion.variants)) s.motion.variants = [];
    if (s.motion.activeVariant === undefined) s.motion.activeVariant = null;
    if (!s.curation || typeof s.curation !== 'object' || Array.isArray(s.curation)) s.curation = {};
    for (const [name, pick] of Object.entries(s.curation)) {
      if (pick === 'keep') s.curation[name] = 'class1';
      else if (pick === 'weed') s.curation[name] = 'class3';
      else if (pick !== 'class1' && pick !== 'class2' && pick !== 'class3') delete s.curation[name];
    }
    if (!s.bins || typeof s.bins !== 'object' || Array.isArray(s.bins)) s.bins = { text: [], overlay: [], motion: [] };
    ['text', 'overlay', 'motion'].forEach(k => { if (!Array.isArray(s.bins[k])) s.bins[k] = []; });
    if (!Array.isArray(s.removed)) s.removed = [];
    if (!Array.isArray(s.stars)) s.stars = [];
      s.ratings.forEach(r => {
        if (!Array.isArray(r.flaws)) r.flaws = r.flaw ? [r.flaw] : [];
        if (!Array.isArray(r.likes)) r.likes = [];
      });
      if (s.session && (!Array.isArray(s.session.deck) || typeof s.session.index !== 'number' || typeof s.session.startedAt !== 'number')) {
        s.session = null;
      }
      return normalizeHistory(s);
    } catch (e) {
      return freshState();
    }
  }

  function persist() {
    syncVariantPicks();
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(state)); }
    catch (e) { /* private mode or full storage: keep playing */ }
  }

  /* ---------- sync store ---------- */

  function freshSync() {
    return {
      version: 1,
      deviceId: randId('dev-'),
      reportId: randId('rep-'),
      manifestId: randId('man-'),
      sent: {},
      lastSyncAt: null,
      lastReportAt: null,
      lastReportRatings: null,
      lastManifestAt: null,
      reportDirty: false,
      lastError: null
    };
  }

  function loadSync() {
    try {
      const raw = localStorage.getItem(SYNC_KEY);
      if (!raw) return freshSync();
      const s = JSON.parse(raw);
      if (!s || s.version !== 1) return freshSync();
      if (!s.deviceId) s.deviceId = randId('dev-');
      if (!s.reportId) s.reportId = randId('rep-');
      if (!s.manifestId) s.manifestId = randId('man-');
      if (!s.sent || typeof s.sent !== 'object' || Array.isArray(s.sent)) s.sent = {};
      if (typeof s.reportDirty !== 'boolean') s.reportDirty = false;
      if (typeof s.lastReportRatings !== 'number') s.lastReportRatings = null;
      return s;
    } catch (e) {
      return freshSync();
    }
  }

  function persistSync() {
    try { localStorage.setItem(SYNC_KEY, JSON.stringify(sync)); }
    catch (e) { /* keep local ratings; sync retries later */ }
  }

  function pendingRatings() {
    return state.ratings.filter(r => r && r.id && !sync.sent[r.id]);
  }

  function clockLabel(iso) {
    const d = iso ? new Date(iso) : null;
    if (!d || Number.isNaN(d.getTime())) return '';
    return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  }

  function renderSyncStatus() {
    if (!syncStatusEl) return;
    const pending = pendingRatings().length;
    const sent = state.ratings.length - pending;
    syncStatusEl.classList.remove('warn', 'ok');
    if (!state.ratings.length) {
      syncStatusEl.textContent = 'SYNC READY · RATINGS ARE SAVED ON THIS DEVICE FIRST';
      return;
    }
    if (sync.lastError) {
      syncStatusEl.classList.add('warn');
      syncStatusEl.textContent = 'SYNC PAUSED · ' + pending + ' WAITING · ' + sent + ' SENT · SAVED HERE';
      return;
    }
    if (pending) {
      syncStatusEl.textContent = pending + ' WAITING TO SEND · ' + sent + ' SENT';
      return;
    }
    syncStatusEl.classList.add('ok');
    const at = clockLabel(sync.lastSyncAt);
    syncStatusEl.textContent = 'SYNCED · ' + sent + ' SENT' + (at ? ' · ' + at : '');
    renderSendState();
  }

  function renderSendState() {
    if (!sendStateEl) return;
    sendStateEl.classList.remove('warn', 'ok');
    if (sendBusy) {
      sendStateEl.textContent = 'Sending · keep this tab open';
      return;
    }
    if (sync.reportDirty) {
      sendStateEl.classList.add('warn');
      sendStateEl.textContent = 'Not sent · saved on this device · retries when online';
      return;
    }
    if (sync.lastReportAt) {
      const at = clockLabel(sync.lastReportAt);
      const n = sync.lastReportRatings || state.ratings.length;
      sendStateEl.classList.add('ok');
      sendStateEl.textContent = 'Sent ' + at + ' · ' + n + ' ' + plural(n, 'rating') + ' · ' + sync.reportId;
      return;
    }
    sendStateEl.textContent = state.ratings.length
      ? 'Sends all ' + state.ratings.length + ' ' + plural(state.ratings.length, 'rating') + ' as one report'
      : '';
  }

  function setSending(on) {
    sendBusy = !!on;
    if (syncBtn) {
      syncBtn.disabled = sendBusy;
      syncBtn.textContent = sendBusy ? 'Syncing…' : 'Sync';
    }
    renderSendState();
  }

  function syncPayloadRating(r) {
    const tref = ratingTextRef(r);
    const aref = ratingAudioRef(r);
    return {
      id: r.id,
      round: Number.isFinite(Number(r.round)) ? Number(r.round) : null,
      score: Number(r.score),
      verdict: verdictOf(r),
      animation: r.animation,
      sound: r.sound,
      caption: r.caption,
      captionId: tref.captionId,
      captionRef: tref.captionRef,
      animationRef: tref.animationRef,
      style: r.style || 'caps',
      styleRef: tref.styleRef,
      textRef: tref,
      audioRef: aref,
      flaws: flawsOf(r),
      likes: likesOf(r),
      note: r.note || '',
      modelRank: r.modelRank == null ? null : Number(r.modelRank),
      modelZ: r.modelZ == null ? null : Number(r.modelZ),
      at: r.at,
      sessionId: r.sessionId || null
    };
  }

  async function flushRatings(opts) {
    const options = opts || {};
    if (externalPackActive()) {
      if (options.announce) toast('Your pack trains on this device. Nothing was uploaded.');
      return { ok: false, local: true, pending: pendingRatings().length };
    }
    if (syncBusy) return { ok: false, pending: pendingRatings().length };
    const pending = pendingRatings();
    if (!pending.length) {
      renderSyncStatus();
      if (options.announce) toast('Everything is already sent.');
      return { ok: true, sent: 0 };
    }
    syncBusy = true;
    let sent = 0;
    try {
      for (let i = 0; i < pending.length; i += SYNC_BATCH) {
        const batch = pending.slice(i, i + SYNC_BATCH);
        const res = await fetch(SYNC_URL + '/api/ratings', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ deviceId: sync.deviceId, ratings: batch.map(syncPayloadRating) })
        });
        if (!res.ok) throw new Error('HTTP ' + res.status);
        const data = await res.json();
        if (!data || !data.ok) throw new Error((data && data.error) || 'Upload failed');
        const skipped = new Set((Array.isArray(data.skipped) ? data.skipped : []).map(x => Number(x.index)));
        const now = new Date().toISOString();
        batch.forEach((r, index) => {
          if (!skipped.has(index)) {
            sync.sent[r.id] = now;
            sent++;
          }
        });
      }
      sync.lastSyncAt = new Date().toISOString();
      sync.lastError = null;
      persistSync();
      renderSyncStatus();
      if (options.announce) toast(sent + ' ' + plural(sent, 'rating') + ' sent.');
      return { ok: true, sent };
    } catch (e) {
      sync.lastError = 'offline';
      persistSync();
      renderSyncStatus();
      if (options.announce) toast('Offline. Saved on this device and retried later.');
      return { ok: false, sent, error: String(e && e.message || e) };
    } finally {
      syncBusy = false;
    }
  }

  async function pushManifest() {
    const manifest = buildPackManifest();
    const res = await fetch(SYNC_URL + '/api/manifest', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ deviceId: sync.deviceId, manifestId: sync.manifestId, manifest })
    });
    if (!res.ok) throw new Error('HTTP ' + res.status);
    const data = await res.json();
    if (!data || !data.ok) throw new Error((data && data.error) || 'Send failed');
    sync.lastManifestAt = new Date().toISOString();
    return manifest;
  }

  async function sendReport(opts) {
    const options = opts || {};
    if (externalPackActive()) {
      if (options.announce) toast('Your pack is local. The shared evidence server only takes the house catalog.', 4200);
      return { ok: false, local: true };
    }
    const report = buildJson();
    try {
      // The compact manifest survives a full report that outgrows the size limit.
      try { await pushManifest(); } catch (e) { /* report still carries the pack */ }
      const res = await fetch(SYNC_URL + '/api/report', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ deviceId: sync.deviceId, reportId: report.reportId, report })
      });
      if (!res.ok) throw new Error('HTTP ' + res.status);
      const data = await res.json();
      if (!data || !data.ok) throw new Error((data && data.error) || 'Send failed');
      sync.lastReportAt = new Date().toISOString();
      sync.lastReportRatings = report.ratings.length;
      sync.reportDirty = false;
      sync.lastError = null;
      persistSync();
      renderSyncStatus();
      if (options.announce) toast('Report sent · ' + report.ratings.length + ' ' + plural(report.ratings.length, 'rating') + ' · saved on the server.', 4200);
      return { ok: true, id: report.reportId };
    } catch (e) {
      sync.reportDirty = true;
      sync.lastError = 'offline';
      persistSync();
      renderSyncStatus();
      if (options.announce) toast('Not sent. Report kept on this device and retried when online.', 4200);
      return { ok: false, error: String(e && e.message || e) };
    }
  }

  async function syncAll(opts) {
    const options = opts || {};
    const wantsReport = sync.reportDirty || options.forceReport;
    if (wantsReport) setSending(true);
    try {
      await flushRatings(options.forceReport ? { ...options, announce: false } : options);
      if (sync.reportDirty || options.forceReport) await sendReport(options);
    } finally {
      if (wantsReport) setSending(false);
    }
  }

  function scheduleSync() {
    if (externalPackActive()) return;
    if (!state.ratings.length && !sync.reportDirty) return;
    setTimeout(() => { syncAll({ silent: true }); }, 900);
  }

  /* ---------- theme ---------- */

  function currentTheme() {
    return document.documentElement.dataset.theme === 'dark' ? 'dark' : 'light';
  }

  function applyTheme(theme) {
    const t = theme === 'dark' ? 'dark' : 'light';
    document.documentElement.dataset.theme = t;
    try { localStorage.setItem(THEME_KEY, t); } catch (e) { /* ignore */ }
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute('content', t === 'dark' ? '#111418' : '#F4F5F7');
    document.querySelectorAll('[data-theme-toggle]').forEach(btn => {
      btn.setAttribute('aria-label', t === 'dark' ? 'Switch to light theme' : 'Switch to dark theme');
      btn.setAttribute('aria-pressed', String(t === 'dark'));
    });
    if (typeof syncOvSettingsUi === 'function') syncOvSettingsUi();
  }

  function toggleTheme() {
    applyTheme(currentTheme() === 'dark' ? 'light' : 'dark');
  }

  /* ---------- sound packs ---------- */

  const HOUSE_SOUNDS = JSON.parse(JSON.stringify(CATALOG.sounds || {}));
  window.SFX_HOUSE_SOUNDS = HOUSE_SOUNDS;
  const HOUSE_VERSION = CATALOG.version;
  const PACK_DB = 'sfx-trainer-pack';
  let ACTIVE_PACK = null;
  let packUrls = new Map();

  function externalPackActive() {
    return !!(ACTIVE_PACK && ACTIVE_PACK.entries && ACTIVE_PACK.entries.length);
  }

  function soundSrc(name) {
    const m = SOUND_MAP.get(name) || HOUSE_SOUNDS[name] || EXTRA_SOUND_MAP.get(name) || {};
    return m.src || m.path || ('assets/sfx/' + name);
  }

  const REF_PACK_DEFS = [
    { id: 'rensei-most-used', name: 'Rensei — Most Used', shortName: 'Rensei 45', manifest: 'packs/rensei-most-used.json', count: 45, sizeMB: 26.41, prefix: 'rensei-most-used/' },
    { id: 'rensei-sfx-pack', name: 'Rensei — SFX Pack', shortName: 'Rensei Pack', manifest: 'packs/rensei-sfx-pack.json', count: 2924, sizeMB: 108.0, prefix: 'rensei-pack/' }
  ];
  const REF_PACK_CACHE = new Map();
  const REF_PACK_PROMISES = new Map();
  const REF_PACK_ERRORS = new Map();
  const EXTRA_SOUND_MAP = new Map();
  if (typeof window !== 'undefined' && !window.SFX_EXTRA_SOUNDS) window.SFX_EXTRA_SOUNDS = {};
  let selRefCategory = 'all';
  let selRefLimit = 100;

  function refPackDef(packId) {
    return REF_PACK_DEFS.find(p => p.id === packId) || null;
  }

  function activeRefPackId() {
    const id = state.activeSelectionId || 'house';
    if (!id.startsWith('ref:')) return null;
    const rawId = id.slice(4);
    return refPackDef(rawId) ? rawId : null;
  }

  function refPackActive() {
    return !!activeRefPackId();
  }

  function ensureRefPackLoaded(packId) {
    const def = refPackDef(packId);
    if (!def) return Promise.resolve(null);
    if (REF_PACK_CACHE.has(packId)) return Promise.resolve(REF_PACK_CACHE.get(packId));
    if (REF_PACK_PROMISES.has(packId)) return REF_PACK_PROMISES.get(packId);
    REF_PACK_ERRORS.delete(packId);
    const p = fetch(def.manifest)
      .then(res => {
        if (!res.ok) throw new Error('HTTP ' + res.status);
        return res.json();
      })
      .then(data => {
        const sounds = (data && data.sounds && typeof data.sounds === 'object') ? data.sounds : {};
        const keys = Object.keys(sounds);
        for (const k of keys) {
          const entry = sounds[k];
          if (!entry) continue;
          EXTRA_SOUND_MAP.set(k, entry);
          if (typeof window !== 'undefined') window.SFX_EXTRA_SOUNDS[k] = entry;
        }
        const record = {
          id: packId,
          name: (data && data.name) || def.name,
          shortName: (data && data.shortName) || def.shortName,
          license: (data && data.license) || 'Reference-only',
          categories: Array.isArray(data && data.categories) ? data.categories : [],
          sounds,
          keys
        };
        REF_PACK_CACHE.set(packId, record);
        REF_PACK_PROMISES.delete(packId);
        if (typeof selectionScreen !== 'undefined' && selectionScreen && !selectionScreen.classList.contains('hidden')) renderSelection();
        if (typeof edRenderSfxLibrary === 'function') edRenderSfxLibrary();
        return record;
      })
      .catch(err => {
        REF_PACK_PROMISES.delete(packId);
        REF_PACK_ERRORS.set(packId, (err && err.message) || 'Load failed');
        if (typeof selectionScreen !== 'undefined' && selectionScreen && !selectionScreen.classList.contains('hidden')) renderSelection();
        if (typeof edRenderSfxLibrary === 'function') edRenderSfxLibrary();
        return null;
      });
    REF_PACK_PROMISES.set(packId, p);
    return p;
  }

  function customSelectionsList() {
    if (!Array.isArray(state.selections)) state.selections = [];
    return state.selections;
  }

  function activeCustomSelection() {
    const id = state.activeSelectionId || 'house';
    if (!id.startsWith('sel:')) return null;
    const rawId = id.slice(4);
    return customSelectionsList().find(s => s && s.id === rawId) || null;
  }

  function customSelectionActive() {
    return !!activeCustomSelection();
  }

  function activeCatalogBatch() {
    const id = state.activeSelectionId || 'house';
    return id.startsWith('batch:') ? id.slice(6) : null;
  }

  function curationMap() {
    const customSel = activeCustomSelection();
    if (customSel) {
      if (!customSel.picks || typeof customSel.picks !== 'object') customSel.picks = {};
      return customSel.picks;
    }
    const refId = activeRefPackId();
    if (refId) {
      if (!state.refPicks || typeof state.refPicks !== 'object') state.refPicks = {};
      if (!state.refPicks[refId] || typeof state.refPicks[refId] !== 'object') state.refPicks[refId] = {};
      return state.refPicks[refId];
    }
    if (!externalPackActive()) {
      if (!state.curation || typeof state.curation !== 'object') state.curation = {};
      return state.curation;
    }
    if (!state.packCuration || state.packCuration.packId !== ACTIVE_PACK.id) {
      state.packCuration = { packId: ACTIVE_PACK.id, picks: {} };
    }
    return state.packCuration.picks;
  }

  function switchRatingStore(toPack) {
    if (toPack) {
      state.houseRatings = Array.isArray(state.ratings) ? state.ratings : [];
      state.ratings = Array.isArray(state.packRatings) ? state.packRatings : [];
    } else {
      state.packRatings = Array.isArray(state.ratings) ? state.ratings : [];
      state.ratings = Array.isArray(state.houseRatings) ? state.houseRatings : [];
    }
    state.session = null;
    persist();
  }

  function enterLibrary(key) {
    if (state.library === key) return;
    switchRatingStore(key !== 'house');
    state.library = key;
    persist();
  }

  function applySoundCatalog(sounds) {
    CATALOG.sounds = sounds;
    SOUNDS = Object.keys(sounds);
    SOUND_MAP = new Map(SOUNDS.map(name => [name, sounds[name] || {}]));
    stopAudio();
    audioMap.clear();
    missingAudio.clear();
    initAudio();
  }

  function applyPack(pack, blobs) {
    for (const url of packUrls.values()) URL.revokeObjectURL(url);
    packUrls = new Map();
    for (const entry of pack.entries) {
      const blob = blobs && blobs.get(entry.name);
      if (blob) packUrls.set(entry.name, URL.createObjectURL(blob));
    }
    ACTIVE_PACK = pack;
    enterLibrary(pack.id);
    applySoundCatalog(SFX_PACK.toCatalog(pack, name => packUrls.get(name) || ''));
    curationMap();
    persist();
    setPackUi();
    renderSelection();
    renderPackPanel();
    if (typeof edRenderSfxLibrary === 'function') edRenderSfxLibrary();
    if (window.SFX_TIMELINE && window.SFX_TIMELINE.refreshPackAudio) window.SFX_TIMELINE.refreshPackAudio();
    if (!trainerScreen.classList.contains('hidden')) showStart();
  }

  function applyHousePack() {
    for (const url of packUrls.values()) URL.revokeObjectURL(url);
    packUrls = new Map();
    ACTIVE_PACK = null;
    enterLibrary('house');
    applySoundCatalog(HOUSE_SOUNDS);
    setPackUi();
    renderSelection();
    renderPackPanel();
    if (typeof edRenderSfxLibrary === 'function') edRenderSfxLibrary();
    if (window.SFX_TIMELINE && window.SFX_TIMELINE.refreshPackAudio) window.SFX_TIMELINE.refreshPackAudio();
    if (!trainerScreen.classList.contains('hidden')) showStart();
  }

  function setPackUi() {
    const on = externalPackActive();
    if (packBtn) packBtn.classList.toggle('is-on', on);
    if (!packChip || !packChipText) return;
    packChip.classList.toggle('hidden', !on);
    if (!on) return;
    const sum = SFX_PACK.summarize(ACTIVE_PACK);
    packChipText.innerHTML = '<b>' + esc(ACTIVE_PACK.name) + '</b> · ' + sum.count + ' ' +
      (sum.count === 1 ? 'sound' : 'sounds') + ' · local only';
  }

  function renderPackPanel() {
    if (!packFacts) return;
    const on = externalPackActive();
    if (packRemoveBtn) packRemoveBtn.classList.toggle('hidden', !on);
    if (packHouseBtn) packHouseBtn.classList.toggle('hidden', !on);
    if (!on) {
      packFacts.textContent = 'No pack loaded. You are on the house catalog: ' + SOUNDS.length + ' sounds.';
      return;
    }
    const sum = SFX_PACK.summarize(ACTIVE_PACK);
    const groups = Object.entries(sum.groups)
      .sort((a, b) => b[1] - a[1])
      .map(([g, n]) => (SFX_PACK.GROUP_LABEL[g] || g) + ' ' + n)
      .join(' · ');
    packFacts.innerHTML = '<b>' + esc(ACTIVE_PACK.name) + '</b> · ' + sum.count + ' sounds' +
      (sum.seconds ? ' · ' + Math.round(sum.seconds) + 's total' : '') +
      (groups ? '<br>' + esc(groups) : '') +
      (sum.skipped ? '<br>' + sum.skipped + ' file' + (sum.skipped === 1 ? '' : 's') + ' skipped' +
        (sum.capped ? ' (60 file cap)' : '') : '') +
      '<br>Grading and picks stay in this browser. The shared evidence server only takes the house catalog.';
  }

  function trapDialogFocus(dialogEl, e) {
    if (!dialogEl || dialogEl.classList.contains('hidden') || e.key !== 'Tab') return false;
    const focusables = Array.from(dialogEl.querySelectorAll('button:not(:disabled), input:not(:disabled), select:not(:disabled), textarea:not(:disabled), a[href], [tabindex]:not([tabindex="-1"])'))
      .filter(el => el.offsetParent !== null);
    if (!focusables.length) return false;
    const first = focusables[0];
    const last = focusables[focusables.length - 1];
    if (e.shiftKey && (document.activeElement === first || !dialogEl.contains(document.activeElement))) {
      e.preventDefault();
      last.focus();
      return true;
    }
    if (!e.shiftKey && (document.activeElement === last || !dialogEl.contains(document.activeElement))) {
      e.preventDefault();
      first.focus();
      return true;
    }
    return false;
  }

  let packLastFocus = null;
  function openPackDialog() {
    if (!packDialog) return;
    packLastFocus = document.activeElement;
    renderPackPanel();
    packDialog.classList.remove('hidden');
    if (packCloseBtn) packCloseBtn.focus({ preventScroll: true });
  }

  function closePackDialog() {
    if (!packDialog || packDialog.classList.contains('hidden')) return;
    packDialog.classList.add('hidden');
    if (packLastFocus && typeof packLastFocus.focus === 'function') {
      try { packLastFocus.focus({ preventScroll: true }); } catch (_) {}
    }
    packLastFocus = null;
  }

  function readDuration(blob) {
    return new Promise(resolve => {
      if (!blob || (!window.AudioContext && !window.webkitAudioContext)) { resolve(null); return; }
      let ctx = null;
      let settled = false;
      const done = (val) => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        if (ctx) { try { ctx.close(); } catch (e) { /* ignore */ } }
        resolve(val);
      };
      const timer = setTimeout(() => done(null), 5000);
      try {
        ctx = new (window.AudioContext || window.webkitAudioContext)();
        blob.arrayBuffer().then(buffer => ctx.decodeAudioData(buffer))
          .then(decoded => done(Math.round(decoded.duration * 1000) / 1000))
          .catch(() => done(null));
      } catch (e) {
        done(null);
      }
    });
  }

  function packDb() {
    return new Promise((resolve, reject) => {
      const req = indexedDB.open(PACK_DB, 1);
      req.onupgradeneeded = () => {
        if (!req.result.objectStoreNames.contains('packs')) req.result.createObjectStore('packs');
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
  }

  async function saveSavedPack(pack, blobs) {
    const rows = pack.entries
      .map(entry => ({ name: entry.name, blob: blobs.get(entry.name) }))
      .filter(row => row.blob);
    const db = await packDb();
    try {
      await new Promise((resolve, reject) => {
        const tx = db.transaction('packs', 'readwrite');
        tx.objectStore('packs').put({ pack, rows }, 'active');
        tx.oncomplete = resolve;
        tx.onerror = () => reject(tx.error);
      });
    } finally {
      db.close();
    }
  }

  async function removeSavedPack() {
    try {
      const db = await packDb();
      await new Promise((resolve, reject) => {
        const tx = db.transaction('packs', 'readwrite');
        tx.objectStore('packs').delete('active');
        tx.oncomplete = resolve;
        tx.onerror = () => reject(tx.error);
      });
      db.close();
    } catch (e) { /* nothing saved */ }
  }

  async function restoreSavedPack() {
    try {
      const db = await packDb();
      const saved = await new Promise((resolve, reject) => {
        const tx = db.transaction('packs', 'readonly');
        const req = tx.objectStore('packs').get('active');
        req.onsuccess = () => resolve(req.result || null);
        req.onerror = () => reject(req.error);
      });
      db.close();
      if (!saved || !saved.pack || !Array.isArray(saved.pack.entries) || !saved.pack.entries.length) return;
      const blobs = new Map((saved.rows || []).map(row => [row.name, row.blob]));
      applyPack(saved.pack, blobs);
    } catch (e) { /* no IndexedDB: the pack lasts this session only */ }
  }

  async function importPackFiles(list) {
    const files = Array.from(list || []).filter(file => file && file.name && SFX_PACK.isAudioFile(file.name));
    if (!files.length) {
      toast('No audio files in that selection.', 3200);
      return;
    }
    const rawPack = SFX_PACK.normalizeFiles(files, { name: 'Your pack' });
    if (!rawPack) {
      toast('No audio files in that selection.', 3200);
      return;
    }
    const validEntries = [];
    const badNames = [];
    for (const entry of rawPack.entries) {
      entry.duration = await readDuration(entry.file);
      if (entry.duration != null && Number.isFinite(entry.duration) && entry.duration > 0) {
        validEntries.push(entry);
      } else {
        badNames.push(entry.name);
      }
    }
    if (!validEntries.length) {
      toast('Could not decode any audio file' + (badNames.length ? ' (' + badNames.slice(0, 3).join(', ') + ')' : '') + '. Check file formats.', 5200);
      return;
    }
    const pack = Object.assign({}, rawPack, { entries: validEntries });
    const blobs = new Map(validEntries.filter(entry => entry.file).map(entry => [entry.name, entry.file]));
    try { await saveSavedPack(pack, blobs); } catch (e) { /* private mode */ }
    applyPack(pack, blobs);
    closePackDialog();
    const sum = SFX_PACK.summarize(pack);
    const totalSkipped = (sum.skipped || 0) + badNames.length;
    if (badNames.length) {
      toast('Pack loaded · ' + sum.count + ' valid · ' + badNames.length + ' corrupt skipped (' + badNames.slice(0, 2).join(', ') + ').', 5200);
      return;
    }
    toast('Pack loaded · ' + sum.count + ' sounds' + (totalSkipped ? ' · ' + totalSkipped + ' skipped' : '') +
      ' · grading stays on this device.', 4200);
  }

  /* ---------- audio ---------- */

  function initAudio() {
    for (const name of SOUNDS) {
      registerAudioEntry(name);
    }
  }

  function registerAudioEntry(name) {
    const extra = EXTRA_SOUND_MAP.get(name);
    const m = SOUND_MAP.get(name) || HOUSE_SOUNDS[name] || extra || {};
    const isRef = !!extra && !SOUND_MAP.has(name) && !HOUSE_SOUNDS[name];
    const a = new Audio(m.src || soundSrc(name));
    a.preload = 'auto';
    a.volume = 0.7;
    a.addEventListener('error', () => {
      if (!isRef) {
        missingAudio.add(name);
        syncAudioStatus();
      } else if (typeof toast === 'function') {
        toast('Could not decode audio: ' + (m.label || name), 2400);
      }
    });
    a.addEventListener('canplaythrough', () => {
      if (missingAudio.has(name)) {
        missingAudio.delete(name);
        syncAudioStatus();
      }
    });
    a.addEventListener('ended', () => {
      if (typeof edPlayingPreviewSound !== 'undefined' && edPlayingPreviewSound === name) {
        edPlayingPreviewSound = null;
        if (typeof edRenderSfxLibrary === 'function') edRenderSfxLibrary();
      }
    });
    audioMap.set(name, a);
    try { a.load(); } catch (e) { /* ignore */ }
    return a;
  }

  function syncAudioStatus() {
    if (!audioStatus) return;
    if (missingAudio.size) {
      audioStatus.textContent = 'AUDIO MISSING';
      audioStatus.classList.add('warn');
      audioStatus.title = Array.from(missingAudio).join(', ');
    } else {
      audioStatus.textContent = 'AUDIO READY';
      audioStatus.classList.remove('warn');
      audioStatus.title = 'All sound files are loaded.';
    }
  }

  function stopAudio() {
    for (const a of audioMap.values()) {
      a.pause();
      try { a.currentTime = 0; } catch (e) { /* ignore */ }
    }
  }

  function playCurrent() {
    const s = state.session;
    if (!s) return;
    const card = s.deck[s.index];
    if (!card) return;
    for (const [name, a] of audioMap) {
      if (name !== card.sound) a.pause();
    }
    const a = audioMap.get(card.sound);
    if (!a) {
      hintEl.textContent = 'AUDIO NOT REGISTERED · TAP REPLAY';
      hintEl.classList.add('warn');
      return;
    }
    hintEl.classList.remove('warn');
    playAudio(a, card.sound, () => {
      hintEl.textContent = 'TAP REPLAY TO HEAR AUDIO';
      hintEl.classList.add('warn');
    });
  }

  /* ---------- deck ---------- */

  function shuffle(arr) {
    for (let i = arr.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [arr[i], arr[j]] = [arr[j], arr[i]];
    }
    return arr;
  }

  function clapPrior() {
    const fit = window.SFX_FIT;
    const prior = {};
    if (!fit || !fit.captions) return prior;
    const sums = new Map();
    for (const caption of Object.values(fit.captions)) {
      if (!caption || !caption.z) continue;
      for (const [sound, raw] of Object.entries(caption.z)) {
        const z = Number(raw);
        if (!Number.isFinite(z)) continue;
        const entry = sums.get(sound) || { sum: 0, n: 0 };
        entry.sum += z;
        entry.n++;
        sums.set(sound, entry);
      }
    }
    for (const [sound, entry] of sums) {
      if (!entry.n) continue;
      const mean = entry.sum / entry.n;
      prior[sound] = Math.max(0, Math.min(1, (mean + 0.3) / 0.6));
    }
    return prior;
  }

  function fallbackDeck(pool) {
    const round = (state.adaptive.rounds || 0) + 1;
    const sounds = shuffle(pool.slice()).slice(0, Math.min(ROUND_SOUNDS, pool.length));
    const animations = shuffle(ANIMATIONS.slice()).slice(0, Math.min(ROUND_ANIMATIONS, ANIMATIONS.length));
    const deck = [];
    for (let row = 0; row < sounds.length; row++) {
      for (let column = 0; column < animations.length; column++) {
        deck.push({
          animation: animations[column].id,
          sound: sounds[(row + column) % sounds.length],
          caption: CAPTIONS[(row * animations.length + column) % CAPTIONS.length].raw,
          style: (STYLES[column % STYLES.length] || { id: 'caps' }).id,
          round
        });
      }
    }
    state.adaptive.rounds = round;
    state.adaptive.lastSounds = sounds.slice();
    state.adaptive.lastAnimations = animations.map(a => a.id);
    return deck;
  }

  function weededSet() {
    const curation = state.curation || {};
    return new Set(Object.keys(curation).filter(n => curation[n] === 'class3' || curation[n] === 'weed'));
  }

  function pendingSweep(inf) {
    if (!inf) return [];
    const textBin = binSet('text');
    const weeded = weededSet();
    return inf.deckPool.filter(n => inf.bySound[n].evidence.n === 0 && !textBin.has(n) && !weeded.has(n));
  }

  function deckPlan(inf) {
    const textBin = binSet('text');
    const weeded = weededSet();
    const poolSize = inf
      ? inf.deckPool.filter(s => !textBin.has(s) && !weeded.has(s)).length
      : SOUNDS.length - textBin.size - weeded.size;
    const pending = pendingSweep(inf);
    const campaign = (state.adaptive && state.adaptive.campaign) || { stage: 0 };
    if (ADAPT && inf && pending.length >= SWEEP_MIN) {
      return { kind: 'sweep', sounds: pending.length, animations: ANIMATIONS.length, cards: pending.length };
    }
    if (ADAPT && campaign.stage === 1) {
      const n = Math.min(BREADTH_SOUNDS, poolSize);
      return { kind: 'breadth', sounds: n, animations: BREADTH_ANIMATIONS, cards: n * BREADTH_ANIMATIONS };
    }
    if (ADAPT && campaign.stage === 2) {
      const n = Math.min(DEPTH_SOUNDS, poolSize);
      return { kind: 'depth', sounds: n, animations: DEPTH_ANIMATIONS, cards: n * DEPTH_ANIMATIONS };
    }
    const n = Math.min(ROUND_SOUNDS, poolSize);
    const a = Math.min(ROUND_ANIMATIONS, ANIMATIONS.length);
    return { kind: 'round', sounds: n, animations: a, cards: n * a };
  }

  function makeDeck() {
    const inf = inferenceNow();
    const textBin = binSet('text');
    const weeded = weededSet();
    const usable = SOUNDS.filter(s => !textBin.has(s) && !weeded.has(s));
    const pool = (inf ? inf.deckPool.slice()
      : usable.filter(s => !SFX_INFER.isBlockedForText((CATALOG.sounds || {})[s])))
      .filter(s => !textBin.has(s) && !weeded.has(s));
    if (!ADAPT) return fallbackDeck(pool);

    const plan = deckPlan(inf);
    let built;
    if (plan.kind === 'sweep') {
      built = ADAPT.buildSweepDeck({
        sounds: pendingSweep(inf),
        animations: ANIMATIONS,
        captions: CAPTIONS,
        styles: STYLES,
        ratings: state.ratings,
        memory: state.adaptive
      });
      if (built) state.adaptive.campaign.stage = 1;
    } else {
      const rules = {};
      if (plan.kind === 'breadth') {
        rules.roundSounds = BREADTH_SOUNDS;
        rules.roundAnimations = BREADTH_ANIMATIONS;
        state.adaptive.campaign.stage = 2;
      } else if (plan.kind === 'depth') {
        rules.roundSounds = DEPTH_SOUNDS;
        rules.roundAnimations = DEPTH_ANIMATIONS;
        state.adaptive.campaign.stage = 0;
      }
      built = ADAPT.buildDeck({
        sounds: usable,
        soundMeta: CATALOG.sounds || {},
        deckPool: pool,
        animations: ANIMATIONS,
        captions: CAPTIONS,
        styles: STYLES,
        ratings: state.ratings,
        memory: state.adaptive,
        prior: clapPrior(),
        rules
      });
    }
    if (!built) return fallbackDeck(pool);
    const meta = built.meta;
    state.adaptive.rounds = meta.round;
    state.adaptive.lastSounds = meta.sounds.slice();
    state.adaptive.lastAnimations = meta.animations.slice();
    state.adaptive.lastSelection = {
      round: meta.round,
      sweep: !!meta.sweep,
      sounds: meta.sounds.slice(),
      animations: meta.animations.slice(),
      families: meta.families,
      explore: meta.explore,
      exploit: meta.exploit,
      fill: meta.fill,
      retired: meta.retired.slice(),
      benched: meta.benched.slice(),
      skippedRecent: meta.skippedRecent
    };
    return built.deck;
  }

  function newSession() {
    const deck = makeDeck();
    return {
      id: randId('s-'),
      deck,
      index: 0,
      startedAt: Date.now(),
      ended: false,
      round: state.adaptive.rounds,
      selection: state.adaptive.lastSelection
    };
  }

  /* ---------- start screen ---------- */




  function updateStartMeta() {
    const plan = deckPlan(inferenceNow());
    newRoundBtn.textContent = 'Start a new ' + (plan.kind === 'sweep' ? 'sweep' : 'round');
  }

  let capIdx = 0;
  function captionStore() {
    if (!state.captionStage || typeof state.captionStage !== 'object') {
      state.captionStage = { animId: (ANIMATIONS[0] && ANIMATIONS[0].id) || 'word-pop', styleId: (STYLES[0] && STYLES[0].id) || 'caps', picks: {} };
    }
    if (!state.captionStage.picks || typeof state.captionStage.picks !== 'object') state.captionStage.picks = {};
    return state.captionStage;
  }
  let capAnimId = captionStore().animId || (ANIMATIONS[0] && ANIMATIONS[0].id) || 'word-pop';
  let capStyleId = captionStore().styleId || (STYLES[0] && STYLES[0].id) || 'caps';
  const CAP_OFFSET = 0.15;

  function measureCaptionEndSec() {
    const anim = animationMeta(capAnimId);
    let maxMs = anim.durationMs || 420;
    if (captionEl && typeof captionEl.getAnimations === 'function') {
      captionEl.getAnimations({ subtree: true }).forEach(a => {
        const tm = a.effect && a.effect.getTiming ? a.effect.getTiming() : null;
        if (tm && Number.isFinite(tm.delay) && Number.isFinite(tm.duration)) {
          maxMs = Math.max(maxMs, tm.delay + tm.duration);
        }
      });
    }
    return Number((CAP_OFFSET + maxMs / 1000).toFixed(2));
  }

  function syncCaptionAnimationToTime(tSec, isPlaying) {
    if (!captionEl || typeof captionEl.getAnimations !== 'function') return;
    const anims = captionEl.getAnimations({ subtree: true });
    if (!anims.length) return;
    const localMs = tSec != null ? Math.max(0, (tSec - CAP_OFFSET) * 1000) : null;
    anims.forEach(a => {
      if (localMs != null) {
        try { a.currentTime = localMs; } catch (_) {}
      }
      if (isPlaying) {
        try { a.play(); } catch (_) {}
      } else {
        try { a.pause(); } catch (_) {}
      }
    });
  }

  function renderCaptionStage() {
    const cap = CAPTIONS[capIdx % Math.max(1, CAPTIONS.length)] || { id: 'cap-01', raw: 'THIS CHANGED [[EVERYTHING]]', plain: 'THIS CHANGED EVERYTHING' };
    const anim = animationMeta(capAnimId);
    const st = STYLES.find(s => s.id === capStyleId) || STYLES[0] || { id: 'caps', label: 'Heavy caps' };
    const cs = captionStore();
    cs.animId = capAnimId;
    cs.styleId = capStyleId;
    if (animLabel) animLabel.textContent = anim.label;
    if (styleLabel) styleLabel.textContent = st.label;
    const tref = textRefFor(cap.raw, anim.id, st.id);
    if (textRefEl) textRefEl.innerHTML = '<b>TEXT</b> ' + esc(tref.captionId) + ' · ' + esc(anim.id) + ' · ' + esc(tref.styleId);
    renderCaption({ caption: cap.raw, animation: anim.id, style: st.id });
    const endSec = measureCaptionEndSec();
    const durBadge = document.getElementById('capDurBadge');
    if (durBadge) durBadge.textContent = (endSec - CAP_OFFSET).toFixed(2) + 's · max ' + (endSec + 0.5).toFixed(2) + 's';
    syncCaptionAnimationToTime(0, false);
    renderCaptionTiles();
    syncCaptionTimeline(endSec);
  }

  function renderCaptionTiles() {
    const listEl = document.getElementById('capTileList');
    const countEl = document.getElementById('capTileCount');
    if (!listEl) return;
    const binned = binSet('text');
    const anim = animationMeta(capAnimId);
    const wantedKinds = anim.family === 'impact' ? ['impact', 'transition', 'punctuation']
      : (anim.family === 'type' ? ['punctuation', 'confirmation'] : ['punctuation', 'transition', 'confirmation']);
    const candidates = SOUNDS.filter(n => !binned.has(n)).sort((a, b) => {
      const ka = (CATALOG.sounds[a] && CATALOG.sounds[a].kind) || '';
      const kb = (CATALOG.sounds[b] && CATALOG.sounds[b].kind) || '';
      const ia = wantedKinds.indexOf(ka);
      const ib = wantedKinds.indexOf(kb);
      const ra = ia < 0 ? 99 : ia;
      const rb = ib < 0 ? 99 : ib;
      if (ra !== rb) return ra - rb;
      return (isStarred(b) ? 1 : 0) - (isStarred(a) ? 1 : 0) || a.localeCompare(b);
    }).slice(0, 18);
    if (countEl) countEl.textContent = candidates.length + ' FIT';
    const curPick = captionStore().picks[capAnimId] || '';
    listEl.innerHTML = candidates.map(name => {
      const s = CATALOG.sounds[name] || {};
      const starred = isStarred(name);
      const assigned = curPick === name;
      return '<div class="ov-tile' + (assigned ? ' assigned' : '') + '" data-cap-sound="' + esc(name) + '">' +
        '<button type="button" class="ov-tile-play" data-cap-play="' + esc(name) + '" aria-label="Play ' + esc(shortSound(name)) + '"><svg viewBox="0 0 24 24"><path d="M8 5v14l11-7z"/></svg></button>' +
        '<div class="ov-tile-body" role="button" tabindex="0" data-cap-bind="' + esc(name) + '">' +
          '<span class="ov-tile-name">' + esc(shortSound(name)) + '</span>' +
          '<span class="ov-tile-kind"><span class="ov-tile-kind-txt">' + esc(s.kindLabel || KIND_LABEL[s.kind] || '') + (assigned ? ' · on' : '') + '</span><span class="ov-tile-dur">' + Number(s.duration || 0).toFixed(2) + 's</span></span>' +
        '</div>' +
        '<button type="button" class="ov-star' + (starred ? ' on' : '') + '" data-cap-star="' + esc(name) + '" aria-pressed="' + String(starred) + '" aria-label="' + (starred ? 'Unstar ' : 'Star ') + esc(shortSound(name)) + '" title="' + (starred ? 'Strong candidate' : 'Mark as strong candidate') + '"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3.5l2.7 5.5 6 .9-4.3 4.2 1 6-5.4-2.8-5.4 2.8 1-6L3.3 9.9l6-.9z"/></svg></button>' +
        '<button type="button" class="ov-bin" data-cap-bin="' + esc(name) + '" aria-label="Bin ' + esc(shortSound(name)) + '" title="Bin this sound"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 7h16M9 7V5h6v2M6 7l1 13h10l1-13M10 11v5M14 11v5"/></svg></button>' +
      '</div>';
    }).join('');
  }

  function syncCaptionTimeline(measuredEndSec) {
    if (!window.SFX_TIMELINE || !window.SFX_TIMELINE.syncStageCues) return;
    const anim = animationMeta(capAnimId);
    const animEnd = Number.isFinite(measuredEndSec) ? measuredEndSec : measureCaptionEndSec();
    const trackerMax = Number(Math.max(1.0, animEnd + 0.5).toFixed(2));
    const picks = {};
    const curSound = captionStore().picks[capAnimId];
    if (curSound) picks['cap-anim'] = curSound;
    window.SFX_TIMELINE.syncStageCues({
      stageKey: 'caption:' + capAnimId,
      variantId: capStyleId,
      durationSec: trackerMax,
      fps: 30,
      events: [{ id: 'cap-anim', t: CAP_OFFSET, settle: animEnd, label: anim.label, motionType: 'type-rise' }],
      picks,
      mutedIds: new Set()
    });
  }

  function sendReferenceDirect(sourceLabel) {
    syncAll({ announce: false, forceReport: true });
    const text = JSON.stringify(buildReferenceLibraryPayload(), null, 2);
    const done = () => toast('Sent ' + sourceLabel + ' SFX reference to pipeline.');
    if (navigator.clipboard && window.isSecureContext) {
      navigator.clipboard.writeText(text).then(done).catch(() => done());
    } else {
      done();
    }
  }

  function openTextMode() {
    showTrainer();
  }

  // Lazy-load CLAP fit-scores.js (156 KB) only when trainer opens
  let fitScoresPromise = null;
  function ensureFitScores() {
    if (window.SFX_FIT) return Promise.resolve(window.SFX_FIT);
    if (fitScoresPromise) return fitScoresPromise;
    fitScoresPromise = new Promise((resolve) => {
      const sc = document.createElement('script');
      sc.src = 'fit-scores.js?v=20261027b';
      sc.async = true;
      sc.onload = () => resolve(window.SFX_FIT || null);
      sc.onerror = () => { fitScoresPromise = null; resolve(null); };
      document.head.appendChild(sc);
    });
    return fitScoresPromise;
  }
  function showStart() {
    stopAudio();
    stopOverlayPlayback();
    if (typeof stopEditorPlayback === 'function') stopEditorPlayback();
    if (editorScreen) editorScreen.classList.add('hidden');
    if (window.SFX_TIMELINE && window.SFX_TIMELINE.pause) window.SFX_TIMELINE.pause({ fromVideo: true });
    if (typeof syncCaptionAnimationToTime === 'function') syncCaptionAnimationToTime(0, false);
    startScreen.classList.remove('hidden');
    trainerScreen.classList.add('hidden');
    reportScreen.classList.add('hidden');
    mapScreen.classList.add('hidden');
    overlayScreen.classList.add('hidden');
    selectionScreen.classList.add('hidden');
    newRoundBtn.classList.add('hidden');
    reportBtn.classList.add('hidden');
    const comboCount = boardPairs().length;
    mapBtn.classList.toggle('hidden', !comboCount);
    updateStartMeta();
    startScreen.scrollTop = 0;
  }

  function showTrainer() {
    ensureFitScores();
    stopOverlayPlayback();
    if (typeof stopEditorPlayback === 'function') stopEditorPlayback();
    if (editorScreen) editorScreen.classList.add('hidden');
    startScreen.classList.add('hidden');
    reportScreen.classList.add('hidden');
    mapScreen.classList.add('hidden');
    overlayScreen.classList.add('hidden');
    selectionScreen.classList.add('hidden');
    trainerScreen.classList.remove('hidden');
    trainerScreen.classList.remove('critiquing');
    const animSel = document.getElementById('capAnimSel');
    const styleSel = document.getElementById('capStyleSel');
    if (animSel && !animSel.options.length) {
      animSel.innerHTML = ANIMATIONS.map(a => '<option value="' + esc(a.id) + '">' + esc(a.label) + '</option>').join('');
      animSel.value = capAnimId;
    }
    if (styleSel && !styleSel.options.length) {
      styleSel.innerHTML = STYLES.map(s => '<option value="' + esc(s.id) + '">' + esc(s.label) + '</option>').join('');
      styleSel.value = capStyleId;
    }
    const tl = document.getElementById('sfxTimeline');
    const capSlot = document.getElementById('capTimelineSlot');
    if (typeof edSuspendPipelineChrome === 'function') edSuspendPipelineChrome();
    if (tl && capSlot && tl.parentNode !== capSlot) {
      capSlot.appendChild(tl);
    }
    renderCaptionStage();
  }

  function showReport() {
    stopAudio();
    stopOverlayPlayback();
    if (typeof stopEditorPlayback === 'function') stopEditorPlayback();
    if (editorScreen) editorScreen.classList.add('hidden');
    startScreen.classList.add('hidden');
    trainerScreen.classList.add('hidden');
    mapScreen.classList.add('hidden');
    overlayScreen.classList.add('hidden');
    selectionScreen.classList.add('hidden');
    reportScreen.classList.remove('hidden');
    reportDirty = false;
    renderReport();
    renderStageReports();
    renderSyncStatus();
    reportScreen.scrollTop = 0;
    reportScreen.focus({ preventScroll: true });
  }

  function beginSession() {
    state.session = newSession();
    persist();
    showTrainer();
    renderCard();
  }


  /* ---------- trainer ---------- */

  function currentCard() {
    const s = state.session;
    return s ? s.deck[s.index] : null;
  }

  function renderCard() {
    const s = state.session;
    if (!s) return;
    const card = s.deck[s.index];
    if (!card) { finishSession(); return; }

    pendingScore = null;
    selectedVerdict = null;
    selectedFlaws.clear();
    selectedLikes.clear();
    committing = false;
    noteInput.value = '';
    closeCritic(true);

    const anim = animationMeta(card.animation);
    const tref = textRefFor(card.caption, card.animation, card.style);
    animLabel.textContent = anim.label;
    if (styleLabel) styleLabel.textContent = tref.styleLabel;
    textRefEl.innerHTML = '<b>TEXT</b> ' + esc(tref.captionId) + ' · ' + esc(anim.id) + ' · ' + esc(tref.styleId);
    textRefEl.title = tref.captionPlain + ' — ' + tref.captionRef + ' · ' + tref.animationRef + ' · ' + tref.styleRef;
    renderDots();
    renderCueStrip();
    updateCounter();
    updateProgress();
    hintEl.textContent = defaultHint();
    hintEl.classList.remove('warn');
    syncAudioStatus();

    renderCaption(card);

    cardEl.classList.remove('leaving', 'entering');
    void cardEl.offsetWidth;
    cardEl.classList.add('entering');
    setTimeout(() => cardEl.classList.remove('entering'), 170);

    playCurrent();
    trainerScreen.focus({ preventScroll: true });
  }

  function defaultHint() {
    if (window.matchMedia && window.matchMedia('(pointer: coarse)').matches) {
      return 'TAP A DOT · TAP CAPTION TO REPLAY';
    }
    return '1–0 SCORE · SPACE REPLAY';
  }

  function updateCounter() {
    const s = state.session;
    if (!s) return;
    const shown = Math.min(s.index + 1, s.deck.length);
    counterEl.textContent = shown + ' / ' + s.deck.length;
    pairNumberEl.textContent = String(shown);
    pairTotalEl.textContent = String(s.deck.length);
  }

  function updateProgress() {
    const s = state.session;
    const pct = s ? Math.min(100, (s.index / s.deck.length) * 100) : 0;
    progressBar.style.width = pct + '%';
    if (progressEl) progressEl.setAttribute('aria-valuenow', String(Math.round(pct)));
  }

  function tokenize(raw) {
    const parts = String(raw).split(/(\[\[.*?\]\])/g).filter(Boolean);
    const words = [];
    for (const part of parts) {
      if (part.startsWith('[[') && part.endsWith(']]')) {
        const text = part.slice(2, -2).trim();
        if (text) words.push({ text, em: true });
      } else {
        part.trim().split(/\s+/).filter(Boolean).forEach(t => words.push({ text: t, em: false }));
      }
    }
    return words;
  }

  function renderCaption(card) {
    renderCaptionInto(captionEl, card);
  }

  const SCRAMBLE_GLYPHS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789#%&@*+';
  let scrambleTimer = null;

  function scrambleInto(el) {
    const chars = Array.from(el.querySelectorAll('.ch'));
    if (!chars.length) return;
    let resolved = 0;
    scrambleTimer = setInterval(() => {
      for (let i = resolved; i < chars.length; i++) {
        chars[i].textContent = SCRAMBLE_GLYPHS[(Math.random() * SCRAMBLE_GLYPHS.length) | 0];
      }
      if (resolved < chars.length) {
        chars[resolved].textContent = chars[resolved].dataset.ch || chars[resolved].textContent;
        resolved++;
      }
      if (resolved >= chars.length) {
        clearInterval(scrambleTimer);
        scrambleTimer = null;
      }
    }, 34);
  }

  function renderCaptionInto(el, card) {
    if (scrambleTimer) { clearInterval(scrambleTimer); scrambleTimer = null; }
    const words = tokenize(card.caption);
    const style = styleMeta(card.style);
    el.className = 'caption anim-' + card.animation + ' type-' + style.id;
    let html = '<div class="line">';

    if (card.animation === 'typewriter' || card.animation === 'letter-flip' || card.animation === 'letter-drop' ||
        card.animation === 'text-scramble' || card.animation === 'counter-roll') {
      const step = card.animation === 'typewriter' ? 28
        : card.animation === 'letter-flip' ? 22
        : card.animation === 'letter-drop' ? 24
        : card.animation === 'text-scramble' ? 34 : 26;
      let ci = 0;
      for (const w of words) {
        html += '<span class="tword">';
        for (const ch of Array.from(w.text)) {
          const delay = ci * step;
          const keep = card.animation === 'text-scramble' ? ' data-ch="' + esc(ch) + '"' : '';
          html += '<span class="ch' + (w.em ? ' em' : '') + '"' + keep + ' style="animation-delay:' + delay + 'ms">' + esc(ch) + '</span>';
          ci++;
        }
        html += '</span> ';
      }
      if (card.animation === 'typewriter') {
        html += '<span class="caret" aria-hidden="true" style="animation-delay:' + (ci * step + 80) + 'ms"></span>';
      }
    } else if (card.animation === 'word-pop' || card.animation === 'karaoke' ||
               card.animation === 'split-open' || card.animation === 'stack-drop' ||
               card.animation === 'word-rise' || card.animation === 'slide-sides' ||
               card.animation === 'wave-rise' || card.animation === 'sticker-pop' ||
               card.animation === 'glitch-rgb') {
      const step = card.animation === 'karaoke' ? 30
        : card.animation === 'slide-sides' ? 36
        : card.animation === 'word-rise' ? 44
        : card.animation === 'wave-rise' ? 70
        : card.animation === 'sticker-pop' ? 55
        : card.animation === 'glitch-rgb' ? 48 : 40;
      words.forEach((w, i) => {
        const inner = w.em ? '<span class="em">' + esc(w.text) + '</span>' : esc(w.text);
        html += '<span class="word" style="animation-delay:' + (i * step) + 'ms">' + inner + '</span> ';
      });
    } else {
      html += words.map(w => w.em ? '<span class="em">' + esc(w.text) + '</span>' : esc(w.text)).join(' ');
    }

    html += '</div>';
    el.innerHTML = html;
    if (card.animation === 'text-scramble') scrambleInto(el);
    triggerCaptionInto(el);
  }

  function triggerCaption() {
    triggerCaptionInto(captionEl);
  }

  function triggerCaptionInto(el) {
    el.classList.remove('run');
    void el.offsetWidth;
    el.classList.add('run');
  }

  function renderDots() {
    dotsEl.querySelectorAll('.dot').forEach(btn => {
      const selected = pendingScore !== null && Number(btn.dataset.score) === pendingScore;
      btn.classList.toggle('selected', selected);
      btn.setAttribute('aria-pressed', String(selected));
    });
  }

  function renderCueStrip() {
    const session = state.session;
    const last = session
      ? state.ratings.filter(r => r.sessionId === session.id).slice(-12)
      : [];
    cueStrip.innerHTML = '';
    last.forEach(r => {
      const d = document.createElement('div');
      const score = Math.max(1, Math.min(10, Number(r.score) || 1));
      d.className = 'tick' + (score >= 7 ? ' hot' : score <= 3 ? ' cold' : '');
      d.style.height = (4 + ((score - 1) / 9) * 12) + 'px';
      d.title = score + '/10';
      cueStrip.appendChild(d);
    });
    const newest = cueStrip.lastElementChild;
    if (newest) newest.style.animation = 'tickPop 160ms ease-out';
  }

  function replayCard() {
    if (!trainerScreen.classList.contains('hidden')) {
      triggerCaption();
      if (window.SFX_TIMELINE && window.SFX_TIMELINE.seek && window.SFX_TIMELINE.play) {
        window.SFX_TIMELINE.seek(0);
        window.SFX_TIMELINE.play();
      } else {
        syncCaptionAnimationToTime(0, true);
      }
      return;
    }
    if (committing) return;
    triggerCaption();
    playCurrent();
  }

  function dotFor(score) {
    return dotsEl.querySelector('.dot[data-score="' + score + '"]');
  }

  function pickScore(score, dotEl) {
    if (criticOpen || committing) return;
    pendingScore = score;
    renderDots();
    openCritic(score, dotEl || dotFor(score));
  }

  /* ---------- critic ---------- */

  function buildDots() {
    for (let n = 1; n <= 10; n++) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'dot';
      btn.dataset.score = String(n);
      btn.textContent = String(n);
      btn.setAttribute('aria-label', 'Rate ' + n + ' out of 10');
      btn.setAttribute('aria-pressed', 'false');
      btn.addEventListener('click', () => pickScore(n, btn));
      dotsEl.appendChild(btn);
    }
  }

  function buildFlaws() {
    CONFIG.flaws.forEach((f, i) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'flaw';
      btn.dataset.flaw = f.id;
      btn.style.animationDelay = (i * 12) + 'ms';
      btn.setAttribute('aria-pressed', 'false');
      btn.innerHTML = '<span class="key">' + esc(f.key === ';' ? ';' : f.key.toUpperCase()) + '</span><span>' + esc(f.label) + '</span>';
      btn.addEventListener('click', () => onFlawClick(f.id));
      flawsEl.appendChild(btn);
    });
  }

  function buildLikes() {
    CONFIG.likes.forEach((l, i) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'flaw';
      btn.dataset.like = l.id;
      btn.style.animationDelay = (i * 12) + 'ms';
      btn.setAttribute('aria-pressed', 'false');
      btn.innerHTML = '<span class="key">' + esc(l.key.toUpperCase()) + '</span><span>' + esc(l.label) + '</span>';
      btn.addEventListener('click', () => onLikeClick(l.id));
      likesEl.appendChild(btn);
    });
  }

  function buildCriticScores() {
    for (let n = 1; n <= 10; n++) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'cdot';
      btn.dataset.score = String(n);
      btn.textContent = String(n);
      btn.setAttribute('aria-label', 'Change score to ' + n);
      btn.setAttribute('aria-pressed', 'false');
      btn.addEventListener('click', () => setScore(n));
      criticScores.appendChild(btn);
    }
  }

  function historyLine(name) {
    const rs = state.ratings.filter(r => r.sound === name);
    const inf = inferenceNow();
    const item = inf ? inf.bySound[name] : null;
    const snd = soundMeta(name);
    const kind = '<b>' + esc(snd.kindLabel) + '</b>' + (snd.role ? ' · ' + esc(snd.role) : '');
    if (!rs.length) {
      return 'First rating for this sound. Category: ' + kind + '. One tap alone will not park it.';
    }
    const scores = rs.map(r => Number(r.score)).filter(n => Number.isFinite(n));
    const mean = scores.length ? scores.reduce((a, b) => a + b, 0) / scores.length : null;
    const fits = rs.filter(r => verdictOf(r) === 'fits').length;
    const not = rs.filter(isNotText).length;
    const low = scores.filter(n => n <= (INFER ? INFER.RULES.notTextScoreMax : 3)).length;
    const bits = ['<b>' + rs.length + ' previous rating' + (rs.length === 1 ? '' : 's') + '</b>'];
    if (mean != null) bits.push('mean ' + mean.toFixed(1) + '/10');
    if (fits) bits.push(fits + ' fit');
    if (not) bits.push(not + ' not-for-text');
    if (low) bits.push(low + ' at ' + (INFER ? INFER.RULES.notTextScoreMax : 3) + ' or below');
    let line = bits.join(' · ') + '.';
    if (item) {
      line += ' Status: <b>' + esc(item.label) + '</b>.';
      if (item.status === 'watch') line += ' Watch is a caution, not a ban.';
      if (item.status === 'parked') line += ' Parked sounds normally leave the deck.';
    }
    return line;
  }

  function openCritic(score, dotEl) {
    const card = currentCard();
    if (!card) return;

    selectedVerdict = null;
    selectedFlaws.clear();
    selectedLikes.clear();
    noteInput.value = '';
    pendingScore = score;

    const tref = textRefFor(card.caption, card.animation, card.style);
    const aref = audioRefFor(card.sound);
    const style = styleMeta(card.style);
    criticSound.textContent = card.sound;
    criticTextRef.innerHTML = '<b>TEXT</b> ' + esc(tref.captionId) + ' · ' + esc(tref.captionPlain) + ' · ' + esc(tref.animationId);
    criticTextRef.title = tref.captionRef + ' · ' + tref.animationRef;
    criticStyleRef.innerHTML = '<b>TYPE</b> ' + esc(style.label) + ' · ' + esc(style.id);
    criticStyleRef.title = tref.styleRef + (style.note ? ' · ' + style.note : '');
    criticAudioRef.innerHTML = '<b>AUDIO</b> ' + esc(aref.path);
    criticAudioRef.title = aref.catalogRef + ' · ' + aref.kindLabel + (aref.role ? ' · ' + aref.role : '');
    criticEvidence.innerHTML = historyLine(card.sound);
    criticOpen = true;
    trainerScreen.classList.add('critiquing');
    critic.setAttribute('aria-hidden', 'false');
    renderCriticState();
    renderDots();

    const vw = document.documentElement.clientWidth;
    const rect = dotEl ? dotEl.getBoundingClientRect() : null;
    const x = rect ? Math.min(Math.max(rect.left + rect.width / 2, 0), vw) : vw / 2;

    criticLine.style.transition = 'none';
    criticLine.style.left = x + 'px';
    criticLine.style.right = (vw - x) + 'px';
    void criticLine.offsetWidth;
    criticLine.style.transition = '';

    requestAnimationFrame(() => {
      critic.classList.add('open');
      criticLine.style.left = '0px';
      criticLine.style.right = '0px';
      critic.focus({ preventScroll: true });
    });
  }

  function closeCritic(immediate) {
    if (criticOpen && !immediate) trainerScreen.focus({ preventScroll: true });
    criticOpen = false;
    selectedVerdict = null;
    selectedFlaws.clear();
    selectedLikes.clear();
    pendingScore = null;
    noteInput.value = '';
    critic.classList.remove('open');
    critic.setAttribute('aria-hidden', 'true');
    trainerScreen.classList.remove('critiquing');
    renderCriticState();
    renderDots();
  }

  function renderCriticState() {
    const score = pendingScore;
    criticScore.textContent = (score == null ? '—' : score) + ' / 10';
    criticScores.querySelectorAll('.cdot').forEach(btn => {
      const on = score != null && Number(btn.dataset.score) === score;
      btn.classList.toggle('selected', on);
      btn.setAttribute('aria-pressed', String(on));
    });
    flawsEl.querySelectorAll('.flaw').forEach(btn => {
      const on = selectedFlaws.has(btn.dataset.flaw);
      btn.classList.toggle('selected', on);
      btn.setAttribute('aria-pressed', String(on));
    });
    likesEl.querySelectorAll('.flaw').forEach(btn => {
      const on = selectedLikes.has(btn.dataset.like);
      btn.classList.toggle('selected', on);
      btn.setAttribute('aria-pressed', String(on));
    });
    const fits = selectedVerdict === 'fits';
    const not = selectedVerdict === 'not-for-text';
    fitsBtn.classList.toggle('selected', fits);
    fitsBtn.setAttribute('aria-pressed', String(fits));
    nfBtn.classList.toggle('selected', not);
    nfBtn.setAttribute('aria-pressed', String(not));
    const showLikes = score != null && score >= 7;
    const showFlaws = score != null && (score <= 6 || score >= 8);
    likesBlock.classList.toggle('hidden', !showLikes);
    flawsBlock.classList.toggle('hidden', !showFlaws);
  }

  function setScore(score) {
    if (!criticOpen || committing) return;
    pendingScore = score;
    if (score <= 6) selectedLikes.clear();
    if (score === 7) selectedFlaws.clear();
    renderDots();
    renderCriticState();
  }

  function onFlawClick(id) {
    if (!criticOpen || committing) return;
    if (!flawMap.has(id)) return;
    if (selectedFlaws.has(id)) selectedFlaws.delete(id);
    else selectedFlaws.add(id);
    renderCriticState();
  }

  function onLikeClick(id) {
    if (!criticOpen || committing) return;
    if (!likeMap.has(id)) return;
    if (pendingScore == null || pendingScore < 7) return;
    if (selectedLikes.has(id)) selectedLikes.delete(id);
    else selectedLikes.add(id);
    renderCriticState();
  }

  function onFitsClick() {
    if (!criticOpen || committing) return;
    selectedVerdict = selectedVerdict === 'fits' ? null : 'fits';
    renderCriticState();
  }

  function onNotTextClick() {
    if (!criticOpen || committing) return;
    selectedVerdict = selectedVerdict === 'not-for-text' ? null : 'not-for-text';
    renderCriticState();
  }

  function saveRating() {
    if (!criticOpen || pendingScore === null || committing) return;
    const s = state.session;
    if (!s) return;
    const card = s.deck[s.index];
    if (!card) return;

    committing = true;
    const score = pendingScore;
    const flaws = Array.from(selectedFlaws).filter(id => flawMap.has(id));
    const likes = (score >= 7 ? Array.from(selectedLikes).filter(id => likeMap.has(id)) : []);
    const verdict = selectedVerdict || (score >= 7 ? 'fits' : (flaws.length ? 'off' : null));
    const note = noteInput.value.trim().slice(0, 180);
    const m = modelFitFor(card.caption, card.sound);
    const tref = textRefFor(card.caption, card.animation, card.style);
    const aref = audioRefFor(card.sound);
    const style = styleMeta(card.style);
    const rating = {
      id: randId('r-'),
      round: Number.isFinite(Number(card.round)) ? Number(card.round)
        : (Number.isFinite(Number(s.round)) ? Number(s.round) : (state.adaptive.rounds || 1)),
      style: style.id,
      animation: card.animation,
      sound: card.sound,
      caption: card.caption,
      captionId: tref.captionId,
      captionRef: tref.captionRef,
      animationRef: tref.animationRef,
      textRef: tref,
      audioRef: aref,
      score,
      verdict,
      flaw: flaws[0] || null,
      flaws,
      likes,
      note,
      modelRank: m ? m.rank : null,
      modelZ: m ? m.z : null,
      at: new Date().toISOString(),
      sessionId: s.id
    };

    const infBefore = inferenceNow();
    state.ratings.push(rating);
    const infAfter = inferenceNow();
    s.index++;
    persist();
    setTimeout(() => { flushRatings({ silent: true }); }, 400);
    renderCueStrip();
    updateProgress();

    const gained = xpForRating(rating);
    const before = infBefore ? infBefore.bySound[card.sound] : null;
    const after = infAfter ? infAfter.bySound[card.sound] : null;
    let suffix = '';
    if (after && after.status === 'parked' && (!before || before.status !== 'parked')) {
      suffix = ' · ' + shortSound(card.sound) + ' parked for text';
    } else if (verdict === 'not-for-text' && after && after.status === 'contextual') {
      suffix = ' · both ways: an earlier fit blocks parking';
    } else if (verdict === 'not-for-text' && after && after.status === 'watch') {
      suffix = ' · ' + after.evidence.notForText + ' of ' + INFER.RULES.notTextTapsToPark + ' taps to park ' + shortSound(card.sound);
    } else if (after && after.categoryWatch && (!before || !before.categoryWatch)) {
      suffix = ' · ' + (after.kindLabel || 'category') + ' on watch';
    }
    toast('+' + gained + ' XP' + suffix);

    const finished = s.index >= s.deck.length;
    setTimeout(() => {
      committing = false;
      closeCritic(true);
      if (finished) finishSession();
      else renderCard();
    }, 160);
  }

  function undoLastRating() {
    const s = state.session;
    if (!s || s.ended || s.index <= 0) return;
    const last = state.ratings[state.ratings.length - 1];
    if (!last || last.sessionId !== s.id) return;
    state.ratings.pop();
    s.index--;
    persist();
    renderCard();
    toast('Rating undone.');
  }

  function finishSession() {
    const s = state.session;
    if (!s || s.ended) return;
    s.ended = true;
    s.endedAt = Date.now();
    const seconds = Math.max(1, Math.round((s.endedAt - (Number(s.startedAt) || s.endedAt)) / 1000));
    state.completed.push({ id: s.id, seconds, round: s.round });
    persist();
    sync.reportDirty = true;
    persistSync();
    stopAudio();
    closeCritic(true);
    showReport();
    setTimeout(() => { syncAll({ silent: true }); }, 700);
  }

  /* ---------- report summary ---------- */

  function flawsOf(r) {
    const ids = Array.isArray(r && r.flaws) ? r.flaws : (r && r.flaw ? [r.flaw] : []);
    return ids.filter(id => flawMap.has(id));
  }

  function likesOf(r) {
    return Array.isArray(r && r.likes) ? r.likes.filter(id => likeMap.has(id)) : [];
  }

  function getSummary() {
    const ratings = Array.isArray(state.ratings) ? state.ratings : [];
    const inf = inferenceNow();
    const totalSeconds = (state.completed || []).reduce((sum, c) => sum + (Number(c.seconds) || 0), 0);

    const complaintCounts = {};
    CONFIG.flaws.forEach(f => { complaintCounts[f.id] = 0; });
    ratings.forEach(r => flawsOf(r).forEach(id => { complaintCounts[id]++; }));
    const order = new Map(CONFIG.flaws.map((f, i) => [f.id, i]));
    const complaints = CONFIG.flaws
      .map(f => ({ ...f, count: complaintCounts[f.id] || 0 }))
      .filter(f => f.count > 0)
      .sort((a, b) => b.count - a.count || order.get(a.id) - order.get(b.id));

    const likeCounts = {};
    CONFIG.likes.forEach(l => { likeCounts[l.id] = 0; });
    ratings.forEach(r => likesOf(r).forEach(id => { likeCounts[id]++; }));
    const likeOrder = new Map(CONFIG.likes.map((l, i) => [l.id, i]));
    const likes = CONFIG.likes
      .map(l => ({ ...l, count: likeCounts[l.id] || 0 }))
      .filter(l => l.count > 0)
      .sort((a, b) => b.count - a.count || likeOrder.get(a.id) - likeOrder.get(b.id));

    const totalRatings = ratings.length;
    const mean = totalRatings ? ratings.reduce((sum, r) => sum + (Number(r.score) || 0), 0) / totalRatings : null;
    const noteCount = ratings.filter(r => r.note && r.note.trim()).length;
    const fitsTotal = ratings.filter(r => verdictOf(r) === 'fits').length;
    const offTotal = ratings.filter(r => verdictOf(r) === 'off').length;
    const notForTextTotal = ratings.filter(isNotText).length;
    const tagTotal = ratings.reduce((sum, r) => sum + flawsOf(r).length + likesOf(r).length, 0);

    const withModel = ratings.filter(r => r.modelRank != null && Number.isFinite(Number(r.modelRank)));
    const fitsModel = withModel.filter(r => verdictOf(r) === 'fits');
    const offModel = withModel.filter(r => verdictOf(r) === 'off');
    const avgRank = list => list.length ? list.reduce((sum, r) => sum + Number(r.modelRank), 0) / list.length : null;
    const top3Rate = list => list.length ? list.filter(r => Number(r.modelRank) <= 3).length / list.length : null;
    const model = {
      n: withModel.length,
      fitsN: fitsModel.length,
      fitsAvgRank: avgRank(fitsModel),
      fitsTop3: top3Rate(fitsModel),
      offN: offModel.length,
      offAvgRank: avgRank(offModel),
      offTop3: top3Rate(offModel)
    };

    const byAnimation = {};
    for (const a of ANIMATIONS) {
      const list = ratings.filter(r => r.animation === a.id);
      const sounds = new Map();
      for (const r of list) {
        if (!sounds.has(r.sound)) {
          sounds.set(r.sound, { sound: r.sound, scores: [], flaws: {}, likes: {}, clean: 0, fits: 0, notForText: 0, notes: [] });
        }
        const sd = sounds.get(r.sound);
        sd.scores.push(Number(r.score) || 0);
        const rf = flawsOf(r);
        rf.forEach(id => { sd.flaws[id] = (sd.flaws[id] || 0) + 1; });
        if (!rf.length) sd.clean++;
        likesOf(r).forEach(id => { sd.likes[id] = (sd.likes[id] || 0) + 1; });
        if (verdictOf(r) === 'fits') sd.fits++;
        if (isNotText(r)) sd.notForText++;
        if (r.note && r.note.trim()) sd.notes.push(r.note.trim());
      }
      const soundList = Array.from(sounds.values()).map(sd => {
        const n = sd.scores.length;
        const m = n ? sd.scores.reduce((x, y) => x + y, 0) / n : 0;
        return { ...sd, n, mean: m, path: soundMeta(sd.sound).path, ref: soundMeta(sd.sound).ref };
      }).sort((x, y) => y.mean - x.mean || y.fits - x.fits || y.n - x.n || x.sound.localeCompare(y.sound));

      byAnimation[a.id] = {
        id: a.id,
        label: a.label,
        ref: a.ref,
        n: list.length,
        fits: list.filter(r => verdictOf(r) === 'fits').length,
        notForText: list.filter(isNotText).length,
        mean: list.length ? list.reduce((sum, r) => sum + (Number(r.score) || 0), 0) / list.length : null,
        sounds: soundList,
        notes: list.filter(r => r.note && r.note.trim()).map(r => {
          const tref = ratingTextRef(r);
          return {
            note: r.note.trim(),
            sound: r.sound,
            caption: r.caption,
            captionId: tref.captionId,
            captionRef: tref.captionRef,
            audioPath: ratingAudioRef(r).path,
            verdict: verdictOf(r),
            flaws: flawsOf(r),
            likes: likesOf(r)
          };
        })
      };
    }

    const bySound = {};
    for (const sound of SOUNDS) {
      const list = ratings.filter(r => r.sound === sound);
      const perAnim = new Map();
      const flaws = {};
      const likes = {};
      let clean = 0;
      for (const r of list) {
        if (!perAnim.has(r.animation)) perAnim.set(r.animation, []);
        perAnim.get(r.animation).push(Number(r.score) || 0);
        const rf = flawsOf(r);
        rf.forEach(id => { flaws[id] = (flaws[id] || 0) + 1; });
        if (!rf.length) clean++;
        likesOf(r).forEach(id => { likes[id] = (likes[id] || 0) + 1; });
      }
      let best = null;
      for (const [id, scores] of perAnim) {
        const m = scores.reduce((x, y) => x + y, 0) / scores.length;
        const f = list.filter(r => r.animation === id && verdictOf(r) === 'fits').length;
        if (!best || f > best.fits || (f === best.fits && (m > best.mean || (m === best.mean && scores.length > best.n)))) {
          best = { id, mean: m, n: scores.length, fits: f };
        }
      }
      const n = list.length;
      const verdict = inf ? inf.bySound[sound] : null;
      const snd = soundMeta(sound);
      bySound[sound] = {
        sound,
        path: snd.path,
        ref: snd.ref,
        kind: snd.kind,
        kindLabel: snd.kindLabel,
        role: snd.role,
        status: verdict ? verdict.status : 'unrated',
        statusLabel: verdict ? verdict.label : 'UNRATED',
        reasons: verdict ? verdict.reasons : [],
        n,
        fits: list.filter(r => verdictOf(r) === 'fits').length,
        notForText: list.filter(isNotText).length,
        mean: n ? list.reduce((sum, r) => sum + (Number(r.score) || 0), 0) / n : null,
        best,
        flaws,
        likes,
        clean
      };
    }

    const byStyle = {};
    for (const st of STYLES) {
      const list = ratings.filter(r => (r.style || 'caps') === st.id);
      const sounds = new Map();
      for (const r of list) {
        if (!sounds.has(r.sound)) sounds.set(r.sound, { sound: r.sound, scores: [], fits: 0 });
        const entry = sounds.get(r.sound);
        entry.scores.push(Number(r.score) || 0);
        if (verdictOf(r) === 'fits') entry.fits++;
      }
      const entry = {
        id: st.id,
        label: st.label,
        ref: st.ref || ('catalog.json#typographyStyles/' + st.id),
        note: st.note || '',
        n: list.length,
        fits: list.filter(r => verdictOf(r) === 'fits').length,
        notForText: list.filter(isNotText).length,
        mean: list.length ? list.reduce((sum, r) => sum + (Number(r.score) || 0), 0) / list.length : null,
        sounds: Array.from(sounds.values()).map(entry => ({
          sound: entry.sound,
          n: entry.scores.length,
          mean: entry.scores.reduce((a, b) => a + b, 0) / entry.scores.length,
          fits: entry.fits
        })).sort((a, b) => b.mean - a.mean || b.fits - a.fits || a.sound.localeCompare(b.sound)).slice(0, 5)
      };
      entry.verdict = typographyVerdict(entry);
      byStyle[st.id] = entry;
    }

    const fitPairs = [];
    for (const a of ANIMATIONS) {
      for (const sd of byAnimation[a.id].sounds) {
        if (sd.fits > 0) {
          const fitsList = ratings
            .filter(r => r.animation === a.id && r.sound === sd.sound && verdictOf(r) === 'fits')
            .sort((x, y) => String(y.at).localeCompare(String(x.at)));
          const sample = fitsList[0] || null;
          fitPairs.push({
            animationId: a.id,
            animation: a.label,
            animationRef: a.ref,
            sound: sd.sound,
            path: sd.path,
            ref: sd.ref,
            fits: sd.fits,
            n: sd.n,
            mean: sd.mean,
            captionId: sample ? ratingTextRef(sample).captionId : null,
            captionPlain: sample ? ratingTextRef(sample).captionPlain : null,
            captionRef: sample ? ratingTextRef(sample).captionRef : null,
            textRef: sample ? ratingTextRef(sample) : null,
            audioRef: sample ? ratingAudioRef(sample) : null
          });
        }
      }
    }
    fitPairs.sort((x, y) => y.fits - x.fits || y.mean - x.mean || x.sound.localeCompare(y.sound));

    return {
      ratings, totalSeconds, complaints, likes, totalRatings, mean, noteCount, tagTotal,
      fitsTotal, offTotal, notForTextTotal, model, fitPairs, byAnimation, bySound, byStyle,
      inference: inf
    };
  }


  function statusTag(status, label) {
    const cls = {
      parked: 'status-tag park',
      watch: 'status-tag watch',
      contextual: 'status-tag both',
      fit: 'status-tag ready',
      mixed: 'status-tag',
      unrated: 'status-tag'
    }[status] || 'status-tag';
    return '<span class="' + cls + '">' + esc(label || '') + '</span>';
  }

  function algoNoteHtml(inf) {
    if (!INFER) return 'Inference engine not loaded. Ratings are still recorded with text and audio references.';
    const r = INFER.RULES;
    const bits = [
      '<b>How a park is earned:</b> no fits, plus either ' + r.notTextTapsToPark + ' NOT FOR TEXT taps on ' + r.notTextParkMinCaptions + ' different captions, or 1 tap and ' + r.lowParkMinScores + ' scores at ' + r.notTextScoreMax + ' or below across ' + r.lowParkMinCaptions + ' captions and ' + r.lowParkMinAnimations + ' animations.',
      'Category peers and CLAP acoustic neighbours (cos ≥ ' + r.acousticKinMinCos.toFixed(2) + ') can only raise WATCH.',
      'A fit blocks a park. At least ' + r.minActiveSounds + ' sounds stay in the deck, even if more are parked.'
    ];
    if (inf && inf.counts.parked) {
      bits.push('<b>' + inf.counts.parked + ' parked</b> · ' + inf.counts.watch + ' on watch · ' + inf.counts.fit + ' text-ready.');
    }
    return bits.join(' ');
  }


  function renderReport() {
    const date = new Date();
    if (reportDate) reportDate.textContent = date.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' }).toUpperCase();
    renderReferenceBridge();
  }


  function rankRow(sd, idx) {
    const bar = Math.max(0, Math.min(100, sd.mean * 10));
    return '<div class="rank-row ' + (idx < 3 ? 'top' : '') + '">' +
      '<div class="rank">' + String(idx + 1).padStart(2, '0') + '</div>' +
      '<div class="rank-main"><span class="sound-name">' + esc(sd.sound) + '</span><span class="sound-path">' + esc(sd.path) + '</span><div class="flaw-tags">' + flawTags(sd) + '</div></div>' +
      '<div class="score-cell"><b>' + sd.mean.toFixed(1) + '</b><span class="den">/10</span><span class="n">n=' + sd.n + '</span></div>' +
      '<div class="bar"><i style="width:' + bar + '%"></i></div>' +
    '</div>';
  }

  function flawTags(sd) {
    const fitTag = sd.fits ? '<span class="fit-tag">fits ' + sd.fits + '</span>' : '';
    const notTag = sd.notForText ? '<span class="not-text-tag">not for text ' + sd.notForText + '</span>' : '';
    if (!sd.n) return fitTag;
    const entries = Object.entries(sd.flaws).sort((a, b) => b[1] - a[1]);
    const likes = Object.entries(sd.likes || {}).sort((a, b) => b[1] - a[1]);
    const flawPart = entries.length
      ? entries.slice(0, 3).map(([id, count]) =>
          '<span class="flaw-tag">' + esc(flawMap.get(id) ? flawMap.get(id).label : id) + ' ' + count + '</span>'
        ).join('')
      : '<span class="flaw-tag">no flaw tagged ' + sd.clean + '</span>';
    const likePart = likes.slice(0, 2).map(([id, count]) =>
      '<span class="like-tag">' + esc(likeMap.get(id) ? likeMap.get(id).label : id) + ' ' + count + '</span>'
    ).join('');
    return fitTag + notTag + flawPart + likePart;
  }

  function avoidRow(sd) {
    const entries = Object.entries(sd.flaws).sort((a, b) => b[1] - a[1]);
    const flaws = entries.length
      ? entries.map(([id, count]) => esc(flawMap.get(id) ? flawMap.get(id).label : id) + ' ' + count).join(' · ')
      : 'no flaw tagged ' + sd.clean;
    return '<div class="avoid-row">' +
      '<span class="avoid-tag">LOWEST</span>' +
      '<span class="sound-name">' + esc(sd.sound) + '</span>' +
      '<span class="avoid-meta">' + sd.mean.toFixed(1) + '/10 · n=' + sd.n + '</span>' +
      '<span class="avoid-meta">' + flaws + '</span>' +
    '</div>';
  }


  function packScoreOf(name) {
    const p = state.pack && state.pack[name];
    const n = p ? Number(p.score) : NaN;
    return Number.isFinite(n) && n >= 1 && n <= 10 ? n : null;
  }

  function packDecision(score) {
    if (score == null) return { id: 'unrated', label: 'UNRATED', rank: 3 };
    if (score >= 7) return { id: 'keep', label: 'KEEP', rank: 0 };
    if (score >= 4) return { id: 'maybe', label: 'MAYBE', rank: 1 };
    return { id: 'cut', label: 'CUT', rank: 2 };
  }

  function setPackScore(name, score) {
    if (!SOUND_MAP.has(name)) return;
    if (packScoreOf(name) === score) delete state.pack[name];
    else state.pack[name] = { score, at: new Date().toISOString() };
    persist();
    renderPack();
  }

  function packCounts() {
    const counts = { keep: 0, maybe: 0, cut: 0, unrated: 0 };
    for (const name of SOUNDS) counts[packDecision(packScoreOf(name)).id]++;
    return counts;
  }

  function packDots(name, score) {
    let html = '';
    for (let n = 1; n <= 10; n++) {
      html += '<button type="button" class="pdot' + (score === n ? ' selected' : '') + '" data-pack-score="' + n +
        '" aria-label="Pack score ' + n + ' for ' + esc(name) + '" aria-pressed="' + String(score === n) + '">' + n + '</button>';
    }
    return html;
  }

  const TEXT_ROLE_LABELS = { core: 'TEXT OK', fast: 'FAST TEXT ONLY', never: 'NOT FOR TEXT' };
  const TEXT_KIT_SIZE = 7;

  function textRoleOf(name) {
    return ADAPT ? ADAPT.textRoleOf(name, (CATALOG.sounds || {})[name]) : 'core';
  }

  // The text kit is derived, never hand-picked: text-eligible sounds scored
  // KEEP (7+), best score first, premium candidates winning ties.
  function textKit() {
    return SOUNDS
      .filter(name => textRoleOf(name) !== 'never')
      .map(name => ({ name, score: packScoreOf(name), premium: soundMeta(name).premium }))
      .filter(r => r.score != null && r.score >= 7)
      .sort((a, b) =>
        b.score - a.score ||
        Number(b.premium) - Number(a.premium) ||
        a.name.localeCompare(b.name)
      )
      .slice(0, TEXT_KIT_SIZE);
  }

  function textKitStrip() {
    const kit = textKit();
    const slots = kit.map(r => '<span class="tk-slot' + (r.premium ? ' prime' : '') + '">' +
      esc(r.name.replace(/\.wav$/, '')) + '</span>').join('');
    const hint = kit.length >= TEXT_KIT_SIZE
      ? 'FULL'
      : (kit.length ? (TEXT_KIT_SIZE - kit.length) + ' SLOTS FROM KEEPS' : 'SCORE KEEPS TO FILL');
    return '<div class="text-kit"><span class="tk-title">TEXT KIT</span>' + slots +
      '<span class="tk-hint">' + hint + '</span>' +
      '<span class="tk-count">' + kit.length + ' / ' + TEXT_KIT_SIZE + '</span></div>';
  }

  function renderPack() {
    const counts = packCounts();
    const rows = SOUNDS.map(name => {
      const score = packScoreOf(name);
      const meta = soundMeta(name);
      const textRole = textRoleOf(name);
      return { name, score, decision: packDecision(score), meta, textRole };
    }).sort((a, b) =>
      a.decision.rank - b.decision.rank ||
      (b.score || 0) - (a.score || 0) ||
      a.name.localeCompare(b.name)
    );

    packPanel.innerHTML = '<section class="section">' +
      '<div class="section-head"><h2>Pack shortlist</h2><span class="count mono">' + counts.keep + ' KEEP · ' +
        counts.maybe + ' MAYBE · ' + counts.cut + ' CUT · ' + counts.unrated + ' UNRATED</span></div>' +
      '<div class="pack-summary">' +
        '<span class="pack-stat keep"><b>' + counts.keep + '</b> KEEP</span>' +
        '<span class="pack-stat"><b>' + counts.maybe + '</b> MAYBE</span>' +
        '<span class="pack-stat"><b>' + counts.cut + '</b> CUT</span>' +
        '<span class="pack-stat"><b>' + counts.unrated + '</b> UNRATED</span>' +
      '</div>' +
      textKitStrip() +
      '<div class="pack-actions">' +
        '<span class="empty">7+ keeps · sent with your report · tap again to clear</span>' +
      '</div>' +
      rows.map(r => '<article class="pack-row" data-sound="' + esc(r.name) + '">' +
        '<div class="pack-main">' +
          '<span class="sound-name">' + esc(r.name) + '</span>' +
          '<span class="sound-path">' + esc(r.meta.path) + '</span>' +
          '<div class="flaw-tags"><span class="v-chip">' + esc(r.meta.kindLabel) + '</span>' +
            (r.meta.role ? '<span class="v-chip">' + esc(r.meta.role) + '</span>' : '') +
            (r.meta.premium ? '<span class="v-chip text-premium">PREMIUM</span>' : '') +
            '<span class="v-chip text-role-' + r.textRole + '">' + TEXT_ROLE_LABELS[r.textRole] + '</span>' +
            (r.meta.license ? '<span class="flaw-tag" title="' + esc(r.meta.origin + ' · ' + r.meta.license) + '">' + esc(r.meta.license) + '</span>' : '') +
          '</div>' +
        '</div>' +
        '<button type="button" class="pack-play" data-pack-play="' + esc(r.name) + '" aria-label="Preview ' + esc(r.name) + '" title="Preview"></button>' +
        '<div class="pack-score">' + packDots(r.name, r.score) + '</div>' +
        '<span class="pack-verdict ' + r.decision.id + '">' + r.decision.label + '</span>' +
      '</article>').join('') +
    '</section>';
  }

  // A media error is often transient (aborted fetch), so a flagged sound is
  // reloaded and retried instead of being reported as missing for the session.
  function playAudio(a, name, onBlocked) {
    if (a.error || missingAudio.has(name)) {
      missingAudio.delete(name);
      syncAudioStatus();
      a.addEventListener('error', () => {
        toast('Could not load ' + name + ' from assets/sfx.');
      }, { once: true });
      try { a.load(); } catch (e) { /* ignore */ }
    }
    try {
      a.pause();
      a.currentTime = 0;
    } catch (e) { /* ignore */ }
    try {
      const p = a.play();
      if (p && typeof p.catch === 'function') {
        p.catch(err => {
          // AbortError just means a newer tap superseded this one.
          if (err && err.name === 'NotAllowedError') onBlocked();
        });
      }
    } catch (e) {
      onBlocked();
    }
  }

  function previewSound(name) {
    let a = audioMap.get(name);
    if (!a && (SOUND_MAP.has(name) || HOUSE_SOUNDS[name] || EXTRA_SOUND_MAP.has(name))) {
      a = registerAudioEntry(name);
    }
    if (!a) {
      toast('No audio registered for ' + name + '.');
      return;
    }
    for (const [other, au] of audioMap) {
      if (other !== name) au.pause();
    }
    previewName = name;
    playAudio(a, name, () => toast('Tap preview again to start audio.'));
  }

  function buildPackManifest() {
    const decisions = {};
    const counts = { keep: 0, maybe: 0, cut: 0, unrated: 0 };
    const kept = [];
    for (const name of SOUNDS) {
      const meta = soundMeta(name);
      const score = packScoreOf(name);
      const decision = packDecision(score);
      counts[decision.id]++;
      const entry = {
        sound: name,
        path: meta.path,
        catalogRef: meta.ref,
        kind: meta.kind,
        kindLabel: meta.kindLabel,
        role: meta.role,
        textRole: textRoleOf(name),
        premium: meta.premium,
        duration: meta.duration,
        origin: meta.origin,
        license: meta.license,
        author: meta.author,
        packScore: score,
        decision: decision.id
      };
      decisions[name] = entry;
      if (decision.id === 'keep') kept.push(entry);
    }
    return {
      version: 1,
      type: 'sfx-pack-manifest',
      generatedAt: new Date().toISOString(),
      source: 'SFX x caption trainer',
      thresholds: { keep: 7, maybe: 4 },
      counts,
      textKit: textKit().map(r => r.name),
      pack: kept,
      decisions
    };
  }

  function setTab(tab) {
    const isAnim = tab === 'anim';
    const isSound = tab === 'sound';
    const isPack = tab === 'pack';
    tabAnim.classList.toggle('active', isAnim);
    tabAnim.setAttribute('aria-selected', String(isAnim));
    tabSound.classList.toggle('active', isSound);
    tabSound.setAttribute('aria-selected', String(isSound));
    tabPack.classList.toggle('active', isPack);
    tabPack.setAttribute('aria-selected', String(isPack));
    byAnimEl.classList.toggle('hidden', !isAnim);
    bySoundEl.classList.toggle('hidden', !isSound);
    packPanel.classList.toggle('hidden', !isPack);
    if (isPack) renderPack();
  }

  /* ---------- combo board ---------- */

  const FAMILY_COLOR = { word: 'var(--blue)', line: 'var(--green)', type: 'var(--purple)', accent: 'var(--orange)' };
  const ZONE_LABEL = { pool: 'THE MAP', good: 'GOOD COMBOS', bad: 'BAD COMBOS' };

  let boardFilter = 'all';
  let boardQuery = '';
  let boardFocus = null;
  let boardMode = 'board';
  let boardSelected = null;
  let dragState = null;
  let graphView = { x: 0, y: 0, k: 1 };
  let graphPairs = [];

  function boardStore() {
    if (!state.board || typeof state.board !== 'object') state.board = { good: {}, bad: {} };
    if (!state.board.good || typeof state.board.good !== 'object') state.board.good = {};
    if (!state.board.bad || typeof state.board.bad !== 'object') state.board.bad = {};
    return state.board;
  }

  function boardPairs() {
    const map = new Map();
    for (const r of state.ratings) {
      if (!r || !r.animation || !r.sound) continue;
      const key = r.animation + '::' + r.sound;
      let e = map.get(key);
      if (!e) {
        e = { key, animation: r.animation, sound: r.sound, caption: '', captionId: '', style: null, scores: [], fits: 0, notes: [] };
        map.set(key, e);
      }
      const sc = Number(r.score);
      if (Number.isFinite(sc)) e.scores.push(sc);
      if (r.verdict === 'fits') e.fits++;
      if (r.note && e.notes.indexOf(r.note) < 0) e.notes.push(r.note);
      if (!e.caption && r.caption) e.caption = r.caption;
      if (!e.captionId && r.captionId) e.captionId = r.captionId;
      if (!e.style && r.style) e.style = r.style;
    }
    const b = boardStore();
    const out = [];
    for (const e of map.values()) {
      e.n = e.scores.length;
      e.mean = e.n ? e.scores.reduce((s, v) => s + v, 0) / e.n : 0;
      e.band = e.mean >= 8 ? 'high' : e.mean >= 6 ? 'mid' : 'low';
      e.zone = b.good[e.key] ? 'good' : b.bad[e.key] ? 'bad' : 'pool';
      out.push(e);
    }
    out.sort((x, y) => y.mean - x.mean || x.animation.localeCompare(y.animation) || x.sound.localeCompare(y.sound));
    return out;
  }

  function boardMatches(e) {
    if (boardFocus) {
      if (boardFocus.type === 'animation' && e.animation !== boardFocus.id) return false;
      if (boardFocus.type === 'sound' && e.sound !== boardFocus.id) return false;
    }
    if (boardFilter !== 'all' && e.band !== boardFilter) return false;
    if (boardQuery) {
      const q = boardQuery.toLowerCase();
      const hay = (e.animation + ' ' + e.sound + ' ' + e.caption + ' ' + e.captionId).toLowerCase();
      if (hay.indexOf(q) < 0) return false;
    }
    return true;
  }

  function tileHtml(e) {
    const anim = animationMeta(e.animation);
    const score = e.mean.toFixed(1);
    const cap = plainCaption(e.caption) || e.captionId || 'No text';
    return '<div class="tile" role="button" tabindex="0" data-key="' + esc(e.key) + '" data-zone="' + e.zone +
      '" data-band="' + e.band + '" aria-label="' + esc(anim.label + ' with ' + e.sound + ', score ' + score + ', ' + e.n + ' taps') + '">' +
      '<span class="score">' + score + '</span>' +
      '<span class="anim">' + esc(anim.label) + '</span>' +
      '<span class="txt">' + esc(cap) + '</span>' +
      '<span class="snd"><button class="play" type="button" data-play="' + esc(e.sound) + '" aria-label="Play ' + esc(e.sound) + '">' +
      '<svg viewBox="0 0 24 24" width="10" height="10" fill="currentColor" aria-hidden="true"><path d="M7 4.5v15l13-7.5z"/></svg></button>' +
      '<b>' + esc(e.sound.replace(/\.wav$/, '')) + '</b></span></div>';
  }

  function renderMap() {
    if (mapScreen && mapScreen.classList.contains('hidden')) {
      mapDirty = true;
      return;
    }
    mapDirty = false;
    const pairs = boardPairs();
    const counts = { all: 0, high: 0, mid: 0, low: 0 };
    const zones = { pool: [], good: [], bad: [] };
    for (const e of pairs) {
      counts.all++;
      counts[e.band]++;
      if (boardMatches(e)) zones[e.zone].push(e);
    }

    mapStrip.innerHTML = zones.pool.length ? zones.pool.map(tileHtml).join('') : '<div class="map-empty">Nothing left to sort.</div>';
    mapGood.innerHTML = zones.good.length ? zones.good.map(tileHtml).join('') : '<div class="map-empty">Drag a combo here.</div>';
    mapBad.innerHTML = zones.bad.length ? zones.bad.map(tileHtml).join('') : '<div class="map-empty">Drag a combo here.</div>';

    poolCount.textContent = zones.pool.length;
    goodCount.textContent = zones.good.length;
    badCount.textContent = zones.bad.length;
    const filteredTotal = zones.good.length + zones.bad.length + zones.pool.length;
    mapMeta.textContent = filteredTotal + ' COMBOS · ' + zones.good.length + ' GOOD · ' + zones.bad.length + ' BAD · ' + zones.pool.length + ' UNSORTED';
    const clearFocusBtn = document.getElementById('mapClearFocusBtn');
    if (clearFocusBtn) {
      clearFocusBtn.classList.toggle('hidden', !boardFocus);
      if (boardFocus) clearFocusBtn.textContent = 'Filter: ' + boardFocus.id.replace(/\.wav$/, '') + ' ×';
    }
    $('#fAll').textContent = counts.all;
    $('#fHigh').textContent = counts.high;
    $('#fMid').textContent = counts.mid;
    $('#fLow').textContent = counts.low;

    graphPairs = pairs;
    if (boardMode === 'graph') renderGraph(pairs);
    if (boardSelected) refreshPreview();
  }

  function setPairZone(key, zone) {
    if (!key) return;
    const b = boardStore();
    delete b.good[key];
    delete b.bad[key];
    if (zone === 'good') b.good[key] = true;
    else if (zone === 'bad') b.bad[key] = true;
    b.updatedAt = new Date().toISOString();
    persist();
    renderMap();
  }

  function zoneUnder(x, y) {
    const el = document.elementFromPoint(x, y);
    const zone = el && el.closest ? el.closest('.map-zone') : null;
    return zone ? zone.dataset.zone : null;
  }

  function startDrag(tile, ev) {
    const rect = tile.getBoundingClientRect();
    const ghost = tile.cloneNode(true);
    ghost.classList.add('map-ghost');
    ghost.style.width = rect.width + 'px';
    ghost.style.left = rect.left + 'px';
    ghost.style.top = rect.top + 'px';
    document.body.appendChild(ghost);
    const tip = document.createElement('div');
    tip.className = 'map-drop-tip';
    tip.dataset.zone = 'pool';
    tip.textContent = ZONE_LABEL.pool;
    document.body.appendChild(tip);
    tile.classList.add('dragging');
    dragState = {
      tile: tile, ghost: ghost, tip: tip, key: tile.dataset.key,
      ox: ev.clientX - rect.left, oy: ev.clientY - rect.top, zone: null
    };
    moveDrag(ev);
  }

  function moveDrag(ev) {
    if (!dragState) return;
    dragState.ghost.style.left = (ev.clientX - dragState.ox) + 'px';
    dragState.ghost.style.top = (ev.clientY - dragState.oy) + 'px';
    dragState.tip.style.left = ev.clientX + 'px';
    dragState.tip.style.top = ev.clientY + 'px';
    const zone = zoneUnder(ev.clientX, ev.clientY);
    dragState.zone = zone;
    dragState.tip.dataset.zone = zone || 'pool';
    dragState.tip.textContent = ZONE_LABEL[zone] || ZONE_LABEL.pool;
    [zonePool, zoneGood, zoneBad].forEach(z => z.classList.toggle('drop-over', !!zone && z.dataset.zone === zone));
  }

  function endDrag() {
    if (!dragState) return;
    const zone = dragState.zone || 'pool';
    const key = dragState.key;
    dragState.ghost.remove();
    dragState.tip.remove();
    dragState.tile.classList.remove('dragging');
    [zonePool, zoneGood, zoneBad].forEach(z => z.classList.remove('drop-over'));
    dragState = null;
    setPairZone(key, zone);
  }

  function beginTileGesture(tile, ev) {
    const key = tile.dataset.key;
    const startX = ev.clientX;
    const startY = ev.clientY;
    let started = false;

    const move = (e) => {
      if (!started) {
        if (Math.abs(e.clientX - startX) < 6 && Math.abs(e.clientY - startY) < 6) return;
        started = true;
        startDrag(tile, e);
      }
      moveDrag(e);
    };
    const up = (e) => {
      document.removeEventListener('pointermove', move);
      document.removeEventListener('pointerup', up);
      document.removeEventListener('pointercancel', up);
      if (started) endDrag();
      else openPreview(key);
    };
    document.addEventListener('pointermove', move);
    document.addEventListener('pointerup', up);
    document.addEventListener('pointercancel', up);
  }

  function openPreview(key) {
    const e = boardPairs().find(p => p.key === key);
    if (!e) return;
    boardSelected = key;
    const anim = animationMeta(e.animation);
    const snd = soundMeta(e.sound);
    mapPreview.classList.remove('hidden');
    mapPreview.innerHTML =
      '<div class="cap"><div class="caption" id="mapCap"></div></div>' +
      '<div class="side">' +
        '<div class="meta"><b>' + esc(anim.label) + '</b><br>' + esc(e.sound) + '<br>' +
        'score ' + e.mean.toFixed(1) + ' · ' + e.n + ' ' + plural(e.n, 'tap') + ' · ' + e.fits + ' ' + plural(e.fits, 'fit') + '<br>' +
        esc(e.captionId || 'no caption id') + ' · ' + esc(anim.ref || '') + '<br>' + esc(snd.path) + '</div>' +
        '<div class="acts">' +
        '<button class="btn" type="button" data-act="good" aria-pressed="' + (e.zone === 'good') + '">Good combo</button>' +
        '<button class="btn" type="button" data-act="bad" aria-pressed="' + (e.zone === 'bad') + '">Bad combo</button>' +
        '<button class="btn ghost" type="button" data-act="pool" aria-pressed="' + (e.zone === 'pool') + '">Back to the map</button>' +
        '</div></div>';
    const capEl = $('#mapCap');
    renderCaptionInto(capEl, { caption: e.caption, animation: e.animation, style: e.style || 'caps' });
    triggerCaptionInto(capEl);
    previewSound(e.sound);
  }

  function refreshPreview() {
    if (!boardSelected) return;
    const e = boardPairs().find(p => p.key === boardSelected);
    if (!e) { mapPreview.classList.add('hidden'); return; }
    const buttons = mapPreview.querySelectorAll('[data-act]');
    buttons.forEach(b => b.setAttribute('aria-pressed', String(e.zone === b.dataset.act)));
  }

  /* ---------- graph ---------- */

  function renderGraph(pairs) {
    const visible = pairs.filter(e => {
      if (boardFilter !== 'all' && e.band !== boardFilter) return false;
      if (!boardQuery) return true;
      const q = boardQuery.toLowerCase();
      return (e.animation + ' ' + e.sound + ' ' + e.caption + ' ' + e.captionId).toLowerCase().indexOf(q) >= 0;
    });
    const animIds = [];
    const sndIds = [];
    for (const e of visible) {
      if (animIds.indexOf(e.animation) < 0) animIds.push(e.animation);
      if (sndIds.indexOf(e.sound) < 0) sndIds.push(e.sound);
    }
    if (!animIds.length) {
      graphSvg.innerHTML = '';
      return;
    }
    const meanOf = id => {
      const rows = visible.filter(e => e.animation === id || e.sound === id);
      return rows.length ? rows.reduce((sum, e) => sum + e.mean, 0) / rows.length : 0;
    };
    animIds.sort((a, b) => meanOf(b) - meanOf(a) || a.localeCompare(b));
    sndIds.sort((a, b) => meanOf(b) - meanOf(a) || a.localeCompare(b));

    const rows = Math.max(animIds.length, sndIds.length);
    const H = Math.max(520, rows * 44 + 80);
    const W = 1000;
    const gap = rows > 1 ? (H - 90) / (rows - 1) : 0;
    const animPos = {};
    const sndPos = {};
    animIds.forEach((id, i) => { animPos[id] = { x: 190, y: rows > 1 ? 52 + i * gap : H / 2, deg: 0 }; });
    sndIds.forEach((id, i) => { sndPos[id] = { x: W - 200, y: rows > 1 ? 52 + i * gap : H / 2, deg: 0 }; });
    for (const e of visible) {
      if (animPos[e.animation]) animPos[e.animation].deg++;
      if (sndPos[e.sound]) sndPos[e.sound].deg++;
    }

    const focusMatch = (e) => {
      if (!boardFocus) return true;
      return boardFocus.type === 'animation' ? e.animation === boardFocus.id : e.sound === boardFocus.id;
    };
    const focusedPairs = boardFocus ? visible.filter(focusMatch) : visible;
    const connectedAnims = new Set(focusedPairs.map(e => e.animation));
    const connectedSnds = new Set(focusedPairs.map(e => e.sound));

    const edgeParts = [];
    for (const e of visible) {
      const a = animPos[e.animation];
      const b = sndPos[e.sound];
      if (!a || !b) continue;
      const mx = (a.x + b.x) / 2;
      const cls = e.zone === 'good' ? 'good' : e.zone === 'bad' ? 'bad' : e.band === 'high' ? 'good' : e.band === 'low' ? 'bad' : 'mid';
      const width = 1 + Math.abs(e.mean - 5) * 0.5;
      const dim = focusMatch(e) ? '' : ' dim';
      edgeParts.push('<path class="edge ' + cls + dim + '" data-a="' + esc(e.animation) + '" data-s="' + esc(e.sound) + '" ' +
        'stroke-width="' + width.toFixed(2) + '" d="M' + a.x + ' ' + a.y + ' C' + mx + ' ' + a.y + ' ' + mx + ' ' + b.y + ' ' + b.x + ' ' + b.y + '"/>');
    }

    const nodeParts = [];
    for (const id of animIds) {
      const p = animPos[id];
      const meta = animationMeta(id);
      const r = 8 + Math.min(12, p.deg * 1.6);
      const isFocusedNode = boardFocus && boardFocus.type === 'animation' && boardFocus.id === id;
      const dim = boardFocus && !isFocusedNode && !connectedAnims.has(id) ? ' dim' : '';
      const pick = isFocusedNode ? ' pick' : '';
      nodeParts.push('<g class="node' + dim + pick + '" data-type="animation" data-id="' + esc(id) + '" transform="translate(' + p.x + ' ' + p.y + ')">' +
        '<circle r="' + r.toFixed(1) + '" fill="' + (FAMILY_COLOR[meta.family] || 'var(--muted)') + '"/>' +
        '<text x="' + (-r - 8).toFixed(1) + '" y="4" text-anchor="end">' + esc(meta.label) + '</text></g>');
    }
    for (const id of sndIds) {
      const p = sndPos[id];
      const r = 6 + Math.min(10, p.deg * 1.4);
      const isFocusedNode = boardFocus && boardFocus.type === 'sound' && boardFocus.id === id;
      const dim = boardFocus && !isFocusedNode && !connectedSnds.has(id) ? ' dim' : '';
      const pick = isFocusedNode ? ' pick' : '';
      nodeParts.push('<g class="node' + dim + pick + '" data-type="sound" data-id="' + esc(id) + '" transform="translate(' + p.x + ' ' + p.y + ')">' +
        '<circle r="' + r.toFixed(1) + '" fill="var(--muted)"/>' +
        '<text x="' + (r + 8).toFixed(1) + '" y="4" text-anchor="start">' + esc(id.replace(/\.wav$/, '')) + '</text></g>');
    }

    graphSvg.setAttribute('viewBox', '0 0 ' + W + ' ' + H);
    graphSvg.innerHTML = '<g id="graphRoot"><g class="edges">' + edgeParts.join('') + '</g><g class="nodes">' + nodeParts.join('') + '</g></g>';
  }

  function graphHighlight(node) {
    const type = node ? node.dataset.type : null;
    const id = node ? node.dataset.id : null;
    const connected = new Set();
    graphSvg.querySelectorAll('.edge').forEach(edge => {
      const match = !node || (type === 'animation' ? edge.dataset.a === id : edge.dataset.s === id);
      edge.classList.toggle('hot', !!node && match);
      edge.classList.toggle('dim', !!node && !match);
      if (node && match) {
        connected.add('animation:' + edge.dataset.a);
        connected.add('sound:' + edge.dataset.s);
      }
    });
    graphSvg.querySelectorAll('.node').forEach(n => {
      const key = (n.dataset.type || '') + ':' + (n.dataset.id || '');
      const keep = !node || n === node || connected.has(key);
      n.classList.toggle('dim', !keep);
    });
  }

  function setBoardMode(mode) {
    boardMode = mode;
    modeBoard.classList.toggle('active', mode === 'board');
    modeBoard.setAttribute('aria-pressed', String(mode === 'board'));
    modeGraph.classList.toggle('active', mode === 'graph');
    modeGraph.setAttribute('aria-pressed', String(mode === 'graph'));
    const board = mode === 'board';
    zonePool.classList.toggle('hidden', !board);
    document.querySelector('.map-halves').classList.toggle('hidden', !board);
    mapPreview.classList.toggle('hidden', !board || !boardSelected);
    graphWrap.classList.toggle('hidden', board);
    if (!board) { graphView = { x: 0, y: 0, k: 1 }; renderGraph(graphPairs); }
    renderMap();
  }

  function showMap() {
    stopAudio();
    stopOverlayPlayback();
    if (typeof stopEditorPlayback === 'function') stopEditorPlayback();
    if (editorScreen) editorScreen.classList.add('hidden');
    startScreen.classList.add('hidden');
    trainerScreen.classList.add('hidden');
    reportScreen.classList.add('hidden');
    overlayScreen.classList.add('hidden');
    selectionScreen.classList.add('hidden');
    mapScreen.classList.remove('hidden');
    mapScreen.scrollTop = 0;
    renderMap();
    mapScreen.focus({ preventScroll: true });
  }

  /* ---------- sound stages ---------- */

  const STAGES = {
    overlay: { key: 'overlay', category: 'overlay', def: OVERLAYS[0] || null, empty: 'The overlay catalog is not loaded.' },
    motion: { key: 'motion', category: 'motion', def: MOTIONS[0] || null, empty: 'The motion catalog is not loaded.' }
  };
  OVERLAYS.slice(1).forEach((o, i) => {
    const k = 'overlay-' + (o.id || i + 2);
    STAGES[k] = { key: k, category: 'overlay', def: o, empty: 'The overlay catalog is not loaded.' };
  });
  MOTIONS.slice(1).forEach((m, i) => {
    const k = 'motion-' + (m.id || i + 2);
    STAGES[k] = { key: k, category: 'motion', def: m, empty: 'The motion catalog is not loaded.' };
  });
  const BIN_CATS = [
    { id: 'text', label: 'Text' },
    { id: 'overlay', label: 'Overlay' },
    { id: 'motion', label: 'Motion' }
  ];
  const KIND_LABEL = (() => {
    const out = {};
    Object.values(CATALOG.sounds || {}).forEach(s => {
      if (s.kind && !out[s.kind]) out[s.kind] = s.kindLabel || s.kind;
    });
    return out;
  })();

  let stageKey = 'overlay';
  let ovEventId = null;
  let ovKindFilter = 'element';
  let ovSelected = new Set();
  let ovRows = [];
  let binPending = null;
  let binAllPrev = null;
  let ovPlaying = false;
  let ovFired = new Set();
  let ovRaf = 0;
  let ovLoaded = false;
  let ovHoldPending = false;
  let ovDrag = null;

  function activeStage() {
    return STAGES[stageKey].def;
  }

  function stageEvents(def) {
    return ((def && def.events) || []).filter(e => e.rail !== false).sort((a, b) => a.t - b.t);
  }

  function stageStore(key) {
    if (!state[key] || typeof state[key] !== 'object' || Array.isArray(state[key])) state[key] = { ratings: [], picks: {}, hiddenChips: [], muted: [], variants: [], activeVariant: null };
    if (!Array.isArray(state[key].ratings)) state[key].ratings = [];
    if (!state[key].picks || typeof state[key].picks !== 'object' || Array.isArray(state[key].picks)) state[key].picks = {};
    if (!Array.isArray(state[key].hiddenChips)) state[key].hiddenChips = [];
    if (!Array.isArray(state[key].muted)) state[key].muted = [];
    ensureVariants(state[key]);
    return state[key];
  }

  const VARIANT_LETTERS = 'ABCDEFGHIJKL'.split('');

  function ensureVariants(store) {
    if (!Array.isArray(store.variants)) store.variants = [];
    store.variants = store.variants.filter(v => v && typeof v === 'object' && !Array.isArray(v));
    store.variants.forEach(v => {
      if (!v.id) v.id = randId('v-');
      if (!v.picks || typeof v.picks !== 'object' || Array.isArray(v.picks)) v.picks = {};
      if (VARIANT_LETTERS.indexOf(v.label) < 0) v.label = '';
    });
    const used = new Set(store.variants.map(v => v.label).filter(Boolean));
    store.variants.forEach(v => {
      if (v.label) return;
      const free = VARIANT_LETTERS.find(L => !used.has(L));
      v.label = free || '';
      if (free) used.add(free);
    });
    if (store.variants.length > 12) store.variants.length = 12;
    if (!store.variants.length) {
      const first = { id: randId('v-'), label: 'A', picks: Object.assign({}, store.picks || {}) };
      store.variants.push(first);
      store.activeVariant = first.id;
      return store;
    }
    if (!store.variants.some(v => v.id === store.activeVariant)) {
      store.activeVariant = store.variants[0].id;
      if (!Object.keys(store.picks || {}).length) store.picks = Object.assign({}, store.variants[0].picks);
    }
    return store;
  }

  function activeVariantOf(store) {
    return store.variants.find(v => v.id === store.activeVariant) || store.variants[0];
  }

  function syncVariantPicks() {
    Object.keys(STAGES).forEach(k => {
      const store = state[k];
      if (!store || !Array.isArray(store.variants) || !store.variants.length) return;
      const active = activeVariantOf(store);
      if (active) active.picks = Object.assign({}, store.picks || {});
    });
  }

  function stageCategoryOf(key) {
    const entry = STAGES[key];
    if (!entry) return key === 'motion' ? 'motion' : 'overlay';
    if (entry.category === 'motion' || (entry.def && entry.def.stageCategory === 'motion') || key === 'motion') return 'motion';
    return 'overlay';
  }

  function stageBinKey(key) {
    return stageCategoryOf(key);
  }

  function customStageKeys() {
    return Object.keys(STAGES).filter(k => STAGES[k] && STAGES[k].isCustom);
  }

  const OV_SIDEBAR_KEY = 'sfx-trainer-ov-sidebar';
  let ovSidebarOpen = (() => {
    try { return localStorage.getItem(OV_SIDEBAR_KEY) !== '0'; } catch (_) { return true; }
  })();

  function applyOvSidebarState() {
    if (ovBody) ovBody.classList.toggle('is-sidebar-collapsed', !ovSidebarOpen);
    if (ovWork) ovWork.classList.toggle('is-sidebar-collapsed', !ovSidebarOpen);
    if (ovSidebarBtn) ovSidebarBtn.setAttribute('aria-pressed', String(ovSidebarOpen));
    requestAnimationFrame(() => window.dispatchEvent(new Event('resize')));
  }

  function toggleOvSidebar() {
    ovSidebarOpen = !ovSidebarOpen;
    applyOvSidebarState();
    try { localStorage.setItem(OV_SIDEBAR_KEY, ovSidebarOpen ? '1' : '0'); } catch (_) {}
  }

  const OV_SFX_KEY = 'sfx-trainer-ov-sfx';
  let ovSfxOpen = (() => {
    try { return localStorage.getItem(OV_SFX_KEY) !== '0'; } catch (_) { return true; }
  })();

  function applyOvSfxState() {
    if (ovBody) ovBody.classList.toggle('is-sfx-collapsed', !ovSfxOpen);
    if (ovWork) ovWork.classList.toggle('is-sfx-collapsed', !ovSfxOpen);
    if (ovSfxBtn) ovSfxBtn.setAttribute('aria-pressed', String(ovSfxOpen));
    requestAnimationFrame(() => window.dispatchEvent(new Event('resize')));
  }

  function toggleOvSfx() {
    ovSfxOpen = !ovSfxOpen;
    applyOvSfxState();
    try { localStorage.setItem(OV_SFX_KEY, ovSfxOpen ? '1' : '0'); } catch (_) {}
  }

  const OV_LAYOUT_KEY = 'sfx-trainer-ov-layout';
  let ovLayoutMode = (() => {
    try {
      const saved = localStorage.getItem(OV_LAYOUT_KEY);
      return saved === 'classic' ? 'classic' : 'split';
    } catch (_) { return 'split'; }
  })();

  function applyOvLayout() {
    const isSplit = ovLayoutMode !== 'classic';
    if (ovWork) ovWork.classList.toggle('is-split', isSplit);
    if (ovLayoutBtn) ovLayoutBtn.setAttribute('aria-pressed', String(isSplit));
    if (ovLayoutLabel) ovLayoutLabel.textContent = isSplit ? 'Split' : 'Classic';
    requestAnimationFrame(() => window.dispatchEvent(new Event('resize')));
  }

  function toggleOvLayout() {
    ovLayoutMode = ovLayoutMode === 'classic' ? 'split' : 'classic';
    applyOvLayout();
    try { localStorage.setItem(OV_LAYOUT_KEY, ovLayoutMode); } catch (_) {}
  }

  /* ---------- stage settings lightbox & customizable keyboard controls ---------- */

  const OV_KEYBINDS_KEY = 'sfx-trainer-ov-keybinds';
  const OV_KEYBIND_DEFS = [
    { id: 'playPause', label: 'Play / pause timeline', def: 'Space' },
    { id: 'deleteClip', label: 'Delete selected clip', def: 'Backspace' },
    { id: 'zoomOut', label: 'Shrink / zoom out timeline', def: 'Ctrl+-' },
    { id: 'zoomIn', label: 'Expand / zoom in timeline', def: 'Ctrl+=' },
    { id: 'zoomReset', label: 'Reset zoom (100 px/s)', def: 'Ctrl+0' },
    { id: 'splitClip', label: 'Split clip at playhead', def: 's' },
    { id: 'dupClip', label: 'Duplicate selected clip', def: 'd' },
    { id: 'muteClip', label: 'Mute / unmute clip', def: 'm' },
    { id: 'frameBack', label: 'Step 1 frame back', def: ',' },
    { id: 'frameFwd', label: 'Step 1 frame forward', def: '.' },
    { id: 'seekBack', label: 'Seek back 0.5s', def: 'ArrowLeft' },
    { id: 'seekFwd', label: 'Seek forward 0.5s', def: 'ArrowRight' },
    { id: 'heightDown', label: 'Lower track height', def: '[' },
    { id: 'heightUp', label: 'Raise track height', def: ']' },
    { id: 'prevEl', label: 'Previous element', def: 'ArrowUp' },
    { id: 'nextEl', label: 'Next element', def: 'ArrowDown' },
    { id: 'undo', label: 'Undo edit', def: 'Ctrl+z' },
    { id: 'redo', label: 'Redo edit', def: 'Ctrl+Shift+z' },
    { id: 'toggleVideoAudio', label: 'Mute / unmute video audio', def: 'v' },
    { id: 'openSettings', label: 'Open / close Settings', def: '?' }
  ];

  let ovKeybinds = (() => {
    const out = {};
    OV_KEYBIND_DEFS.forEach(d => { out[d.id] = d.def; });
    try {
      const saved = JSON.parse(localStorage.getItem(OV_KEYBINDS_KEY) || '{}');
      if (saved && typeof saved === 'object') {
        OV_KEYBIND_DEFS.forEach(d => {
          if (typeof saved[d.id] === 'string' && saved[d.id]) out[d.id] = saved[d.id];
        });
      }
    } catch (_) {}
    return out;
  })();

  let recordingKbAction = null;

  function saveOvKeybinds() {
    try { localStorage.setItem(OV_KEYBINDS_KEY, JSON.stringify(ovKeybinds)); } catch (_) {}
  }

  function normalizeKeyCombo(e) {
    let k = e.key || '';
    if (k === 'Control' || k === 'Shift' || k === 'Alt' || k === 'Meta') return '';
    if (k === ' ' || e.code === 'Space') k = 'Space';
    const hasCtrl = !!(e.ctrlKey || e.metaKey);
    const hasAlt = !!e.altKey;
    if ((hasCtrl || hasAlt) && (k === '+' || e.code === 'NumpadAdd')) k = '=';
    if ((hasCtrl || hasAlt) && (k === '_' || e.code === 'NumpadSubtract')) k = '-';
    const parts = [];
    if (hasCtrl) parts.push('Ctrl');
    if (hasAlt) parts.push('Alt');
    const isPrintable = k.length === 1 && k !== 'Space';
    if (e.shiftKey && (!isPrintable || hasCtrl || hasAlt)) parts.push('Shift');
    parts.push(isPrintable ? k.toLowerCase() : k);
    return parts.join('+');
  }

  function formatKeyDisplay(combo) {
    return String(combo || '').split('+').map(p => {
      if (p === 'ArrowLeft') return 'Left';
      if (p === 'ArrowRight') return 'Right';
      if (p === 'ArrowUp') return 'Up';
      if (p === 'ArrowDown') return 'Down';
      return p.length === 1 && /[a-z]/.test(p) ? p.toUpperCase() : p;
    }).join(' + ');
  }

  function renderOvKeybinds() {
    if (!ovKeyList) return;
    ovKeyList.innerHTML = OV_KEYBIND_DEFS.map(d => {
      const cur = ovKeybinds[d.id] || d.def;
      const rec = recordingKbAction === d.id;
      return '<div class="ov-kb-row">' +
        '<span class="ov-kb-name">' + esc(d.label) + '</span>' +
        '<button type="button" class="ov-kb-key' + (rec ? ' is-recording' : '') + '" data-kb-action="' + esc(d.id) + '">' +
          (rec ? 'Press key…' : esc(formatKeyDisplay(cur))) +
        '</button>' +
      '</div>';
    }).join('');
  }

  function syncOvSettingsUi() {
    if (typeof currentTheme === 'function') {
      const dark = currentTheme() === 'dark';
      if (ovSetThemeLight) ovSetThemeLight.setAttribute('aria-pressed', String(!dark));
      if (ovSetThemeDark) ovSetThemeDark.setAttribute('aria-pressed', String(dark));
    }
    const isSplit = ovLayoutMode !== 'classic';
    if (ovSetLayoutSplit) ovSetLayoutSplit.setAttribute('aria-pressed', String(isSplit));
    if (ovSetLayoutClassic) ovSetLayoutClassic.setAttribute('aria-pressed', String(!isSplit));
    if (ovSetSidebarChk) ovSetSidebarChk.setAttribute('aria-pressed', String(ovSidebarOpen));
    if (ovSetSfxChk) ovSetSfxChk.setAttribute('aria-pressed', String(ovSfxOpen));
    const tl = window.SFX_TIMELINE;
    if (tl && tl.getState) {
      const ts = tl.getState();
      if (ovSetSnapChk) ovSetSnapChk.setAttribute('aria-pressed', String(!!ts.snapEnabled));
      if (ovSetHeightSlider) ovSetHeightSlider.value = String(ts.laneHeight || 52);
      if (ovSetHeightVal) ovSetHeightVal.textContent = (ts.laneHeight || 52) + 'px';
    }
  }

  let reportDirty = false;
  let mapDirty = false;
  let ovSettingsLastFocus = null;
  function openOvSettings() {
    if (!ovSettingsDialog) return;
    ovSettingsLastFocus = document.activeElement;
    recordingKbAction = null;
    syncOvSettingsUi();
    renderOvKeybinds();
    ovSettingsDialog.classList.remove('hidden');
    if (ovSettingsClose) ovSettingsClose.focus({ preventScroll: true });
  }

  function closeOvSettings() {
    if (!ovSettingsDialog) return;
    recordingKbAction = null;
    ovSettingsDialog.classList.add('hidden');
    if (ovSettingsLastFocus && typeof ovSettingsLastFocus.focus === 'function') {
      try { ovSettingsLastFocus.focus({ preventScroll: true }); } catch (_) {}
    }
    ovSettingsLastFocus = null;
  }

  function runOverlayAction(actionId) {
    const tl = window.SFX_TIMELINE;
    const st = tl && tl.getState ? tl.getState() : null;
    const fps = (st && st.stageFps) || 30;
    switch (actionId) {
      case 'playPause':
        if (ovPlaying) ovPause(); else ovPlay();
        return true;
      case 'deleteClip': {
        const kf = st && st.selectedKeyframe;
        if (kf && kf.clipIndex >= 0 && kf.clipIndex === st.selectedClipIndex && kf.kfIndex >= 0 && tl.removeClipKeyframe) {
          return !!(tl.removeClipKeyframe(kf.clipIndex, kf.kfIndex));
        }
        return !!(tl && tl.deleteSelected && tl.deleteSelected());
      }
      case 'zoomOut':
        if (tl && tl.setZoom && st) {
          const next = Math.max(15, Math.round(st.pixelsPerSecond / 1.25));
          tl.setZoom(next, { timeSec: st.playheadTime });
          return true;
        }
        return false;
      case 'zoomIn':
        if (tl && tl.setZoom && st) {
          const next = Math.min(2400, Math.round(st.pixelsPerSecond * 1.25));
          tl.setZoom(next, { timeSec: st.playheadTime });
          return true;
        }
        return false;
      case 'zoomReset':
        if (tl && tl.setZoom && st) {
          tl.setZoom(100, { timeSec: st.playheadTime });
          return true;
        }
        return false;
      case 'splitClip':
        return !!(tl && tl.splitSelected && tl.splitSelected());
      case 'dupClip':
        return !!(tl && tl.duplicateSelected && tl.duplicateSelected());
      case 'muteClip':
        return !!(tl && tl.toggleMuteSelected && tl.toggleMuteSelected());
      case 'frameBack':
        if (tl && tl.seek && st) {
          ovPause();
          const f = Math.round(st.playheadTime * fps) - 1;
          ovSeek(Math.max(0, f / fps));
          return true;
        }
        return false;
      case 'frameFwd':
        if (tl && tl.seek && st) {
          ovPause();
          const f = Math.round(st.playheadTime * fps) + 1;
          ovSeek(Math.min(ovDuration(), f / fps));
          return true;
        }
        return false;
      case 'seekBack':
        if (st) { ovPause(); ovSeek(Math.max(0, st.playheadTime - 0.5)); return true; }
        return false;
      case 'seekFwd':
        if (st) { ovPause(); ovSeek(Math.min(ovDuration(), st.playheadTime + 0.5)); return true; }
        return false;
      case 'heightDown':
        if (tl && tl.setLaneHeight && st) {
          tl.setLaneHeight((st.laneHeight || 52) - 8);
          syncOvSettingsUi();
          return true;
        }
        return false;
      case 'heightUp':
        if (tl && tl.setLaneHeight && st) {
          tl.setLaneHeight((st.laneHeight || 52) + 8);
          syncOvSettingsUi();
          return true;
        }
        return false;
      case 'prevEl':
      case 'nextEl': {
        const def = activeStage();
        const evs = def ? stageEvents(def) : [];
        if (!evs.length) return false;
        const curIdx = evs.findIndex(e => e.id === ovEventId);
        const dir = actionId === 'nextEl' ? 1 : -1;
        const idx = curIdx < 0 ? 0 : (curIdx + dir + evs.length) % evs.length;
        focusStageElement(evs[idx]);
        return true;
      }
      case 'undo':
        return !!(tl && tl.undo && (tl.undo(), true));
      case 'redo':
        return !!(tl && tl.redo && (tl.redo(), true));
      case 'toggleVideoAudio':
        toggleOvVideoMute();
        return true;
      case 'openSettings':
        if (ovSettingsDialog && !ovSettingsDialog.classList.contains('hidden')) closeOvSettings();
        else openOvSettings();
        return true;
    }
    return false;
  }

  const OV_VID_MUTED_KEY = 'sfx-trainer-ov-vid-muted';
  const OV_VID_VOL_KEY = 'sfx-trainer-ov-vid-vol';
  let ovVideoMuted = (() => {
    try { return localStorage.getItem(OV_VID_MUTED_KEY) !== '0'; } catch (_) { return true; }
  })();
  let ovVideoVolume = (() => {
    try {
      const v = Number(localStorage.getItem(OV_VID_VOL_KEY));
      return Number.isFinite(v) && v >= 0 && v <= 1 ? v : 0.8;
    } catch (_) { return 0.8; }
  })();

  function applyOvVideoAudio() {
    const effectiveMuted = ovVideoMuted || ovVideoVolume <= 0.001;
    if (ovVideo) {
      ovVideo.volume = Math.max(0, Math.min(1, ovVideoVolume));
      ovVideo.muted = effectiveMuted;
    }
    const pct = Math.round(ovVideoVolume * 100);
    if (ovVideoMuteBtn) {
      ovVideoMuteBtn.setAttribute('aria-pressed', String(!effectiveMuted));
      ovVideoMuteBtn.setAttribute('aria-label', effectiveMuted ? 'Unmute video audio' : 'Mute video audio');
    }
    if (ovVideoVolSlider) ovVideoVolSlider.value = String(pct);
    if (ovVideoVolVal) ovVideoVolVal.textContent = pct + '%';
  }

  function toggleOvVideoMute() {
    if (ovVideoMuted && ovVideoVolume <= 0.01) ovVideoVolume = 0.8;
    ovVideoMuted = !ovVideoMuted;
    applyOvVideoAudio();
    try {
      localStorage.setItem(OV_VID_MUTED_KEY, ovVideoMuted ? '1' : '0');
      localStorage.setItem(OV_VID_VOL_KEY, String(ovVideoVolume));
    } catch (_) {}
  }

  function setOvVideoVolume(pct) {
    const vol = Math.max(0, Math.min(100, Number(pct) || 0)) / 100;
    ovVideoVolume = vol;
    ovVideoMuted = vol <= 0.001;
    applyOvVideoAudio();
    try {
      localStorage.setItem(OV_VID_MUTED_KEY, ovVideoMuted ? '1' : '0');
      localStorage.setItem(OV_VID_VOL_KEY, String(ovVideoVolume));
    } catch (_) {}
  }

  function setInfoOpen(open) {
    if (!ovInfoPopover || !ovInfoBtn) return;
    const on = !!open;
    ovInfoPopover.classList.toggle('hidden', !on);
    ovInfoBtn.setAttribute('aria-expanded', String(on));
  }

  function handleOverlayStageKeyDown(e) {
    if (!overlayScreen || overlayScreen.classList.contains('hidden')) return;
    if (binDialog && !binDialog.classList.contains('hidden')) return;
    if (packDialog && !packDialog.classList.contains('hidden')) return;

    if (ovSettingsDialog && !ovSettingsDialog.classList.contains('hidden')) {
      if (recordingKbAction) {
        e.preventDefault();
        e.stopPropagation();
        if (e.key === 'Escape') {
      if (e._sfxHandled || (e.target && e.target.closest && e.target.closest('.ed-scrub-edit'))) return;
          recordingKbAction = null;
          renderOvKeybinds();
          return;
        }
        const combo = normalizeKeyCombo(e);
        if (!combo) return;
        OV_KEYBIND_DEFS.forEach(d => {
          if (d.id !== recordingKbAction && ovKeybinds[d.id] === combo) {
            ovKeybinds[d.id] = ovKeybinds[recordingKbAction];
          }
        });
        ovKeybinds[recordingKbAction] = combo;
        recordingKbAction = null;
        saveOvKeybinds();
        renderOvKeybinds();
        return;
      }
      if (e.key === 'Escape') {
      if (e._sfxHandled || (e.target && e.target.closest && e.target.closest('.ed-scrub-edit'))) return;
        e.preventDefault();
        e.stopPropagation();
        closeOvSettings();
        return;
      }
      return;
    }

    const active = document.activeElement;
    if (active && (active.tagName === 'TEXTAREA' || active.tagName === 'SELECT' || active.isContentEditable ||
      (active.tagName === 'INPUT' && active.type !== 'range'))) return;

    const combo = normalizeKeyCombo(e);
    if (!combo) return;

    let match = OV_KEYBIND_DEFS.find(d => (ovKeybinds[d.id] || d.def) === combo);
    if (!match && combo === 'Delete') {
      const delBind = ovKeybinds.deleteClip || 'Backspace';
      if (delBind === 'Backspace' || delBind === 'Delete') {
        match = OV_KEYBIND_DEFS.find(d => d.id === 'deleteClip');
      }
    }
    if (!match) {
      // Suppress legacy hardcoded timeline.js defaults when user rebound them in Stage Settings
      const shadowedDefault = OV_KEYBIND_DEFS.some(d => d.def === combo && (ovKeybinds[d.id] || d.def) !== combo);
      if (shadowedDefault) {
        e.preventDefault();
        e._sfxHandled = true;
      }
      return;
    }

    e.preventDefault();
    e._sfxHandled = true;
    runOverlayAction(match.id);
  }

  function setComboMenuOpen(open) {
    if (!ovComboMenu || !ovComboBtn) return;
    const on = !!open;
    ovComboMenu.classList.toggle('hidden', !on);
    ovComboBtn.setAttribute('aria-expanded', String(on));
    if (!on) resetVariantRemove();
  }

  function binsStore() {
    if (!state.bins || typeof state.bins !== 'object' || Array.isArray(state.bins)) state.bins = { text: [], overlay: [], motion: [] };
    BIN_CATS.forEach(c => { if (!Array.isArray(state.bins[c.id])) state.bins[c.id] = []; });
    return state.bins;
  }

  function binSet(cat) {
    const resolved = (STAGES[cat] && STAGES[cat].isCustom) ? 'overlay' : cat;
    return new Set(binsStore()[resolved] || []);
  }

  function removedStore() {
    if (!Array.isArray(state.removed)) state.removed = [];
    return state.removed;
  }

  function binCatsOf(name) {
    return BIN_CATS.filter(c => (binsStore()[c.id] || []).indexOf(name) >= 0).map(c => c.id);
  }

  function stageRailIds() {
    const def = activeStage();
    return def ? stageEvents(def).map(e => e.id) : [];
  }

  function chipsHidden(id) { return stageStore(stageKey).hiddenChips.indexOf(id) >= 0; }

  function cueMuted(id) { return stageStore(stageKey).muted.indexOf(id) >= 0; }

  function toggleChip(id) {
    const store = stageStore(stageKey);
    const at = store.hiddenChips.indexOf(id);
    if (at >= 0) store.hiddenChips.splice(at, 1);
    else store.hiddenChips.push(id);
    persist();
    renderOvRail();
    renderOvCues();
  }

  function toggleMute(id) {
    const store = stageStore(stageKey);
    const at = store.muted.indexOf(id);
    if (at >= 0) store.muted.splice(at, 1);
    else store.muted.push(id);
    persist();
    renderOvRail();
    syncTimelineToCurrentStage();
  }

  function toggleAllChips() {
    const store = stageStore(stageKey);
    const ids = stageRailIds();
    const all = ids.length > 0 && ids.every(id => store.hiddenChips.indexOf(id) >= 0);
    store.hiddenChips = all ? [] : ids.slice();
    persist();
    renderOvRail();
    renderOvCues();
    toast(all ? 'All chips shown' : 'All chips hidden');
  }

  function toggleAllMute() {
    const store = stageStore(stageKey);
    const ids = stageRailIds();
    const all = ids.length > 0 && ids.every(id => store.muted.indexOf(id) >= 0);
    store.muted = all ? [] : ids.slice();
    persist();
    renderOvRail();
    syncTimelineToCurrentStage();
    toast(all ? 'Cue audio back on' : 'All cues muted');
  }

  function starsStore() {
    if (!Array.isArray(state.stars)) state.stars = [];
    return state.stars;
  }

  function isStarred(name) {
    return starsStore().indexOf(name) >= 0;
  }

  function toggleStar(name) {
    if (!name) return;
    const stars = starsStore();
    const at = stars.indexOf(name);
    if (at >= 0) stars.splice(at, 1);
    else stars.push(name);
    persist();
    renderOvTiles();
    toast(at >= 0 ? shortSound(name) + ' unstarred' : shortSound(name) + ' starred');
  }

  function openBinDialog(input, fromCat) {
    const sounds = (Array.isArray(input) ? input : [input]).filter(Boolean);
    if (!sounds.length) return;
    binPending = { sounds: sounds, fromCat: fromCat || 'text' };
    binTitle.textContent = sounds.length === 1 ? 'Bin ' + shortSound(sounds[0]) + '?' : 'Bin ' + sounds.length + ' sounds?';
    binAll.checked = false;
    binAllPrev = null;
    binCats.querySelectorAll('input').forEach(inp => {
      inp.disabled = false;
      inp.checked = inp.value === binPending.fromCat;
      inp.closest('.bin-cat').classList.remove('is-locked');
    });
    binConfirmBtn.textContent = sounds.length === 1 ? 'Bin it' : 'Bin ' + sounds.length;
    binDialog.classList.remove('hidden');
    binConfirmBtn.focus();
  }

  function setBinEntirely(on) {
    const inputs = Array.from(binCats.querySelectorAll('input'));
    if (on) {
      if (!binAllPrev) binAllPrev = inputs.map(inp => inp.checked);
      inputs.forEach(inp => { inp.checked = true; inp.disabled = true; inp.closest('.bin-cat').classList.add('is-locked'); });
    } else {
      inputs.forEach(inp => {
        inp.disabled = false;
        inp.checked = binAllPrev ? binAllPrev[inputs.indexOf(inp)] : false;
        inp.closest('.bin-cat').classList.remove('is-locked');
      });
      binAllPrev = null;
    }
    if (binPending) {
      const n = binPending.sounds.length;
      binConfirmBtn.textContent = on ? 'Remove entirely' : (n === 1 ? 'Bin it' : 'Bin ' + n);
    }
  }

  function closeBinDialog() {
    binDialog.classList.add('hidden');
    binPending = null;
  }

  function dropPicks(key, sound) {
    const store = stageStore(key);
    [store.picks].concat(store.variants.map(v => v.picks)).forEach(picks => {
      Object.keys(picks).forEach(eventId => { if (picks[eventId] === sound) delete picks[eventId]; });
    });
  }

  function dropDeckSound(sound) {
    const s = state.session;
    if (!s || s.ended || !Array.isArray(s.deck)) return;
    for (let i = s.deck.length - 1; i > s.index; i--) {
      if (s.deck[i].sound === sound) s.deck.splice(i, 1);
    }
  }

  function binSound(input, cats, entirely) {
    const sounds = (Array.isArray(input) ? input : [input]).filter(Boolean);
    if (!sounds.length || !cats.length) return;
    const bins = binsStore();
    sounds.forEach(sound => {
      cats.forEach(cat => {
        if (BIN_CATS.some(c => c.id === cat) && bins[cat].indexOf(sound) < 0) bins[cat].push(sound);
      });
      if (entirely && removedStore().indexOf(sound) < 0) removedStore().push(sound);
      if (cats.indexOf('overlay') >= 0) {
        Object.keys(STAGES).forEach(k => { if (stageCategoryOf(k) === 'overlay') dropPicks(k, sound); });
      }
      if (cats.indexOf('motion') >= 0) {
        Object.keys(STAGES).forEach(k => { if (stageCategoryOf(k) === 'motion') dropPicks(k, sound); });
      }
      if (cats.indexOf('text') >= 0) dropDeckSound(sound);
      ovSelected.delete(sound);
    });
    persist();
    updateStartMeta();
    renderOvCues();
    renderOvTiles();
    renderStageReports();
    const catLabel = cats.map(c => (BIN_CATS.find(x => x.id === c) || {}).label || c).join(' + ');
    toast((sounds.length === 1 ? shortSound(sounds[0]) : sounds.length + ' sounds') +
      (entirely ? ' removed entirely' : ' binned for ' + catLabel));
  }

  function unbinSound(sound, cat) {
    const bins = binsStore();
    const cats = cat ? [cat] : binCatsOf(sound);
    cats.forEach(c => { bins[c] = (bins[c] || []).filter(n => n !== sound); });
    state.removed = removedStore().filter(n => n !== sound);
    persist();
    updateStartMeta();
    renderOvTiles();
    renderStageReports();
    toast(shortSound(sound) + ' restored');
  }

  let lastSyncBucket = -1;
  let lastSyncStage = '';
  let lastSyncEventId = '';

  function computeStageEventWindows(def) {
    const map = new Map();
    if (!def) return map;
    const evs = stageEvents(def);
    const dur = Number(def.durationSec) || 7;
    const isLongOrCustom = !!(def.isCustom || dur > 8);
    const w = def.width || 1080;
    const h = def.height || 1920;
    evs.forEach((ev, idx) => {
      const t0 = Number(ev.t) || 0;
      const settle = ev.settle != null ? Number(ev.settle) : t0 + 0.18;
      let start = Math.max(0, t0 - (isLongOrCustom ? 0.3 : 0.2));
      let end = isLongOrCustom
        ? Math.min(dur, Math.max(settle + 1.8, t0 + 2.0))
        : dur + 0.25;
      if (isLongOrCustom) {
        for (let j = idx + 1; j < evs.length; j++) {
          const nxt = evs[j];
          const nt = Number(nxt.t) || 0;
          if (nt <= t0 + 0.35) continue;
          if (nxt.motionType === 'impact' && nt < end) {
            end = Math.max(t0 + 0.5, nt - 0.04);
            break;
          }
        }
      }
      let areaFrac = 0;
      if (Array.isArray(ev.zone) && ev.zone.length === 4) {
        areaFrac = Math.max(0, (ev.zone[2] - ev.zone[0]) * (ev.zone[3] - ev.zone[1])) / (w * h);
      }
      const isFullFrame = isLongOrCustom && (ev.motionType === 'impact' || areaFrac >= 0.78);
      map.set(ev.id, { start, end, beat: t0, isFullFrame, isLongOrCustom });
    });
    return map;
  }

  let ovLastSyncSec = 0;

  function syncOnscreenStageElements(t, force) {
    const sec = Number.isFinite(t) ? t : (Number.isFinite(ovLastSyncSec) ? ovLastSyncSec : ((ovVideo && Number.isFinite(ovVideo.currentTime)) ? ovVideo.currentTime : 0));
    ovLastSyncSec = sec;
    const bucket = Math.round(sec * 12);
    if (!force && bucket === lastSyncBucket && stageKey === lastSyncStage && ovEventId === lastSyncEventId) return;
    lastSyncBucket = bucket;
    lastSyncStage = stageKey;
    lastSyncEventId = ovEventId;

    if (ovHits) {
      const children = ovHits.children;
      for (let i = 0; i < children.length; i++) {
        const btn = children[i];
        const isSel = btn.dataset.event === ovEventId;
        const inWin = sec >= (btn._tStart || 0) && sec <= (btn._tEnd || 0);
        const nearSel = isSel && (!btn._isLong || Math.abs(sec - (btn._tBeat || 0)) <= 2.2);
        const visible = inWin || nearSel;
        btn.classList.toggle('is-offscreen', !visible);
      }
    }
    if (ovCues) {
      const children = ovCues.children;
      for (let i = 0; i < children.length; i++) {
        const wrap = children[i];
        const isSel = wrap.dataset.event === ovEventId;
        const inWin = sec >= (wrap._tStart || 0) && sec <= (wrap._tEnd || 0);
        const nearSel = isSel && (!wrap._isLong || Math.abs(sec - (wrap._tBeat || 0)) <= 2.2);
        wrap.classList.toggle('is-offscreen', !(inWin || nearSel));
      }
    }
    if (ovRail) {
      const cells = ovRail.children;
      for (let i = 0; i < cells.length; i++) {
        const cell = cells[i];
        const inWin = sec >= (cell._tStart || 0) && sec <= (cell._tEnd || 0);
        cell.classList.toggle('is-onscreen', inWin);
      }
    }
    if (ovMark && ovMark._hasZone) {
      if (ovMark._isLong) {
        const inMarkWin = (sec >= (ovMark._tStart || 0) - 0.25 && sec <= (ovMark._tEnd || 0) + 0.35) ||
          Math.abs(sec - (ovMark._tBeat || 0)) <= 2.2;
        ovMark.hidden = !inMarkWin;
      } else {
        ovMark.hidden = false;
      }
    }
  }

  function buildTubeCapsulePath(points, radius) {
    if (!Array.isArray(points) || points.length < 2) return '';
    const r = Math.max(8, Number(radius) || 24);
    const leftPts = [];
    const rightPts = [];
    for (let i = 0; i < points.length; i++) {
      const p = points[i];
      const pPrev = points[Math.max(0, i - 1)];
      const pNext = points[Math.min(points.length - 1, i + 1)];
      const tx = pNext[0] - pPrev[0];
      const ty = pNext[1] - pPrev[1];
      const len = Math.hypot(tx, ty) || 1;
      const nx = -ty / len;
      const ny = tx / len;
      leftPts.push([p[0] + nx * r, p[1] + ny * r]);
      rightPts.push([p[0] - nx * r, p[1] - ny * r]);
    }
    const fmt = pt => pt[0].toFixed(1) + ',' + pt[1].toFixed(1);
    const lastL = leftPts[leftPts.length - 1];
    const lastR = rightPts[rightPts.length - 1];
    const firstR = rightPts[0];
    const firstL = leftPts[0];
    let d = 'M ' + fmt(firstL);
    for (let i = 1; i < leftPts.length; i++) d += ' L ' + fmt(leftPts[i]);
    d += ' A ' + r + ',' + r + ' 0 0,1 ' + fmt(lastR);
    for (let i = rightPts.length - 2; i >= 0; i--) d += ' L ' + fmt(rightPts[i]);
    d += ' A ' + r + ',' + r + ' 0 0,1 ' + fmt(firstL) + ' Z';
    return d;
  }

  function ovSetMark(eventId) {
    const def = activeStage();
    const ev = def && (def.events || []).find(e => e.id === eventId);
    const zone = ev && ev.zone;
    if (!zone) {
      ovMark._hasZone = false;
      ovMark.hidden = true;
      return;
    }
    const winMap = computeStageEventWindows(def);
    const win = winMap.get(eventId) || { start: 0, end: 9999, beat: ev.t || 0, isLongOrCustom: false };
    const [x0, y0, x1, y1] = zone;
    ovMark._hasZone = true;
    ovMark._tStart = win.start;
    ovMark._tEnd = win.end;
    ovMark._tBeat = win.beat;
    ovMark._isLong = win.isLongOrCustom;
    ovMark.hidden = false;
    const isCircle = ev.shape && ev.shape.kind === 'circle';
    const isTube = ev.shape && ev.shape.kind === 'tube' && Array.isArray(ev.shape.points) && ev.shape.points.length >= 2;
    ovMark.classList.toggle('is-circle', !!isCircle);
    ovMark.classList.toggle('is-shape', !!isTube);
    if (isTube) {
      const d = buildTubeCapsulePath(ev.shape.points, ev.shape.radius);
      const sw = Math.max(3, Math.round((def.width || 1080) * 0.0055));
      ovMark.style.left = '';
      ovMark.style.top = '';
      ovMark.style.width = '';
      ovMark.style.height = '';
      ovMark.innerHTML = '<svg class="ov-mark-svg" viewBox="0 0 ' + def.width + ' ' + def.height + '" preserveAspectRatio="none">' +
        '<path d="' + d + '" fill="none" stroke="#ffd75e" stroke-width="' + sw + '" stroke-linejoin="round" stroke-linecap="round"/></svg>';
    } else {
      ovMark.innerHTML = '';
      ovMark.style.left = (x0 / def.width * 100).toFixed(2) + '%';
      ovMark.style.top = (y0 / def.height * 100).toFixed(2) + '%';
      ovMark.style.width = ((x1 - x0) / def.width * 100).toFixed(2) + '%';
      ovMark.style.height = ((y1 - y0) / def.height * 100).toFixed(2) + '%';
    }
    syncOnscreenStageElements(ovLastSyncSec, true);
  }

  function ovWhere(zone, def) {
    def = def || activeStage();
    if (!zone || !def) return '';
    const cx = (zone[0] + zone[2]) / 2 / def.width;
    const cy = (zone[1] + zone[3]) / 2 / def.height;
    const h = cx < 0.34 ? 'left' : cx > 0.66 ? 'right' : 'center';
    const v = cy < 0.34 ? 'upper' : cy > 0.66 ? 'lower' : 'middle';
    if (v === 'middle' && h === 'center') return 'center';
    if (h === 'center') return v + ' center';
    if (v === 'middle') return h;
    return v + ' ' + h;
  }

  function ovSyncTime(t) {
    ovLastSyncSec = Number.isFinite(t) ? t : 0;
    ovScrub.value = String(Math.round(ovLastSyncSec * 1000));
    ovClock.textContent = ovLastSyncSec.toFixed(2) + 's';
    syncOnscreenStageElements(ovLastSyncSec, false);
  }

  function ovReady() { return ovLoaded || ovVideo.readyState >= 1; }

  function ovDuration() {
    const def = activeStage();
    const vd = ovVideo ? ovVideo.duration : NaN;
    if (Number.isFinite(vd) && vd > 0) return vd;
    return (def && Number.isFinite(def.durationSec) && def.durationSec > 0) ? def.durationSec : 7;
  }

  function syncTimelineToCurrentStage() {
    if (!window.SFX_TIMELINE || !window.SFX_TIMELINE.syncStageCues) return;
    const def = activeStage();
    if (!def) return;
    const store = stageStore(stageKey);
    const activeVar = activeVariantOf(store);
    window.SFX_TIMELINE.syncStageCues({
      stageKey: stageKey,
      variantId: activeVar ? activeVar.id : 'default',
      durationSec: def.durationSec || 7.0,
      fps: def.fps || 30,
      events: stageEvents(def),
      picks: store.picks || {},
      mutedIds: new Set(store.muted || [])
    });
    renderStageChrome();
  }

  function ovSeek(sec, opts) {
    const d = ovDuration();
    const clamped = Math.max(0, Math.min(d, sec));
    ovSyncTime(clamped);
    if (!(opts && opts.fromTimeline) && window.SFX_TIMELINE && window.SFX_TIMELINE.seek) {
      window.SFX_TIMELINE.seek(clamped, { fromVideo: true });
    }
    if (!ovReady()) return;
    ovVideo.currentTime = clamped;
  }

  function ovPause(opts) {
    ovPlaying = false;
    if (ovRaf) { cancelAnimationFrame(ovRaf); ovRaf = 0; }
    if (!ovVideo.paused) ovVideo.pause();
    ovPlayBtn.textContent = 'Play';
    if (!(opts && opts.fromTimeline) && window.SFX_TIMELINE && window.SFX_TIMELINE.pause) {
      window.SFX_TIMELINE.pause({ fromVideo: true });
    }
  }

  function ovShowHold() {
    const d = ovDuration();
    if (!ovReady() || !d) { ovHoldPending = true; return; }
    ovPause();
    const isCustom = !!(STAGES[stageKey] && STAGES[stageKey].isCustom);
    const holdT = isCustom ? 0 : (stageKey === 'motion' ? Math.max(0, d - 0.25) : Math.max(0, d - 0.04));
    ovVideo.currentTime = holdT;
    ovSyncTime(holdT);
    if (window.SFX_TIMELINE && window.SFX_TIMELINE.seek) {
      window.SFX_TIMELINE.seek(holdT, { fromVideo: true });
    }
  }

  function ovPlay(opts) {
    if (!ovReady()) return;
    const d = ovDuration();
    if (ovVideo.currentTime >= d - 0.05) {
      ovVideo.currentTime = 0;
      ovFired = new Set();
    }
    const sheet = stageCueSheet();
    if (sheet) sheet.cues.forEach(c => { if (c.sound && c.playAt <= ovVideo.currentTime + 0.01) ovFired.add(c.eventId); });
    ovPlaying = true;
    ovPlayBtn.textContent = 'Pause';
    if (!(opts && opts.fromTimeline) && window.SFX_TIMELINE && window.SFX_TIMELINE.play) {
      window.SFX_TIMELINE.seek(ovVideo.currentTime, { fromVideo: true });
      window.SFX_TIMELINE.play({ fromVideo: true });
    }
    const p = ovVideo.play();
    if (p && typeof p.catch === 'function') p.catch(() => { if (!document.hidden) ovPause(); });
    ovRaf = requestAnimationFrame(ovLoop);
  }

  function ovLoop() {
    if (!ovPlaying) return;
    const t = ovVideo.currentTime;
    ovSyncTime(t);
    const tlPlaying = !!(window.SFX_TIMELINE && window.SFX_TIMELINE.getState && window.SFX_TIMELINE.getState().isPlaying);
    const sheet = !tlPlaying ? stageCueSheet() : null;
    if (sheet) {
      const muted = new Set(stageStore(stageKey).muted);
      sheet.cues.forEach(c => {
        if (!c.sound || ovFired.has(c.eventId)) return;
        if (t >= c.playAt - 0.005) {
          ovFired.add(c.eventId);
          if (muted.has(c.eventId)) return;
          const a = audioMap.get(c.sound);
          if (a) playAudio(a, c.sound, () => {});
        }
      });
    }
    ovRaf = requestAnimationFrame(ovLoop);
  }

  function stopOverlayPlayback() {
    ovPause();
    ovFired = new Set();
    if (ovDrag) ovEndDrag();
  }

  function selectOverlayElement(id) {
    ovEventId = id;
    Array.from(ovRail.children).forEach(cell => {
      const match = cell.dataset.event === id;
      cell.classList.toggle('is-selected', match);
      const btn = cell.querySelector('.ov-num');
      if (btn) btn.setAttribute('aria-pressed', String(match));
    });
    Array.from(ovHits.children).forEach(btn => btn.setAttribute('aria-pressed', String(btn.dataset.event === id)));
    ovSetMark(id);
    renderOvTiles();
    renderOvCues();
  }

  function ensureBeatAtTime(timeSec) {
    const def = activeStage();
    if (!def) return null;
    if (!Array.isArray(def.events)) def.events = [];
    const t = Number(Math.max(0, Math.min(def.durationSec || 7, timeSec || 0)).toFixed(2));
    const n = def.events.length + 1;
    const w = def.width || 1080;
    const h = def.height || 1920;
    const ev = {
      id: 'beat-' + randId(''),
      t,
      settle: Number(Math.min(def.durationSec || t + 0.18, t + 0.18).toFixed(2)),
      label: 'Beat ' + n + ' (' + t.toFixed(2) + 's)',
      motionType: 'pop-in',
      zone: [Math.round(w * 0.2), Math.round(h * 0.25), Math.round(w * 0.8), Math.round(h * 0.75)],
      note: 'Added beat at ' + t.toFixed(2) + 's.'
    };
    def.events.push(ev);
    def.events.sort((a, b) => a.t - b.t);
    ovEventId = ev.id;
    if (STAGES[stageKey] && STAGES[stageKey].isCustom) {
      saveCustomVideoStage(stageKey, def);
    }
    return ev;
  }

  function assignOverlaySound(eventId, sound) {
    if (!sound) return;
    const def = activeStage();
    let targetId = eventId;
    if (!targetId || targetId === '__playhead__' || !def || !(def.events || []).some(e => e.id === targetId)) {
      const curT = (ovVideo && Number.isFinite(ovVideo.currentTime)) ? ovVideo.currentTime : 0;
      const created = ensureBeatAtTime(curT);
      if (!created) return;
      targetId = created.id;
      renderOvHits();
    }
    stageStore(stageKey).picks[targetId] = sound;
    persist();
    renderOvRail();
    renderOvCues();
    renderOvTiles();
    syncTimelineToCurrentStage();
    renderStageReports();
    previewSound(sound);
  }

  let variantArmed = null;
  let variantArmTimer = 0;

  function resetVariantRemove() {
    variantArmed = null;
    clearTimeout(variantArmTimer);
    if (ovVariantRemove) ovVariantRemove.textContent = 'Remove';
  }

  function renderOvVariants() {
    const store = stageStore(stageKey);
    const cur = activeVariantOf(store);
    if (ovComboBadge) ovComboBadge.textContent = cur ? cur.label : 'A';
    if (!ovVariantChips) return;
    const def = activeStage();
    const totalEv = def ? stageEvents(def).length : 0;
    ovVariantChips.innerHTML = store.variants.map(v => {
      const isCur = v.id === store.activeVariant;
      const picksMap = isCur ? store.picks : (v.picks || {});
      const sounded = def ? stageEvents(def).filter(e => picksMap[e.id]).length : Object.keys(picksMap).length;
      return '<button type="button" class="ov-vchip" data-variant="' + esc(v.id) + '" aria-pressed="' + String(isCur) + '" aria-label="Combo ' + esc(v.label) + '">' +
        '<span>Combo ' + esc(v.label) + '</span>' +
        '<span class="mono" style="opacity:0.7;font-size:10px">' + sounded + '/' + totalEv + '</span>' +
      '</button>';
    }).join('');
    if (ovVariantAdd) ovVariantAdd.disabled = store.variants.length >= 12;
    if (ovVariantRemove) ovVariantRemove.disabled = store.variants.length < 2;
    resetVariantRemove();
  }

  function refreshStageAfterVariant() {
    persist();
    renderOvVariants();
    renderOvRail();
    renderOvTiles();
    renderOvCues();
    syncTimelineToCurrentStage();
    renderStageReports();
  }

  function switchVariant(id) {
    const store = stageStore(stageKey);
    if (!id || id === store.activeVariant) { setComboMenuOpen(false); return; }
    const target = store.variants.find(v => v.id === id);
    if (!target) return;
    const cur = activeVariantOf(store);
    if (cur) cur.picks = Object.assign({}, store.picks);
    store.activeVariant = target.id;
    store.picks = Object.assign({}, target.picks);
    stopOverlayPlayback();
    refreshStageAfterVariant();
    setComboMenuOpen(false);
    toast('Auditioning variant ' + target.label);
  }

  function addVariant() {
    const store = stageStore(stageKey);
    if (store.variants.length >= 12) { toast('12 combos is the limit'); return; }
    const cur = activeVariantOf(store);
    if (cur) cur.picks = Object.assign({}, store.picks);
    const used = new Set(store.variants.map(v => v.label));
    const letter = VARIANT_LETTERS.find(L => !used.has(L)) || '';
    const v = { id: randId('v-'), label: letter, picks: Object.assign({}, store.picks) };
    store.variants.push(v);
    store.activeVariant = v.id;
    store.picks = Object.assign({}, v.picks);
    refreshStageAfterVariant();
    toast('Variant ' + letter + ' added' + (cur ? ' — copy of ' + cur.label : '') + '.');
  }

  function removeVariant() {
    const store = stageStore(stageKey);
    if (store.variants.length < 2) return;
    const cur = activeVariantOf(store);
    if (!cur) return;
    if (variantArmed !== cur.id) {
      variantArmed = cur.id;
      ovVariantRemove.textContent = 'Remove ' + cur.label + '?';
      clearTimeout(variantArmTimer);
      variantArmTimer = setTimeout(resetVariantRemove, 3000);
      toast('Click Remove again to drop variant ' + cur.label);
      return;
    }
    const idx = store.variants.indexOf(cur);
    store.variants.splice(idx, 1);
    const next = store.variants[Math.min(idx, store.variants.length - 1)];
    store.activeVariant = next.id;
    store.picks = Object.assign({}, next.picks);
    refreshStageAfterVariant();
    toast('Variant ' + cur.label + ' removed');
  }

  function ovPointInFrame(x, y) {
    const r = ovFrame.getBoundingClientRect();
    return x >= r.left && x <= r.right && y >= r.top && y <= r.bottom;
  }

  function ovEndDrag() {
    if (!ovDrag) return;
    ovDrag.tile.classList.remove('dragging');
    if (ovDrag.ghost) ovDrag.ghost.remove();
    ovMark.classList.remove('hot');
    ovDrag = null;
  }

  function stageCueSheet() {
    const def = activeStage();
    if (!def || !OV) return null;
    return OV.cueSheet(def, stageStore(stageKey).picks, CATALOG);
  }

  const ICON_EYE = '<svg class="ic-on" viewBox="0 0 24 24" aria-hidden="true"><path d="M2.5 12S6 6.2 12 6.2 21.5 12 21.5 12 18 17.8 12 17.8 2.5 12 2.5 12Z"/><circle cx="12" cy="12" r="2.8"/></svg>' +
    '<svg class="ic-off" viewBox="0 0 24 24" aria-hidden="true"><path d="M2.5 12S6 6.2 12 6.2 21.5 12 21.5 12 18 17.8 12 17.8 2.5 12 2.5 12Z"/><circle cx="12" cy="12" r="2.8"/><path d="M3.5 3.5l17 17"/></svg>';
  const ICON_SOUND = '<svg class="ic-on" viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9.5h3.2L12 5.5v13L7.2 14.5H4z"/><path d="M15.5 9a4.2 4.2 0 0 1 0 6"/><path d="M18 6.5a7.6 7.6 0 0 1 0 11"/></svg>' +
    '<svg class="ic-off" viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9.5h3.2L12 5.5v13L7.2 14.5H4z"/><path d="M16 9.5l5 5M21 9.5l-5 5"/></svg>';

  function renderOvRail() {
    const def = activeStage();
    ovRail.innerHTML = '';
    if (!def) { syncStageToggles(); return; }
    const winMap = computeStageEventWindows(def);
    const picks = stageStore(stageKey).picks || {};
    stageEvents(def).forEach((ev, i) => {
      const hidden = chipsHidden(ev.id);
      const muted = cueMuted(ev.id);
      const assigned = picks[ev.id];
      const win = winMap.get(ev.id) || { start: 0, end: 9999, beat: ev.t || 0, isLongOrCustom: false };
      const cell = document.createElement('div');
      cell.className = 'ov-el' + (assigned ? ' has-sfx' : '') + (ev.id === ovEventId ? ' is-selected' : '');
      cell.dataset.event = ev.id;
      cell._tStart = win.start;
      cell._tEnd = win.end;
      cell._tBeat = win.beat;
      const tip = (i + 1) + ' · ' + ev.label + (assigned ? ' · SFX: ' + shortSound(assigned) : '');
      cell.innerHTML =
        '<button type="button" class="ov-num" data-event="' + ev.id + '" title="' + esc(tip) + '" aria-label="' + esc(tip) + '" aria-pressed="' + String(ev.id === ovEventId) + '">' + (i + 1) + '</button>' +
        '<div class="ov-el-toggles">' +
          '<button type="button" class="ov-el-toggle" data-ov-eye="' + ev.id + '" aria-pressed="' + String(!hidden) + '" aria-label="Chip on ' + esc(ev.label) + '" title="' + (hidden ? 'Show chip' : 'Hide chip') + '">' + ICON_EYE + '</button>' +
          '<button type="button" class="ov-el-toggle" data-ov-mute="' + ev.id + '" aria-pressed="' + String(!muted) + '" aria-label="Cue on ' + esc(ev.label) + '" title="' + (muted ? 'Unmute cue' : 'Mute cue') + '">' + ICON_SOUND + '</button>' +
        '</div>';
      cell.querySelector('.ov-num').addEventListener('click', () => focusStageElement(ev));
      cell.querySelector('[data-ov-eye]').addEventListener('click', () => toggleChip(ev.id));
      cell.querySelector('[data-ov-mute]').addEventListener('click', () => toggleMute(ev.id));
      ovRail.appendChild(cell);
    });
    syncStageToggles();
    syncOnscreenStageElements(ovVideo ? ovVideo.currentTime : 0, true);
  }

  function syncStageToggles() {
    const store = stageStore(stageKey);
    const ids = stageRailIds();
    const allHidden = ids.length > 0 && ids.every(id => store.hiddenChips.indexOf(id) >= 0);
    const allMuted = ids.length > 0 && ids.every(id => store.muted.indexOf(id) >= 0);
    const hideLabel = ovHideAll.querySelector('span');
    const muteLabel = ovMuteAll.querySelector('span');
    if (hideLabel) hideLabel.textContent = allHidden ? 'Show all' : 'Hide all';
    if (muteLabel) muteLabel.textContent = allMuted ? 'Unmute all' : 'Mute all';
    ovHideAll.classList.toggle('all-off', allHidden);
    ovMuteAll.classList.toggle('all-off', allMuted);
  }

  function focusStageElement(ev) {
    ovPause();
    selectOverlayElement(ev.id);
    ovSeek(ev.settle != null ? ev.settle : ev.t);
  }

  function renderOvHits() {
    ovHits.innerHTML = '';
    const def = activeStage();
    if (!def) return;
    const winMap = computeStageEventWindows(def);
    stageEvents(def).forEach(ev => {
      const zone = ev.zone;
      if (!zone) return;
      const win = winMap.get(ev.id) || { start: 0, end: 9999, beat: ev.t || 0, isFullFrame: false, isLongOrCustom: false };
      const [x0, y0, x1, y1] = zone;
      const isCircle = ev.shape && ev.shape.kind === 'circle';
      const isTube = ev.shape && ev.shape.kind === 'tube' && Array.isArray(ev.shape.points) && ev.shape.points.length >= 2;
      if (isTube) {
        const wrap = document.createElement('div');
        wrap.className = 'ov-hit is-shape';
        wrap.dataset.event = ev.id;
        wrap._tStart = win.start;
        wrap._tEnd = win.end;
        wrap._tBeat = win.beat;
        wrap._isLong = win.isLongOrCustom;
        wrap.setAttribute('aria-pressed', String(ev.id === ovEventId));
        const d = buildTubeCapsulePath(ev.shape.points, ev.shape.radius);
        const sw = Math.max(2, Math.round((def.width || 1080) * 0.0032));
        const dash = Math.round(sw * 3.5) + ' ' + Math.round(sw * 2.4);
        wrap.innerHTML = '<svg class="ov-hit-svg" viewBox="0 0 ' + def.width + ' ' + def.height + '" preserveAspectRatio="none">' +
          '<path class="ov-hit-path" d="' + d + '" stroke-width="' + sw + '" stroke-dasharray="' + dash + '"><title>' + esc(ev.label) + '</title></path></svg>';
        const pathEl = wrap.querySelector('.ov-hit-path');
        pathEl.setAttribute('role', 'button');
        pathEl.setAttribute('tabindex', '0');
        pathEl.setAttribute('aria-label', 'Select ' + ev.label);
        pathEl.addEventListener('click', () => focusStageElement(ev));
        pathEl.addEventListener('keydown', e => {
          if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); focusStageElement(ev); }
        });
        ovHits.appendChild(wrap);
        return;
      }
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'ov-hit' + (win.isFullFrame ? ' is-fullframe' : '') + (isCircle ? ' is-circle' : '');
      btn.dataset.event = ev.id;
      btn._tStart = win.start;
      btn._tEnd = win.end;
      btn._tBeat = win.beat;
      btn._isLong = win.isLongOrCustom;
      btn.style.left = (x0 / def.width * 100).toFixed(2) + '%';
      btn.style.top = (y0 / def.height * 100).toFixed(2) + '%';
      btn.style.width = ((x1 - x0) / def.width * 100).toFixed(2) + '%';
      btn.style.height = ((y1 - y0) / def.height * 100).toFixed(2) + '%';
      btn.title = ev.label;
      btn.setAttribute('aria-label', 'Select ' + ev.label);
      btn.setAttribute('aria-pressed', String(ev.id === ovEventId));
      btn.addEventListener('click', () => focusStageElement(ev));
      ovHits.appendChild(btn);
    });
    syncOnscreenStageElements(ovVideo ? ovVideo.currentTime : 0, true);
  }

  function buildKindOptions() {
    if (!ovKind) return;
    const binned = binSet(stageBinKey(stageKey));
    const counts = {};
    let live = 0;
    let starred = 0;
    let ownCount = 0;
    let reelsCount = 0;
    let quarantineCount = 0;
    let class1Count = 0;
    let class2Count = 0;
    SOUNDS.forEach(name => {
      if (binned.has(name)) return;
      live++;
      if (isStarred(name)) starred++;
      if (name.startsWith('own-')) ownCount++;
      if (name.startsWith('reels/')) reelsCount++;
      const s = (CATALOG.sounds || {})[name];
      if (s && String(s.origin || '').startsWith('quarantine_')) quarantineCount++;
      const tier = selectionPick(name);
      if (tier === 'class1') class1Count++;
      else if (tier === 'class2') class2Count++;
      const kind = s && s.kind;
      if (kind) counts[kind] = (counts[kind] || 0) + 1;
    });
    const kinds = Object.keys(counts).sort();
    if (ovKindFilter !== 'element' && ovKindFilter !== 'all' && ovKindFilter !== 'starred' && ovKindFilter !== 'own' && ovKindFilter !== 'reels' && ovKindFilter !== 'quarantine' && ovKindFilter !== 'class1' && ovKindFilter !== 'class2' && kinds.indexOf(ovKindFilter) < 0) ovKindFilter = 'element';
    const opts = ['<option value="element">For this element</option>',
      '<option value="all">All sounds · ' + live + '</option>',
      '<option value="starred">Starred · ' + starred + '</option>',
      '<option value="class1">1st Class SFX · ' + class1Count + '</option>',
      '<option value="class2">2nd Class SFX · ' + class2Count + '</option>',
      '<option value="own">Own sounds · ' + ownCount + '</option>',
      '<option value="reels">Reels SFX · ' + reelsCount + '</option>',
      '<option value="quarantine">Quarantine SFX · ' + quarantineCount + '</option>'];
    kinds.forEach(k => {
      opts.push('<option value="' + esc(k) + '">' + esc(KIND_LABEL[k] || k) + ' · ' + counts[k] + '</option>');
    });
    ovKind.innerHTML = opts.join('');
    ovKind.value = ovKindFilter;
  }

  function togglePick(name, on) {
    if (!name) return;
    if (on) ovSelected.add(name); else ovSelected.delete(name);
    syncSelectBar();
  }

  function syncSelectBar() {
    const show = ovKindFilter !== 'element' && ovRows.length > 0;
    ovSelectBar.hidden = !show;
    if (!show) return;
    const all = ovRows.every(name => ovSelected.has(name));
    ovSelectAll.textContent = all ? 'Deselect all' : 'Select all';
    ovSelectCount.textContent = ovSelected.size + ' selected';
    ovBinSelected.textContent = 'Bin ' + ovSelected.size;
    ovBinSelected.disabled = ovSelected.size === 0;
  }

  function renderOvTiles() {
    if (!ovTileList) return;
    ovTileList.innerHTML = '';
    const def = activeStage();
    if (!def || !OV) {
      ovTileList.innerHTML = '<div class="ov-empty">' + STAGES[stageKey].empty + '</div>';
      return;
    }
    const evs = stageEvents(def);
    const ev = def.events.find(e => e.id === ovEventId) || evs[0] || {
      id: '__playhead__',
      t: (ovVideo && Number.isFinite(ovVideo.currentTime)) ? ovVideo.currentTime : 0,
      motionType: 'pop-in',
      label: 'Current frame'
    };
    if (ev.id !== '__playhead__') ovEventId = ev.id;
    const binned = binSet(stageBinKey(stageKey));
    const res = OV.candidates({ overlay: def, event: ev, catalog: CATALOG, ratings: state.ratings, limit: SOUNDS.length, exclude: binned });
    const allCand = Array.isArray(res.all) ? res.all : [];
    const eligible = new Map(allCand.map((r, i) => [r.sound, i]));
    buildKindOptions();
    let rows;
    if (ovKindFilter === 'element') {
      rows = allCand.slice(0, 14);
      ovTileCount.textContent = (res.eligible || 0) + ' FIT';
    } else {
      const wanted = ovKindFilter;
      rows = Object.entries(CATALOG.sounds || {})
        .filter(([name, s]) => {
          if (binned.has(name)) return false;
          if (wanted === 'all') return true;
          if (wanted === 'starred') return isStarred(name);
          if (wanted === 'class1') return selectionPick(name) === 'class1';
          if (wanted === 'class2') return selectionPick(name) === 'class2';
          if (wanted === 'own') return name.startsWith('own-');
          if (wanted === 'reels') return name.startsWith('reels/');
          if (wanted === 'quarantine') return String(s.origin || '').startsWith('quarantine_');
          return s.kind === wanted;
        })
        .map(([name, s]) => ({
          sound: name,
          kind: s.kind,
          kindLabel: s.kindLabel,
          duration: Number(s.duration),
          rank: eligible.has(name) ? eligible.get(name) : Infinity
        }))
        .sort((a, b) => (a.rank - b.rank) || a.sound.localeCompare(b.sound));
      ovTileCount.textContent = rows.length + ' SHOWN';
    }
    const visible = new Set(rows.map(r => r.sound));
    Array.from(ovSelected).forEach(name => { if (!visible.has(name)) ovSelected.delete(name); });
    ovRows = rows.map(r => r.sound);
    ovTileList.classList.toggle('selectable', ovKindFilter !== 'element');
    syncSelectBar();
    if (!rows.length) {
      ovTileList.innerHTML = '<div class="ov-empty">' +
        (ovKindFilter === 'element' ? 'No sound matches this element.'
          : ovKindFilter === 'starred' ? 'No starred sounds yet. Tap a tile star to mark a strong candidate.'
          : 'Nothing left in this category.') + '</div>';
      return;
    }
    const selectable = ovKindFilter !== 'element';
    const picks = stageStore(stageKey).picks;
    rows.forEach(c => {
      const assigned = picks[ev.id] === c.sound;
      const fitsWindow = ovKindFilter === 'element' || eligible.has(c.sound);
      const starred = isStarred(c.sound);
      const tile = document.createElement('div');
      tile.className = 'ov-tile' + (assigned ? ' assigned' : '');
      tile.dataset.sound = c.sound;
      tile.innerHTML =
        (selectable
          ? '<input type="checkbox" class="ov-pick" data-ov-pick="' + esc(c.sound) + '"' + (ovSelected.has(c.sound) ? ' checked' : '') +
            ' aria-label="Select ' + esc(shortSound(c.sound)) + '">'
          : '') +
        '<button type="button" class="ov-tile-play" data-ov-play="' + esc(c.sound) + '" aria-label="Play ' + esc(shortSound(c.sound)) + '">' +
          '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5v14l11-7z"/></svg>' +
        '</button>' +
        '<div class="ov-tile-body" role="button" tabindex="0" aria-label="Bind ' + esc(shortSound(c.sound)) + ' to ' + esc(ev.label) + '">' +
          '<span class="ov-tile-name">' + esc(shortSound(c.sound)) + '</span>' +
          '<span class="ov-tile-kind">' +
            '<span class="ov-tile-kind-txt">' + esc(c.kindLabel || KIND_LABEL[c.kind] || '') + (assigned ? ' · on' : '') + '</span>' +
            '<span class="ov-tile-dur' + (fitsWindow ? '' : ' off') + '">' + (Number.isFinite(c.duration) ? c.duration.toFixed(2) + 's' : '') + '</span>' +
          '</span>' +
        '</div>' +
        '<button type="button" class="ov-star' + (starred ? ' on' : '') + '" data-ov-star="' + esc(c.sound) + '" aria-pressed="' + (starred ? 'true' : 'false') +
          '" aria-label="' + (starred ? 'Unstar ' : 'Star ') + esc(shortSound(c.sound)) + '" title="' + (starred ? 'Strong candidate' : 'Mark as a strong candidate') + '">' +
          '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3.5l2.7 5.5 6 .9-4.3 4.2 1 6-5.4-2.8-5.4 2.8 1-6L3.3 9.9l6-.9z"/></svg>' +
        '</button>' +
        '<button type="button" class="ov-bin" data-ov-bin="' + esc(c.sound) + '" aria-label="Bin ' + esc(shortSound(c.sound)) + '" title="Bin this sound">' +
          '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 7h16M9 7V5h6v2M6 7l1 13h10l1-13M10 11v5M14 11v5"/></svg>' +
        '</button>';
      tile.querySelector('.ov-tile-body').addEventListener('keydown', e => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          assignOverlaySound(ev.id, c.sound);
        }
      });
      ovTileList.appendChild(tile);
    });
  }

  function renderOvCues() {
    ovCues.innerHTML = '';
    const def = activeStage();
    if (!def) return;
    const store = stageStore(stageKey);
    const picks = store.picks;
    const winMap = computeStageEventWindows(def);
    stageEvents(def).forEach(ev => {
      const sound = picks[ev.id];
      const zone = ev.zone;
      if (!sound || !zone || store.hiddenChips.indexOf(ev.id) >= 0) return;
      const win = winMap.get(ev.id) || { start: 0, end: 9999, beat: ev.t || 0, isLongOrCustom: false };
      const wrap = document.createElement('div');
      wrap.className = 'ov-cue' + (ev.id === ovEventId ? ' sel' : '');
      wrap.dataset.event = ev.id;
      wrap._tStart = win.start;
      wrap._tEnd = win.end;
      wrap._tBeat = win.beat;
      wrap._isLong = win.isLongOrCustom;
      let cxPct = ((zone[0] + zone[2]) / 2) / def.width * 100;
      let cyPct = ((zone[1] + zone[3]) / 2) / def.height * 100;
      if (ev.shape && ev.shape.kind === 'tube' && Array.isArray(ev.shape.points) && ev.shape.points.length) {
        const midPt = ev.shape.points[Math.floor(ev.shape.points.length / 2)];
        cxPct = (midPt[0] / def.width) * 100;
        cyPct = (midPt[1] / def.height) * 100;
      }
      wrap.style.left = cxPct.toFixed(2) + '%';
      wrap.style.top = cyPct.toFixed(2) + '%';
      wrap.innerHTML =
        '<button type="button" class="ov-cue-dot" aria-label="Play ' + esc(shortSound(sound)) + ' for ' + esc(ev.label) + '" title="' + esc(shortSound(sound)) + '">' +
          '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5v14l11-7z"/></svg>' +
        '</button>' +
        '<button type="button" class="ov-cue-x" aria-label="Remove the sound from ' + esc(ev.label) + '" title="Remove sound">×</button>';
      wrap.querySelector('.ov-cue-dot').addEventListener('click', () => {
        selectOverlayElement(ev.id);
        previewSound(sound);
      });
      wrap.querySelector('.ov-cue-x').addEventListener('click', e => {
        e.stopPropagation();
        delete stageStore(stageKey).picks[ev.id];
        persist();
        renderOvRail();
        renderOvCues();
        renderOvTiles();
        syncTimelineToCurrentStage();
        renderStageReports();
      });
      ovCues.appendChild(wrap);
    });
    syncOnscreenStageElements(ovVideo ? ovVideo.currentTime : 0, true);
  }


  function buildReferenceLibraryPayload() {
    const keys = Object.keys(STAGES).filter(k => STAGES[k] && STAGES[k].def);
    let soundedCues = 0;
    const references = keys.map(k => {
      const entry = STAGES[k];
      const def = entry.def;
      const store = stageStore(k);
      const payload = buildStagePayload(k);
      const activeVar = activeVariantOf(store);
      const calByEvent = new Map();
      if (payload && Array.isArray(payload.timelineCalibration)) {
        payload.timelineCalibration.forEach(c => {
          if (c && c.eventId && !calByEvent.has(c.eventId)) calByEvent.set(c.eventId, c);
        });
      }
      const evMap = new Map(stageEvents(def).map(e => [e.id, e]));
      const cues = (payload ? payload.cues : []).filter(c => c.sound).map(c => {
        soundedCues++;
        const ev = evMap.get(c.eventId) || {};
        const cal = calByEvent.get(c.eventId);
        const sMeta = (CATALOG.sounds || {})[c.sound] || {};
        return {
          eventId: c.eventId,
          label: c.label,
          motionType: c.motionType,
          shape: ev.shape ? ev.shape.kind : 'rect',
          zone: c.zone,
          circumstanceNote: ev.note || '',
          t: c.t,
          settle: ev.settle != null ? ev.settle : null,
          sound: c.sound,
          role: HOUSE_ROLE[sMeta.kind] || 'whoosh',
          path: 'tools/sfx-trainer/' + (c.path || sMeta.path || ''),
          onset_in_clip_s: cal ? cal.onset_in_clip_s : c.onsetSec,
          start_s: cal ? cal.start_s : c.playAt,
          offsetFromBeatSec: cal ? cal.offsetFromBeatSec : 0,
          offsetFrames: cal ? cal.offsetFrames : 0,
          gain_db: cal ? cal.gain_db : 0
        };
      });
      const defaultMode = stageCategoryOf(k) === 'motion' ? 'full-light-paper' : 'split-50-50';
      return {
        id: def.id || k,
        stageKey: k,
        label: def.label || k,
        category: stageCategoryOf(k),
        spatialMode: store.spatialMode || defaultMode,
        circumstance: store.circumstance || '',
        durationSec: Number(def.durationSec || 0),
        fps: def.fps || 30,
        resolution: (def.width || 1080) + 'x' + (def.height || 1920),
        suggestedSplits: Array.isArray(def.suggestedSplits) ? def.suggestedSplits : [],
        activeVariant: activeVar ? activeVar.label : 'A',
        cues,
        variants: payload ? payload.variants : []
      };
    });
    const capRefs = [];
    const capPicks = captionStore().picks || {};
    Object.keys(capPicks).forEach(animId => {
      const sound = capPicks[animId];
      if (!sound) return;
      soundedCues++;
      const anim = animationMeta(animId);
      const sMeta = (CATALOG.sounds || {})[sound] || {};
      const onset = Number(sMeta.onsetSec || 0);
      capRefs.push({
        id: 'caption-' + animId,
        stageKey: 'caption:' + animId,
        label: 'Caption · ' + anim.label,
        category: 'caption',
        spatialMode: capStyleId,
        animationFamily: anim.family || 'word',
        circumstance: 'Kinetic caption animation (' + anim.id + ', style ' + capStyleId + ')',
        durationSec: Number((CAP_OFFSET + (anim.durationMs || 420) / 1000 + 0.5).toFixed(2)),
        fps: 30,
        resolution: 'caption-stage',
        suggestedSplits: [],
        activeVariant: capStyleId,
        cues: [{
          eventId: 'cap-anim',
          label: anim.label,
          motionType: 'type-rise',
          shape: 'rect',
          zone: null,
          circumstanceNote: anim.note || '',
          t: CAP_OFFSET,
          settle: Number((CAP_OFFSET + (anim.durationMs || 420) / 1000).toFixed(2)),
          sound,
          role: HOUSE_ROLE[sMeta.kind] || 'punctuation',
          path: 'tools/sfx-trainer/' + (sMeta.path || ''),
          onset_in_clip_s: onset,
          start_s: Number(Math.max(0, CAP_OFFSET - onset).toFixed(3)),
          offsetFromBeatSec: 0,
          offsetFrames: 0,
          gain_db: 0
        }],
        variants: []
      });
    });
    const allRefs = references.concat(capRefs);
    const bins = buildBinsPayload();
    const removed = buildRemovedPayload();
    const starred = buildStarsPayload();
    const uniqExcluded = new Set(removed);
    Object.values(bins).forEach(arr => (arr || []).forEach(n => uniqExcluded.add(n)));
    const binnedCount = uniqExcluded.size;
    return {
      schemaVersion: 'sfx-ref-library/v1',
      targetLibrarySize: 100,
      exportedAt: new Date().toISOString(),
      summary: {
        referenceCount: allRefs.length,
        soundedCues,
        starredCount: starred.length,
        binnedCount
      },
      favorites: { starred },
      negatives: { binned: bins, removed },
      references: allRefs
    };
  }

  function renderReferenceBridge() {
    const lib = buildReferenceLibraryPayload();
    if (reportStats) {
      reportStats.innerHTML =
        '<div class="stat"><b>' + lib.summary.referenceCount + '</b><span class="mono">REFERENCES</span></div>' +
        '<div class="stat"><b>' + lib.summary.soundedCues + '</b><span class="mono">SOUNDED CUES</span></div>' +
        '<div class="stat"><b>' + lib.summary.starredCount + '</b><span class="mono">STARRED</span></div>' +
        '<div class="stat"><b>' + lib.summary.binnedCount + '</b><span class="mono">EXCLUDED</span></div>';
    }
    const goalPill = document.getElementById('refGoalPill');
    if (goalPill) goalPill.textContent = lib.summary.referenceCount + ' / 100 references';

    const container = document.getElementById('refBridgeCards');
    if (container) {
      const modes = ['split-50-50', 'dark-aroll', 'full-light-paper', 'editorial-poster'];
      container.innerHTML = lib.references.map(ref => {
        const modeOpts = modes.map(m => '<option value="' + esc(m) + '"' + (ref.spatialMode === m ? ' selected' : '') + '>' + esc(m) + '</option>').join('');
        const splitHtml = ref.durationSec > 13 && ref.suggestedSplits.length
          ? '<div class="ref-splits">Long clip (' + ref.durationSec.toFixed(1) + 's) — split into settled 7–12s chunks: ' +
              ref.suggestedSplits.map(sp => sp.rangeStart + '–' + sp.rangeEnd + 's').join(' · ') + '</div>'
          : '';
        const rowsHtml = ref.cues.length
          ? '<table class="ref-cue-table"><thead><tr><th>At</th><th>Element / Motion</th><th>SFX</th><th>Role</th><th>Timing</th><th>dB</th></tr></thead><tbody>' +
              ref.cues.map(c => '<tr>' +
                '<td class="mono">' + Number(c.t || 0).toFixed(2) + 's</td>' +
                '<td><b>' + esc(c.label) + '</b> <span class="mono" style="opacity:.7">(' + esc(c.motionType) + (c.shape !== 'rect' ? ' · ' + esc(c.shape) : '') + ')</span></td>' +
                '<td class="mono">' + esc(shortSound(c.sound)) + '</td>' +
                '<td><span class="ref-role">' + esc(c.role) + '</span></td>' +
                '<td class="mono">' + (c.offsetFrames ? (c.offsetFrames > 0 ? '+' : '') + c.offsetFrames + 'f' : '0f') + '</td>' +
                '<td class="mono">' + (c.gain_db >= 0 ? '+' : '') + Number(c.gain_db || 0).toFixed(1) + '</td>' +
              '</tr>').join('') +
            '</tbody></table>'
          : '<p class="algo-note">No SFX placed yet. Open this clip in the Stage Editor to pair beats.</p>';
        return '<article class="ref-card" data-ref-stage="' + esc(ref.stageKey) + '">' +
          '<div class="ref-card-head">' +
            '<div class="ref-card-title"><span>' + esc(ref.label) + '</span><span class="ref-cat-pill">' + esc(ref.category) + '</span><span class="ref-cat-pill">' + esc(ref.durationSec.toFixed(2) + 's') + '</span></div>' +
            '<button type="button" class="ov-mini" data-ref-open="' + esc(ref.stageKey) + '">Edit Stage</button>' +
          '</div>' +
          '<div class="ref-ctx-row">' +
            '<select class="ref-select" data-ref-mode="' + esc(ref.stageKey) + '" aria-label="Spatial mode">' + modeOpts + '</select>' +
            '<input class="ref-input" type="text" data-ref-ctx="' + esc(ref.stageKey) + '" value="' + esc(ref.circumstance) + '" placeholder="Describe circumstance (e.g. avatar + curved line + stacked glass cards)">' +
          '</div>' +
          splitHtml +
          rowsHtml +
        '</article>';
      }).join('');
    }

    const starsList = document.getElementById('refStarsList');
    const starsCount = document.getElementById('refStarsCount');
    if (starsCount) starsCount.textContent = lib.favorites.starred.length + ' STARRED';
    if (starsList) {
      starsList.innerHTML = lib.favorites.starred.length
        ? lib.favorites.starred.map(s => '<span class="ref-star-chip">' + esc(shortSound(s)) + '</span>').join('')
        : '<p class="algo-note">Star strong SFX tiles in Stage Editor to mark them as top AI candidates.</p>';
    }
  }

  function renderStageReports() {
    if (reportScreen && reportScreen.classList.contains('hidden')) {
      reportDirty = true;
      return;
    }
    reportDirty = false;
    renderReferenceBridge();
    renderBins();
  }

  const RESTORE_ICON = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 10a8 8 0 1 1 2.3 5.7"/><path d="M4 4v6h6"/></svg>';

  function renderBins() {
    if (!binReport) return;
    const bins = binsStore();
    const removed = removedStore().slice().sort();
    const remSet = new Set(removed);
    const rows = [];
    BIN_CATS.forEach(c => {
      (bins[c.id] || []).slice().sort().forEach(name => {
        if (remSet.has(name)) return;
        let entry = rows.find(r => r.name === name);
        if (!entry) { entry = { name, cats: [] }; rows.push(entry); }
        entry.cats.push(c);
      });
    });
    const total = removed.length + rows.length;
    binReportCount.textContent = total + ' ' + plural(total, 'SOUND');
    if (!total) {
      binReport.innerHTML = '<p class="algo-note">Nothing binned. Bin a sound from its tile, or from the critic sheet after a caption is scored.</p>';
      return;
    }
    const restoreBtn = name => '<button type="button" class="bin-restore" data-unbin="' + esc(name) + '" aria-label="Restore ' + esc(shortSound(name)) + '" title="Restore everywhere">' + RESTORE_ICON + '</button>';
    const removedHtml = removed.map(name => {
      const snd = (CATALOG.sounds || {})[name] || {};
      return '<div class="bin-row">' +
        '<div><b>' + esc(shortSound(name)) + '</b>' +
          '<div class="bin-cats-line"><span class="bin-tag delete">Delete file</span><span class="bin-tag">All modes</span></div></div>' +
        '<span class="mono">' + esc(snd.kindLabel || '') + '</span>' +
        restoreBtn(name) +
      '</div>';
    }).join('');
    const rowsHtml = rows.map(entry => {
      const snd = (CATALOG.sounds || {})[entry.name] || {};
      return '<div class="bin-row">' +
        '<div><b>' + esc(shortSound(entry.name)) + '</b>' +
          '<div class="bin-cats-line">' + entry.cats.map(c =>
            '<button type="button" class="bin-tag" data-unbin="' + esc(entry.name) + '" data-cat="' + esc(c.id) + '" title="Restore in ' + esc(c.label) + '">' + esc(c.label) + ' ×</button>'
          ).join('') + '</div></div>' +
        '<span class="mono">' + esc(snd.kindLabel || '') + '</span>' +
        restoreBtn(entry.name) +
      '</div>';
    }).join('');
    binReport.innerHTML =
      (removed.length ? '<div class="bin-sub">Remove entirely — delete these files</div>' + removedHtml : '') +
      (rows.length && removed.length ? '<div class="bin-sub">Binned per mode</div>' : '') +
      rowsHtml;
  }

  function buildHouseCues(sheet) {
    if (!sheet) return [];
    return sheet.cues.filter(c => c.sound).map(c => {
      const s = CATALOG.sounds[c.sound] || {};
      return {
        id: s.id || c.sound.replace(/\.wav$/i, ''),
        event: c.eventId,
        at: c.t,
        role: HOUSE_ROLE[s.kind] || 'whoosh',
        onset: c.onsetSec,
        start: c.playAt,
        dur: c.duration,
        file: 'tools/sfx-trainer/' + (c.path || s.path || '')
      };
    });
  }

  function buildStagePayload(key) {
    const def = STAGES[key] && STAGES[key].def;
    if (!def || !OV) return null;
    syncVariantPicks();
    const store = stageStore(key);
    const sheet = OV.cueSheet(def, store.picks, CATALOG);
    const excluded = binSet(key);
    const evs = stageEvents(def);
    const activeVariant = activeVariantOf(store);
    const variants = store.variants.map(v => {
      const vSheet = OV.cueSheet(def, v.picks, CATALOG);
      return {
        id: v.id,
        label: v.label,
        active: activeVariant ? v.id === activeVariant.id : false,
        covered: vSheet.covered,
        events: evs.length,
        sounds: vSheet.sounds,
        picks: evs.map(ev => ({ event: ev.id, label: ev.label, sound: v.picks[ev.id] || null })),
        houseCues: buildHouseCues(vSheet)
      };
    });
    return {
      stage: key,
      id: sheet.overlayId,
      label: sheet.label,
      ref: def.ref,
      video: def.isCustom ? (def.fileName || null) : (def.video || null),
      poster: def.isCustom ? null : (def.poster || null),
      sourceKind: def.isCustom ? (def.sourceKind || 'pixel-delta') : undefined,
      isCustom: def.isCustom ? true : undefined,
      width: def.width,
      height: def.height,
      durationSec: sheet.durationSec,
      fps: sheet.fps,
      events: sheet.events,
      covered: sheet.covered,
      missingRequired: sheet.missingRequired,
      sounds: sheet.sounds,
      binned: Array.from(excluded).sort(),
      notes: store.ratings.map(r => ({ eventId: r.eventId, sound: r.sound, score: r.score, at: r.at })),
      cues: sheet.cues.map(c => {
        const ev = def.events.find(e => e.id === c.eventId);
        const res = OV.candidates({ overlay: def, event: ev, catalog: CATALOG, ratings: state.ratings, limit: 3, exclude: excluded });
        return {
          t: c.t,
          eventId: c.eventId,
          label: c.label,
          motionType: c.motionType,
          optional: c.optional,
          sound: c.sound,
          path: c.path,
          catalogRef: c.catalogRef,
          duration: c.duration,
          onsetSec: c.onsetSec,
          playAt: c.playAt,
          zone: ev && ev.zone ? ev.zone : null,
          top: res.ranked.map(r => ({
            sound: r.sound,
            mean: r.mean == null ? null : Number(r.mean.toFixed(2)),
            n: r.n,
            fits: r.fits,
            duration: r.duration
          }))
        };
      }),
      houseCues: buildHouseCues(sheet),
      timelineCalibration: (key === stageKey && window.SFX_TIMELINE && window.SFX_TIMELINE.getCalibrationData) ? window.SFX_TIMELINE.getCalibrationData() : null,
      variant: activeVariant ? activeVariant.label : null,
      variants: variants
    };
  }

  function buildBinsPayload() {
    const bins = binsStore();
    const out = {};
    BIN_CATS.forEach(c => { out[c.id] = (bins[c.id] || []).slice().sort(); });
    return out;
  }

  function buildRemovedPayload() {
    return removedStore().slice().sort();
  }

  function buildStarsPayload() {
    return starsStore().slice().sort();
  }

  let ovImportCat = 'auto';
  const decodeJobs = [];

  function setVideoLibOpen(open) {
    if (!ovVideosMenu || !ovVideosBtn) return;
    const on = !!open;
    ovVideosMenu.classList.toggle('hidden', !on);
    ovVideosBtn.setAttribute('aria-expanded', String(on));
    if (on) {
      renderDecodeQueue();
      renderDecodedVideoLibrary();
    }
  }

  function renderDecodeQueue() {
    const active = decodeJobs.filter(j => j.state === 'running');
    if (ovVideosProgress) {
      if (active.length) {
        const cur = active[0];
        ovVideosProgress.textContent = (active.length > 1 ? active.length + ' · ' : '') + cur.pct + '%';
        ovVideosProgress.classList.remove('hidden');
      } else {
        ovVideosProgress.classList.add('hidden');
      }
    }
    if (!ovDecodeQueue) return;
    ovDecodeQueue.classList.toggle('hidden', decodeJobs.length === 0);
    if (!decodeJobs.length) {
      ovDecodeQueue.innerHTML = '';
      return;
    }
    ovDecodeQueue.innerHTML = decodeJobs.map(job => {
      const cls = job.state === 'error' ? ' is-error' : '';
      return '<div class="ov-djob' + cls + '">' +
        '<div class="ov-djob-top">' +
          '<span class="ov-djob-name" title="' + esc(job.name) + '">' + esc(job.name) + '</span>' +
          '<span class="ov-djob-pct">' + (job.state === 'error' ? 'ERR' : job.pct + '%') + '</span>' +
        '</div>' +
        '<div class="ov-djob-bar"><div class="ov-djob-fill" style="width:' + Math.max(2, Math.min(100, job.pct)) + '%"></div></div>' +
        '<div class="ov-djob-meta">' + esc(job.phaseText) + '</div>' +
      '</div>';
    }).join('');
  }

  function renderDecodedVideoLibrary() {
    const allKeys = Object.keys(STAGES).filter(k => STAGES[k] && STAGES[k].def);
    if (ovVideosCount) ovVideosCount.textContent = String(allKeys.length);
    if (!ovVideosList) return;
    const overlayKeys = allKeys.filter(k => stageCategoryOf(k) === 'overlay');
    const motionKeys = allKeys.filter(k => stageCategoryOf(k) === 'motion');

    const renderGroup = (title, keys) => {
      if (!keys.length) return '';
      const rows = keys.map(k => {
        const entry = STAGES[k];
        const def = entry.def;
        const evs = stageEvents(def);
        const picks = stageStore(k).picks || {};
        const sounded = evs.filter(e => picks[e.id]).length;
        const isActive = k === stageKey;
        const isCustom = !!entry.isCustom;
        const badge = isActive ? 'Active' : (isCustom ? (def.sourceKind === 'manifest' ? 'JSON' : 'Decoded') : 'Built-in');
        const thumbHtml = def.poster
          ? '<img src="' + esc(def.poster) + '" alt="">'
          : '<span>' + (stageCategoryOf(k) === 'motion' ? 'M' : 'O') + '</span>';
        const specs = def.width + '×' + def.height + ' · ' + Number(def.durationSec || 0).toFixed(2) + 's · ' + evs.length + ' beats' + (sounded ? ' · ' + sounded + ' sounded' : '');
        return '<div class="ov-vlib-item' + (isActive ? ' is-active' : '') + '" data-vlib-key="' + esc(k) + '" role="menuitem">' +
          '<div class="ov-vlib-thumb">' + thumbHtml + '</div>' +
          '<div class="ov-vlib-info">' +
            '<span class="ov-vlib-name">' + esc(def.label || k) + '</span>' +
            '<span class="ov-vlib-sub">' + esc(specs) + '</span>' +
          '</div>' +
          '<div class="ov-vlib-acts">' +
            '<span class="ov-vlib-tag">' + badge + '</span>' +
            (isCustom ? '<button type="button" class="ov-vlib-del" data-vlib-del="' + esc(k) + '" aria-label="Remove ' + esc(def.label || k) + '" title="Remove decoded video">&times;</button>' : '') +
          '</div>' +
        '</div>';
      }).join('');
      return '<div><div class="ov-vlib-group-head">' + esc(title) + ' (' + keys.length + ')</div><div class="ov-vlib-items">' + rows + '</div></div>';
    };

    ovVideosList.innerHTML =
      renderGroup('Overlay Videos', overlayKeys) +
      renderGroup('Motion Videos', motionKeys);
  }

  function renderCustomStageTabs() {
    renderDecodedVideoLibrary();
  }

  /* ---------- custom video stage library (IndexedDB) ---------- */

  const VIDEO_DB_NAME = 'sfx-trainer-videos';
  const VIDEO_DB_STORE = 'stages';

  function openVideoDb() {
    return new Promise((resolve, reject) => {
      if (typeof indexedDB === 'undefined') { resolve(null); return; }
      const req = indexedDB.open(VIDEO_DB_NAME, 1);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(VIDEO_DB_STORE)) {
          db.createObjectStore(VIDEO_DB_STORE, { keyPath: 'id' });
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
  }

  async function saveCustomVideoStage(key, def, videoBlob) {
    try {
      const db = await openVideoDb();
      if (!db || !def) return;
      const cleanDef = Object.assign({}, def, { video: '' });
      const existing = videoBlob || (STAGES[key] && STAGES[key].videoBlob) || null;
      await new Promise((resolve, reject) => {
        const tx = db.transaction(VIDEO_DB_STORE, 'readwrite');
        const store = tx.objectStore(VIDEO_DB_STORE);
        const req = store.get(key);
        req.onsuccess = () => {
          const prev = req.result;
          const blob = existing || (prev && prev.videoBlob) || null;
          store.put({
            id: key,
            label: def.label,
            fileName: def.fileName || def.label,
            createdAt: def.createdAt || new Date().toISOString(),
            def: cleanDef,
            videoBlob: blob
          });
        };
        tx.oncomplete = () => { db.close(); resolve(); };
        tx.onerror = () => { db.close(); reject(tx.error); };
      });
    } catch (_) {}
  }

  async function deleteCustomVideoStageRecord(key) {
    try {
      const db = await openVideoDb();
      if (!db) return;
      await new Promise((resolve, reject) => {
        const tx = db.transaction(VIDEO_DB_STORE, 'readwrite');
        tx.objectStore(VIDEO_DB_STORE).delete(key);
        tx.oncomplete = () => { db.close(); resolve(); };
        tx.onerror = () => { db.close(); reject(tx.error); };
      });
    } catch (_) {}
  }

  async function restoreSavedVideoStages() {
    try {
      const db = await openVideoDb();
      if (!db) return;
      const records = await new Promise((resolve, reject) => {
        const tx = db.transaction(VIDEO_DB_STORE, 'readonly');
        const req = tx.objectStore(VIDEO_DB_STORE).getAll();
        req.onsuccess = () => { db.close(); resolve(req.result || []); };
        req.onerror = () => { db.close(); reject(tx.error); };
      });
      if (!Array.isArray(records) || !records.length) return;
      const upgradeQueue = [];
      records.forEach(rec => {
        if (!rec || !rec.id || !rec.def) return;
        const url = rec.videoBlob ? URL.createObjectURL(rec.videoBlob) : '';
        const cat = rec.def.stageCategory === 'motion' ? 'motion' : 'overlay';
        const hadLegacyCam = Array.isArray(rec.def.events) && rec.def.events.some(ev => ev && ev.motionType === 'camera-push');
        if (Array.isArray(rec.def.events)) {
          rec.def.events.forEach(ev => {
            if (ev && ev.motionType === 'camera-push') ev.motionType = 'element-pass';
          });
        }
        const def = Object.assign({}, rec.def, { video: url, isCustom: true, stageCategory: cat });
        STAGES[rec.id] = {
          key: rec.id,
          category: cat,
          def,
          isCustom: true,
          videoBlob: rec.videoBlob || null,
          empty: 'No timing beats detected. Click + Beat at playhead.'
        };
        if (rec.videoBlob && (Number(rec.def.decoderVersion) || 0) < 4) {
          upgradeQueue.push(rec.id);
        }
      });
      renderDecodedVideoLibrary();
      if (STAGES[stageKey] && STAGES[stageKey].isCustom) {
        renderStageChrome();
      }
      for (const upKey of upgradeQueue) {
        await redecodeCustomStage(upKey, { silent: true });
      }
    } catch (_) {}
  }

  async function redecodeCustomStage(key, opts) {
    const entry = STAGES[key];
    if (!entry || !entry.isCustom || !entry.videoBlob || !window.SFX_VIDEO_STAGE || !window.SFX_VIDEO_STAGE.decodeVideoStage) {
      if (!(opts && opts.silent)) toast('Original video blob unavailable for re-decode.');
      return;
    }
    const oldDef = entry.def || {};
    const job = {
      id: randId('job-'),
      name: oldDef.fileName || oldDef.label || key,
      category: entry.category || 'overlay',
      pct: 2,
      phaseText: 'Upgrading to multi-scale 6×10 decoder…',
      state: 'running'
    };
    decodeJobs.unshift(job);
    if (decodeJobs.length > 6) decodeJobs.length = 6;
    renderDecodeQueue();
    if (!(opts && opts.silent)) toast('Re-decoding ' + job.name + ' across full duration…');
    try {
      const res = await window.SFX_VIDEO_STAGE.decodeVideoStage(entry.videoBlob, null, (pct, info) => {
        job.pct = Math.max(0, Math.min(100, Number(pct) || 0));
        if (info && info.phase === 'sampling') {
          job.phaseText = 'Multi-scale scan ' + info.frame + ' / ' + info.totalFrames + '…';
        } else if (info && info.phase === 'done') {
          job.phaseText = 'Decoded ' + (info.eventsCount || 0) + ' beats across clip';
        }
        renderDecodeQueue();
      });
      const freshDef = res.stageDef;
      if (freshDef.video && String(freshDef.video).startsWith('blob:')) {
        try { URL.revokeObjectURL(freshDef.video); } catch (_) {}
      }
      const picks = (state[key] && state[key].picks) || {};
      const keptSounded = (oldDef.events || []).filter(ev => ev && picks[ev.id]);
      const merged = (freshDef.events || []).slice();
      keptSounded.forEach(ev => {
        if (!merged.some(m => m.id === ev.id)) merged.push(ev);
      });
      merged.sort((a, b) => a.t - b.t);
      const updatedDef = Object.assign({}, oldDef, {
        width: freshDef.width || oldDef.width,
        height: freshDef.height || oldDef.height,
        durationSec: freshDef.durationSec || oldDef.durationSec,
        poster: freshDef.poster || oldDef.poster || '',
        source: freshDef.source,
        sourceKind: res.sourceKind,
        decoderVersion: 4,
        suggestedSplits: Array.isArray(freshDef.suggestedSplits) ? freshDef.suggestedSplits : [],
        events: merged
      });
      entry.def = updatedDef;
      await saveCustomVideoStage(key, updatedDef, entry.videoBlob);
      job.pct = 100;
      job.state = 'done';
      job.phaseText = 'Upgraded · ' + merged.length + ' beats found';
      renderDecodeQueue();
      renderDecodedVideoLibrary();
      setTimeout(() => {
        const idx = decodeJobs.indexOf(job);
        if (idx >= 0) { decodeJobs.splice(idx, 1); renderDecodeQueue(); }
      }, 4000);
      if (stageKey === key) {
        ovEventId = merged[0] ? merged[0].id : null;
        renderStageChrome();
        renderOvRail();
        renderOvHits();
        renderOvVariants();
        renderOvTiles();
        renderOvCues();
        syncTimelineToCurrentStage();
      }
      if (!(opts && opts.silent)) toast('Decoded ' + merged.length + ' beats across ' + updatedDef.durationSec.toFixed(1) + 's');
    } catch (err) {
      job.state = 'error';
      job.phaseText = (err && err.message) ? err.message : 'Re-decode failed';
      renderDecodeQueue();
    }
  }

  async function importVideoStageFiles(fileList) {
    if (!window.SFX_VIDEO_STAGE || !window.SFX_VIDEO_STAGE.decodeVideoStage) {
      toast('Video decoder module is not loaded.');
      return;
    }
    const files = Array.from(fileList || []);
    const videoFile = files.find(f => window.SFX_VIDEO_STAGE.isVideoFile(f.name));
    const jsonFile = files.find(f => /\.json$/i.test(f.name || ''));
    if (!videoFile) {
      toast('Pick or drop an MP4, WebM, MOV, or MKV video.');
      return;
    }
    let companionJson = null;
    if (jsonFile) {
      try {
        companionJson = JSON.parse(await jsonFile.text());
      } catch (err) {
        toast('Could not parse companion JSON: ' + err.message);
      }
    }
    const job = {
      id: randId('job-'),
      name: videoFile.name,
      category: ovImportCat,
      pct: 2,
      phaseText: 'Opening video metadata…',
      state: 'running'
    };
    decodeJobs.unshift(job);
    if (decodeJobs.length > 6) decodeJobs.length = 6;
    renderDecodeQueue();
    setVideoLibOpen(true);
    toast('Decoding motion beats from ' + videoFile.name + '…');
    try {
      const res = await window.SFX_VIDEO_STAGE.decodeVideoStage(videoFile, companionJson, (pct, info) => {
        job.pct = Math.max(0, Math.min(100, Number(pct) || 0));
        if (info && info.phase === 'sampling') {
          job.phaseText = 'Sampling frame ' + info.frame + ' / ' + info.totalFrames + '…';
        } else if (info && info.phase === 'manifest') {
          job.phaseText = 'Ingested JSON manifest (' + (info.eventsCount || 0) + ' beats)';
        } else if (info && info.phase === 'done') {
          job.phaseText = 'Decoded ' + (info.eventsCount || 0) + ' beats';
        } else {
          job.phaseText = 'Reading video metadata…';
        }
        renderDecodeQueue();
      });
      const def = res.stageDef;
      const key = def.id;
      let resolvedCat = ovImportCat;
      if (resolvedCat === 'auto') {
        const camCount = (def.events || []).filter(e => e.motionType === 'element-pass' || e.motionType === 'impact' || e.motionType === 'camera-push').length;
        resolvedCat = camCount > (def.events || []).length / 2 ? 'motion' : 'overlay';
      }
      def.isCustom = true;
      def.stageCategory = resolvedCat;
      def.sourceKind = res.sourceKind;
      def.decoderVersion = 4;
      def.fileName = videoFile.name;
      def.createdAt = new Date().toISOString();
      STAGES[key] = {
        key,
        category: resolvedCat,
        def,
        isCustom: true,
        videoBlob: videoFile,
        empty: 'No timing beats detected. Click + Beat at playhead.'
      };
      await saveCustomVideoStage(key, def, videoFile);
      job.pct = 100;
      job.state = 'done';
      job.phaseText = 'Saved to ' + (resolvedCat === 'motion' ? 'Motion' : 'Overlay') + ' (' + (def.events ? def.events.length : 0) + ' beats)';
      renderDecodeQueue();
      renderDecodedVideoLibrary();
      setTimeout(() => {
        const idx = decodeJobs.indexOf(job);
        if (idx >= 0) { decodeJobs.splice(idx, 1); renderDecodeQueue(); }
      }, 4500);
      showStage(key);
      const n = def.events ? def.events.length : 0;
      const kindLabel = res.sourceKind === 'manifest' ? 'JSON cue manifest' : (res.sampledFrames + ' sampled frames');
      toast('Loaded ' + def.label + ' · ' + n + ' beat' + (n === 1 ? '' : 's') + ' (' + kindLabel + ')', 3400);
    } catch (err) {
      job.state = 'error';
      job.phaseText = (err && err.message) ? err.message : 'Decode failed';
      renderDecodeQueue();
      toast('Video decode failed: ' + job.phaseText);
    }
  }

  async function removeCustomVideoStage(key) {
    const entry = STAGES[key];
    if (!entry || !entry.isCustom) return;
    if (entry.def && entry.def.video && String(entry.def.video).startsWith('blob:')) {
      try { URL.revokeObjectURL(entry.def.video); } catch (_) {}
    }
    const label = (entry.def && entry.def.label) || key;
    delete STAGES[key];
    if (state[key]) delete state[key];
    persist();
    await deleteCustomVideoStageRecord(key);
    if (stageKey === key) {
      showStage(STAGES.overlay.def ? 'overlay' : 'motion');
    } else {
      renderCustomStageTabs();
    }
    toast('Removed ' + label);
  }

  function addCustomBeatAtPlayhead() {
    const entry = STAGES[stageKey];
    const def = activeStage();
    if (!entry || !entry.isCustom || !def) return;
    const rawT = ovVideo && Number.isFinite(ovVideo.currentTime) ? ovVideo.currentTime : (Number(ovScrub.value) / 1000 || 0);
    const t = Number(Math.max(0, Math.min(def.durationSec || 7, rawT)).toFixed(2));
    if (!Array.isArray(def.events)) def.events = [];
    const n = def.events.length + 1;
    const w = def.width || 720;
    const h = def.height || 1280;
    const ev = {
      id: 'beat-' + randId(''),
      t,
      settle: Number(Math.min(def.durationSec || t + 0.14, t + 0.14).toFixed(2)),
      label: 'Beat ' + n + ' (' + t.toFixed(2) + 's)',
      motionType: 'impact',
      zone: [Math.round(w * 0.25), Math.round(h * 0.25), Math.round(w * 0.75), Math.round(h * 0.75)],
      note: 'Manual beat added at ' + t.toFixed(2) + 's.'
    };
    def.events.push(ev);
    def.events.sort((a, b) => a.t - b.t);
    ovEventId = ev.id;
    saveCustomVideoStage(stageKey, def);
    renderStageChrome();
    renderOvRail();
    renderOvHits();
    renderOvVariants();
    renderOvTiles();
    renderOvCues();
    syncTimelineToCurrentStage();
    toast('Added beat at ' + t.toFixed(2) + 's');
  }

  function renderStageChrome() {
    const def = activeStage();
    const isCustom = !!(STAGES[stageKey] && STAGES[stageKey].isCustom);
    const curCat = stageCategoryOf(stageKey);
    const isOverlay = curCat === 'overlay';
    const isMotion = curCat === 'motion';
    stageTabOverlay.classList.toggle('is-on', isOverlay);
    stageTabMotion.classList.toggle('is-on', isMotion);
    stageTabOverlay.setAttribute('aria-selected', String(isOverlay));
    stageTabMotion.setAttribute('aria-selected', String(isMotion));
    renderDecodedVideoLibrary();
    if (ovAddBeatBtn) ovAddBeatBtn.classList.toggle('hidden', !isCustom);
    if (ovRedecodeBtn) ovRedecodeBtn.classList.toggle('hidden', !(isCustom && STAGES[stageKey] && STAGES[stageKey].videoBlob));
    if (!def) {
      stageMeta.textContent = 'NOT LOADED';
      if (ovInfoTitle) ovInfoTitle.textContent = 'Stage Info';
      if (ovInfoGrid) ovInfoGrid.innerHTML = '';
      return;
    }
    const evs = stageEvents(def);
    const picks = stageStore(stageKey).picks || {};
    const sounded = evs.filter(e => picks[e.id]).length;
    const tlClips = (window.SFX_TIMELINE && window.SFX_TIMELINE.getState) ? window.SFX_TIMELINE.getState().clips.length : 0;
    const binned = binSet(stageBinKey(stageKey)).size;
    stageMeta.textContent = def.width + ' × ' + def.height + ' · ' + def.durationSec.toFixed(2) + 's · ' +
      evs.length + ' ELEMENTS · ' + sounded + '/' + evs.length + ' SOUNDED · ' + tlClips + ' CLIPS' +
      (binned ? ' · ' + binned + ' BINNED' : '');
    if (ovInfoTitle) ovInfoTitle.textContent = def.label || 'Stage Info';
    if (ovInfoGrid) {
      ovInfoGrid.innerHTML =
        '<div class="ov-info-stat"><b>Resolution</b><span>' + def.width + ' × ' + def.height + '</span></div>' +
        '<div class="ov-info-stat"><b>Duration</b><span>' + def.durationSec.toFixed(2) + 's (' + (def.fps || 30) + 'fps)</span></div>' +
        '<div class="ov-info-stat"><b>Elements</b><span>' + sounded + ' / ' + evs.length + ' sounded</span></div>' +
        '<div class="ov-info-stat"><b>Timeline</b><span>' + tlClips + ' clip' + (tlClips === 1 ? '' : 's') + (binned ? ' · ' + binned + ' binned' : '') + '</span></div>';
    }
    ovFrame.style.setProperty('--ov-ar', (def.width / def.height).toFixed(4));
    ovFrame.style.setProperty('--ov-ratio', def.width + ' / ' + def.height);
    ovScrub.max = String(Math.round(def.durationSec * 1000));
  }

  function showStage(key) {
    stageKey = (STAGES[key] && STAGES[key].def) ? key : (STAGES.overlay.def ? 'overlay' : 'motion');
    ovSelected = new Set();
    stopAudio();
    ovPause();
    if (typeof stopEditorPlayback === 'function') stopEditorPlayback();
    if (editorScreen) editorScreen.classList.add('hidden');
    applyOvLayout();
    applyOvSidebarState();
    applyOvSfxState();
    setComboMenuOpen(false);
    setVideoLibOpen(false);
    setInfoOpen(false);
    applyOvVideoAudio();
    const tl = document.getElementById('sfxTimeline');
    if (typeof edSuspendPipelineChrome === 'function') edSuspendPipelineChrome();
    if (tl && ovWork && tl.parentNode !== ovWork) {
      ovWork.appendChild(tl);
    }
    startScreen.classList.add('hidden');
    trainerScreen.classList.add('hidden');
    reportScreen.classList.add('hidden');
    mapScreen.classList.add('hidden');
    selectionScreen.classList.add('hidden');
    overlayScreen.classList.remove('hidden');
    overlayScreen.scrollTop = 0;
    renderStageChrome();
    const def = activeStage();
    if (def) {
      const src = def.video || '';
      const firstLoad = ovVideo.getAttribute('src') !== src;
      if (firstLoad) {
        ovLoaded = false;
        ovHoldPending = true;
        ovVideo.setAttribute('poster', def.poster || '');
        ovVideo.setAttribute('src', src);
        ovVideo.load();
      }
      const evs = stageEvents(def);
      if (!ovEventId || !evs.some(e => e.id === ovEventId)) ovEventId = evs[0] ? evs[0].id : null;
      if (ovEventId) ovSetMark(ovEventId);
      else ovMark.hidden = true;
      renderOvRail();
      renderOvHits();
      renderOvVariants();
      renderOvTiles();
      renderOvCues();
      syncTimelineToCurrentStage();
      renderStageReports();
      if (firstLoad || !ovReady()) { ovHoldPending = true; ovSyncTime(0); }
      else ovShowHold();
    }
    overlayScreen.focus({ preventScroll: true });
  }

  /* ---------- exports ---------- */

  function catalogSnapshot() {
    const sounds = {};
    for (const [name, meta] of Object.entries(CATALOG.sounds || {})) {
      const copy = {};
      for (const key of Object.keys(meta || {})) {
        if (key !== 'src') copy[key] = meta[key];
      }
      sounds[name] = copy;
    }
    const external = externalPackActive();
    return {
      ref: external ? ('pack://' + ACTIVE_PACK.id) : 'catalog.json',
      kind: external ? 'imported' : 'house',
      version: external ? null : (CATALOG.version == null ? null : CATALOG.version),
      updatedAt: external ? ACTIVE_PACK.createdAt : (CATALOG.updatedAt || null),
      acousticModel: external ? null : (CATALOG.acousticModel || null),
      captions: CATALOG.captions || CAPTIONS,
      animations: Object.keys(CATALOG.animations || {}).length ? CATALOG.animations : ANIMATIONS,
      typographyStyles: Array.isArray(CATALOG.typographyStyles) ? CATALOG.typographyStyles : STYLES,
      sounds
    };
  }

  function verdictSnapshot(inf) {
    if (!inf) return null;
    const bySound = {};
    for (const name of SOUNDS) {
      const d = inf.bySound[name];
      const snd = soundMeta(name);
      bySound[name] = {
        status: d.status,
        label: d.label,
        source: d.source,
        blocked: d.blocked,
        confidence: d.confidence,
        kind: d.kind,
        kindLabel: d.kindLabel,
        role: d.role,
        path: snd.path,
        catalogRef: snd.ref,
        evidence: d.evidence,
        reasons: d.reasons,
        kinParked: d.kinParked,
        categoryWatch: d.categoryWatch
      };
    }
    return {
      rules: inf.rules,
      counts: inf.counts,
      parked: inf.parked,
      watch: inf.watch,
      textReady: inf.fit,
      blocked: inf.blocked,
      deckPool: inf.deckPool,
      bySound
    };
  }

  /* ---------- selection ---------- */

  const SELECTION_GROUPS = [
    { id: 'pop', label: 'Pop', hint: 'Rounded word accents that end a line cleanly.' },
    { id: 'mechanical', label: 'Mechanical', hint: 'Keys, clicks and switches under type and UI.' },
    { id: 'connector', label: 'Connector', hint: 'Swipes and sweeps that link one beat to the next.' },
    { id: 'reveal', label: 'Reveal', hint: 'Arrivals that say this is the point.' },
    { id: 'riser', label: 'Riser', hint: 'Tension into a cut. Once per scene at most.' },
    { id: 'hit', label: 'Hit', hint: 'Landings on the last word or on the cut.' }
  ];

  const SEL_TIERS = [
    { id: 'punctuation', label: 'Text punctuation', hint: 'Pops, clicks, ticks, and typing accents for captions.' },
    { id: 'transition', label: 'Transitions', hint: 'Whooshes, swooshes, swipes, and risers between beats.' },
    { id: 'confirmation', label: 'Confirmation', hint: 'Chimes, reveals, and lock-in tones.' },
    { id: 'texture', label: 'Texture', hint: 'Shutters, glitches, paper, and clockwork beds.' },
    { id: 'impact', label: 'Impact', hint: 'Hits, slams, drops, and low-end punches.' }
  ];

  function selAudioKey(selId, name) {
    return selId + '::' + name;
  }

  function selEntryMeta(name) {
    const customSel = activeCustomSelection();
    if (customSel) {
      const e = (customSel.entries || []).find(x => x && x.name === name);
      if (!e) return { sound: name, path: '', ref: '', kind: 'punctuation', kindLabel: 'Audio', role: '', note: '', duration: null, origin: 'custom_selection', license: 'Local selection', author: '', objectUrl: '' };
      const url = selUrls.get(selAudioKey(customSel.id, e.name)) || '';
      return {
        sound: e.name,
        path: 'selection://' + customSel.id + '/' + encodeURIComponent(e.name),
        ref: 'selection://' + customSel.id + '/' + encodeURIComponent(e.name),
        kind: e.kind || 'punctuation',
        kindLabel: e.kindLabel || 'Audio',
        selectionGroup: e.selectionGroup || e.kind || 'pop',
        role: e.role || '',
        note: e.note || ('Added to "' + customSel.name + '"'),
        premium: false,
        duration: e.duration == null ? null : e.duration,
        origin: 'selection_' + customSel.id,
        license: 'Local selection',
        author: '',
        objectUrl: url
      };
    }
    const refId = activeRefPackId();
    if (refId) {
      const m = EXTRA_SOUND_MAP.get(name) || {};
      return {
        sound: name,
        label: m.label || name,
        path: m.path || ('assets/sfx/' + name),
        ref: m.ref || ('packs/' + refId + '.json#sounds/' + name),
        kind: m.kind || 'punctuation',
        kindLabel: m.kindLabel || 'Audio',
        selectionGroup: m.selectionGroup || m.kind || 'pop',
        category: m.category || '',
        role: m.role || m.category || '',
        note: m.note || '',
        premium: false,
        duration: m.duration == null ? null : m.duration,
        origin: m.origin || refId,
        license: m.license || 'Reference-only',
        author: '',
        duplicateOf: m.duplicateOf || null,
        thirdPartyFlag: m.thirdPartyFlag || null
      };
    }
    const base = soundMeta(name);
    return base;
  }

  function previewSelectionSound(name) {
    const customSel = activeCustomSelection();
    if (!customSel) { previewSound(name); return; }
    const url = selUrls.get(selAudioKey(customSel.id, name));
    if (!url) { toast('Audio blob unavailable for ' + name + '. Re-add the file to this selection.', 2600); return; }
    stopAudio();
    if (!selAudioEl) selAudioEl = new Audio();
    try { selAudioEl.pause(); } catch (_) {}
    selAudioEl.src = url;
    selAudioEl.currentTime = 0;
    const p = selAudioEl.play();
    if (p && typeof p.catch === 'function') p.catch(() => toast('Tap play again to audition audio.'));
  }

  function probeSelectionDuration(sel, entry, url) {
    if (!url || entry.duration != null) return;
    try {
      const a = new Audio();
      a.preload = 'metadata';
      a.addEventListener('loadedmetadata', () => {
        if (Number.isFinite(a.duration) && a.duration > 0) {
          entry.duration = Math.round(a.duration * 100) / 100;
          persist();
          if (selectionScreen && !selectionScreen.classList.contains('hidden')) renderSelection();
        }
        a.removeAttribute('src');
      }, { once: true });
      a.src = url;
    } catch (_) {}
  }

  async function hydrateSelectionBlobs() {
    if (selHydrated) return;
    selHydrated = true;
    try {
      const rows = await edDbGetAll('selection-audio');
      if (!Array.isArray(rows)) return;
      const list = customSelectionsList();
      for (const row of rows) {
        if (!row || !row.key || !row.blob) continue;
        if (!selUrls.has(row.key)) {
          selUrls.set(row.key, URL.createObjectURL(row.blob));
        }
        const sep = row.key.indexOf('::');
        if (sep > 0) {
          const sel = list.find(s => s && s.id === row.key.slice(0, sep));
          const ent = sel && (sel.entries || []).find(e => e && e.name === row.key.slice(sep + 2));
          if (sel && ent && ent.duration == null) probeSelectionDuration(sel, ent, selUrls.get(row.key));
        }
      }
      if (selectionScreen && !selectionScreen.classList.contains('hidden')) renderSelection();
    } catch (_) {}
  }

  function selectionCatalogBatches() {
    const counts = new Map();
    for (const n of SOUNDS) {
      const b = String((SOUND_MAP.get(n) || {}).batch || '').trim();
      if (!b) continue;
      counts.set(b, (counts.get(b) || 0) + 1);
    }
    return Array.from(counts.entries());
  }

  function selectionCandidates() {
    const customSel = activeCustomSelection();
    if (customSel) {
      return (customSel.entries || []).map(e => e.name);
    }
    const refId = activeRefPackId();
    if (refId) {
      const loaded = REF_PACK_CACHE.get(refId);
      return loaded ? loaded.keys.slice() : [];
    }
    const batch = activeCatalogBatch();
    if (batch) {
      return SOUNDS.filter(n => String((SOUND_MAP.get(n) || {}).batch || '').trim() === batch);
    }
    return SOUNDS.slice();
  }

  function selectionPick(name) {
    const v = curationMap()[name] || null;
    if (v === 'keep') return 'class1';
    if (v === 'weed') return 'class3';
    return v;
  }

  function setSelection(name, value) {
    const picks = curationMap();
    if (selectionPick(name) === value) delete picks[name];
    else picks[name] = value;
    persist();
    if (!customSelectionActive()) {
      if (!refPackActive()) {
        sync.reportDirty = true;
        persistSync();
        renderSendState();
      }
    }
    renderSelection();
  }

  async function addFilesToSelection(sel, fileList) {
    if (!sel || !fileList) return { added: 0, skipped: 0 };
    const existingNames = new Set((sel.entries || []).map(e => e.name));
    const arr = Array.from(fileList);
    let added = 0;
    let skipped = 0;
    const isAudio = (n) => (window.SFX_PACK && window.SFX_PACK.isAudioFile)
      ? window.SFX_PACK.isAudioFile(n)
      : /\.(wav|wave|mp3|m4a|aac|ogg|oga|flac|opus|webm|aif|aiff)$/i.test(String(n || ''));
    const kindFn = (n) => (window.SFX_PACK && window.SFX_PACK.kindFor)
      ? window.SFX_PACK.kindFor(n)
      : { kind: 'punctuation', kindLabel: 'Text punctuation', selectionGroup: 'pop', role: n.replace(/\.[^.]+$/, '') };

    for (const file of arr) {
      const base = String((file && file.name) || '').split(/[\\/]/).pop();
      if (!base || !isAudio(base)) { skipped++; continue; }
      let name = base;
      if (existingNames.has(name)) {
        const dot = base.lastIndexOf('.');
        const stem = dot > 0 ? base.slice(0, dot) : base;
        const ext = dot > 0 ? base.slice(dot) : '';
        let k = 2;
        while (existingNames.has(stem + '-' + k + ext)) k++;
        name = stem + '-' + k + ext;
      }
      existingNames.add(name);
      const km = kindFn(name);
      const key = selAudioKey(sel.id, name);
      const entry = {
        id: 'se-' + Date.now().toString(36) + '-' + added + '-' + Math.random().toString(36).slice(2, 5),
        name,
        kind: km.kind,
        kindLabel: km.kindLabel,
        selectionGroup: km.selectionGroup,
        role: km.role,
        duration: null,
        note: 'Added to "' + sel.name + '"',
        size: file.size || 0,
        lastModified: file.lastModified || 0,
        key
      };
      sel.entries.push(entry);
      const url = URL.createObjectURL(file);
      selUrls.set(key, url);
      probeSelectionDuration(sel, entry, url);
      edDbPut('selection-audio', { key, selId: sel.id, name, blob: file, savedAt: Date.now() }).catch(() => {});
      added++;
    }
    persist();
    return { added, skipped };
  }

  function removeEntryFromActiveSelection(name) {
    const sel = activeCustomSelection();
    if (!sel) return;
    const key = selAudioKey(sel.id, name);
    sel.entries = (sel.entries || []).filter(e => e && e.name !== name);
    if (sel.picks) delete sel.picks[name];
    const url = selUrls.get(key);
    if (url) { try { URL.revokeObjectURL(url); } catch (_) {} selUrls.delete(key); }
    edDbDelete('selection-audio', key).catch(() => {});
    persist();
    renderSelection();
  }

  async function deleteActiveSelection() {
    const sel = activeCustomSelection();
    if (!sel) return;
    const gone = sel.entries || [];
    for (const e of gone) {
      const key = selAudioKey(sel.id, e.name);
      const url = selUrls.get(key);
      if (url) { try { URL.revokeObjectURL(url); } catch (_) {} selUrls.delete(key); }
      edDbDelete('selection-audio', key).catch(() => {});
    }
    state.selections = customSelectionsList().filter(s => s && s.id !== sel.id);
    state.activeSelectionId = 'house';
    selDelArmed = false;
    if (selDelBtn) { selDelBtn.classList.remove('is-armed'); selDelBtn.textContent = 'Delete'; }
    persist();
    renderSelection();
    toast('Deleted selection "' + sel.name + '".', 2200);
  }

  function openNewSelectionModal() {
    if (!selNewDialog) return;
    selPendingFiles = [];
    if (selNewName) selNewName.value = '';
    if (selNewQueued) selNewQueued.textContent = 'Drop audio files here (or create empty and add later)';
    selNewDialog.classList.remove('hidden');
    if (selNewName) setTimeout(() => { try { selNewName.focus(); } catch (_) {} }, 20);
  }

  function closeNewSelectionModal() {
    if (!selNewDialog) return;
    selNewDialog.classList.add('hidden');
    selPendingFiles = [];
  }

  function queueModalFiles(fileList) {
    const arr = Array.from(fileList || []).filter(f => (window.SFX_PACK && window.SFX_PACK.isAudioFile)
      ? window.SFX_PACK.isAudioFile(f.name)
      : /\.(wav|wave|mp3|m4a|aac|ogg|oga|flac|opus|webm|aif|aiff)$/i.test(String(f.name || '')));
    if (!arr.length) { toast('No audio files found in that drop.', 2000); return; }
    selPendingFiles = selPendingFiles.concat(arr);
    if (selNewQueued) selNewQueued.textContent = selPendingFiles.length + ' audio ' + (selPendingFiles.length === 1 ? 'file' : 'files') + ' queued for this selection';
  }

  async function confirmCreateSelection() {
    const rawName = (selNewName && selNewName.value.trim()) || ('Selection ' + (customSelectionsList().length + 1));
    const sel = {
      id: 's-' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5),
      name: rawName.slice(0, 60),
      createdAt: new Date().toISOString(),
      entries: [],
      picks: {}
    };
    customSelectionsList().unshift(sel);
    state.activeSelectionId = 'sel:' + sel.id;
    const queued = selPendingFiles.slice();
    closeNewSelectionModal();
    let msg = 'Created selection "' + sel.name + '"';
    if (queued.length) {
      const res = await addFilesToSelection(sel, queued);
      msg += ' with ' + res.added + ' audio ' + (res.added === 1 ? 'file' : 'files');
    } else {
      persist();
    }
    selFilter = 'all';
    selQuery = '';
    if (selSearch) selSearch.value = '';
    renderSelection();
    toast(msg + '.', 2400);
  }

  function renderSelectionBatchBar() {
    const customSel = activeCustomSelection();
    const refId = activeRefPackId();
    const refDef = refId ? refPackDef(refId) : null;
    const batches = selectionCatalogBatches();
    if (state.activeSelectionId && state.activeSelectionId.startsWith('sel:') && !customSel) {
      state.activeSelectionId = 'house';
    }
    if (state.activeSelectionId && state.activeSelectionId.startsWith('ref:') && !refId) {
      state.activeSelectionId = 'house';
    }
    if (state.activeSelectionId && state.activeSelectionId.startsWith('batch:') && !batches.some(([b]) => b === activeCatalogBatch())) {
      state.activeSelectionId = 'house';
    }
    if (selBatchSelect) {
      const opts = ['<option value="house">House catalog · ' + SOUNDS.length + '</option>'];
      for (const rp of REF_PACK_DEFS) {
        const loaded = REF_PACK_CACHE.get(rp.id);
        const cnt = loaded ? loaded.keys.length : rp.count;
        opts.push('<option value="ref:' + esc(rp.id) + '">' + esc(rp.name) + ' · ' + cnt + ' (ref)</option>');
      }
      for (const [b, cnt] of batches) {
        opts.push('<option value="batch:' + esc(b) + '">Batch: ' + esc(b) + ' · ' + cnt + '</option>');
      }
      for (const s of customSelectionsList()) {
        opts.push('<option value="sel:' + esc(s.id) + '">' + esc(s.name) + ' · ' + ((s.entries && s.entries.length) || 0) + '</option>');
      }
      selBatchSelect.innerHTML = opts.join('');
      selBatchSelect.value = state.activeSelectionId || 'house';
    }
    if (selAddFilesBtn) selAddFilesBtn.classList.toggle('hidden', !customSel);
    if (selAddDirBtn) selAddDirBtn.classList.toggle('hidden', !customSel);
    if (selDelBtn) selDelBtn.classList.toggle('hidden', !customSel);
    if (selIntro) {
      selIntro.innerHTML = customSel
        ? ('Isolated selection: <b>' + esc(customSel.name) + '</b> (stored locally in this browser, completely separate from the ' + SOUNDS.length + ' house sounds). Drag audio files onto this bar or tap <b>+ Add audio</b>. <b>Send picks</b> downloads only this selection as JSON.')
        : (refDef
          ? ('Reference-only pack: <b>' + esc(refDef.name) + '</b> (kept separate from the ' + SOUNDS.length + ' house sounds and Trainer rounds; verify third-party terms before commercial use). <b>Download picks</b> saves only this pack as JSON.')
          : ('Classify every sound in the catalog: <b>1st Class</b> for premium ship-ready SFX, <b>2nd Class</b> for usable / decent SFX, or <b>3rd Class</b> for low-quality, super-niche SFX that are almost impossible to use. 3rd Class sounds drop out of trainer rounds; <b>Send picks</b> saves your classification on the server and falls back to a download when offline.'));
    }
    if (selExportBtn && !selExportBtn.disabled) {
      selExportBtn.textContent = (customSel || refDef) ? 'Download picks' : 'Send picks';
    }
  }

  function renderSelection() {
    if (!selGroups) return;
    renderSelectionBatchBar();
    const customSel = activeCustomSelection();
    const refId = activeRefPackId();
    const refLoaded = refId ? REF_PACK_CACHE.get(refId) : null;
    if (refId && !refLoaded) {
      const def = refPackDef(refId);
      const err = REF_PACK_ERRORS.get(refId);
      if (err) {
        selGroups.innerHTML = '<p class="sel-empty">Could not load ' + esc(def ? def.name : refId) + ' (' + esc(err) + ').</p>';
        if (selMeta) selMeta.textContent = 'LOAD FAILED';
      } else {
        selGroups.innerHTML = '<p class="sel-empty">Loading ' + esc(def ? def.name : refId) + '…</p>';
        if (selMeta) selMeta.textContent = 'LOADING…';
        ensureRefPackLoaded(refId);
      }
      if (selSource) selSource.classList.add('hidden');
      return;
    }
    const all = selectionCandidates();
    if (!all.length) {
      selGroups.innerHTML = customSel
        ? '<p class="sel-empty">This selection is empty. Click <b>+ Add audio</b> or drop audio files on the Selection bar above — they will stay separate from all ' + SOUNDS.length + ' house sounds.</p>'
        : (externalPackActive()
          ? '<p class="sel-empty">No sounds in this pack. Drop audio files with the pack button.</p>'
          : '<p class="sel-empty">No sounds in this catalog.</p>');
      if (selMeta) selMeta.textContent = customSel ? '0 SOUNDS · ISOLATED' : '0 SOUNDS';
      if (selSource) selSource.classList.toggle('hidden', !!customSel);
      return;
    }
    const c1 = all.filter(n => selectionPick(n) === 'class1').length;
    const c2 = all.filter(n => selectionPick(n) === 'class2').length;
    const c3 = all.filter(n => selectionPick(n) === 'class3').length;
    const open = all.length - c1 - c2 - c3;
    if (selMeta) selMeta.textContent = c1 + ' 1ST · ' + c2 + ' 2ND · ' + c3 + ' 3RD · ' + open + ' OPEN';
    if (selPills) {
      selPills.querySelectorAll('.sel-pill').forEach(btn => {
        btn.classList.toggle('on', btn.dataset.selFilter === selFilter);
      });
    }
    if (selSource) {
      selSource.classList.toggle('hidden', !!customSel || !!activeCatalogBatch());
      if (refLoaded) {
        const cats = refLoaded.categories || [];
        if (selRefCategory !== 'all' && !cats.some(c => c.name === selRefCategory)) selRefCategory = 'all';
        selSource.innerHTML = ['<option value="all">All categories · ' + all.length + '</option>']
          .concat(cats.map(c => '<option value="' + esc(c.name) + '">' + esc(c.name) + ' · ' + c.count + '</option>'))
          .join('');
        selSource.value = selRefCategory;
      } else if (!customSel && !activeCatalogBatch()) {
        const qCount = all.filter(n => String((SOUND_MAP.get(n) || {}).origin || '').startsWith('quarantine_')).length;
        const rCount = all.filter(n => n.startsWith('reels/')).length;
        const oCount = all.filter(n => n.startsWith('own-')).length;
        selSource.innerHTML = [
          '<option value="all">All categories · ' + all.length + '</option>',
          '<option value="quarantine">Quarantine SFX · ' + qCount + '</option>',
          '<option value="reels">Reels SFX · ' + rCount + '</option>',
          '<option value="own">Own sounds · ' + oCount + '</option>'
        ].join('');
        selSource.value = selSourceFilter;
      }
    }
    const q = selQuery.trim().toLowerCase();
    const visible = all.filter(name => {
      const pick = selectionPick(name) || 'open';
      if (selFilter !== 'all' && pick !== selFilter) return false;
      const meta = selEntryMeta(name);
      if (refLoaded) {
        if (selRefCategory !== 'all' && meta.category !== selRefCategory) return false;
      } else if (!customSel && !activeCatalogBatch()) {
        if (selSourceFilter === 'quarantine' && !String(meta.origin || '').startsWith('quarantine_')) return false;
        if (selSourceFilter === 'reels' && !name.startsWith('reels/')) return false;
        if (selSourceFilter === 'own' && !name.startsWith('own-')) return false;
      }
      if (!q) return true;
      return (name + ' ' + (meta.label || '') + ' ' + (meta.category || '') + ' ' + (meta.note || '') + ' ' + (meta.origin || '') + ' ' + (meta.license || '')).toLowerCase().includes(q);
    });
    if (!visible.length) {
      selGroups.innerHTML = '<p class="sel-empty">No sounds match this filter.</p>';
      return;
    }
    const displayItems = refLoaded ? visible.slice(0, selRefLimit) : visible;
    const remaining = visible.length - displayItems.length;
    const rowHtml = (name) => {
      const meta = selEntryMeta(name);
      const pick = selectionPick(name);
      const dur = meta.duration == null ? '' : meta.duration.toFixed(2) + 's';
      const displayName = customSel ? name : (refLoaded ? (meta.label || name) : shortSound(name));
      const badge = refLoaded && meta.thirdPartyFlag ? ('<span class="sel-ref-badge">' + esc(meta.thirdPartyFlag === 'youtube_rip' ? 'YT' : 'ES') + '</span>') : (refLoaded && meta.duplicateOf ? '<span class="sel-ref-badge">DUP</span>' : '');
      return '<article class="sel-row' + (pick ? ' is-' + pick : '') + '" data-sel-name="' + esc(name) + '">' +
        '<button type="button" class="pack-play" data-sel-play="' + esc(name) + '" aria-label="Play ' + esc(displayName) + '" title="Play"></button>' +
        '<div class="sel-main">' +
          '<span class="sel-name">' + esc(displayName) + badge + '</span>' +
          '<span class="sel-note">' + esc(meta.note) + '</span>' +
        '</div>' +
        (dur ? '<span class="sel-dur">' + dur + '</span>' : '') +
        '<div class="sel-acts">' +
          '<button type="button" class="sel-act dl" data-sel-dl="' + esc(name) + '" title="Download SFX" aria-label="Download ' + esc(displayName) + '">↓</button>' +
          '<button type="button" class="sel-act class1' + (pick === 'class1' ? ' on' : '') + '" data-sel-class="class1" data-sel-sound="' + esc(name) + '" aria-pressed="' + (pick === 'class1') + '" title="Premium, ship-ready">1st Class</button>' +
          '<button type="button" class="sel-act class2' + (pick === 'class2' ? ' on' : '') + '" data-sel-class="class2" data-sel-sound="' + esc(name) + '" aria-pressed="' + (pick === 'class2') + '" title="Usable / decent">2nd Class</button>' +
          '<button type="button" class="sel-act class3' + (pick === 'class3' ? ' on' : '') + '" data-sel-class="class3" data-sel-sound="' + esc(name) + '" aria-pressed="' + (pick === 'class3') + '" title="Low quality / super niche">3rd Class</button>' +
          (customSel ? '<button type="button" class="sel-row-del" data-sel-remove="' + esc(name) + '" title="Remove from this selection" aria-label="Remove ' + esc(name) + '">×</button>' : '') +
        '</div>' +
      '</article>';
    };
    const kindOf = (n) => selEntryMeta(n).kind;
    const groupsHtml = SEL_TIERS.map(group => {
      const items = displayItems.filter(n => kindOf(n) === group.id);
      if (!items.length) return '';
      return '<section class="sel-group" data-sel-group="' + group.id + '">' +
        '<div class="sel-group-head">' +
          '<span class="sel-group-name">' + esc(group.label) + '</span>' +
          '<span class="sel-group-hint">' + esc(group.hint) + '</span>' +
          '<span class="sel-group-count">' + items.length + ' SOUNDS</span>' +
        '</div>' +
        '<div class="sel-rows">' + items.map(rowHtml).join('') + '</div>' +
      '</section>';
    });
    const knownKinds = new Set(SEL_TIERS.map(g => g.id));
    const otherItems = displayItems.filter(n => !knownKinds.has(kindOf(n)));
    if (otherItems.length) {
      groupsHtml.push('<section class="sel-group" data-sel-group="other"><div class="sel-group-head"><span class="sel-group-name">Other</span><span class="sel-group-count">' + otherItems.length + ' SOUNDS</span></div><div class="sel-rows">' + otherItems.map(rowHtml).join('') + '</div></section>');
    }
    if (remaining > 0) {
      groupsHtml.push('<div class="sel-more-wrap"><button type="button" class="sel-more-btn" data-sel-more="1">Show ' + Math.min(100, remaining) + ' more (' + remaining + ' remaining)</button></div>');
    }
    selGroups.innerHTML = groupsHtml.join('');
  }

  function buildCurationPayload() {
    const customSel = activeCustomSelection();
    const refId = activeRefPackId();
    const refDef = refId ? refPackDef(refId) : null;
    const batch = activeCatalogBatch();
    const all = selectionCandidates();
    const pickOf = name => selectionPick(name) || 'open';
    const entry = name => {
      const m = selEntryMeta(name);
      return {
        sound: name,
        path: m.path,
        kind: m.kind || null,
        group: m.selectionGroup || (SOUND_MAP.get(name) || {}).selectionGroup || m.kind || null,
        duration: m.duration,
        note: m.note,
        pick: pickOf(name)
      };
    };
    const groups = {};
    for (const group of SEL_TIERS) {
      groups[group.id] = all.filter(n => selEntryMeta(n).kind === group.id).map(entry);
    }
    const c1 = all.filter(n => pickOf(n) === 'class1');
    const c2 = all.filter(n => pickOf(n) === 'class2');
    const c3 = all.filter(n => pickOf(n) === 'class3');
    return {
      library: customSel
        ? { kind: 'custom-selection', id: customSel.id, name: customSel.name, count: all.length }
        : (refDef
          ? { kind: 'reference-pack', id: refDef.id, name: refDef.name, count: all.length, referenceOnly: true }
          : (externalPackActive()
            ? { kind: 'imported', id: ACTIVE_PACK.id, name: ACTIVE_PACK.name, count: ACTIVE_PACK.entries.length }
            : (batch
              ? { kind: 'house-batch', batch, ref: 'catalog.json', version: CATALOG.version == null ? null : CATALOG.version }
              : { kind: 'house', ref: 'catalog.json', version: CATALOG.version == null ? null : CATALOG.version }))),
      selection: customSel ? { id: customSel.id, name: customSel.name, createdAt: customSel.createdAt } : null,
      updatedAt: new Date().toISOString(),
      counts: {
        total: all.length,
        candidates: all.length,
        class1: c1.length,
        class2: c2.length,
        class3: c3.length,
        keep: c1.length,
        weed: c3.length,
        open: all.length - c1.length - c2.length - c3.length
      },
      class1: c1.map(entry),
      class2: c2.map(entry),
      class3: c3.map(entry),
      keep: c1.map(entry),
      groups
    };
  }

  function downloadSoundFile(name) {
    const meta = selEntryMeta(name);
    const href = meta.objectUrl || meta.path;
    if (!href) { toast('Audio file unavailable.'); return; }
    const filename = (meta.path || name).split('/').pop();
    const a = document.createElement('a');
    a.href = href;
    a.download = customSelectionActive() ? name : filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
  }

  function downloadSelection() {
    try {
      const customSel = activeCustomSelection();
      const refId = activeRefPackId();
      const slug = customSel
        ? customSel.name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40)
        : (refId || '');
      const blob = new Blob([JSON.stringify(buildCurationPayload(), null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = slug ? (slug + '-selection.json') : 'soundfit-selection.json';
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 2000);
      toast('Selection downloaded.');
    } catch (e) {
      toast('Download failed.');
    }
  }

  async function sendSelection() {
    const picks = Object.keys(curationMap()).length;
    if (!picks) {
      toast('No picks yet. Classify a sound as 1st, 2nd, or 3rd Class first.', 3000);
      return;
    }
    if (externalPackActive() || customSelectionActive()) {
      downloadSelection();
      toast('This selection is local. Picks downloaded as a JSON file; nothing was uploaded.', 4200);
      return;
    }
    if (refPackActive()) {
      downloadSelection();
      toast('Reference pack picks downloaded as JSON; house catalog unchanged.', 4200);
      return;
    }
    if (selExportBtn) {
      selExportBtn.disabled = true;
      selExportBtn.textContent = 'Sending…';
    }
    try {
      sync.reportDirty = true;
      const res = await sendReport({ announce: false });
      if (res.ok) {
        const counts = buildCurationPayload().counts;
        toast('Picks sent · ' + counts.class1 + ' 1st · ' + counts.class2 + ' 2nd · ' + counts.class3 + ' 3rd · saved on the server.', 4200);
      } else {
        downloadSelection();
        toast('Offline. Picks saved here and downloaded as a file.', 4200);
      }
    } finally {
      if (selExportBtn) {
        selExportBtn.disabled = false;
        selExportBtn.textContent = customSelectionActive() ? 'Download picks' : 'Send picks';
      }
    }
  }

  function showSelection() {
    stopAudio();
    stopOverlayPlayback();
    if (typeof stopEditorPlayback === 'function') stopEditorPlayback();
    if (editorScreen) editorScreen.classList.add('hidden');
    startScreen.classList.add('hidden');
    trainerScreen.classList.add('hidden');
    reportScreen.classList.add('hidden');
    mapScreen.classList.add('hidden');
    overlayScreen.classList.add('hidden');
    selectionScreen.classList.add('hidden');
    hydrateSelectionBlobs();
    renderSelection();
    selectionScreen.classList.remove('hidden');
    selectionScreen.scrollTop = 0;
    selectionScreen.focus({ preventScroll: true });
  }

  function buildBoardPayload() {
    const pairs = boardPairs();
    const good = [];
    const bad = [];
    for (const e of pairs) {
      const entry = {
        animation: e.animation,
        sound: e.sound,
        score: Number(e.mean.toFixed(2)),
        n: e.n,
        fits: e.fits,
        captionId: e.captionId || null,
        path: soundMeta(e.sound).path
      };
      if (e.zone === 'good') good.push(entry);
      else if (e.zone === 'bad') bad.push(entry);
    }
    return { good, bad, updatedAt: boardStore().updatedAt || null };
  }

  function buildJson() {
    const s = getSummary();
    const byAnimation = {};
    for (const a of ANIMATIONS) {
      const d = s.byAnimation[a.id];
      byAnimation[a.id] = {
        label: d.label,
        ref: d.ref,
        n: d.n,
        fits: d.fits,
        notForText: d.notForText,
        mean: d.mean == null ? null : Number(d.mean.toFixed(2)),
        sounds: d.sounds.map(sd => ({
          sound: sd.sound,
          path: sd.path,
          audioRef: sd.ref,
          mean: Number(sd.mean.toFixed(2)),
          n: sd.n,
          fits: sd.fits,
          notForText: sd.notForText,
          flaws: sd.flaws,
          likes: sd.likes,
          clean: sd.clean
        }))
      };
    }
    const bySound = {};
    for (const sound of SOUNDS) {
      const d = s.bySound[sound];
      bySound[sound] = {
        n: d.n,
        path: d.path,
        catalogRef: d.ref,
        kind: d.kind,
        role: d.role,
        status: d.status,
        statusLabel: d.statusLabel,
        fits: d.fits,
        notForText: d.notForText,
        mean: d.mean == null ? null : Number(d.mean.toFixed(2)),
        best: d.best ? { animation: d.best.id, mean: Number(d.best.mean.toFixed(2)), n: d.best.n, fits: d.best.fits } : null,
        flaws: d.flaws,
        likes: d.likes,
        clean: d.clean
      };
    }
    const complaints = {};
    CONFIG.flaws.forEach(f => {
      const found = s.complaints.find(c => c.id === f.id);
      complaints[f.id] = found ? found.count : 0;
    });
    const likes = {};
    CONFIG.likes.forEach(l => {
      const found = s.likes.find(x => x.id === l.id);
      likes[l.id] = found ? found.count : 0;
    });
    const round2 = v => v == null ? null : Number(v.toFixed(2));
    const pack = buildPackManifest();
    const byStyle = {};
    for (const [id, d] of Object.entries(s.byStyle)) {
      byStyle[id] = {
        label: d.label,
        ref: d.ref,
        note: d.note,
        n: d.n,
        fits: d.fits,
        notForText: d.notForText,
        mean: round2(d.mean),
        verdict: d.verdict || typographyVerdict(d),
        sounds: d.sounds.map(entry => ({
          sound: entry.sound,
          n: entry.n,
          mean: round2(entry.mean),
          fits: entry.fits
        }))
      };
    }
    return {
      version: 8,
      reportId: sync.reportId,
      deviceId: sync.deviceId,
      app: 'soundfit',
      exportedAt: new Date().toISOString(),
      sessionSeconds: s.totalSeconds,
      catalog: catalogSnapshot(),
      library: externalPackActive()
        ? { kind: 'imported', id: ACTIVE_PACK.id, name: ACTIVE_PACK.name, count: ACTIVE_PACK.entries.length, createdAt: ACTIVE_PACK.createdAt }
        : { kind: 'house', ref: 'catalog.json', version: HOUSE_VERSION == null ? null : HOUSE_VERSION },
      selection: (state.session && state.session.selection) || state.adaptive.lastSelection || null,
      curation: buildCurationPayload(),
      adaptive: {
        rounds: state.adaptive.rounds || 0,
        lastSounds: state.adaptive.lastSounds || [],
        lastAnimations: state.adaptive.lastAnimations || []
      },
      sync: {
        pending: pendingRatings().length,
        lastSyncAt: sync.lastSyncAt,
        lastReportAt: sync.lastReportAt
      },
      ratings: state.ratings.map(r => {
        const tref = ratingTextRef(r);
        const aref = ratingAudioRef(r);
        return {
          id: r.id,
          round: Number.isFinite(Number(r.round)) ? Number(r.round) : null,
          animation: r.animation,
          sound: r.sound,
          caption: r.caption,
          captionText: tref.captionPlain,
          captionId: tref.captionId,
          captionRef: tref.captionRef,
          animationRef: tref.animationRef,
          style: r.style || 'caps',
          styleRef: tref.styleRef,
          textRef: tref,
          audioRef: aref,
          verdict: verdictOf(r),
          score: r.score,
          flaw: r.flaw || null,
          flaws: flawsOf(r),
          likes: likesOf(r),
          note: r.note || '',
          modelRank: r.modelRank == null ? null : Number(r.modelRank),
          modelZ: r.modelZ == null ? null : Number(r.modelZ),
          at: r.at,
          sessionId: r.sessionId || null
        };
      }),
      pack,
      board: buildBoardPayload(),
      overlays: buildStagePayload('overlay'),
      motion: buildStagePayload('motion'),
      customStages: customStageKeys().map(k => buildStagePayload(k)).filter(Boolean),
      referenceLibrary: buildReferenceLibraryPayload(),
      bins: buildBinsPayload(),
      removed: buildRemovedPayload(),
      stars: buildStarsPayload(),
      summary: {
        fits: s.fitsTotal,
        off: s.offTotal,
        notForText: s.notForTextTotal,
        mean: round2(s.mean),
        notes: s.noteCount,
        tags: s.tagTotal,
        choose: s.fitPairs.slice(0, 10).map(p => ({
          animation: p.animationId,
          animationRef: p.animationRef,
          sound: p.sound,
          audioPath: p.path,
          audioRef: p.ref,
          fits: p.fits,
          n: p.n,
          mean: round2(p.mean),
          exampleTextRef: p.textRef,
          exampleAudioRef: p.audioRef
        })),
        model: {
          n: s.model.n,
          fitsN: s.model.fitsN,
          fitsAvgRank: round2(s.model.fitsAvgRank),
          fitsTop3: round2(s.model.fitsTop3),
          offN: s.model.offN,
          offAvgRank: round2(s.model.offAvgRank),
          offTop3: round2(s.model.offTop3),
          librarySize: SOUNDS.length
        },
        byAnimation,
        byStyle,
        bySound,
        complaints,
        likes,
        packCounts: pack.counts,
        verdicts: verdictSnapshot(s.inference)
      }
    };
  }

  function modelLine(m) {
    if (!m.n) return 'No model ranks in this export.';
    const r = v => v == null ? '—' : v.toFixed(1);
    const p = v => v == null ? '—' : Math.round(v * 100) + '%';
    let out = 'When I tapped IT FITS, CLAP had ranked the sound #' + r(m.fitsAvgRank) + '/' + SOUNDS.length + ' on average (n=' + m.fitsN + ', top-3 ' + p(m.fitsTop3) + ').';
    if (m.offN) out += ' Marked off: #' + r(m.offAvgRank) + '/' + SOUNDS.length + ' (n=' + m.offN + ', top-3 ' + p(m.offTop3) + ').';
    if (m.fitsN && m.offN) {
      const d = m.offAvgRank - m.fitsAvgRank;
      if (d > 0.5) out += ' The prior agrees with the taps.';
      else if (d < -0.5) out += ' The prior disagrees with the taps; do not use it over them.';
      else out += ' No separation; the prior is a coin flip for this library.';
    }
    return out;
  }


  function fmtTime(sec) {
    sec = Math.max(0, Math.round(Number(sec) || 0));
    const h = Math.floor(sec / 3600);
    const m = Math.floor((sec % 3600) / 60);
    const s = sec % 60;
    if (h) return h + ':' + String(m).padStart(2, '0') + ':' + String(s).padStart(2, '0');
    return m + ':' + String(s).padStart(2, '0');
  }

  function plural(n, label) {
    if (Number(n) === 1) return label;
    return label + (label === label.toUpperCase() ? 'S' : 's');
  }

  function copyReport() {
    const text = JSON.stringify(buildReferenceLibraryPayload(), null, 2);
    const done = () => toast('Copied SFX Reference Library JSON.');
    if (navigator.clipboard && window.isSecureContext) {
      navigator.clipboard.writeText(text).then(done).catch(() => fallbackCopy(text, done));
    } else {
      fallbackCopy(text, done);
    }
  }

  function fallbackCopy(text, done) {
    try {
      const ta = document.createElement('textarea');
      ta.value = text;
      ta.setAttribute('readonly', '');
      ta.style.position = 'fixed';
      ta.style.top = '0';
      ta.style.left = '0';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      ta.setSelectionRange(0, text.length);
      const ok = document.execCommand('copy');
      ta.remove();
      if (ok) done();
      else toast('Copy failed. Download JSON instead.');
    } catch (e) {
      toast('Copy failed. Download JSON instead.');
    }
  }

  function downloadJson() {
    try {
      const blob = new Blob([JSON.stringify(buildReferenceLibraryPayload(), null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'sfx-reference-library.json';
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 2000);
      toast('SFX Reference Library downloaded.');
    } catch (e) {
      toast('Download failed.');
    }
  }

  function resetAll() {
    if (!window.confirm('Delete all ratings, stars, bins, combo zones, and stage picks?')) return;
    try { localStorage.removeItem(STORAGE_KEY); } catch (e) { /* ignore */ }
    state = freshState();
    sync.sent = {};
    sync.reportDirty = false;
    sync.lastError = null;
    sync.lastSyncAt = null;
    sync.lastManifestAt = null;
    sync.lastReportAt = null;
    sync.lastReportRatings = null;
    persistSync();
    pendingScore = null;
    criticOpen = false;
    selectedVerdict = null;
    selectedFlaws.clear();
    selectedLikes.clear();
    previewName = null;
    committing = false;
    boardFocus = null;
    boardSelected = null;
    stopAudio();
    renderReferenceBridge();
    renderBins();
    renderMap();
    showStart();
    toast('Cleared.');
  }

  function toast(msg, ms) {
    toastEl.textContent = msg;
    toastEl.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toastEl.classList.remove('show'), ms || 2200);
  }

  /* ---------- keyboard ---------- */

  function cancelCritic() {
    if (!criticOpen) return;
    closeCritic(false);
    renderDots();
  }

  function onKeyDown(e) {
    if (trainerScreen.classList.contains('hidden')) return;
    const active = document.activeElement;
    if (active === noteInput) return;
    const onButton = !!(active && active.tagName === 'BUTTON');

    if (criticOpen) {
      if (e.key === 'Backspace') {
        e.preventDefault();
        cancelCritic();
        return;
      }
      if (e.key === 'Escape') {
      if (e._sfxHandled || (e.target && e.target.closest && e.target.closest('.ed-scrub-edit'))) return;
        e.preventDefault();
        cancelCritic();
        return;
      }
      if (e.key === ' ' || (e.key === 'Enter' && !onButton)) {
        e.preventDefault();
        if (e.repeat) return;
        saveRating();
        return;
      }
      if (/^[0-9]$/.test(e.key)) {
        e.preventDefault();
        if (e.repeat) return;
        setScore(e.key === '0' ? 10 : Number(e.key));
        return;
      }
      if (e.repeat) return;
      const k = e.key.toLowerCase();
      if (k === 'e') {
        e.preventDefault();
        onFitsClick();
        return;
      }
      if (k === 'n') {
        e.preventDefault();
        onNotTextClick();
        return;
      }
      const like = likeByKey.get(k);
      if (like && pendingScore != null && pendingScore >= 7) {
        e.preventDefault();
        onLikeClick(like.id);
        return;
      }
      const flaw = flawByKey.get(k) || (k === ':' ? flawByKey.get(';') : null);
      if (flaw) {
        e.preventDefault();
        onFlawClick(flaw.id);
        return;
      }
      return;
    }

    if (e.key === 'Backspace') {
      if (onButton) return;
      e.preventDefault();
      if (pendingScore !== null) {
        pendingScore = null;
        renderDots();
      } else {
        undoLastRating();
      }
      return;
    }
    if (e.key === ' ' && !onButton) {
      e.preventDefault();
      if (e.repeat) return;
      replayCard();
      return;
    }
    if (/^[0-9]$/.test(e.key)) {
      e.preventDefault();
      if (e.repeat) return;
      const score = e.key === '0' ? 10 : Number(e.key);
      pickScore(score, dotFor(score));
      return;
    }
    if (e.key === '/') {
      e.preventDefault();
      return;
    }
  }

  /* ---------- wiring ---------- */

  function bindEvents() {
    startBtn.addEventListener('click', openTextMode);
    newRoundBtn.addEventListener('click', beginSession);
    reportBtn.addEventListener('click', showReport);
    reportCloseBtn.addEventListener('click', showStart);
    mapBtn.addEventListener('click', showMap);
    boardBtn.addEventListener('click', showMap);

    mapCloseBtn.addEventListener('click', showStart);

    overlayBtn.addEventListener('click', () => showStage('overlay'));
    motionBtn.addEventListener('click', () => showStage('motion'));
    selectionBtn.addEventListener('click', showSelection);
    if (editorBtn) editorBtn.addEventListener('click', showEditor);

    if (packBtn) packBtn.addEventListener('click', openPackDialog);
    if (packCloseBtn) packCloseBtn.addEventListener('click', closePackDialog);
    if (packDialog) packDialog.addEventListener('click', e => { if (e.target === packDialog) closePackDialog(); });
    if (packChipBtn) packChipBtn.addEventListener('click', () => {
      applyHousePack();
      toast('House catalog back on.', 3000);
    });
    if (packFilesBtn && packInput) packFilesBtn.addEventListener('click', () => packInput.click());
    if (packFolderBtn && packDirInput) packFolderBtn.addEventListener('click', () => packDirInput.click());
    if (packInput) packInput.addEventListener('change', () => {
      const files = Array.from(packInput.files || []);
      packInput.value = '';
      if (files.length) importPackFiles(files);
    });
    if (packDirInput) packDirInput.addEventListener('change', () => {
      const files = Array.from(packDirInput.files || []);
      packDirInput.value = '';
      if (files.length) importPackFiles(files);
    });
    if (packHouseBtn) packHouseBtn.addEventListener('click', () => {
      applyHousePack();
      renderPackPanel();
      toast('House catalog back on.', 3000);
    });
    if (packRemoveBtn) packRemoveBtn.addEventListener('click', async () => {
      applyHousePack();
      await removeSavedPack();
      state.packCuration = null;
      persist();
      renderPackPanel();
      toast('Pack removed from this browser.', 3200);
    });
    const hasFiles = e => !!(e.dataTransfer && Array.from(e.dataTransfer.types || []).indexOf('Files') >= 0);
    const inTimelineTarget = e => !!(e.target && e.target.closest && (e.target.closest('#sfxTimeline') || e.target.closest('#edMusicDropzone') || e.target.closest('#edDropZone')));
    let dragDepth = 0;
    window.addEventListener('dragenter', e => {
      if (!hasFiles(e)) return;
      dragDepth += 1;
      if (dropVeil) dropVeil.classList.toggle('hidden', inTimelineTarget(e));
    });
    window.addEventListener('dragover', e => {
      if (!hasFiles(e)) return;
      e.preventDefault();
      const overTl = inTimelineTarget(e);
      if (dropVeil) dropVeil.classList.toggle('hidden', overTl);
      if (packDrop) packDrop.classList.toggle('is-over', !overTl);
    });
    window.addEventListener('dragleave', e => {
      if (!hasFiles(e)) return;
      dragDepth = Math.max(0, dragDepth - 1);
      if (dragDepth) return;
      if (dropVeil) dropVeil.classList.add('hidden');
      if (packDrop) packDrop.classList.remove('is-over');
    });
    window.addEventListener('drop', e => {
      if (!hasFiles(e)) return;
      if (inTimelineTarget(e)) {
        dragDepth = 0;
        if (dropVeil) dropVeil.classList.add('hidden');
        if (packDrop) packDrop.classList.remove('is-over');
        return;
      }
      e.preventDefault();
      dragDepth = 0;
      if (dropVeil) dropVeil.classList.add('hidden');
      if (packDrop) packDrop.classList.remove('is-over');
      if (e.dataTransfer.files && e.dataTransfer.files.length) {
        const dropped = Array.from(e.dataTransfer.files);
        if (window.SFX_VIDEO_STAGE && dropped.some(f => window.SFX_VIDEO_STAGE.isVideoFile(f.name))) {
          if (editorScreen && !editorScreen.classList.contains('hidden')) {
            const vf = dropped.find(f => window.SFX_VIDEO_STAGE.isVideoFile(f.name));
            if (vf) edLoadLocalFile(vf);
          } else {
            importVideoStageFiles(dropped);
          }
        } else {
          importPackFiles(e.dataTransfer.files);
        }
      }
    });
    selectionCloseBtn.addEventListener('click', showStart);
    selExportBtn.addEventListener('click', sendSelection);
    if (selPills) {
      selPills.addEventListener('click', e => {
        const pill = e.target.closest('[data-sel-filter]');
        if (!pill) return;
        selFilter = pill.dataset.selFilter;
        renderSelection();
      });
    }
    if (selSource) {
      selSource.addEventListener('change', () => {
        if (activeRefPackId()) selRefCategory = selSource.value || 'all';
        else selSourceFilter = selSource.value;
        selRefLimit = 100;
        renderSelection();
      });
    }
    if (selSearch) {
      selSearch.addEventListener('input', () => {
        selQuery = selSearch.value;
        selRefLimit = 100;
        renderSelection();
      });
    }
    selGroups.addEventListener('click', e => {
      const more = e.target.closest('[data-sel-more]');
      if (more) { selRefLimit += 100; renderSelection(); return; }
      const play = e.target.closest('[data-sel-play]');
      if (play) { previewSelectionSound(play.dataset.selPlay); return; }
      const dl = e.target.closest('[data-sel-dl]');
      if (dl) { downloadSoundFile(dl.dataset.selDl); return; }
      const rm = e.target.closest('[data-sel-remove]');
      if (rm) { removeEntryFromActiveSelection(rm.dataset.selRemove); return; }
      const cls = e.target.closest('[data-sel-class]');
      if (cls) setSelection(cls.dataset.selSound, cls.dataset.selClass);
    });
    if (selBatchSelect) {
      selBatchSelect.addEventListener('change', () => {
        state.activeSelectionId = selBatchSelect.value || 'house';
        selRefCategory = 'all';
        selRefLimit = 100;
        selDelArmed = false;
        if (selDelBtn) { selDelBtn.classList.remove('is-armed'); selDelBtn.textContent = 'Delete'; }
        persist();
        renderSelection();
      });
    }
    if (selNewBtn) selNewBtn.addEventListener('click', openNewSelectionModal);
    if (selNewCancelBtn) selNewCancelBtn.addEventListener('click', closeNewSelectionModal);
    if (selNewCreateBtn) selNewCreateBtn.addEventListener('click', confirmCreateSelection);
    if (selNewName) selNewName.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); confirmCreateSelection(); } });
    if (selNewDialog) {
      selNewDialog.addEventListener('click', e => { if (e.target === selNewDialog) closeNewSelectionModal(); });
      selNewDialog.addEventListener('keydown', e => { if (e.key === 'Escape') { e.preventDefault(); closeNewSelectionModal(); } });
    }
    if (selNewFilesBtn && selAudioInput) selNewFilesBtn.addEventListener('click', () => { selAudioInput.dataset.target = 'modal'; selAudioInput.click(); });
    if (selNewDirBtn && selDirInput) selNewDirBtn.addEventListener('click', () => { selDirInput.dataset.target = 'modal'; selDirInput.click(); });
    if (selAddFilesBtn && selAudioInput) selAddFilesBtn.addEventListener('click', () => { selAudioInput.dataset.target = 'active'; selAudioInput.click(); });
    if (selAddDirBtn && selDirInput) selAddDirBtn.addEventListener('click', () => { selDirInput.dataset.target = 'active'; selDirInput.click(); });
    const handleSelInput = async (input) => {
      const files = Array.from(input.files || []);
      const target = input.dataset.target || 'active';
      input.value = '';
      if (!files.length) return;
      if (target === 'modal') { queueModalFiles(files); return; }
      const sel = activeCustomSelection();
      if (!sel) return;
      const res = await addFilesToSelection(sel, files);
      renderSelection();
      toast('Added ' + res.added + ' audio ' + (res.added === 1 ? 'file' : 'files') + (res.skipped ? ' (' + res.skipped + ' skipped)' : '') + '.', 2400);
    };
    if (selAudioInput) selAudioInput.addEventListener('change', () => handleSelInput(selAudioInput));
    if (selDirInput) selDirInput.addEventListener('change', () => handleSelInput(selDirInput));
    if (selNewDrop) {
      selNewDrop.addEventListener('dragover', e => { e.preventDefault(); selNewDrop.classList.add('is-over'); });
      selNewDrop.addEventListener('dragleave', () => selNewDrop.classList.remove('is-over'));
      selNewDrop.addEventListener('drop', e => { e.preventDefault(); selNewDrop.classList.remove('is-over'); if (e.dataTransfer && e.dataTransfer.files) queueModalFiles(e.dataTransfer.files); });
    }
    if (selBatchBar) {
      selBatchBar.addEventListener('dragover', e => { if (customSelectionActive()) { e.preventDefault(); selBatchBar.classList.add('is-drop-over'); } });
      selBatchBar.addEventListener('dragleave', () => selBatchBar.classList.remove('is-drop-over'));
      selBatchBar.addEventListener('drop', async e => {
        if (!customSelectionActive()) return;
        e.preventDefault();
        selBatchBar.classList.remove('is-drop-over');
        const sel = activeCustomSelection();
        if (sel && e.dataTransfer && e.dataTransfer.files) {
          const res = await addFilesToSelection(sel, e.dataTransfer.files);
          renderSelection();
          toast('Added ' + res.added + ' audio ' + (res.added === 1 ? 'file' : 'files') + '.', 2200);
        }
      });
    }
    if (selDelBtn) {
      selDelBtn.addEventListener('click', () => {
        if (!selDelArmed) {
          selDelArmed = true;
          selDelBtn.classList.add('is-armed');
          selDelBtn.textContent = 'Confirm delete';
          if (selDelTimer) clearTimeout(selDelTimer);
          selDelTimer = setTimeout(() => { selDelArmed = false; if (selDelBtn) { selDelBtn.classList.remove('is-armed'); selDelBtn.textContent = 'Delete'; } }, 3500);
          return;
        }
        if (selDelTimer) clearTimeout(selDelTimer);
        deleteActiveSelection();
      });
    }
    overlayFromReportBtn.addEventListener('click', () => showStage('overlay'));
    stageTabOverlay.addEventListener('click', () => showStage('overlay'));
    stageTabMotion.addEventListener('click', () => showStage('motion'));
    overlayCloseBtn.addEventListener('click', showStart);
    ovKind.addEventListener('change', () => {
      ovKindFilter = ovKind.value;
      ovSelected = new Set();
      renderOvTiles();
    });
    ovSelectAll.addEventListener('click', () => {
      const all = ovRows.length > 0 && ovRows.every(name => ovSelected.has(name));
      ovSelected = all ? new Set() : new Set(ovRows);
      renderOvTiles();
    });
    ovBinSelected.addEventListener('click', () => {
      if (!ovSelected.size) return;
      openBinDialog(Array.from(ovSelected), stageBinKey(stageKey));
    });
    criticBinBtn.addEventListener('click', () => {
      const card = currentCard();
      if (card) openBinDialog(card.sound, 'text');
    });
    binCancelBtn.addEventListener('click', closeBinDialog);
    binAll.addEventListener('change', () => setBinEntirely(binAll.checked));
    binConfirmBtn.addEventListener('click', () => {
      if (!binPending) return;
      const entirely = binAll.checked;
      const cats = entirely ? BIN_CATS.map(c => c.id) : Array.from(binCats.querySelectorAll('input:checked')).map(inp => inp.value);
      if (!cats.length) { toast('Pick a mode or remove entirely.'); return; }
      const sounds = binPending.sounds;
      closeBinDialog();
      binSound(sounds, cats, entirely);
    });
    binDialog.addEventListener('click', e => { if (e.target === binDialog) closeBinDialog(); });
    document.addEventListener('keydown', e => {
      if (packDialog && !packDialog.classList.contains('hidden')) {
        if (e.key === 'Escape') {
      if (e._sfxHandled || (e.target && e.target.closest && e.target.closest('.ed-scrub-edit'))) return; e.preventDefault(); e.stopPropagation(); closePackDialog(); return; }
        if (trapDialogFocus(packDialog, e)) return;
      }
      if (binDialog && !binDialog.classList.contains('hidden')) {
        if (e.key === 'Escape') {
      if (e._sfxHandled || (e.target && e.target.closest && e.target.closest('.ed-scrub-edit'))) return; e.preventDefault(); e.stopPropagation(); closeBinDialog(); return; }
        if (trapDialogFocus(binDialog, e)) return;
      }
      if (ovSettingsDialog && !ovSettingsDialog.classList.contains('hidden')) {
        if (trapDialogFocus(ovSettingsDialog, e)) return;
      }
    }, true);
    binReport.addEventListener('click', e => {
      const btn = e.target.closest('[data-unbin]');
      if (!btn) return;
      unbinSound(btn.dataset.unbin, btn.dataset.cat || null);
    });
    ovPlayBtn.addEventListener('click', () => { if (ovPlaying) ovPause(); else ovPlay(); });
    ovHideAll.addEventListener('click', toggleAllChips);
    ovMuteAll.addEventListener('click', toggleAllMute);
    ovVariantChips.addEventListener('click', e => {
      const chip = e.target.closest('[data-variant]');
      if (chip) switchVariant(chip.dataset.variant);
    });
    ovVariantAdd.addEventListener('click', addVariant);
    ovVariantRemove.addEventListener('click', removeVariant);
    if (ovSidebarBtn) ovSidebarBtn.addEventListener('click', () => { toggleOvSidebar(); syncOvSettingsUi(); });
    if (ovSfxBtn) ovSfxBtn.addEventListener('click', () => { toggleOvSfx(); syncOvSettingsUi(); });
    if (ovLayoutBtn) ovLayoutBtn.addEventListener('click', () => { toggleOvLayout(); syncOvSettingsUi(); });
    if (ovSettingsBtn) ovSettingsBtn.addEventListener('click', openOvSettings);
    if (ovSettingsClose) ovSettingsClose.addEventListener('click', closeOvSettings);
    if (ovSettingsDialog) ovSettingsDialog.addEventListener('click', e => { if (e.target === ovSettingsDialog) closeOvSettings(); });
    if (ovSetThemeLight) ovSetThemeLight.addEventListener('click', () => applyTheme('light'));
    if (ovSetThemeDark) ovSetThemeDark.addEventListener('click', () => applyTheme('dark'));
    if (ovSetLayoutSplit) ovSetLayoutSplit.addEventListener('click', () => { ovLayoutMode = 'split'; applyOvLayout(); try { localStorage.setItem(OV_LAYOUT_KEY, ovLayoutMode); } catch (_) {} syncOvSettingsUi(); });
    if (ovSetLayoutClassic) ovSetLayoutClassic.addEventListener('click', () => { ovLayoutMode = 'classic'; applyOvLayout(); try { localStorage.setItem(OV_LAYOUT_KEY, ovLayoutMode); } catch (_) {} syncOvSettingsUi(); });
    if (ovSetSidebarChk) ovSetSidebarChk.addEventListener('click', () => { toggleOvSidebar(); syncOvSettingsUi(); });
    if (ovSetSfxChk) ovSetSfxChk.addEventListener('click', () => { toggleOvSfx(); syncOvSettingsUi(); });
    if (ovSetSnapChk) ovSetSnapChk.addEventListener('click', () => { if (window.SFX_TIMELINE && window.SFX_TIMELINE.toggleSnap) window.SFX_TIMELINE.toggleSnap(); syncOvSettingsUi(); });
    if (ovSetHeightSlider) ovSetHeightSlider.addEventListener('input', () => {
      const h = Number(ovSetHeightSlider.value) || 52;
      if (window.SFX_TIMELINE && window.SFX_TIMELINE.setLaneHeight) window.SFX_TIMELINE.setLaneHeight(h);
      if (ovSetHeightVal) ovSetHeightVal.textContent = h + 'px';
    });
    if (ovKeyList) ovKeyList.addEventListener('click', e => {
      const btn = e.target.closest('[data-kb-action]');
      if (!btn) return;
      const id = btn.dataset.kbAction;
      recordingKbAction = recordingKbAction === id ? null : id;
      renderOvKeybinds();
    });
    if (ovKeyResetBtn) ovKeyResetBtn.addEventListener('click', () => {
      OV_KEYBIND_DEFS.forEach(d => { ovKeybinds[d.id] = d.def; });
      recordingKbAction = null;
      saveOvKeybinds();
      renderOvKeybinds();
      toast('Stage keybinds reset to defaults.');
    });
    window.addEventListener('keydown', handleOverlayStageKeyDown, true);
    if (ovComboBtn) {
      ovComboBtn.addEventListener('click', e => {
        e.stopPropagation();
        const isOpen = ovComboMenu && !ovComboMenu.classList.contains('hidden');
        setComboMenuOpen(!isOpen);
      });
    }
    if (ovVideosBtn) {
      ovVideosBtn.addEventListener('click', e => {
        e.stopPropagation();
        setComboMenuOpen(false);
        const isOpen = ovVideosMenu && !ovVideosMenu.classList.contains('hidden');
        setVideoLibOpen(!isOpen);
      });
    }
    if (ovImportCatSeg) {
      ovImportCatSeg.addEventListener('click', e => {
        const btn = e.target.closest('[data-import-cat]');
        if (!btn) return;
        ovImportCat = btn.dataset.importCat || 'auto';
        ovImportCatSeg.querySelectorAll('[data-import-cat]').forEach(b => b.setAttribute('aria-pressed', String(b === btn)));
      });
    }
    if (ovVideosList) {
      ovVideosList.addEventListener('click', e => {
        const del = e.target.closest('[data-vlib-del]');
        if (del) {
          e.stopPropagation();
          removeCustomVideoStage(del.dataset.vlibDel);
          return;
        }
        const item = e.target.closest('[data-vlib-key]');
        if (item) {
          showStage(item.dataset.vlibKey);
          setVideoLibOpen(false);
        }
      });
    }
    if (ovAddVideoBtn && ovVideoInput) {
      ovAddVideoBtn.addEventListener('click', () => ovVideoInput.click());
      ovVideoInput.addEventListener('change', () => {
        if (ovVideoInput.files && ovVideoInput.files.length) importVideoStageFiles(ovVideoInput.files);
        ovVideoInput.value = '';
      });
    }
    if (ovAddBeatBtn) ovAddBeatBtn.addEventListener('click', addCustomBeatAtPlayhead);
    if (ovInfoBtn) {
      ovInfoBtn.addEventListener('click', e => {
        e.stopPropagation();
        setComboMenuOpen(false);
        setVideoLibOpen(false);
        const isOpen = ovInfoPopover && !ovInfoPopover.classList.contains('hidden');
        setInfoOpen(!isOpen);
      });
    }
    if (ovRedecodeBtn) ovRedecodeBtn.addEventListener('click', () => { setInfoOpen(false); setVideoLibOpen(true); redecodeCustomStage(stageKey); });
    if (ovVideoMuteBtn) ovVideoMuteBtn.addEventListener('click', e => { e.stopPropagation(); toggleOvVideoMute(); });
    if (ovVideoVolSlider) ovVideoVolSlider.addEventListener('input', () => setOvVideoVolume(ovVideoVolSlider.value));
    document.addEventListener('click', e => {
      if (ovComboMenu && !ovComboMenu.classList.contains('hidden') && !e.target.closest('#ovComboWrap')) {
        setComboMenuOpen(false);
      }
      if (ovVideosMenu && !ovVideosMenu.classList.contains('hidden') && !e.target.closest('#ovVideoLibWrap')) {
        setVideoLibOpen(false);
      }
      if (ovInfoPopover && !ovInfoPopover.classList.contains('hidden') && !e.target.closest('#ovInfoWrap')) {
        setInfoOpen(false);
      }
    });
    document.addEventListener('keydown', e => {
      if (e.key === 'Escape' && ovComboMenu && !ovComboMenu.classList.contains('hidden')) {
        setComboMenuOpen(false);
      }
      if (e.key === 'Escape' && ovVideosMenu && !ovVideosMenu.classList.contains('hidden')) {
        setVideoLibOpen(false);
      }
      if (e.key === 'Escape' && ovInfoPopover && !ovInfoPopover.classList.contains('hidden')) {
        setInfoOpen(false);
      }
    });
    if (ovSendBtn) ovSendBtn.addEventListener('click', () => sendReferenceDirect(stageCategoryOf(stageKey)));
    const capSendBtn = document.getElementById('capSendBtn');
    if (capSendBtn) capSendBtn.addEventListener('click', () => sendReferenceDirect('caption'));
    const capAnimSel = document.getElementById('capAnimSel');
    if (capAnimSel) capAnimSel.addEventListener('change', () => { capAnimId = capAnimSel.value; renderCaptionStage(); });
    const capStyleSel = document.getElementById('capStyleSel');
    if (capStyleSel) capStyleSel.addEventListener('change', () => { capStyleId = capStyleSel.value; renderCaptionStage(); });
    const capNextBtn = document.getElementById('capNextBtn');
    if (capNextBtn) capNextBtn.addEventListener('click', () => { capIdx = (capIdx + 1) % Math.max(1, CAPTIONS.length); renderCaptionStage(); });
    const capTileList = document.getElementById('capTileList');
    if (capTileList) {
      capTileList.addEventListener('click', e => {
        const play = e.target.closest('[data-cap-play]');
        if (play) { previewSound(play.dataset.capPlay); return; }
        const star = e.target.closest('[data-cap-star]');
        if (star) { toggleStar(star.dataset.capStar); renderCaptionTiles(); return; }
        const bin = e.target.closest('[data-cap-bin]');
        if (bin) { openBinDialog(bin.dataset.capBin, 'text'); return; }
        const bind = e.target.closest('[data-cap-bind]');
        if (bind) {
          captionStore().picks[capAnimId] = bind.dataset.capBind;
          persist();
          renderCaptionTiles();
          syncCaptionTimeline();
          previewSound(bind.dataset.capBind);
        }
      });
    }
    ovReportBtn.addEventListener('click', () => sendReferenceDirect(stageCategoryOf(stageKey)));
    ovScrub.addEventListener('input', () => {
      ovPause();
      const t = Number(ovScrub.value) / 1000;
      const sheet = stageCueSheet();
      ovFired = new Set(sheet ? sheet.cues.filter(c => c.sound && c.playAt < t).map(c => c.eventId) : []);
      if (ovReady()) {
        ovSeek(t);
      } else {
        ovSyncTime(t);
        if (window.SFX_TIMELINE && window.SFX_TIMELINE.seek) window.SFX_TIMELINE.seek(t, { fromVideo: true });
      }
    });
    ovVideo.addEventListener('loadedmetadata', () => {
      ovLoaded = true;
      ovScrub.max = String(Math.round((ovVideo.duration || 7) * 1000));
      if (ovHoldPending) { ovHoldPending = false; ovShowHold(); }
      else ovSyncTime(ovVideo.currentTime);
    });
    if (ovVideo.readyState >= 1) {
      ovLoaded = true;
      ovScrub.max = String(Math.round((ovVideo.duration || 7) * 1000));
    }
    ovVideo.addEventListener('timeupdate', () => { if (!ovPlaying) ovSyncTime(ovVideo.currentTime); });
    ovVideo.addEventListener('ended', () => {
      ovPause();
      if (stageKey === 'motion') ovShowHold();
    });
    ovTiles.addEventListener('click', e => {
      const pick = e.target.closest('[data-ov-pick]');
      if (pick) { togglePick(pick.dataset.ovPick, pick.checked); return; }
      const star = e.target.closest('[data-ov-star]');
      if (star) { toggleStar(star.dataset.ovStar); return; }
      const bin = e.target.closest('[data-ov-bin]');
      if (bin) { openBinDialog(bin.dataset.ovBin, stageBinKey(stageKey)); return; }
      const play = e.target.closest('[data-ov-play]');
      if (play) previewSound(play.dataset.ovPlay);
    });
    ovTiles.addEventListener('pointerdown', e => {
      const tile = e.target.closest('.ov-tile');
      if (!tile || e.target.closest('.ov-tile-play') || e.target.closest('.ov-bin') ||
        e.target.closest('.ov-star') || e.target.closest('.ov-pick') || e.button !== 0) return;
      ovDrag = { sound: tile.dataset.sound, tile, startX: e.clientX, startY: e.clientY, active: false, ghost: null, pointerId: e.pointerId };
      try { tile.setPointerCapture(e.pointerId); } catch (_) {}
    });
    window.addEventListener('pointermove', e => {
      if (!ovDrag || e.pointerId !== ovDrag.pointerId) return;
      if (!ovDrag.active) {
        if (Math.hypot(e.clientX - ovDrag.startX, e.clientY - ovDrag.startY) < 7) return;
        ovDrag.active = true;
        ovDrag.tile.classList.add('dragging');
        ovDrag.ghost = document.createElement('div');
        ovDrag.ghost.className = 'ov-ghost';
        ovDrag.ghost.textContent = shortSound(ovDrag.sound);
        document.body.appendChild(ovDrag.ghost);
      }
      e.preventDefault();
      ovDrag.ghost.style.left = e.clientX + 'px';
      ovDrag.ghost.style.top = e.clientY + 'px';
      const overVideo = ovPointInFrame(e.clientX, e.clientY);
      const overTimeline = !!(window.SFX_TIMELINE && window.SFX_TIMELINE.isPointInTimeline && window.SFX_TIMELINE.isPointInTimeline(e.clientX, e.clientY));
      ovMark.classList.toggle('hot', overVideo);
      if (overTimeline && window.SFX_TIMELINE.previewTileHover) {
        window.SFX_TIMELINE.previewTileHover(e.clientX, e.clientY, ovDrag.sound);
      } else if (window.SFX_TIMELINE && window.SFX_TIMELINE.clearTileHover) {
        window.SFX_TIMELINE.clearTileHover();
      }
    });
    window.addEventListener('pointerup', e => {
      if (!ovDrag || e.pointerId !== ovDrag.pointerId) return;
      const drop = ovDrag;
      const overVideo = drop.active && ovPointInFrame(e.clientX, e.clientY);
      const overTimeline = drop.active && !!(window.SFX_TIMELINE && window.SFX_TIMELINE.isPointInTimeline && window.SFX_TIMELINE.isPointInTimeline(e.clientX, e.clientY));
      if (window.SFX_TIMELINE && window.SFX_TIMELINE.clearTileHover) window.SFX_TIMELINE.clearTileHover();
      try { drop.tile.releasePointerCapture(drop.pointerId); } catch (_) {}
      ovEndDrag();
      if (!drop.active) { assignOverlaySound(ovEventId, drop.sound); return; }
      if (overTimeline) {
        let dropTargetEv = ovEventId;
        if (!dropTargetEv || dropTargetEv === '__playhead__') {
          const created = ensureBeatAtTime((ovVideo && Number.isFinite(ovVideo.currentTime)) ? ovVideo.currentTime : 0);
          if (created) dropTargetEv = created.id;
        }
        const res = window.SFX_TIMELINE.dropTileAtPoint(drop.sound, e.clientX, e.clientY, dropTargetEv);
        if (res) {
          if (res.eventId) {
            stageStore(stageKey).picks[res.eventId] = drop.sound;
            ovEventId = res.eventId;
            ovSetMark(ovEventId);
          }
          persist();
          renderOvRail();
          renderOvHits();
          renderOvCues();
          renderOvTiles();
          renderStageChrome();
          renderStageReports();
          previewSound(drop.sound);
          toast('Placed ' + shortSound(drop.sound) + ' at ' + res.startTime.toFixed(2) + 's');
          return;
        }
      }
      if (overVideo) {
        const hits = Array.from(ovHits.querySelectorAll('.ov-hit'));
        const hitBtn = hits.find(btn => {
          const r = btn.getBoundingClientRect();
          return e.clientX >= r.left && e.clientX <= r.right && e.clientY >= r.top && e.clientY <= r.bottom;
        });
        const targetEv = (hitBtn && hitBtn.dataset.event) || ovEventId;
        selectOverlayElement(targetEv);
        assignOverlaySound(targetEv, drop.sound);
        return;
      }
      toast('Drop the tile on the video or timeline.');
    });
    window.addEventListener('pointercancel', e => {
      if (!ovDrag || e.pointerId !== ovDrag.pointerId) return;
      if (window.SFX_TIMELINE && window.SFX_TIMELINE.clearTileHover) window.SFX_TIMELINE.clearTileHover();
      ovEndDrag();
    });
    modeBoard.addEventListener('click', () => setBoardMode('board'));
    modeGraph.addEventListener('click', () => setBoardMode('graph'));
    mapFilters.addEventListener('click', e => {
      const chip = e.target.closest('.chip');
      if (!chip) return;
      boardFilter = chip.dataset.band;
      mapFilters.querySelectorAll('.chip').forEach(c => c.setAttribute('aria-pressed', String(c === chip)));
      renderMap();
    });
    mapSearch.addEventListener('input', () => {
      boardQuery = mapSearch.value.trim();
      renderMap();
    });
    const mapClearFocusBtn = document.getElementById('mapClearFocusBtn');
    if (mapClearFocusBtn) {
      mapClearFocusBtn.addEventListener('click', () => {
        boardFocus = null;
        renderMap();
      });
    }

    mapScreen.addEventListener('pointerdown', e => {
      const play = e.target.closest('.play');
      if (play) {
        e.preventDefault();
        e.stopPropagation();
        previewSound(play.dataset.play);
        return;
      }
      const tile = e.target.closest('.tile');
      if (!tile) return;
      e.preventDefault();
      beginTileGesture(tile, e);
    });

    mapScreen.addEventListener('keydown', e => {
      if (e.key !== 'Enter' && e.key !== ' ') return;
      const tile = e.target.closest('.tile');
      if (!tile) return;
      e.preventDefault();
      openPreview(tile.dataset.key);
    });

    mapPreview.addEventListener('click', e => {
      const btn = e.target.closest('[data-act]');
      if (!btn) return;
      setPairZone(boardSelected, btn.dataset.act);
      refreshPreview();
    });

    graphSvg.addEventListener('pointerover', e => {
      const node = e.target.closest('.node');
      if (node) graphHighlight(node);
    });
    graphSvg.addEventListener('pointerleave', () => graphHighlight(null));

    graphSvg.addEventListener('click', e => {
      const node = e.target.closest('.node');
      if (!node) {
        if (boardFocus) { boardFocus = null; renderMap(); }
        return;
      }
      const type = node.dataset.type;
      const id = node.dataset.id;
      boardFocus = boardFocus && boardFocus.type === type && boardFocus.id === id ? null : { type, id };
      renderMap();
    });

    document.querySelectorAll('[data-theme-toggle]').forEach(btn => {
      btn.addEventListener('click', toggleTheme);
    });
    document.querySelectorAll('[data-go-home]').forEach(btn => {
      btn.addEventListener('click', showStart);
    });

    endBtn.addEventListener('click', () => {
      if (criticOpen || committing) return;
      showStart();
    });

    stageEl.addEventListener('click', e => {
      if (e.target.closest('button')) return;
      if (criticOpen || committing) return;
      trainerScreen.focus({ preventScroll: true });
      replayCard();
    });

    replayBtn.addEventListener('click', e => {
      e.stopPropagation();
      if (criticOpen || committing) return;
      replayCard();
    });

    criticBackBtn.addEventListener('click', cancelCritic);
    saveBtn.addEventListener('click', saveRating);
    critic.addEventListener('click', e => {
      if (!criticOpen || e.target.closest('.critic-shell')) return;
      cancelCritic();
    });
    fitsBtn.addEventListener('click', onFitsClick);
    nfBtn.addEventListener('click', onNotTextClick);

    noteInput.addEventListener('keydown', e => {
      e.stopPropagation();
      if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) {
        e.preventDefault();
        saveRating();
      } else if (e.key === 'Escape') {
        e.preventDefault();
        noteInput.blur();
        trainerScreen.focus({ preventScroll: true });
      }
    });

    tabAnim.addEventListener('click', () => setTab('anim'));
    tabSound.addEventListener('click', () => setTab('sound'));
    tabPack.addEventListener('click', () => setTab('pack'));

    packPanel.addEventListener('click', e => {
      const play = e.target.closest('[data-pack-play]');
      if (play) { previewSound(play.dataset.packPlay); return; }
      const dot = e.target.closest('[data-pack-score]');
      if (dot) {
        const row = dot.closest('.pack-row');
        if (row) setPackScore(row.dataset.sound, Number(dot.dataset.packScore));
      }
    });
    const closeExport = () => {
      const menu = document.getElementById('exportMenu');
      if (menu) menu.open = false;
    };
    copyBtn.addEventListener('click', () => { closeExport(); copyReport(); });
    syncBtn.addEventListener('click', () => { syncAll({ announce: true, forceReport: true }); });
    jsonBtn.addEventListener('click', () => { closeExport(); downloadJson(); });
    const refBridgeCards = document.getElementById('refBridgeCards');
    if (refBridgeCards) {
      refBridgeCards.addEventListener('click', e => {
        const openBtn = e.target.closest('[data-ref-open]');
        if (openBtn) showStage(openBtn.dataset.refOpen);
      });
      refBridgeCards.addEventListener('change', e => {
        const modeSel = e.target.closest('[data-ref-mode]');
        if (modeSel) {
          stageStore(modeSel.dataset.refMode).spatialMode = modeSel.value;
          persist();
        }
      });
      refBridgeCards.addEventListener('input', e => {
        const ctxInp = e.target.closest('[data-ref-ctx]');
        if (ctxInp) {
          stageStore(ctxInp.dataset.refCtx).circumstance = ctxInp.value;
          persist();
        }
      });
    }
    document.addEventListener('click', e => {
      const menu = document.getElementById('exportMenu');
      if (menu && menu.open && !e.target.closest('#exportMenu')) menu.open = false;
    });
    againBtn.addEventListener('click', beginSession);
    resetBtn.addEventListener('click', resetAll);

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('online', () => {
      if (pendingRatings().length || sync.reportDirty) syncAll({ silent: true });
    });
  }

  function esc(value) {
    return String(value).replace(/[&<>"']/g, c => ({
      '&': '&amp;',
      '<': '&lt;',
      '>': '&gt;',
      '"': '&quot;',
      "'": '&#39;'
    })[c]);
  }

  /* ---------- boot ---------- */


  /* ---------- SOUNDFIT Duolingo × CapCut Audio Studio ---------- */
  const VED = window.SFX_VIDEO_EDITOR || null;
  const CC  = window.SFX_CAPCUT || null;
  const edAttrClipboard = (CC && CC.createAttributesClipboard) ? CC.createAttributesClipboard() : null;
  let edShuttleRate = 0;
  let edFreezeActive = false;
  let edMobileTab = 'stage';
  let edLastTransitionKey = '';
  let edLastCompKey = '';
  let edLastGradedTime = -1;
  let edLastGradedKey = '';
  const editorBtn         = $('#editorBtn');
  const editorScreen      = $('#editorScreen');
  const edCloseBtn        = $('#edCloseBtn');
  const edVideosBtn       = $('#edVideosBtn');
  const edVideosBtnThumb  = $('#edVideosBtnThumb');
  const edVideosBtnName   = $('#edVideosBtnName');
  const edVideosCount     = $('#edVideosCount');
  const edVideosSub       = $('#edVideosSub');
  const edVideosCloseBtn  = $('#edVideosCloseBtn');
  const edDropZone        = $('#edDropZone');
  const edVideosMenu      = $('#edVideosMenu');
  const edVideosList      = $('#edVideosList');
  const edFullscreenBtn   = $('#edFullscreenBtn');
  const edLoadBtn         = $('#edLoadBtn');
  const edVideoFileInput  = $('#edVideoFileInput');
  const edExportBtn       = $('#edExportBtn');
  const edExportBtnLabel  = $('#edExportBtnLabel');
  const edExportPop       = $('#edExportPop');
  const edExportSummary   = $('#edExportSummary');
  const edExportDetails   = $('#edExportDetails');
  const edExportCopyBtn   = $('#edExportCopyBtn');
  const edExportName      = $('#edExportName');
  const edExportExt       = $('#edExportExt');
  const edExportProgressWrap = $('#edExportProgressWrap');
  const edExportProgLabel = $('#edExportProgLabel');
  const edExportProgPct   = $('#edExportProgPct');
  const edExportProgFill  = $('#edExportProgFill');
  const edExportRunBtn    = $('#edExportRunBtn');
  const edExportCancelBtn = $('#edExportCancelBtn');
  const edViewport        = $('#edViewport');
  const edVideo           = $('#edVideo');
  const edEmpty           = $('#edEmpty');
  const edEmptyLoadBtn    = $('#edEmptyLoadBtn');
  const edAgentSourceBanner = $('#edAgentSourceBanner');
  const edAgentSourceMeta = $('#edAgentSourceMeta');
  const edAgentSourceBadge = $('#edAgentSourceBadge');
  const edAgentSelectFileBtn = $('#edAgentSelectFileBtn');
  const edAgentApplyPlanBtn = $('#edAgentApplyPlanBtn');
  const edPlayBtn         = $('#edPlayBtn');
  const edStepBackBtn     = $('#edStepBackBtn');
  const edStepFwdBtn      = $('#edStepFwdBtn');
  const edTimecode        = $('#edTimecode');
  const edMuteBtn         = $('#edMuteBtn');
  const edVolSlider       = $('#edVolSlider');
  const edSetInBtn        = $('#edSetInBtn');
  const edSetOutBtn       = $('#edSetOutBtn');
  const edSplitBtn        = $('#edSplitBtn');
  const edResetBtn        = $('#edResetBtn');
  const edAudioTabs       = $('#edAudioTabs');
  const edMusicUploadBar  = $('#edMusicUploadBar');
  const edMusicDropzone   = $('#edMusicDropzone');
  const edMusicFileInput  = $('#edMusicFileInput');
  const edMusicPreviewBar = $('#edMusicPreviewBar');
  const edMusicPrevStop   = $('#edMusicPrevStop');
  const edMusicPrevName   = $('#edMusicPrevName');
  const edMusicPrevTime   = $('#edMusicPrevTime');
  const edSfxPills        = $('#edSfxPills');
  const edRefCatSelect    = $('#edRefCatSelect');
  const edSfxCount        = $('#edSfxCount');
  let edRefCat = 'all';
  let edRefLimit = 100;
  const edSfxSearch       = $('#edSfxSearch');
  const edSfxList         = $('#edSfxList');
  const edTimelineSlot    = $('#edTimelineSlot');
  const edInspContext     = $('#edInspContext');
  const edInspTabs        = $('#edInspTabs');
  const edInspSfxBody     = $('#edInspSfxBody');
  const edInspVideoBody   = $('#edInspVideoBody');
  const edInspVoiceFxBody = $('#edInspVoiceFxBody');
  const edVfxTargetName   = $('#edVfxTargetName');
  const edVfxResetBtn     = $('#edVfxResetBtn');
  const edVfxGrid         = $('#edVfxGrid');
  const edInspDot         = $('#edInspDot');
  const edInspName        = $('#edInspName');
  const edInspMeta        = $('#edInspMeta');
  const edInspGain        = $('#edInspGain');
  const edInspGainVal     = $('#edInspGainVal');
  const edInspFadeIn      = $('#edInspFadeIn');
  const edInspFadeInVal   = $('#edInspFadeInVal');
  const edInspFadeOut     = $('#edInspFadeOut');
  const edInspFadeOutVal  = $('#edInspFadeOutVal');
  const edInspAddKfBtn    = $('#edInspAddKfBtn');
  const edInspKfList      = $('#edInspKfList');
  const edInspMuteBtn     = $('#edInspMuteBtn');
  const edInspSplitBtn    = $('#edInspSplitBtn');
  const edInspDupBtn      = $('#edInspDupBtn');
  const edInspDelBtn      = $('#edInspDelBtn');
  const edInspVidName     = $('#edInspVidName');
  const edInspVidSub      = $('#edInspVidSub');
  const edInspVidVol      = $('#edInspVidVol');
  const edInspVidVolVal   = $('#edInspVidVolVal');
  const edInspVidMuteBtn  = $('#edInspVidMuteBtn');
  const edInspSegLabel    = $('#edInspSegLabel');
  const edInspSegMuteBtn  = $('#edInspSegMuteBtn');
  const edInspSegRange    = $('#edInspSegRange');
  const edSegChips        = $('#edSegChips');
  const edDelSegBtn       = $('#edDelSegBtn');
  const edCaptionBandGuide = $('#edCaptionBandGuide');
  const edPlanBanner      = $('#edPlanBanner');
  const edPlanBannerMeta  = $('#edPlanBannerMeta');
  const edPlanClearBtn    = $('#edPlanClearBtn');
  const edInspLintBadge   = $('#edInspLintBadge');
  const edInspLintBody    = $('#edInspLintBody');
  const edLintSummary     = $('#edLintSummary');
  const edInspLintList    = $('#edInspLintList');
  const edExportPlanRow   = $('#edExportPlanRow');
  const edExportPlanBtn   = $('#edExportPlanBtn');
  const edCopyPlanBtn     = $('#edCopyPlanBtn');
  const edStageInner      = $('#edStageInner');
  const edSafeZoneGuide   = $('#edSafeZoneGuide');
  const edThirdsGuide     = $('#edThirdsGuide');
  const edLiveOverlays    = $('#edLiveOverlays');
  const edLiveInserts     = $('#edLiveInserts');
  const edLiveCaption     = $('#edLiveCaption');
  const edSwarmStageCard  = $('#edSwarmStageCard');
  const edGuideSafeBtn    = $('#edGuideSafeBtn');
  const edGuideGridBtn    = $('#edGuideGridBtn');
  const edGuideCapsBtn    = $('#edGuideCapsBtn');
  const edAspectBtn       = $('#edAspectBtn');
  const edVideoTrackScroll = $('#edVideoTrackScroll');
  const edVideoTrackCanvas = $('#edVideoTrackCanvas');
  const edT1Lane          = $('#edT1Lane');
  const edV1Lane          = $('#edV1Lane');
  const edVTrackPlayhead  = $('#edVTrackPlayhead');
  const edSpeedRow        = $('#edSpeedRow');
  const edSpeedVal        = $('#edSpeedVal');
  const edTrResetBtn      = $('#edTrResetBtn');
  const edTrScale         = $('#edTrScale');
  const edTrScaleVal      = $('#edTrScaleVal');
  const edTrRot           = $('#edTrRot');
  const edTrRotVal        = $('#edTrRotVal');
  const edTrX             = $('#edTrX');
  const edTrXVal          = $('#edTrXVal');
  const edTrY             = $('#edTrY');
  const edTrYVal          = $('#edTrYVal');
  const edGrResetBtn      = $('#edGrResetBtn');
  const edGradePresets    = $('#edGradePresets');
  const edGrBr            = $('#edGrBr');
  const edGrBrVal         = $('#edGrBrVal');
  const edGrCt            = $('#edGrCt');
  const edGrCtVal         = $('#edGrCtVal');
  const edGrSa            = $('#edGrSa');
  const edGrSaVal         = $('#edGrSaVal');
  const edGrWa            = $('#edGrWa');
  const edGrWaVal         = $('#edGrWaVal');
  const edFilmstripCache  = new Map();
  const edFilmstripPending = new Set();
  const ED_ASPECT_MODES   = [
    { id: 'orig', label: 'Orig', cls: '' },
    { id: '9x16', label: '9:16', cls: 'ar-9x16' },
    { id: '1x1',  label: '1:1',  cls: 'ar-1x1' },
    { id: '16x9', label: '16:9', cls: 'ar-16x9' }
  ];
  let edAspectIdx = 0;
  let edShowCapsOverlay = true;
  let edSyncingScroll = false;
  let edSwarmCardTimer = 0;
  const CGL               = window.SFX_COLOR_GL || null;
  const SCOPES            = window.SFX_VIDEO_SCOPES || null;
  const VDSP              = window.SFX_VOICE_DSP || null;
  let edPage              = 'edit';
  let edDspChainState     = VDSP ? VDSP.cloneDsp() : { enabled: false, hpfHz: 90, eq: [], denoise: { enabled: false, mix: 0.75 }, deesser: { enabled: false, freqHz: 6800, amount: 0.6 }, multiband: { enabled: false, lowRatio: 2.5, midRatio: 3.5, highRatio: 3.0 }, reverb: { preset: 'none', mix: 0.12 }, limiter: { ceilingDbTp: -1.5 } };
  let edActiveProDspNode  = null;
  let edLastVoiceRmsDb    = NaN;
  const ED_RIG_ANGLES     = {
    A: { scale: 1.00, panX: 0,  panY: 0,  rotateDeg: 0 },
    B: { scale: 1.14, panX: 0,  panY: -4, rotateDeg: 0 },
    C: { scale: 1.24, panX: -5, panY: -5, rotateDeg: -1.5 },
    D: { scale: 1.24, panX: 5,  panY: -5, rotateDeg: 1.5 },
    E: { scale: 1.38, panX: 0,  panY: -8, rotateDeg: 0 },
    F: { scale: 1.08, panX: 0,  panY: 3,  rotateDeg: 2.0 }
  };
  const ED_RIG_CURVES     = {
    T1: { label: 'Hold',  scaleAdd: 0,    panXAdd: 0,  rotateAdd: 0 },
    T2: { label: 'Push',  scaleAdd: 0.08, panXAdd: 0,  rotateAdd: 0 },
    T3: { label: 'Tilt',  scaleAdd: 0.04, panXAdd: 0,  rotateAdd: 2.5 },
    T4: { label: 'Punch', scaleAdd: 0.16, panXAdd: 0,  rotateAdd: 0 },
    T5: { label: 'Pan L', scaleAdd: 0.06, panXAdd: -6, rotateAdd: 0 },
    T6: { label: 'Pan R', scaleAdd: 0.06, panXAdd: 6,  rotateAdd: 0 },
    T7: { label: 'Drift', scaleAdd: 0.02, panXAdd: 2,  rotateAdd: -0.5 }
  };
  let edRigAngle = 'A';
  let edRigCurve = 'T1';
  const edGradeCanvas     = $('#edGradeCanvas');
  const edLutInput        = $('#edLutInput');
  const edLutUploadBtn    = $('#edLutUploadBtn');
  const edLutName         = $('#edLutName');
  const edLutClearBtn     = $('#edLutClearBtn');
  const edLutMix          = $('#edLutMix');
  const edLutMixVal       = $('#edLutMixVal');
  const edScopesToggleBtn = $('#edScopesToggleBtn');
  const edScopesBody      = $('#edScopesBody');
  const edScopesCanvas    = $('#edScopesCanvas');
  const edScopesStats     = $('#edScopesStats');
  const edScopeBadge      = $('#edScopeBadge');
  const edScopeModeRow    = $('#edScopeModeRow');
  const edCurvePresets    = $('#edCurvePresets');
  const edScopeCtrl       = SCOPES ? SCOPES.createScopeController() : null;
  let edScopesOpen        = false;
  if (typeof window !== 'undefined') {
    window.__soundfitScopes = () => (edScopeCtrl && edScopeCtrl.getLastTelemetry ? edScopeCtrl.getLastTelemetry() : null);
    window.addEventListener('pagehide', () => {
      if (edScopeCtrl && edScopeCtrl.dispose) edScopeCtrl.dispose();
    });
  }
  const edLutHydrating    = new Set();
  const ED_CURVE_PRESETS  = {
    linear:   [[0, 0], [1, 1]],
    'film-s': [[0, 0.015], [0.22, 0.205], [0.78, 0.815], [1, 0.985]],
    print:    [[0, 0.09], [0.20, 0.22], [0.80, 0.86], [1, 0.96]],
    'punch-s': [[0, 0], [0.20, 0.11], [0.50, 0.50], [0.82, 0.90], [1, 1]]
  };
  const ED_GRADE_LUTS = (CGL && CGL.HOUSE_LOOKS) ? CGL.HOUSE_LOOKS : {
    clean:  { brightness: 1,    contrast: 1,    saturate: 1,    sepia: 0 },
    punch:  { brightness: 1.04, contrast: 1.18, saturate: 1.22, sepia: 0 },
    cinema: { brightness: 0.96, contrast: 1.14, saturate: 0.88, sepia: 0.14 }
  };
  const PB                = window.SFX_PIPELINE_BRIDGE || null;
  const SE                = window.SFX_SCENE_ENGINE || null;
  const edCutawayLayer    = $('#edCutawayLayer');

  let edPipelineProject = null;
  let edPipelineRawPlan = null;
  let edPipelineRawWords = null;
  let edBoundSource = null;
  let edPendingSyncPlan = null;
  let edLastSwarmInfo = { activeCount: 0, mode: 'idle' };
  let edLintTimer = 0;
  let edLastLintResult = { errors: 0, warnings: 0, items: [] };

  let edSession = null;
  let edPlaying = false;
  let edCurrentTime = 0;
  let edActiveSegIdx = 0;
  let edRafId = 0;
  let edLoadSeq = 0;
  let edLastTimecodeText = '';
  const edActiveProbes = new Map();
  const edLocalClips = [];
  const edThumbCache = new Map();
  const edThumbPending = new Set();
  let edVideosOpen = false;
  let edExportAbort = null;
  let edExportOpen = false;
  const ED_PREFS_KEY = 'soundfit-editor-prefs-v1';
  function edLoadPrefs() {
    const def = { audioTab: 'sfx', sfxKind: 'all', inspTab: 'basic', exportFormat: 'webm' };
    try {
      const raw = JSON.parse(localStorage.getItem(ED_PREFS_KEY) || '{}');
      if (!raw || typeof raw !== 'object') return def;
      return {
        audioTab: (raw.audioTab === 'music' || raw.audioTab === 'favs') ? raw.audioTab : 'sfx',
        sfxKind: (typeof raw.sfxKind === 'string' && raw.sfxKind) ? raw.sfxKind : 'all',
        inspTab: (raw.inspTab === 'voicefx' || raw.inspTab === 'lint') ? raw.inspTab : 'basic',
        exportFormat: (raw.exportFormat === 'edl' || raw.exportFormat === 'md') ? raw.exportFormat : 'webm'
      };
    } catch (e) { return def; }
  }
  const edInitPrefs = edLoadPrefs();
  let edExportFormat = edInitPrefs.exportFormat;
  let edExportNameDirty = false;
  let edSfxKind = edInitPrefs.sfxKind;
  let edAudioTab = edInitPrefs.audioTab;
  let edInspTab = edInitPrefs.inspTab;
  function edSavePrefs() {
    try {
      localStorage.setItem(ED_PREFS_KEY, JSON.stringify({
        audioTab: edAudioTab,
        sfxKind: edSfxKind,
        inspTab: edInspTab,
        exportFormat: edExportFormat
      }));
    } catch (e) {}
  }
  function edApplyPrefsToUi() {
    if (edAudioTabs) {
      edAudioTabs.querySelectorAll('[data-audio-tab]').forEach(b => {
        const a = (b.dataset.audioTab || 'sfx') === edAudioTab;
        b.classList.toggle('is-active', a);
        b.setAttribute('aria-selected', String(a));
      });
    }
    if (edSfxPills) {
      const pills = Array.from(edSfxPills.querySelectorAll('.ed-sfx-pill'));
      const matched = pills.some(p => (p.dataset.kind || 'all') === edSfxKind);
      if (!matched) edSfxKind = 'all';
      pills.forEach(p => {
        const a = (p.dataset.kind || 'all') === edSfxKind;
        p.classList.toggle('is-active', a);
        p.setAttribute('aria-selected', String(a));
      });
    }
    if (edInspTabs) {
      edInspTabs.querySelectorAll('[data-insp-tab]').forEach(b => {
        const key = (b.dataset.inspTab === 'voicefx' || b.dataset.inspTab === 'lint') ? b.dataset.inspTab : 'basic';
        const a = key === edInspTab;
        b.classList.toggle('is-active', a);
        b.setAttribute('aria-selected', String(a));
      });
    }
    if (edExportPop) {
      edExportPop.querySelectorAll('input[name="edExportFmt"]').forEach(r => {
        r.checked = r.value === edExportFormat;
      });
    }
  }
  let edPlayingPreviewSound = null;
  let edPlayingPreviewMusicId = null;
  const edMusicPreviewAudio = typeof Audio !== 'undefined' ? new Audio() : null;
  const edMusicLibrary = [];
  const edUndoLedger = [];
  const edRedoLedger = [];

  const ED_FAVS_KEY = 'soundfit-editor-favs-v1';
  const edFavs = new Set((() => {
    try { const raw = JSON.parse(localStorage.getItem(ED_FAVS_KEY) || '[]'); return Array.isArray(raw) ? raw : []; } catch (e) { return []; }
  })());
  function edSaveFavs() { try { localStorage.setItem(ED_FAVS_KEY, JSON.stringify(Array.from(edFavs))); } catch (e) {} }
  function edMusicFavKey(m) { return 'music:' + m.id; }
  function edIsMusicFav(m) {
    return !!(m && (edFavs.has('music:' + m.id) || (m.sig && edFavs.has('music:' + m.sig))));
  }
  function edToggleFav(key) {
    if (!key) return;
    if (key.startsWith('music:')) {
      const mId = key.slice(6);
      const m = edMusicLibrary.find(x => x.id === mId || (x.sig && ('music:' + x.sig) === key));
      const sigKey = (m && m.sig) ? ('music:' + m.sig) : null;
      const isFav = edFavs.has(key) || (sigKey && edFavs.has(sigKey));
      if (isFav) {
        edFavs.delete(key);
        if (sigKey) edFavs.delete(sigKey);
      } else {
        edFavs.add(key);
      }
    } else {
      if (edFavs.has(key)) edFavs.delete(key); else edFavs.add(key);
    }
    edSaveFavs();
    edRenderSfxLibrary();
  }

  // Persistent Editor Media (IndexedDB) + Cut/Audio Project Memory (localStorage)
  const ED_MEDIA_DB = 'soundfit-editor-media-v1';
  const ED_PROJECTS_KEY = 'soundfit-editor-projects-v1';
  let edUserSelectedSource = false;
  let edMediaRestorePromise = null;

  function edStableFileId(prefix, file) {
    const raw = (file.name || 'file') + ':' + (file.size || 0) + ':' + (file.lastModified || 0);
    let h = 2166136261;
    for (let i = 0; i < raw.length; i++) {
      h ^= raw.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    const hash = (h >>> 0).toString(36);
    const slug = String(file.name || 'clip').replace(/[^a-zA-Z0-9_-]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 22);
    return prefix + '-' + hash + (slug ? '-' + slug : '');
  }

  function edOpenMediaDb() {
    if (typeof indexedDB === 'undefined') return Promise.reject(new Error('No IndexedDB'));
    return new Promise((resolve, reject) => {
      const req = indexedDB.open(ED_MEDIA_DB, 3);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains('videos')) db.createObjectStore('videos', { keyPath: 'id' });
        if (!db.objectStoreNames.contains('music')) db.createObjectStore('music', { keyPath: 'id' });
        if (!db.objectStoreNames.contains('luts')) db.createObjectStore('luts', { keyPath: 'sha256' });
        if (!db.objectStoreNames.contains('selection-audio')) db.createObjectStore('selection-audio', { keyPath: 'key' });
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
  }

  async function edDbPut(storeName, record) {
    const db = await edOpenMediaDb();
    try {
      await new Promise((resolve, reject) => {
        const tx = db.transaction(storeName, 'readwrite');
        tx.objectStore(storeName).put(record);
        tx.oncomplete = resolve;
        tx.onerror = () => reject(tx.error);
      });
    } finally {
      db.close();
    }
  }

  async function edDbDelete(storeName, id) {
    const db = await edOpenMediaDb();
    try {
      await new Promise((resolve, reject) => {
        const tx = db.transaction(storeName, 'readwrite');
        tx.objectStore(storeName).delete(id);
        tx.oncomplete = resolve;
        tx.onerror = () => reject(tx.error);
      });
    } finally {
      db.close();
    }
  }

  async function edDbGetAll(storeName) {
    const db = await edOpenMediaDb();
    try {
      return await new Promise((resolve, reject) => {
        const tx = db.transaction(storeName, 'readonly');
        const req = tx.objectStore(storeName).getAll();
        req.onsuccess = () => resolve(Array.isArray(req.result) ? req.result : []);
        req.onerror = () => reject(req.error);
      });
    } finally {
      db.close();
    }
  }

  async function edUpdateSavedVideoMeta(id, patch) {
    if (!id || !patch) return;
    try {
      const db = await edOpenMediaDb();
      try {
        await new Promise((resolve, reject) => {
          const tx = db.transaction('videos', 'readwrite');
          const store = tx.objectStore('videos');
          const req = store.get(id);
          req.onsuccess = () => {
            if (req.result) {
              store.put(Object.assign({}, req.result, patch));
            }
          };
          tx.oncomplete = resolve;
          tx.onerror = () => reject(tx.error);
        });
      } finally {
        db.close();
      }
    } catch (e) {}
  }

  function edReadProjectStore() {
    try {
      const parsed = JSON.parse(localStorage.getItem(ED_PROJECTS_KEY) || '{}');
      return {
        lastSourceId: typeof parsed.lastSourceId === 'string' ? parsed.lastSourceId : '',
        projects: (parsed.projects && typeof parsed.projects === 'object' && !Array.isArray(parsed.projects)) ? parsed.projects : {}
      };
    } catch (e) {
      return { lastSourceId: '', projects: {} };
    }
  }

  function edWriteProjectStore(store) {
    try {
      localStorage.setItem(ED_PROJECTS_KEY, JSON.stringify(store));
    } catch (e) {
      const isQuota = e && (e.name === 'QuotaExceededError' || e.name === 'NS_ERROR_DOM_QUOTA_REACHED' || e.code === 22 || e.code === 1014);
      if (isQuota && store && store.projects) {
        const keepId = store.lastSourceId || '';
        const keys = Object.keys(store.projects)
          .filter((k) => k !== keepId)
          .sort((a, b) => (Number(store.projects[a] && store.projects[a].savedAt) || 0) - (Number(store.projects[b] && store.projects[b].savedAt) || 0));
        while (keys.length) {
          delete store.projects[keys.shift()];
          try {
            localStorage.setItem(ED_PROJECTS_KEY, JSON.stringify(store));
            return;
          } catch (_) {}
        }
        try { if (typeof toast === 'function') toast('Browser storage full — older project backups pruned.', 2600); } catch (_) {}
      }
    }
  }

  function edSaveCurrentProject() {
    if (!edSession || !edSession.source || !edSession.source.id || !VED) return;
    const store = edReadProjectStore();
    store.lastSourceId = edSession.source.id;
    store.projects[edSession.source.id] = {
      savedAt: Date.now(),
      segments: VED.cloneSegments(edSession.segments),
      selectedSegmentIndex: Math.max(0, Math.min(edSession.segments.length - 1, Number(edSession.selectedSegmentIndex) || 0)),
      videoMuted: !!edSession.videoMuted,
      videoVolume: Math.max(0, Math.min(1, typeof edSession.videoVolume === 'number' ? edSession.videoVolume : 0.85)),
      videoVoiceFx: edSession.videoVoiceFx || 'none',
      videoTransform: VED.normalizeTransform ? VED.normalizeTransform(edSession.videoTransform) : edSession.videoTransform,
      videoGrade: VED.normalizeGrade ? VED.normalizeGrade(edSession.videoGrade) : edSession.videoGrade,
      compositing: edSession.compositing,
      transition: edSession.transition,
      speedCurve: edSession.speedCurve || 'normal',
      ducking: edSession.ducking,
      markers: Array.isArray(edSession.markers) ? edSession.markers : [],
      capStyle: edSession.capStyle || 'bold-capcut',
      captionBandY: Number.isFinite(edSession.captionBandY) ? edSession.captionBandY : 0.54,
      emphasisInk: edSession.emphasisInk || '',
      pitchSemitones: Number.isFinite(edSession.pitchSemitones) ? edSession.pitchSemitones : 0,
      fadeCurve: edSession.fadeCurve || 'linear',
      playbackRate: Number(edSession.playbackRate) || 1,
      videoKeyframes: Array.isArray(edSession.videoKeyframes) ? edSession.videoKeyframes.slice() : [],
      scenes: Array.isArray(edSession.scenes) ? edSession.scenes.slice() : [],
      dspChain: (typeof edDspChainState === 'object' && edDspChainState) ? JSON.parse(JSON.stringify(edDspChainState)) : null,
      qaApproved: !!edSession.qaApproved,
      captionLayers: Array.isArray(edSession.captionLayers) ? JSON.parse(JSON.stringify(edSession.captionLayers)) : null,
      currentTime: Math.max(0, Number(edCurrentTime) || 0),
      updatedAt: Date.now()
    };
    edWriteProjectStore(store);
  }

  function edRestoreProjectIntoSession(session) {
    if (!session || !session.source || !session.source.id || !VED) return 0;
    const store = edReadProjectStore();
    const saved = store.projects[session.source.id];
    if (!saved || !Array.isArray(saved.segments) || !saved.segments.length) return 0;
    session.segments = VED.cloneSegments(saved.segments);
    session.selectedSegmentIndex = Math.max(0, Math.min(session.segments.length - 1, Number(saved.selectedSegmentIndex) || 0));
    session.videoMuted = !!saved.videoMuted;
    if (typeof saved.videoVolume === 'number') session.videoVolume = Math.max(0, Math.min(1, saved.videoVolume));
    session.videoVoiceFx = saved.videoVoiceFx || 'none';
    if (saved.videoTransform && VED.normalizeTransform) session.videoTransform = VED.normalizeTransform(saved.videoTransform);
    if (saved.videoGrade && VED.normalizeGrade) session.videoGrade = VED.normalizeGrade(saved.videoGrade);
    if (saved.compositing && CC && CC.normalizeCompositing) session.compositing = CC.normalizeCompositing(saved.compositing);
    if (saved.transition && CC && CC.normalizeTransition) session.transition = CC.normalizeTransition(saved.transition);
    if (saved.speedCurve && CC && CC.normalizeSpeedCurveId) session.speedCurve = CC.normalizeSpeedCurveId(saved.speedCurve);
    if (saved.ducking && CC && CC.normalizeDucking) session.ducking = CC.normalizeDucking(saved.ducking);
    if (Array.isArray(saved.markers) && CC && CC.normalizeMarkers) session.markers = CC.normalizeMarkers(saved.markers);
    if (saved.capStyle && CC && CC.normalizeCaptionStyle) session.capStyle = CC.normalizeCaptionStyle(saved.capStyle);
    if (Number.isFinite(Number(saved.captionBandY))) session.captionBandY = Math.max(0.06, Math.min(0.92, Number(saved.captionBandY)));
    if (typeof saved.emphasisInk === 'string' && /^#[0-9a-f]{3,8}$/i.test(saved.emphasisInk)) session.emphasisInk = saved.emphasisInk;
    if (Number.isFinite(Number(saved.pitchSemitones))) session.pitchSemitones = Math.max(-12, Math.min(12, Number(saved.pitchSemitones)));
    if (saved.fadeCurve && CC && CC.normalizeFadeCurve) session.fadeCurve = CC.normalizeFadeCurve(saved.fadeCurve);
    if (typeof saved.playbackRate === 'number') session.playbackRate = Math.max(0.5, Math.min(2, saved.playbackRate));
    if (Array.isArray(saved.videoKeyframes)) session.videoKeyframes = saved.videoKeyframes.slice();
    if (Array.isArray(saved.scenes) && SE) session.scenes = SE.normalizeScenes(saved.scenes);
    if (saved.dspChain && typeof saved.dspChain === 'object') {
      edDspChainState = JSON.parse(JSON.stringify(saved.dspChain));
    } else {
      edDspChainState = VDSP ? VDSP.cloneDsp() : { enabled: false, hpfHz: 90, eq: [], denoise: { enabled: false, mix: 0.75 }, deesser: { enabled: false, freqHz: 6800, amount: 0.6 }, multiband: { enabled: false, lowRatio: 2.5, midRatio: 3.5, highRatio: 3.0 }, reverb: { preset: 'none', mix: 0.12 }, limiter: { ceilingDbTp: -1.5 } };
    }
    if (typeof edSyncDspUi === 'function') edSyncDspUi();
    if (typeof edSyncAllDials === 'function') edSyncAllDials();
    session.qaApproved = !!saved.qaApproved;
    if (Array.isArray(saved.captionLayers) && saved.captionLayers.length) {
      session.captionLayers = JSON.parse(JSON.stringify(saved.captionLayers));
    }
    session._restoredSegments = true;
    const editedDur = VED.getEditedDuration(session.segments);
    return Math.max(0, Math.min(editedDur, Number(saved.currentTime) || 0));
  }

  async function edRestorePersistedMedia() {
    try {
      const [videos, music] = await Promise.all([
        edDbGetAll('videos').catch(() => []),
        edDbGetAll('music').catch(() => [])
      ]);
      videos.sort((a, b) => (a.savedAt || 0) - (b.savedAt || 0));
      for (const rec of videos) {
        if (!rec || !rec.id || !rec.blob) continue;
        if (edLocalClips.some(c => c.id === rec.id)) continue;
        const entry = {
          id: rec.id,
          name: rec.name || 'Saved video',
          src: URL.createObjectURL(rec.blob),
          poster: rec.poster || '',
          duration: Number(rec.duration) || 5,
          width: Number(rec.width) || 0,
          height: Number(rec.height) || 0,
          fps: Number(rec.fps) || 30,
          sizeLabel: rec.sizeLabel || edFormatBytes(rec.size || rec.blob.size || 0),
          isLocal: true
        };
        if (rec.poster) edThumbCache.set(rec.id, rec.poster);
        edLocalClips.unshift(entry);
      }
      music.sort((a, b) => (a.savedAt || 0) - (b.savedAt || 0));
      for (const rec of music) {
        if (!rec || !rec.id || !rec.blob) continue;
        if (edMusicLibrary.some(m => m.id === rec.id || (rec.sig && m.sig === rec.sig))) continue;
        const item = {
          id: rec.id,
          sig: rec.sig || rec.id,
          name: rec.name || 'Music track',
          file: rec.blob,
          objectUrl: URL.createObjectURL(rec.blob),
          sizeLabel: rec.sizeLabel || edFormatBytes(rec.blob.size || 0),
          durationSec: typeof rec.durationSec === 'number' ? rec.durationSec : null,
          audioBuffer: null
        };
        edMusicLibrary.unshift(item);
        if (window.SFX_TIMELINE && typeof window.SFX_TIMELINE.registerCustomAudio === 'function') {
          window.SFX_TIMELINE.registerCustomAudio(rec.id, rec.blob).then(buf => {
            if (buf) {
              item.durationSec = buf.duration;
              item.audioBuffer = buf;
              edRenderSfxLibrary();
            }
          }).catch(() => {});
        }
      }
      edPopulateSourceSelect();
      edRenderSfxLibrary();
      if (!edUserSelectedSource && editorScreen && !editorScreen.classList.contains('hidden')) {
        const pStore = edReadProjectStore();
        const savedSource = pStore.lastSourceId ? edListSources().find(s => s.id === pStore.lastSourceId) : null;
        if (savedSource && (!edSession || !edSession.source || edSession.source.id !== savedSource.id)) {
          edLoadSource(savedSource, { skipSaveOutgoing: true, isAutoRestore: true });
        }
      }
    } catch (e) {}
  }

  // Visual metadata + crisp duotone SVG icons for CapCut × Duolingo Voice FX 3x3 grid
  const ED_VFX_META = [
    { id: 'none',       label: 'Clean',      accent: '#58CC02', lip: '#3E9B00', tint: 'var(--green-soft)',  svg: '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round"><path d="M3.5 12h2M8.5 8.5v7M12 5.5v13M15.5 8.5v7M18.5 12h2"/></svg>' },
    { id: 'harmonious', label: 'Harmonious', accent: '#CE82FF', lip: '#8A3FFC', tint: 'var(--purple-soft)', svg: '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round"><path d="M2.5 12c2.2-5 4.8-5 7 0s4.8 5 7 0c1.4-3.2 3.2-4.2 5-2.5"/><path d="M2.5 12c2.2 5 4.8 5 7 0s4.8-5 7 0" opacity=".45"/></svg>' },
    { id: 'bass',       label: 'Bass',       accent: '#1CB0F6', lip: '#0E86BE', tint: 'var(--blue-soft)',   svg: '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1"><rect x="4.5" y="3" width="15" height="18" rx="3.5" fill="currentColor" fill-opacity=".14"/><circle cx="12" cy="7.5" r="1.2" fill="currentColor" stroke="none"/><circle cx="12" cy="14.5" r="3.6"/></svg>' },
    { id: 'loud',       label: 'Loud',       accent: '#FF9600', lip: '#C56F00', tint: 'var(--orange-soft)', svg: '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><path d="M4 10h3.2L14.5 6v12l-7.3-4H4a1.5 1.5 0 0 1-1.5-1.5v-1A1.5 1.5 0 0 1 4 10Z" fill="currentColor" fill-opacity=".16"/><path d="M18 9.2a4 4 0 0 1 0 5.6M20.4 7a7 7 0 0 1 0 10"/></svg>' },
    { id: 'whisper',    label: 'Whisper',    accent: '#2BD4C5', lip: '#1CA69A', tint: 'var(--blue-soft)',   svg: '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round"><circle cx="5.5" cy="12" r="2" fill="currentColor" fill-opacity=".22"/><path d="M10 9.4a3.6 3.6 0 0 1 0 5.2M14 7.2a6.6 6.6 0 0 1 0 9.6" stroke-dasharray="2 2.4"/></svg>' },
    { id: 'distorted',  label: 'Distorted',  accent: '#FF4B4B', lip: '#CF2F2F', tint: 'var(--red-soft)',    svg: '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><path d="M2.5 12h2.3l1.7-6.5h3l2 13h3l1.8-9.5h2.2l1.2 3h1.8"/></svg>' },
    { id: 'deep',       label: 'Deep',       accent: '#6366F1', lip: '#4749C4', tint: 'var(--purple-soft)', svg: '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3.5v7M8 7l4 4 4-4M4.5 14.5h15M7 18h10"/></svg>' },
    { id: 'radio',      label: 'Radio',      accent: '#E6A800', lip: '#BE9500', tint: 'var(--yellow-soft)', svg: '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round"><path d="M7 8.5 16 4"/><rect x="3.5" y="8.5" width="17" height="11.5" rx="3" fill="currentColor" fill-opacity=".14"/><circle cx="15.8" cy="14.5" r="2.1"/></svg>' },
    { id: 'echo',       label: 'Echo',       accent: '#00B4D8', lip: '#0077B6', tint: 'var(--blue-soft)',   svg: '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round"><circle cx="5.5" cy="12" r="2" fill="currentColor"/><path d="M10.5 8.5a5 5 0 0 1 0 7M14.2 6a8.5 8.5 0 0 1 0 12" opacity=".75"/></svg>' }
  ];

  // Leak-free Live Web Audio DSP graph for #edVideo (single MediaElementSource binding)
  const edVideoAudioGraphMap = new WeakMap();
  function edEnsureLiveVoiceFxGraph(videoEl) {
    if (!videoEl) return null;
    const existing = edVideoAudioGraphMap.get(videoEl);
    if (existing) return existing;
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return null;
    let ctx = null, sourceNode = null;
    try {
      ctx = new AudioCtx();
      sourceNode = ctx.createMediaElementSource(videoEl);
    } catch (e) {
      if (ctx && typeof ctx.close === 'function') ctx.close().catch(() => {});
      return null;
    }
    const fxInput = ctx.createGain();
    const fxOutput = ctx.createGain();
    fxOutput.channelCount = 2;
    fxOutput.channelCountMode = 'explicit';
    fxOutput.channelInterpretation = 'speakers';
    const meterSplitter = ctx.createChannelSplitter(2);
    const analyserL = ctx.createAnalyser();
    const analyserR = ctx.createAnalyser();
    analyserL.fftSize = 256;
    analyserR.fftSize = 256;
    analyserL.smoothingTimeConstant = 0.72;
    analyserR.smoothingTimeConstant = 0.72;
    sourceNode.connect(fxInput);
    fxInput.connect(fxOutput);
    fxOutput.connect(ctx.destination);
    fxOutput.connect(meterSplitter);
    meterSplitter.connect(analyserL, 0);
    meterSplitter.connect(analyserR, 1);
    const graph = {
      ctx, sourceNode, fxInput, fxOutput,
      analyserL, analyserR, meterBufL: new Float32Array(analyserL.fftSize), meterBufR: new Float32Array(analyserR.fftSize),
      activePreset: 'none', activeChain: null, proDspActive: false
    };
    edVideoAudioGraphMap.set(videoEl, graph);
    return graph;
  }
  function edResumeLiveVoiceFxContext() {
    if (!edVideo) return;
    const g = edVideoAudioGraphMap.get(edVideo);
    if (g && g.ctx && g.ctx.state === 'suspended') g.ctx.resume().catch(() => {});
  }
  function edApplyLiveVideoVoiceFx(presetId, opts) {
    if (!edVideo) return;
    const targetPreset = presetId || 'none';
    const existing = edVideoAudioGraphMap.get(edVideo);
    if (existing && existing.proDspActive && edDspChainState && edDspChainState.enabled && edActiveProDspNode) return;
    if (!existing && targetPreset === 'none') return;
    const graph = existing || edEnsureLiveVoiceFxGraph(edVideo);
    if (!graph) return;
    if (!(opts && opts.skipResume) && graph.ctx.state === 'suspended') graph.ctx.resume().catch(() => {});
    if (!graph.proDspActive && graph.activePreset === targetPreset && graph.activeChain) return;
    const now = graph.ctx.currentTime;
    graph.fxOutput.gain.cancelScheduledValues(now);
    graph.fxOutput.gain.setValueAtTime(0.0001, now);
    if (graph.activeChain && typeof graph.activeChain.dispose === 'function') graph.activeChain.dispose();
    graph.activeChain = null;
    graph.proDspActive = false;
    try { graph.fxInput.disconnect(); } catch (e) {}
    if (window.SFX_TIMELINE && typeof window.SFX_TIMELINE.connectVoiceFxChain === 'function') {
      graph.activeChain = window.SFX_TIMELINE.connectVoiceFxChain(graph.ctx, graph.fxInput, graph.fxOutput, targetPreset);
    } else {
      graph.fxInput.connect(graph.fxOutput);
      graph.activeChain = { presetId: targetPreset, dispose() {} };
    }
    graph.activePreset = targetPreset;
    graph.fxOutput.gain.linearRampToValueAtTime(1, now + 0.015);
  }

  let edProDspSyncGen = 0;
  async function edSyncProDspGraph() {
    if (!edVideo || !VDSP) return;
    const myGen = ++edProDspSyncGen;
    if (!edDspChainState.enabled) {
      const gOff = edVideoAudioGraphMap.get(edVideo);
      if (gOff) gOff.proDspActive = false;
      if (edActiveProDspNode && typeof edActiveProDspNode.dispose === 'function') {
        edActiveProDspNode.dispose();
        edActiveProDspNode = null;
      }
      edApplyLiveVideoVoiceFx((edSession && edSession.videoVoiceFx) || 'none', { skipResume: true });
      return;
    }
    const graph = edVideoAudioGraphMap.get(edVideo) || edEnsureLiveVoiceFxGraph(edVideo);
    if (!graph) return;
    if (graph.ctx.state === 'suspended') graph.ctx.resume().catch(() => {});
    if (edActiveProDspNode && graph.proDspActive) {
      edActiveProDspNode.updateConfig(edDspChainState);
      return;
    }
    const nextNode = await VDSP.createVoiceDspChain(graph.ctx, edDspChainState, (meter) => {
      if (myGen !== edProDspSyncGen || !edDspChainState.enabled) return;
      edLastVoiceRmsDb = meter.voiceRmsDb;
      const lr = document.getElementById('edLufsReadout');
      const dp = document.getElementById('edDeltaPill');
      if (lr) lr.textContent = 'LUFS:' + meter.lufsMomentary.toFixed(1) + ' · TP:' + meter.truePeakDbTp.toFixed(1);
      const lb = document.getElementById('edDspLufsBig');
      const tb = document.getElementById('edDspTpBig');
      const ld = document.getElementById('edDspLufsDeck');
      const td = document.getElementById('edDspTpDeck');
      const dm = document.getElementById('edDspDeltaMarker');
      if (lb) lb.textContent = meter.lufsMomentary.toFixed(1);
      if (tb) tb.textContent = meter.truePeakDbTp.toFixed(1) + ' dBTP';
      if (ld) ld.textContent = meter.lufsMomentary.toFixed(1);
      if (td) td.textContent = meter.truePeakDbTp.toFixed(1) + ' dBTP';
      if (dm) {
        const deltaDb = meter.voiceRmsDb - (-22.0);
        const pct = Math.max(4, Math.min(96, ((deltaDb + 12) / 15) * 100));
        dm.style.left = pct.toFixed(1) + '%';
      }
      if (dp) {
        const res = VDSP.evaluateDeltaBadge(meter.voiceRmsDb, -22.0);
        dp.textContent = res.label;
        dp.className = 'ed-delta-pill is-' + res.status;
      }
    });
    if (myGen !== edProDspSyncGen || !edDspChainState.enabled) {
      if (nextNode && typeof nextNode.dispose === 'function') nextNode.dispose();
      return;
    }
    if (graph.activeChain && typeof graph.activeChain.dispose === 'function') graph.activeChain.dispose();
    graph.activeChain = null;
    if (edActiveProDspNode && typeof edActiveProDspNode.dispose === 'function') edActiveProDspNode.dispose();
    try { graph.fxInput.disconnect(); } catch (_) {}
    edActiveProDspNode = nextNode;
    graph.proDspActive = true;
    graph.activePreset = '__pro_dsp__';
    graph.fxInput.connect(edActiveProDspNode.input);
    edActiveProDspNode.output.connect(graph.fxOutput);
  }

  function edRenderEqCurveSvg() {
    const svg = document.getElementById('edEqCurveSvg');
    if (!svg || !VDSP) return;
    const freqs = [];
    for (let i = 0; i <= 48; i++) freqs.push(20 * Math.pow(1000, i / 48));
    const mags = VDSP.computeEqMagnitudeCurve(edDspChainState, freqs);
    const coords = mags.map((db, i) => {
      const x = (i / 48) * 240;
      const y = Math.max(3, Math.min(41, 20 - db * 1.4));
      return [x, y];
    });
    const pts = coords.map(([x, y]) => x.toFixed(1) + ',' + y.toFixed(1)).join(' ');
    const areaPts = '0,44 ' + pts + ' 240,44';
    svg.innerHTML =
      '<defs><linearGradient id="edEqFillGrad" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#58CC02" stop-opacity="0.24"/><stop offset="100%" stop-color="#58CC02" stop-opacity="0.01"/></linearGradient></defs>' +
      '<line x1="0" y1="20" x2="240" y2="20" stroke="rgba(255,255,255,0.16)" stroke-dasharray="3 3" vector-effect="non-scaling-stroke"/>' +
      '<line x1="55.9" y1="0" x2="55.9" y2="44" stroke="rgba(255,255,255,0.07)" vector-effect="non-scaling-stroke"/>' +
      '<line x1="135.9" y1="0" x2="135.9" y2="44" stroke="rgba(255,255,255,0.07)" vector-effect="non-scaling-stroke"/>' +
      '<line x1="215.9" y1="0" x2="215.9" y2="44" stroke="rgba(255,255,255,0.07)" vector-effect="non-scaling-stroke"/>' +
      '<polygon fill="url(#edEqFillGrad)" points="' + areaPts + '"/>' +
      '<polyline fill="none" stroke="#58CC02" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" points="' + pts + '" vector-effect="non-scaling-stroke"/>';
  }

  function edSyncDspUi() {
    const enBtn = document.getElementById('edDspEnableBtn');
    if (enBtn) { enBtn.setAttribute('aria-pressed', String(!!edDspChainState.enabled)); enBtn.classList.toggle('is-on', !!edDspChainState.enabled); enBtn.textContent = edDspChainState.enabled ? 'On' : 'Off'; }
    const hpf = document.getElementById('edDspHpf'); const hpfV = document.getElementById('edDspHpfVal');
    if (hpf) hpf.value = String(edDspChainState.hpfHz || 90);
    if (hpfV) hpfV.textContent = Math.round(edDspChainState.hpfHz || 90) + 'Hz';
    (edDspChainState.eq || []).forEach((b, i) => {
      const inp = document.getElementById('edDspEq' + i);
      const val = document.getElementById('edDspEq' + i + 'Val');
      if (inp) inp.value = String(b.g);
      if (val) val.textContent = (b.g > 0 ? '+' : '') + Number(b.g).toFixed(1) + 'dB';
    });
    const dn = document.getElementById('edDspDnBtn');
    if (dn) { dn.setAttribute('aria-pressed', String(!!(edDspChainState.denoise && edDspChainState.denoise.enabled))); dn.classList.toggle('is-active', !!(edDspChainState.denoise && edDspChainState.denoise.enabled)); }
    const dnm = document.getElementById('edDspDnMix'); const dnmV = document.getElementById('edDspDnMixVal');
    const mix = edDspChainState.denoise ? Number(edDspChainState.denoise.mix) : 0.75;
    if (dnm) dnm.value = String(mix); if (dnmV) dnmV.textContent = Math.round(mix * 100) + '%';
    const ds = document.getElementById('edDspDsBtn');
    if (ds) { ds.setAttribute('aria-pressed', String(!!(edDspChainState.deesser && edDspChainState.deesser.enabled))); ds.classList.toggle('is-active', !!(edDspChainState.deesser && edDspChainState.deesser.enabled)); }
    const mb = document.getElementById('edDspMbBtn');
    if (mb) { mb.setAttribute('aria-pressed', String(!!(edDspChainState.multiband && edDspChainState.multiband.enabled))); mb.classList.toggle('is-active', !!(edDspChainState.multiband && edDspChainState.multiband.enabled)); }
    const rv = document.getElementById('edDspReverbSel');
    if (rv) rv.value = (edDspChainState.reverb && edDspChainState.reverb.preset) || 'none';
    const rm = document.getElementById('edDspReverbMix');
    const rmVal = edDspChainState.reverb && Number.isFinite(Number(edDspChainState.reverb.mix)) ? Number(edDspChainState.reverb.mix) : 0.12;
    if (rm) rm.value = String(rmVal);
    edRenderEqCurveSvg();
    if (typeof edPaintAllRanges === 'function') edPaintAllRanges();
  }

  function edRecordUndo(kind) { edUndoLedger.push(kind); if (edUndoLedger.length > 60) edUndoLedger.shift(); edRedoLedger.length = 0; }
  function edPerformUndo() {
    const kind = edUndoLedger.pop();
    if (kind === 'agent-batch' && window.SFX_AGENT_API && window.SFX_AGENT_API.undoBatch) { edRedoLedger.push('agent-batch'); window.SFX_AGENT_API.undoBatch(); return; }
    if (kind === 'sfx' && window.SFX_TIMELINE && window.SFX_TIMELINE.undo) { edRedoLedger.push('sfx'); window.SFX_TIMELINE.undo(); edRenderInspector(); return; }
    if (edSession && VED && VED.undoSegments(edSession)) {
      edRedoLedger.push('video'); edPause();
      edSeek(Math.min(edCurrentTime, VED.getEditedDuration(edSession.segments)));
      edSaveCurrentProject(); edSyncTimeline(); edRenderInspector(); toast('Undid cut.', 1400);
    } else if (window.SFX_TIMELINE && window.SFX_TIMELINE.undo) { window.SFX_TIMELINE.undo(); edRenderInspector(); }
  }
  function edPerformRedo() {
    const kind = edRedoLedger.pop();
    if (kind === 'agent-batch' && window.SFX_AGENT_API && window.SFX_AGENT_API.redoBatch) { edUndoLedger.push('agent-batch'); window.SFX_AGENT_API.redoBatch(); return; }
    if (kind === 'sfx' && window.SFX_TIMELINE && window.SFX_TIMELINE.redo) { edUndoLedger.push('sfx'); window.SFX_TIMELINE.redo(); edRenderInspector(); return; }
    if (edSession && VED && VED.redoSegments(edSession)) {
      edUndoLedger.push('video'); edPause();
      edSeek(Math.min(edCurrentTime, VED.getEditedDuration(edSession.segments)));
      edSaveCurrentProject(); edSyncTimeline(); edRenderInspector(); toast('Redid cut.', 1400);
    } else if (window.SFX_TIMELINE && window.SFX_TIMELINE.redo) { window.SFX_TIMELINE.redo(); edRenderInspector(); }
  }

  function edFormatBytes(bytes) {
    const b = Number(bytes) || 0;
    if (b >= 1073741824) return (b / 1073741824).toFixed(2) + ' GB';
    if (b >= 1048576) return (b / 1048576).toFixed(1) + ' MB';
    if (b >= 1024) return Math.round(b / 1024) + ' KB';
    return b + ' B';
  }
  function edFormatShortDur(sec) {
    const s = Math.max(0, Number(sec) || 0);
    if (!s) return '--:--';
    if (s < 60) return s.toFixed(1) + 's';
    const m = Math.floor(s / 60);
    return m + ':' + String(Math.floor(s % 60)).padStart(2, '0');
  }

  function edListSources() {
    // Only user-loaded local clips belong in the Video Editor.
    // Built-in trainer assets stay in OVERLAYS/MOTIONS for their dedicated screens.
    return edLocalClips.slice();
  }

  // Live Canvas Video Frame Thumbnail Capture
  function edGrabFrameFromVideoEl(videoEl) {
    if (!videoEl || !videoEl.videoWidth || !videoEl.videoHeight) return '';
    const scale = Math.min(180 / videoEl.videoWidth, 108 / videoEl.videoHeight, 1);
    const c = document.createElement('canvas');
    c.width = Math.max(2, Math.round(videoEl.videoWidth * scale));
    c.height = Math.max(2, Math.round(videoEl.videoHeight * scale));
    const ctx = c.getContext('2d');
    if (!ctx) return '';
    try { ctx.drawImage(videoEl, 0, 0, c.width, c.height); return c.toDataURL('image/jpeg', 0.78); } catch (e) { return ''; }
  }
  function edApplyThumbToDom(sourceId, dataUrl) {
    if (!sourceId || !dataUrl) return;
    edThumbCache.set(sourceId, dataUrl);
    if (String(sourceId).startsWith('local-')) edUpdateSavedVideoMeta(sourceId, { poster: dataUrl });
    if (edVideosList) {
      const slot = edVideosList.querySelector('[data-ed-thumb="' + CSS.escape(sourceId) + '"]');
      if (slot) {
        let img = slot.querySelector('img');
        if (!img) {
          const ph = slot.querySelector('.ed-vlib-thumb-ph');
          if (ph) ph.remove();
          img = document.createElement('img'); img.alt = ''; slot.prepend(img);
        }
        img.src = dataUrl;
      }
    }
    if (edVideosBtnThumb && edSession && edSession.source && edSession.source.id === sourceId) {
      edVideosBtnThumb.innerHTML = '<img src="' + esc(dataUrl) + '" alt="">';
    }
  }
  function edCaptureThumb(source) {
    if (!source || !source.id || !source.src) return;
    if (edThumbCache.has(source.id) || edThumbPending.has(source.id)) return;
    if (source.poster) { edApplyThumbToDom(source.id, source.poster); return; }
    edThumbPending.add(source.id);
    const probe = document.createElement('video');
    probe.muted = true; probe.playsInline = true; probe.preload = 'metadata';
    if (!source.src.startsWith('blob:') && !source.src.startsWith('data:')) probe.crossOrigin = 'anonymous';
    let done = false;
    const cleanup = () => {
      if (done) return; done = true; edThumbPending.delete(source.id); edActiveProbes.delete(source.id); clearTimeout(timer);
      try { probe.pause(); probe.removeAttribute('src'); probe.load(); } catch (e) {}
    };
    edActiveProbes.set(source.id, cleanup);
    const commit = () => {
      if (source.isLocal) {
        const lc = edLocalClips.find(c => c.id === source.id);
        if (lc && Number.isFinite(probe.duration) && probe.duration > 0.05) {
          lc.duration = Math.round(probe.duration * 1000) / 1000;
          if (probe.videoWidth) lc.width = probe.videoWidth;
          if (probe.videoHeight) lc.height = probe.videoHeight;
          if (edVideosOpen) edPopulateSourceSelect();
        }
      }
      const url = edGrabFrameFromVideoEl(probe);
      if (url) edApplyThumbToDom(source.id, url);
      cleanup();
    };
    const timer = setTimeout(cleanup, 6000);
    probe.addEventListener('loadeddata', () => {
      const target = Number.isFinite(probe.duration) && probe.duration > 0.4 ? Math.min(0.6, probe.duration * 0.12) : 0;
      if (target > 0.04) { try { probe.currentTime = target; return; } catch (e) {} }
      commit();
    }, { once: true });
    probe.addEventListener('seeked', commit, { once: true });
    probe.addEventListener('error', cleanup, { once: true });
    probe.src = source.src; probe.load();
  }

  function edSetVideosMenuOpen(open) {
    edVideosOpen = !!open;
    if (edVideosMenu) edVideosMenu.classList.toggle('hidden', !edVideosOpen);
    if (edVideosBtn) edVideosBtn.setAttribute('aria-expanded', String(edVideosOpen));
    if (edVideosOpen) {
      edPopulateSourceSelect();
      for (const s of edListSources()) edCaptureThumb(s);
    }
  }
  function edRenderVideoCard(s, curId) {
    const isAct = s.id === curId;
    const thumbUrl = edThumbCache.get(s.id) || s.poster || '';
    const durText = edFormatShortDur(s.duration);
    const pills = [];
    if (s.width && s.height) pills.push('<span class="ed-vlib-pill">' + s.width + '×' + s.height + '</span>');
    if (s.fps) pills.push('<span class="ed-vlib-pill">' + Math.round(s.fps) + 'fps</span>');
    if (s.sizeLabel) pills.push('<span class="ed-vlib-pill is-size">' + esc(s.sizeLabel) + '</span>');
    const badgeHtml = isAct ? '<span class="ed-vlib-badge is-active">Active</span>' : (s.isLocal ? '<span class="ed-vlib-badge is-local">Local</span>' : '<span class="ed-vlib-badge">Studio</span>');
    const delHtml = s.isLocal ? '<button type="button" class="ed-vlib-del" data-ed-delete="' + esc(s.id) + '" aria-label="Delete clip" title="Remove local clip">✕</button>' : '';
    const thumbInner = thumbUrl ? '<img src="' + esc(thumbUrl) + '" alt="">' : '<span class="ed-vlib-thumb-ph">▶</span>';
    return '<div class="ed-vlib-item' + (isAct ? ' is-active' : '') + '" role="option" tabindex="0" data-ed-source="' + esc(s.id) + '">' +
      '<div class="ed-vlib-thumb" data-ed-thumb="' + esc(s.id) + '">' + thumbInner + '<span class="ed-vlib-thumb-dur">' + esc(durText) + '</span></div>' +
      '<div class="ed-vlib-item-main"><span class="ed-vlib-item-name" title="' + esc(s.name) + '">' + esc(s.name) + '</span><div class="ed-vlib-pills">' + pills.join('') + '</div></div>' +
      '<div class="ed-vlib-item-side">' + badgeHtml + delHtml + '</div></div>';
  }
  function edPopulateSourceSelect() {
    const sources = edListSources();
    const curId = edSession && edSession.source ? edSession.source.id : '';
    const active = sources.find(s => s.id === curId) || sources[0] || null;
    if (edVideosBtnName) edVideosBtnName.textContent = active ? active.name : 'Choose video';
    if (edVideosCount) edVideosCount.textContent = String(sources.length);
    if (edVideosSub) edVideosSub.textContent = sources.length ? (sources.length + ' clip' + (sources.length === 1 ? '' : 's') + ' · Local stream') : 'Drop or browse a video';
    if (edVideosBtnThumb) {
      const th = active ? (edThumbCache.get(active.id) || active.poster || '') : '';
      if (th) edVideosBtnThumb.innerHTML = '<img src="' + esc(th) + '" alt="">';
      else {
        edVideosBtnThumb.innerHTML = '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><rect x="2" y="4" width="20" height="16" rx="2.5"/><path d="m10 9 5 3-5 3V9Z" fill="currentColor" stroke="none"/></svg>';
        if (active) edCaptureThumb(active);
      }
    }
    if (!edVideosList) return;
    const locals = sources.filter(s => s.isLocal), studio = sources.filter(s => !s.isLocal);
    const parts = [];
    if (locals.length) { parts.push('<div class="ed-vlib-sec">Uploaded (' + locals.length + ')</div>'); parts.push(locals.map(s => edRenderVideoCard(s, curId)).join('')); }
    else { parts.push('<div class="ed-vlib-empty">No videos loaded yet. Drop or browse a local clip above.</div>'); }
    edVideosList.innerHTML = parts.join('');
  }
  function edDeleteLocalClip(clipId) {
    if (edExportAbort) { toast('Cancel export before removing clips', 1800); return; }
    const idx = edLocalClips.findIndex(c => c.id === clipId);
    if (idx < 0) return;
    const abortProbe = edActiveProbes.get(clipId);
    if (abortProbe) abortProbe();
    const [removed] = edLocalClips.splice(idx, 1);
    if (removed && removed.src && removed.src.startsWith('blob:')) { try { URL.revokeObjectURL(removed.src); } catch (e) {} }
    edThumbCache.delete(clipId); edThumbPending.delete(clipId);
    edDbDelete('videos', clipId).catch(() => {});
    const pStore = edReadProjectStore();
    if (pStore.projects[clipId]) { delete pStore.projects[clipId]; }
    if (pStore.lastSourceId === clipId) pStore.lastSourceId = '';
    edWriteProjectStore(pStore);
    if (edSession && edSession.source && edSession.source.id === clipId) {
      const next = edListSources()[0] || null;
      if (next) {
        edLoadSource(next, { skipSaveOutgoing: true });
      } else {
        edPause();
        edSession = null;
        if (typeof edRigPreviewTr !== 'undefined') {
          edRigAngle = 'A'; edRigCurve = 'T1';
          edRigPreviewTr = { scale: 1, panX: 0, panY: 0, rotateDeg: 0 };
          document.querySelectorAll('[data-rig-angle]').forEach(x => x.classList.toggle('is-active', x.dataset.rigAngle === 'A'));
          document.querySelectorAll('[data-rig-curve]').forEach(x => x.classList.toggle('is-active', x.dataset.rigCurve === 'T1'));
          if (typeof edSyncRigTransformReadouts === 'function') edSyncRigTransformReadouts();
          if (typeof edSyncRigOverlay === 'function') edSyncRigOverlay();
        }
        if (edVideo) { try { edVideo.pause(); edVideo.removeAttribute('src'); edVideo.load(); } catch (_) {} edVideo.classList.add('hidden'); }
        if (edEmpty) edEmpty.classList.remove('hidden');
        edRenderTransport();
        edRenderInspector();
      }
    }
    edPopulateSourceSelect();
    toast('Removed ' + (removed ? removed.name : 'clip'), 1600);
  }

  function edSyncTimeline() {
    if (!window.SFX_TIMELINE || !window.SFX_TIMELINE.syncStageCues || !edSession || !VED) return;
    if (edPipelineProject) {
      edApplyPipelineOverlayUi();
      edRenderVideoTrack();
      edRenderLiveOverlays(edCurrentTime);
      return;
    }
    window.SFX_TIMELINE.syncStageCues({
      stageKey: 'editor:' + edSession.source.id,
      variantId: 'cut',
      durationSec: Math.max(0.5, VED.getEditedDuration(edSession.segments)),
      fps: edSession.source.fps || 30,
      events: VED.buildSegmentBoundaryEvents(edSession.segments),
      picks: {}
    });
    edRenderVideoTrack();
    edRenderLiveOverlays(edCurrentTime);
  }

  function edRenderGradeFrame(forceScopes) {
    if (!edSession || !edVideo) return;
    const gr = edSession.videoGrade || {};
    const grKey = JSON.stringify([gr.preset, gr.brightness, gr.contrast, gr.saturate, gr.sepia, gr.exposure, gr.temp, gr.tint, gr.shadows, gr.highlights, gr.vibrance, gr.vignette, gr.grain, gr.wheels, gr.curves, gr.lut && gr.lut.sha256, gr.lut && gr.lut.intensity]);
    if (!forceScopes && edVideo.currentTime === edLastGradedTime && grKey === edLastGradedKey && !CGL?.isIdentityGrade?.(gr)) {
      return;
    }
    edLastGradedTime = edVideo.currentTime;
    edLastGradedKey = grKey;
    const tr = VED && VED.normalizeTransform ? VED.normalizeTransform(edSession.videoTransform) : { scale: 1, panX: 0, panY: 0, rotateDeg: 0 };
    const trCss = VED && VED.buildCssTransform ? VED.buildCssTransform(tr) : 'none';
    const isId = CGL ? CGL.isIdentityGrade(gr) : true;
    let activeSrc = edVideo;
    const glCanvas = (CGL && edGradeCanvas && !isId && edVideo.readyState >= 2 && edVideo.videoWidth > 0)
      ? (() => {
          if (gr.lut && gr.lut.sha256 && !CGL.getLut(gr.lut.sha256) && !edLutHydrating.has(gr.lut.sha256)) {
            edLutHydrating.add(gr.lut.sha256);
            edDbGetAll('luts').then((rows) => {
              const hit = Array.isArray(rows) ? rows.find((x) => x && x.sha256 === gr.lut.sha256) : null;
              if (hit && hit.text) {
                const parsed = CGL.parseCubeLut(hit.text, { name: hit.name, sha256: hit.sha256 });
                CGL.registerLut(parsed);
                edRenderGradeFrame(true);
              }
            }).catch(() => {}).finally(() => edLutHydrating.delete(gr.lut.sha256));
          }
          return CGL.renderFrame(edVideo, edVideo.videoWidth, edVideo.videoHeight, gr, edCurrentTime);
        })()
      : null;
    if (glCanvas) {
      const vw = edVideo.videoWidth;
      const vh = edVideo.videoHeight;
      if (edGradeCanvas.width !== vw || edGradeCanvas.height !== vh) {
        edGradeCanvas.width = vw;
        edGradeCanvas.height = vh;
      }
      const c2 = edGradeCanvas.getContext('2d');
      if (c2) c2.drawImage(glCanvas, 0, 0, vw, vh);
      edGradeCanvas.style.transform = trCss;
      edGradeCanvas.classList.remove('hidden');
      edVideo.style.opacity = '0';
      edVideo.style.filter = 'none';
      activeSrc = edGradeCanvas;
    } else if (!isId && CGL && edGradeCanvas && edVideo.readyState >= 2 && edVideo.videoWidth > 0) {
      edGradeCanvas.classList.add('hidden');
      edVideo.style.opacity = '1';
      edVideo.style.filter = VED && VED.buildCssFilter ? VED.buildCssFilter(gr) : 'none';
    } else {
      if (edGradeCanvas) edGradeCanvas.classList.add('hidden');
      edVideo.style.opacity = '1';
      edVideo.style.filter = VED && VED.buildCssFilter ? VED.buildCssFilter(gr) : 'none';
    }
    const scopesInModSlot = !!(edScopesCard && edScopesCard.closest && edScopesCard.closest('.ed-mod-body'));
    if ((edScopesOpen || scopesInModSlot) && edScopeCtrl && edScopesCanvas && edScopesCard && edScopesCard.offsetParent !== null && (scopesInModSlot || editorScreen.classList.contains('is-insp-pro') || editorScreen.dataset.edMobileTab === 'fx')) {
      edScopeCtrl.sampleSource(activeSrc, edScopesCanvas, edScopesStats, !!forceScopes, edScopeBadge);
    }
  }

  function edGetActiveTransitionEval() {
    if (!CC || !CC.evalTransitionAt || !edSession || !VED) {
      return { opacity: 1, scale: 1, txPct: 0, wipePct: 0, overlayColor: '', overlayAlpha: 0 };
    }
    const hit = VED.timelineToSource(edSession.segments, edCurrentTime);
    if (!hit) return { opacity: 1, scale: 1, txPct: 0, wipePct: 0, overlayColor: '', overlayAlpha: 0 };
    const segDur = Math.max(0.05, hit.segment.srcEnd - hit.segment.srcStart);
    return CC.evalTransitionAt(hit.localOffset, segDur, edSession.transition);
  }

  function edEvalKeyframeTransformAt(tSec) {
    if (!edSession || !Array.isArray(edSession.videoKeyframes) || !edSession.videoKeyframes.length) return null;
    const kfs = edSession.videoKeyframes.slice().sort((a, b) => (Number(a.t) || 0) - (Number(b.t) || 0));
    const t = Math.max(0, Number(tSec) || 0);
    const pick = (k) => ({
      scale: Number.isFinite(Number(k.scale)) ? Number(k.scale) : 1,
      panX: Number.isFinite(Number(k.panX)) ? Number(k.panX) : 0,
      panY: Number.isFinite(Number(k.panY)) ? Number(k.panY) : 0,
      rotateDeg: Number.isFinite(Number(k.rotateDeg != null ? k.rotateDeg : k.rot)) ? Number(k.rotateDeg != null ? k.rotateDeg : k.rot) : 0
    });
    if (kfs.length === 1 || t <= (Number(kfs[0].t) || 0)) return pick(kfs[0]);
    const last = kfs[kfs.length - 1];
    if (t >= (Number(last.t) || 0)) return pick(last);
    for (let i = 0; i < kfs.length - 1; i++) {
      const a = kfs[i], b = kfs[i + 1];
      const ta = Number(a.t) || 0, tb = Number(b.t) || 0;
      if (t >= ta && t <= tb) {
        const span = Math.max(0.001, tb - ta);
        const u = Math.max(0, Math.min(1, (t - ta) / span));
        const e = u < 0.5 ? 2 * u * u : 1 - Math.pow(-2 * u + 2, 2) / 2;
        const pa = pick(a), pb = pick(b);
        return {
          scale: pa.scale + (pb.scale - pa.scale) * e,
          panX: pa.panX + (pb.panX - pa.panX) * e,
          panY: pa.panY + (pb.panY - pa.panY) * e,
          rotateDeg: pa.rotateDeg + (pb.rotateDeg - pa.rotateDeg) * e
        };
      }
    }
    return pick(last);
  }

  function edApplyCompositingAndTransition() {
    if (!edSession || !edVideo) return;
    const comp = (CC && CC.normalizeCompositing) ? CC.normalizeCompositing(edSession.compositing) : { opacity: 1, blendMode: 'normal', flipH: false, flipV: false, blurPx: 0, maskShape: 'none', maskFeather: 0 };
    edSession.compositing = comp;
    const trEval = edGetActiveTransitionEval();
    const kfTr = edEvalKeyframeTransformAt(edCurrentTime);
    const rawTr = kfTr || edSession.videoTransform;
    const tr = VED && VED.normalizeTransform ? VED.normalizeTransform(rawTr) : { scale: 1, panX: 0, panY: 0, rotateDeg: 0 };
    const sx = tr.scale * trEval.scale * (comp.flipH ? -1 : 1);
    const sy = tr.scale * trEval.scale * (comp.flipV ? -1 : 1);
    const px = tr.panX + trEval.txPct;
    const tfStr = (sx === 1 && sy === 1 && px === 0 && tr.panY === 0 && tr.rotateDeg === 0)
      ? 'none'
      : 'translate(' + px + '%, ' + tr.panY + '%) scale(' + sx.toFixed(3) + ', ' + sy.toFixed(3) + ') rotate(' + tr.rotateDeg + 'deg)';
    const glVisible = edGradeCanvas && !edGradeCanvas.classList.contains('hidden');
    const showVeil = !!(edPlaying || edCurrentTime > 0.01);
    const effOp = Math.max(0, Math.min(1, comp.opacity * (showVeil ? trEval.opacity : 1)));
    const wipeCss = trEval.wipePct > 0 && showVeil
      ? (comp.flipH ? ('inset(0 0 0 ' + trEval.wipePct.toFixed(1) + '%)') : ('inset(0 ' + trEval.wipePct.toFixed(1) + '% 0 0)'))
      : null;
    const clipCss = wipeCss || ((CC && CC.buildMaskClipPath) ? CC.buildMaskClipPath(comp.maskShape, comp.maskFeather) : 'none');
    const maskCss = (CC && CC.buildMaskMaskCss) ? CC.buildMaskMaskCss(comp.maskShape, comp.maskFeather) : 'none';
    const baseFilter = VED && VED.buildCssFilter ? VED.buildCssFilter(edSession.videoGrade) : 'none';
    const effFilter = comp.blurPx > 0 ? ((baseFilter && baseFilter !== 'none' ? baseFilter + ' ' : '') + 'blur(' + comp.blurPx + 'px)') : (glVisible ? 'none' : baseFilter);
    const compKey = [glVisible ? 1 : 0, tfStr, effOp.toFixed(3), comp.blendMode || 'normal', clipCss, maskCss, effFilter, showVeil ? 1 : 0, trEval.overlayColor, trEval.overlayAlpha.toFixed(2), edSession.transition && edSession.transition.in, edSession.transition && edSession.transition.durS].join('|');
    if (compKey === edLastCompKey) return;
    edLastCompKey = compKey;
    const applyTarget = (el, isHiddenByGl) => {
      if (!el) return;
      el.style.transform = tfStr;
      el.style.opacity = isHiddenByGl ? '0' : effOp.toFixed(3);
      el.style.mixBlendMode = comp.blendMode || 'normal';
      el.style.clipPath = clipCss;
      el.style.webkitMaskImage = maskCss;
      el.style.maskImage = maskCss;
    };
    applyTarget(edVideo, glVisible);
    if (edGradeCanvas) applyTarget(edGradeCanvas, false);
    edVideo.style.filter = glVisible ? 'none' : effFilter;
    if (edGradeCanvas && glVisible) edGradeCanvas.style.filter = comp.blurPx > 0 ? ('blur(' + comp.blurPx + 'px)') : 'none';
    const veil = document.getElementById('edTransitionVeil');
    if (veil) {
      const vAlpha = showVeil ? trEval.overlayAlpha : 0;
      const vKey = trEval.overlayColor + ':' + vAlpha.toFixed(2);
      if (vKey !== edLastTransitionKey) {
        edLastTransitionKey = vKey;
        if (trEval.overlayColor && vAlpha > 0.01) {
          veil.style.background = trEval.overlayColor;
          veil.style.opacity = vAlpha.toFixed(3);
        } else {
          veil.style.opacity = '0';
        }
      }
    }
    const trBadge = document.getElementById('edTransBadge');
    if (trBadge) {
      const trIn = edSession.transition && edSession.transition.in;
      if (!showVeil && trIn && trIn !== 'none') {
        trBadge.textContent = 'In: ' + trIn + ' ' + (Number(edSession.transition.durS) || 0.4).toFixed(2) + 's';
        trBadge.classList.remove('hidden');
      } else {
        trBadge.classList.add('hidden');
      }
    }
  }

  function edRenderMarkersUi() {
    const ml = document.getElementById('edMarkerList');
    if (!ml) return;
    const markers = (edSession && Array.isArray(edSession.markers)) ? edSession.markers : [];
    if (!markers.length) {
      ml.innerHTML = '<span class="ed-insp-sub">No markers yet — press B to mark beats.</span>';
      return;
    }
    ml.innerHTML = markers.map((m, idx) =>
      '<button type="button" class="ed-marker-chip" data-mk-jump="' + m.t.toFixed(3) + '" title="Jump to ' + esc(m.label) + '">' +
      esc(m.label) + ' ' + m.t.toFixed(1) + 's <span data-mk-del="' + idx + '" aria-label="Remove marker">×</span></button>'
    ).join('');
  }

  function edSyncCapcutControlsUi() {
    if (!edSession) return;
    const comp = (CC && CC.normalizeCompositing) ? CC.normalizeCompositing(edSession.compositing) : { opacity: 1, blendMode: 'normal', flipH: false, flipV: false, blurPx: 0, maskShape: 'none', maskFeather: 0 };
    const tr = (CC && CC.normalizeTransition) ? CC.normalizeTransition(edSession.transition) : { in: 'none', out: 'none', durS: 0.4 };
    const sc = (CC && CC.normalizeSpeedCurveId) ? CC.normalizeSpeedCurveId(edSession.speedCurve) : 'normal';
    const cs = (CC && CC.normalizeCaptionStyle) ? CC.normalizeCaptionStyle(edSession.capStyle) : 'bold-capcut';
    const duck = (CC && CC.normalizeDucking) ? CC.normalizeDucking(edSession.ducking) : { enabled: false, amountDb: -8 };
    const fc = (CC && CC.normalizeFadeCurve) ? CC.normalizeFadeCurve(edSession.fadeCurve) : 'linear';
    const capY = Math.round(((Number.isFinite(edSession.captionBandY) ? edSession.captionBandY : 0.54)) * 100);
    const pitch = Number.isFinite(edSession.pitchSemitones) ? edSession.pitchSemitones : 0;
    const setVal = (id, v, txt) => { const el = document.getElementById(id); if (el) el.value = String(v); const vl = document.getElementById(id + 'Val'); if (vl && txt != null) vl.textContent = txt; };
    setVal('edCompOp', comp.opacity, Math.round(comp.opacity * 100) + '%');
    setVal('edCompBlur', comp.blurPx, comp.blurPx + 'px');
    setVal('edCompBlend', comp.blendMode);
    setVal('edMaskShape', comp.maskShape);
    setVal('edMaskFeather', comp.maskFeather, String(comp.maskFeather));
    const fh = document.getElementById('edFlipHBtn'); if (fh) { fh.setAttribute('aria-pressed', String(comp.flipH)); fh.classList.toggle('is-active', comp.flipH); }
    const fv = document.getElementById('edFlipVBtn'); if (fv) { fv.setAttribute('aria-pressed', String(comp.flipV)); fv.classList.toggle('is-active', comp.flipV); }
    setVal('edTransIn', tr.in); setVal('edTransOut', tr.out); setVal('edTransDur', tr.durS, tr.durS.toFixed(2) + 's');
    const scRow = document.getElementById('edSpeedCurveRow');
    if (scRow) scRow.querySelectorAll('[data-speed-curve]').forEach(b => b.classList.toggle('is-active', b.dataset.speedCurve === sc));
    const scLine = document.getElementById('edSpeedCurveLine');
    if (scLine && CC && CC.buildSpeedCurveSvgPoints) scLine.setAttribute('points', CC.buildSpeedCurveSvgPoints(sc, 180, 44));
    const csRow = document.getElementById('edCapStyleRow');
    if (csRow) csRow.querySelectorAll('[data-cap-style]').forEach(b => b.classList.toggle('is-active', b.dataset.capStyle === cs));
    setVal('edCapY', capY, capY + '%');
    const db = document.getElementById('edDuckBtn'); if (db) { db.setAttribute('aria-pressed', String(duck.enabled)); db.classList.toggle('is-active', duck.enabled); db.textContent = duck.enabled ? 'On' : 'Off'; }
    setVal('edDuckDb', duck.amountDb, duck.amountDb + ' dB');
    setVal('edPitch', pitch, (pitch > 0 ? '+' : '') + pitch + ' st');
    setVal('edFadeCurve', fc);
    const pb = document.getElementById('edPasteAttrsBtn'); if (pb && edAttrClipboard) pb.disabled = !edAttrClipboard.hasData();
    edRenderMarkersUi();
  }

  function edApplyVideoVisuals() {
    if (!edSession || !VED) return;
    const tr = VED.normalizeTransform ? VED.normalizeTransform(edSession.videoTransform) : { scale: 1, panX: 0, panY: 0, rotateDeg: 0 };
    const gr = VED.normalizeGrade ? VED.normalizeGrade(edSession.videoGrade) : { brightness: 1, contrast: 1, saturate: 1, sepia: 0 };
    edSession.videoTransform = tr;
    edSession.videoGrade = gr;
    const spd = Math.max(0.5, Math.min(2, Number(edSession.playbackRate) || 1));
    edSession.playbackRate = spd;
    if (edVideo) {
      try { edVideo.playbackRate = spd; } catch (_) {}
    }
    edRenderGradeFrame(true);
    edApplyCompositingAndTransition();
    edSyncCapcutControlsUi();
    if (edTrScale) edTrScale.value = String(tr.scale);
    if (edTrScaleVal) edTrScaleVal.textContent = Math.round(tr.scale * 100) + '%';
    if (edTrRot) edTrRot.value = String(tr.rotateDeg);
    if (edTrRotVal) edTrRotVal.textContent = tr.rotateDeg.toFixed(1).replace(/\.0$/, '') + '°';
    if (edTrX) edTrX.value = String(tr.panX);
    if (edTrXVal) edTrXVal.textContent = Math.round(tr.panX) + '%';
    if (edTrY) edTrY.value = String(tr.panY);
    if (edTrYVal) edTrYVal.textContent = Math.round(tr.panY) + '%';
    if (edGrBr) edGrBr.value = String(gr.brightness);
    if (edGrBrVal) edGrBrVal.textContent = gr.brightness.toFixed(2);
    if (edGrCt) edGrCt.value = String(gr.contrast);
    if (edGrCtVal) edGrCtVal.textContent = gr.contrast.toFixed(2);
    if (edGrSa) edGrSa.value = String(gr.saturate);
    if (edGrSaVal) edGrSaVal.textContent = gr.saturate.toFixed(2);
    if (edGrWa) edGrWa.value = String(gr.sepia);
    if (edGrWaVal) edGrWaVal.textContent = gr.sepia.toFixed(2);
    const setSl = (id, v, digits) => {
      const el = document.getElementById(id);
      const ve = document.getElementById(id + 'Val');
      if (el) el.value = String(v);
      if (ve) ve.textContent = digits === 0 ? String(Math.round(v)) : Number(v).toFixed(digits);
    };
    setSl('edGrExp', gr.exposure || 0, 2);
    setSl('edGrTemp', gr.temp || 0, 0);
    setSl('edGrTint', gr.tint || 0, 0);
    setSl('edGrVib', gr.vibrance || 0, 2);
    setSl('edGrShad', gr.shadows || 0, 2);
    setSl('edGrHigh', gr.highlights || 0, 2);
    setSl('edGrVig', gr.vignette || 0, 2);
    setSl('edGrGrain', gr.grain || 0, 2);
    if (edLutMix) edLutMix.value = String(gr.lut ? gr.lut.intensity : 1);
    if (edLutMixVal) edLutMixVal.textContent = Math.round((gr.lut ? gr.lut.intensity : 1) * 100) + '%';
    if (edLutName) edLutName.textContent = gr.lut ? (gr.lut.name + (gr.lut.size ? ' (' + gr.lut.size + '³)' : '')) : 'No LUT loaded';
    if (edLutClearBtn) edLutClearBtn.classList.toggle('hidden', !gr.lut);
    if (gr.wheels) {
      document.querySelectorAll('.ed-wheel-col[data-wheel]').forEach(col => {
        const w = gr.wheels[col.dataset.wheel] || [0, 0, 0, 0];
        col.querySelectorAll('input[data-ch]').forEach(inp => { inp.value = String(w[Number(inp.dataset.ch)] || 0); });
      });
    }
    if (edGradePresets) edGradePresets.querySelectorAll('[data-ed-lut]').forEach(b => b.classList.toggle('is-active', b.dataset.edLut === (gr.preset || 'clean')));
    if (edSpeedVal) edSpeedVal.textContent = spd + '×';
    if (edSpeedRow) edSpeedRow.querySelectorAll('[data-ed-speed]').forEach(b => b.classList.toggle('is-active', Math.abs(Number(b.dataset.edSpeed) - spd) < 0.01));
    if (typeof edPaintAllRanges === 'function') edPaintAllRanges();
    if (typeof edSyncRigOverlay === 'function') edSyncRigOverlay();
  }

  let edLastOverlayKey = '';
  function edRenderLiveOverlays(tSec) {
    if (!edLiveOverlays || !edLiveCaption || !edLiveInserts) return;
    const t = Number(tSec) || 0;
    const activeScenes = (edSession && Array.isArray(edSession.scenes) && edSession.scenes.length)
      ? edSession.scenes
      : ((edPipelineProject && Array.isArray(edPipelineProject.scenes) && SE) ? SE.normalizeScenes(edPipelineProject.scenes) : []);
    const sceneHit = (SE && edCutawayLayer) ? SE.renderInto(edCutawayLayer, activeScenes, t) : null;
    const hasPlan = !!edPipelineProject;
    const show = edShowCapsOverlay && hasPlan;
    edLiveOverlays.classList.toggle('hidden', !edShowCapsOverlay);
    if (!show) {
      if (edLastOverlayKey !== 'OFF') {
        edLastOverlayKey = 'OFF';
        edLiveCaption.innerHTML = '';
        edLiveInserts.innerHTML = '';
      }
      return;
    }
    const groups = Array.isArray(edPipelineProject.groups) ? edPipelineProject.groups : [];
    const activeGroup = groups.find(g => t >= (Number(g.start) || 0) - 0.05 && t <= (Number(g.end) || 0) + 0.12);
    const hideCapForScene = !!(sceneHit && sceneHit.scene && sceneHit.scene.mode === 'cutaway' && !(activeGroup && activeGroup.showOnCutaway));
    const baseBandY = (edSession && Number.isFinite(edSession.captionBandY) && edSession.captionBandY >= 0.06 && edSession.captionBandY <= 0.92)
      ? edSession.captionBandY
      : ((edPipelineProject.captionBandY != null && edPipelineProject.captionBandY >= 0 && edPipelineProject.captionBandY <= 1) ? edPipelineProject.captionBandY : 0.54);
    const bandY = (activeGroup && Number.isFinite(Number(activeGroup.bandY))) ? Math.max(0.06, Math.min(0.92, Number(activeGroup.bandY))) : baseBandY;
    const activeWordIdx = (activeGroup && Array.isArray(activeGroup.words))
      ? activeGroup.words.findIndex(w => t >= (Number(w.start) || 0) && t <= (Number(w.end) || 0) + 0.05)
      : -1;
    const inserts = Array.isArray(edPipelineProject.inserts) ? edPipelineProject.inserts : [];
    const actIns = inserts.filter(ins => {
      const st = Number(ins && (ins.start != null ? ins.start : ins.t));
      const en = Number(ins && (ins.end != null ? ins.end : (st + (Number(ins.dur || ins.duration) || 1.2))));
      return Number.isFinite(st) && t >= st && t <= en;
    }).slice(0, 2);
    const insKey = actIns.map(ins => String(ins.id || ins.text || ins.label || ins.start || '') + ':' + (ins.body || ins.sub || '')).join(',');
    const overlayKey = [
      activeGroup ? [
        activeGroup.id || '', activeGroup.start || 0, activeGroup.text || '',
        activeGroup.accent || '', activeGroup.lead || '', activeGroup.hero || '',
        activeGroup.style || '', activeGroup.underline ? 1 : 0, activeGroup.pill ? 1 : 0,
        activeGroup.emphasis_word || '',
        Array.isArray(activeGroup.words) ? activeGroup.words.map(w => (w.t || w.w || '') + '@' + (w.start || 0)).join(',') : ''
      ].join(':') : 'none',
      activeWordIdx,
      hideCapForScene ? 1 : 0,
      bandY.toFixed(3),
      (edSession && edSession.capStyle) || '',
      (edSession && edSession.emphasisInk) || '',
      sceneHit && sceneHit.scene ? sceneHit.scene.id : '',
      insKey
    ].join('|');
    if (overlayKey === edLastOverlayKey) return;
    edLastOverlayKey = overlayKey;
    edLiveCaption.style.top = (bandY * 100).toFixed(1) + '%';
    edLiveCaption.style.setProperty('--cap-em', (activeGroup && activeGroup.accent) || (edSession && edSession.emphasisInk) || edPipelineProject.emphasisInk || '#CCFC16');
    const isEditorial = !!(activeGroup && (activeGroup.lead || activeGroup.hero || activeGroup.style === 'vox-editorial' || activeGroup.style === 'editorial'));
    edLiveCaption.classList.toggle('is-editorial', isEditorial && !hideCapForScene);
    const cStyle = (CC && CC.getCaptionStyleDef) ? CC.getCaptionStyleDef(edSession && edSession.capStyle) : null;
    if (cStyle && !isEditorial) {
      edLiveCaption.style.fontFamily = cStyle.fontFamily;
      edLiveCaption.style.fontWeight = cStyle.fontWeight;
      edLiveCaption.style.textTransform = cStyle.textTransform;
      edLiveCaption.style.color = cStyle.color;
      edLiveCaption.style.background = cStyle.bg;
      edLiveCaption.style.border = cStyle.border;
      edLiveCaption.style.borderRadius = cStyle.radius;
      edLiveCaption.style.padding = cStyle.padding;
      edLiveCaption.style.textShadow = cStyle.shadow;
    } else if (isEditorial) {
      edLiveCaption.style.background = 'transparent';
      edLiveCaption.style.border = '0';
      edLiveCaption.style.padding = '0';
    }
    if (hideCapForScene) {
      edLiveCaption.innerHTML = '';
      edLiveCaption.classList.add('hidden');
      edLiveInserts.innerHTML = '';
      return;
    } else if (isEditorial && activeGroup) {
      edLiveCaption.classList.remove('hidden');
      const leadHtml = activeGroup.lead ? '<div class="ed-cap-lead">' + esc(String(activeGroup.lead)) + '</div>' : '';
      const heroTxt = String(activeGroup.hero != null ? activeGroup.hero : (activeGroup.emphasis_word || activeGroup.text || ''));
      const heroCls = 'ed-cap-hero' + (activeGroup.underline ? ' is-underlined' : '') + (activeGroup.pill ? ' is-pill' : '');
      const heroHtml = heroTxt ? '<div class="' + heroCls + '"><span>' + esc(heroTxt) + '</span></div>' : '';
      edLiveCaption.innerHTML = leadHtml + heroHtml;
    } else if (activeGroup && Array.isArray(activeGroup.words) && activeGroup.words.length) {
      edLiveCaption.classList.remove('hidden');
      const emW = String(activeGroup.emphasis_word || '').toLowerCase().replace(/[^a-z0-9]/g, '');
      edLiveCaption.innerHTML = activeGroup.words.map(w => {
        const wt = String(w.t || w.w || '');
        const isCur = t >= (Number(w.start) || 0) && t <= (Number(w.end) || 0) + 0.05;
        const isEm = emW && wt.toLowerCase().replace(/[^a-z0-9]/g, '') === emW;
        return '<span class="w' + (isCur ? ' is-cur' : '') + (isEm ? ' is-em' : '') + '">' + esc(wt) + '</span>';
      }).join('');
    } else if (activeGroup && activeGroup.text) {
      edLiveCaption.classList.remove('hidden');
      edLiveCaption.textContent = activeGroup.text;
    } else {
      edLiveCaption.innerHTML = '';
      edLiveCaption.classList.add('hidden');
    }
    edLiveInserts.innerHTML = actIns.map(ins => '<div class="ed-live-insert">' + esc(String(ins.text || ins.label || ins.value || ins.kind || 'Insert')) + '</div>').join('');
  }

  function edShowSwarmStageCard(label, color) {
    if (!edSwarmStageCard) return;
    if (edSwarmCardTimer) clearTimeout(edSwarmCardTimer);
    edSwarmStageCard.textContent = label || 'Overlay update';
    if (color) edSwarmStageCard.style.borderColor = color;
    edSwarmStageCard.classList.remove('hidden');
    edSwarmCardTimer = setTimeout(() => { edSwarmStageCard.classList.add('hidden'); }, 2200);
  }

  function edEnsureFilmstripThumbs(source) {
    if (!source || !source.id || !source.src) return;
    if (edFilmstripCache.has(source.id) || edFilmstripPending.has(source.id)) return;
    edFilmstripPending.add(source.id);
    const probe = document.createElement('video');
    probe.muted = true; probe.playsInline = true; probe.preload = 'metadata';
    if (!source.isLocal && !String(source.src).startsWith('blob:') && !String(source.src).startsWith('data:')) probe.crossOrigin = 'anonymous';
    const frames = [];
    let targets = [];
    let stepIdx = 0;
    let done = false;
    let tw = 44, th = 72, ar = 9 / 16;
    const finish = () => {
      if (done) return; done = true; clearTimeout(timer); edFilmstripPending.delete(source.id);
      if (frames.length) {
        if (edFilmstripCache.size >= 8) {
          const oldest = edFilmstripCache.keys().next().value;
          if (oldest !== undefined) edFilmstripCache.delete(oldest);
        }
        edFilmstripCache.set(source.id, frames);
        edRenderVideoTrack();
      }
      try { probe.pause(); probe.removeAttribute('src'); probe.load(); } catch (_) {}
      try { c.width = 0; c.height = 0; } catch (_) {}
    };
    const timer = setTimeout(finish, 12000);
    const c = document.createElement('canvas');
    const ctx = c.getContext('2d');
    const seekNext = () => {
      if (done || stepIdx >= targets.length || !Number.isFinite(probe.duration) || probe.duration <= 0.1) { finish(); return; }
      const targetT = Math.max(0.02, Math.min(probe.duration - 0.05, targets[stepIdx]));
      try { probe.currentTime = targetT; } catch (_) { finish(); }
    };
    probe.addEventListener('loadedmetadata', () => {
      const vw = probe.videoWidth || 360;
      const vh = probe.videoHeight || 640;
      ar = Math.max(0.45, Math.min(2.4, vw / Math.max(1, vh)));
      th = 72;
      tw = Math.max(24, Math.min(144, Math.round(th * ar)));
      c.width = tw; c.height = th;
      const dur = Math.max(0.2, Number(probe.duration) || 1);
      const count = Math.max(8, Math.min(20, Math.ceil(dur / 1.5)));
      targets = Array.from({ length: count }, (_, i) => ((i + 0.5) / count) * dur);
      seekNext();
    }, { once: true });
    probe.addEventListener('seeked', () => {
      if (done) return;
      try {
        if (ctx && probe.videoWidth) {
          ctx.drawImage(probe, 0, 0, tw, th);
          frames.push({ time: Number(probe.currentTime) || 0, url: c.toDataURL('image/jpeg', 0.62), ar });
        }
      } catch (_) {}
      stepIdx++;
      seekNext();
    });
    probe.addEventListener('error', finish, { once: true });
    probe.src = source.src; probe.load();
  }

  function edEnsureCaptionLayers() {
    if (!edSession) return [{ id: 'T1', label: 'Captions', kind: 'captions', hidden: false }];
    if (!Array.isArray(edSession.captionLayers) || !edSession.captionLayers.length) {
      edSession.captionLayers = [{ id: 'T1', label: 'Captions', kind: 'captions', hidden: false }];
    }
    const hasInserts = !!(edPipelineProject && Array.isArray(edPipelineProject.inserts) && edPipelineProject.inserts.length);
    if (hasInserts && !edSession.captionLayers.some(l => l && l.kind === 'inserts')) {
      edSession.captionLayers.push({ id: 'T' + (edSession.captionLayers.length + 1), label: 'Inserts', kind: 'inserts', hidden: false });
    }
    return edSession.captionLayers;
  }

  let edUniMounted = false;
  let edUniHeadersEl = null;
  let edUniLanesEl = null;
  let edUniV1Lane = null;
  let edUniCapLanesEl = null;
  let edTlHeightPx = 214;
  let edTlMorphBound = false;

  function edSetTimelineDockHeight(px, presetName) {
    if (!editorScreen) return;
    const maxH = Math.max(240, Math.round(window.innerHeight * 0.68));
    const h = Math.max(150, Math.min(maxH, Math.round(px)));
    edTlHeightPx = h;
    editorScreen.style.setProperty('--ed-tl-h', h + 'px');
    editorScreen.classList.remove('is-tl-compact', 'is-tl-tall');
    if (presetName === 's') editorScreen.classList.add('is-tl-compact');
    else if (presetName === 'l') editorScreen.classList.add('is-tl-tall');
    document.querySelectorAll('[data-tl-size]').forEach(b => b.classList.toggle('is-active', b.dataset.tlSize === presetName));
  }

  function edMountUnifiedTracks() {
    const tlRoot = document.getElementById('sfxTimeline');
    if (!tlRoot || !editorScreen || tlRoot.parentNode !== edTimelineSlot) return;
    const hdrCol = tlRoot.querySelector('#tlHeadersColumn');
    const wordSpacer = tlRoot.querySelector('#tlWordSpacer');
    const canvasWrap = tlRoot.querySelector('#tlCanvasWrap');
    const ruler = tlRoot.querySelector('#tlRuler');
    if (!hdrCol || !canvasWrap || !ruler) return;

    if (edUniHeadersEl) edUniHeadersEl.classList.remove('hidden');
    if (edUniLanesEl) edUniLanesEl.classList.remove('hidden');
    const dpShow = document.getElementById('edDockPresetBar');
    if (dpShow) dpShow.classList.remove('hidden');
    if (!edUniMounted || !edUniHeadersEl || !hdrCol.contains(edUniHeadersEl)) {
      edUniHeadersEl = document.createElement('div');
      edUniHeadersEl.id = 'edUnifiedHeaders';
      edUniHeadersEl.className = 'ed-uni-hdrs';
      hdrCol.insertBefore(edUniHeadersEl, wordSpacer || hdrCol.lastChild);

      edUniHeadersEl.addEventListener('click', (e) => {
        const eyeBtn = e.target.closest('[data-cap-eye]');
        if (eyeBtn && edSession) {
          const idx = Number(eyeBtn.dataset.capEye);
          const layers = edEnsureCaptionLayers();
          if (layers[idx]) {
            layers[idx].hidden = !layers[idx].hidden;
            edRenderVideoTrack();
            edRenderLiveOverlays(edCurrentTime);
            edSaveCurrentProject();
          }
          return;
        }
        const delBtn = e.target.closest('[data-cap-del]');
        if (delBtn && edSession) {
          const idx = Number(delBtn.dataset.capDel);
          const layers = edEnsureCaptionLayers();
          if (idx > 0 && layers[idx]) {
            layers.splice(idx, 1);
            edRenderVideoTrack();
            edRenderLiveOverlays(edCurrentTime);
            edSaveCurrentProject();
          }
          return;
        }
        const vMuteBtn = e.target.closest('[data-v1-mute]');
        if (vMuteBtn && edSession) {
          edSession.videoMuted = !edSession.videoMuted;
          edApplyAudioProps();
          edRenderVideoTrack();
          edSaveCurrentProject();
        }
      });
    }

    if (!edUniMounted || !edUniLanesEl || !canvasWrap.contains(edUniLanesEl)) {
      edUniLanesEl = document.createElement('div');
      edUniLanesEl.id = 'edUnifiedLanes';
      edUniLanesEl.className = 'ed-uni-lanes';
      edUniCapLanesEl = document.createElement('div');
      edUniCapLanesEl.id = 'edUniCapLanes';
      edUniV1Lane = document.createElement('div');
      edUniV1Lane.id = 'edUniV1Lane';
      edUniV1Lane.className = 'ed-uni-v1-lane';
      edUniLanesEl.appendChild(edUniCapLanesEl);
      edUniLanesEl.appendChild(edUniV1Lane);
      ruler.insertAdjacentElement('afterend', edUniLanesEl);

      edUniCapLanesEl.addEventListener('click', (e) => {
        const clip = e.target.closest('[data-ed-t1-t]');
        if (clip) edSeek(Number(clip.dataset.edT1T));
      });
      edUniV1Lane.addEventListener('pointerdown', (e) => {
        if (e.target.closest('[data-mk-pin]')) e.stopPropagation();
      });
      edUniV1Lane.addEventListener('click', (e) => {
        const pin = e.target.closest('[data-mk-pin]');
        if (pin) { e.stopPropagation(); edSeek(Number(pin.dataset.mkPin)); return; }
        const segEl = e.target.closest('[data-ed-v1-seg]');
        if (segEl && edSession) {
          edSession.selectedSegmentIndex = Number(segEl.dataset.edV1Seg) || 0;
          edRenderVideoTrack();
          edRenderInspector();
        }
      });
    }

    const tlRight = tlRoot.querySelector('.tl-header-right');
    if (tlRight && !tlRight.querySelector('#edDockPresetBar')) {
      const bar = document.createElement('span');
      bar.id = 'edDockPresetBar';
      bar.className = 'ed-dock-presets';
      bar.innerHTML =
        '<button type="button" class="ed-dock-preset-btn" id="edAddCapLayerBtn" title="Add caption layer (T2, T3, T4...)">+ Cap</button>' +
        '<button type="button" class="ed-dock-preset-btn" data-tl-size="s" title="Compact timeline dock">S</button>' +
        '<button type="button" class="ed-dock-preset-btn is-active" data-tl-size="m" title="Balanced timeline dock">M</button>' +
        '<button type="button" class="ed-dock-preset-btn" data-tl-size="l" title="Tall expanded timeline dock">L</button>';
      tlRight.insertBefore(bar, tlRight.firstChild);
      bar.addEventListener('click', (e) => {
        if (e.target.closest('#edAddCapLayerBtn')) {
          if (!edSession) { toast('Load a video first.', 1300); return; }
          const layers = edEnsureCaptionLayers();
          if (layers.length >= 8) { toast('Max 8 caption layers.', 1300); return; }
          layers.push({ id: 'T' + (layers.length + 1), label: 'Cap ' + (layers.length + 1), kind: 'custom', hidden: false });
          edRenderVideoTrack();
          edSaveCurrentProject();
          toast('Added caption layer T' + layers.length, 1100);
          return;
        }
        const sz = e.target.closest('[data-tl-size]');
        if (!sz) return;
        const k = sz.dataset.tlSize;
        if (k === 's') edSetTimelineDockHeight(184, 's');
        else if (k === 'l') edSetTimelineDockHeight(Math.round(window.innerHeight * 0.48), 'l');
        else edSetTimelineDockHeight(214, 'm');
      });
    }

    const rz = tlRoot.querySelector('#tlResizeHandle');
    if (rz && !edTlMorphBound) {
      edTlMorphBound = true;
      rz.addEventListener('pointerdown', (e) => {
        if (!editorScreen || editorScreen.classList.contains('hidden')) return;
        e.stopPropagation();
        e.preventDefault();
        const startY = e.clientY;
        const startH = edTimelineSlot ? edTimelineSlot.getBoundingClientRect().height : edTlHeightPx;
        editorScreen.classList.add('is-tl-dragging');
        rz.classList.add('is-dragging');
        const onMove = (mv) => {
          const dy = startY - mv.clientY;
          edSetTimelineDockHeight(startH + dy, '');
        };
        const onUp = () => {
          editorScreen.classList.remove('is-tl-dragging');
          rz.classList.remove('is-dragging');
          window.removeEventListener('pointermove', onMove);
          window.removeEventListener('pointerup', onUp);
          window.removeEventListener('pointercancel', onUp);
        };
        window.addEventListener('pointermove', onMove);
        window.addEventListener('pointerup', onUp);
        window.addEventListener('pointercancel', onUp);
      }, true);
    }
    edUniMounted = true;
  }

  function edRenderVideoTrack(syncOpts) {
    edMountUnifiedTracks();
    const targetV1 = edUniV1Lane || edV1Lane;
    if (!targetV1) return;
    const tlState = (window.SFX_TIMELINE && window.SFX_TIMELINE.getState) ? window.SFX_TIMELINE.getState() : { pixelsPerSecond: 100, totalDuration: 7 };
    const pps = (syncOpts && syncOpts.pps) || tlState.pixelsPerSecond || 100;
    const renderW = (syncOpts && syncOpts.renderWidth) || (window.SFX_TIMELINE && window.SFX_TIMELINE.getRenderWidth ? window.SFX_TIMELINE.getRenderWidth() : Math.max(1200, Math.ceil((tlState.totalDuration || 7) * pps)));
    if (edVideoTrackCanvas) edVideoTrackCanvas.style.width = renderW + 'px';
    if (edUniLanesEl) edUniLanesEl.style.width = renderW + 'px';
    if (edVTrackPlayhead) edVTrackPlayhead.style.left = Math.round(((syncOpts && syncOpts.playheadTime != null ? syncOpts.playheadTime : edCurrentTime) || 0) * pps) + 'px';
    if (syncOpts && syncOpts.scrollOnly) {
      targetV1.querySelectorAll('.ed-v1-marker[data-mk-pin]').forEach((pin) => {
        const mt = Number(pin.dataset.mkPin);
        if (Number.isFinite(mt)) pin.style.left = Math.round(mt * pps) + 'px';
      });
      return;
    }

    const layers = edEnsureCaptionLayers();
    if (edUniHeadersEl) {
      const capHdrs = layers.map((l, li) => {
        const tag = 'T' + (li + 1);
        return '<div class="ed-uni-hdr is-cap">' +
          '<span class="ed-uni-hdr-left"><span class="ed-vtrack-tag">' + tag + '</span><span class="ed-uni-hdr-lbl">' + esc(l.label || ('Cap ' + (li + 1))) + '</span></span>' +
          '<span class="ed-uni-hdr-acts">' +
            '<button type="button" class="ed-uni-act' + (l.hidden ? ' is-off' : '') + '" data-cap-eye="' + li + '" title="Toggle visibility">◉</button>' +
            (li > 0 ? '<button type="button" class="ed-uni-act" data-cap-del="' + li + '" title="Remove layer">×</button>' : '') +
          '</span></div>';
      }).join('');
      const v1Hdr = '<div class="ed-uni-hdr is-v1">' +
        '<span class="ed-uni-hdr-left"><span class="ed-vtrack-tag">V1</span><span class="ed-uni-hdr-lbl">Video</span></span>' +
        '<span class="ed-uni-hdr-acts"><button type="button" class="ed-uni-act' + (edSession && edSession.videoMuted ? ' is-off' : '') + '" data-v1-mute="1" title="Mute video audio">' + (edSession && edSession.videoMuted ? '✕' : '♪') + '</button></span></div>';
      edUniHeadersEl.innerHTML = capHdrs + v1Hdr;
    }

    const buildCapHtml = (layer) => {
      if (!edPipelineProject || layer.hidden) return '';
      if (layer.kind === 'captions') {
        const groups = Array.isArray(edPipelineProject.groups) ? edPipelineProject.groups : [];
        return groups.map(g => {
          const st = Number(g.start) || 0;
          const en = Number(g.end) > st ? Number(g.end) : (st + 0.4);
          const w = Math.max(18, Math.floor((en - st) * pps - 2));
          return '<button type="button" class="ed-t1-clip" data-ed-t1-t="' + st.toFixed(3) + '" style="left:' + Math.round(st * pps) + 'px;width:' + w + 'px;" title="' + esc(g.text || '') + '">' + esc(String(g.text || '')) + '</button>';
        }).join('');
      }
      if (layer.kind === 'inserts') {
        const inserts = Array.isArray(edPipelineProject.inserts) ? edPipelineProject.inserts : [];
        return inserts.map(ins => {
          const st = Number(ins && (ins.start != null ? ins.start : ins.t));
          const en = Number(ins && (ins.end != null ? ins.end : (st + (Number(ins.dur || ins.duration) || 1.2))));
          if (!Number.isFinite(st)) return '';
          const w = Math.max(18, Math.floor((en - st) * pps - 2));
          const lbl = String(ins.text || ins.label || ins.kind || 'Insert');
          return '<button type="button" class="ed-t1-clip is-insert" data-ed-t1-t="' + st.toFixed(3) + '" style="left:' + Math.round(st * pps) + 'px;width:' + w + 'px;" title="' + esc(lbl) + '">' + esc(lbl) + '</button>';
        }).join('');
      }
      return '';
    };

    if (edUniCapLanesEl) {
      edUniCapLanesEl.innerHTML = layers.map((l, li) =>
        '<div class="ed-uni-cap-lane' + (l.hidden ? ' is-hidden-layer' : '') + '" data-cap-layer="' + li + '">' + buildCapHtml(l) + '</div>'
      ).join('');
    }
    if (edT1Lane) edT1Lane.innerHTML = '';

    // V1 Video Filmstrip Segments (proportional, un-stretched, matched to each cut's [srcStart, srcEnd])
    if (edSession && VED && Array.isArray(edSession.segments)) {
      const rawThumbs = edFilmstripCache.get(edSession.source.id) || (edSession.source.poster ? [edSession.source.poster] : []);
      const srcAr = (edSession.source.width && edSession.source.height)
        ? Math.max(0.45, Math.min(2.4, edSession.source.width / Math.max(1, edSession.source.height)))
        : (9 / 16);
      const normFrames = rawThumbs.map((f, idx) => (typeof f === 'string')
        ? { time: (idx / Math.max(1, rawThumbs.length - 1)) * (edSession.source.duration || 1), url: f, ar: srcAr }
        : f);
      const pickFrameAt = (tSec) => {
        if (!normFrames.length) return null;
        let best = normFrames[0], bestD = Math.abs(best.time - tSec);
        for (let fi = 1; fi < normFrames.length; fi++) {
          const d = Math.abs(normFrames[fi].time - tSec);
          if (d < bestD) { best = normFrames[fi]; bestD = d; }
        }
        return best;
      };
      const tileAr = (normFrames[0] && normFrames[0].ar) || srcAr;
      const tileW = Math.max(22, Math.min(96, Math.round(40 * tileAr)));
      const ranges = VED.getSegmentTimelineRanges(edSession.segments);
      const markers = Array.isArray(edSession.markers) ? edSession.markers : [];
      const markerHtml = markers.map((m) =>
        '<div class="ed-v1-marker" data-mk-pin="' + m.t.toFixed(3) + '" style="left:' + Math.round(m.t * pps) + 'px;" title="' + esc(m.label + ' @ ' + m.t.toFixed(2) + 's') + '"></div>'
      ).join('');
      targetV1.innerHTML = ranges.map((r) => {
        const w = Math.max(24, Math.floor(r.duration * pps - 2));
        const isSel = r.index === edSession.selectedSegmentIndex;
        const thumbCount = Math.max(1, Math.ceil(w / tileW));
        let stripHtml = '';
        if (normFrames.length) {
          const segStart = Number(r.segment.srcStart) || 0;
          const segDur = Math.max(0.05, (Number(r.segment.srcEnd) || (segStart + r.duration)) - segStart);
          const imgs = [];
          for (let ti = 0; ti < thumbCount; ti++) {
            const sampleT = segStart + ((ti + 0.5) / thumbCount) * segDur;
            const fr = pickFrameAt(sampleT);
            if (fr) imgs.push('<img src="' + esc(fr.url) + '" style="width:' + tileW + 'px;flex-basis:' + tileW + 'px;" alt="">');
          }
          stripHtml = '<div class="ed-v1-thumbs">' + imgs.join('') + '</div>';
        }
        return '<div class="ed-v1-clip' + (isSel ? ' is-selected' : '') + (r.segment.muted ? ' is-muted' : '') + '" data-ed-v1-seg="' + r.index + '" style="left:' + Math.round(r.timelineStart * pps) + 'px;width:' + w + 'px;" title="' + esc(r.segment.label + ' (' + r.duration.toFixed(2) + 's)') + '">' +
          stripHtml + '<span class="ed-v1-label">' + esc(r.segment.label) + (r.segment.muted ? ' · MUTE' : '') + ' · ' + r.duration.toFixed(1) + 's</span></div>';
      }).join('') + markerHtml;
    } else {
      targetV1.innerHTML = '';
    }
  }

  function edApplyPipelineOverlayUi() {
    const active = !!edPipelineProject;
    if (edCaptionBandGuide) {
      if (active && edPipelineProject.captionBandY != null && edPipelineProject.captionBandY >= 0 && edPipelineProject.captionBandY <= 1) {
        edCaptionBandGuide.classList.remove('hidden');
        edCaptionBandGuide.style.top = (edPipelineProject.captionBandY * 100).toFixed(2) + '%';
      } else {
        edCaptionBandGuide.classList.add('hidden');
      }
    }
    if (edPlanBanner) {
      edPlanBanner.classList.toggle('hidden', !active);
      if (active && edPlanBannerMeta) {
        const cCount = edPipelineProject.clips ? edPipelineProject.clips.length : 0;
        const wCount = edPipelineProject.words ? edPipelineProject.words.length : 0;
        const nm = edPipelineProject.sourceName || 'Pipeline Project';
        edPlanBannerMeta.textContent = nm + ' · ' + edPipelineProject.fps + 'fps · ' + cCount + ' cues · ' + wCount + ' words';
        edPlanBannerMeta.title = edPlanBannerMeta.textContent;
      }
    }
    if (edExportPlanRow) edExportPlanRow.classList.toggle('hidden', !active);
  }

  function edDurBarPct(durSec) {
    const d = Number(durSec) || 0;
    if (d <= 0) return 0;
    return Math.max(8, Math.min(100, Math.round((Math.log10(1 + d * 4) / Math.log10(1 + 6 * 4)) * 100)));
  }

  function edRenderLintPanel() {
    const res = edLastLintResult || { errors: 0, warnings: 0, items: [] };
    if (edInspLintBadge) {
      const total = res.errors + res.warnings;
      edInspLintBadge.classList.remove('hidden', 'is-clean', 'is-warn');
      if (res.errors > 0) {
        edInspLintBadge.textContent = String(res.errors);
      } else if (res.warnings > 0) {
        edInspLintBadge.textContent = String(res.warnings);
        edInspLintBadge.classList.add('is-warn');
      } else if (edPipelineProject) {
        edInspLintBadge.textContent = '✓';
        edInspLintBadge.classList.add('is-clean');
      } else {
        edInspLintBadge.classList.add('hidden');
      }
      if (total > 0 && res.errors === 0 && !edPipelineProject) edInspLintBadge.textContent = String(res.warnings);
    }
    if (edLintSummary) {
      const label = res.errors + ' error' + (res.errors === 1 ? '' : 's') + ' · ' + res.warnings + ' warning' + (res.warnings === 1 ? '' : 's');
      edLintSummary.innerHTML = '<span>' + esc(label) + '</span><span class="ed-insp-sub">6 rules</span>';
    }
    // Honest QA telemetry ring + 2x3 metric tiles (strictly live values or —)
    const telEl = document.getElementById('edQaTelemetry');
    const gaugesEl = document.getElementById('edQaBarGauges');
    const qaPill = document.getElementById('edQaStagePill');
    const tlSt = (window.SFX_TIMELINE && window.SFX_TIMELINE.getState) ? window.SFX_TIMELINE.getState() : null;
    const clipCount = (tlSt && Array.isArray(tlSt.clips)) ? tlSt.clips.length : 0;
    const hasPlan = !!edPipelineProject;
    const hasVideo = !!edSession;
    const failingRules = new Set((res.items || []).map(it => it.rule || '').filter(Boolean)).size;
    const passedRules = hasPlan ? Math.max(0, 6 - failingRules) : null;
    const durVal = hasVideo && VED ? VED.getEditedDuration(edSession.segments).toFixed(1) + 's' : '—';
    const lufsTxt = (document.getElementById('edLufsReadout') || {}).textContent || '';
    const lufsMatch = /LUFS:\s*(-?\d+(?:\.\d+)?)/.exec(lufsTxt);
    const tpMatch = /TP:\s*(-?\d+(?:\.\d+)?)/.exec(lufsTxt);
    const measLufs = lufsMatch ? Number(lufsMatch[1]) : null;
    const measTp = tpMatch ? Number(tpMatch[1]) : null;
    if (telEl) {
      const r = 21, circ = 2 * Math.PI * r;
      const frac = hasPlan ? (passedRules / 6) : 0;
      const dash = (circ * frac).toFixed(1);
      const ringCls = !hasPlan ? 'is-idle' : (res.errors > 0 ? 'is-err' : (res.warnings > 0 ? 'is-warn' : ''));
      const ringLbl = !hasPlan ? '—' : (passedRules + '/6');
      const headTitle = !hasPlan ? 'Awaiting plan.json' : (res.errors > 0 ? (res.errors + ' rule error' + (res.errors === 1 ? '' : 's')) : (res.warnings > 0 ? (res.warnings + ' warning' + (res.warnings === 1 ? '' : 's')) : 'All 6 rules pass'));
      const headSub = hasPlan ? 'Live pipeline gate check' : 'Drop plan.json or words.json to run all 6 checks';
      const tile = (lbl, val, cls) => '<div class="ed-qa-mtile"><span class="ed-qa-mlbl">' + lbl + '</span><span class="ed-qa-mval ' + (cls || '') + '">' + esc(val) + '</span></div>';
      telEl.innerHTML =
        '<div class="ed-qa-ring-head">' +
          '<svg class="ed-qa-ring" viewBox="0 0 54 54" aria-hidden="true">' +
            '<circle class="ed-qa-ring-track" cx="27" cy="27" r="' + r + '"/>' +
            '<circle class="ed-qa-ring-arc ' + ringCls + '" cx="27" cy="27" r="' + r + '" stroke-dasharray="' + dash + ' ' + circ.toFixed(1) + '"/>' +
            '<text class="ed-qa-ring-txt" x="27" y="27">' + esc(ringLbl) + '</text>' +
          '</svg>' +
          '<div style="min-width:0;display:flex;flex-direction:column;gap:2px;">' +
            '<span class="ed-insp-lbl">' + esc(headTitle) + '</span>' +
            '<span class="ed-insp-sub">' + esc(headSub) + '</span>' +
          '</div>' +
        '</div>' +
        '<div class="ed-qa-metrics">' +
          tile('Rules', hasPlan ? (passedRules + ' / 6') : '—', hasPlan ? (res.errors ? 'is-err' : (res.warnings ? 'is-warn' : 'is-pass')) : '') +
          tile('Errors', hasPlan ? String(res.errors) : '—', hasPlan ? (res.errors ? 'is-err' : 'is-pass') : '') +
          tile('Warnings', hasPlan ? String(res.warnings) : '—', hasPlan ? (res.warnings ? 'is-warn' : 'is-pass') : '') +
          tile('SFX Clips', String(clipCount), clipCount ? 'is-pass' : '') +
          tile('Duration', durVal, '') +
          tile('LUFS', measLufs != null ? measLufs.toFixed(1) : '—', measLufs != null ? (Math.abs(measLufs + 16) <= 1.5 ? 'is-pass' : 'is-warn') : '') +
        '</div>';
    }
    if (gaugesEl) {
      const lPct = measLufs != null ? Math.max(4, Math.min(100, Math.round(((measLufs + 36) / 36) * 100))) : 0;
      const tPct = measTp != null ? Math.max(4, Math.min(100, Math.round(((measTp + 18) / 18) * 100))) : 0;
      gaugesEl.innerHTML =
        '<div class="ed-qa-gauge"><span>LUFS</span><div class="ed-qa-gauge-track"><i class="' + (measLufs == null ? 'is-idle' : '') + '" style="width:' + (measLufs == null ? 55 : lPct) + '%;"></i></div><span>' + (measLufs == null ? 'Target -16' : measLufs.toFixed(1)) + '</span></div>' +
        '<div class="ed-qa-gauge"><span>Peak</span><div class="ed-qa-gauge-track"><i class="' + (measTp == null ? 'is-idle' : '') + '" style="width:' + (measTp == null ? 70 : tPct) + '%;"></i></div><span>' + (measTp == null ? 'Max -1.5' : measTp.toFixed(1)) + '</span></div>';
    }
    if (qaPill) {
      qaPill.classList.toggle('hidden', edPage !== 'qa');
      qaPill.classList.remove('is-warn', 'is-err', 'is-idle');
      if (hasPlan) {
        if (res.errors > 0) { qaPill.classList.add('is-err'); qaPill.textContent = 'QA · ' + res.errors + ' err'; }
        else if (res.warnings > 0) { qaPill.classList.add('is-warn'); qaPill.textContent = 'QA · ' + res.warnings + ' warn'; }
        else { qaPill.textContent = passedRules + '/6 PASS · -16.0 LUFS / -1.5 dBTP'; }
      } else {
        qaPill.classList.add('is-idle');
        qaPill.textContent = measLufs != null ? (measLufs.toFixed(1) + ' LUFS · ' + (measTp != null ? measTp.toFixed(1) + ' dBTP' : '—')) : 'QA Gate · Target -16.0 LUFS';
      }
    }
    if (!edInspLintList) return;
    if (!res.items.length) {
      edInspLintList.innerHTML = edPipelineProject
        ? '<span class="ed-insp-sub">All 6 pipeline rules pass for the active timeline cues.</span>'
        : '<span class="ed-insp-sub">Drop or browse a pipeline plan.json or words.json to inspect onset lock, real foley, loudness, and overlay rules.</span>';
      return;
    }
    edInspLintList.innerHTML = res.items.map((it) =>
      '<button type="button" class="ed-lint-item ' + (it.severity === 'error' ? 'is-error' : 'is-warn') + '" data-lint-t="' + esc(String(it.t || 0)) + '" data-lint-clip="' + esc(String(it.clipIndex != null ? it.clipIndex : -1)) + '">' +
      '<div class="ed-lint-item-top"><span class="ed-lint-rule">' + esc(it.rule) + '</span><span>' + Number(it.t || 0).toFixed(2) + 's</span></div>' +
      '<span class="ed-lint-msg">' + esc(it.message) + '</span>' +
      (it.fixHint ? '<span class="ed-lint-fix">' + esc(it.fixHint) + '</span>' : '') +
      '</button>'
    ).join('');
  }

  function edScheduleLint(immediate) {
    if (!PB) return;
    const run = () => {
      edLintTimer = 0;
      const tlState = (window.SFX_TIMELINE && window.SFX_TIMELINE.getState) ? window.SFX_TIMELINE.getState() : { clips: [] };
      const proj = edPipelineProject || { groups: [], inserts: [], clips: tlState.clips || [] };
      edLastLintResult = PB.lintPipelinePlan(proj, tlState, CATALOG);
      edRenderLintPanel();
      if (edPipelineProject && window.SFX_TIMELINE && window.SFX_TIMELINE.setWordRulerData) {
        window.SFX_TIMELINE.setWordRulerData({
          words: edPipelineProject.words || [],
          groups: edPipelineProject.groups || [],
          lintMarkers: edLastLintResult.items,
          emphasisInk: edPipelineProject.emphasisInk || '#58CC02'
        });
      }
    };
    if (edLintTimer) { clearTimeout(edLintTimer); edLintTimer = 0; }
    if (immediate) run();
    else edLintTimer = setTimeout(run, 120);
  }

  function edActivatePipelineProject(opts) {
    if (!PB || (!edPipelineRawPlan && !edPipelineRawWords)) return;
    const loadClips = !(opts && opts.skipClips);
    edPipelineProject = PB.importProject({
      plan: edPipelineRawPlan,
      words: edPipelineRawWords,
      catalog: CATALOG
    });
    if (edSession && !edSession._restoredSegments && edPipelineProject.fps > 0) {
      edSession.source.fps = edPipelineProject.fps;
    }
    if (window.SFX_TIMELINE && window.SFX_TIMELINE.setPipelineMode) {
      window.SFX_TIMELINE.setPipelineMode(true, { tracks: PB.PIPELINE_TRACKS });
    }
    if (loadClips && edPipelineRawPlan && window.SFX_TIMELINE && window.SFX_TIMELINE.loadPipelineClips) {
      window.SFX_TIMELINE.loadPipelineClips(edPipelineProject.clips, edPipelineProject.durationSec, edPipelineProject.fps);
    }
    if (!edUiPrefs.userToggledSfx && typeof edSetUiState === 'function') {
      edSetUiState({ sfxOpen: false }, { silentPersist: true });
    }
    edApplyPipelineOverlayUi();
    edScheduleLint(true);
    edRenderVideoTrack();
    edRenderLiveOverlays(edCurrentTime);
    edRenderInspector();
    if (edExportOpen) edRefreshExportMeta();
  }

  function edBasename(p) {
    const parts = String(p || '').split(/[\\/]/);
    return (parts[parts.length - 1] || '').trim().toLowerCase();
  }
  function edIsSourceMatch(targetMeta) {
    if (!targetMeta || !targetMeta.source || !edSession || !edSession.source) return false;
    return edBasename(targetMeta.source) === edBasename(edSession.source.name);
  }
  function edNormalizeAgentKeyframes(rawKfs) {
    if (!Array.isArray(rawKfs) || !rawKfs.length) return [];
    const nonZero = [];
    for (const k of rawKfs) {
      if (!k) continue;
      if (Number.isFinite(Number(k.panX)) && Math.abs(Number(k.panX)) > 1e-6) nonZero.push(Math.abs(Number(k.panX)));
      if (Number.isFinite(Number(k.panY)) && Math.abs(Number(k.panY)) > 1e-6) nonZero.push(Math.abs(Number(k.panY)));
    }
    const looksNormalized = nonZero.length > 0 && nonZero.every(v => v <= 0.6);
    return rawKfs
      .filter(k => k && Number.isFinite(Number(k.t)))
      .map(k => ({
        t: Math.max(0, Math.round(Number(k.t) * 1000) / 1000),
        angle: k.angle ? String(k.angle) : 'A',
        curve: k.curve ? String(k.curve) : 'T1',
        scale: Number.isFinite(Number(k.scale)) ? Number(k.scale) : 1,
        panX: (Number.isFinite(Number(k.panX)) ? Number(k.panX) : 0) * (looksNormalized ? 100 : 1),
        panY: (Number.isFinite(Number(k.panY)) ? Number(k.panY) : 0) * (looksNormalized ? 100 : 1),
        rotateDeg: Number.isFinite(Number(k.rotateDeg != null ? k.rotateDeg : k.rot)) ? Number(k.rotateDeg != null ? k.rotateDeg : k.rot) : 0
      }))
      .sort((a, b) => a.t - b.t);
  }
  function edMountTransportInTimeline() {
    const tlRoot = document.getElementById('sfxTimeline');
    const trEl = document.querySelector('#editorScreen .ed-transport');
    if (!tlRoot || !trEl) return;
    const center = tlRoot.querySelector('.tl-header-center');
    if (!center) return;
    if (trEl.parentNode !== center) center.appendChild(trEl);
    trEl.classList.add('is-docked-tl');
  }
  function edMountAgentSourceBanner() {
    if (!edAgentSourceBanner) return;
    const crewPane = document.getElementById('swTabCrew');
    const swPanel = document.querySelector('#editorScreen .sw-panel');
    const target = crewPane || swPanel;
    if (!target || edAgentSourceBanner.parentNode === target) return;
    target.insertBefore(edAgentSourceBanner, target.firstChild);
  }
  function edRenderAgentSourceBanner() {
    if (!edAgentSourceBanner) return;
    edMountAgentSourceBanner();
    const srcMeta = edBoundSource || (edPendingSyncPlan && edPendingSyncPlan.source ? { source: edPendingSyncPlan.source } : null);
    if (!srcMeta && !edPendingSyncPlan) {
      edAgentSourceBanner.classList.add('hidden');
      edSyncSwarmHeaderBadge(edLastSwarmInfo);
      return;
    }
    edAgentSourceBanner.classList.remove('hidden');
    const matched = srcMeta ? edIsSourceMatch(srcMeta) : false;
    edAgentSourceBanner.classList.toggle('is-matched', matched);
    const parts = [];
    if (srcMeta && srcMeta.source) parts.push('Agent editing: ' + srcMeta.source);
    if (srcMeta && srcMeta.width && srcMeta.height) parts.push(srcMeta.width + '×' + srcMeta.height);
    if (srcMeta && Number(srcMeta.duration) > 0) parts.push(Number(srcMeta.duration).toFixed(1) + 's');
    if (edPendingSyncPlan) {
      const nc = Array.isArray(edPendingSyncPlan.cuts) ? edPendingSyncPlan.cuts.length : 0;
      const ng = Array.isArray(edPendingSyncPlan.groups) ? edPendingSyncPlan.groups.length : 0;
      const nq = Array.isArray(edPendingSyncPlan.cues) ? edPendingSyncPlan.cues.length : 0;
      parts.push('Plan ready (' + nc + ' cuts · ' + ng + ' beats · ' + nq + ' SFX)');
    }
    if (edAgentSourceMeta) edAgentSourceMeta.textContent = parts.join(' · ') || 'Agent sync ready';
    if (edAgentSourceBadge) edAgentSourceBadge.classList.toggle('hidden', !matched);
    if (edAgentSelectFileBtn) edAgentSelectFileBtn.classList.toggle('hidden', matched);
    if (edAgentApplyPlanBtn) edAgentApplyPlanBtn.classList.toggle('hidden', !edPendingSyncPlan);
    edSyncSwarmHeaderBadge(edLastSwarmInfo);
  }
  function edApplySyncPlan(plan, opts) {
    if (!plan || typeof plan !== 'object') return false;
    if (edSession && edSession.qaApproved) {
      toast('Project is QA-locked — unlock to apply synced plan.', 2000);
      return false;
    }
    if (window.SFX_SWARM && typeof window.SFX_SWARM.getLocks === 'function' && window.SFX_SWARM.getLocks().size > 0) {
      toast('Human override lock active — unlock clips before applying synced plan.', 2200);
      return false;
    }
    const autoApply = !!(opts && opts.autoApply);
    if (plan.source && !edBoundSource) edBoundSource = { source: String(plan.source) };
    const realDur = (edVideo && Number.isFinite(edVideo.duration) && edVideo.duration > 0.1) ? edVideo.duration : 0;
    const canHydrateNow = !!edSession && realDur > 0.1;
    if (!autoApply || !canHydrateNow) {
      edPendingSyncPlan = plan;
      edRenderAgentSourceBanner();
      if (autoApply && !canHydrateNow) toast('Plan buffered — select the local video to apply cuts.', 2200);
      return false;
    }
    if (VED && VED.pushHistory) VED.pushHistory(edSession);
    edRecordUndo('video');
    if (Array.isArray(plan.cuts) && plan.cuts.length) {
      const segs = [];
      for (let i = 0; i < plan.cuts.length; i++) {
        const c = plan.cuts[i];
        const s0 = Math.max(0, Math.min(realDur - 0.08, Number(c && c.start) || 0));
        const s1 = Math.max(s0 + 0.08, Math.min(realDur, Number(c && c.end) || realDur));
        segs.push({ id: 'seg-' + (i + 1), srcStart: Math.round(s0 * 1000) / 1000, srcEnd: Math.round(s1 * 1000) / 1000, muted: false, label: 'Cut ' + (i + 1) });
      }
      if (segs.length) {
        edSession.segments = segs;
        edSession._restoredSegments = true;
        edActiveSegIdx = 0;
        edCurrentTime = 0;
      }
    }
    if (Array.isArray(plan.videoKeyframes) && plan.videoKeyframes.length) {
      edSession.videoKeyframes = edNormalizeAgentKeyframes(plan.videoKeyframes);
      edSession.videoTransform = Object.assign({}, edSession.videoKeyframes[0]);
    }
    if (plan.colorGrade && typeof plan.colorGrade === 'object') {
      const base = VED && VED.normalizeGrade ? VED.normalizeGrade(edSession.videoGrade) : Object.assign({}, ED_GRADE_LUTS.clean);
      const preset = plan.colorGrade.preset || plan.colorGrade.lut;
      const mapped = Object.assign({}, base, (preset && ED_GRADE_LUTS[preset]) ? ED_GRADE_LUTS[preset] : {}, plan.colorGrade);
      if (plan.colorGrade.grainStd != null && plan.colorGrade.grain == null) {
        mapped.grain = Math.max(0, Math.min(1, Number(plan.colorGrade.grainStd) / 8));
      }
      edSession.videoGrade = VED && VED.normalizeGrade ? VED.normalizeGrade(mapped) : mapped;
    }
    if (Number.isFinite(Number(plan.caption_band_y))) {
      edSession.captionBandY = Math.max(0.06, Math.min(0.92, Number(plan.caption_band_y)));
    }
    if (Array.isArray(plan.scenes) && SE) {
      edSession.scenes = SE.normalizeScenes(plan.scenes);
    }
    edPipelineRawPlan = plan;
    edPendingSyncPlan = null;
    edActivatePipelineProject({ skipClips: false });
    edApplyVideoVisuals();
    edSyncTimeline();
    edRenderVideoTrack();
    edRenderLiveOverlays(edCurrentTime);
    edSaveCurrentProject();
    edRenderAgentSourceBanner();
    toast('Synced edit plan applied (' + (edSession.segments ? edSession.segments.length : 1) + ' cuts)', 2000);
    return true;
  }
  function edApplyPendingSyncPlan() {
    if (!edPendingSyncPlan || !edSession || !edVideo || !(edVideo.duration > 0.1)) return;
    if (edBoundSource && edBoundSource.source && !edIsSourceMatch(edBoundSource)) {
      edRenderAgentSourceBanner();
      return;
    }
    const swAuto = window.SFX_SWARM && window.SFX_SWARM.getState && window.SFX_SWARM.getState().applyOps;
    if (swAuto) edApplySyncPlan(edPendingSyncPlan, { autoApply: true });
    else edRenderAgentSourceBanner();
  }

  let edPipelineSuspended = false;
  let edPipelineStashedClips = null;
  let edPipelineStashedDur = 0;
  let edPipelineStashedFps = 30;
  let edActiveStudioDeck = null;
  let edStudioDeckReturn = null;
  let edDeckClosing = false;
  function edUnmountUnifiedTracks() {
    if (edUniHeadersEl) edUniHeadersEl.classList.add('hidden');
    if (edUniLanesEl) edUniLanesEl.classList.add('hidden');
    const dp = document.getElementById('edDockPresetBar');
    if (dp) dp.classList.add('hidden');
  }
  function edSuspendPipelineChrome() {
    if (typeof edRigAnimRaf !== 'undefined' && edRigAnimRaf) { cancelAnimationFrame(edRigAnimRaf); edRigAnimRaf = 0; }
    if (typeof edActiveStudioDeck !== 'undefined' && edActiveStudioDeck) edCloseStudioDeck();
    edUnmountUnifiedTracks();
    if (window.SFX_SWARM && window.SFX_SWARM.setVisible) window.SFX_SWARM.setVisible(false);
    if (!edPipelineProject || edPipelineSuspended) return;
    edPipelineSuspended = true;
    const tl = window.SFX_TIMELINE && window.SFX_TIMELINE.getState ? window.SFX_TIMELINE.getState() : null;
    if (tl) {
      edPipelineStashedClips = tl.clips.slice();
      edPipelineStashedDur = tl.stageDuration || edPipelineProject.durationSec;
      edPipelineStashedFps = tl.stageFps || edPipelineProject.fps;
    }
    if (window.SFX_TIMELINE && window.SFX_TIMELINE.setWordRulerData) {
      window.SFX_TIMELINE.setWordRulerData({ words: [], groups: [], lintMarkers: [] });
    }
    if (window.SFX_TIMELINE && window.SFX_TIMELINE.setPipelineMode) {
      window.SFX_TIMELINE.setPipelineMode(false);
    }
  }
  function edResumePipelineChrome() {
    if (!edPipelineProject || !edPipelineSuspended) return;
    edPipelineSuspended = false;
    if (PB && window.SFX_TIMELINE && window.SFX_TIMELINE.setPipelineMode) {
      window.SFX_TIMELINE.setPipelineMode(true, { tracks: PB.PIPELINE_TRACKS });
    }
    if (window.SFX_TIMELINE && window.SFX_TIMELINE.loadPipelineClips && Array.isArray(edPipelineStashedClips)) {
      window.SFX_TIMELINE.loadPipelineClips(edPipelineStashedClips, edPipelineStashedDur, edPipelineStashedFps);
    }
    edApplyPipelineOverlayUi();
    edScheduleLint(true);
  }

  function edClearPipelineProject() {
    edPipelineProject = null;
    edPipelineRawPlan = null;
    edPipelineRawWords = null;
    edPipelineSuspended = false;
    edPipelineStashedClips = null;
    edLastLintResult = { errors: 0, warnings: 0, items: [] };
    edApplyPipelineOverlayUi();
    if (window.SFX_TIMELINE && window.SFX_TIMELINE.setWordRulerData) {
      window.SFX_TIMELINE.setWordRulerData({ words: [], groups: [], lintMarkers: [] });
    }
    if (window.SFX_TIMELINE && window.SFX_TIMELINE.setPipelineMode) {
      window.SFX_TIMELINE.setPipelineMode(false);
    }
    if (edSession && Array.isArray(edSession.captionLayers)) {
      edSession.captionLayers = edSession.captionLayers.filter(l => !(l && l.kind === 'inserts'));
      if (!edSession.captionLayers.length) edSession.captionLayers = [{ id: 'T1', label: 'Captions', kind: 'captions', hidden: false }];
    }
    if (typeof edRenderVideoTrack === 'function') edRenderVideoTrack();
    edSyncTimeline();
    edRenderLintPanel();
    edRenderInspector();
    toast('Cleared pipeline plan.', 1500);
  }

  function edApplyAudioProps() {
    if (!edVideo || !edSession) return;
    const seg = edSession.segments[edActiveSegIdx];
    const muted = !!edSession.videoMuted || (seg && !!seg.muted) || edSession.videoVolume <= 0.001;
    edVideo.muted = muted;
    edVideo.volume = Math.max(0, Math.min(1, edSession.videoVolume));
    if (edMuteBtn) { edMuteBtn.setAttribute('aria-pressed', String(!!edSession.videoMuted)); edMuteBtn.textContent = edSession.videoMuted ? 'Muted' : 'Audio'; }
    const pct = Math.round(edSession.videoVolume * 100);
    if (edVolSlider) edVolSlider.value = String(pct);
    if (edInspVidVol) edInspVidVol.value = String(pct);
    if (edInspVidVolVal) edInspVidVolVal.textContent = pct + '%';
    if (edInspVidMuteBtn) { edInspVidMuteBtn.setAttribute('aria-pressed', String(!!edSession.videoMuted)); edInspVidMuteBtn.textContent = edSession.videoMuted ? 'Muted' : 'Active'; }
  }

  function edRenderVoiceFxGrid() {
    if (!edVfxGrid) return;
    const tl = window.SFX_TIMELINE && window.SFX_TIMELINE.getState ? window.SFX_TIMELINE.getState() : null;
    const selClip = (tl && tl.selectedClipIndex >= 0) ? tl.clips[tl.selectedClipIndex] : null;
    const activeFx = selClip ? (selClip.voiceFx || 'none') : ((edSession && edSession.videoVoiceFx) || 'none');
    if (edVfxTargetName) edVfxTargetName.textContent = selClip ? (selClip.name + ' (' + (selClip.layerType === 'music' ? 'Music' : 'SFX') + ')') : 'Video Voice Track';
    if (edVfxResetBtn) edVfxResetBtn.classList.toggle('hidden', activeFx === 'none');
    edVfxGrid.innerHTML = ED_VFX_META.map(p =>
      '<button type="button" class="ed-vfx-tile' + (activeFx === p.id ? ' is-active' : '') + '" role="radio" aria-checked="' + String(activeFx === p.id) + '" data-vfx-pick="' + esc(p.id) + '" style="--vfx-accent:' + p.accent + ';--vfx-lip:' + p.lip + ';--vfx-tint:' + p.tint + ';">' +
      '<span class="ed-vfx-ico" aria-hidden="true">' + p.svg + '</span>' +
      '<span class="ed-vfx-lbl">' + esc(p.label) + '</span></button>'
    ).join('');
  }

  function edRenderInspector() {
    const tl = window.SFX_TIMELINE && window.SFX_TIMELINE.getState ? window.SFX_TIMELINE.getState() : null;
    const idx = tl ? tl.selectedClipIndex : -1;
    const clip = (tl && idx >= 0 && tl.clips[idx]) ? tl.clips[idx] : null;
    const trackColors = edPipelineProject ? ['#38BDF8', '#58CC02', '#FF9600', '#CE82FF'] : ['#58CC02', '#1CB0F6', '#CE82FF'];

    if (edInspContext) {
      edInspContext.textContent = edPage === 'rig'
        ? ('Angle ' + edRigAngle + ' · ' + edRigCurve)
        : (edInspTab === 'lint' ? 'QA Lint' : (clip ? (clip.layerType === 'music' ? 'Music Clip' : 'SFX Clip') : (edPipelineProject ? 'Pipeline Plan' : 'Video Audio')));
    }

    if (edInspTab === 'lint') {
      if (edInspSfxBody) edInspSfxBody.classList.add('hidden');
      if (edInspVideoBody) edInspVideoBody.classList.add('hidden');
      if (edInspVoiceFxBody) edInspVoiceFxBody.classList.add('hidden');
      if (edInspLintBody) edInspLintBody.classList.remove('hidden');
      edRenderLintPanel();
      return;
    }

    if (edInspLintBody) edInspLintBody.classList.add('hidden');
    if (edInspTab === 'voicefx') {
      if (edInspSfxBody) edInspSfxBody.classList.add('hidden');
      if (edInspVideoBody) edInspVideoBody.classList.add('hidden');
      if (edInspVoiceFxBody) edInspVoiceFxBody.classList.remove('hidden');
      edRenderVoiceFxGrid();
      return;
    }

    if (edInspVoiceFxBody) edInspVoiceFxBody.classList.add('hidden');
    if (clip) {
      const rigCardEl = document.getElementById('edRigCard');
      if (rigCardEl && edPage === 'rig') rigCardEl.classList.add('hidden');
      if (edInspSfxBody) edInspSfxBody.classList.remove('hidden');
      if (edInspVideoBody) edInspVideoBody.classList.add('hidden');
      if (edInspDot) edInspDot.style.background = trackColors[clip.track || 0] || '#58CC02';
      if (edInspName) { edInspName.textContent = clip.name || 'SFX'; edInspName.title = clip.name || ''; }
      if (edInspMeta) edInspMeta.textContent = (Number(clip.duration) || 0).toFixed(2) + 's @ ' + (Number(clip.startTime) || 0).toFixed(2) + 's' + (clip.voiceFx && clip.voiceFx !== 'none' ? ' · FX: ' + clip.voiceFx : '');
      const gDb = typeof clip.gainDb === 'number' ? clip.gainDb : 0;
      if (edInspGain) edInspGain.value = String(gDb);
      if (edInspGainVal) edInspGainVal.textContent = (gDb > 0 ? '+' : '') + gDb.toFixed(1) + ' dB';
      if (typeof edUpdateGainMeter === 'function') edUpdateGainMeter(gDb);
      if (typeof edSyncAllDials === 'function') edSyncAllDials();
      const fIn = Number(clip.fadeInMs) || 0, fOut = Number(clip.fadeOutMs) || 0;
      if (edInspFadeIn) edInspFadeIn.value = String(fIn);
      if (edInspFadeInVal) edInspFadeInVal.textContent = fIn + ' ms';
      if (edInspFadeOut) edInspFadeOut.value = String(fOut);
      if (edInspFadeOutVal) edInspFadeOutVal.textContent = fOut + ' ms';
      if (edInspMuteBtn) { edInspMuteBtn.setAttribute('aria-pressed', String(!!clip.muted)); edInspMuteBtn.textContent = clip.muted ? 'Muted' : 'Active'; }
      if (edInspKfList) {
        const kfs = Array.isArray(clip.keyframes) ? clip.keyframes : [];
        edInspKfList.innerHTML = kfs.length
          ? kfs.map((k, ki) => '<div class="ed-kf-item"><span>' + (Number(clip.startTime) + k.t).toFixed(2) + 's · ' + (k.gainDb > 0 ? '+' : '') + Number(k.gainDb).toFixed(1) + ' dB</span><button type="button" class="ed-kf-del" data-kf-del="' + ki + '" title="Remove">×</button></div>').join('')
          : '<span class="ed-insp-sub">Move playhead over clip &amp; click + Keyframe.</span>';
      }
      return;
    }

    if (edInspSfxBody) edInspSfxBody.classList.add('hidden');
    if (edInspVideoBody) edInspVideoBody.classList.remove('hidden');
    const rigCardEl2 = document.getElementById('edRigCard');
    if (rigCardEl2) rigCardEl2.classList.toggle('hidden', edPage !== 'rig');
    if (!edSession || !VED) {
      if (edInspVidName) edInspVidName.textContent = 'No video loaded';
      if (edInspSegRange) edInspSegRange.textContent = '00:00.00 → 00:00.00';
      return;
    }
    if (edInspVidName) edInspVidName.textContent = edSession.source.name;
    if (edInspVidSub) edInspVidSub.textContent = edSession.source.width + '×' + edSession.source.height + ' · ' + edSession.source.fps + 'fps' + (edSession.videoVoiceFx && edSession.videoVoiceFx !== 'none' ? ' · FX: ' + edSession.videoVoiceFx : '');
    const seg = edSession.segments[edSession.selectedSegmentIndex] || edSession.segments[0];
    if (seg) {
      if (edInspSegLabel) edInspSegLabel.textContent = seg.label + ' (' + (seg.srcEnd - seg.srcStart).toFixed(2) + 's)';
      if (edInspSegRange) edInspSegRange.textContent = VED.formatTimecode(seg.srcStart) + ' → ' + VED.formatTimecode(seg.srcEnd);
      if (edInspSegMuteBtn) { edInspSegMuteBtn.setAttribute('aria-pressed', String(!!seg.muted)); edInspSegMuteBtn.textContent = seg.muted ? 'Muted' : 'Audio On'; }
    }
    if (edSegChips) {
      if (edSession.segments.length > 1) {
        edSegChips.classList.remove('hidden');
        edSegChips.innerHTML = edSession.segments.map((s, si) =>
          '<button type="button" class="ed-seg-chip' + (si === edSession.selectedSegmentIndex ? ' is-active' : '') + '" data-ed-seg="' + si + '">' +
          esc(s.label) + ' · ' + (s.srcEnd - s.srcStart).toFixed(1) + 's</button>'
        ).join('');
      } else {
        edSegChips.classList.add('hidden');
        edSegChips.innerHTML = '';
      }
    }
    if (edDelSegBtn) edDelSegBtn.disabled = edSession.segments.length <= 1;
    edApplyAudioProps();
  }

  let edDbFillLEl = null, edDbFillREl = null, edDbValEl = null, edDeckMeterLEl = null, edDeckMeterREl = null, edDeckDbValEl = null, edLastDbText = '−∞';
  function edEnsureDbMeterEls() {
    if (!edDbFillLEl) edDbFillLEl = document.getElementById('edDbFillL');
    if (!edDbFillREl) edDbFillREl = document.getElementById('edDbFillR');
    if (!edDbValEl) edDbValEl = document.getElementById('edDbVal');
    if (!edDeckMeterLEl) edDeckMeterLEl = document.getElementById('edDeckMeterL');
    if (!edDeckMeterREl) edDeckMeterREl = document.getElementById('edDeckMeterR');
    if (!edDeckDbValEl) edDeckDbValEl = document.getElementById('edDeckDbVal');
  }
  function edResetDbMeter() {
    edEnsureDbMeterEls();
    if (edDbFillLEl) edDbFillLEl.style.width = '0%';
    if (edDbFillREl) edDbFillREl.style.width = '0%';
    if (edDeckMeterLEl) edDeckMeterLEl.style.setProperty('--lvl', '0%');
    if (edDeckMeterREl) edDeckMeterREl.style.setProperty('--lvl', '0%');
    if (edLastDbText !== '−∞') {
      edLastDbText = '−∞';
      if (edDbValEl) edDbValEl.textContent = '−∞';
      if (edDeckDbValEl) edDeckDbValEl.textContent = '−∞';
    }
  }

  function edUpdateDbMeter() {
    edEnsureDbMeterEls();
    if (!edDbFillLEl && !edDeckMeterLEl) return;
    if (!edPlaying || !edVideo || edVideo.seeking || edVideo.muted || (edSession && edSession.videoMuted)) { edResetDbMeter(); return; }
    const g = edVideoAudioGraphMap.get(edVideo);
    if (!g || !g.analyserL || !g.analyserR || g.ctx.state !== 'running') { edResetDbMeter(); return; }
    const calcRmsAndPeak = (an, buf) => {
      if (typeof an.getFloatTimeDomainData === 'function' && buf instanceof Float32Array) {
        an.getFloatTimeDomainData(buf);
        let sum = 0, pk = 0;
        for (let i = 0; i < buf.length; i++) { const v = buf[i]; sum += v * v; const av = Math.abs(v); if (av > pk) pk = av; }
        return { rms: Math.sqrt(sum / Math.max(1, buf.length)), pk };
      }
      return { rms: 0, pk: 0 };
    };
    const l = calcRmsAndPeak(g.analyserL, g.meterBufL);
    const r = calcRmsAndPeak(g.analyserR, g.meterBufR);
    const dbL = l.rms > 1e-4 ? 20 * Math.log10(l.rms) : -60;
    const dbR = r.rms > 1e-4 ? 20 * Math.log10(r.rms) : -60;
    const peakDb = Math.max(dbL, dbR);
    const clip = l.pk >= 0.99 || r.pk >= 0.99;
    const pct = (db) => Math.max(0, Math.min(100, ((db + 48) / 48) * 100));
    const pL = pct(dbL).toFixed(1) + '%', pR = pct(dbR).toFixed(1) + '%';
    if (edDbFillLEl) edDbFillLEl.style.width = pL;
    if (edDbFillREl) edDbFillREl.style.width = pR;
    if (edDeckMeterLEl) edDeckMeterLEl.style.setProperty('--lvl', pL);
    if (edDeckMeterREl) edDeckMeterREl.style.setProperty('--lvl', pR);
    const nextLbl = clip ? 'CLIP' : (peakDb <= -47 ? '−∞' : (peakDb >= 0 ? '0dB' : Math.round(peakDb) + ''));
    if (nextLbl !== edLastDbText) {
      edLastDbText = nextLbl;
      if (edDbValEl) edDbValEl.textContent = nextLbl;
      if (edDeckDbValEl) edDeckDbValEl.textContent = nextLbl;
    }
  }

  function edUpdateSwarmPlayhead(curStr) {
    const el = document.getElementById('swAgentSees');
    if (!el) return;
    const segLabel = (edSession && Array.isArray(edSession.segments) && edSession.segments.length > 1) ? (' · S' + (edActiveSegIdx + 1)) : '';
    const next = 'Agent sees: ' + (curStr || '00:00.00') + segLabel;
    if (el.textContent !== next) el.textContent = next;
  }

  function edRenderTransport() {
    if (!VED) return;
    const total = edSession ? VED.getEditedDuration(edSession.segments) : 0;
    const curStr = VED.formatTimecode(edCurrentTime);
    if (edTimecode) edTimecode.innerHTML = esc(curStr) + ' <span class="ed-tc-dim">/ ' + esc(VED.formatTimecode(total)) + '</span>';
    edUpdateSwarmPlayhead(curStr);
    if (!edPlaying) edResetDbMeter();
    if (edPlayBtn) {
      const want = edPlaying ? 'pause' : 'play';
      if (edPlayBtn.dataset.iconState !== want) {
        edPlayBtn.dataset.iconState = want;
        edPlayBtn.innerHTML = edPlaying
          ? '<svg viewBox="0 0 16 16" width="12" height="12" fill="currentColor" aria-hidden="true"><rect x="3.5" y="2.5" width="3" height="11" rx="0.8"/><rect x="9.5" y="2.5" width="3" height="11" rx="0.8"/></svg>'
          : '<svg viewBox="0 0 16 16" width="12" height="12" fill="currentColor" aria-hidden="true"><polygon points="4.5,2.5 13.5,8 4.5,13.5"/></svg>';
      }
      edPlayBtn.setAttribute('aria-label', edPlaying ? 'Pause' : 'Play');
    }
    const hasSess = !!edSession;
    if (edSetInBtn) edSetInBtn.disabled = !hasSess;
    if (edSetOutBtn) edSetOutBtn.disabled = !hasSess;
    if (edSplitBtn) edSplitBtn.disabled = !hasSess;
    if (edDelSegBtn) edDelSegBtn.disabled = !hasSess || edSession.segments.length <= 1;
    if (edResetBtn) edResetBtn.disabled = !hasSess;
    if (edExportBtn && !edExportAbort) edExportBtn.disabled = !hasSess;
  }

  function edClearFreezeFrame() {
    if (!edFreezeActive) return;
    edFreezeActive = false;
    const fc = document.getElementById('edFreezeCanvas');
    const fb = document.getElementById('edFreezeBadge');
    const btn = document.getElementById('edFreezeBtn');
    if (fc) fc.classList.add('hidden');
    if (fb) fb.classList.add('hidden');
    if (btn) { btn.setAttribute('aria-pressed', 'false'); btn.classList.remove('is-active'); }
  }

  function edSeek(timelineSec, opts) {
    if (!edSession || !VED || !edVideo) return;
    edClearFreezeFrame();
    const total = VED.getEditedDuration(edSession.segments);
    const clamped = Math.max(0, Math.min(total, Number(timelineSec) || 0));
    const hit = VED.timelineToSource(edSession.segments, clamped);
    if (!hit) return;
    edCurrentTime = clamped;
    edActiveSegIdx = hit.segmentIndex;
    edSession.selectedSegmentIndex = hit.segmentIndex;
    if (edVideo.readyState >= 1) { try { edVideo.currentTime = hit.sourceTime; } catch (e) {} }
    edApplyAudioProps();
    edApplyVideoVisuals();
    edRenderVideoTrack();
    edRenderLiveOverlays(edCurrentTime);
    edRenderTransport();
    edRenderInspector();
    if (!(opts && opts.fromTimeline) && window.SFX_TIMELINE && window.SFX_TIMELINE.seek) {
      window.SFX_TIMELINE.seek(clamped, { fromVideo: true });
    }
  }

  function edStopMusicPreview() {
    if (edMusicPreviewAudio && !edMusicPreviewAudio.paused) { try { edMusicPreviewAudio.pause(); } catch (e) {} }
    edPlayingPreviewMusicId = null;
    if (edMusicPreviewBar) edMusicPreviewBar.classList.add('hidden');
  }

  function stopEditorPlayback() {
    if (window.SFX_SWARM && window.SFX_SWARM.setVisible) window.SFX_SWARM.setVisible(false);
    if (edExportAbort) { try { edExportAbort.abort(); } catch (_) {} }
    edPause({ fromTimeline: false });
    edStopMusicPreview();
    if (edPlayingPreviewSound) {
      edPlayingPreviewSound = null;
      try { stopAudio(); } catch (_) {}
    }
    const g = edVideo && edVideoAudioGraphMap.get(edVideo);
    if (g && g.ctx && g.ctx.state === 'running') { try { g.ctx.suspend(); } catch (_) {} }
    if (document.fullscreenElement) { try { document.exitFullscreen(); } catch (_) {} }
    edCloseExportPop();
    edSetVideosMenuOpen(false);
  }

  function edPause(opts) {
    edPlaying = false;
    if (edRafId) { cancelAnimationFrame(edRafId); edRafId = 0; }
    if (edVideo) {
      if (!edVideo.paused) { try { edVideo.pause(); } catch (e) {} }
      if (edSession) { try { edVideo.playbackRate = Math.max(0.5, Math.min(2, Number(edSession.playbackRate) || 1)); } catch (_) {} }
    }
    edLastCompKey = '';
    edRenderTransport();
    if (!(opts && opts.fromTimeline) && window.SFX_TIMELINE && window.SFX_TIMELINE.pause) {
      window.SFX_TIMELINE.pause({ fromVideo: true });
    }
  }

  function edRenderTimecodeOnly() {
    if (!edTimecode || !edSession || !VED) return;
    const total = VED.getEditedDuration(edSession.segments);
    const curStr = VED.formatTimecode(edCurrentTime);
    const totStr = VED.formatTimecode(total);
    const key = curStr + '/' + totStr;
    if (key === edLastTimecodeText) return;
    edLastTimecodeText = key;
    edTimecode.innerHTML = curStr + ' <span>/ ' + totStr + '</span>';
    edUpdateSwarmPlayhead(curStr);
  }

  function edTick() {
    if (!edPlaying || !edSession || !VED || !edVideo) return;
    const ranges = VED.getSegmentTimelineRanges(edSession.segments);
    const r = ranges[edActiveSegIdx];
    if (!r) { edPause(); return; }
    if (!edVideo.seeking) {
      const vt = edVideo.currentTime;
      if (vt >= r.segment.srcEnd - 0.02 || edVideo.ended) {
        const nextIdx = edActiveSegIdx + 1;
        if (nextIdx < ranges.length) {
          edActiveSegIdx = nextIdx; edSession.selectedSegmentIndex = nextIdx;
          edCurrentTime = ranges[nextIdx].timelineStart;
          edApplyAudioProps();
          try { edVideo.currentTime = ranges[nextIdx].segment.srcStart; } catch (e) {}
          edUpdateSwarmPlayhead(VED.formatTimecode(edCurrentTime));
          edRenderInspector();
        } else {
          edCurrentTime = ranges[ranges.length - 1].timelineEnd;
          edRenderTransport(); edPause(); return;
        }
      } else {
        edCurrentTime = r.timelineStart + Math.max(0, Math.min(r.duration, vt - r.segment.srcStart));
        if (CC && edSession.speedCurve && edSession.speedCurve !== 'normal') {
          const normT = r.duration > 0.05 ? Math.max(0, Math.min(1, (vt - r.segment.srcStart) / r.duration)) : 0;
          const ramp = CC.evalSpeedCurve(normT, edSession.speedCurve);
          try { edVideo.playbackRate = Math.max(0.25, Math.min(4, (edSession.playbackRate || 1) * ramp)); } catch (_) {}
        }
        edRenderTimecodeOnly();
        edUpdateDbMeter();
        edRenderGradeFrame(false);
        edApplyCompositingAndTransition();
        edRenderLiveOverlays(edCurrentTime);
        edRenderVideoTrack({ scrollOnly: true, playheadTime: edCurrentTime });
      }
    }
    edRafId = requestAnimationFrame(edTick);
  }

  function edPlay(opts) {
    if (!edSession || !VED || !edVideo) return;
    edClearFreezeFrame();
    edStopMusicPreview();
    const total = VED.getEditedDuration(edSession.segments);
    if (edCurrentTime >= total - 0.04) edSeek(0, { fromTimeline: true });
    const hit = VED.timelineToSource(edSession.segments, edCurrentTime);
    if (!hit) return;
    edActiveSegIdx = hit.segmentIndex;
    edApplyAudioProps();
    edEnsureLiveVoiceFxGraph(edVideo);
    edApplyLiveVideoVoiceFx(edSession.videoVoiceFx || 'none');
    edResumeLiveVoiceFxContext();
    if (edVideo.readyState >= 1 && Math.abs(edVideo.currentTime - hit.sourceTime) > 0.05) {
      try { edVideo.currentTime = hit.sourceTime; } catch (e) {}
    }
    edPlaying = true;
    edRenderTransport();
    const p = edVideo.play();
    if (p && typeof p.catch === 'function') p.catch((err) => { if (err && err.name !== 'AbortError' && edPlaying) edPause(); });
    if (!(opts && opts.fromTimeline) && window.SFX_TIMELINE && window.SFX_TIMELINE.play) {
      window.SFX_TIMELINE.seek(edCurrentTime, { fromVideo: true });
      window.SFX_TIMELINE.play({ fromVideo: true });
    }
    if (edRafId) cancelAnimationFrame(edRafId);
    edRafId = requestAnimationFrame(edTick);
  }

  function edLoadSource(source, opts) {
    if (!source || !VED || !edVideo) return;
    edClearFreezeFrame();
    edLastCompKey = ''; edLastGradedKey = ''; edLastGradedTime = -1;
    if (!(opts && opts.skipSaveOutgoing)) edSaveCurrentProject();
    if (!(opts && opts.isAutoRestore)) edUserSelectedSource = true;
    if (edExportAbort) { try { edExportAbort.abort(); } catch (_) {} }
    edPause();
    const myLoadSeq = ++edLoadSeq;
    edSession = VED.createSession(source);
    edSession._loadSeq = myLoadSeq;
    const restoredTime = edRestoreProjectIntoSession(edSession);
    if (typeof edApplyPendingStyleBlueprint === 'function') edApplyPendingStyleBlueprint();
    if (typeof edRigPreviewTr !== 'undefined' && edSession.videoTransform) {
      edRigPreviewTr = Object.assign({}, VED.normalizeTransform ? VED.normalizeTransform(edSession.videoTransform) : edSession.videoTransform);
    }
    edUndoLedger.length = 0; edRedoLedger.length = 0;
    if (window.SFX_AGENT_API && typeof window.SFX_AGENT_API.resetHistory === 'function') {
      window.SFX_AGENT_API.resetHistory();
    }
    edExportNameDirty = false;
    edCurrentTime = restoredTime || 0;
    const restoredHit = VED.timelineToSource(edSession.segments, edCurrentTime);
    edActiveSegIdx = restoredHit ? restoredHit.segmentIndex : 0;
    edVideo.classList.remove('hidden');
    if (edEmpty) edEmpty.classList.add('hidden');
    edVideo.crossOrigin = source.isLocal ? null : 'anonymous';
    edVideo.poster = source.poster || '';
    edVideo.src = source.src;
    edVideo.load();
    edApplyLiveVideoVoiceFx(edSession.videoVoiceFx || 'none', { skipResume: true });
    edApplyAudioProps();
    edApplyVideoVisuals();
    edEnsureFilmstripThumbs(source);
    edPopulateSourceSelect();
    edRenderTransport();
    edSyncTimeline();
    edRenderInspector();
    if (window.SFX_TIMELINE && window.SFX_TIMELINE.seek) window.SFX_TIMELINE.seek(edCurrentTime, { fromVideo: true });
    if (!(opts && opts.skipSaveLast)) edSaveCurrentProject();
    edRenderAgentSourceBanner();
  }

  function edLoadLocalFile(file) {
    if (!file) return;
    const stableId = edStableFileId('local', file);
    const existing = edLocalClips.find(c => c.id === stableId);
    const objUrl = URL.createObjectURL(file);
    let entry;
    if (existing) {
      const oldSrc = existing.src;
      existing.src = objUrl;
      existing.name = file.name;
      existing.sizeLabel = edFormatBytes(file.size);
      entry = existing;
      if (oldSrc && oldSrc.startsWith('blob:') && oldSrc !== objUrl) { try { URL.revokeObjectURL(oldSrc); } catch (e) {} }
    } else {
      entry = {
        id: stableId,
        name: file.name, src: objUrl, poster: '', duration: 5, width: 0, height: 0, fps: 30, sizeLabel: edFormatBytes(file.size), isLocal: true
      };
      edLocalClips.unshift(entry);
    }
    edDbPut('videos', {
      id: entry.id, name: file.name, size: file.size || 0, lastModified: file.lastModified || 0,
      sizeLabel: entry.sizeLabel, duration: entry.duration, width: entry.width, height: entry.height,
      fps: entry.fps || 30, poster: entry.poster || '', blob: file, savedAt: Date.now()
    }).catch(() => {});
    edSetVideosMenuOpen(false);
    edLoadSource(entry);
    toast('Loaded ' + file.name + ' (' + entry.sizeLabel + ')', 2000);
  }

  async function edHandlePipelineJsonFiles(jsonFiles) {
    if (!PB || !jsonFiles.length) return false;
    let gotPlan = false;
    let gotWords = false;
    for (const f of jsonFiles) {
      try {
        const text = await f.text();
        const obj = JSON.parse(text);
        const kind = PB.detectPipelineJson(obj);
        if (kind === 'plan') {
          edPipelineRawPlan = obj;
          gotPlan = true;
        } else if (kind === 'words') {
          edPipelineRawWords = obj;
          gotWords = true;
        } else {
          toast('Unrecognized JSON schema: ' + (f.name || 'file'), 2200);
        }
      } catch (err) {
        toast('Invalid JSON file: ' + (f.name || 'file'), 2200);
      }
    }
    if (gotPlan || gotWords) {
      edSetVideosMenuOpen(false);
      edActivatePipelineProject({ skipClips: !gotPlan });
      const label = gotPlan && gotWords ? 'plan.json + words.json' : (gotPlan ? 'plan.json' : 'words.json');
      toast('Loaded ' + label + ' (' + edLastLintResult.errors + ' err, ' + edLastLintResult.warnings + ' warn)', 2200);
      return true;
    }
    return false;
  }

  function edHandleVideoFiles(fileList) {
    const all = Array.from(fileList || []);
    const jsonlFiles = all.filter(f => /\.(jsonl|ndjson)$/i.test(f.name || ''));
    if (jsonlFiles.length && window.SFX_SWARM && window.SFX_SWARM.loadJsonlText) {
      jsonlFiles[0].text().then((txt) => {
        const res = window.SFX_SWARM.loadJsonlText(txt, jsonlFiles[0].name);
        toast('Loaded ' + res.count + ' swarm events (' + res.skipped + ' skipped).', 2000);
      }).catch(() => toast('Failed to read swarm JSONL.', 2000));
    }
    const jsonFiles = all.filter(f => /\.json$/i.test(f.name || '') || f.type === 'application/json');
    const imgFiles = all.filter(f => (f.type && f.type.startsWith('image/')) || /\.(png|jpe?g|webp|gif)$/i.test(f.name || ''));
    if (imgFiles.length) {
      window.SFX_SCENE_ASSETS = window.SFX_SCENE_ASSETS || {};
      for (const im of imgFiles) {
        const key = String(im.name || '').toLowerCase();
        if (window.SFX_SCENE_ASSETS[key] && String(window.SFX_SCENE_ASSETS[key]).startsWith('blob:')) {
          try { URL.revokeObjectURL(window.SFX_SCENE_ASSETS[key]); } catch (_) {}
        }
        window.SFX_SCENE_ASSETS[key] = URL.createObjectURL(im);
      }
      if (edCutawayLayer) edCutawayLayer.dataset.activeScene = '';
      edRenderLiveOverlays(edCurrentTime);
      toast('Loaded ' + imgFiles.length + ' local scene image' + (imgFiles.length === 1 ? '' : 's') + '.', 1600);
    }
    const files = all.filter(f => (f.type && f.type.startsWith('video/')) || /\.(mp4|mov|webm|mkv|m4v|avi|ogv)$/i.test(f.name || ''));
    if (jsonFiles.length) { edHandlePipelineJsonFiles(jsonFiles); }
    if (!files.length) {
      if (!jsonFiles.length && !jsonlFiles.length && !imgFiles.length) toast('Drop a video (MP4, MOV, WebM), plan.json, words.json, cutout PNG/JPG, or swarm_events.jsonl.', 2200);
      return;
    }
    for (let i = files.length - 1; i >= 1; i--) {
      const f = files[i];
      const stableId = edStableFileId('local', f);
      if (edLocalClips.some(c => c.id === stableId)) continue;
      const entry = { id: stableId, name: f.name, src: URL.createObjectURL(f), poster: '', duration: 0, width: 0, height: 0, fps: 30, sizeLabel: edFormatBytes(f.size), isLocal: true };
      edLocalClips.unshift(entry); edCaptureThumb(entry);
      edDbPut('videos', {
        id: entry.id, name: f.name, size: f.size || 0, lastModified: f.lastModified || 0,
        sizeLabel: entry.sizeLabel, duration: 0, width: 0, height: 0, fps: 30, poster: '', blob: f, savedAt: Date.now()
      }).catch(() => {});
    }
    edLoadLocalFile(files[0]);
  }

  function edIngestMusicFiles(fileList) {
    const files = Array.from(fileList || []).filter(f => (f.type && f.type.startsWith('audio/')) || /\.(mp3|wav|m4a|ogg|aac|flac|webm)$/i.test(f.name || ''));
    if (!files.length) return;
    let added = 0;
    for (const f of files) {
      const sig = f.name + ':' + f.size + ':' + f.lastModified;
      const stableId = edStableFileId('custom-m', f);
      if (edMusicLibrary.some(m => m.id === stableId || m.sig === sig)) continue;
      const item = {
        id: stableId,
        sig, name: f.name, file: f, objectUrl: URL.createObjectURL(f),
        sizeLabel: edFormatBytes(f.size), durationSec: null, audioBuffer: null
      };
      edMusicLibrary.unshift(item);
      added++;
      edDbPut('music', { id: stableId, sig, name: f.name, sizeLabel: item.sizeLabel, durationSec: null, blob: f, savedAt: Date.now() }).catch(() => {});
      if (window.SFX_TIMELINE && window.SFX_TIMELINE.decodeAudioFile) {
        window.SFX_TIMELINE.decodeAudioFile(f).then(buf => {
          if (buf) {
            item.durationSec = buf.duration; item.audioBuffer = buf; edRenderSfxLibrary();
            edDbPut('music', { id: stableId, sig, name: f.name, sizeLabel: item.sizeLabel, durationSec: buf.duration, blob: f, savedAt: Date.now() }).catch(() => {});
          }
        }).catch(() => {});
      }
    }
    if (added) {
      edRenderSfxLibrary();
      toast('Added ' + added + ' music track' + (added > 1 ? 's' : '') + ' to Music tab.', 2000);
    }
  }

  const ED_CAT_MATCHERS = {
    pop: /pop|bubble/, click: /click|switch|toggle|rollover|tick|tap|ui/, typing: /key|type|thock|mechanical/,
    whoosh: /whoosh|swoosh|swipe|sweep|transition/, riser: /riser|swell|reverse|reveal|flare|pulse|scan/,
    impact: /hit|impact|sub|drop|braaam|slam/, glitch: /glitch|static|laser|digital|radio|low|high|pep/,
    chime: /bell|chime|ding|tone|confirm|bong|shimmer/, camera: /shutter|flash|camera/, foley: /footstep|grass|snow|carpet|concrete|paper/
  };
  let edCachedLibKey = '';
  let edCachedLibEntries = [];

  function edGetLibraryEntries() {
    const isExt = typeof externalPackActive === 'function' && externalPackActive();
    const packId = (isExt && ACTIVE_PACK && ACTIVE_PACK.id) ? ACTIVE_PACK.id : '';
    const houseLen = (typeof HOUSE_SOUNDS === 'object' && HOUSE_SOUNDS) ? Object.keys(HOUSE_SOUNDS).length : 0;
    const catLen = (CATALOG && CATALOG.sounds) ? Object.keys(CATALOG.sounds).length : 0;
    const cacheKey = packId + '|' + houseLen + '|' + catLen;
    if (cacheKey === edCachedLibKey && edCachedLibEntries.length) return edCachedLibEntries;

    const map = new Map();
    const house = typeof HOUSE_SOUNDS === 'object' && HOUSE_SOUNDS ? HOUSE_SOUNDS : (CATALOG.sounds || {});
    for (const [k, v] of Object.entries(house)) {
      if (!v) continue;
      map.set(k, Object.assign({
        _isCustom: false,
        _hay: (k + ' ' + (v.label || '') + ' ' + (v.role || '') + ' ' + (v.kind || '') + ' ' + (v.selectionGroup || '')).toLowerCase()
      }, v));
    }
    if (isExt && CATALOG.sounds) {
      for (const [k, v] of Object.entries(CATALOG.sounds)) {
        if (!v) continue;
        map.set(k, Object.assign({
          _isCustom: true,
          _hay: (k + ' ' + (v.label || '') + ' ' + (v.role || '') + ' ' + (v.kind || '') + ' ' + (v.selectionGroup || '')).toLowerCase()
        }, v));
      }
    }
    edCachedLibKey = cacheKey;
    edCachedLibEntries = Array.from(map.entries());
    return edCachedLibEntries;
  }

  function edRenderSfxLibrary() {
    if (!edSfxList) return;
    if (edMusicUploadBar) edMusicUploadBar.classList.toggle('hidden', edAudioTab !== 'music');
    if (edSfxPills) edSfxPills.classList.toggle('hidden', edAudioTab !== 'sfx');
    const q = (edSfxSearch ? edSfxSearch.value : '').trim().toLowerCase();
    const activeEdRefId = (edAudioTab === 'sfx' && typeof edSfxKind === 'string' && edSfxKind.startsWith('ref:')) ? edSfxKind.slice(4) : null;
    const activeEdRefDef = activeEdRefId ? refPackDef(activeEdRefId) : null;
    if (edRefCatSelect && !activeEdRefDef) edRefCatSelect.classList.add('hidden');

    if (edAudioTab === 'music') {
      const list = edMusicLibrary.filter(m => !q || m.name.toLowerCase().includes(q));
      if (edSfxCount) edSfxCount.textContent = list.length + ' tracks';
      if (!list.length) {
        edSfxList.innerHTML = '<div class="ed-sfx-empty"><span>Drop or upload 1–4+ music tracks above. Click any track to audition, ★ to favorite, or + to layer with smooth 0.6s/1.0s fades.</span></div>';
        return;
      }
      edSfxList.innerHTML = list.map(m => {
        const fav = edIsMusicFav(m);
        const playing = edPlayingPreviewMusicId === m.id;
        const dur = m.durationSec ? edFormatShortDur(m.durationSec) : '…';
        return '<div class="ed-sfx-row' + (playing ? ' is-playing' : '') + (fav ? ' is-fav' : '') + '" data-ed-music="' + esc(m.id) + '">' +
          '<span class="ed-sfx-play" aria-hidden="true">' + (playing ? '❚❚' : '♪') + '</span>' +
          '<div class="ed-sfx-info"><span class="ed-sfx-name">' + esc(m.name) + '</span><span class="ed-sfx-meta">Music · ' + esc(m.sizeLabel) + '</span></div>' +
          '<span class="ed-sfx-dur">' + esc(dur) + '</span>' +
          '<button type="button" class="ed-sfx-star' + (fav ? ' is-starred' : '') + '" data-ed-fav="' + esc(edMusicFavKey(m)) + '" title="Favorite">★</button>' +
          '<button type="button" class="ed-sfx-add" data-ed-add-music="' + esc(m.id) + '" title="Add music track at playhead">+</button></div>';
      }).join('');
      return;
    }

    if (activeEdRefDef) {
      const loaded = REF_PACK_CACHE.get(activeEdRefDef.id);
      if (!loaded) {
        const err = REF_PACK_ERRORS.get(activeEdRefDef.id);
        if (edRefCatSelect) edRefCatSelect.classList.add('hidden');
        if (edSfxCount) edSfxCount.textContent = err ? 'err' : '…';
        edSfxList.innerHTML = err
          ? '<div class="ed-sfx-empty"><span>Failed to load ' + esc(activeEdRefDef.name) + ' (' + esc(err) + ').</span></div>'
          : '<div class="ed-sfx-empty"><span>Loading ' + esc(activeEdRefDef.name) + '…</span></div>';
        if (!err) ensureRefPackLoaded(activeEdRefDef.id);
        return;
      }
      const cats = loaded.categories || [];
      if (edRefCatSelect) {
        if (edRefCat !== 'all' && !cats.some(c => c.name === edRefCat)) edRefCat = 'all';
        edRefCatSelect.innerHTML = ['<option value="all">All categories · ' + loaded.keys.length + '</option>']
          .concat(cats.map(c => '<option value="' + esc(c.name) + '">' + esc(c.name) + ' · ' + c.count + '</option>'))
          .join('');
        edRefCatSelect.value = edRefCat;
        edRefCatSelect.classList.toggle('hidden', cats.length <= 1);
      }
      const matches = [];
      for (const k of loaded.keys) {
        const meta = loaded.sounds[k];
        if (!meta) continue;
        if (edRefCat !== 'all' && meta.category !== edRefCat) continue;
        if (q && !(k + ' ' + (meta.label || '') + ' ' + (meta.category || '') + ' ' + (meta.note || '')).toLowerCase().includes(q)) continue;
        matches.push([k, meta]);
      }
      if (edSfxCount) edSfxCount.textContent = String(matches.length);
      if (!matches.length) {
        edSfxList.innerHTML = '<div class="ed-sfx-empty"><span>No sounds match your filter.</span></div>';
        return;
      }
      const shown = matches.slice(0, edRefLimit);
      const rem = matches.length - shown.length;
      const rows = shown.map(([name, meta]) => {
        const dur = meta.duration ? Number(meta.duration).toFixed(2) + 's' : '';
        const playing = edPlayingPreviewSound === name;
        const fav = edFavs.has(name);
        const durBar = meta.duration ? '<span class="ed-sfx-durbar" title="' + esc(dur) + '"><i style="width:' + edDurBarPct(meta.duration) + '%;"></i></span>' : '';
        return '<div class="ed-sfx-row' + (playing ? ' is-playing' : '') + (fav ? ' is-fav' : '') + '" role="option" tabindex="0" data-ed-sfx="' + esc(name) + '">' +
          '<span class="ed-sfx-play" aria-hidden="true">' + (playing ? '❚❚' : '▶') + '</span>' +
          '<div class="ed-sfx-info"><span class="ed-sfx-name">' + esc(meta.label || name) + '</span><span class="ed-sfx-meta">' + esc(meta.category || meta.kind || 'ref') + ' · ref</span></div>' +
          durBar +
          (dur ? '<span class="ed-sfx-dur">' + esc(dur) + '</span>' : '') +
          '<button type="button" class="ed-sfx-star' + (fav ? ' is-starred' : '') + '" data-ed-fav="' + esc(name) + '" title="Favorite" aria-label="Favorite">★</button>' +
          '<button type="button" class="ed-sfx-add" data-ed-add="' + esc(name) + '" title="Add at playhead">+</button></div>';
      }).join('');
      const moreHtml = rem > 0 ? ('<button type="button" class="ed-sfx-more" data-ed-more="1">Show ' + Math.min(100, rem) + ' more (' + rem + ' left)</button>') : '';
      edSfxList.innerHTML = rows + moreHtml;
      return;
    }

    if (edAudioTab === 'favs') {
      for (const rp of REF_PACK_DEFS) {
        if (!REF_PACK_CACHE.has(rp.id) && Array.from(edFavs).some(k => typeof k === 'string' && k.startsWith(rp.prefix))) {
          ensureRefPackLoaded(rp.id);
        }
      }
    }
    const baseEntries = edGetLibraryEntries();
    const extraEntries = edAudioTab === 'favs'
      ? Array.from(EXTRA_SOUND_MAP.entries()).filter(([k]) => edFavs.has(k)).map(([k, v]) => [k, Object.assign({
          _isCustom: true,
          _hay: (k + ' ' + (v.label || '') + ' ' + (v.category || '') + ' ' + (v.role || '') + ' ' + (v.kind || '')).toLowerCase()
        }, v)])
      : [];
    const all = baseEntries.concat(extraEntries).filter(([name, meta]) => {
      if (edAudioTab === 'favs') { if (!edFavs.has(name)) return false; }
      else if (edSfxKind === 'own') { if (!name.startsWith('own-')) return false; }
      else if (edSfxKind === 'reels') { if (!name.startsWith('reels/')) return false; }
      else if (edSfxKind === 'custom') { if (!meta._isCustom) return false; }
      else if (edSfxKind !== 'all') {
        const rx = ED_CAT_MATCHERS[edSfxKind];
        if (rx ? !rx.test(meta._hay) : meta.kind !== edSfxKind) return false;
      }
      if (!q) return true;
      return meta._hay.includes(q);
    });
    const favMusic = edAudioTab === 'favs' ? edMusicLibrary.filter(m => edIsMusicFav(m) && (!q || m.name.toLowerCase().includes(q))) : [];
    if (edSfxCount) edSfxCount.textContent = String(all.length + favMusic.length);
    if (!all.length && !favMusic.length) {
      edSfxList.innerHTML = edAudioTab === 'favs'
        ? '<div class="ed-sfx-empty"><span>Click ★ on any SFX or Music track to pin favorites here with a gold border.</span></div>'
        : (edSfxKind === 'custom'
          ? '<div class="ed-sfx-empty"><span>No custom SFX pack loaded.</span><button type="button" class="ed-btn" id="edOpenPackBtn">Load SFX pack</button></div>'
          : '<div class="ed-sfx-empty"><span>No sounds match your filter.</span></div>');
      const pb = $('#edOpenPackBtn'); if (pb) pb.addEventListener('click', openPackDialog);
      return;
    }
    const musicHtml = favMusic.map(m =>
      '<div class="ed-sfx-row is-fav' + (edPlayingPreviewMusicId === m.id ? ' is-playing' : '') + '" data-ed-music="' + esc(m.id) + '">' +
      '<span class="ed-sfx-play" aria-hidden="true">♪</span>' +
      '<div class="ed-sfx-info"><span class="ed-sfx-name">' + esc(m.name) + '</span><span class="ed-sfx-meta">Music · ' + esc(m.sizeLabel) + '</span></div>' +
      '<span class="ed-sfx-dur">' + esc(m.durationSec ? edFormatShortDur(m.durationSec) : '…') + '</span>' +
      '<button type="button" class="ed-sfx-star is-starred" data-ed-fav="' + esc(edMusicFavKey(m)) + '" title="Unfavorite">★</button>' +
      '<button type="button" class="ed-sfx-add" data-ed-add-music="' + esc(m.id) + '" title="Add music track">+</button></div>'
    ).join('');
    const sfxHtml = all.map(([name, meta]) => {
      const dur = meta.duration ? Number(meta.duration).toFixed(2) + 's' : '';
      const playing = edPlayingPreviewSound === name;
      const fav = edFavs.has(name);
      const durBar = meta.duration ? '<span class="ed-sfx-durbar" title="' + esc(dur) + '"><i style="width:' + edDurBarPct(meta.duration) + '%;"></i></span>' : '';
      return '<div class="ed-sfx-row' + (playing ? ' is-playing' : '') + (fav ? ' is-fav' : '') + '" role="option" tabindex="0" data-ed-sfx="' + esc(name) + '">' +
        '<span class="ed-sfx-play" aria-hidden="true">' + (playing ? '❚❚' : '▶') + '</span>' +
        '<div class="ed-sfx-info"><span class="ed-sfx-name">' + esc(meta.label || name) + '</span><span class="ed-sfx-meta">' + esc(meta.role || meta.kind || 'sfx') + '</span></div>' +
        durBar +
        (dur ? '<span class="ed-sfx-dur">' + esc(dur) + '</span>' : '') +
        '<button type="button" class="ed-sfx-star' + (fav ? ' is-starred' : '') + '" data-ed-fav="' + esc(name) + '" title="Favorite" aria-label="Favorite">★</button>' +
        '<button type="button" class="ed-sfx-add" data-ed-add="' + esc(name) + '" title="Add at playhead">+</button></div>';
    }).join('');
    edSfxList.innerHTML = musicHtml + sfxHtml;
  }

  function edFindFreeTrack(atTime, dur) {
    const tl = window.SFX_TIMELINE && window.SFX_TIMELINE.getState ? window.SFX_TIMELINE.getState() : null;
    const clips = (tl && Array.isArray(tl.clips)) ? tl.clips : [];
    const laneCount = (tl && Array.isArray(tl.tracks) && tl.tracks.length) ? tl.tracks.length : 3;
    const endT = atTime + Math.max(0.08, Number(dur) || 0.25);
    for (let tr = 0; tr < laneCount; tr++) {
      const conflict = clips.some(c => (c.track || 0) === tr && c.startTime < endT - 0.01 && (c.startTime + (c.duration || 0.2)) > atTime + 0.01);
      if (!conflict) return tr;
    }
    return 0;
  }

  function edAddSoundAtPlayhead(name) {
    const allMap = new Map(edGetLibraryEntries());
    const meta = allMap.get(name) || (CATALOG.sounds || {})[name] || EXTRA_SOUND_MAP.get(name);
    if (!meta || !window.SFX_TIMELINE || !window.SFX_TIMELINE.addClip) return;
    const trk = edFindFreeTrack(edCurrentTime, meta.duration);
    const added = window.SFX_TIMELINE.addClip(name, trk, edCurrentTime, { fadeInMs: 0, fadeOutMs: 0, select: true });
    edRenderInspector();
    const actualTrack = added && typeof added.track === 'number' ? added.track : trk;
    const tc = VED ? VED.formatTimecode(added ? added.startTime : edCurrentTime) : edCurrentTime.toFixed(2) + 's';
    toast('Added ' + (meta.label || name) + ' on Track ' + (actualTrack + 1) + ' @ ' + tc, 1500);
  }

  function edRefreshExportMeta() {
    if (!edSession || !VED) return;
    const dur = VED.formatTimecode(VED.getEditedDuration(edSession.segments));
    const tl = (window.SFX_TIMELINE && window.SFX_TIMELINE.getState) ? window.SFX_TIMELINE.getState() : { clips: [], tracks: [] };
    const activeClips = tl.clips.filter(c => !c.muted && !(tl.tracks[c.track || 0] && tl.tracks[c.track || 0].muted));
    const activeMusic = activeClips.filter(c => c.layerType === 'music').length;
    const activeOnlySfx = activeClips.length - activeMusic;
    const kfTotal = activeClips.reduce((n, c) => n + (Array.isArray(c.keyframes) ? c.keyframes.length : 0), 0);
    if (edExportSummary) edExportSummary.textContent = dur + ' · ' + activeOnlySfx + ' SFX · ' + activeMusic + ' Music';
    if (edExportDetails) {
      edExportDetails.innerHTML =
        '<div class="ed-exp-metric"><small>Video</small><b>' + esc(edSession.source.width + '×' + edSession.source.height + ' @ ' + (edSession.source.fps || 30) + 'fps') + '</b></div>' +
        '<div class="ed-exp-metric"><small>Mastering</small><b>-16 LUFS · -1.5 dBTP</b></div>' +
        '<div class="ed-exp-metric"><small>Audio Mix</small><b>' + activeOnlySfx + ' SFX · ' + activeMusic + ' Music</b></div>' +
        '<div class="ed-exp-metric"><small>Voice FX / KF</small><b>' + esc((edSession.videoVoiceFx || 'clean') + ' · ' + kfTotal + ' KF') + '</b></div>';
    }
    if (edExportName && !edExportNameDirty) edExportName.value = String(edSession.source.name || 'soundfit-edit').replace(/\.[^/.]+$/, '').slice(0, 48);
    if (edExportExt) edExportExt.textContent = edExportFormat === 'edl' ? '.edl.json' : (edExportFormat === 'md' ? '.mix-summary.md' : '.webm');
    if (edExportRunBtn && !edExportAbort) edExportRunBtn.textContent = edExportFormat === 'edl' ? 'Download Manifest' : (edExportFormat === 'md' ? 'Download Summary' : 'Export WebM');
  }
  function edOpenExportPop() {
    if (!edExportPop || !edSession) return;
    edExportOpen = true;
    edRefreshExportMeta();
    edExportPop.classList.remove('hidden');
    if (edExportBtn) edExportBtn.setAttribute('aria-expanded', 'true');
    const target = edExportName || edExportRunBtn;
    if (target && typeof target.focus === 'function') target.focus({ preventScroll: true });
  }
  function edCloseExportPop(restoreFocus) {
    if (!edExportPop) return;
    const wasOpen = edExportOpen;
    edExportOpen = false;
    edExportPop.classList.add('hidden');
    if (edExportBtn) edExportBtn.setAttribute('aria-expanded', 'false');
    if (wasOpen && restoreFocus && edExportBtn && typeof edExportBtn.focus === 'function') {
      try { edExportBtn.focus({ preventScroll: true }); } catch (_) {}
    }
  }

  function showEditor() {
    if (!editorScreen) return;
    stopAudio(); stopOverlayPlayback();
    if (window.SFX_TIMELINE && window.SFX_TIMELINE.pause) window.SFX_TIMELINE.pause({ fromVideo: true });
    startScreen.classList.add('hidden'); trainerScreen.classList.add('hidden');
    reportScreen.classList.add('hidden'); mapScreen.classList.add('hidden');
    overlayScreen.classList.add('hidden'); selectionScreen.classList.add('hidden');
    editorScreen.classList.remove('hidden');
    if (typeof edSetPage === 'function') edSetPage(edPage || 'edit');
    const tl = document.getElementById('sfxTimeline');
    if (tl && edTimelineSlot && tl.parentNode !== edTimelineSlot) edTimelineSlot.appendChild(tl);
    edMountUnifiedTracks();
    edRenderVideoTrack();
    if (window.SFX_SWARM && window.SFX_SWARM.init) {
      window.SFX_SWARM.init({
        host: editorScreen,
        hideFloatingPill: true,
        isProjectLocked: () => !!(edSession && edSession.qaApproved),
        onStatusChange: (info) => edSyncSwarmHeaderBadge(info),
        onCameraOp: (payload) => {
          if (!edSession || edSession.qaApproved) return;
          const next = Object.assign({}, edSession.videoTransform || { scale: 1, panX: 0, panY: 0, rotateDeg: 0 });
          if (payload.zoom != null || payload.scale != null) next.scale = Number(payload.zoom != null ? payload.zoom : payload.scale);
          if (payload.panX != null) next.panX = Number(payload.panX);
          if (payload.panY != null) next.panY = Number(payload.panY);
          if (payload.rotateDeg != null) next.rotateDeg = Number(payload.rotateDeg);
          edSession.videoTransform = next;
          edApplyVideoVisuals();
        },
        onGradeOp: (payload) => {
          if (!edSession || edSession.qaApproved) return;
          const base = VED && VED.normalizeGrade ? VED.normalizeGrade(edSession.videoGrade) : Object.assign({}, ED_GRADE_LUTS.clean);
          const preset = payload.preset || (typeof payload.lut === 'string' && ED_GRADE_LUTS[payload.lut] ? payload.lut : '');
          const cleanPayload = (typeof payload.lut === 'string') ? Object.assign({}, payload, { lut: base.lut || null }) : payload;
          const next = (preset && ED_GRADE_LUTS[preset]) ? Object.assign({}, base, ED_GRADE_LUTS[preset], cleanPayload, { preset }) : Object.assign({}, base, cleanPayload);
          edSession.videoGrade = VED && VED.normalizeGrade ? VED.normalizeGrade(next) : next;
          edApplyVideoVisuals();
          edSaveCurrentProject();
        },
        onVoiceFxOp: (vfx) => {
          if (!edSession || edSession.qaApproved) return;
          edSession.videoVoiceFx = vfx || 'none';
          edApplyLiveVideoVoiceFx(edSession.videoVoiceFx);
          edRenderInspector();
          edSaveCurrentProject();
        },
        onSpeedOp: (spd) => {
          if (!edSession || edSession.qaApproved || !Number.isFinite(spd)) return;
          edSession.playbackRate = Math.max(0.5, Math.min(2, spd));
          edApplyVideoVisuals();
          edSaveCurrentProject();
        },
        onStageOverlayOp: (ev) => {
          const txt = (ev.payload && (ev.payload.text || ev.payload.label)) || ev.status || ev.op;
          edShowSwarmStageCard(ev.agent + ' · ' + txt, ev.color);
        },
        onBindSource: (meta) => {
          edBoundSource = meta || null;
          edRenderAgentSourceBanner();
        },
        onSyncPlan: (plan, ev, opts) => edApplySyncPlan(plan, opts),
        onSeek: (t) => edSeek(t),
        onUndoWave: () => {
          if (window.SFX_AGENT_API && window.SFX_AGENT_API.undoBatch) window.SFX_AGENT_API.undoBatch();
          else if (typeof edUndo === 'function') edUndo();
        },
        onWatchNow: () => edCaptureWatchSheet({ maxFrames: 12 }),
        onApplyCritique: (crit) => {
          if (!crit || !crit.suggestedOp || !window.SFX_AGENT_API || !window.SFX_AGENT_API.applyOps) return { applied: false };
          const res = window.SFX_AGENT_API.applyOps([crit.suggestedOp], { agent: crit.agentOwner || 'S12', source: 'critique-fix' });
          return { applied: res.applied > 0 };
        },
        onEnsureControlVisible: (mod) => {
          if (!mod || !editorScreen) return;
          if (editorScreen.dataset.boxMode === '4') return;
          if (mod === 'color') {
            if (editorScreen.dataset.leftTab !== 'adjust' && typeof edSetLeftTab === 'function') edSetLeftTab('adjust');
            else editorScreen.dataset.leftTab = 'adjust';
          } else if (mod === 'rig' || mod === 'motion') {
            if (typeof edSetPage === 'function') edSetPage('rig');
          } else if (mod === 'audio') {
            if (typeof edSetPage === 'function') edSetPage('audio');
          } else if (mod === 'sfx') {
            if (typeof edSetUiState === 'function') edSetUiState({ sfxOpen: true });
          }
        },
        onExecuteOp: (ev) => {
          if (!edSession || edSession.qaApproved) return { applied: false, reason: 'project_qa_locked' };
          if (window.SFX_AGENT_API && typeof window.SFX_AGENT_API.executeRawOp === 'function') {
            return window.SFX_AGENT_API.executeRawOp(ev);
          }
          return { applied: false, reason: 'agent_api_missing' };
        }
      });
      window.SFX_SWARM.setVisible(true);
      edMountAgentSourceBanner();
    }
    edMountTransportInTimeline();
    edRenderAgentSourceBanner();
    edResumePipelineChrome();
    edPopulateSourceSelect();
    edApplyPrefsToUi();
    edRenderSfxLibrary();
    if (!edSession) {
      const sources = edListSources();
      const pStore = edReadProjectStore();
      const saved = pStore.lastSourceId ? sources.find(s => s.id === pStore.lastSourceId) : null;
      if (saved || sources.length) edLoadSource(saved || sources[0], { skipSaveOutgoing: true, isAutoRestore: true });
    } else { edSyncTimeline(); }
    edRenderTransport();
    edRenderInspector();
    if (typeof edStampAgentState === 'function') edStampAgentState(true);
    editorScreen.focus({ preventScroll: true });
  }

  // Event Bindings
  if (edVideo) {
    edVideo.addEventListener('pause', () => {
      if (edPlaying && !edVideo.seeking) edPause();
    });
    edVideo.addEventListener('error', () => {
      if (edPlaying) edPause();
    });
    edVideo.addEventListener('loadedmetadata', () => {
      if (!edSession || !VED || edSession._loadSeq !== edLoadSeq) return;
      const realDur = Number.isFinite(edVideo.duration) && edVideo.duration > 0.05 ? edVideo.duration : edSession.source.duration;
      const changed = Math.abs(realDur - edSession.source.duration) > 0.05;
      edSession.source.duration = Math.round(realDur * 1000) / 1000;
      if (edVideo.videoWidth) edSession.source.width = edVideo.videoWidth;
      if (edVideo.videoHeight) edSession.source.height = edVideo.videoHeight;
      if (edVideo.videoWidth && edVideo.videoHeight && editorScreen) {
        const ar = Math.max(0.45, Math.min(1.78, edVideo.videoWidth / edVideo.videoHeight));
        editorScreen.style.setProperty('--ed-ar', ar.toFixed(4));
        if (typeof edSyncPortraitStage === 'function') edSyncPortraitStage();
      }
      if (changed && !edSession._restoredSegments && edSession.segments.length === 1 && edSession.segments[0].srcStart === 0) {
        edSession.segments = VED.createFullSegments(realDur);
      } else if (edSession._restoredSegments && realDur > 0.1) {
        for (const s of edSession.segments) {
          if (s.srcEnd > realDur) s.srcEnd = Math.round(realDur * 1000) / 1000;
          if (s.srcStart > s.srcEnd - 0.08) s.srcStart = Math.max(0, Math.round((s.srcEnd - 0.08) * 1000) / 1000);
        }
      }
      const lc = edLocalClips.find(c => c.id === edSession.source.id);
      if (lc) {
        lc.duration = edSession.source.duration; lc.width = edSession.source.width; lc.height = edSession.source.height;
        edUpdateSavedVideoMeta(lc.id, { duration: lc.duration, width: lc.width, height: lc.height });
      }
      if (edVideo.readyState >= 1 && edCurrentTime > 0) {
        const hit = VED.timelineToSource(edSession.segments, edCurrentTime);
        if (hit) { try { edVideo.currentTime = hit.sourceTime; } catch (e) {} }
      }
      edPopulateSourceSelect(); edRenderTransport(); edSyncTimeline(); edRenderInspector();
      edApplyPendingSyncPlan();
    });
    edVideo.addEventListener('loadeddata', () => {
      if (edSession && edSession.source && !edThumbCache.has(edSession.source.id)) {
        const url = edGrabFrameFromVideoEl(edVideo);
        if (url) edApplyThumbToDom(edSession.source.id, url);
      }
      if (edSession && edSession.source && typeof edBakeLutThumbs === 'function') {
        edBakeLutThumbs(edVideo, edSession.source.id);
      }
    });
    edVideo.addEventListener('play', () => {
      if (edSession) edApplyLiveVideoVoiceFx(edSession.videoVoiceFx || 'none');
      edResumeLiveVoiceFxContext();
    });
  }
  if (edCloseBtn) edCloseBtn.addEventListener('click', showStart);
  if (edLoadBtn && edVideoFileInput) edLoadBtn.addEventListener('click', (e) => { e.stopPropagation(); edVideoFileInput.click(); });
  if (edEmptyLoadBtn && edVideoFileInput) edEmptyLoadBtn.addEventListener('click', () => edVideoFileInput.click());
  if (edAgentSelectFileBtn && edVideoFileInput) edAgentSelectFileBtn.addEventListener('click', () => edVideoFileInput.click());
  if (edAgentApplyPlanBtn) edAgentApplyPlanBtn.addEventListener('click', () => {
    if (edPendingSyncPlan) edApplySyncPlan(edPendingSyncPlan, { autoApply: true });
    else if (window.SFX_SWARM && window.SFX_SWARM.applyLatestPlan) window.SFX_SWARM.applyLatestPlan();
  });
  if (edVideoFileInput) edVideoFileInput.addEventListener('change', () => { const fs = Array.from(edVideoFileInput.files || []); edVideoFileInput.value = ''; if (fs.length) edHandleVideoFiles(fs); });
  if (edVideosBtn) edVideosBtn.addEventListener('click', () => edSetVideosMenuOpen(!edVideosOpen));
  if (edVideosCloseBtn) edVideosCloseBtn.addEventListener('click', () => edSetVideosMenuOpen(false));
  if (edVideoTrackScroll) {
    edVideoTrackScroll.addEventListener('scroll', () => {
      if (edSyncingScroll) return;
      const vp = document.getElementById('tlScrollViewport');
      if (!vp) return;
      edSyncingScroll = true;
      vp.scrollLeft = edVideoTrackScroll.scrollLeft;
      edSyncingScroll = false;
    }, { passive: true });
  }
  if (edT1Lane) {
    edT1Lane.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-ed-t1-t]');
      if (!btn) return;
      const t = Number(btn.dataset.edT1T) || 0;
      edPause();
      if (edSession) edSeek(t);
      else if (window.SFX_TIMELINE?.seek) window.SFX_TIMELINE.seek(t);
      edRenderLiveOverlays(t);
    });
  }
  if (edV1Lane) {
    edV1Lane.addEventListener('click', (e) => {
      const clip = e.target.closest('[data-ed-v1-seg]');
      if (!clip || !edSession || !VED) return;
      const idx = Number(clip.dataset.edV1Seg);
      const seg = edSession.segments[idx];
      if (!seg) return;
      edPause();
      edSession.selectedSegmentIndex = idx;
      if (window.SFX_TIMELINE?.deselectClip) window.SFX_TIMELINE.deselectClip();
      edSeek(VED.sourceToTimeline(edSession.segments, idx, seg.srcStart));
      edRenderVideoTrack();
      edRenderInspector();
    });
  }
  if (edGuideSafeBtn && edSafeZoneGuide) {
    edGuideSafeBtn.addEventListener('click', () => {
      const on = edSafeZoneGuide.classList.toggle('hidden') === false;
      edGuideSafeBtn.classList.toggle('is-on', on);
      edGuideSafeBtn.setAttribute('aria-pressed', String(on));
    });
  }
  if (edGuideGridBtn && edThirdsGuide) {
    edGuideGridBtn.addEventListener('click', () => {
      const on = edThirdsGuide.classList.toggle('hidden') === false;
      edGuideGridBtn.classList.toggle('is-on', on);
      edGuideGridBtn.setAttribute('aria-pressed', String(on));
    });
  }
  if (edGuideCapsBtn) {
    edGuideCapsBtn.addEventListener('click', () => {
      edShowCapsOverlay = !edShowCapsOverlay;
      edGuideCapsBtn.classList.toggle('is-on', edShowCapsOverlay);
      edGuideCapsBtn.setAttribute('aria-pressed', String(edShowCapsOverlay));
      edRenderLiveOverlays(edCurrentTime);
    });
  }
  if (edAspectBtn && edStageInner) {
    edAspectBtn.addEventListener('click', () => {
      edAspectIdx = (edAspectIdx + 1) % ED_ASPECT_MODES.length;
      const m = ED_ASPECT_MODES[edAspectIdx];
      edStageInner.classList.remove('ar-9x16', 'ar-1x1', 'ar-16x9');
      if (m.cls) edStageInner.classList.add(m.cls);
      edAspectBtn.textContent = m.label;
      if (typeof edSyncPortraitStage === 'function') edSyncPortraitStage();
    });
  }
  if (edSpeedRow) {
    edSpeedRow.addEventListener('click', (e) => {
      const b = e.target.closest('[data-ed-speed]');
      if (!b || !edSession) return;
      edSession.playbackRate = Number(b.dataset.edSpeed) || 1;
      edApplyVideoVisuals();
      edSaveCurrentProject();
    });
  }
  let edRigPreviewTr = { scale: 1.00, panX: 0, panY: 0, rotateDeg: 0 };
  let edRigLastU = 0;
  function edSyncRigTransformReadouts() {
    const tr = edSession && edSession.videoTransform && VED && VED.normalizeTransform
      ? VED.normalizeTransform(edSession.videoTransform)
      : edRigPreviewTr;
    if (edTrScale) edTrScale.value = String(tr.scale);
    if (edTrScaleVal) edTrScaleVal.textContent = Math.round(tr.scale * 100) + '%';
    if (edTrRot) edTrRot.value = String(tr.rotateDeg);
    if (edTrRotVal) edTrRotVal.textContent = Number(tr.rotateDeg).toFixed(1).replace(/\.0$/, '') + '°';
    if (edTrX) edTrX.value = String(tr.panX);
    if (edTrXVal) edTrXVal.textContent = Math.round(tr.panX) + '%';
    if (edTrY) edTrY.value = String(tr.panY);
    if (edTrYVal) edTrYVal.textContent = Math.round(tr.panY) + '%';
    if (typeof edSyncAllDials === 'function') edSyncAllDials();
  }
  const bindTransformRange = (el, key) => {
    if (!el) return;
    el.addEventListener('input', () => {
      const val = Number(el.value);
      const base = (edSession && edSession.videoTransform) ? edSession.videoTransform : edRigPreviewTr;
      const raw = Object.assign({}, base, { [key]: val });
      const next = (VED && VED.normalizeTransform) ? VED.normalizeTransform(raw) : raw;
      edRigPreviewTr = Object.assign({}, next);
      if (edSession) {
        edSession.videoTransform = next;
        edApplyVideoVisuals();
      } else {
        edSyncRigTransformReadouts();
      }
      if (typeof edRenderRigPreviewAt === 'function') edRenderRigPreviewAt(edRigLastU || 0);
    });
    el.addEventListener('change', () => { if (edSession) edSaveCurrentProject(); });
  };
  bindTransformRange(edTrScale, 'scale');
  bindTransformRange(edTrRot, 'rotateDeg');
  bindTransformRange(edTrX, 'panX');
  bindTransformRange(edTrY, 'panY');
  if (edTrResetBtn) edTrResetBtn.addEventListener('click', () => {
    edRigAngle = 'A';
    edRigCurve = 'T1';
    edRigPreviewTr = { scale: 1, panX: 0, panY: 0, rotateDeg: 0 };
    document.querySelectorAll('[data-rig-angle]').forEach(x => x.classList.toggle('is-active', x.dataset.rigAngle === 'A'));
    document.querySelectorAll('[data-rig-curve]').forEach(x => x.classList.toggle('is-active', x.dataset.rigCurve === 'T1'));
    if (edSession) {
      edSession.videoTransform = { scale: 1, panX: 0, panY: 0, rotateDeg: 0 };
      edApplyVideoVisuals();
      edSaveCurrentProject();
    } else {
      edSyncRigTransformReadouts();
    }
    if (typeof edSyncRigOverlay === 'function') edSyncRigOverlay();
  });
  const bindGradeRange = (el, key) => {
    if (!el) return;
    el.addEventListener('input', () => {
      if (!edSession) return;
      edSession.videoGrade = Object.assign({}, edSession.videoGrade || { brightness: 1, contrast: 1, saturate: 1, sepia: 0 }, { [key]: Number(el.value) });
      edApplyVideoVisuals();
      if (edGradePresets) edGradePresets.querySelectorAll('[data-ed-lut]').forEach(b => b.classList.remove('is-active'));
    });
    el.addEventListener('change', () => edSaveCurrentProject());
  };
  bindGradeRange(edGrBr, 'brightness');
  bindGradeRange(edGrCt, 'contrast');
  bindGradeRange(edGrSa, 'saturate');
  bindGradeRange(edGrWa, 'sepia');
  if (edGrResetBtn) edGrResetBtn.addEventListener('click', () => { if (!edSession) return; edSession.videoGrade = Object.assign({}, ED_GRADE_LUTS.clean); edApplyVideoVisuals(); edSaveCurrentProject(); if (edGradePresets) edGradePresets.querySelectorAll('[data-ed-lut]').forEach(b => b.classList.toggle('is-active', b.dataset.edLut === 'clean')); });
  if (edGradePresets) {
    edGradePresets.addEventListener('click', (e) => {
      const b = e.target.closest('[data-ed-lut]');
      if (!b || !edSession || !ED_GRADE_LUTS[b.dataset.edLut]) return;
      const keepLut = edSession.videoGrade && edSession.videoGrade.lut ? edSession.videoGrade.lut : null;
      edSession.videoGrade = Object.assign({}, ED_GRADE_LUTS[b.dataset.edLut], { preset: b.dataset.edLut, lut: keepLut });
      edGradePresets.querySelectorAll('[data-ed-lut]').forEach(x => x.classList.toggle('is-active', x === b));
      edApplyVideoVisuals();
      edSaveCurrentProject();
    });
  }
  const edProSliders = [
    ['edGrExp', 'exposure'], ['edGrTemp', 'temp'], ['edGrTint', 'tint'],
    ['edGrVib', 'vibrance'], ['edGrShad', 'shadows'], ['edGrHigh', 'highlights'],
    ['edGrVig', 'vignette'], ['edGrGrain', 'grain']
  ];
  for (const [id, key] of edProSliders) {
    const el = document.getElementById(id);
    if (!el) continue;
    el.addEventListener('input', () => {
      if (!edSession) return;
      edSession.videoGrade = Object.assign({}, edSession.videoGrade || {}, { preset: 'custom', [key]: Number(el.value) });
      edApplyVideoVisuals();
    });
    el.addEventListener('change', () => edSaveCurrentProject());
  }
  document.querySelectorAll('.ed-wheel-col[data-wheel]').forEach(col => {
    const wk = col.dataset.wheel;
    col.addEventListener('input', (e) => {
      if (!edSession || !e.target.matches('input[data-ch]')) return;
      const ch = Number(e.target.dataset.ch);
      const gr = VED.normalizeGrade(edSession.videoGrade);
      gr.preset = 'custom';
      gr.wheels[wk][ch] = Number(e.target.value);
      edSession.videoGrade = gr;
      edApplyVideoVisuals();
    });
    col.addEventListener('change', () => edSaveCurrentProject());
  });
  if (edCurvePresets) {
    edCurvePresets.addEventListener('click', (e) => {
      const b = e.target.closest('[data-curve]');
      if (!b || !edSession || !ED_CURVE_PRESETS[b.dataset.curve]) return;
      const gr = VED.normalizeGrade(edSession.videoGrade);
      gr.preset = 'custom';
      gr.curves.master = ED_CURVE_PRESETS[b.dataset.curve].map(pt => pt.slice());
      edSession.videoGrade = gr;
      edApplyVideoVisuals();
      edSaveCurrentProject();
    });
  }
  if (edLutUploadBtn && edLutInput) {
    edLutUploadBtn.addEventListener('click', () => edLutInput.click());
    edLutInput.addEventListener('change', async () => {
      const file = edLutInput.files && edLutInput.files[0];
      edLutInput.value = '';
      if (!file || !CGL || !edSession) return;
      try {
        const text = await file.text();
        const sha = await CGL.computeSha256Hex(text);
        const lut = CGL.parseCubeLut(text, { name: file.name, sha256: sha });
        CGL.registerLut(lut);
        await edDbPut('luts', { sha256: sha, name: file.name, size: lut.size, text, savedAt: Date.now() }).catch(() => {});
        const gr = VED.normalizeGrade(edSession.videoGrade);
        gr.lut = { name: file.name, size: lut.size, intensity: 1, sha256: sha, localPath: '' };
        edSession.videoGrade = gr;
        edApplyVideoVisuals();
        edSaveCurrentProject();
        toast('Loaded LUT ' + file.name + ' (' + lut.size + '³)', 2000);
      } catch (err) {
        toast('LUT error: ' + (err && err.message ? err.message : 'invalid .cube'), 2400);
      }
    });
  }
  if (edLutMix) {
    edLutMix.addEventListener('input', () => {
      if (!edSession || !edSession.videoGrade || !edSession.videoGrade.lut) return;
      edSession.videoGrade.lut.intensity = Number(edLutMix.value);
      edApplyVideoVisuals();
    });
    edLutMix.addEventListener('change', () => edSaveCurrentProject());
  }
  if (edLutClearBtn) {
    edLutClearBtn.addEventListener('click', () => {
      if (!edSession) return;
      const gr = VED.normalizeGrade(edSession.videoGrade);
      gr.lut = null;
      edSession.videoGrade = gr;
      edApplyVideoVisuals();
      edSaveCurrentProject();
    });
  }
  if (edScopesToggleBtn && edScopesBody) {
    edScopesToggleBtn.addEventListener('click', () => {
      edScopesOpen = !edScopesOpen;
      edScopesBody.classList.toggle('hidden', !edScopesOpen);
      edScopesToggleBtn.setAttribute('aria-expanded', String(edScopesOpen));
      edScopesToggleBtn.textContent = edScopesOpen ? 'Hide' : 'Show';
      if (edScopesOpen) edRenderGradeFrame(true);
    });
  }
  if (edScopeModeRow && edScopeCtrl) {
    edScopeModeRow.addEventListener('click', (e) => {
      const b = e.target.closest('[data-scope-mode]');
      if (!b) return;
      edScopeCtrl.setMode(b.dataset.scopeMode);
      edScopeModeRow.querySelectorAll('[data-scope-mode]').forEach(x => x.classList.toggle('is-active', x === b));
      edRenderGradeFrame(true);
    });
  }
  if (edVideo) {
    edVideo.addEventListener('seeked', () => edRenderGradeFrame(false));
  }

  if (edDropZone) {
    edDropZone.addEventListener('click', (e) => { if (!e.target.closest('#edLoadBtn') && edVideoFileInput) edVideoFileInput.click(); });
    edDropZone.addEventListener('dragover', (e) => { e.preventDefault(); edDropZone.classList.add('is-dragover'); });
    edDropZone.addEventListener('dragleave', () => edDropZone.classList.remove('is-dragover'));
    edDropZone.addEventListener('drop', (e) => { e.preventDefault(); e.stopPropagation(); edDropZone.classList.remove('is-dragover'); if (e.dataTransfer && e.dataTransfer.files) edHandleVideoFiles(e.dataTransfer.files); });
  }
  if (edViewport) {
    edViewport.addEventListener('dragover', (e) => { e.preventDefault(); edViewport.classList.add('is-drop-over'); });
    edViewport.addEventListener('dragleave', (e) => { if (!edViewport.contains(e.relatedTarget)) edViewport.classList.remove('is-drop-over'); });
    edViewport.addEventListener('drop', (e) => { e.preventDefault(); e.stopPropagation(); edViewport.classList.remove('is-drop-over'); if (e.dataTransfer && e.dataTransfer.files) edHandleVideoFiles(e.dataTransfer.files); });
  }
  if (edPlanClearBtn) edPlanClearBtn.addEventListener('click', (e) => { e.stopPropagation(); edClearPipelineProject(); });
  if (edInspLintList) {
    edInspLintList.addEventListener('click', (e) => {
      const item = e.target.closest('.ed-lint-item');
      if (!item) return;
      const t = Number(item.dataset.lintT) || 0;
      const clipIdx = Number(item.dataset.lintClip);
      if (window.SFX_TIMELINE && window.SFX_TIMELINE.seek) window.SFX_TIMELINE.seek(t);
      if (Number.isFinite(clipIdx) && clipIdx >= 0 && window.SFX_TIMELINE && window.SFX_TIMELINE.selectClip) {
        window.SFX_TIMELINE.selectClip(clipIdx);
      }
    });
  }
  if (edExportPlanBtn) {
    edExportPlanBtn.addEventListener('click', () => {
      if (!PB || !edPipelineProject) return;
      const tlState = window.SFX_TIMELINE?.getState?.() || { clips: [] };
      const outObj = PB.exportPlanJson(edPipelineProject, tlState, edGetPlanExportOpts());
      const blob = new Blob([JSON.stringify(outObj, null, 2)], { type: 'application/json' });
      const stem = (edPipelineProject.sourceName || 'project').replace(/\.[^/.]+$/, '').replace(/[^a-zA-Z0-9_-]+/g, '-');
      const filename = stem + '-plan.json';
      if (VED && VED.triggerDownload) VED.triggerDownload(blob, filename);
      toast('Exported ' + filename, 2200);
    });
  }
  if (edCopyPlanBtn) {
    edCopyPlanBtn.addEventListener('click', async () => {
      if (!PB || !edPipelineProject) return;
      const tlState = window.SFX_TIMELINE?.getState?.() || { clips: [] };
      const outObj = PB.exportPlanJson(edPipelineProject, tlState, edGetPlanExportOpts());
      const jsonText = JSON.stringify(outObj, null, 2);
      try {
        await navigator.clipboard.writeText(jsonText);
        edCopyPlanBtn.textContent = 'Copied ✓';
        setTimeout(() => { if (edCopyPlanBtn) edCopyPlanBtn.textContent = 'Copy plan.json'; }, 1600);
        toast('Copied updated plan.json!', 2000);
      } catch (e) {
        const blob = new Blob([jsonText], { type: 'application/json' });
        if (VED && VED.triggerDownload) VED.triggerDownload(blob, 'plan.json');
        toast('Downloaded plan.json.', 2000);
      }
    });
  }
  if (edVideosList) {
    edVideosList.addEventListener('click', (e) => {
      const del = e.target.closest('[data-ed-delete]');
      if (del) { e.stopPropagation(); edDeleteLocalClip(del.dataset.edDelete); return; }
      const item = e.target.closest('[data-ed-source]');
      if (!item) return;
      const match = edListSources().find(s => s.id === item.dataset.edSource);
      edSetVideosMenuOpen(false);
      if (match) edLoadSource(match);
    });
  }
  document.addEventListener('pointerdown', (e) => {
    if (!(e.target instanceof Element)) return;
    if (edVideosOpen && !e.target.closest('#edVideoLibWrap')) edSetVideosMenuOpen(false);
    if (edExportOpen && !e.target.closest('.ed-export-wrap')) edCloseExportPop();
  });
  if (edFullscreenBtn && edViewport) {
    edFullscreenBtn.addEventListener('click', () => {
      if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
      else if (edViewport.requestFullscreen) edViewport.requestFullscreen().catch(() => {});
    });
  }

  // Left Audio Tabs + Music Dropzone + Category Wheel Scroll
  if (edAudioTabs) {
    edAudioTabs.addEventListener('click', (e) => {
      const tab = e.target.closest('[data-audio-tab]');
      if (!tab) return;
      edAudioTab = tab.dataset.audioTab || 'sfx';
      edSavePrefs();
      edAudioTabs.querySelectorAll('[data-audio-tab]').forEach(b => { const a = b === tab; b.classList.toggle('is-active', a); b.setAttribute('aria-selected', String(a)); });
      edRenderSfxLibrary();
    });
  }
  if (edMusicDropzone && edMusicFileInput) {
    edMusicDropzone.addEventListener('click', () => edMusicFileInput.click());
    edMusicDropzone.addEventListener('dragover', (e) => { e.preventDefault(); e.stopPropagation(); edMusicDropzone.classList.add('is-dragover'); });
    edMusicDropzone.addEventListener('dragleave', () => edMusicDropzone.classList.remove('is-dragover'));
    edMusicDropzone.addEventListener('drop', (e) => { e.preventDefault(); e.stopPropagation(); edMusicDropzone.classList.remove('is-dragover'); if (e.dataTransfer && e.dataTransfer.files) edIngestMusicFiles(e.dataTransfer.files); });
    edMusicFileInput.addEventListener('change', () => { const fs = Array.from(edMusicFileInput.files || []); edMusicFileInput.value = ''; edIngestMusicFiles(fs); });
  }
  if (edMusicPrevStop) edMusicPrevStop.addEventListener('click', () => { edStopMusicPreview(); edRenderSfxLibrary(); });
  if (edMusicPreviewAudio) {
    edMusicPreviewAudio.addEventListener('timeupdate', () => { if (edMusicPrevTime) edMusicPrevTime.textContent = edFormatShortDur(edMusicPreviewAudio.currentTime); });
    edMusicPreviewAudio.addEventListener('ended', () => { edStopMusicPreview(); edRenderSfxLibrary(); });
  }
  if (edSfxPills) {
    edSfxPills.addEventListener('click', (e) => {
      const pill = e.target.closest('.ed-sfx-pill');
      if (!pill) return;
      edSfxKind = pill.dataset.kind || 'all';
      edRefCat = 'all';
      edRefLimit = 100;
      edSavePrefs();
      edSfxPills.querySelectorAll('.ed-sfx-pill').forEach(p => { const a = p === pill; p.classList.toggle('is-active', a); p.setAttribute('aria-selected', String(a)); });
      edRenderSfxLibrary();
    });
    edSfxPills.addEventListener('wheel', (e) => {
      if (Math.abs(e.deltaY) > Math.abs(e.deltaX)) { e.preventDefault(); edSfxPills.scrollLeft += e.deltaY; }
    }, { passive: false });
  }
  if (edRefCatSelect) {
    edRefCatSelect.addEventListener('change', () => {
      edRefCat = edRefCatSelect.value || 'all';
      edRefLimit = 100;
      edRenderSfxLibrary();
    });
  }
  if (edSfxSearch) {
    let edSearchTimer = 0;
    edSfxSearch.addEventListener('input', () => {
      clearTimeout(edSearchTimer);
      edSearchTimer = setTimeout(() => { edRefLimit = 100; edRenderSfxLibrary(); }, 80);
    });
  }

  // Left List Interactions (Audition SFX/Music, ★ Favorite, + Add, Drag-to-Timeline)
  if (edSfxList) {
    edSfxList.addEventListener('pointerdown', (e) => {
      if (e.button !== 0) return;
      const moreBtn = e.target.closest('[data-ed-more]');
      if (moreBtn) { e.stopPropagation(); edRefLimit += 100; edRenderSfxLibrary(); return; }
      const favBtn = e.target.closest('[data-ed-fav]');
      if (favBtn) { e.stopPropagation(); edToggleFav(favBtn.dataset.edFav); return; }
      const addMusicBtn = e.target.closest('[data-ed-add-music]');
      if (addMusicBtn) {
        e.stopPropagation();
        const m = edMusicLibrary.find(x => x.id === addMusicBtn.dataset.edAddMusic);
        if (m && window.SFX_TIMELINE && window.SFX_TIMELINE.addCustomAudioFile) {
          const remaining = edSession && VED ? Math.max(1, VED.getEditedDuration(edSession.segments) - edCurrentTime) : 0;
          window.SFX_TIMELINE.addCustomAudioFile(m.file, 2, edCurrentTime, {
            customId: m.id, layerType: 'music', fadeInMs: 600, fadeOutMs: 1000, audioBuffer: m.audioBuffer, maxDurationSec: remaining || undefined
          }).then((clip) => {
            if (clip) { edRenderInspector(); toast('Added music "' + m.name + '" (0.6s / 1.0s fade)', 2000); }
          });
        }
        return;
      }
      const addBtn = e.target.closest('[data-ed-add]');
      if (addBtn) { e.stopPropagation(); edAddSoundAtPlayhead(addBtn.dataset.edAdd); return; }

      const musicRow = e.target.closest('[data-ed-music]');
      if (musicRow && edMusicPreviewAudio) {
        const m = edMusicLibrary.find(x => x.id === musicRow.dataset.edMusic);
        if (!m) return;
        if (edPlayingPreviewMusicId === m.id) {
          edStopMusicPreview();
        } else {
          stopAudio(); edPause();
          edPlayingPreviewSound = null;
          edPlayingPreviewMusicId = m.id;
          edMusicPreviewAudio.src = m.objectUrl;
          edMusicPreviewAudio.play().catch(() => {});
          if (edMusicPrevName) edMusicPrevName.textContent = m.name;
          if (edMusicPreviewBar) edMusicPreviewBar.classList.remove('hidden');
        }
        edRenderSfxLibrary();
        return;
      }

      const row = e.target.closest('.ed-sfx-row');
      if (!row || !row.dataset.edSfx) return;
      const sound = row.dataset.edSfx;
      const startX = e.clientX, startY = e.clientY, startPointerId = e.pointerId;
      let dragging = false, ghost = null, dragDone = false;
      const onMove = (mv) => {
        if (mv.pointerId !== startPointerId) return;
        if (!dragging && Math.hypot(mv.clientX - startX, mv.clientY - startY) >= 7) {
          dragging = true; row.classList.add('is-dragging');
          document.querySelectorAll('.ed-sfx-ghost').forEach(g => g.remove());
          ghost = document.createElement('div'); ghost.className = 'ed-sfx-ghost';
          ghost.textContent = row.querySelector('.ed-sfx-name')?.textContent || sound;
          document.body.appendChild(ghost);
        }
        if (!dragging) return;
        if (ghost) { ghost.style.left = mv.clientX + 'px'; ghost.style.top = mv.clientY + 'px'; }
        if (window.SFX_TIMELINE && window.SFX_TIMELINE.isPointInTimeline && window.SFX_TIMELINE.isPointInTimeline(mv.clientX, mv.clientY)) {
          if (window.SFX_TIMELINE.previewTileHover) window.SFX_TIMELINE.previewTileHover(mv.clientX, mv.clientY, sound);
        } else if (window.SFX_TIMELINE && window.SFX_TIMELINE.clearTileHover) window.SFX_TIMELINE.clearTileHover();
      };
      const cleanupDrag = () => {
        if (dragDone) return;
        dragDone = true;
        window.removeEventListener('pointermove', onMove);
        window.removeEventListener('pointerup', onUp);
        window.removeEventListener('pointercancel', onCancel);
        window.removeEventListener('blur', onCancel);
        row.classList.remove('is-dragging');
        if (ghost) { ghost.remove(); ghost = null; }
        if (window.SFX_TIMELINE && window.SFX_TIMELINE.clearTileHover) window.SFX_TIMELINE.clearTileHover();
      };
      const onCancel = () => { cleanupDrag(); };
      const onUp = (up) => {
        if (up && up.pointerId !== startPointerId) return;
        cleanupDrag();
        if (!dragging) {
          edStopMusicPreview();
          if (edPlayingPreviewSound === sound) { stopAudio(); edPlayingPreviewSound = null; }
          else { edPlayingPreviewSound = sound; previewSound(sound); }
          edRenderSfxLibrary();
        } else if (window.SFX_TIMELINE && window.SFX_TIMELINE.isPointInTimeline && window.SFX_TIMELINE.isPointInTimeline(up.clientX, up.clientY)) {
          if (window.SFX_TIMELINE.dropTileAtPoint) {
            window.SFX_TIMELINE.dropTileAtPoint(sound, up.clientX, up.clientY, null);
            edRenderInspector();
            toast('Placed ' + (row.querySelector('.ed-sfx-name')?.textContent || sound), 1500);
          }
        }
      };
      window.addEventListener('pointermove', onMove);
      window.addEventListener('pointerup', onUp);
      window.addEventListener('pointercancel', onCancel);
      window.addEventListener('blur', onCancel);
    });
  }

  // Right Inspector Sector Tabs (Basic | Voice FX | QA Lint) + Voice FX Grid clicks
  if (edInspTabs) {
    edInspTabs.addEventListener('click', (e) => {
      const tab = e.target.closest('[data-insp-tab]');
      if (!tab) return;
      edInspTab = (tab.dataset.inspTab === 'voicefx' || tab.dataset.inspTab === 'lint') ? tab.dataset.inspTab : 'basic';
      edSavePrefs();
      edInspTabs.querySelectorAll('[data-insp-tab]').forEach(b => { const a = b === tab; b.classList.toggle('is-active', a); b.setAttribute('aria-selected', String(a)); });
      if (edInspTab === 'lint') edScheduleLint(true);
      edRenderInspector();
    });
  }
  function edApplyVoiceFxPreset(presetId) {
    const id = presetId || 'none';
    const tl = window.SFX_TIMELINE && window.SFX_TIMELINE.getState ? window.SFX_TIMELINE.getState() : null;
    const presetMeta = ED_VFX_META.find(p => p.id === id);
    const label = presetMeta ? presetMeta.label : id;
    if (tl && tl.selectedClipIndex >= 0 && window.SFX_TIMELINE.setClipVoiceFx) {
      const idx = tl.selectedClipIndex;
      window.SFX_TIMELINE.setClipVoiceFx(idx, id);
      edRenderInspector();
      if (typeof window.SFX_TIMELINE.auditionClip === 'function') {
        const res = window.SFX_TIMELINE.auditionClip(idx, { tailSec: 2.0 });
        if (res && !res.auditioned && (res.reason === 'clip-muted' || res.reason === 'track-muted')) {
          toast('Voice FX: ' + label + ' (' + (res.reason === 'clip-muted' ? 'clip muted' : 'track muted') + ')', 2000);
          return;
        }
      }
      toast('Voice FX: ' + label + ' · auditioning', 1500);
      return;
    }
    if (edSession) {
      edSession.videoVoiceFx = id;
      edApplyLiveVideoVoiceFx(id);
      edSaveCurrentProject();
    }
    edRenderInspector();
    toast('Voice FX: ' + label, 1400);
  }
  if (edVfxGrid) {
    edVfxGrid.addEventListener('click', (e) => {
      const tile = e.target.closest('[data-vfx-pick]');
      if (tile) edApplyVoiceFxPreset(tile.dataset.vfxPick);
    });
  }
  if (edVfxResetBtn) edVfxResetBtn.addEventListener('click', () => edApplyVoiceFxPreset('none'));

  // Right Inspector Basic controls
  if (edInspGain) {
    let gainSnap = false;
    edInspGain.addEventListener('pointerdown', () => { gainSnap = false; });
    edInspGain.addEventListener('input', () => {
      const tl = window.SFX_TIMELINE && window.SFX_TIMELINE.getState ? window.SFX_TIMELINE.getState() : null;
      if (!tl || tl.selectedClipIndex < 0 || !window.SFX_TIMELINE.setClipGain) return;
      const val = Number(edInspGain.value);
      window.SFX_TIMELINE.setClipGain(tl.selectedClipIndex, val, { skipHistory: gainSnap, skipPersist: true, skipNotify: true });
      gainSnap = true;
      if (edInspGainVal) edInspGainVal.textContent = (val > 0 ? '+' : '') + val.toFixed(1) + ' dB';
    });
    edInspGain.addEventListener('change', () => {
      const tl = window.SFX_TIMELINE && window.SFX_TIMELINE.getState ? window.SFX_TIMELINE.getState() : null;
      if (!tl || tl.selectedClipIndex < 0 || !window.SFX_TIMELINE.setClipGain) return;
      window.SFX_TIMELINE.setClipGain(tl.selectedClipIndex, Number(edInspGain.value), { skipHistory: true });
    });
  }
  if (edInspGainVal) edInspGainVal.addEventListener('click', () => { const tl = window.SFX_TIMELINE?.getState?.(); if (tl && tl.selectedClipIndex >= 0) { window.SFX_TIMELINE.setClipGain(tl.selectedClipIndex, 0); edRenderInspector(); } });
  if (edInspFadeIn) {
    edInspFadeIn.addEventListener('input', () => { const tl = window.SFX_TIMELINE?.getState?.(); if (tl && tl.selectedClipIndex >= 0) { const v = Number(edInspFadeIn.value); window.SFX_TIMELINE.setClipFades(tl.selectedClipIndex, v, undefined, { skipHistory: true, skipPersist: true, skipNotify: true }); if (edInspFadeInVal) edInspFadeInVal.textContent = v + ' ms'; } });
    edInspFadeIn.addEventListener('change', () => { const tl = window.SFX_TIMELINE?.getState?.(); if (tl && tl.selectedClipIndex >= 0) { window.SFX_TIMELINE.setClipFades(tl.selectedClipIndex, Number(edInspFadeIn.value), undefined); } });
  }
  if (edInspFadeInVal) edInspFadeInVal.addEventListener('click', () => { const tl = window.SFX_TIMELINE?.getState?.(); if (tl && tl.selectedClipIndex >= 0) { window.SFX_TIMELINE.setClipFades(tl.selectedClipIndex, 0, undefined); edRenderInspector(); } });
  if (edInspFadeOut) {
    edInspFadeOut.addEventListener('input', () => { const tl = window.SFX_TIMELINE?.getState?.(); if (tl && tl.selectedClipIndex >= 0) { const v = Number(edInspFadeOut.value); window.SFX_TIMELINE.setClipFades(tl.selectedClipIndex, undefined, v, { skipHistory: true, skipPersist: true, skipNotify: true }); if (edInspFadeOutVal) edInspFadeOutVal.textContent = v + ' ms'; } });
    edInspFadeOut.addEventListener('change', () => { const tl = window.SFX_TIMELINE?.getState?.(); if (tl && tl.selectedClipIndex >= 0) { window.SFX_TIMELINE.setClipFades(tl.selectedClipIndex, undefined, Number(edInspFadeOut.value)); } });
  }
  if (edInspFadeOutVal) edInspFadeOutVal.addEventListener('click', () => { const tl = window.SFX_TIMELINE?.getState?.(); if (tl && tl.selectedClipIndex >= 0) { window.SFX_TIMELINE.setClipFades(tl.selectedClipIndex, undefined, 0); edRenderInspector(); } });
  if (edInspSfxBody) {
    edInspSfxBody.addEventListener('click', (e) => {
      const chip = e.target.closest('.ed-fade-chip');
      if (!chip) return;
      const group = chip.closest('[data-fade-target]');
      const tl = window.SFX_TIMELINE?.getState?.();
      if (!group || !tl || tl.selectedClipIndex < 0) return;
      const ms = Number(chip.dataset.ms) || 0;
      if (group.dataset.fadeTarget === 'in') window.SFX_TIMELINE.setClipFades(tl.selectedClipIndex, ms, undefined);
      else window.SFX_TIMELINE.setClipFades(tl.selectedClipIndex, undefined, ms);
      edRenderInspector();
    });
  }
  if (edInspAddKfBtn) {
    edInspAddKfBtn.addEventListener('click', () => {
      const tl = window.SFX_TIMELINE?.getState?.();
      if (!tl || tl.selectedClipIndex < 0 || !window.SFX_TIMELINE.addClipKeyframe) return;
      const clip = tl.clips[tl.selectedClipIndex];
      if (!clip) return;
      const localT = Math.max(0, Math.min(clip.duration || 0, edCurrentTime - (clip.startTime || 0)));
      const gDb = edInspGain ? Number(edInspGain.value) : (clip.gainDb || 0);
      window.SFX_TIMELINE.addClipKeyframe(tl.selectedClipIndex, localT, gDb);
      edRenderInspector();
      toast('Added keyframe @ ' + (clip.startTime + localT).toFixed(2) + 's', 1500);
    });
  }
  if (edInspKfList) {
    edInspKfList.addEventListener('click', (e) => {
      const del = e.target.closest('[data-kf-del]');
      if (!del) return;
      const tl = window.SFX_TIMELINE?.getState?.();
      if (!tl || tl.selectedClipIndex < 0) return;
      window.SFX_TIMELINE.removeClipKeyframe(tl.selectedClipIndex, Number(del.dataset.kfDel));
      edRenderInspector();
    });
  }
  if (edInspMuteBtn) edInspMuteBtn.addEventListener('click', () => { if (window.SFX_TIMELINE?.toggleMuteSelected) { window.SFX_TIMELINE.toggleMuteSelected(); edRenderInspector(); } });
  if (edInspSplitBtn) edInspSplitBtn.addEventListener('click', () => { if (window.SFX_TIMELINE?.splitSelected) { window.SFX_TIMELINE.splitSelected(); edRenderInspector(); } });
  if (edInspDupBtn) edInspDupBtn.addEventListener('click', () => { if (window.SFX_TIMELINE?.duplicateSelected) { window.SFX_TIMELINE.duplicateSelected(); edRenderInspector(); } });
  if (edInspDelBtn) edInspDelBtn.addEventListener('click', () => { if (window.SFX_TIMELINE?.deleteSelected) { window.SFX_TIMELINE.deleteSelected(); edRenderInspector(); } });
  if (edInspVidVol) edInspVidVol.addEventListener('input', () => { if (!edSession) return; edSession.videoVolume = Math.max(0, Math.min(1, Number(edInspVidVol.value) / 100)); if (edSession.videoVolume > 0.01 && edSession.videoMuted) edSession.videoMuted = false; edApplyAudioProps(); edSaveCurrentProject(); });
  if (edInspVidMuteBtn) edInspVidMuteBtn.addEventListener('click', () => { if (!edSession) return; edSession.videoMuted = !edSession.videoMuted; edApplyAudioProps(); edSaveCurrentProject(); });
  if (edInspSegMuteBtn) edInspSegMuteBtn.addEventListener('click', () => { if (!edSession || !VED) return; VED.pushHistory(edSession); edRecordUndo('video'); const r = VED.toggleSegmentMute(edSession.segments, edSession.selectedSegmentIndex); if (r.didChange) { edSession.segments = r.segments; edSaveCurrentProject(); edApplyAudioProps(); edRenderInspector(); } });

  // Transport & Video Trim buttons
  if (edPlayBtn) edPlayBtn.addEventListener('click', () => { if (edPlaying) edPause(); else edPlay(); });
  if (edStepBackBtn) edStepBackBtn.addEventListener('click', () => { if (edSession) { edPause(); edSeek(edCurrentTime - 1 / (edSession.source.fps || 30)); } });
  if (edStepFwdBtn) edStepFwdBtn.addEventListener('click', () => { if (edSession) { edPause(); edSeek(edCurrentTime + 1 / (edSession.source.fps || 30)); } });
  if (edMuteBtn) edMuteBtn.addEventListener('click', () => { if (edSession) { edSession.videoMuted = !edSession.videoMuted; edApplyAudioProps(); edSaveCurrentProject(); } });
  if (edVolSlider) edVolSlider.addEventListener('input', () => { if (!edSession) return; edSession.videoVolume = Math.max(0, Math.min(1, Number(edVolSlider.value) / 100)); if (edSession.videoVolume > 0.01 && edSession.videoMuted) edSession.videoMuted = false; edApplyAudioProps(); edSaveCurrentProject(); });
  if (edSetInBtn) edSetInBtn.addEventListener('click', () => { if (!edSession || !VED) return; edPause(); const r = VED.trimInAtPlayhead(edSession.segments, edCurrentTime, edSession.source.duration); if (r.didChange) { VED.pushHistory(edSession); edRecordUndo('video'); edSession.segments = r.segments; edSession._restoredSegments = true; const segIdx = r.segmentIndex >= 0 ? r.segmentIndex : 0; const nextT = VED.sourceToTimeline(edSession.segments, segIdx, edSession.segments[segIdx].srcStart); edSeek(nextT); edSaveCurrentProject(); edSyncTimeline(); toast('Trimmed In.', 1400); } });
  if (edSetOutBtn) edSetOutBtn.addEventListener('click', () => { if (!edSession || !VED) return; edPause(); const r = VED.trimOutAtPlayhead(edSession.segments, edCurrentTime, edSession.source.duration); if (r.didChange) { VED.pushHistory(edSession); edRecordUndo('video'); edSession.segments = r.segments; edSession._restoredSegments = true; edSeek(Math.min(edCurrentTime, VED.getEditedDuration(edSession.segments))); edSaveCurrentProject(); edSyncTimeline(); toast('Trimmed Out.', 1400); } });
  if (edSplitBtn) edSplitBtn.addEventListener('click', () => { if (!edSession || !VED) return; edPause(); const r = VED.splitAtTime(edSession.segments, edCurrentTime); if (r.didSplit) { VED.pushHistory(edSession); edRecordUndo('video'); edSession.segments = r.segments; edSession.selectedSegmentIndex = r.splitIndex; edSession._restoredSegments = true; edSaveCurrentProject(); edSyncTimeline(); edRenderInspector(); toast('Split @ ' + VED.formatTimecode(edCurrentTime), 1400); } });
  if (edDelSegBtn) edDelSegBtn.addEventListener('click', () => { if (!edSession || !VED) return; edPause(); const r = VED.deleteSegment(edSession.segments, edSession.selectedSegmentIndex); if (r.didDelete) { VED.pushHistory(edSession); edRecordUndo('video'); edSession.segments = r.segments; edSession.selectedSegmentIndex = Math.max(0, Math.min(edSession.selectedSegmentIndex, edSession.segments.length - 1)); edSession._restoredSegments = true; const nextT = VED.sourceToTimeline(edSession.segments, edSession.selectedSegmentIndex, edSession.segments[edSession.selectedSegmentIndex].srcStart); edSeek(nextT); edSaveCurrentProject(); edSyncTimeline(); toast('Removed segment.', 1400); } });
  if (edSegChips) {
    edSegChips.addEventListener('click', (e) => {
      const chip = e.target.closest('[data-ed-seg]');
      if (!chip || !edSession || !VED) return;
      const idx = Number(chip.dataset.edSeg);
      const seg = edSession.segments[idx];
      if (!seg) return;
      edPause();
      edSession.selectedSegmentIndex = idx;
      edSeek(VED.sourceToTimeline(edSession.segments, idx, seg.srcStart));
    });
  }
  if (edResetBtn) edResetBtn.addEventListener('click', () => { if (!edSession || !VED) return; edPause(); VED.pushHistory(edSession); edRecordUndo('video'); edSession.segments = VED.createFullSegments(edSession.source.duration); edSession.selectedSegmentIndex = 0; edSession._restoredSegments = false; edSeek(0); edSaveCurrentProject(); edSyncTimeline(); toast('Reset cuts.', 1400); });

  // Single Export Button + Popover
  if (edExportBtn) edExportBtn.addEventListener('click', () => { if (edExportOpen) edCloseExportPop(); else edOpenExportPop(); });
  if (edExportName) {
    edExportName.addEventListener('input', () => { edExportNameDirty = true; });
    edExportName.addEventListener('keydown', (e) => { if (e.key === 'Enter' && edExportRunBtn && !edExportAbort && !edExportRunBtn.classList.contains('hidden') && !edExportRunBtn.disabled) { e.preventDefault(); edExportRunBtn.click(); } });
  }
  if (edExportPop) {
    edExportPop.addEventListener('change', (e) => {
      if (e.target && e.target.name === 'edExportFmt') {
        edExportFormat = (e.target.value === 'edl' || e.target.value === 'md') ? e.target.value : 'webm';
        edSavePrefs();
        edRefreshExportMeta();
      }
    });
  }
  if (edExportCopyBtn) {
    edExportCopyBtn.addEventListener('click', async () => {
      if (!edSession || !VED) return;
      const tlState = window.SFX_TIMELINE?.getState?.() || null;
      const md = VED.buildAgentSummaryMarkdown(edSession, tlState);
      try {
        await navigator.clipboard.writeText(md);
        edExportCopyBtn.textContent = 'Copied ✓';
        setTimeout(() => { if (edExportCopyBtn) edExportCopyBtn.textContent = 'Copy Summary'; }, 1600);
        toast('Copied Agent Mix Summary!', 2000);
      } catch (e) {
        VED.downloadAgentSummary(edSession, tlState, edExportName ? edExportName.value : edSession.source.name);
        toast('Downloaded Agent Mix Summary (.md).', 2000);
      }
    });
  }
  if (edExportCancelBtn) edExportCancelBtn.addEventListener('click', () => { if (edExportAbort) edExportAbort.abort(); });
  if (edExportRunBtn) {
    edExportRunBtn.addEventListener('click', async () => {
      if (!edSession || !VED) return;
      const baseName = edExportName && edExportName.value.trim() ? edExportName.value.trim() : edSession.source.name;
      const tlState = window.SFX_TIMELINE?.getState?.() || null;
      if (edExportFormat === 'edl') { const res = VED.downloadEDL(edSession, tlState, baseName); edCloseExportPop(); toast('Exported ' + res.filename, 2200); return; }
      if (edExportFormat === 'md') { const res = VED.downloadAgentSummary(edSession, tlState, baseName); edCloseExportPop(); toast('Exported ' + res.filename, 2200); return; }
      if (edExportAbort) return;
      edPause();
      edExportAbort = new AbortController();
      edExportRunBtn.classList.add('hidden');
      if (edExportCopyBtn) edExportCopyBtn.classList.add('hidden');
      if (edExportCancelBtn) edExportCancelBtn.classList.remove('hidden');
      if (edExportProgressWrap) edExportProgressWrap.classList.remove('hidden');
      if (edExportProgLabel) edExportProgLabel.textContent = 'Loading video…';
      if (edExportProgFill) edExportProgFill.style.width = '4%';
      if (edExportProgPct) edExportProgPct.textContent = '4%';
      if (edExportBtn) edExportBtn.classList.add('is-exporting');
      if (edExportBtnLabel) edExportBtnLabel.textContent = 'Exporting 4%';
      try {
        const res = await VED.exportWebM({
          session: edSession, timeline: window.SFX_TIMELINE, filename: baseName, signal: edExportAbort.signal,
          onProgress: (p, stage) => {
            const pct = Math.round(p * 100);
            if (stage && edExportProgLabel) edExportProgLabel.textContent = stage;
            if (edExportProgFill) edExportProgFill.style.width = pct + '%';
            if (edExportProgPct) edExportProgPct.textContent = pct + '%';
            if (edExportBtnLabel) edExportBtnLabel.textContent = 'Exporting ' + pct + '%';
          }
        });
        VED.triggerDownload(res.blob, res.filename);
        edCloseExportPop();
        toast('Exported ' + res.filename + ' (' + res.durationSec.toFixed(2) + 's)', 3000);
      } catch (err) {
        toast(err && err.message ? err.message : 'Export failed.', 3000);
      } finally {
        edExportAbort = null;
        edExportRunBtn.classList.remove('hidden');
        if (edExportCopyBtn) edExportCopyBtn.classList.remove('hidden');
        if (edExportCancelBtn) edExportCancelBtn.classList.add('hidden');
        if (edExportProgressWrap) edExportProgressWrap.classList.add('hidden');
        if (edExportBtn) edExportBtn.classList.remove('is-exporting');
        if (edExportBtnLabel) edExportBtnLabel.textContent = 'Export';
        edRefreshExportMeta();
      }
    });
  }

  // Conflict-free CapCut-style shortcuts (capture phase)
  function edIsEditableEl(el) {
    if (!el || el.nodeType !== 1) return false;
    if (el.isContentEditable || (el.closest && el.closest('[contenteditable="true"]'))) return true;
    const tag = el.tagName;
    return tag === 'TEXTAREA' || tag === 'SELECT' || (tag === 'INPUT' && el.type !== 'range');
  }
  function edHasSelectedSfxClip() {
    const st = window.SFX_TIMELINE?.getState?.();
    return !!(st && st.selectedClipIndex >= 0);
  }
  window.addEventListener('keydown', (e) => {
    if (!editorScreen || editorScreen.classList.contains('hidden')) return;
    if (e.key === 'Escape') {
      if (e._sfxHandled || (e.target && e.target.closest && e.target.closest('.ed-scrub-edit'))) return;
      const spyMod = document.getElementById('edStyleSpyModal');
      if (spyMod && !spyMod.classList.contains('hidden')) { e.preventDefault(); e._sfxHandled = true; spyMod.classList.add('hidden'); const sb = document.getElementById('edStyleSpyBtn'); if (sb) sb.focus(); return; }
      const scMod = document.getElementById('edShortcutsModal');
      if (scMod && !scMod.classList.contains('hidden')) { e.preventDefault(); e._sfxHandled = true; scMod.classList.add('hidden'); return; }
      if (typeof edActiveStudioDeck !== 'undefined' && edActiveStudioDeck) { e.preventDefault(); e._sfxHandled = true; edCloseStudioDeck(); return; }
      if (edExportOpen) { e.preventDefault(); e._sfxHandled = true; edCloseExportPop(true); return; }
      if (edVideosOpen) { e.preventDefault(); e._sfxHandled = true; edSetVideosMenuOpen(false); return; }
      if (window.SFX_SWARM && window.SFX_SWARM.getState && window.SFX_SWARM.getState().panelOpen) {
        e.preventDefault(); e._sfxHandled = true;
        window.SFX_SWARM.setPanelOpen(false);
        return;
      }
    }
    const spyModOpen = document.getElementById('edStyleSpyModal');
    const scModOpen = document.getElementById('edShortcutsModal');
    if (spyModOpen && !spyModOpen.classList.contains('hidden')) { trapDialogFocus(spyModOpen, e); return; }
    if (scModOpen && !scModOpen.classList.contains('hidden')) { trapDialogFocus(scModOpen, e); return; }
    if (typeof edActiveStudioDeck !== 'undefined' && edActiveStudioDeck && edStudioDeckBackdrop) { trapDialogFocus(edStudioDeckBackdrop, e); return; }
    if (edExportOpen && edExportPop && trapDialogFocus(edExportPop, e)) return;
    if (e._sfxHandled || e.defaultPrevented || e.isComposing || e.keyCode === 229) return;
    if ((binDialog && !binDialog.classList.contains('hidden')) || (packDialog && !packDialog.classList.contains('hidden')) || (ovSettingsDialog && !ovSettingsDialog.classList.contains('hidden'))) return;
    if (edIsEditableEl(e.target) || edIsEditableEl(document.activeElement)) return;
    const key = (e.key || '').toLowerCase();
    const hasPrimaryMod = (e.metaKey || e.ctrlKey) && !e.altKey;
    const hasNoMod = !e.metaKey && !e.ctrlKey && !e.altKey && !e.shiftKey;
    if (hasPrimaryMod && (key === 'z' || (!e.metaKey && key === 'y' && !e.shiftKey))) {
      e.preventDefault(); e._sfxHandled = true;
      if ((key === 'z' && e.shiftKey) || key === 'y') edPerformRedo(); else edPerformUndo();
      return;
    }
    if (e.key === '?' && !e.ctrlKey && !e.metaKey && !e.altKey) { e.preventDefault(); e._sfxHandled = true; edToggleShortcutsModal(); return; }
    if (!hasNoMod) return;
    if (e.code === 'Space') { e.preventDefault(); e._sfxHandled = true; if (!e.repeat && edSession) { edShuttleRate = 0; if (edPlaying) edPause(); else edPlay(); } return; }
    if (key === 'j' && edSession) { e.preventDefault(); e._sfxHandled = true; edPause(); edShuttleRate = -1; edSeek(Math.max(0, edCurrentTime - 0.5)); return; }
    if (key === 'k' && edSession) { e.preventDefault(); e._sfxHandled = true; edShuttleRate = 0; edPause(); return; }
    if (key === 'l' && edSession) {
      e.preventDefault(); e._sfxHandled = true;
      edShuttleRate = edShuttleRate >= 2 ? 1 : (edShuttleRate >= 1.5 ? 2 : (edShuttleRate >= 1 ? 1.5 : 1));
      edSession.playbackRate = edShuttleRate;
      edApplyVideoVisuals();
      if (!edPlaying) edPlay();
      toast('Shuttle ' + edShuttleRate + '×', 900);
      return;
    }
    if (key === 'b' && edSession && CC && CC.addMarker) {
      e.preventDefault(); e._sfxHandled = true;
      if (!e.repeat) edDropMarkerAtPlayhead();
      return;
    }
    if ((e.key === '[' || e.key === ']') && edSession && CC && CC.findAdjacentMarker) {
      e.preventDefault(); e._sfxHandled = true;
      const target = CC.findAdjacentMarker(edSession.markers, edCurrentTime, e.key === ']' ? 1 : -1);
      if (target) { edSeek(target.t); toast(target.label + ' @ ' + target.t.toFixed(2) + 's', 1000); }
      return;
    }
    if (key === 'f' && edSession) {
      e.preventDefault(); e._sfxHandled = true;
      if (!e.repeat) edToggleFreezeFrame();
      return;
    }
    if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
      if ((e.target && e.target.tagName === 'INPUT' && e.target.type === 'range') || (document.activeElement && document.activeElement.tagName === 'INPUT' && document.activeElement.type === 'range')) return;
      e.preventDefault(); e._sfxHandled = true;
      if (edSession) { edPause(); edSeek(edCurrentTime + (e.key === 'ArrowRight' ? 1 : -1) / (edSession.source.fps || 30)); }
      return;
    }
    if (key === 's') {
      e.preventDefault(); e._sfxHandled = true;
      if (!e.repeat) {
        if (edHasSelectedSfxClip() && window.SFX_TIMELINE.splitSelected) { window.SFX_TIMELINE.splitSelected(); edRenderInspector(); }
        else if (edSplitBtn && !edSplitBtn.disabled) edSplitBtn.click();
      }
      return;
    }
    if (key === 'i' || key === 'o') { e.preventDefault(); e._sfxHandled = true; if (!e.repeat) { const b = key === 'i' ? edSetInBtn : edSetOutBtn; if (b && !b.disabled) b.click(); } return; }
    if (key === 'm') {
      e.preventDefault(); e._sfxHandled = true;
      if (!e.repeat) {
        if (edHasSelectedSfxClip() && window.SFX_TIMELINE.toggleMuteSelected) { window.SFX_TIMELINE.toggleMuteSelected(); edRenderInspector(); }
        else if (edSession) { edSession.videoMuted = !edSession.videoMuted; edApplyAudioProps(); edSaveCurrentProject(); }
      }
      return;
    }
    if (e.key === 'Delete' || e.key === 'Backspace') {
      e.preventDefault(); e._sfxHandled = true;
      if (!e.repeat && edHasSelectedSfxClip()) {
        const st = window.SFX_TIMELINE.getState();
        const kf = st && st.selectedKeyframe;
        if (kf && kf.clipIndex >= 0 && kf.clipIndex === st.selectedClipIndex && kf.kfIndex >= 0 && window.SFX_TIMELINE.removeClipKeyframe) {
          window.SFX_TIMELINE.removeClipKeyframe(kf.clipIndex, kf.kfIndex);
        } else if (window.SFX_TIMELINE.deleteSelected) {
          window.SFX_TIMELINE.deleteSelected();
        }
        edRenderInspector();
      }
    }
  }, true);

  applyTheme(currentTheme());
  applyOvLayout();
  applyOvSidebarState();
  applyOvSfxState();
  applyOvVideoAudio();
  initAudio();
  restoreSavedPack();
  restoreSavedVideoStages();
  buildDots();
  buildFlaws();
  buildLikes();
  buildCriticScores();
  if (selectionScreen && !selectionScreen.classList.contains('hidden')) renderSelection();
  bindEvents();
  persist();
  renderSyncStatus();
  if (pendingRatings().length || sync.reportDirty) scheduleSync();

  window.showToast = toast;
  window.SFX_GET_CURRENT_SOUND = function() {
    const picks = stageStore(stageKey).picks || {};
    if (ovEventId && picks[ovEventId]) return picks[ovEventId];
    if (ovRows && ovRows.length) return ovRows[0];
    const s = state.session;
    return s && s.deck && s.deck[s.index] ? s.deck[s.index].sound : null;
  };

  if (window.SFX_TIMELINE && window.SFX_TIMELINE.init) {
    const tlContainer = document.getElementById('sfxTimeline');
    if (tlContainer) window.SFX_TIMELINE.init(tlContainer);
    if (window.SFX_TIMELINE.configureStageSync) {
      window.SFX_TIMELINE.configureStageSync({
        onSeekVideo: (t) => {
          if (editorScreen && !editorScreen.classList.contains('hidden')) {
            edPause({ fromTimeline: true });
            edSeek(t, { fromTimeline: true });
            return;
          }
          if (!trainerScreen.classList.contains('hidden')) {
            syncCaptionAnimationToTime(t, false);
            return;
          }
          ovPause({ fromTimeline: true });
          ovSeek(t, { fromTimeline: true });
        },
        onPlayVideo: (t) => {
          if (editorScreen && !editorScreen.classList.contains('hidden')) {
            if (!edPlaying && edSession && VED) {
              const total = VED.getEditedDuration(edSession.segments);
              if (t < total - 0.04) {
                edSeek(t, { fromTimeline: true });
                edPlay({ fromTimeline: true });
              } else {
                edSeek(total, { fromTimeline: true });
              }
            }
            return;
          }
          if (!trainerScreen.classList.contains('hidden')) {
            const st = window.SFX_TIMELINE.getState ? window.SFX_TIMELINE.getState() : null;
            const maxDur = (st && st.durationSec) || measureCaptionEndSec() + 0.5;
            if (t >= maxDur - 0.05) {
              if (window.SFX_TIMELINE.seek) window.SFX_TIMELINE.seek(0, { fromVideo: true });
              t = 0;
            }
            syncCaptionAnimationToTime(t, true);
            return;
          }
          if (!ovPlaying) {
            ovSeek(t, { fromTimeline: true });
            ovPlay({ fromTimeline: true });
          }
        },
        onPauseVideo: () => {
          if (editorScreen && !editorScreen.classList.contains('hidden')) {
            if (edPlaying) edPause({ fromTimeline: true });
            return;
          }
          if (!trainerScreen.classList.contains('hidden')) {
            syncCaptionAnimationToTime(null, false);
            return;
          }
          if (ovPlaying) ovPause({ fromTimeline: true });
        },
        getVideoTime: () => (editorScreen && !editorScreen.classList.contains('hidden')) ? (edPlaying ? edCurrentTime : null) : ((ovPlaying && ovReady() && !ovVideo.paused) ? ovVideo.currentTime : null),
        keepSelectionSelector: '#edInspector',
        onViewportSync: (info) => {
          if (!editorScreen || editorScreen.classList.contains('hidden')) return;
          if (edVideoTrackScroll && !edSyncingScroll && Math.abs(edVideoTrackScroll.scrollLeft - info.scrollLeft) > 1) {
            edSyncingScroll = true;
            edVideoTrackScroll.scrollLeft = info.scrollLeft;
            edSyncingScroll = false;
          }
          edRenderVideoTrack(info);
        },
        onWordDblClick: (w) => {
          if (!w || !window.SFX_TIMELINE || !window.SFX_TIMELINE.addClip) return;
          const sound = edPlayingPreviewSound || (window.SFX_GET_CURRENT_SOUND ? window.SFX_GET_CURRENT_SOUND() : null);
          if (!sound) { toast('Select or preview an SFX first, then double-click a word.', 1800); return; }
          const meta = (CATALOG.sounds && CATALOG.sounds[sound]) || null;
          const onsetSec = (meta && Number.isFinite(Number(meta.onsetSec))) ? Number(meta.onsetSec) : 0;
          const targetStart = Math.max(0, Math.round(((Number(w.start) || 0) - onsetSec) * 1000) / 1000);
          const roleTrack = (PB && edPipelineProject) ? PB.roleToTrackIndex(meta && meta.role, sound) : edFindFreeTrack(targetStart, meta ? meta.duration : 0.25);
          window.SFX_TIMELINE.addClip(sound, roleTrack, targetStart, { select: true, keepTrack: !!(PB && edPipelineProject) });
          edScheduleLint();
          edRenderInspector();
          toast('Onset-locked "' + ((meta && meta.label) || sound) + '" to "' + (w.w || '') + '" @ ' + targetStart.toFixed(2) + 's', 1800);
        },
        onClipSelect: () => {
          if (editorScreen && !editorScreen.classList.contains('hidden')) edRenderInspector();
        },
        onClipLiveUpdate: () => {
          if (editorScreen && !editorScreen.classList.contains('hidden')) edRenderInspector();
        },
        onClipChange: (info) => {
          if (editorScreen && !editorScreen.classList.contains('hidden')) {
            if (info && info.type === 'undo') {
              const li = edUndoLedger.lastIndexOf('sfx');
              if (li >= 0) { edUndoLedger.splice(li, 1); edRedoLedger.push('sfx'); }
            } else if (info && info.type === 'redo') {
              const ri = edRedoLedger.lastIndexOf('sfx');
              if (ri >= 0) { edRedoLedger.splice(ri, 1); edUndoLedger.push('sfx'); }
            } else if (info && info.type !== 'pipeline-load') {
              edRecordUndo('sfx');
              const byAgent = window.SFX_SWARM && typeof window.SFX_SWARM.isApplyingOp === 'function' && window.SFX_SWARM.isApplyingOp();
              if (!byAgent && window.SFX_SWARM && window.SFX_SWARM.lockClip && info.clip && (info.type === 'move' || info.type === 'gain' || info.type === 'trim' || info.type === 'fade' || info.type === 'mute' || info.type === 'replace')) {
                window.SFX_SWARM.lockClip(info.clip.eventId || info.clip.id);
              }
            }
            if (edPipelineProject || edInspTab === 'lint') edScheduleLint();
            edRenderInspector();
            if (edExportOpen) edRefreshExportMeta();
            return;
          }
          if (info && info.type === 'delete' && info.clip && info.clip.eventId) {
            const evId = info.clip.eventId;
            if (!Array.isArray(info.clips) || !info.clips.some(c => c.eventId === evId)) {
              delete stageStore(stageKey).picks[evId];
              renderOvCues();
              renderOvTiles();
            }
          } else if (info && info.type === 'reset') {
            stageStore(stageKey).picks = {};
            renderOvCues();
            renderOvTiles();
          }
          persist();
          renderStageChrome();
          renderStageReports();
        }
      });
    }
  }

  // ---------- Minimalist Collapsible Drawers, 1-Col Tile Expansion & Agent API ----------
  var edSlotsReady = false;
  const TILES_EXP_KEY = 'sfx-trainer-tiles-expanded';
  const ED_UI_KEY = 'sfx-trainer-ed-ui-v1';
  const ED_MOD_REGISTRY = {
    rig: { label: '2.5D Rig', cardId: 'edRigCard' },
    motion: { label: 'Motion & T1–T7', cardId: 'edTransformCard' },
    color: { label: 'Color & LUT', cardId: 'edColorGradeCard' },
    audio: { label: 'Voice DSP', cardId: 'edDspCard' },
    sfx: { label: 'SFX Library', cardId: 'edSfxCol' },
    scopes: { label: 'Scopes', cardId: 'edScopesCard' }
  };
  const ED_MOD_KEYS = Object.keys(ED_MOD_REGISTRY);
  function edDefaultSlotsForPage(page) {
    if (page === 'rig') return ['rig', 'color', 'motion', 'audio'];
    if (page === 'audio') return ['sfx', 'color', 'audio', 'rig'];
    return ['color', 'sfx', 'rig', 'motion'];
  }
  function edNormalizeSlots(arr, fallbackPage) {
    const def = edDefaultSlotsForPage(fallbackPage || 'edit');
    const out = [];
    const src = Array.isArray(arr) ? arr : def;
    for (let i = 0; i < 4; i++) {
      const k = String(src[i] || '');
      if (ED_MOD_REGISTRY[k] && !out.includes(k)) out.push(k);
    }
    for (const k of def.concat(ED_MOD_KEYS)) {
      if (out.length >= 4) break;
      if (!out.includes(k)) out.push(k);
    }
    return out.slice(0, 4);
  }
  const edUiPrefs = (() => {
    const def = { sfxOpen: true, sfxExpanded: false, inspOpen: true, inspPro: false, tlCompact: false, userToggledSfx: false, fullHeightMode: 'auto', stageSide: 'center', boxMode: '2', slots: edDefaultSlotsForPage('rig'), customSlots: false };
    try {
      const saved = JSON.parse(localStorage.getItem(ED_UI_KEY) || 'null');
      const merged = saved && typeof saved === 'object' ? Object.assign(def, saved) : def;
      merged.boxMode = merged.boxMode === '4' ? '4' : '2';
      merged.slots = edNormalizeSlots(merged.slots, 'rig');
      merged.customSlots = !!merged.customSlots;
      return merged;
    } catch (_) { return def; }
  })();

  function edIsPortraitActive() {
    const mode = edUiPrefs.fullHeightMode || 'auto';
    if (mode === 'on') return true;
    if (mode === 'off') return false;
    const am = (typeof ED_ASPECT_MODES !== 'undefined' && ED_ASPECT_MODES[edAspectIdx]) ? ED_ASPECT_MODES[edAspectIdx].id : 'orig';
    if (am === '9x16') return true;
    if (am === '16x9') return false;
    const src = edSession && edSession.source;
    const vw = (edVideo && edVideo.videoWidth) || (src && src.width) || 1080;
    const vh = (edVideo && edVideo.videoHeight) || (src && src.height) || 1920;
    return vh > vw * 1.05;
  }

  function edSyncPortraitStage() {
    if (!editorScreen) return;
    const on = edIsPortraitActive();
    editorScreen.classList.toggle('is-portrait-stage', on);
    const fhb = document.getElementById('edFullHeightBtn');
    if (fhb) {
      fhb.classList.toggle('is-on', on);
      fhb.setAttribute('aria-pressed', String(on));
      const m = edUiPrefs.fullHeightMode || 'auto';
      fhb.textContent = m === 'auto' ? (on ? 'Full H' : 'Wide') : (m === 'on' ? 'Full H*' : 'Wide*');
    }
    const wantSide = (edUiPrefs.stageSide === 'left' || edUiPrefs.stageSide === 'right') ? edUiPrefs.stageSide : 'center';
    const effSide = on ? wantSide : 'center';
    editorScreen.dataset.stageSide = effSide;
    const ssb = document.getElementById('edStageSideBtn');
    if (ssb) {
      ssb.disabled = !on;
      ssb.classList.toggle('is-on', effSide !== 'center');
      ssb.setAttribute('aria-pressed', String(effSide !== 'center'));
      const rectX = effSide === 'left' ? '1.5' : (effSide === 'right' ? '9.5' : '5.5');
      ssb.innerHTML = '<svg viewBox="0 0 16 12" fill="none" stroke="currentColor" stroke-width="1.3" aria-hidden="true"><rect x="1" y="1" width="14" height="10" rx="1.6"/><rect x="' + rectX + '" y="1.5" width="5" height="9" fill="currentColor" stroke="none"/></svg>';
      const lbl = effSide === 'left' ? 'Left full-height' : (effSide === 'right' ? 'Right full-height' : 'Center');
      ssb.setAttribute('aria-label', 'Stage position: ' + lbl + (on ? ' (click to cycle)' : ' (9:16 portrait videos only)'));
      ssb.title = on ? ('9:16 Stage: ' + lbl + ' — click to cycle Center → Left → Right') : 'Full-height Left/Right dock is available for 9:16 portrait videos';
    }
    edStampAgentState();
  }
  let tilesExpanded = (() => { try { return localStorage.getItem(TILES_EXP_KEY) === '1'; } catch (_) { return false; } })();

  function edGetPlanExportOpts() {
    if (!edSession) return {};
    return {
      videoAudio: {
        muted: !!edSession.videoMuted,
        volume: typeof edSession.videoVolume === 'number' ? edSession.videoVolume : 0.85,
        voice_fx: edSession.videoVoiceFx || 'none',
        dsp_chain: VDSP ? VDSP.cloneDsp(edDspChainState) : edDspChainState,
        keyframes: Array.isArray(edSession.videoKeyframes) ? edSession.videoKeyframes.slice() : []
      },
      grade: VED && VED.normalizeGrade ? VED.normalizeGrade(edSession.videoGrade) : edSession.videoGrade,
      mastering: { target_lufs: -16.0, true_peak_dbtp: -1.5 }
    };
  }

  function applyTilesExpanded(flag) {
    tilesExpanded = !!flag;
    try { localStorage.setItem(TILES_EXP_KEY, tilesExpanded ? '1' : '0'); } catch (_) {}
    const ovTiles = document.getElementById('ovTiles');
    const ovWork = document.getElementById('ovWork');
    const ovBody = document.getElementById('ovBody');
    const ovBtn = document.getElementById('ovTilesExpandBtn');
    const capTiles = document.getElementById('capTiles');
    const capWork = document.querySelector('.cap-work');
    const capBtn = document.getElementById('capTilesExpandBtn');
    if (ovTiles) ovTiles.classList.toggle('is-expanded', tilesExpanded);
    if (ovWork) ovWork.classList.toggle('is-tiles-expanded', tilesExpanded);
    if (ovBody) ovBody.classList.toggle('is-tiles-expanded', tilesExpanded);
    if (ovBtn) { ovBtn.setAttribute('aria-pressed', String(tilesExpanded)); ovBtn.setAttribute('aria-expanded', String(tilesExpanded)); }
    if (capTiles) capTiles.classList.toggle('is-expanded', tilesExpanded);
    if (capWork) capWork.classList.toggle('is-tiles-expanded', tilesExpanded);
    if (capBtn) { capBtn.setAttribute('aria-pressed', String(tilesExpanded)); capBtn.setAttribute('aria-expanded', String(tilesExpanded)); }
  }

  let edAgentStateTimer = 0;
  function edStampAgentState(immediate) {
    if (!editorScreen) return;
    const write = () => {
      edAgentStateTimer = 0;
      const tl = window.SFX_TIMELINE && window.SFX_TIMELINE.getState ? window.SFX_TIMELINE.getState() : null;
      const summary = {
        screen: !editorScreen.classList.contains('hidden') ? 'editor' : ((overlayScreen && !overlayScreen.classList.contains('hidden')) ? 'overlay' : 'other'),
        page: editorScreen.dataset.edPage || 'edit',
        t: Number(edCurrentTime || 0).toFixed(2),
        playing: !!edPlaying,
        clips: tl && Array.isArray(tl.clips) ? tl.clips.length : 0,
        pipeline: !!edPipelineProject,
        errors: edLastLintResult ? edLastLintResult.errors : 0,
        warnings: edLastLintResult ? edLastLintResult.warnings : 0,
        sfxOpen: edUiPrefs.sfxOpen,
        inspOpen: edUiPrefs.inspOpen,
        inspPro: edUiPrefs.inspPro,
        tlCompact: edUiPrefs.tlCompact,
        portraitStage: editorScreen.classList.contains('is-portrait-stage'),
        fullHeightMode: edUiPrefs.fullHeightMode || 'auto',
        boxMode: edUiPrefs.boxMode || '2',
        slots: edNormalizeSlots(edUiPrefs.slots, editorScreen.dataset.edPage || 'edit')
      };
      try { editorScreen.setAttribute('data-agent-state', JSON.stringify(summary)); } catch (_) {}
    };
    if (immediate) {
      if (edAgentStateTimer) { clearTimeout(edAgentStateTimer); edAgentStateTimer = 0; }
      write();
      return;
    }
    if (edAgentStateTimer) return;
    edAgentStateTimer = setTimeout(write, 120);
  }

  function edApplyUiState() {
    if (!editorScreen) return;
    editorScreen.classList.toggle('is-sfx-collapsed', !edUiPrefs.sfxOpen);
    editorScreen.classList.toggle('is-sfx-expanded', !!edUiPrefs.sfxOpen && !!edUiPrefs.sfxExpanded);
    const sfxCol = document.getElementById('edSfxCol');
    if (sfxCol) sfxCol.classList.toggle('is-expanded', !!edUiPrefs.sfxExpanded);
    editorScreen.classList.toggle('is-insp-collapsed', !edUiPrefs.inspOpen);
    editorScreen.classList.toggle('is-insp-pro', !!edUiPrefs.inspOpen && !!edUiPrefs.inspPro);
    editorScreen.classList.toggle('is-tl-compact', !!edUiPrefs.tlCompact);
    const sfxBtn = document.getElementById('edSfxToggleBtn');
    const sfxExpBtn = document.getElementById('edSfxExpandBtn');
    const inspBtn = document.getElementById('edInspTopBtn');
    const inspProBtn = document.getElementById('edInspProBtn');
    const tlBtn = document.getElementById('edTlCompactBtn');
    if (sfxBtn) { sfxBtn.setAttribute('aria-expanded', String(!!edUiPrefs.sfxOpen)); sfxBtn.textContent = edUiPrefs.sfxOpen ? '◀' : '▶'; }
    if (sfxExpBtn) { sfxExpBtn.setAttribute('aria-pressed', String(!!edUiPrefs.sfxExpanded)); sfxExpBtn.setAttribute('aria-expanded', String(!!edUiPrefs.sfxExpanded)); }
    if (inspBtn) { inspBtn.setAttribute('aria-expanded', String(!!edUiPrefs.inspOpen)); inspBtn.classList.toggle('is-on', !!edUiPrefs.inspOpen); }
    if (inspProBtn) { inspProBtn.setAttribute('aria-expanded', String(!!edUiPrefs.inspPro)); inspProBtn.classList.toggle('is-on', !!edUiPrefs.inspPro); inspProBtn.textContent = edUiPrefs.inspPro ? 'Compact' : 'Expand Pro'; }
    if (tlBtn) { tlBtn.setAttribute('aria-expanded', String(!edUiPrefs.tlCompact)); tlBtn.classList.toggle('is-on', !!edUiPrefs.tlCompact); }
    const boxMode = (edUiPrefs.boxMode === '4' && window.innerWidth > 900) ? '4' : '2';
    editorScreen.dataset.boxMode = boxMode;
    const bmBtn = document.getElementById('edBoxModeBtn');
    if (bmBtn) {
      bmBtn.classList.toggle('is-on', boxMode === '4');
      bmBtn.setAttribute('aria-pressed', String(boxMode === '4'));
      bmBtn.textContent = boxMode === '4' ? '4 Box' : '2|4';
    }
    if (edSlotsReady && typeof edSyncDesktopSlots === 'function') edSyncDesktopSlots();
    edSyncPortraitStage();
    edStampAgentState();
  }

  function edSetUiState(patch, opts) {
    if (!patch || typeof patch !== 'object') return edUiPrefs;
    for (const k of ['sfxOpen', 'sfxExpanded', 'inspOpen', 'inspPro', 'tlCompact', 'userToggledSfx', 'customSlots']) {
      if (k in patch) edUiPrefs[k] = !!patch[k];
    }
    if ('fullHeightMode' in patch && ['auto', 'on', 'off'].includes(patch.fullHeightMode)) {
      edUiPrefs.fullHeightMode = patch.fullHeightMode;
    }
    if ('stageSide' in patch && ['center', 'left', 'right'].includes(patch.stageSide)) {
      edUiPrefs.stageSide = patch.stageSide;
    }
    if ('boxMode' in patch && (patch.boxMode === '2' || patch.boxMode === '4' || patch.boxMode === 2 || patch.boxMode === 4)) {
      edUiPrefs.boxMode = String(patch.boxMode) === '4' ? '4' : '2';
    }
    if (Array.isArray(patch.slots)) {
      edUiPrefs.slots = edNormalizeSlots(patch.slots, edPage || 'edit');
      edUiPrefs.customSlots = true;
    }
    if (!(opts && opts.silentPersist)) {
      try { localStorage.setItem(ED_UI_KEY, JSON.stringify(edUiPrefs)); } catch (_) {}
    }
    edApplyUiState();
    return Object.assign({}, edUiPrefs);
  }

  const ovTilesExpandBtn = document.getElementById('ovTilesExpandBtn');
  const capTilesExpandBtn = document.getElementById('capTilesExpandBtn');
  if (ovTilesExpandBtn) ovTilesExpandBtn.addEventListener('click', () => applyTilesExpanded(!tilesExpanded));
  if (capTilesExpandBtn) capTilesExpandBtn.addEventListener('click', () => applyTilesExpanded(!tilesExpanded));
  const edSfxToggleBtn = document.getElementById('edSfxToggleBtn');
  const edSfxExpandBtn = document.getElementById('edSfxExpandBtn');
  const edInspTopBtn = document.getElementById('edInspTopBtn');
  const edInspProBtn = document.getElementById('edInspProBtn');
  const edTlCompactBtn = document.getElementById('edTlCompactBtn');
  const edFullHeightBtn = document.getElementById('edFullHeightBtn');
  if (edSfxToggleBtn) edSfxToggleBtn.addEventListener('click', () => edSetUiState({ sfxOpen: !edUiPrefs.sfxOpen, userToggledSfx: true }));
  if (edSfxExpandBtn) edSfxExpandBtn.addEventListener('click', () => edSetUiState({ sfxOpen: true, sfxExpanded: !edUiPrefs.sfxExpanded, userToggledSfx: true }));
  if (edInspTopBtn) edInspTopBtn.addEventListener('click', () => edSetUiState({ inspOpen: !edUiPrefs.inspOpen }));
  if (edInspProBtn) edInspProBtn.addEventListener('click', () => edSetUiState({ inspOpen: true, inspPro: !edUiPrefs.inspPro }));
  if (edTlCompactBtn) edTlCompactBtn.addEventListener('click', () => edSetUiState({ tlCompact: !edUiPrefs.tlCompact }));
  if (edFullHeightBtn) edFullHeightBtn.addEventListener('click', () => {
    const next = edIsPortraitActive() ? 'off' : 'on';
    edSetUiState({ fullHeightMode: next });
  });
  const edStageSideBtn = document.getElementById('edStageSideBtn');
  if (edStageSideBtn) edStageSideBtn.addEventListener('click', () => {
    if (!edIsPortraitActive()) return;
    const cur = edUiPrefs.stageSide || 'center';
    const next = cur === 'center' ? 'left' : (cur === 'left' ? 'right' : 'center');
    edSetUiState({ stageSide: next });
  });
  const edBoxModeBtn = document.getElementById('edBoxModeBtn');
  if (edBoxModeBtn) edBoxModeBtn.addEventListener('click', () => {
    const next = edUiPrefs.boxMode === '4' ? '2' : '4';
    const nextSlots = edUiPrefs.customSlots ? edUiPrefs.slots : edDefaultSlotsForPage(edPage || 'rig');
    edSetUiState({ boxMode: next, slots: nextSlots, inspOpen: true, sfxOpen: true });
    if (typeof edSyncRigOverlay === 'function') edSyncRigOverlay();
  });
  applyTilesExpanded(tilesExpanded);
  edApplyUiState();

  function edRegisterAgentApiHost() {
    if (!window.SFX_AGENT_API || typeof window.SFX_AGENT_API.registerHost !== 'function') return;
    window.SFX_AGENT_API.registerHost({
      swarm: window.SFX_SWARM || null,
      getState: () => {
        const tl = window.SFX_TIMELINE && window.SFX_TIMELINE.getState ? window.SFX_TIMELINE.getState() : null;
        return {
          screen: (editorScreen && !editorScreen.classList.contains('hidden')) ? 'editor' : ((!overlayScreen.classList.contains('hidden')) ? 'overlay' : 'home'),
          page: (editorScreen && editorScreen.dataset.edPage) || 'edit',
          playback: { currentTime: Number(edCurrentTime) || 0, playing: !!edPlaying, rate: edSession ? edSession.playbackRate : 1 },
          source: edSession ? { id: edSession.source.id, name: edSession.source.name, duration: edSession.source.duration, width: edSession.source.width, height: edSession.source.height, fps: edSession.source.fps } : null,
          segments: edSession ? edSession.segments : [],
          videoTransform: edSession ? edSession.videoTransform : null,
          videoGrade: edSession ? edSession.videoGrade : null,
          videoVoiceFx: edSession ? (edSession.videoVoiceFx || 'none') : 'none',
          timeline: tl,
          pipeline: edPipelineProject ? { sourceName: edPipelineProject.sourceName, fps: edPipelineProject.fps, durationSec: edPipelineProject.durationSec, clipCount: edPipelineProject.clips ? edPipelineProject.clips.length : 0 } : null,
          lint: edLastLintResult,
          swarm: window.SFX_SWARM && window.SFX_SWARM.getState ? window.SFX_SWARM.getState() : null,
          ui: Object.assign({ tilesExpanded }, edUiPrefs, { availableModules: ED_MOD_KEYS })
        };
      },
      setView: (opts) => {
        if (opts.screen === 'editor') showEditor();
        else if (opts.screen === 'overlay' && typeof showStage === 'function') showStage('overlay');
        else if (opts.screen === 'captions' && typeof showTrainer === 'function') showTrainer();
        else if (opts.screen === 'home') showStart();
        if (opts.page && typeof edSetPage === 'function') edSetPage(opts.page);
        if (opts.tilesExpanded != null) applyTilesExpanded(opts.tilesExpanded);
        edSetUiState(opts);
        if (typeof edSyncRigOverlay === 'function') edSyncRigOverlay();
        edStampAgentState(true);
        return { ui: Object.assign({ tilesExpanded }, edUiPrefs, { availableModules: ED_MOD_KEYS }), page: (editorScreen && editorScreen.dataset.edPage) || 'edit' };
      },
      loadPipeline: (opts) => {
        if (opts.plan) edPipelineRawPlan = opts.plan;
        if (opts.words) edPipelineRawWords = opts.words;
        if (opts.swarmJsonl && window.SFX_SWARM && window.SFX_SWARM.loadJsonlText) {
          window.SFX_SWARM.loadJsonlText(opts.swarmJsonl, 'agent-api');
        }
        edActivatePipelineProject({ skipClips: !opts.plan });
        edStampAgentState();
        return { loaded: !!(opts.plan || opts.words), lint: edLastLintResult };
      },
      isProjectLocked: () => !!(edSession && edSession.qaApproved),
      isClipLocked: (cid) => !!(window.SFX_SWARM && window.SFX_SWARM.isLocked && window.SFX_SWARM.isLocked(cid)),
      withAgentGuard: (fn) => {
        if (window.SFX_SWARM && window.SFX_SWARM.setApplyOps) {
          const prev = window.SFX_SWARM.getState().applyOps;
          window.SFX_SWARM.setApplyOps(true);
          try { fn(); } finally { window.SFX_SWARM.setApplyOps(prev); }
        } else fn();
      },
      captureSnapshot: () => {
        const tl = window.SFX_TIMELINE && window.SFX_TIMELINE.getState ? window.SFX_TIMELINE.getState() : null;
        return {
          uiLayout: {
            boxMode: edUiPrefs.boxMode === '4' ? '4' : '2',
            slots: Array.isArray(edUiPrefs.slots) ? edUiPrefs.slots.slice() : [],
            customSlots: !!edUiPrefs.customSlots
          },
          clips: tl && Array.isArray(tl.clips) ? JSON.parse(JSON.stringify(tl.clips)) : [],
          duration: tl ? tl.stageDuration : 0,
          fps: tl ? tl.stageFps : 30,
          session: edSession ? {
            videoTransform: JSON.parse(JSON.stringify(edSession.videoTransform || {})),
            videoGrade: JSON.parse(JSON.stringify(edSession.videoGrade || {})),
            compositing: JSON.parse(JSON.stringify(edSession.compositing || {})),
            transition: JSON.parse(JSON.stringify(edSession.transition || {})),
            speedCurve: edSession.speedCurve || 'normal',
            ducking: JSON.parse(JSON.stringify(edSession.ducking || {})),
            markers: JSON.parse(JSON.stringify(edSession.markers || [])),
            capStyle: edSession.capStyle || 'bold-capcut',
            captionBandY: Number.isFinite(edSession.captionBandY) ? edSession.captionBandY : 0.54,
            emphasisInk: edSession.emphasisInk || '',
            pitchSemitones: Number.isFinite(edSession.pitchSemitones) ? edSession.pitchSemitones : 0,
            fadeCurve: edSession.fadeCurve || 'linear',
            playbackRate: edSession.playbackRate || 1,
            videoMuted: !!edSession.videoMuted,
            videoVolume: edSession.videoVolume,
            videoVoiceFx: edSession.videoVoiceFx || 'none',
            segments: JSON.parse(JSON.stringify(edSession.segments || []))
          } : null
        };
      },
      restoreSnapshot: (snap) => {
        if (!snap) return;
        if (snap.uiLayout && typeof edSetUiState === 'function') {
          edSetUiState({
            boxMode: snap.uiLayout.boxMode,
            slots: snap.uiLayout.slots,
            customSlots: !!snap.uiLayout.customSlots
          });
        }
        if (snap.session && edSession) {
          edSession.videoTransform = snap.session.videoTransform;
          edSession.videoGrade = snap.session.videoGrade;
          if (snap.session.compositing) edSession.compositing = snap.session.compositing;
          if (snap.session.transition) edSession.transition = snap.session.transition;
          if (snap.session.speedCurve) edSession.speedCurve = snap.session.speedCurve;
          if (snap.session.ducking) edSession.ducking = snap.session.ducking;
          if (Array.isArray(snap.session.markers)) edSession.markers = snap.session.markers;
          if (snap.session.capStyle) edSession.capStyle = snap.session.capStyle;
          if (Number.isFinite(snap.session.captionBandY)) edSession.captionBandY = snap.session.captionBandY;
          if (typeof snap.session.emphasisInk === 'string') edSession.emphasisInk = snap.session.emphasisInk;
          if (Number.isFinite(snap.session.pitchSemitones)) edSession.pitchSemitones = snap.session.pitchSemitones;
          if (snap.session.fadeCurve) edSession.fadeCurve = snap.session.fadeCurve;
          edSession.playbackRate = snap.session.playbackRate;
          edSession.videoMuted = snap.session.videoMuted;
          edSession.videoVolume = snap.session.videoVolume;
          edSession.videoVoiceFx = snap.session.videoVoiceFx;
          edSession.segments = snap.session.segments;
          edLastCompKey = ''; edLastGradedKey = ''; edLastGradedTime = -1;
          edApplyAudioProps();
          edApplyVideoVisuals();
          edRenderLiveOverlays(edCurrentTime);
          edRenderVideoTrack();
          edApplyLiveVideoVoiceFx(edSession.videoVoiceFx || 'none', { skipResume: true });
        }
        if (Array.isArray(snap.clips) && window.SFX_TIMELINE && window.SFX_TIMELINE.loadPipelineClips) {
          window.SFX_TIMELINE.loadPipelineClips(snap.clips, snap.duration || 12, snap.fps || 30);
        }
        edRenderInspector();
        edSaveCurrentProject();
        edStampAgentState();
      },
      executeOp: (ev) => {
        const tl = window.SFX_TIMELINE;
        const p = ev.payload || {};
        if (ev.op === 'lock_clip' && ev.clipId && window.SFX_SWARM && window.SFX_SWARM.lockClip) {
          window.SFX_SWARM.lockClip(ev.clipId);
          return { applied: true, action: 'lock_clip' };
        }
        if (ev.op === 'unlock_clip' && ev.clipId && window.SFX_SWARM && window.SFX_SWARM.unlockClip) {
          window.SFX_SWARM.unlockClip(ev.clipId);
          return { applied: true, action: 'unlock_clip' };
        }
        if ((ev.op === 'set_grade' || ev.op === 'set_lut') && edSession) {
          const base = VED && VED.normalizeGrade ? VED.normalizeGrade(edSession.videoGrade) : Object.assign({}, ED_GRADE_LUTS.clean);
          const preset = p.preset || (typeof p.lut === 'string' && ED_GRADE_LUTS[p.lut] ? p.lut : '');
          const cleanP = Object.assign({}, p);
          if (typeof cleanP.lut === 'string') cleanP.lut = base.lut || null;
          if (cleanP.warm != null && cleanP.sepia == null) cleanP.sepia = Number(cleanP.warm);
          const next = (preset && ED_GRADE_LUTS[preset]) ? Object.assign({}, base, ED_GRADE_LUTS[preset], cleanP, { preset }) : Object.assign({}, base, cleanP);
          edSession.videoGrade = VED && VED.normalizeGrade ? VED.normalizeGrade(next) : next;
          edApplyVideoVisuals();
          edSaveCurrentProject();
          return { applied: true, action: ev.op };
        }
        if ((ev.op === 'set_transform' || ev.op === 'camera_kf') && edSession) {
          const next = Object.assign({}, edSession.videoTransform || { scale: 1, panX: 0, panY: 0, rotateDeg: 0 });
          if (p.zoom != null || p.scale != null) next.scale = Number(p.zoom != null ? p.zoom : p.scale);
          if (p.panX != null) next.panX = Number(p.panX);
          if (p.panY != null) next.panY = Number(p.panY);
          if (p.rotateDeg != null) next.rotateDeg = Number(p.rotateDeg);
          edSession.videoTransform = next;
          edApplyVideoVisuals();
          return { applied: true, action: ev.op };
        }
        if (ev.op === 'set_speed' && edSession && Number.isFinite(Number(p.speed != null ? p.speed : p.playbackRate))) {
          edSession.playbackRate = Math.max(0.5, Math.min(2, Number(p.speed != null ? p.speed : p.playbackRate)));
          edApplyVideoVisuals();
          return { applied: true, action: 'set_speed' };
        }
        if (ev.op === 'set_compositing' && edSession && CC && CC.normalizeCompositing) {
          edSession.compositing = CC.normalizeCompositing(Object.assign({}, edSession.compositing || {}, p));
          edApplyVideoVisuals();
          return { applied: true, action: 'set_compositing' };
        }
        if (ev.op === 'set_transition' && edSession && CC && CC.normalizeTransition) {
          edSession.transition = CC.normalizeTransition(Object.assign({}, edSession.transition || {}, p));
          edApplyVideoVisuals();
          return { applied: true, action: 'set_transition' };
        }
        if (ev.op === 'set_speed_curve' && edSession && CC && CC.normalizeSpeedCurveId) {
          edSession.speedCurve = CC.normalizeSpeedCurveId(p.curve || p.id || p.speedCurve);
          edSyncCapcutControlsUi();
          return { applied: true, action: 'set_speed_curve' };
        }
        if (ev.op === 'set_caption_style' && edSession && CC && CC.normalizeCaptionStyle) {
          if (p.style || p.id || p.capStyle) edSession.capStyle = CC.normalizeCaptionStyle(p.style || p.id || p.capStyle);
          if (Number.isFinite(Number(p.bandY != null ? p.bandY : p.captionBandY))) {
            edSession.captionBandY = Math.max(0.1, Math.min(0.9, Number(p.bandY != null ? p.bandY : p.captionBandY)));
          }
          edSyncCapcutControlsUi(); edRenderLiveOverlays(edCurrentTime);
          return { applied: true, action: 'set_caption_style' };
        }
        if (ev.op === 'set_ducking' && edSession && CC && CC.normalizeDucking) {
          edSession.ducking = CC.normalizeDucking(Object.assign({}, edSession.ducking || {}, p));
          edSyncCapcutControlsUi();
          return { applied: true, action: 'set_ducking' };
        }
        if (ev.op === 'add_marker' && edSession && CC && CC.addMarker) {
          const mt = Number(p.t != null ? p.t : edCurrentTime);
          const lbl = String(p.label || '');
          const exists = Array.isArray(edSession.markers) && edSession.markers.some(m => Math.abs((Number(m.t) || 0) - mt) < 0.05 && String(m.label || '') === lbl);
          if (!exists) edSession.markers = CC.addMarker(edSession.markers, mt, p.label, p.color);
          edRenderMarkersUi(); edRenderVideoTrack();
          return { applied: true, action: exists ? 'dedup-marker' : 'add_marker' };
        }
        if (ev.op === 'sync_plan' && p && typeof p === 'object') {
          const ok = edApplySyncPlan(p, { autoApply: true });
          return { applied: ok, action: ok ? 'sync_plan' : 'buffered_sync_plan' };
        }
        if (ev.op === 'set_video_audio' && edSession) {
          if (p.muted != null) edSession.videoMuted = !!p.muted;
          if (p.volume != null && Number.isFinite(Number(p.volume))) edSession.videoVolume = Math.max(0, Math.min(1, Number(p.volume)));
          if (p.voiceFx || p.voice_fx) {
            edSession.videoVoiceFx = String(p.voiceFx || p.voice_fx);
            edApplyLiveVideoVoiceFx(edSession.videoVoiceFx, { skipResume: true });
          }
          edApplyAudioProps();
          return { applied: true, action: 'set_video_audio' };
        }
        if (ev.op === 'split_video' && edSession && VED && VED.splitSegmentAt) {
          const t = Number(p.time != null ? p.time : edCurrentTime);
          const ok = VED.splitSegmentAt(edSession, t);
          if (ok) { edSyncTimeline(); edRenderVideoTrack(); return { applied: true, action: 'split_video' }; }
          return { applied: false, reason: 'split-out-of-range' };
        }
        if (ev.op === 'seek') {
          const t = Number(p.time != null ? p.time : (ev.anchor && ev.anchor.time));
          if (Number.isFinite(t)) { edSeek(t); return { applied: true, action: 'seek' }; }
          return { applied: false, reason: 'invalid-time' };
        }
        if (ev.op === 'set_workspace_modules') {
          const patch = {};
          if (p.boxMode === '2' || p.boxMode === '4' || p.boxMode === 2 || p.boxMode === 4) patch.boxMode = String(p.boxMode);
          if (Array.isArray(p.slots)) patch.slots = p.slots;
          if (p.resetSlots) patch.customSlots = false;
          edSetUiState(Object.assign({ inspOpen: true, sfxOpen: true }, patch));
          if (typeof edSyncRigOverlay === 'function') edSyncRigOverlay();
          return { applied: true, action: 'set_workspace_modules' };
        }
        if (ev.op === 'set_rig_angle') {
          const ang = String(p.angle || '').toUpperCase();
          if (ED_RIG_ANGLES[ang]) {
            edRigAngle = ang;
            document.querySelectorAll('[data-rig-angle]').forEach(x => x.classList.toggle('is-active', x.dataset.rigAngle === ang));
            if (typeof edApplyRigPreset === 'function') edApplyRigPreset();
            if (typeof edMaybeFocusSwarmModule === 'function') edMaybeFocusSwarmModule('rig');
            return { applied: true, action: 'set_rig_angle' };
          }
          return { applied: false, reason: 'invalid-angle' };
        }
        if (ev.op === 'set_rig_curve') {
          const crv = String(p.curve || '').toUpperCase();
          if (ED_RIG_CURVES[crv]) {
            edRigCurve = crv;
            document.querySelectorAll('[data-rig-curve]').forEach(x => x.classList.toggle('is-active', x.dataset.rigCurve === crv));
            if (typeof edApplyRigPreset === 'function') edApplyRigPreset({ keepManual: true });
            if (typeof edMaybeFocusSwarmModule === 'function') edMaybeFocusSwarmModule('motion');
            return { applied: true, action: 'set_rig_curve' };
          }
          return { applied: false, reason: 'invalid-curve' };
        }
        if (ev.op === 'set_dsp' && edDspChainState && VDSP) {
          if (Number.isFinite(Number(p.hpfHz))) edDspChainState.hpfHz = Math.max(40, Math.min(200, Number(p.hpfHz)));
          if (p.denoise && typeof p.denoise === 'object') edDspChainState.denoise = Object.assign({}, edDspChainState.denoise, p.denoise);
          if (p.deesser && typeof p.deesser === 'object') edDspChainState.deesser = Object.assign({}, edDspChainState.deesser, p.deesser);
          if (p.multiband && typeof p.multiband === 'object') edDspChainState.multiband = Object.assign({}, edDspChainState.multiband, p.multiband);
          if (p.reverb && typeof p.reverb === 'object') edDspChainState.reverb = Object.assign({}, edDspChainState.reverb, p.reverb);
          if (Array.isArray(p.eq)) {
            p.eq.forEach((v, i) => {
              if (edDspChainState.eq && edDspChainState.eq[i] && Number.isFinite(Number(v))) {
                edDspChainState.eq[i].g = Math.max(-12, Math.min(12, Number(v)));
              }
            });
          }
          if (typeof p.enabled === 'boolean') edDspChainState.enabled = p.enabled;
          if (typeof edSyncDspUi === 'function') edSyncDspUi();
          if (typeof edRenderEqCurveSvg === 'function') edRenderEqCurveSvg();
          if (typeof edMaybeFocusSwarmModule === 'function') edMaybeFocusSwarmModule('audio');
          if (edSession) edSaveCurrentProject();
          return { applied: true, action: 'set_dsp' };
        }
        if (ev.op === 'trim_video' && edSession) {
          if (Number.isFinite(Number(p.inTime))) edSeek(Number(p.inTime));
          return { applied: true, action: 'trim_video' };
        }
        if (ev.op === 'set_voice_fx' && !ev.clipId && edSession) {
          edSession.videoVoiceFx = String(p.voiceFx || p.voice_fx || p.preset || 'none');
          edApplyLiveVideoVoiceFx(edSession.videoVoiceFx, { skipResume: true });
          return { applied: true, action: 'set_video_voice_fx' };
        }
        if (tl) {
          const st = tl.getState ? tl.getState() : { clips: [] };
          const clips = st.clips || [];
          const findIdx = () => (window.SFX_SWARM && window.SFX_SWARM.findClipIndex) ? window.SFX_SWARM.findClipIndex(clips, ev.clipId, p) : -1;
          if (ev.op === 'add_cue') {
            const cueFile = String(p.file || p.soundId || p.path || p.id || '').trim();
            if (!cueFile) return { applied: false, reason: 'missing-cue-file' };
            const t = Number(p.t != null ? p.t : (ev.anchor && ev.anchor.time)) || 0;
            const trk = PB ? PB.roleToTrackIndex(p.role, cueFile) : ((ev.anchor && ev.anchor.track) || 0);
            const ex = findIdx();
            if (ex >= 0 && typeof tl.replaceClip === 'function') {
              tl.replaceClip(ex, cueFile, { startTime: t, track: trk, gainDb: p.fader_db != null ? Number(p.fader_db) : undefined, role: p.role });
              const updated = (tl.getState && tl.getState().clips && tl.getState().clips[ex]) || {};
              return { applied: true, action: 'dedup-update', file: cueFile, startTime: updated.startTime != null ? updated.startTime : t, track: updated.track != null ? updated.track : trk };
            }
            const beforeLen = clips.length;
            tl.addClip(cueFile, trk, t, { gainDb: p.fader_db != null ? Number(p.fader_db) : -6.5, eventId: ev.clipId || undefined, keepTrack: true });
            const nextClips = (tl.getState && tl.getState().clips) || [];
            const added = nextClips.length > beforeLen ? nextClips[nextClips.length - 1] : null;
            const actualStart = added && Number.isFinite(Number(added.startTime)) ? Number(added.startTime) : t;
            const actualTrack = added && Number.isFinite(Number(added.track)) ? Number(added.track) : trk;
            return { applied: true, action: 'add_cue', file: cueFile, startTime: actualStart, track: actualTrack, displaced: Math.abs(actualStart - t) > 0.02 };
          }
          const idx = findIdx();
          if (idx >= 0) {
            if ((ev.op === 'replace_cue' || ev.op === 'swap_cue') && p.file && tl.replaceClip) {
              tl.replaceClip(idx, p.file, { track: p.role && PB ? PB.roleToTrackIndex(p.role, p.file) : undefined, gainDb: p.fader_db != null ? Number(p.fader_db) : undefined, role: p.role });
              return { applied: true, action: ev.op };
            }
            if (ev.op === 'move_cue' && tl.moveClip) {
              tl.moveClip(idx, Number(p.t != null ? p.t : (ev.anchor && ev.anchor.time)), (ev.anchor && typeof ev.anchor.track === 'number') ? ev.anchor.track : undefined, { keepTrack: true });
              return { applied: true, action: 'move_cue' };
            }
            if (ev.op === 'delete_cue' && tl.removeClip) { tl.removeClip(idx); return { applied: true, action: 'delete_cue' }; }
            if (ev.op === 'set_gain' && tl.setClipGain) { tl.setClipGain(idx, Number(p.fader_db != null ? p.fader_db : p.gainDb)); return { applied: true, action: 'set_gain' }; }
            if (ev.op === 'set_fade' && tl.setClipFades) {
              const cur = clips[idx] || {};
              tl.setClipFades(idx, p.fadeInMs != null ? p.fadeInMs : (p.fade_in_ms != null ? p.fade_in_ms : cur.fadeInMs), p.fadeOutMs != null ? p.fadeOutMs : (p.fade_out_ms != null ? p.fade_out_ms : cur.fadeOutMs));
              return { applied: true, action: 'set_fade' };
            }
            if (ev.op === 'mute_cue' && tl.setClipMuted) { tl.setClipMuted(idx, p.muted !== false); return { applied: true, action: 'mute_cue' }; }
            if (ev.op === 'set_voice_fx' && tl.setClipVoiceFx) { tl.setClipVoiceFx(idx, String(p.voiceFx || p.voice_fx || p.preset || 'none')); return { applied: true, action: 'set_voice_fx' }; }
          }
        }
        return { applied: false, reason: 'unsupported-or-clip-not-found' };
      },
      recordBatchUndo: () => edRecordUndo('agent-batch'),
      afterBatch: () => {
        edScheduleLint(true);
        edRenderInspector();
        edSaveCurrentProject();
        if (edExportOpen) edRefreshExportMeta();
        edStampAgentState();
      },
      captureWatchSheet: (opts) => edCaptureWatchSheet(opts),
      runLint: () => {
        edScheduleLint(true);
        return edLastLintResult;
      },
      exportBundle: () => {
        const tlState = window.SFX_TIMELINE && window.SFX_TIMELINE.getState ? window.SFX_TIMELINE.getState() : { clips: [], tracks: [] };
        return {
          planJson: (PB && edPipelineProject) ? PB.exportPlanJson(edPipelineProject, tlState, edGetPlanExportOpts()) : null,
          edlJson: (VED && edSession) ? VED.buildEDL(edSession, tlState) : null,
          mixSummaryMd: (VED && edSession) ? VED.buildAgentSummaryMarkdown(edSession, tlState) : '',
          lint: edLastLintResult
        };
      }
    });
  }
  function edSyncRigOverlay() {
    const ov = document.getElementById('edRigOverlay');
    const pathEl = document.getElementById('edRigDriftPath');
    const sEl = document.getElementById('edRigDriftStart');
    const mEl = document.getElementById('edRigDriftMid');
    const eEl = document.getElementById('edRigDriftEnd');
    const badge = document.getElementById('edRigOverlayBadge');
    const lbl = document.getElementById('edRigActiveLbl');
    const kfMeta = document.getElementById('edRigKfMeta');
    const show = (edPage === 'rig') || (window.innerWidth <= 900 && edMobileTab === 'rig');
    if (ov) ov.classList.toggle('hidden', !show);
    const labelTxt = 'Angle ' + edRigAngle + ' · ' + edRigCurve;
    if (badge) badge.textContent = labelTxt;
    if (lbl) lbl.textContent = edRigAngle + ' · ' + edRigCurve;
    if (kfMeta && edSession) {
      const n = Array.isArray(edSession.videoKeyframes) ? edSession.videoKeyframes.length : 0;
      kfMeta.textContent = n + ' camera keyframe' + (n === 1 ? '' : 's') + ' saved';
    }
    const graphSvg = document.getElementById('edRigCurveGraph');
    const effAngle = (typeof edRigHoverAngle !== 'undefined' && edRigHoverAngle) ? edRigHoverAngle : edRigAngle;
    const effCurve = (typeof edRigHoverCurve !== 'undefined' && edRigHoverCurve) ? edRigHoverCurve : edRigCurve;
    const angNames = { A: 'Wide', B: 'Med', C: 'Left', D: 'Right', E: 'Close', F: 'Tilt' };
    const graphPaths = {
      T1: { d: 'M 28 12 L 28 208', fill: 'M 28 12 L 28 208 L 8 208 L 8 12 Z', s: [28, 12], e: [28, 208], lbl: 'Hold · Static frame' },
      T2: { d: 'M 14 12 L 48 208', fill: 'M 14 12 L 48 208 L 8 208 L 8 12 Z', s: [14, 12], e: [48, 208], lbl: 'Linear Push · Constant' },
      T3: { d: 'M 14 12 Q 52 56 48 208', fill: 'M 14 12 Q 52 56 48 208 L 8 208 L 8 12 Z', s: [14, 12], e: [48, 208], lbl: 'Tilt Ease-Out' },
      T4: { d: 'M 12 12 Q 14 132 50 208', fill: 'M 12 12 Q 14 132 50 208 L 8 208 L 8 12 Z', s: [12, 12], e: [50, 208], lbl: 'Punch Ease-In' },
      T5: { d: 'M 46 12 Q 12 104 22 208', fill: 'M 46 12 Q 12 104 22 208 L 8 208 L 8 12 Z', s: [46, 12], e: [22, 208], lbl: 'Pan Left Glide' },
      T6: { d: 'M 16 12 Q 50 104 38 208', fill: 'M 16 12 Q 50 104 38 208 L 8 208 L 8 12 Z', s: [16, 12], e: [38, 208], lbl: 'Pan Right Glide' },
      T7: { d: 'M 22 12 C 54 68 8 148 38 208', fill: 'M 22 12 C 54 68 8 148 38 208 L 8 208 L 8 12 Z', s: [22, 12], e: [38, 208], lbl: 'S-Curve Drift' }
    };
    const gp = graphPaths[effCurve] || graphPaths.T1;
    const curveLblEl = document.getElementById('edRigCurveLbl');
    if (curveLblEl) curveLblEl.textContent = effCurve + ' · ' + gp.lbl;
    const stageBadge = document.getElementById('edRigStageBadge');
    if (stageBadge) {
      const crv = ED_RIG_CURVES[effCurve] || ED_RIG_CURVES.T1;
      stageBadge.textContent = effAngle + ' · ' + (angNames[effAngle] || '') + ' → ' + effCurve + ' ' + crv.label;
    }
    if (graphSvg) {
      graphSvg.innerHTML =
        '<defs><linearGradient id="edRigGrad" x1="0" y1="0" x2="1" y2="0"><stop offset="0%" stop-color="#7C3AED" stop-opacity="0.06"/><stop offset="100%" stop-color="#7C3AED" stop-opacity="0.34"/></linearGradient></defs>' +
        '<line x1="16" y1="12" x2="16" y2="208" stroke="rgba(168,85,247,0.16)" stroke-dasharray="3 3" vector-effect="non-scaling-stroke"/>' +
        '<line x1="30" y1="12" x2="30" y2="208" stroke="rgba(168,85,247,0.16)" stroke-dasharray="3 3" vector-effect="non-scaling-stroke"/>' +
        '<line x1="44" y1="12" x2="44" y2="208" stroke="rgba(168,85,247,0.16)" stroke-dasharray="3 3" vector-effect="non-scaling-stroke"/>' +
        '<line id="edRigPlayLine" x1="4" y1="12" x2="56" y2="12" stroke="rgba(233,213,255,0.5)" stroke-width="1.2" stroke-dasharray="2 2" vector-effect="non-scaling-stroke"/>' +
        '<path d="' + gp.fill + '" fill="url(#edRigGrad)"/>' +
        '<path id="edRigCurvePath" d="' + gp.d + '" fill="none" stroke="#8B5CF6" stroke-width="2.6" stroke-linecap="round" vector-effect="non-scaling-stroke"/>';
    }
    const sDotEl = document.getElementById('edRigStartDot');
    const eDotEl = document.getElementById('edRigEndDot');
    const lDotEl = document.getElementById('edRigLiveDot');
    if (sDotEl) { sDotEl.style.left = (gp.s[0] / 60 * 100).toFixed(1) + '%'; sDotEl.style.top = (gp.s[1] / 220 * 100).toFixed(1) + '%'; }
    if (eDotEl) { eDotEl.style.left = (gp.e[0] / 60 * 100).toFixed(1) + '%'; eDotEl.style.top = (gp.e[1] / 220 * 100).toFixed(1) + '%'; }
    if (lDotEl) { lDotEl.style.left = (gp.s[0] / 60 * 100).toFixed(1) + '%'; lDotEl.style.top = (gp.s[1] / 220 * 100).toFixed(1) + '%'; }
    if (typeof edRenderRigPreviewAt === 'function') edRenderRigPreviewAt(0);
    if (typeof edStartRigPreviewLoop === 'function') edStartRigPreviewLoop();
    const kfListEl = document.getElementById('edRigKfList');
    if (kfListEl) {
      const kfs = (edSession && Array.isArray(edSession.videoKeyframes)) ? edSession.videoKeyframes : [];
      kfListEl.innerHTML = kfs.length
        ? kfs.map((k, ki) =>
            '<div class="ed-rig-kf-row" data-rig-kf-seek="' + Number(k.t || 0).toFixed(3) + '">' +
              '<span>' + Number(k.t || 0).toFixed(2) + 's</span>' +
              '<span class="ed-rig-kf-tag">' + esc((k.angle || 'A') + ' · ' + (k.curve || 'T1')) + '</span>' +
              '<span>' + Math.round((Number(k.scale) || 1) * 100) + '%</span>' +
              '<button type="button" class="ed-rig-kf-del" data-rig-kf-del="' + ki + '" title="Delete keyframe">×</button>' +
            '</div>'
          ).join('')
        : '<span class="ed-insp-sub">Move the playhead and click ◇ + KF to save a camera keyframe.</span>';
    }
    const qaPillRig = document.getElementById('edQaStagePill');
    if (qaPillRig) qaPillRig.classList.toggle('hidden', edPage !== 'qa');
    if (edInspContext && edPage === 'rig') edInspContext.textContent = labelTxt;
    if (typeof edSyncAllDials === 'function') edSyncAllDials();
    const curvePaths = {
      T1: { d: 'M 20 88 Q 50 88 80 88', s: [20, 88], m: [50, 88], e: [80, 88] },
      T2: { d: 'M 22 126 Q 50 86 78 46', s: [22, 126], m: [50, 86], e: [78, 46] },
      T3: { d: 'M 18 118 Q 38 56 82 54', s: [18, 118], m: [44, 68], e: [82, 54] },
      T4: { d: 'M 18 128 Q 62 124 80 42', s: [18, 128], m: [56, 102], e: [80, 42] },
      T5: { d: 'M 84 114 Q 52 54 16 74', s: [84, 114], m: [52, 68], e: [16, 74] },
      T6: { d: 'M 16 114 Q 48 54 84 74', s: [16, 114], m: [48, 68], e: [84, 74] },
      T7: { d: 'M 14 106 C 36 42 64 134 86 58', s: [14, 106], m: [50, 84], e: [86, 58] }
    };
    const angShift = { A: [0, 0], B: [0, -8], C: [-6, -10], D: [6, -10], E: [0, -14], F: [0, 8] }[edRigAngle] || [0, 0];
    const cp = curvePaths[edRigCurve] || curvePaths.T1;
    const dx = angShift[0], dy = angShift[1];
    if (pathEl && sEl && mEl && eEl) {
      if (edRigCurve === 'T7') {
        pathEl.setAttribute('d', 'M ' + (cp.s[0] + dx) + ' ' + (cp.s[1] + dy) + ' C ' + (36 + dx) + ' ' + (42 + dy) + ' ' + (64 + dx) + ' ' + (134 + dy) + ' ' + (cp.e[0] + dx) + ' ' + (cp.e[1] + dy));
      } else {
        pathEl.setAttribute('d', 'M ' + (cp.s[0] + dx) + ' ' + (cp.s[1] + dy) + ' Q ' + (cp.m[0] + dx) + ' ' + (cp.m[1] + dy) + ' ' + (cp.e[0] + dx) + ' ' + (cp.e[1] + dy));
      }
      sEl.setAttribute('cx', cp.s[0] + dx); sEl.setAttribute('cy', cp.s[1] + dy);
      mEl.setAttribute('cx', cp.m[0] + dx); mEl.setAttribute('cy', cp.m[1] + dy);
      eEl.setAttribute('cx', cp.e[0] + dx); eEl.setAttribute('cy', cp.e[1] + dy);
    }
  }

  function edPaintRange(el) {
    if (!el || el.type !== 'range') return;
    const min = el.min !== '' ? Number(el.min) : 0;
    const max = el.max !== '' ? Number(el.max) : 100;
    const val = Number(el.value);
    const pct = (max > min && Number.isFinite(val)) ? Math.max(0, Math.min(100, ((val - min) / (max - min)) * 100)) : 0;
    el.style.setProperty('--pct', pct.toFixed(1) + '%');
  }
  function edPaintAllRanges() {
    if (!editorScreen) return;
    editorScreen.querySelectorAll('input[type="range"]').forEach(edPaintRange);
    if (typeof edSyncAllDials === 'function') edSyncAllDials();
  }
  if (editorScreen) {
    editorScreen.addEventListener('input', (e) => { if (e.target && e.target.type === 'range') edPaintRange(e.target); });
    editorScreen.addEventListener('change', (e) => { if (e.target && e.target.type === 'range') edPaintRange(e.target); });
  }
  function edSyncQaLockUi() {
    const locked = !!(edSession && edSession.qaApproved);
    const btn = document.getElementById('edQaLockBtn');
    const meta = document.getElementById('edQaLockMeta');
    if (btn) {
      btn.setAttribute('aria-pressed', String(locked));
      btn.classList.toggle('is-locked', locked);
      btn.textContent = locked ? 'Unlock' : 'Lock';
    }
    if (meta) meta.textContent = locked ? 'Locked for delivery' : 'Unlocked for editing';
    ['edColorGradeCard', 'edDspCard'].forEach((cid) => {
      const card = document.getElementById(cid);
      if (!card) return;
      card.querySelectorAll('input, select, button:not(.ed-studio-expand-btn)').forEach((el) => {
        el.disabled = locked;
        if (locked) el.setAttribute('aria-disabled', 'true');
        else el.removeAttribute('aria-disabled');
      });
    });
  }

  // ===== Centered 3-Column Dock Reparenting, Rotary Dials & XY Pan Trackpad =====
  const edLeftDockEl = document.getElementById('edLeftDock');
  const edCardAnchors = new Map();
  function edRememberAnchor(id) {
    const el = document.getElementById(id);
    if (el && !edCardAnchors.has(id) && el.parentNode) {
      edCardAnchors.set(id, { el, parent: el.parentNode, next: el.nextSibling });
    }
    return el;
  }
  function edRestoreCard(id) {
    const rec = edCardAnchors.get(id);
    if (!rec || !rec.parent) return;
    if (rec.el.parentNode !== rec.parent) {
      if (rec.next && rec.next.parentNode === rec.parent) rec.parent.insertBefore(rec.el, rec.next);
      else rec.parent.appendChild(rec.el);
    }
    if (id === 'edRigCard') {
      const isRigVisible = window.innerWidth <= 900 ? (edMobileTab === 'rig') : (edPage === 'rig');
      rec.el.classList.toggle('hidden', !isRigVisible);
    }
  }
  function edMoveToLeftDock(id) {
    const el = edRememberAnchor(id);
    if (el && edLeftDockEl && el.parentNode !== edLeftDockEl) edLeftDockEl.appendChild(el);
  }
  const edPillFaderSyncs = [];
  function edMakePillFader(inputId, label, fmt, cls) {
    const inp = document.getElementById(inputId);
    if (!inp || inp.dataset.pillFader) return null;
    const lblWrap = inp.closest('label');
    if (!lblWrap) return null;
    inp.dataset.pillFader = '1';
    const min = Number(inp.min !== '' ? inp.min : 0);
    const max = Number(inp.max !== '' ? inp.max : 100);
    const step = Number(inp.step || 1);
    const defVal = Number(inp.defaultValue !== '' ? inp.defaultValue : min);
    const fader = document.createElement('div');
    fader.className = 'ed-fader' + (cls ? ' ' + cls : '');
    fader.dataset.faderFor = inputId;
    fader.tabIndex = 0;
    fader.setAttribute('role', 'slider');
    fader.setAttribute('aria-label', label);
    fader.setAttribute('aria-valuemin', String(min));
    fader.setAttribute('aria-valuemax', String(max));
    fader.title = label + ' — drag left/right, scroll, or double-click to reset';
    fader.innerHTML = '<span class="ed-fader-lbl">' + esc(label) + '</span><span class="ed-fader-track"><span class="ed-fader-fill"></span><span class="ed-fader-thumb"></span></span><span class="ed-fader-val"></span>';
    const track = fader.querySelector('.ed-fader-track');
    const fill = fader.querySelector('.ed-fader-fill');
    const thumb = fader.querySelector('.ed-fader-thumb');
    const valEl = fader.querySelector('.ed-fader-val');
    const sync = () => {
      const v = Number(inp.value);
      const pct = max > min ? Math.max(0, Math.min(100, ((v - min) / (max - min)) * 100)) : 0;
      const pctStr = pct.toFixed(1) + '%';
      fill.style.width = pctStr;
      if (thumb) thumb.style.left = pctStr;
      const txt = fmt ? fmt(v) : String(v);
      valEl.textContent = txt;
      fader.setAttribute('aria-valuenow', String(v));
      fader.setAttribute('aria-valuetext', txt);
    };
    const commit = (val) => {
      const clamped = Math.max(min, Math.min(max, Math.round(val / step) * step));
      const fixed = step < 1 ? Number(clamped.toFixed(3)) : clamped;
      if (Number(inp.value) !== fixed) {
        inp.value = String(fixed);
        inp.dispatchEvent(new Event('input', { bubbles: true }));
        inp.dispatchEvent(new Event('change', { bubbles: true }));
      }
      sync();
    };
    const fromPtr = (e) => {
      const r = (track || fader).getBoundingClientRect();
      const frac = Math.max(0, Math.min(1, (e.clientX - r.left) / Math.max(1, r.width)));
      commit(min + frac * (max - min));
    };
    fader.addEventListener('pointerdown', (e) => {
      if (e.button !== 0 && e.pointerType === 'mouse') return;
      e.preventDefault(); fader.focus();
      try { fader.setPointerCapture(e.pointerId); } catch (_) {}
      fromPtr(e);
      const onMv = (mv) => fromPtr(mv);
      const onUp = () => {
        try { fader.releasePointerCapture(e.pointerId); } catch (_) {}
        window.removeEventListener('pointermove', onMv); window.removeEventListener('pointerup', onUp); window.removeEventListener('pointercancel', onUp);
      };
      window.addEventListener('pointermove', onMv);
      window.addEventListener('pointerup', onUp);
      window.addEventListener('pointercancel', onUp);
    });
    fader.addEventListener('wheel', (e) => {
      if (document.activeElement !== fader && !e.shiftKey) return;
      e.preventDefault(); commit(Number(inp.value) + (e.deltaY < 0 ? step : -step));
    }, { passive: false });
    fader.addEventListener('dblclick', () => commit(defVal));
    fader.addEventListener('keydown', (e) => {
      if (e.key === 'ArrowRight' || e.key === 'ArrowUp') { e.preventDefault(); commit(Number(inp.value) + step); }
      else if (e.key === 'ArrowLeft' || e.key === 'ArrowDown') { e.preventDefault(); commit(Number(inp.value) - step); }
      else if (e.key === 'PageUp') { e.preventDefault(); commit(Number(inp.value) + step * 10); }
      else if (e.key === 'PageDown') { e.preventDefault(); commit(Number(inp.value) - step * 10); }
      else if (e.key === 'Home') { e.preventDefault(); commit(min); }
      else if (e.key === 'End') { e.preventDefault(); commit(max); }
    });
    inp.addEventListener('input', sync);
    inp.addEventListener('change', sync);
    lblWrap.classList.add('ed-fader-host-hidden');
    lblWrap.parentNode.insertBefore(fader, lblWrap);
    sync();
    edPillFaderSyncs.push(sync);
    return fader;
  }

  function edInitLeftDockTabs() {
    if (!edLeftDockEl || document.getElementById('edLeftSegBar')) return;
    const bar = document.createElement('div');
    bar.id = 'edLeftSegBar';
    bar.className = 'ed-left-seg';
    bar.setAttribute('role', 'tablist');
    bar.innerHTML =
      '<button type="button" class="ed-left-seg-btn is-active" role="tab" data-left-tab-btn="adjust">Adjust</button>' +
      '<button type="button" class="ed-left-seg-btn" role="tab" data-left-tab-btn="lut">LUT &amp; Dials</button>';
    edLeftDockEl.insertBefore(bar, edLeftDockEl.firstChild);
    if (!editorScreen.dataset.leftTab || editorScreen.dataset.leftTab === 'scopes') editorScreen.dataset.leftTab = 'adjust';
    bar.addEventListener('click', (e) => {
      const b = e.target.closest('[data-left-tab-btn]');
      if (!b) return;
      const tab = b.dataset.leftTabBtn;
      editorScreen.dataset.leftTab = tab;
      bar.querySelectorAll('[data-left-tab-btn]').forEach(x => x.classList.toggle('is-active', x === b));
      if (typeof edSyncAllDials === 'function') edSyncAllDials();
    });
  }

  const edModSlotEls = [];
  function edEnsureModSlots() {
    if (edModSlotEls.length === 4 || !edLeftDockEl) return;
    const inspEl = document.getElementById('edInspector');
    if (!inspEl) return;
    const optsHtml = ED_MOD_KEYS.map(k => '<option value="' + k + '">' + esc(ED_MOD_REGISTRY[k].label) + '</option>').join('');
    for (let i = 0; i < 4; i++) {
      const slot = document.createElement('section');
      slot.className = 'ed-mod-slot';
      slot.dataset.modSlot = String(i);
      slot.setAttribute('aria-label', 'Workspace module slot ' + (i + 1));
      slot.innerHTML = '<div class="ed-mod-hdr"><span class="ed-mod-dot" aria-hidden="true"></span><select class="ed-mod-select" data-mod-select="' + i + '" aria-label="Module for box ' + (i + 1) + '">' + optsHtml + '</select></div><div class="ed-mod-body"></div>';
      const sel = slot.querySelector('.ed-mod-select');
      sel.addEventListener('change', () => {
        const chosen = sel.value;
        const cur = edNormalizeSlots(edUiPrefs.slots, edPage || 'edit').slice();
        const prevIdx = cur.indexOf(chosen);
        const oldVal = cur[i];
        cur[i] = chosen;
        if (prevIdx >= 0 && prevIdx !== i) cur[prevIdx] = oldVal;
        edSetUiState({ slots: cur, customSlots: true, boxMode: '4' });
        if (typeof edSyncRigOverlay === 'function') edSyncRigOverlay();
        if (typeof edRenderEqCurveSvg === 'function') edRenderEqCurveSvg();
      });
      (i < 2 ? edLeftDockEl : inspEl).appendChild(slot);
      edModSlotEls.push(slot);
    }
  }
  const ED_ALL_MANAGED_CARDS = ['edColorGradeCard', 'edScopesCard', 'edRigCard', 'edQaSheetCard', 'edTransformCard', 'edDspCard', 'edSfxCol'];
  let edSyncingSlots = false;
  edSlotsReady = true;
  let edLastHumanPanelTs = 0;
  let edLastAutoFocusTs = 0;
  document.addEventListener('pointerdown', (e) => {
    if (e.target && e.target.closest && e.target.closest('#edLeftDock, #edInspector, #edGuidesBar, .ed-mod-select')) {
      edLastHumanPanelTs = Date.now();
    }
  }, true);
  function edMaybeFocusSwarmModule(modKey) {
    if (!modKey || !ED_MOD_REGISTRY[modKey] || window.innerWidth <= 900) return false;
    const now = Date.now();
    // Respect human control & avoid thrashing when 12 agents emit rapidly
    if (now - edLastHumanPanelTs < 3000) return false;
    if (now - edLastAutoFocusTs < 1500) return false;
    const box4 = edUiPrefs.boxMode === '4';
    if (box4) {
      const slots = edNormalizeSlots(edUiPrefs.slots, edPage || 'edit');
      if (slots.includes(modKey)) return true;
      const next = slots.slice();
      next[3] = modKey;
      edLastAutoFocusTs = now;
      edSetUiState({ slots: next, customSlots: true });
      return true;
    }
    const targetPage = (modKey === 'rig' || modKey === 'motion') ? 'rig' : ((modKey === 'audio' || modKey === 'sfx') ? 'audio' : 'edit');
    if (edPage !== targetPage) {
      edLastAutoFocusTs = now;
      edSetPage(targetPage);
    }
    return true;
  }
  function edSyncDesktopSlots() {
    if (!edSlotsReady || !edLeftDockEl || edSyncingSlots) return;
    edSyncingSlots = true;
    try {
      if (typeof edActiveStudioDeck !== 'undefined' && edActiveStudioDeck && edActiveStudioDeck.card) {
        const cid = edActiveStudioDeck.card.id;
        const box4 = edUiPrefs.boxMode === '4' && window.innerWidth > 900;
        if (!box4 && ((cid === 'edColorGradeCard' && edPage === 'audio') || (cid === 'edDspCard' && edPage !== 'audio'))) {
          edCloseStudioDeck();
        }
      }
      const openDeckId = (typeof edActiveStudioDeck !== 'undefined' && edActiveStudioDeck && edActiveStudioDeck.card) ? edActiveStudioDeck.card.id : '';
      edInitLeftDockTabs();
      const segBar = document.getElementById('edLeftSegBar');
      ED_ALL_MANAGED_CARDS.forEach((id) => {
        if (id !== openDeckId) edRememberAnchor(id);
      });
      const isDesktop = window.innerWidth > 900;
      const isFourBox = isDesktop && edUiPrefs.boxMode === '4';
      if (editorScreen) editorScreen.dataset.boxMode = isFourBox ? '4' : '2';
      if (!isDesktop) {
        if (segBar) segBar.classList.add('hidden');
        ED_ALL_MANAGED_CARDS.forEach((id) => {
          if (id !== openDeckId) edRestoreCard(id);
        });
        edLeftDockEl.classList.add('hidden');
        return;
      }
      if (isFourBox) {
        edEnsureModSlots();
        if (segBar) segBar.classList.add('hidden');
        const slots = edNormalizeSlots(edUiPrefs.customSlots ? edUiPrefs.slots : edDefaultSlotsForPage(edPage || 'edit'), edPage || 'edit');
        edUiPrefs.slots = slots;
        const activeCardIds = new Set(slots.map(k => (ED_MOD_REGISTRY[k] && ED_MOD_REGISTRY[k].cardId) || ''));
        ED_ALL_MANAGED_CARDS.forEach((id) => {
          if (id !== openDeckId && !activeCardIds.has(id)) edRestoreCard(id);
        });
        let movedScopes = false;
        for (let i = 0; i < 4; i++) {
          const slotEl = edModSlotEls[i];
          if (!slotEl) continue;
          const modKey = slots[i];
          const meta = ED_MOD_REGISTRY[modKey];
          const sel = slotEl.querySelector('.ed-mod-select');
          if (sel && sel.value !== modKey) sel.value = modKey;
          slotEl.dataset.modKey = modKey;
          const body = slotEl.querySelector('.ed-mod-body');
          const card = meta ? document.getElementById(meta.cardId) : null;
          if (body && card && meta.cardId !== openDeckId) {
            if (card.parentNode !== body) {
              body.appendChild(card);
              if (meta.cardId === 'edScopesCard') movedScopes = true;
            }
            card.classList.remove('hidden');
            if (meta.cardId === 'edSfxCol') {
              edUiPrefs.sfxOpen = true;
              if (editorScreen) editorScreen.classList.remove('is-sfx-collapsed');
            }
            if (meta.cardId === 'edScopesCard') {
              edScopesOpen = true;
              if (edScopesBody) edScopesBody.classList.remove('hidden');
              if (edScopesToggleBtn) {
                edScopesToggleBtn.setAttribute('aria-expanded', 'true');
                edScopesToggleBtn.textContent = 'Hide';
              }
              movedScopes = true;
            }
          }
        }
        edLeftDockEl.classList.remove('hidden');
        if (typeof edSyncAllDials === 'function') edSyncAllDials();
        if (typeof edRenderEqCurveSvg === 'function') edRenderEqCurveSvg();
        if (movedScopes && edSession && typeof edRenderGradeFrame === 'function') edRenderGradeFrame(true);
        return;
      }
      if (edPage === 'audio') {
        if (segBar) segBar.classList.add('hidden');
        ED_ALL_MANAGED_CARDS.forEach((id) => {
          if (id !== openDeckId) edRestoreCard(id);
        });
        edLeftDockEl.classList.add('hidden');
        return;
      }
      ED_ALL_MANAGED_CARDS.forEach((id) => {
        if (id !== openDeckId) edRestoreCard(id);
      });
      if (segBar) segBar.classList.toggle('hidden', !(edPage === 'edit' || edPage === 'media'));
      if (edPage === 'edit' || edPage === 'media') {
        if (openDeckId !== 'edColorGradeCard') edMoveToLeftDock('edColorGradeCard');
        if (openDeckId !== 'edScopesCard') edMoveToLeftDock('edScopesCard');
        edLeftDockEl.classList.remove('hidden');
      } else if (edPage === 'rig') {
        if (openDeckId !== 'edRigCard') edMoveToLeftDock('edRigCard');
        edLeftDockEl.classList.remove('hidden');
      }
    } finally {
      edSyncingSlots = false;
    }
  }
  let edSlotResizeTimer = 0;
  window.addEventListener('resize', () => {
    if (edSlotResizeTimer) clearTimeout(edSlotResizeTimer);
    edSlotResizeTimer = setTimeout(() => { edSyncDesktopSlots(); edSyncRigOverlay(); }, 120);
  });

  const edDialRegistry = [];
  function edUpdateGainMeter(gainDb) {
    const barsL = document.getElementById('edGainMeterL');
    const barsR = document.getElementById('edGainMeterR');
    const pkLbl = document.getElementById('edGainPeakLbl');
    const segs = 12;
    const norm = Math.max(0, Math.min(1, ((Number(gainDb) || 0) + 24) / 30));
    const lit = Math.round(norm * segs);
    const paint = (el, n) => {
      if (!el) return;
      if (el.children.length !== segs) {
        el.innerHTML = Array.from({ length: segs }, (_, i) => '<i class="' + (i >= 10 ? 'is-peak' : (i >= 8 ? 'is-warn' : '')) + '"></i>').join('');
      }
      Array.from(el.children).forEach((b, i) => b.classList.toggle('is-on', i < n));
    };
    paint(barsL, lit);
    paint(barsR, Math.max(0, lit - (norm > 0.15 && norm < 0.95 ? 1 : 0)));
    if (pkLbl) pkLbl.textContent = (gainDb > 0 ? '+' : '') + Number(gainDb || 0).toFixed(1) + ' dB';
  }
  const ED_DIAL_ICONS = {
    Exp: '<circle cx="24" cy="24" r="3.4"/><path d="M24 16.8v1.8M24 29.4v1.8M16.8 24h1.8M29.4 24h1.8M18.9 18.9l1.3 1.3M27.8 27.8l1.3 1.3M29.1 18.9l-1.3 1.3M20.2 27.8l-1.3 1.3"/>',
    Con: '<circle cx="24" cy="24" r="5.6"/><path d="M24 18.4a5.6 5.6 0 0 1 0 11.2Z" fill="currentColor" stroke="none"/>',
    Temp: '<path d="M24 17.5a1.8 1.8 0 0 1 1.8 1.8v6.1a3.2 3.2 0 1 1-3.6 0v-6.1a1.8 1.8 0 0 1 1.8-1.8Z"/>',
    Vib: '<path d="M24 17.2c3 3.7 4.8 6.1 4.8 8.3a4.8 4.8 0 0 1-9.6 0c0-2.2 1.8-4.6 4.8-8.3Z"/>',
    LUT: '<polygon points="24,17.5 30,24 24,30.5 18,24"/><circle cx="24" cy="24" r="1.6" fill="currentColor" stroke="none"/>',
    Gain: '<polygon points="20,21.5 23.2,21.5 27,18.4 27,29.6 23.2,26.5 20,26.5"/>',
    HPF: '<path d="M18 28.5c2.2 0 3.2-1.4 4.2-4.2 1-2.8 2-4.3 4.2-4.3h3.6"/>',
    Denoise: '<path d="M18 24h2M21.5 20.5v7M24 18v12M26.5 21v6M29 24h1.5"/>',
    Pres: '<path d="M19.5 27l3-4 2.5 2 3.5-5"/>',
    Room: '<path d="M18.5 22.5h11v7h-11Z"/><path d="M18.5 22.5l5.5-4 5.5 4"/>',
    Scale: '<path d="M19 29l10-10M24.5 19H29v4.5M23.5 29H19v-4.5"/>',
    Rotate: '<path d="M29 23.5a5.2 5.2 0 1 1-1.5-3.7"/><path d="M29 18.5v4.5h-4.5"/>',
    Volume: '<polygon points="19.5,21.5 22.8,21.5 26.8,18.2 26.8,29.8 22.8,26.5 19.5,26.5"/><path d="M29.2 21.8a3.8 3.8 0 0 1 0 4.4"/>'
  };
  // Real-image LUT thumbnail baker (fallback bundled portrait + live GLSL-baked video frame)
  let edLutThumbCacheKey = '';
  let edLutSrcCanvas = null;
  let edLutSampleImg = null;
  function edCoverDrawToCanvas(srcEl, dstCanvas) {
    const sw = srcEl.videoWidth || srcEl.naturalWidth || srcEl.width || 0;
    const sh = srcEl.videoHeight || srcEl.naturalHeight || srcEl.height || 0;
    if (!sw || !sh) return false;
    const dw = dstCanvas.width, dh = dstCanvas.height;
    const sAr = sw / sh, dAr = dw / dh;
    let sx = 0, sy = 0, cw = sw, ch = sh;
    if (sAr > dAr) { cw = Math.round(sh * dAr); sx = Math.round((sw - cw) * 0.5); }
    else { ch = Math.round(sw / dAr); sy = Math.round((sh - ch) * 0.25); }
    const ctx = dstCanvas.getContext('2d');
    if (!ctx) return false;
    ctx.drawImage(srcEl, sx, sy, cw, ch, 0, 0, dw, dh);
    return true;
  }
  function edBakeLutThumbs(srcEl, cacheKey) {
    const row = document.getElementById('edGradePresets');
    if (!row || !srcEl) return;
    const key = String(cacheKey || '');
    if (key && key === edLutThumbCacheKey) return;
    if (!edLutSrcCanvas) {
      edLutSrcCanvas = document.createElement('canvas');
      edLutSrcCanvas.width = 128;
      edLutSrcCanvas.height = 72;
    }
    try {
      if (!edCoverDrawToCanvas(srcEl, edLutSrcCanvas)) return;
    } catch (_) {
      return;
    }
    const glEng = (window.SFX_COLOR_GL && typeof window.SFX_COLOR_GL.renderFrame === 'function') ? window.SFX_COLOR_GL : null;
    const dataUrl = (() => { try { return edLutSrcCanvas.toDataURL('image/jpeg', 0.82); } catch (_) { return ''; } })();
    if (key !== '__sample__') {
      try {
        const rc = document.createElement('canvas');
        rc.width = 180;
        rc.height = 320;
        if (edCoverDrawToCanvas(srcEl, rc)) {
          const rigUrl = rc.toDataURL('image/jpeg', 0.82);
          document.querySelectorAll('.ed-rig-img').forEach((im) => { im.src = rigUrl; });
        }
      } catch (_) {}
    }
    let bakedAnyGl = false;
    row.querySelectorAll('[data-ed-lut]').forEach((btn) => {
      const id = btn.dataset.edLut;
      const cv = btn.querySelector('canvas.ed-lut-thumb');
      const img = btn.querySelector('img.ed-lut-thumb');
      if (img && dataUrl) img.src = dataUrl;
      const look = ED_GRADE_LUTS[id] || ED_GRADE_LUTS.clean;
      if (glEng && cv && look) {
        try {
          const out = glEng.renderFrame(edLutSrcCanvas, 128, 72, look, 0);
          if (out) {
            const c2 = cv.getContext('2d');
            if (c2) {
              c2.drawImage(out, 0, 0, cv.width, cv.height);
              cv.classList.remove('hidden');
              if (img) img.classList.add('hidden');
              bakedAnyGl = true;
              return;
            }
          }
        } catch (_) {}
      }
      if (cv) cv.classList.add('hidden');
      if (img) img.classList.remove('hidden');
    });
    if (bakedAnyGl || dataUrl) edLutThumbCacheKey = key;
  }
  function edInitLutThumbs() {
    const row = document.getElementById('edGradePresets');
    if (!row || row.dataset.thumbsInit === '1') return;
    row.dataset.thumbsInit = '1';
    row.querySelectorAll('[data-ed-lut]').forEach((btn) => {
      const txt = btn.textContent.trim();
      btn.innerHTML =
        '<img class="ed-lut-thumb" src="assets/lut-sample.jpg" alt="" loading="lazy">' +
        '<canvas class="ed-lut-thumb hidden" width="128" height="72" aria-hidden="true"></canvas>' +
        '<span class="ed-lut-lbl">' + esc(txt) + '</span>';
    });
    if (!edLutSampleImg) {
      edLutSampleImg = new Image();
      edLutSampleImg.onload = () => {
        if (!edLutThumbCacheKey) edBakeLutThumbs(edLutSampleImg, '__sample__');
      };
      edLutSampleImg.src = 'assets/lut-sample.jpg';
    } else if (edLutSampleImg.complete && edLutSampleImg.naturalWidth > 0 && !edLutThumbCacheKey) {
      edBakeLutThumbs(edLutSampleImg, '__sample__');
    }
  }

  let edDialGradSeq = 0;
  function edCreateRotaryDial(cfg) {
    const input = document.getElementById(cfg.inputId);
    if (!input) return null;
    const host = cfg.hostId ? document.getElementById(cfg.hostId) : null;
    if (host && host.children.length > 0) return null;
    const min = Number(input.min !== '' ? input.min : 0);
    const max = Number(input.max !== '' ? input.max : 100);
    const step = Number(input.step || 1);
    const defVal = Number(cfg.def != null ? cfg.def : (input.defaultValue || min));
    const isBipolar = min < 0 && max > 0;
    const zeroPct = isBipolar ? ((0 - min) / (max - min)) * 100 : 0;
    const wrap = document.createElement('div');
    wrap.className = 'ed-scrub-pill' + (cfg.cls ? ' ' + cfg.cls : '');
    wrap.dataset.dialFor = cfg.inputId;
    wrap.title = cfg.label + ' — drag track or label, use −/+, click value to type, double-click to reset';
    const iconSvg = ED_DIAL_ICONS[cfg.label] || '';
    wrap.innerHTML =
      '<div class="ed-scrub-top">' +
        '<span class="ed-scrub-lbl-wrap">' +
          (iconSvg ? '<svg class="ed-scrub-ico" viewBox="16 16 16 16" aria-hidden="true">' + iconSvg + '</svg>' : '') +
          '<span class="ed-scrub-lbl">' + esc(cfg.label) + '</span>' +
        '</span>' +
        '<button type="button" class="ed-scrub-val" title="Click to type exact value"></button>' +
      '</div>' +
      '<div class="ed-scrub-row">' +
        '<button type="button" class="ed-scrub-step" data-step="-1" aria-label="Decrease ' + esc(cfg.label) + '">−</button>' +
        '<div class="ed-scrub-track" role="slider" tabindex="0" aria-label="' + esc(cfg.label) + '" aria-valuemin="' + min + '" aria-valuemax="' + max + '">' +
          '<span class="ed-scrub-rail">' +
            (isBipolar ? '<span class="ed-scrub-zero" style="left:' + zeroPct.toFixed(1) + '%"></span>' : '') +
            '<span class="ed-scrub-fill"></span>' +
            '<span class="ed-scrub-thumb"></span>' +
          '</span>' +
        '</div>' +
        '<button type="button" class="ed-scrub-step" data-step="1" aria-label="Increase ' + esc(cfg.label) + '">+</button>' +
      '</div>';
    const topEl = wrap.querySelector('.ed-scrub-top');
    const trackEl = wrap.querySelector('.ed-scrub-track');
    const railEl = wrap.querySelector('.ed-scrub-rail');
    const fillEl = wrap.querySelector('.ed-scrub-fill');
    const thumbEl = wrap.querySelector('.ed-scrub-thumb');
    const valBtn = wrap.querySelector('.ed-scrub-val');
    const sync = () => {
      const v = Number(input.value);
      const frac = max > min ? Math.max(0, Math.min(1, (v - min) / (max - min))) : 0;
      const pct = frac * 100;
      if (isBipolar) {
        const left = Math.min(zeroPct, pct);
        const width = Math.abs(pct - zeroPct);
        fillEl.style.left = left.toFixed(1) + '%';
        fillEl.style.width = width.toFixed(1) + '%';
      } else {
        fillEl.style.left = '0%';
        fillEl.style.width = pct.toFixed(1) + '%';
      }
      thumbEl.style.left = pct.toFixed(1) + '%';
      const txt = cfg.fmt ? cfg.fmt(v) : String(v);
      valBtn.textContent = txt;
      trackEl.setAttribute('aria-valuenow', String(v));
      trackEl.setAttribute('aria-valuetext', txt);
    };
    const commit = (val) => {
      const clamped = Math.max(min, Math.min(max, Math.round(val / step) * step));
      const fixed = step < 1 ? Number(clamped.toFixed(3)) : clamped;
      if (Number(input.value) !== fixed) {
        input.value = String(fixed);
        input.dispatchEvent(new Event('input', { bubbles: true }));
        input.dispatchEvent(new Event('change', { bubbles: true }));
      }
      sync();
    };
    const setFromClientX = (cx) => {
      const r = railEl.getBoundingClientRect();
      const frac = Math.max(0, Math.min(1, (cx - r.left) / Math.max(1, r.width)));
      commit(min + frac * (max - min));
    };
    // Direct horizontal drag on track (respects vertical scroll on touch until horizontal lock > 4px)
    trackEl.addEventListener('pointerdown', (e) => {
      if (e.button !== 0 && e.pointerType === 'mouse') return;
      const sx = e.clientX, sy = e.clientY, sv = Number(input.value);
      let locked = e.pointerType === 'mouse';
      if (locked) { e.preventDefault(); trackEl.focus(); try { trackEl.setPointerCapture(e.pointerId); } catch (_) {} setFromClientX(e.clientX); }
      const onMv = (mv) => {
        if (!locked) {
          const dx = Math.abs(mv.clientX - sx), dy = Math.abs(mv.clientY - sy);
          if (dx < 4 && dy < 4) return;
          if (dy > dx) { onUp(); return; }
          locked = true;
          try { trackEl.setPointerCapture(e.pointerId); } catch (_) {}
        }
        mv.preventDefault();
        if (mv.shiftKey) {
          const span = max - min;
          commit(sv + ((mv.clientX - sx) / 420) * span);
        } else {
          setFromClientX(mv.clientX);
        }
      };
      const onUp = () => {
        try { trackEl.releasePointerCapture(e.pointerId); } catch (_) {}
        window.removeEventListener('pointermove', onMv);
        window.removeEventListener('pointerup', onUp);
        window.removeEventListener('pointercancel', onUp);
      };
      window.addEventListener('pointermove', onMv, { passive: false });
      window.addEventListener('pointerup', onUp);
      window.addEventListener('pointercancel', onUp);
    });
    // Relative horizontal scrub on top label strip
    topEl.addEventListener('pointerdown', (e) => {
      if (e.target.closest('.ed-scrub-val,.ed-scrub-edit')) return;
      if (e.button !== 0 && e.pointerType === 'mouse') return;
      e.preventDefault();
      trackEl.focus();
      try { topEl.setPointerCapture(e.pointerId); } catch (_) {}
      const sx = e.clientX, sv = Number(input.value), span = max - min;
      const onMv = (mv) => commit(sv + ((mv.clientX - sx) / (mv.shiftKey ? 450 : 120)) * span);
      const onUp = () => {
        try { topEl.releasePointerCapture(e.pointerId); } catch (_) {}
        window.removeEventListener('pointermove', onMv);
        window.removeEventListener('pointerup', onUp);
        window.removeEventListener('pointercancel', onUp);
      };
      window.addEventListener('pointermove', onMv);
      window.addEventListener('pointerup', onUp);
      window.addEventListener('pointercancel', onUp);
    });
    // − / + stepper buttons with press-and-hold auto-repeat after 350ms
    wrap.querySelectorAll('.ed-scrub-step').forEach((btn) => {
      const dir = Number(btn.dataset.step) || 1;
      let holdTimer = 0, repTimer = 0;
      const stopRep = () => {
        clearTimeout(holdTimer); clearInterval(repTimer); holdTimer = 0; repTimer = 0;
        window.removeEventListener('blur', stopRep);
        document.removeEventListener('visibilitychange', stopRep);
      };
      btn.addEventListener('pointerdown', (e) => {
        if (e.button !== 0 && e.pointerType === 'mouse') return;
        e.preventDefault();
        const delta = e.shiftKey ? Math.max(step * 0.2, 0.001) : step;
        const nudge = (d) => {
          const next = Math.max(min, Math.min(max, Number((Number(input.value) + dir * d).toFixed(4))));
          if (e.shiftKey) {
            if (Number(input.value) !== next) {
              input.value = String(next);
              input.dispatchEvent(new Event('input', { bubbles: true }));
              input.dispatchEvent(new Event('change', { bubbles: true }));
            }
            sync();
          } else {
            commit(next);
          }
        };
        nudge(delta);
        stopRep();
        holdTimer = setTimeout(() => { repTimer = setInterval(() => nudge(delta), 75); }, 350);
        window.addEventListener('pointerup', stopRep, { once: true });
        window.addEventListener('pointercancel', stopRep, { once: true });
        window.addEventListener('blur', stopRep, { once: true });
        document.addEventListener('visibilitychange', stopRep, { once: true });
      });
      btn.addEventListener('click', (e) => { if (e.detail === 0) commit(Number(input.value) + dir * step); });
    });
    // Click value to type exact number inline
    valBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      if (topEl.querySelector('.ed-scrub-edit')) return;
      const ed = document.createElement('input');
      ed.type = 'text';
      ed.inputMode = 'decimal';
      ed.className = 'ed-scrub-edit';
      const isPct = String(cfg.fmt ? cfg.fmt(Number(input.value)) : '').includes('%') && max <= 2;
      ed.value = isPct ? String(Math.round(Number(input.value) * 100)) : String(input.value);
      valBtn.replaceWith(ed);
      ed.focus();
      ed.select();
      let done = false;
      const finish = (save) => {
        if (done) return;
        done = true;
        if (save) {
          const raw = parseFloat(String(ed.value).replace(/[^\d.\-+]/g, ''));
          if (Number.isFinite(raw)) commit(isPct ? raw / 100 : raw);
        }
        ed.replaceWith(valBtn);
        sync();
      };
      ed.addEventListener('keydown', (ke) => {
        if (ke.key === 'Enter') { ke.preventDefault(); ke.stopPropagation(); finish(true); }
        else if (ke.key === 'Escape') { ke.preventDefault(); ke.stopPropagation(); ke._sfxHandled = true; finish(false); }
      });
      ed.addEventListener('blur', () => finish(true));
    });
    trackEl.addEventListener('wheel', (e) => {
      if (document.activeElement !== trackEl && !e.shiftKey) return;
      e.preventDefault();
      commit(Number(input.value) + (e.deltaY < 0 ? step : -step));
    }, { passive: false });
    trackEl.addEventListener('dblclick', () => commit(defVal));
    topEl.addEventListener('dblclick', (e) => { if (!e.target.closest('.ed-scrub-val,.ed-scrub-edit')) commit(defVal); });
    trackEl.addEventListener('keydown', (e) => {
      if (e.key === 'ArrowUp' || e.key === 'ArrowRight') { e.preventDefault(); commit(Number(input.value) + step); }
      else if (e.key === 'ArrowDown' || e.key === 'ArrowLeft') { e.preventDefault(); commit(Number(input.value) - step); }
      else if (e.key === 'PageUp') { e.preventDefault(); commit(Number(input.value) + step * 10); }
      else if (e.key === 'PageDown') { e.preventDefault(); commit(Number(input.value) - step * 10); }
      else if (e.key === 'Home') { e.preventDefault(); commit(min); }
      else if (e.key === 'End') { e.preventDefault(); commit(max); }
      else if (e.key === '0' || e.key === 'Backspace') { e.preventDefault(); commit(defVal); }
    });
    input.addEventListener('input', sync);
    input.addEventListener('change', sync);
    if (host) host.appendChild(wrap);
    sync();
    edDialRegistry.push(sync);
    return wrap;
  }
  function edSyncAllDials() {
    edDialRegistry.forEach(fn => { try { fn(); } catch (_) {} });
    edPillFaderSyncs.forEach(fn => { try { fn(); } catch (_) {} });
    const puck = document.getElementById('edXyPuck');
    const tx = document.getElementById('edTrX');
    const ty = document.getElementById('edTrY');
    if (puck && tx && ty) {
      const px = 50 + (Number(tx.value) || 0) / 40 * 44;
      const py = 50 + (Number(ty.value) || 0) / 40 * 44;
      puck.style.left = Math.max(6, Math.min(94, px)).toFixed(1) + '%';
      puck.style.top = Math.max(6, Math.min(94, py)).toFixed(1) + '%';
    }
  }
  function edInitTactileControls() {
    edInitLutThumbs();
    // 1. Edit Color Grade 5-pill row
    const proGrade = document.getElementById('edProGradeWrap');
    if (proGrade && !document.getElementById('edColorDialGrid')) {
      const g = document.createElement('div');
      g.id = 'edColorDialGrid';
      g.className = 'ed-dial-grid cols-5';
      g.innerHTML = '<div id="edDExp"></div><div id="edDCon"></div><div id="edDTemp"></div><div id="edDVib"></div><div id="edDLut"></div>';
      const firstGrid = proGrade.querySelector('.ed-lut-row');
      if (firstGrid) firstGrid.insertAdjacentElement('afterend', g);
      else proGrade.prepend(g);
      edCreateRotaryDial({ inputId: 'edGrExp', hostId: 'edDExp', label: 'Exp', def: 0, cls: 'is-sm', fmt: v => (v > 0 ? '+' : '') + v.toFixed(2) });
      edCreateRotaryDial({ inputId: 'edGrCt', hostId: 'edDCon', label: 'Con', def: 1, cls: 'is-sm', fmt: v => v.toFixed(2) });
      edCreateRotaryDial({ inputId: 'edGrTemp', hostId: 'edDTemp', label: 'Temp', def: 0, cls: 'is-sm is-amber', fmt: v => (v > 0 ? '+' : '') + Math.round(v) });
      edCreateRotaryDial({ inputId: 'edGrVib', hostId: 'edDVib', label: 'Vib', def: 0, cls: 'is-sm is-teal', fmt: v => (v > 0 ? '+' : '') + v.toFixed(2) });
      edCreateRotaryDial({ inputId: 'edLutMix', hostId: 'edDLut', label: 'LUT', def: 1, cls: 'is-sm is-purple', fmt: v => Math.round(v * 100) + '%' });
      ['edGrExp', 'edGrTemp', 'edGrVib', 'edLutMix'].forEach(id => {
        const inp = document.getElementById(id);
        const lbl = inp && inp.closest('label');
        if (lbl) lbl.classList.add('ed-dial-host-range');
      });
    }
    // 2. Edit SFX clip rotary Gain knob
    if (!document.getElementById('edGainDialCreated')) {
      const wrap = edCreateRotaryDial({ inputId: 'edInspGain', hostId: 'edInspGainDialHost', label: 'Gain', def: 0, cls: 'is-lg', fmt: v => (v > 0 ? '+' : '') + v.toFixed(1) });
      if (wrap) wrap.id = 'edGainDialCreated';
      const gi = document.getElementById('edInspGain');
      if (gi) gi.addEventListener('input', () => edUpdateGainMeter(Number(gi.value)));
      edUpdateGainMeter(0);
    }
    // 3. Audio Pro Voice DSP 4 rotary studio knobs
    const dspCard = document.getElementById('edDspCard');
    if (dspCard && !document.getElementById('edDspDialGrid')) {
      const dg = document.createElement('div');
      dg.id = 'edDspDialGrid';
      dg.className = 'ed-dial-grid cols-4';
      dg.innerHTML = '<div id="edDHpf"></div><div id="edDDn"></div><div id="edDPres"></div><div id="edDRm"></div>';
      const eqSvg = document.getElementById('edEqCurveSvg');
      const eqAnchor = eqSvg ? (eqSvg.closest('.ed-eq-wrap') || eqSvg) : null;
      if (eqAnchor) eqAnchor.insertAdjacentElement('afterend', dg);
      edCreateRotaryDial({ inputId: 'edDspHpf', hostId: 'edDHpf', label: 'HPF', def: 90, cls: 'is-sm is-teal', fmt: v => Math.round(v) + 'Hz' });
      edCreateRotaryDial({ inputId: 'edDspDnMix', hostId: 'edDDn', label: 'Denoise', def: 0.75, cls: 'is-sm', fmt: v => Math.round(v * 100) + '%' });
      edCreateRotaryDial({ inputId: 'edDspEq2', hostId: 'edDPres', label: 'Pres', def: 2, cls: 'is-sm is-amber', fmt: v => (v > 0 ? '+' : '') + v.toFixed(1) + 'dB' });
      edCreateRotaryDial({ inputId: 'edDspReverbMix', hostId: 'edDRm', label: 'Room', def: 0.12, cls: 'is-sm is-purple', fmt: v => Math.round(v * 100) + '%' });
      ['edDspHpf', 'edDspDnMix', 'edDspEq2'].forEach(id => {
        const inp = document.getElementById(id);
        const lbl = inp && inp.closest('label');
        if (lbl) lbl.classList.add('ed-dial-host-range');
      });
      const rmx = document.getElementById('edDspReverbMix');
      if (rmx) rmx.classList.add('ed-dial-host-range');
    }
    // 3b. Advanced Audio Studio Deck big Volume dial (backed by real #edInspVidVol)
    edCreateRotaryDial({ inputId: 'edInspVidVol', hostId: 'edDspVolDialHost', label: 'Volume', def: 85, cls: 'is-lg', fmt: v => Math.round(v) + '%' });

    // 4. 2.5D Rig purple Scale + 360° Rotate compass dials + 2D XY Pan Pad
    edCreateRotaryDial({ inputId: 'edTrScale', hostId: 'edTrScaleDialHost', label: 'Scale', def: 1, cls: 'is-purple', fmt: v => Math.round(v * 100) + '%' });
    edCreateRotaryDial({ inputId: 'edTrRot', hostId: 'edTrRotDialHost', label: 'Rotate', def: 0, cls: 'is-purple', fmt: v => (v > 0 ? '+' : '') + v.toFixed(1) + '°' });
    const xyPad = document.getElementById('edXyPad');
    const tx = document.getElementById('edTrX');
    const ty = document.getElementById('edTrY');
    if (xyPad && tx && ty && !xyPad.dataset.bound) {
      xyPad.dataset.bound = '1';
      const setXY = (nx, ny) => {
        const cx = Math.max(-40, Math.min(40, Math.round(nx)));
        const cy = Math.max(-40, Math.min(40, Math.round(ny)));
        tx.value = String(cx); ty.value = String(cy);
        tx.dispatchEvent(new Event('input', { bubbles: true }));
        ty.dispatchEvent(new Event('input', { bubbles: true }));
        edSyncAllDials();
      };
      const applyPtr = (e) => {
        const r = xyPad.getBoundingClientRect();
        const fx = (e.clientX - r.left) / Math.max(1, r.width);
        const fy = (e.clientY - r.top) / Math.max(1, r.height);
        setXY((fx - 0.5) / 0.44 * 40, (fy - 0.5) / 0.44 * 40);
      };
      xyPad.addEventListener('pointerdown', (e) => {
        e.preventDefault(); xyPad.focus(); applyPtr(e);
        const onMv = (mv) => applyPtr(mv);
        const onUp = () => { window.removeEventListener('pointermove', onMv); window.removeEventListener('pointerup', onUp); window.removeEventListener('pointercancel', onUp); };
        window.addEventListener('pointermove', onMv);
        window.addEventListener('pointerup', onUp);
        window.addEventListener('pointercancel', onUp);
      });
      xyPad.addEventListener('dblclick', () => setXY(0, 0));
      xyPad.addEventListener('keydown', (e) => {
        if (e.key === 'ArrowLeft') { e.preventDefault(); setXY(Number(tx.value) - 2, Number(ty.value)); }
        else if (e.key === 'ArrowRight') { e.preventDefault(); setXY(Number(tx.value) + 2, Number(ty.value)); }
        else if (e.key === 'ArrowUp') { e.preventDefault(); setXY(Number(tx.value), Number(ty.value) - 2); }
        else if (e.key === 'ArrowDown') { e.preventDefault(); setXY(Number(tx.value), Number(ty.value) + 2); }
      });
    }
    const kfListEl = document.getElementById('edRigKfList');
    if (kfListEl && !kfListEl.dataset.bound) {
      kfListEl.dataset.bound = '1';
      kfListEl.addEventListener('click', (e) => {
        const del = e.target.closest('[data-rig-kf-del]');
        if (del && edSession && Array.isArray(edSession.videoKeyframes)) {
          e.stopPropagation();
          const idx = Number(del.dataset.rigKfDel);
          if (VED && VED.pushHistory) VED.pushHistory(edSession);
          edRecordUndo('video');
          edSession.videoKeyframes.splice(idx, 1);
          edSyncRigOverlay();
          edSaveCurrentProject();
          return;
        }
        const row = e.target.closest('[data-rig-kf-seek]');
        if (row) edSeek(Number(row.dataset.rigKfSeek) || 0);
      });
    }
    // 5. Upgrade all remaining generic line sliders into scrubbable studio pill-faders
    const basicGrid = document.querySelector('#edColorGradeCard > .ed-grade-grid');
    if (basicGrid) basicGrid.id = 'edBasicGradeFaders';
    [
      ['edGrBr', 'Bright', v => v.toFixed(2), ''],
      ['edGrCt', 'Contrast', v => v.toFixed(2), ''],
      ['edGrSa', 'Saturate', v => v.toFixed(2), 'is-teal'],
      ['edGrWa', 'Warm', v => v.toFixed(2), 'is-amber'],
      ['edGrTint', 'Tint', v => (v > 0 ? '+' : '') + Math.round(v), 'is-purple'],
      ['edGrShad', 'Shadows', v => (v > 0 ? '+' : '') + v.toFixed(2), ''],
      ['edGrHigh', 'Highl', v => (v > 0 ? '+' : '') + v.toFixed(2), 'is-amber'],
      ['edGrVig', 'Vignette', v => v.toFixed(2), ''],
      ['edGrGrain', 'Grain', v => v.toFixed(2), ''],
      ['edDspEq0', 'Low', v => (v > 0 ? '+' : '') + v.toFixed(1) + 'dB', 'is-teal'],
      ['edDspEq1', 'Mud', v => (v > 0 ? '+' : '') + v.toFixed(1) + 'dB', 'is-amber'],
      ['edDspEq3', 'Air', v => (v > 0 ? '+' : '') + v.toFixed(1) + 'dB', 'is-purple'],
      ['edCompOp', 'Opacity', v => Math.round(v * 100) + '%', 'is-purple'],
      ['edCompBlur', 'Blur', v => v.toFixed(1) + 'px', 'is-teal'],
      ['edMaskFeather', 'Feather', v => Math.round(v) + 'px', 'is-purple'],
      ['edTransDur', 'Duration', v => v.toFixed(2) + 's', ''],
      ['edCapY', 'Caption Y', v => Math.round(v) + '%', 'is-amber'],
      ['edDuckDb', 'Duck', v => Math.round(v) + ' dB', 'is-teal'],
      ['edPitch', 'Pitch', v => (v > 0 ? '+' : '') + Math.round(v) + ' st', 'is-purple']
    ].forEach(([id, lbl, fmt, cls]) => edMakePillFader(id, lbl, fmt, cls));
    const basicG = document.getElementById('edBasicGradeFaders');
    if (basicG) basicG.classList.add('ed-fader-grid');
  }

  let edGridForcedByRig = false;
  function edReleaseRigGridIfAuto() {
    if (edGridForcedByRig && edThirdsGuide && !(edGuideGridBtn && edGuideGridBtn.classList.contains('is-on'))) {
      edThirdsGuide.classList.add('hidden');
    }
    edGridForcedByRig = false;
  }
  function edSetPage(page) {
    const valid = ['media', 'edit', 'rig', 'audio'];
    edPage = valid.includes(page) ? page : 'edit';
    if (editorScreen) editorScreen.dataset.edPage = edPage;
    document.querySelectorAll('[data-ed-page-btn]').forEach(b => {
      const on = b.dataset.edPageBtn === edPage;
      b.classList.toggle('is-active', on);
      b.setAttribute('aria-selected', String(on));
    });
    const kicker = editorScreen ? editorScreen.querySelector('.ed-insp-kicker') : null;
    if (kicker) kicker.textContent = edPage === 'rig' ? '2.5D Rig' : (edPage === 'audio' ? 'Pro Voice DSP' : 'Inspector');
    const rigCard = document.getElementById('edRigCard');
    if (rigCard) rigCard.classList.toggle('hidden', edPage !== 'rig');
    if (edPage !== 'rig') {
      if (typeof edRigAnimRaf !== 'undefined' && edRigAnimRaf) { cancelAnimationFrame(edRigAnimRaf); edRigAnimRaf = 0; }
      edReleaseRigGridIfAuto();
    }
    if (edPage === 'media') {
      edSetVideosMenuOpen(true);
      edInspTab = 'basic';
      edSetUiState({ sfxOpen: true, inspOpen: true, inspPro: window.innerWidth > 900 });
      if (editorScreen && window.innerWidth <= 900) edSetMobileTab('stage');
      edRenderInspector();
    } else if (edPage === 'edit') {
      edSetVideosMenuOpen(false);
      edInspTab = 'basic';
      edSetUiState({ sfxOpen: true, inspOpen: true, inspPro: window.innerWidth > 900 });
      if (editorScreen && window.innerWidth <= 900) edSetMobileTab('stage');
      edRenderInspector();
    } else if (edPage === 'rig') {
      edSetVideosMenuOpen(false);
      if (edThirdsGuide && edThirdsGuide.classList.contains('hidden')) {
        edThirdsGuide.classList.remove('hidden');
        edGridForcedByRig = true;
      }
      edInspTab = 'basic';
      edSetUiState(edUiPrefs.boxMode === '4' ? { inspOpen: true } : { inspOpen: true, sfxOpen: false });
      if (editorScreen && window.innerWidth <= 900) edSetMobileTab('rig');
      edRenderInspector();
    } else if (edPage === 'audio') {
      edSetVideosMenuOpen(false);
      edInspTab = 'voicefx';
      edSetUiState({ sfxOpen: true, inspOpen: true, inspPro: true });
      if (editorScreen && window.innerWidth <= 900) edSetMobileTab('audio');
      edApplyPrefsToUi();
      edSyncDspUi();
      edRenderInspector();
    }
    const scReset = editorScreen ? editorScreen.querySelector('.ed-insp-scroll') : null;
    if (scReset) scReset.scrollTop = 0;
    const ldReset = document.getElementById('edLeftDock');
    if (ldReset) ldReset.scrollTop = 0;
    edSyncDesktopSlots();
    edSyncRigOverlay();
    if (edPage === 'qa' || edPage === 'edit') {
      if (edSession && edSession.source && edSession.source.width > 0 && edSession.source.height > 0 && edStageInner) {
        edStageInner.style.setProperty('--ed-ar', String((edSession.source.width / edSession.source.height).toFixed(4)));
      }
    }
    if (edPage === 'qa' || (edPage === 'edit' && edScopesOpen)) edRenderGradeFrame(true);
    if (typeof edPaintAllRanges === 'function') edPaintAllRanges();
    if (typeof edSyncAllDials === 'function') edSyncAllDials();
    edStampAgentState(true);
  }
  edInitTactileControls();
  edSyncDesktopSlots();
  if (typeof edRenderLintPanel === 'function') edRenderLintPanel();

  document.querySelectorAll('[data-ed-page-btn]').forEach(btn => {
    btn.addEventListener('click', () => edSetPage(btn.dataset.edPageBtn));
  });
  const edBatchSwitcher = document.getElementById('edBatchSwitcher');
  if (edBatchSwitcher) {
    edBatchSwitcher.addEventListener('click', (e) => {
      const b = e.target.closest('[data-batch-kind]');
      if (!b) return;
      const targetKind = b.dataset.batchKind;
      edAudioTab = 'sfx';
      edSfxKind = targetKind;
      edBatchSwitcher.querySelectorAll('[data-batch-kind]').forEach(x => {
        const on = x === b;
        x.classList.toggle('is-active', on);
        x.setAttribute('aria-pressed', String(on));
      });
      if (edSfxPills) {
        const pill = edSfxPills.querySelector('[data-kind="' + targetKind + '"]');
        if (pill) pill.click();
        else { edApplyPrefsToUi(); edRenderSfxLibrary(); }
      } else {
        edApplyPrefsToUi();
        edRenderSfxLibrary();
      }
    });
  }

  let edRigHoverAngle = '';
  let edRigHoverCurve = '';
  let edRigDemo2x = true;
  let edRigPreviewPlaying = !(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  let edRigAnimRaf = 0;
  let edRigAnimStart = 0;
  function edRigEase(crv, u) {
    if (crv === 'T1') return 0;
    if (crv === 'T3') return 1 - Math.pow(1 - u, 2);
    if (crv === 'T4') return u * u;
    if (crv === 'T5') return Math.sin(u * Math.PI * 0.5);
    if (crv === 'T6') return 1 - Math.pow(1 - u, 2.2);
    if (crv === 'T7') return u < 0.5 ? 2 * u * u : 1 - Math.pow(-2 * u + 2, 2) / 2;
    return u;
  }
  function edRenderRigPreviewAt(u) {
    edRigLastU = u;
    const img = document.getElementById('edRigStageImg');
    const vecSvg = document.getElementById('edRigVectorSvg');
    const scrub = document.getElementById('edRigScrub');
    const dot = document.getElementById('edRigLiveDot');
    const pLine = document.getElementById('edRigPlayLine');
    const cPath = document.getElementById('edRigCurvePath');
    const cKey = edRigHoverCurve || edRigCurve || 'T1';
    const baseTr = edRigHoverAngle ? (ED_RIG_ANGLES[edRigHoverAngle] || ED_RIG_ANGLES.A) : edRigPreviewTr;
    const crv = ED_RIG_CURVES[cKey] || ED_RIG_CURVES.T1;
    const e = edRigEase(cKey, u);
    const dm = edRigDemo2x ? 1.8 : 1.0;
    const scReal = Math.max(0.8, Math.min(2.2, (Number(baseTr.scale) || 1) + crv.scaleAdd * e));
    const pxReal = Math.max(-40, Math.min(40, (Number(baseTr.panX) || 0) + crv.panXAdd * e));
    const pyReal = Math.max(-40, Math.min(40, Number(baseTr.panY) || 0));
    const rotReal = Math.max(-25, Math.min(25, (Number(baseTr.rotateDeg) || 0) + crv.rotateAdd * e));
    const sc = 1 + (scReal - 1) * dm;
    const px = pxReal * dm;
    const py = pyReal * dm;
    const rot = rotReal * (edRigDemo2x ? 1.35 : 1.0);
    const ry = Math.max(-10, Math.min(10, -px * 0.45));
    const rx = Math.max(-8, Math.min(8, py * 0.35));
    if (img) img.style.transform = 'perspective(720px) rotateY(' + ry.toFixed(2) + 'deg) rotateX(' + rx.toFixed(2) + 'deg) translate3d(' + px.toFixed(2) + '%,' + py.toFixed(2) + '%,0) scale(' + sc.toFixed(3) + ') rotate(' + rot.toFixed(2) + 'deg)';
    if (scrub && document.activeElement !== scrub) scrub.value = String(Math.round(u * 100));
    if (vecSvg) {
      const w = Math.max(26, Math.min(84, 84 / Math.max(1, sc)));
      const h = Math.max(46, Math.min(148, 148 / Math.max(1, sc)));
      const cx = 45 - px * 0.65;
      const cy = 67 - py * 1.0;
      const x = cx - w / 2;
      const y = cy - h / 2;
      vecSvg.innerHTML =
        '<rect x="' + x.toFixed(1) + '" y="' + y.toFixed(1) + '" width="' + w.toFixed(1) + '" height="' + h.toFixed(1) + '" rx="4" fill="none" stroke="rgba(233,213,255,0.88)" stroke-width="1.3" transform="rotate(' + rot.toFixed(1) + ' ' + cx.toFixed(1) + ' ' + cy.toFixed(1) + ')"/>';
    }
    if (cPath && dot && typeof cPath.getPointAtLength === 'function') {
      try {
        const len = cPath.getTotalLength();
        const pt = cPath.getPointAtLength(len * u);
        dot.style.left = (pt.x / 60 * 100).toFixed(1) + '%';
        dot.style.top = (pt.y / 220 * 100).toFixed(1) + '%';
        if (pLine) { pLine.setAttribute('y1', pt.y.toFixed(1)); pLine.setAttribute('y2', pt.y.toFixed(1)); }
      } catch (_) {}
    }
  }
  function edRigLoopTick(ts) {
    edRigAnimRaf = 0;
    const card = document.getElementById('edRigCard');
    if (document.hidden || !card || !card.offsetParent || !edRigPreviewPlaying) return;
    if (!edRigAnimStart) edRigAnimStart = ts;
    const dur = 2600;
    const ph = ((ts - edRigAnimStart) % dur) / dur;
    const u = ph < 0.16 ? 0 : (ph > 0.84 ? 1 : (ph - 0.16) / 0.68);
    edRenderRigPreviewAt(u);
    edRigAnimRaf = requestAnimationFrame(edRigLoopTick);
  }
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) {
      if (edRigAnimRaf) { cancelAnimationFrame(edRigAnimRaf); edRigAnimRaf = 0; }
    } else if (typeof edStartRigPreviewLoop === 'function') {
      edStartRigPreviewLoop();
    }
  });
  function edStartRigPreviewLoop() {
    const card = document.getElementById('edRigCard');
    if (!card || !card.offsetParent) { edRenderRigPreviewAt(0); return; }
    if (!edRigPreviewPlaying) { edRenderRigPreviewAt((edRigHoverCurve || edRigCurve) === 'T1' ? 0 : 0.65); return; }
    if (!edRigAnimRaf) {
      edRigAnimStart = 0;
      edRigAnimRaf = requestAnimationFrame(edRigLoopTick);
    }
  }
  const edRigStagePlayBtn = document.getElementById('edRigStagePlayBtn');
  if (edRigStagePlayBtn) {
    const syncRigPlayBtn = () => {
      edRigStagePlayBtn.setAttribute('aria-pressed', String(edRigPreviewPlaying));
      edRigStagePlayBtn.setAttribute('aria-label', edRigPreviewPlaying ? 'Pause motion preview' : 'Play motion preview');
      edRigStagePlayBtn.innerHTML = edRigPreviewPlaying
        ? '<svg viewBox="0 0 16 16" width="9" height="9" fill="currentColor" aria-hidden="true"><rect x="3.5" y="2.5" width="3" height="11" rx="0.8"/><rect x="9.5" y="2.5" width="3" height="11" rx="0.8"/></svg>'
        : '<svg viewBox="0 0 16 16" width="9" height="9" fill="currentColor" aria-hidden="true"><polygon points="4.5,2.5 13.5,8 4.5,13.5"/></svg>';
    };
    syncRigPlayBtn();
    edRigStagePlayBtn.addEventListener('click', () => {
      edRigPreviewPlaying = !edRigPreviewPlaying;
      syncRigPlayBtn();
      document.querySelectorAll('[data-rig-jump]').forEach(x => x.classList.toggle('is-active', x.dataset.rigJump === (edRigPreviewPlaying ? 'play' : '0')));
      edStartRigPreviewLoop();
    });
    const rigScrub = document.getElementById('edRigScrub');
    const rigJumpBtns = document.querySelectorAll('[data-rig-jump]');
    rigJumpBtns.forEach(jb => jb.addEventListener('click', () => {
      const mode = jb.dataset.rigJump;
      rigJumpBtns.forEach(x => x.classList.toggle('is-active', x === jb));
      if (mode === 'play') {
        edRigPreviewPlaying = true;
        syncRigPlayBtn();
        edStartRigPreviewLoop();
      } else {
        edRigPreviewPlaying = false;
        if (edRigAnimRaf) { cancelAnimationFrame(edRigAnimRaf); edRigAnimRaf = 0; }
        syncRigPlayBtn();
        edRenderRigPreviewAt(Number(mode) || 0);
      }
    }));
    if (rigScrub) {
      rigScrub.addEventListener('input', () => {
        edRigPreviewPlaying = false;
        if (edRigAnimRaf) { cancelAnimationFrame(edRigAnimRaf); edRigAnimRaf = 0; }
        syncRigPlayBtn();
        rigJumpBtns.forEach(x => x.classList.remove('is-active'));
        edRenderRigPreviewAt(Math.max(0, Math.min(1, (Number(rigScrub.value) || 0) / 100)));
      });
    }
    const rigDemoBtn = document.getElementById('edRigDemoBtn');
    if (rigDemoBtn) {
      rigDemoBtn.addEventListener('click', () => {
        edRigDemo2x = !edRigDemo2x;
        rigDemoBtn.classList.toggle('is-active', edRigDemo2x);
        rigDemoBtn.setAttribute('aria-pressed', String(edRigDemo2x));
        rigDemoBtn.textContent = edRigDemo2x ? '2×' : '1×';
        edRenderRigPreviewAt(rigScrub ? (Number(rigScrub.value) || 0) / 100 : 0);
      });
    }
  }
  const edApplyRigPreset = (opts) => {
    const lbl = document.getElementById('edRigActiveLbl');
    if (lbl) lbl.textContent = edRigAngle + ' · ' + edRigCurve;
    const ang = ED_RIG_ANGLES[edRigAngle] || ED_RIG_ANGLES.A;
    const crv = ED_RIG_CURVES[edRigCurve] || ED_RIG_CURVES.T1;
    const raw = (opts && opts.keepManual)
      ? Object.assign({}, edRigPreviewTr)
      : { scale: ang.scale, panX: ang.panX, panY: ang.panY, rotateDeg: ang.rotateDeg };
    const norm = VED && VED.normalizeTransform ? VED.normalizeTransform(raw) : raw;
    edRigPreviewTr = Object.assign({}, norm);
    if (edSession) {
      edSession.videoTransform = VED && VED.normalizeTransform
        ? VED.normalizeTransform({ scale: norm.scale + crv.scaleAdd, panX: norm.panX + crv.panXAdd, panY: norm.panY, rotateDeg: norm.rotateDeg + crv.rotateAdd })
        : edSession.videoTransform;
      edApplyVideoVisuals();
      edSaveCurrentProject();
    } else {
      edSyncRigTransformReadouts();
    }
    edRigAnimStart = 0;
    edSyncRigOverlay();
  };
  document.querySelectorAll('[data-rig-angle]').forEach(b => {
    b.addEventListener('click', () => {
      edRigAngle = b.dataset.rigAngle;
      document.querySelectorAll('[data-rig-angle]').forEach(x => x.classList.toggle('is-active', x === b));
      edApplyRigPreset();
    });
    b.addEventListener('pointerenter', () => { edRigHoverAngle = b.dataset.rigAngle; edRigAnimStart = 0; edSyncRigOverlay(); });
    b.addEventListener('pointerleave', () => { edRigHoverAngle = ''; edSyncRigOverlay(); });
  });
  document.querySelectorAll('[data-rig-curve]').forEach(b => {
    b.addEventListener('click', () => {
      edRigCurve = b.dataset.rigCurve;
      document.querySelectorAll('[data-rig-curve]').forEach(x => x.classList.toggle('is-active', x === b));
      edApplyRigPreset({ keepManual: true });
    });
    b.addEventListener('pointerenter', () => { edRigHoverCurve = b.dataset.rigCurve; edRigAnimStart = 0; edSyncRigOverlay(); });
    b.addEventListener('pointerleave', () => { edRigHoverCurve = ''; edSyncRigOverlay(); });
  });
  const edRigAddKfBtn = document.getElementById('edRigAddKfBtn');
  if (edRigAddKfBtn) {
    edRigAddKfBtn.addEventListener('click', () => {
      if (!edSession) { toast('Load a video first.', 1400); return; }
      const kfs = Array.isArray(edSession.videoKeyframes) ? edSession.videoKeyframes.slice() : [];
      const tNow = Math.round((Number(edCurrentTime) || 0) * 100) / 100;
      const tr = edSession.videoTransform || { scale: 1, panX: 0, panY: 0, rotateDeg: 0 };
      const existing = kfs.findIndex(k => Math.abs((Number(k.t) || 0) - tNow) < 0.05);
      const entry = { t: tNow, angle: edRigAngle, curve: edRigCurve, scale: tr.scale, panX: tr.panX, panY: tr.panY, rotateDeg: tr.rotateDeg };
      if (existing >= 0) kfs[existing] = entry; else kfs.push(entry);
      kfs.sort((a, b) => (Number(a.t) || 0) - (Number(b.t) || 0));
      if (VED && VED.pushHistory) VED.pushHistory(edSession);
      edRecordUndo('video');
      edSession.videoKeyframes = kfs;
      edSyncRigOverlay();
      edSaveCurrentProject();
      toast('Saved rig keyframe ' + edRigAngle + '·' + edRigCurve + ' @ ' + tNow.toFixed(2) + 's', 1300);
    });
  }
  const edQaPlanBtn = document.getElementById('edQaPlanBtn');
  if (edQaPlanBtn) edQaPlanBtn.addEventListener('click', () => {
    if (edExportPlanBtn && edPipelineProject) { edExportPlanBtn.click(); }
    else { toast('Drop or load a pipeline plan.json first.', 1600); }
  });
  const edQaEdlBtn = document.getElementById('edQaEdlBtn');
  if (edQaEdlBtn) edQaEdlBtn.addEventListener('click', () => {
    const r = document.querySelector('input[name="edExportFmt"][value="edl"]');
    if (r) { r.checked = true; r.dispatchEvent(new Event('change', { bubbles: true })); }
    edOpenExportPop();
  });
  const edQaWebmBtn = document.getElementById('edQaWebmBtn');
  if (edQaWebmBtn) edQaWebmBtn.addEventListener('click', () => {
    const r = document.querySelector('input[name="edExportFmt"][value="webm"]');
    if (r) { r.checked = true; r.dispatchEvent(new Event('change', { bubbles: true })); }
    edOpenExportPop();
  });
  const edQaLockBtn = document.getElementById('edQaLockBtn');
  if (edQaLockBtn) edQaLockBtn.addEventListener('click', () => {
    if (!edSession) { toast('Load a video first.', 1400); return; }
    edSession.qaApproved = !edSession.qaApproved;
    edSyncQaLockUi();
    edSaveCurrentProject();
    toast(edSession.qaApproved ? 'Project locked for delivery.' : 'Approval lock released.', 1300);
  });
  const edQaExportBtn = document.getElementById('edQaExportBtn');
  if (edQaExportBtn) edQaExportBtn.addEventListener('click', () => edOpenExportPop());

  const edDspEnableBtn = document.getElementById('edDspEnableBtn');
  if (edDspEnableBtn) edDspEnableBtn.addEventListener('click', () => { edDspChainState.enabled = !edDspChainState.enabled; edSyncDspUi(); edSyncProDspGraph(); edSaveCurrentProject(); });
  const edDspHpf = document.getElementById('edDspHpf');
  if (edDspHpf) edDspHpf.addEventListener('input', () => { edDspChainState.hpfHz = Number(edDspHpf.value); edSyncDspUi(); edSyncProDspGraph(); edSaveCurrentProject(); });
  [0, 1, 2, 3].forEach(idx => {
    const inp = document.getElementById('edDspEq' + idx);
    if (!inp) return;
    inp.addEventListener('input', () => {
      if (edDspChainState.eq && edDspChainState.eq[idx]) edDspChainState.eq[idx].g = Number(inp.value);
      edSyncDspUi();
      edSyncProDspGraph();
      edSaveCurrentProject();
    });
  });
  const edDspDnBtn = document.getElementById('edDspDnBtn');
  if (edDspDnBtn) edDspDnBtn.addEventListener('click', () => { edDspChainState.denoise.enabled = !edDspChainState.denoise.enabled; edSyncDspUi(); edSyncProDspGraph(); edSaveCurrentProject(); });
  const edDspDnMix = document.getElementById('edDspDnMix');
  if (edDspDnMix) edDspDnMix.addEventListener('input', () => { edDspChainState.denoise.mix = Number(edDspDnMix.value); edSyncDspUi(); edSyncProDspGraph(); edSaveCurrentProject(); });
  const edDspDsBtn = document.getElementById('edDspDsBtn');
  if (edDspDsBtn) edDspDsBtn.addEventListener('click', () => { edDspChainState.deesser.enabled = !edDspChainState.deesser.enabled; edSyncDspUi(); edSyncProDspGraph(); edSaveCurrentProject(); });
  const edDspMbBtn = document.getElementById('edDspMbBtn');
  if (edDspMbBtn) edDspMbBtn.addEventListener('click', () => { edDspChainState.multiband.enabled = !edDspChainState.multiband.enabled; edSyncDspUi(); edSyncProDspGraph(); edSaveCurrentProject(); });
  const edDspReverbSel = document.getElementById('edDspReverbSel');
  if (edDspReverbSel) edDspReverbSel.addEventListener('change', () => { edDspChainState.reverb.preset = edDspReverbSel.value; edSyncDspUi(); edSyncProDspGraph(); edSaveCurrentProject(); });
  const edDspReverbMix = document.getElementById('edDspReverbMix');
  if (edDspReverbMix) edDspReverbMix.addEventListener('input', () => { edDspChainState.reverb.mix = Number(edDspReverbMix.value); edSyncDspUi(); edSyncProDspGraph(); edSaveCurrentProject(); });
  edSyncDspUi();

  async function edCaptureWatchSheet(opts) {
    if (edSheetBusy) return { ok: false, error: 'Watch capture already running' };
    if (!edVideo || !edSession || !edVideo.videoWidth) return { ok: false, error: 'Load a playable video first' };
    edSheetBusy = true;
    const prevT = edVideo.currentTime;
    const wasPlaying = edPlaying;
    const sessId = edSession.source.id;
    try {
      if (wasPlaying) edPause();
      const RUN = window.SFX_SWARM_RUN;
      const dur = Math.max(0.4, edSession.source.duration || edVideo.duration || 1);
      const tlState = window.SFX_TIMELINE && window.SFX_TIMELINE.getState ? window.SFX_TIMELINE.getState() : { clips: [] };
      const clips = Array.isArray(tlState.clips) ? tlState.clips : [];
      const maxFrames = Math.min(12, Math.max(4, Number(opts && opts.maxFrames) || 12));
      const times = (RUN && RUN.planWatchTimes)
        ? RUN.planWatchTimes({ duration: dur, maxFrames, cuts: edSession.segments || [], clips, groups: (edPipelineProject && edPipelineProject.groups) || [] })
        : Array.from({ length: maxFrames }, (_, i) => Number(((i + 0.5) / maxFrames * dur).toFixed(2)));
      const cols = 4, rows = Math.ceil(times.length / cols);
      const tw = 96, th = Math.max(64, Math.min(170, Math.round(tw * (edVideo.videoHeight / edVideo.videoWidth))));
      const cv = document.createElement('canvas');
      cv.width = cols * tw;
      cv.height = rows * th;
      const ctx = cv.getContext('2d');
      const blackFlashTimes = [];
      let prevLuma = null, maxCutLumaJump = 0, worstCutJumpTime = 0;

      const seekOne = (targetT) => new Promise((resolve) => {
        let done = false, tm = 0;
        const finish = () => { if (done) return; done = true; clearTimeout(tm); edVideo.removeEventListener('seeked', finish); resolve(); };
        tm = setTimeout(finish, 220);
        edVideo.addEventListener('seeked', finish, { once: true });
        try { edVideo.currentTime = targetT; } catch (_) { finish(); }
      });

      const probe = document.createElement('canvas');
      probe.width = 16; probe.height = 16;
      const pCtx = probe.getContext('2d', { willReadFrequently: true });

      for (let i = 0; i < times.length; i++) {
        if (!edSession || edSession.source.id !== sessId) break;
        const t = times[i];
        await seekOne(t);
        const col = i % cols, row = Math.floor(i / cols);
        try { ctx.drawImage(edVideo, col * tw, row * th, tw, th); } catch (_) {}
        try {
          pCtx.drawImage(edVideo, 0, 0, 16, 16);
          const data = pCtx.getImageData(0, 0, 16, 16).data;
          let sum = 0;
          for (let k = 0; k < data.length; k += 4) sum += 0.2126 * data[k] + 0.7152 * data[k + 1] + 0.0722 * data[k + 2];
          const meanLuma = sum / 256;
          if (meanLuma < 8) blackFlashTimes.push(t);
          if (prevLuma != null) {
            const jump = Math.abs(meanLuma - prevLuma) / 255;
            if (jump > maxCutLumaJump) { maxCutLumaJump = jump; worstCutJumpTime = t; }
          }
          prevLuma = meanLuma;
        } catch (_) {}
      }

      // Deterministic cheap DOM & audio telemetry signals
      let maxTimingDriftMs = 0, worstDriftTime = 0, sfxPileupCount = 0, sfxPileupTime = 0, shortFadeCount = 0, shortFadeTime = 0;
      const sortedCues = clips.slice().sort((a, b) => (Number(a.startTime) || 0) - (Number(b.startTime) || 0));
      for (let i = 0; i < sortedCues.length; i++) {
        const c = sortedCues[i];
        const ct = Number(c.startTime) || 0;
        if (c.targetTime != null && Number.isFinite(Number(c.targetTime))) {
          const drift = Math.abs(ct - Number(c.targetTime)) * 1000;
          if (drift > maxTimingDriftMs) { maxTimingDriftMs = drift; worstDriftTime = ct; }
        }
        if (c.fadeOutMs != null && Number(c.fadeOutMs) > 0 && Number(c.fadeOutMs) < 15) {
          shortFadeCount++; shortFadeTime = ct;
        }
        let cluster = 1;
        for (let j = i + 1; j < sortedCues.length && ((Number(sortedCues[j].startTime) || 0) - ct) <= 0.4; j++) cluster++;
        if (cluster > 2) { sfxPileupCount++; if (!sfxPileupTime) sfxPileupTime = ct; }
      }
      let safeZoneOk = true, captionContrastRatio = null;
      const capEl = document.getElementById('edLiveCaption');
      const stageEl = document.getElementById('edStageInner');
      if (capEl && stageEl && !capEl.classList.contains('hidden')) {
        const cr = capEl.getBoundingClientRect(), sr = stageEl.getBoundingClientRect();
        if (sr.width > 10 && sr.height > 10 && cr.width > 2) {
          if (cr.left < sr.left + 4 || cr.right > sr.right - 4 || cr.bottom > sr.bottom - sr.height * 0.08) safeZoneOk = false;
          try {
            const cProbe = document.createElement('canvas');
            cProbe.width = 8; cProbe.height = 8;
            const cCtx = cProbe.getContext('2d', { willReadFrequently: true });
            const vx = Math.max(0, Math.min(1, (cr.left - sr.left) / sr.width)) * edVideo.videoWidth;
            const vy = Math.max(0, Math.min(1, (cr.top - sr.top) / sr.height)) * edVideo.videoHeight;
            const vw = Math.max(2, Math.min(edVideo.videoWidth - vx, (cr.width / sr.width) * edVideo.videoWidth));
            const vh = Math.max(2, Math.min(edVideo.videoHeight - vy, (cr.height / sr.height) * edVideo.videoHeight));
            cCtx.drawImage(edVideo, vx, vy, vw, vh, 0, 0, 8, 8);
            const px = cCtx.getImageData(0, 0, 8, 8).data;
            let bgSum = 0;
            for (let k = 0; k < px.length; k += 4) bgSum += (0.2126 * px[k] + 0.7152 * px[k + 1] + 0.0722 * px[k + 2]) / 255;
            const bgL = bgSum / 64;
            const fgMatch = String(window.getComputedStyle(capEl).color || '').match(/\d+/g);
            if (fgMatch && fgMatch.length >= 3) {
              const fgL = (0.2126 * Number(fgMatch[0]) + 0.7152 * Number(fgMatch[1]) + 0.0722 * Number(fgMatch[2])) / 255;
              const hi = Math.max(fgL, bgL), lo = Math.min(fgL, bgL);
              captionContrastRatio = Math.round(((hi + 0.05) / (lo + 0.05)) * 100) / 100;
            }
          } catch (_) {}
        }
      }
      let sheetDataUrl = '';
      try { sheetDataUrl = cv.toDataURL('image/webp', 0.72); } catch (_) {}
      if (!/^data:image\/webp;/.test(sheetDataUrl) || sheetDataUrl.length > 155000) {
        try { sheetDataUrl = cv.toDataURL('image/jpeg', 0.72); } catch (_) {}
      }
      const metrics = {
        maxTimingDriftMs: Math.round(maxTimingDriftMs),
        worstDriftTime,
        blackFlashTimes,
        captionContrastRatio,
        safeZoneOk,
        sfxPileupCount,
        sfxPileupTime,
        shortFadeCount,
        shortFadeTime,
        maxCutLumaJump: Math.round(maxCutLumaJump * 1000) / 1000,
        worstCutJumpTime
      };
      const critiques = (RUN && RUN.evaluateWatchSignals) ? RUN.evaluateWatchSignals(metrics, {}) : [];
      return { ok: true, cols, rows, times, metrics, sheetDataUrl, sheetBytes: sheetDataUrl.length, critiques };
    } finally {
      if (edSession && edSession.source.id === sessId) {
        try { edVideo.currentTime = prevT; } catch (_) {}
        if (wasPlaying && typeof edPlay === 'function') { try { edPlay(); } catch (_) {} }
      }
      edSheetBusy = false;
    }
  }

  let edSheetBusy = false;
  const edBuildSheetBtn = document.getElementById('edBuildSheetBtn');
  if (edBuildSheetBtn) {
    edBuildSheetBtn.addEventListener('click', async () => {
      if (edSheetBusy) return;
      const canvas = document.getElementById('edQaSheetCanvas');
      const meta = document.getElementById('edQaSheetMeta');
      if (!canvas || !edVideo || !edSession || !edVideo.videoWidth) {
        if (meta) meta.textContent = 'Load a playable video first.';
        return;
      }
      edSheetBusy = true;
      edBuildSheetBtn.disabled = true;
      const sessId = edSession.source.id;
      const prevT = edVideo.currentTime;
      const wasPlaying = edPlaying;
      try {
        const dur = Math.max(0.2, edSession.source.duration || edVideo.duration || 1);
        const count = Math.min(300, Math.max(6, Math.round(dur * 6)));
        const cols = Math.min(12, Math.max(6, Math.ceil(Math.sqrt(count * 1.4))));
        const rows = Math.ceil(count / cols);
        const tw = 60, th = Math.round(tw * (edVideo.videoHeight / edVideo.videoWidth));
        canvas.width = cols * tw;
        canvas.height = rows * th;
        canvas.classList.remove('hidden');
        const wrap = document.getElementById('edQaSheetWrap');
        if (wrap) wrap.classList.add('has-sheet');
        const ctx = canvas.getContext('2d');
        if (wasPlaying) edPause();
        if (meta) meta.textContent = 'Sampling ' + count + ' frames (~' + ((canvas.width * canvas.height * 4) / 1048576).toFixed(1) + ' MB RAM)...';
        for (let i = 0; i < count; i++) {
          if (!edSession || edSession.source.id !== sessId) break;
          const t = (i / Math.max(1, count - 1)) * Math.max(0.05, dur - 0.05);
          await new Promise((resolve) => {
            let done = false, tm = 0;
            const finish = () => { if (done) return; done = true; clearTimeout(tm); edVideo.removeEventListener('seeked', finish); resolve(); };
            tm = setTimeout(finish, 180);
            edVideo.addEventListener('seeked', finish, { once: true });
            try { edVideo.currentTime = t; } catch (_) { finish(); }
          });
          const col = i % cols, row = Math.floor(i / cols);
          try { ctx.drawImage(edVideo, col * tw, row * th, tw, th); } catch (_) {}
        }
        if (meta) meta.textContent = count + ' frames @ ' + (count / dur).toFixed(1) + ' fps · ' + canvas.width + '×' + canvas.height + ' (0 B disk)';
      } finally {
        if (edSession && edSession.source.id === sessId) {
          try { edVideo.currentTime = prevT; } catch (_) {}
          if (wasPlaying && typeof edPlay === 'function') { try { edPlay(); } catch (_) {} }
        }
        edSheetBusy = false;
        edBuildSheetBtn.disabled = false;
      }
    });
  }

  function edSyncSwarmHeaderBadge(info) {
    if (info) edLastSwarmInfo = info;
    const btn = document.getElementById('edSwarmHeaderBtn');
    const lbl = document.getElementById('edSwarmHeaderLbl');
    if (!btn || !lbl) return;
    const count = edLastSwarmInfo && Number.isFinite(Number(edLastSwarmInfo.activeCount)) ? Number(edLastSwarmInfo.activeCount) : 0;
    const mode = edLastSwarmInfo && edLastSwarmInfo.mode ? String(edLastSwarmInfo.mode) : 'idle';
    const b = (CC && CC.resolveSwarmBadge) ? CC.resolveSwarmBadge(count, mode) : { label: count > 0 ? ('Swarm · ' + count + ' active') : 'Swarm · Idle', title: 'On-demand AI Swarm', isActive: count > 0 };
    let label = b.label;
    let extraActive = false;
    if (count === 0 && (edBoundSource || edPendingSyncPlan)) {
      const matched = edBoundSource ? edIsSourceMatch(edBoundSource) : false;
      if (edPendingSyncPlan) { label = 'Swarm · Plan ready'; extraActive = true; }
      else if (matched) { label = 'Swarm · Matched'; extraActive = true; }
      else if (edBoundSource && edBoundSource.source) { label = 'Swarm · Bind clip'; extraActive = true; }
    }
    lbl.textContent = label;
    btn.title = edBoundSource && edBoundSource.source ? ('Agent clip: ' + edBoundSource.source + ' — click to open sync controls') : b.title;
    btn.classList.toggle('is-active', !!(b.isActive || extraActive));
    const mBtn = document.getElementById('edMobSwarmBtn');
    const mLbl = document.getElementById('edMobSwarmLbl');
    if (mBtn) mBtn.classList.toggle('is-active', !!(b.isActive || extraActive));
    if (mLbl) mLbl.textContent = count > 0 ? ('AI·' + count) : (extraActive ? 'AI*' : 'AI');
  }

  function edToggleShortcutsModal() {
    const mod = document.getElementById('edShortcutsModal');
    const list = document.getElementById('edShortcutsList');
    if (!mod) return;
    const opening = mod.classList.contains('hidden');
    if (opening && list && CC && Array.isArray(CC.SHORTCUTS)) {
      list.innerHTML = CC.SHORTCUTS.map((s) => '<div class="ed-sc-row"><span>' + esc(s.label) + '</span><kbd>' + esc(s.keys) + '</kbd></div>').join('');
    }
    mod.classList.toggle('hidden', !opening);
  }

  function edDropMarkerAtPlayhead() {
    if (!edSession || !CC || !CC.addMarker) return;
    edSession.markers = CC.addMarker(edSession.markers, edCurrentTime, 'M' + ((edSession.markers ? edSession.markers.length : 0) + 1));
    edRenderMarkersUi();
    edRenderVideoTrack();
    edSaveCurrentProject();
    toast('Marker dropped @ ' + edCurrentTime.toFixed(2) + 's', 1100);
  }

  function edToggleFreezeFrame() {
    const fc = document.getElementById('edFreezeCanvas');
    const fb = document.getElementById('edFreezeBadge');
    const btn = document.getElementById('edFreezeBtn');
    if (!fc || !edVideo || !edSession) return;
    edFreezeActive = !edFreezeActive;
    if (edFreezeActive && edVideo.videoWidth > 0) {
      edPause();
      fc.width = edVideo.videoWidth;
      fc.height = edVideo.videoHeight;
      const ctx = fc.getContext('2d');
      if (ctx) {
        const src = (edGradeCanvas && !edGradeCanvas.classList.contains('hidden')) ? edGradeCanvas : edVideo;
        try { ctx.drawImage(src, 0, 0, fc.width, fc.height); } catch (_) {}
      }
      fc.classList.remove('hidden');
      if (fb) fb.classList.remove('hidden');
      toast('Freeze frame captured @ ' + edCurrentTime.toFixed(2) + 's', 1400);
    } else {
      edFreezeActive = false;
      fc.classList.add('hidden');
      if (fb) fb.classList.add('hidden');
    }
    if (btn) { btn.setAttribute('aria-pressed', String(edFreezeActive)); btn.classList.toggle('is-active', edFreezeActive); }
  }

  let edMobFxSub = 'voicefx';
  function edSetMobileFxSub(sub) {
    edMobFxSub = (sub === 'grade' || sub === 'clip') ? sub : 'voicefx';
    if (editorScreen) editorScreen.dataset.edMobFx = edMobFxSub;
    document.querySelectorAll('[data-mob-fx]').forEach(b => b.classList.toggle('is-active', b.dataset.mobFx === edMobFxSub));
    if (edMobFxSub === 'voicefx') {
      edInspTab = 'voicefx';
      edSetUiState({ inspOpen: true, inspPro: true });
      edSyncDspUi();
      edRenderInspector();
    } else {
      edInspTab = 'basic';
      edSetUiState({ inspOpen: true, inspPro: edMobFxSub === 'grade' });
      edRenderInspector();
    }
  }
  function edSetMobileTab(tab) {
    edMobileTab = tab || 'stage';
    if (editorScreen) editorScreen.dataset.edMobileTab = edMobileTab;
    document.querySelectorAll('[data-mob-tab]').forEach(b => b.classList.toggle('is-active', b.dataset.mobTab === edMobileTab));
    const rigCardMob = document.getElementById('edRigCard');
    if (rigCardMob) rigCardMob.classList.toggle('hidden', edMobileTab !== 'rig');
    if (edMobileTab !== 'rig') edReleaseRigGridIfAuto();
    if (edMobileTab === 'stage') {
      edPage = 'edit';
      if (editorScreen) editorScreen.dataset.edPage = 'edit';
    } else if (edMobileTab === 'rig') {
      edPage = 'rig';
      if (editorScreen) editorScreen.dataset.edPage = 'rig';
      if (edThirdsGuide && edThirdsGuide.classList.contains('hidden')) {
        edThirdsGuide.classList.remove('hidden');
        edGridForcedByRig = true;
      }
      edInspTab = 'basic';
      edSetUiState({ inspOpen: true, sfxOpen: false });
      edRenderInspector();
    } else if (edMobileTab === 'audio') {
      edPage = 'audio';
      if (editorScreen) editorScreen.dataset.edPage = 'audio';
      edSetUiState({ sfxOpen: true });
    } else if (edMobileTab === 'fx') {
      edPage = 'edit';
      if (editorScreen) editorScreen.dataset.edPage = 'edit';
      edSetMobileFxSub(edMobFxSub);
    } else if (edMobileTab === 'qa') {
      edPage = 'qa';
      if (editorScreen) editorScreen.dataset.edPage = 'qa';
      edInspTab = 'lint';
      edSetUiState({ inspOpen: true, sfxOpen: false });
      edScheduleLint(true);
      edRenderInspector();
    } else if (edMobileTab === 'tools') {
      edMobileTab = 'fx';
      if (editorScreen) editorScreen.dataset.edMobileTab = 'fx';
      edSetMobileFxSub('clip');
    } else if (edMobileTab === 'swarm') {
      if (window.SFX_SWARM && window.SFX_SWARM.setPanelOpen && window.SFX_SWARM.getState) {
        window.SFX_SWARM.setPanelOpen(!window.SFX_SWARM.getState().panelOpen);
      }
      edMobileTab = 'stage';
      if (editorScreen) editorScreen.dataset.edMobileTab = 'stage';
      document.querySelectorAll('[data-mob-tab]').forEach(b => b.classList.toggle('is-active', b.dataset.mobTab === 'stage'));
    }
    document.querySelectorAll('[data-ed-page-btn]').forEach(b => {
      const on = b.dataset.edPageBtn === edPage;
      b.classList.toggle('is-active', on);
      b.setAttribute('aria-selected', String(on));
    });
    const kickerMob = editorScreen ? editorScreen.querySelector('.ed-insp-kicker') : null;
    if (kickerMob) kickerMob.textContent = edPage === 'rig' ? '2.5D Rig' : (edPage === 'audio' ? 'Pro Voice DSP' : 'Inspector');
    const scReset = editorScreen ? editorScreen.querySelector('.ed-insp-scroll') : null;
    if (scReset) scReset.scrollTop = 0;
    const ldReset = document.getElementById('edLeftDock');
    if (ldReset) ldReset.scrollTop = 0;
    edSyncDesktopSlots();
    edSyncRigOverlay();
    if (typeof edPaintAllRanges === 'function') edPaintAllRanges();
    if (typeof edSyncAllDials === 'function') edSyncAllDials();
    edStampAgentState(true);
  }
  const edSfxRailOpenBtn = document.getElementById('edSfxRailOpenBtn');
  if (edSfxRailOpenBtn) edSfxRailOpenBtn.addEventListener('click', () => edSetUiState({ sfxOpen: true, userToggledSfx: true }));
  if (editorScreen) {
    editorScreen.dataset.edMobileTab = edMobileTab;
    editorScreen.dataset.edMobFx = edMobFxSub;
  }
  const edMobSwarmBtn = document.getElementById('edMobSwarmBtn');
  if (edMobSwarmBtn) {
    edMobSwarmBtn.addEventListener('click', () => {
      if (window.innerWidth <= 900) return;
      if (window.SFX_SWARM && window.SFX_SWARM.setPanelOpen && window.SFX_SWARM.getState) {
        window.SFX_SWARM.setPanelOpen(!window.SFX_SWARM.getState().panelOpen);
      }
    });
  }
  const edMobGuidesBtn = document.getElementById('edMobGuidesBtn');
  const edMobGuidesPop = document.getElementById('edMobGuidesPop');
  if (edMobGuidesBtn && edMobGuidesPop) {
    edMobGuidesBtn.addEventListener('click', () => {
      const opening = edMobGuidesPop.classList.contains('hidden');
      edMobGuidesPop.classList.toggle('hidden', !opening);
      edMobGuidesBtn.setAttribute('aria-expanded', String(opening));
    });
    edMobGuidesPop.addEventListener('click', (e) => {
      const b = e.target.closest('[data-mob-guide]');
      if (!b) return;
      const g = b.dataset.mobGuide;
      if (g === 'safe' && edGuideSafeBtn) { edGuideSafeBtn.click(); b.classList.toggle('is-active', edGuideSafeBtn.classList.contains('is-on')); }
      if (g === 'grid' && edGuideGridBtn) { edGuideGridBtn.click(); b.classList.toggle('is-active', edGuideGridBtn.classList.contains('is-on')); }
      if (g === 'caps' && edGuideCapsBtn) { edGuideCapsBtn.click(); b.classList.toggle('is-active', edGuideCapsBtn.classList.contains('is-on')); }
      if (g === 'ratio' && edAspectBtn) { edAspectBtn.click(); b.textContent = edAspectBtn.textContent || 'Ratio'; }
    });
  }
  document.querySelectorAll('[data-mob-fx]').forEach(b => b.addEventListener('click', () => edSetMobileFxSub(b.dataset.mobFx)));
  document.querySelectorAll('[data-mob-quick]').forEach(b => b.addEventListener('click', () => {
    const q = b.dataset.mobQuick;
    if (q === 'split' && edSplitBtn) edSplitBtn.click();
    if (q === 'speed') { edSetMobileTab('fx'); edSetMobileFxSub('clip'); }
    if (q === 'grade') { edSetMobileTab('fx'); edSetMobileFxSub('grade'); }
    if (q === 'dsp') { edSetMobileTab('fx'); edSetMobileFxSub('voicefx'); }
  }));

  const edSwarmHeaderBtn = document.getElementById('edSwarmHeaderBtn');
  if (edSwarmHeaderBtn) {
    edSwarmHeaderBtn.addEventListener('click', () => {
      if (window.SFX_SWARM && window.SFX_SWARM.setPanelOpen && window.SFX_SWARM.getState) {
        const nextOpen = !window.SFX_SWARM.getState().panelOpen;
        window.SFX_SWARM.setPanelOpen(nextOpen);
        edSwarmHeaderBtn.setAttribute('aria-expanded', String(nextOpen));
      }
    });
  }
  const edShortcutsBtn = document.getElementById('edShortcutsBtn');
  const edShortcutsCloseBtn = document.getElementById('edShortcutsCloseBtn');
  const edShortcutsModal = document.getElementById('edShortcutsModal');
  if (edShortcutsBtn) edShortcutsBtn.addEventListener('click', edToggleShortcutsModal);
  if (edShortcutsCloseBtn) edShortcutsCloseBtn.addEventListener('click', () => { if (edShortcutsModal) edShortcutsModal.classList.add('hidden'); });
  if (edShortcutsModal) edShortcutsModal.addEventListener('click', (e) => { if (e.target === edShortcutsModal) edShortcutsModal.classList.add('hidden'); });
  document.querySelectorAll('[data-mob-tab]').forEach(b => b.addEventListener('click', () => edSetMobileTab(b.dataset.mobTab)));

  // ---- Style Spy blueprints (URL-only blueprint mode; honest about PC Bridge frame mining) ----
  const ED_STYLE_SPY_BLUEPRINTS = [
    { id: 'vox-noir', label: 'Vox Noir', desc: 'Moody dark editorial documentary look with lime-volt emphasis words placed high.', preset: 'vox-noir', gradeLabel: 'Vox Noir', capLabel: 'Editorial Serif', emphasisInk: '#CCFC16', captionBandY: 0.22, capStyle: 'editorial-serif', filterCss: 'brightness(0.88) contrast(1.26) saturate(0.82) sepia(0.06)', overlayCss: 'radial-gradient(circle,transparent 46%,rgba(0,0,0,.58) 100%)', sampleLead: 'WHY THIS', sampleEm: 'WORKS', tag: 'VOX' },
    { id: 'doc-print', label: 'Doc Print', desc: 'Desaturated newsprint warmth with serif captions anchored low for archival clarity.', preset: 'doc-print', gradeLabel: 'Doc Print', capLabel: 'Editorial Serif', emphasisInk: '#F59E0B', captionBandY: 0.72, capStyle: 'editorial-serif', filterCss: 'brightness(1.01) contrast(1.1) saturate(0.45) sepia(0.14)', overlayCss: 'none', sampleLead: 'ARCHIVE', sampleEm: 'REPORT', tag: 'DOC' },
    { id: 'aslani-maroon', label: 'Aslani Maroon', desc: 'Warm high-contrast cinema grade with bold pop captions and crimson-pink emphasis.', preset: 'cinema', gradeLabel: 'Cinema', capLabel: 'Bold CapCut', emphasisInk: '#FF4D6D', captionBandY: 0.68, capStyle: 'bold-capcut', filterCss: 'brightness(0.95) contrast(1.15) saturate(0.88) sepia(0.18) hue-rotate(-6deg)', overlayCss: 'radial-gradient(circle,transparent 55%,rgba(12,35,44,.32) 100%)', sampleLead: 'STOP', sampleEm: 'SCROLLING', tag: 'ASL' },
    { id: 'clean-editorial', label: 'Clean Editorial', desc: 'True-to-camera clean studio tone with a crisp rounded pill caption low in frame.', preset: 'clean', gradeLabel: 'Clean', capLabel: 'Minimal Pill', emphasisInk: '#58CC02', captionBandY: 0.74, capStyle: 'minimal-pill', filterCss: 'none', overlayCss: 'none', sampleLead: 'Key idea', sampleEm: 'here', tag: 'CLN' }
  ];
  // ---- Expandable Studio Deck Popover (Sheet 3B LUT-First & Sheet 4B Advanced Audio) ----
  const edStudioDeckBackdrop = document.getElementById('edStudioDeckBackdrop');
  const edGradeDeckBtn = document.getElementById('edGradeDeckBtn');
  const edDspDeckBtn = document.getElementById('edDspDeckBtn');
  function edCloseStudioDeck() {
    if (!edActiveStudioDeck || edDeckClosing) return;
    edDeckClosing = true;
    const { card, btn } = edActiveStudioDeck;
    edActiveStudioDeck = null;
    const ret = edStudioDeckReturn;
    edStudioDeckReturn = null;
    card.classList.remove('is-studio-deck');
    if (ret && ret.parent && !ret.parent.classList.contains('ed-mod-body')) {
      if (ret.next && ret.next.parentNode === ret.parent) {
        ret.parent.insertBefore(card, ret.next);
      } else {
        ret.parent.appendChild(card);
      }
    } else if (typeof edRestoreCard === 'function') {
      edRestoreCard(card.id);
    }
    if (edStudioDeckBackdrop) edStudioDeckBackdrop.classList.add('hidden');
    if (typeof edSyncDesktopSlots === 'function') edSyncDesktopSlots();
    if (btn) { btn.setAttribute('aria-expanded', 'false'); btn.textContent = '⤢ Studio'; try { btn.focus(); } catch (_) {} }
    if (typeof edSyncAllDials === 'function') edSyncAllDials();
    edDeckClosing = false;
  }
  function edOpenStudioDeck(cardId, btn) {
    const card = document.getElementById(cardId);
    if (!card || !edStudioDeckBackdrop) return;
    if (edActiveStudioDeck && edActiveStudioDeck.card === card) { edCloseStudioDeck(); return; }
    if (edExportOpen) edCloseExportPop(false);
    if (edVideosOpen) edSetVideosMenuOpen(false);
    if (edActiveStudioDeck) edCloseStudioDeck();
    edStudioDeckReturn = { parent: card.parentNode, next: card.nextSibling };
    edActiveStudioDeck = { card, btn };
    card.classList.add('is-studio-deck');
    edStudioDeckBackdrop.appendChild(card);
    edStudioDeckBackdrop.classList.remove('hidden');
    if (btn) { btn.setAttribute('aria-expanded', 'true'); btn.textContent = '× Close'; try { btn.focus(); } catch (_) {} }
    if (typeof edSyncAllDials === 'function') edSyncAllDials();
    if (typeof edRenderEqCurveSvg === 'function' && cardId === 'edDspCard') edRenderEqCurveSvg();
  }
  if (edGradeDeckBtn) edGradeDeckBtn.addEventListener('click', () => edOpenStudioDeck('edColorGradeCard', edGradeDeckBtn));
  if (edDspDeckBtn) edDspDeckBtn.addEventListener('click', () => edOpenStudioDeck('edDspCard', edDspDeckBtn));
  if (edStudioDeckBackdrop) edStudioDeckBackdrop.addEventListener('click', (e) => { if (e.target === edStudioDeckBackdrop) edCloseStudioDeck(); });

  let edActiveSpyId = 'aslani-maroon';
  let edSpyPreviewId = 'aslani-maroon';
  let edSpyFrameSrc = 'assets/rig-sample-9x16.jpg';
  let edPendingStyleBlueprint = null;
  let edSpyLastFocus = null;
  const edStyleSpyBtn = document.getElementById('edStyleSpyBtn');
  const edMobStyleSpyBtn = document.getElementById('edMobStyleSpyBtn');
  const edStyleSpyModal = document.getElementById('edStyleSpyModal');
  const edStyleSpyCloseBtn = document.getElementById('edStyleSpyCloseBtn');
  const edStyleSpyPreview = document.getElementById('edStyleSpyPreview');
  const edStyleSpyGrid = document.getElementById('edStyleSpyGrid');
  const edStyleSpyUrlInput = document.getElementById('edStyleSpyUrlInput');
  const edStyleSpyMatchBtn = document.getElementById('edStyleSpyMatchBtn');
  const edStyleSpyStatus = document.getElementById('edStyleSpyStatus');
  function edCaptureSpyFrame() {
    try {
      if (edVideo && edVideo.videoWidth > 0 && edVideo.videoHeight > 0) {
        const cv = document.createElement('canvas');
        const tw = 216, th = Math.max(120, Math.min(384, Math.round(tw * (edVideo.videoHeight / edVideo.videoWidth))));
        cv.width = tw; cv.height = th;
        cv.getContext('2d').drawImage(edVideo, 0, 0, tw, th);
        const url = cv.toDataURL('image/jpeg', 0.8);
        if (url && url.startsWith('data:image/')) return url;
      }
    } catch (_) {}
    return 'assets/rig-sample-9x16.jpg';
  }
  function edCloseStyleSpy() {
    if (edStyleSpyModal) edStyleSpyModal.classList.add('hidden');
    if (edSpyLastFocus && typeof edSpyLastFocus.focus === 'function') {
      try { edSpyLastFocus.focus(); } catch (_) {}
      edSpyLastFocus = null;
    }
  }
  function edOpenStyleSpy() {
    if (!edStyleSpyModal) return;
    edSpyLastFocus = document.activeElement;
    edSpyFrameSrc = edCaptureSpyFrame();
    edSpyPreviewId = edActiveSpyId || ED_STYLE_SPY_BLUEPRINTS[2].id;
    edRenderStyleSpyPreview();
    edRenderStyleSpyGrid();
    edStyleSpyModal.classList.remove('hidden');
    if (edStyleSpyUrlInput) edStyleSpyUrlInput.focus();
  }
  function edRenderStyleSpyPreview() {
    if (!edStyleSpyPreview) return;
    const bp = ED_STYLE_SPY_BLUEPRINTS.find(x => x.id === edSpyPreviewId) || ED_STYLE_SPY_BLUEPRINTS[0];
    const capHtml = esc(bp.sampleLead) + ' <span style="color:' + esc(bp.emphasisInk) + '">' + esc(bp.sampleEm) + '</span>';
    const isApplied = edActiveSpyId === bp.id;
    edStyleSpyPreview.innerHTML =
      '<div class="ed-spy-ba">' +
        '<div class="ed-spy-frame">' +
          '<img src="' + esc(edSpyFrameSrc) + '" alt="Original ungraded frame">' +
          '<span class="ed-spy-frame-lbl">Before</span>' +
        '</div>' +
        '<div class="ed-spy-frame">' +
          '<img src="' + esc(edSpyFrameSrc) + '" alt="Preview with ' + esc(bp.label) + '" style="filter:' + esc(bp.filterCss) + '">' +
          '<span class="ed-spy-frame-ov" style="background:' + esc(bp.overlayCss) + '"></span>' +
          '<span class="ed-spy-cap-demo is-' + esc(bp.capStyle) + '" style="top:' + Math.round(bp.captionBandY * 100) + '%">' + capHtml + '</span>' +
          '<span class="ed-spy-frame-lbl">After</span>' +
        '</div>' +
      '</div>' +
      '<div class="ed-spy-info">' +
        '<h3>' + esc(bp.label) + '</h3>' +
        '<p>' + esc(bp.desc) + '</p>' +
        '<div class="ed-spy-specs">' +
          '<span class="ed-spy-spec">Grade: <b>' + esc(bp.gradeLabel) + '</b></span>' +
          '<span class="ed-spy-spec"><i style="background:' + esc(bp.emphasisInk) + '"></i>Accent: <b>' + esc(bp.emphasisInk) + '</b></span>' +
          '<span class="ed-spy-spec">Type: <b>' + esc(bp.capLabel) + '</b></span>' +
          '<span class="ed-spy-spec">Band Y: <b>' + Math.round(bp.captionBandY * 100) + '%</b></span>' +
        '</div>' +
        '<div class="ed-spy-apply-row">' +
          '<button type="button" id="edStyleSpyApplyBtn" class="ed-spy-match-btn">' + (isApplied ? 'Apply Again' : ('Apply ' + esc(bp.label))) + '</button>' +
          '<span style="font:500 10.5px/1.2 var(--body);color:var(--muted);">' + (edSession ? 'Updates grade, captions &amp; ink immediately.' : 'Queues look for the next video you load.') + '</span>' +
        '</div>' +
      '</div>';
    const applyBtn = document.getElementById('edStyleSpyApplyBtn');
    if (applyBtn) applyBtn.addEventListener('click', () => edApplyStyleBlueprint(bp, 'Applied'));
  }
  function edRenderStyleSpyGrid() {
    if (!edStyleSpyGrid) return;
    edStyleSpyGrid.innerHTML = ED_STYLE_SPY_BLUEPRINTS.map(bp =>
      '<button type="button" class="ed-spy-card' + (edSpyPreviewId === bp.id ? ' is-active' : '') + '" aria-pressed="' + String(edSpyPreviewId === bp.id) + '" data-spy-id="' + esc(bp.id) + '">' +
        '<div class="ed-spy-thumb">' +
          '<img src="' + esc(edSpyFrameSrc) + '" alt="" style="filter:' + esc(bp.filterCss) + '">' +
          '<span class="ed-spy-frame-ov" style="background:' + esc(bp.overlayCss) + '"></span>' +
          '<span class="ed-spy-cap-demo is-' + esc(bp.capStyle) + '" style="top:' + Math.round(bp.captionBandY * 100) + '%;font-size:8px">' + esc(bp.sampleLead) + ' <span style="color:' + esc(bp.emphasisInk) + '">' + esc(bp.sampleEm) + '</span></span>' +
          '<i style="color:' + esc(bp.emphasisInk) + '">' + esc(bp.tag) + '</i>' +
        '</div>' +
        '<b>' + esc(bp.label) + '</b>' +
        '<small>' + esc(bp.gradeLabel) + ' · ' + esc(bp.capLabel) + ' · ' + Math.round(bp.captionBandY * 100) + '%</small>' +
      '</button>'
    ).join('');
  }
  function edApplyStyleBlueprint(bp, reason) {
    if (!bp) return;
    if (edSession && edSession.qaApproved) {
      if (edStyleSpyStatus) {
        edStyleSpyStatus.classList.remove('hidden');
        edStyleSpyStatus.textContent = 'Project is QA-locked — unlock to change Style Spy blueprint.';
      }
      return;
    }
    edActiveSpyId = bp.id;
    const look = ED_GRADE_LUTS[bp.preset] || ED_GRADE_LUTS.clean;
    if (edSession) {
      edRecordUndo('video');
      const keepLut = edSession.videoGrade && edSession.videoGrade.lut ? edSession.videoGrade.lut : null;
      edSession.videoGrade = Object.assign({}, look, { preset: bp.preset, lut: keepLut });
      edSession.emphasisInk = bp.emphasisInk;
      edSession.captionBandY = bp.captionBandY;
      edSession.capStyle = bp.capStyle;
      if (edGradePresets) edGradePresets.querySelectorAll('[data-ed-lut]').forEach(x => x.classList.toggle('is-active', x.dataset.edLut === bp.preset));
      edApplyVideoVisuals();
      if (typeof edSyncCapcutControlsUi === 'function') edSyncCapcutControlsUi();
      edRenderLiveOverlays(edCurrentTime);
      edSaveCurrentProject();
      edPendingStyleBlueprint = null;
    } else {
      edPendingStyleBlueprint = bp;
    }
    if (edPipelineProject) {
      edPipelineProject.emphasisInk = bp.emphasisInk;
      edPipelineProject.captionBandY = bp.captionBandY;
    }
    edRenderStyleSpyPreview();
    edRenderStyleSpyGrid();
    if (edStyleSpyStatus) {
      edStyleSpyStatus.classList.remove('hidden');
      edStyleSpyStatus.textContent = (reason ? reason + ' → ' : 'Applied ') + bp.label + (edSession ? ' (saved)' : ' (queued for next clip)');
    }
  }
  function edApplyPendingStyleBlueprint() {
    if (!edPendingStyleBlueprint || !edSession) return;
    const bp = edPendingStyleBlueprint;
    edPendingStyleBlueprint = null;
    edApplyStyleBlueprint(bp, 'Queued');
  }
  function edMatchStyleSpyUrl(rawUrl) {
    const raw = String(rawUrl || '').trim();
    if (!raw) return { error: 'Paste an http(s) reference URL, or click a blueprint card below.' };
    let parsed;
    try { parsed = new URL(raw); } catch (_) { return { error: 'Invalid URL — include https:// and a valid host.' }; }
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
      return { error: 'Only http:// and https:// reference URLs are supported.' };
    }
    const target = (parsed.hostname + parsed.pathname).toLowerCase();
    if (/(^|[./-])(vox|explainer|johnny|harris|noir)([./-]|$)/.test(target)) return { bp: ED_STYLE_SPY_BLUEPRINTS[0] };
    if (/(^|[./-])(archive|history|paper|print|news)([./-]|$)/.test(target)) return { bp: ED_STYLE_SPY_BLUEPRINTS[1] };
    if (/(^|[./-])(aslani|maroon|cinema|film|moody|podcast|doac)([./-]|$)/.test(target)) return { bp: ED_STYLE_SPY_BLUEPRINTS[2] };
    return { bp: ED_STYLE_SPY_BLUEPRINTS[3] };
  }
  if (edStyleSpyBtn) edStyleSpyBtn.addEventListener('click', edOpenStyleSpy);
  if (edMobStyleSpyBtn) edMobStyleSpyBtn.addEventListener('click', () => {
    const pop = document.getElementById('edMobGuidesPop');
    if (pop) pop.classList.add('hidden');
    edOpenStyleSpy();
  });
  if (edStyleSpyCloseBtn) edStyleSpyCloseBtn.addEventListener('click', edCloseStyleSpy);
  if (edStyleSpyModal) edStyleSpyModal.addEventListener('click', (e) => { if (e.target === edStyleSpyModal) edCloseStyleSpy(); });
  if (edStyleSpyGrid) edStyleSpyGrid.addEventListener('click', (e) => {
    const c = e.target.closest('[data-spy-id]');
    if (!c) return;
    const bp = ED_STYLE_SPY_BLUEPRINTS.find(x => x.id === c.dataset.spyId);
    if (!bp) return;
    edSpyPreviewId = bp.id;
    edRenderStyleSpyPreview();
    edRenderStyleSpyGrid();
  });
  if (edStyleSpyGrid) edStyleSpyGrid.addEventListener('dblclick', (e) => {
    const c = e.target.closest('[data-spy-id]');
    if (!c) return;
    const bp = ED_STYLE_SPY_BLUEPRINTS.find(x => x.id === c.dataset.spyId);
    if (bp) edApplyStyleBlueprint(bp, 'Selected');
  });
  function edRunStyleSpyMatch() {
    const raw = edStyleSpyUrlInput ? edStyleSpyUrlInput.value : '';
    const res = edMatchStyleSpyUrl(raw);
    if (res.error) {
      if (edStyleSpyStatus) {
        edStyleSpyStatus.classList.remove('hidden');
        edStyleSpyStatus.textContent = res.error;
      }
      return;
    }
    edSpyPreviewId = res.bp.id;
    edRenderStyleSpyPreview();
    edRenderStyleSpyGrid();
    if (edStyleSpyStatus) {
      edStyleSpyStatus.classList.remove('hidden');
      edStyleSpyStatus.textContent = 'Matched → ' + res.bp.label + '. Preview above, click Apply to update video.';
    }
  }
  if (edStyleSpyMatchBtn) edStyleSpyMatchBtn.addEventListener('click', edRunStyleSpyMatch);
  if (edStyleSpyUrlInput) edStyleSpyUrlInput.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') { e.preventDefault(); edRunStyleSpyMatch(); }
  });

  // ---- Local PC Companion Bridge read-only health check on Swarm panel open ----
  let edBridgeAbort = null;
  let edBridgeTimer = 0;
  let edBridgePollId = 0;
  function edCancelBridgeProbe() {
    if (edBridgeTimer) { clearTimeout(edBridgeTimer); edBridgeTimer = 0; }
    if (edBridgeAbort) { try { edBridgeAbort.abort(); } catch (_) {} edBridgeAbort = null; }
  }
  async function edProbeCompanionBridge() {
    const chip = document.getElementById('swBridgeChip');
    if (!chip) return;
    edCancelBridgeProbe();
    const ctrl = typeof AbortController === 'function' ? new AbortController() : null;
    edBridgeAbort = ctrl;
    edBridgeTimer = ctrl ? setTimeout(() => { try { ctrl.abort(); } catch (_) {} }, 1400) : 0;
    try {
      const res = await fetch('http://127.0.0.1:8793/health', ctrl ? { signal: ctrl.signal } : undefined);
      if (!res.ok) throw new Error('offline');
      const data = await res.json();
      if (!(window.SFX_SWARM && window.SFX_SWARM.getState && window.SFX_SWARM.getState().panelOpen)) return;
      if (data && data.ok) {
        chip.className = 'sw-bridge-chip is-on';
        chip.textContent = data.hasFfmpeg ? 'PC Bridge · FFmpeg' : 'PC Bridge · No FFmpeg';
      } else {
        chip.className = 'sw-bridge-chip is-off';
        chip.textContent = 'PC Bridge · Off';
      }
    } catch (_) {
      if (ctrl && ctrl.signal && ctrl.signal.aborted) return;
      if (window.SFX_SWARM && window.SFX_SWARM.getState && window.SFX_SWARM.getState().panelOpen) {
        chip.className = 'sw-bridge-chip is-off';
        chip.textContent = 'PC Bridge · Off';
      }
    } finally {
      if (edBridgeAbort === ctrl) edBridgeAbort = null;
      if (edBridgeTimer) { clearTimeout(edBridgeTimer); edBridgeTimer = 0; }
    }
  }
  window.addEventListener('sfx-swarm-panel', (e) => {
    const open = !!(e && e.detail && e.detail.open);
    const hdrBtn = document.getElementById('edSwarmHeaderBtn');
    if (hdrBtn) hdrBtn.setAttribute('aria-expanded', String(open));
    if (edBridgePollId) { clearInterval(edBridgePollId); edBridgePollId = 0; }
    if (open) {
      edUpdateSwarmPlayhead(VED ? VED.formatTimecode(edCurrentTime) : '00:00.00');
      edProbeCompanionBridge();
      edBridgePollId = setInterval(edProbeCompanionBridge, 10000);
    } else {
      edCancelBridgeProbe();
    }
  });
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden && window.SFX_SWARM && window.SFX_SWARM.getState && window.SFX_SWARM.getState().panelOpen) {
      edProbeCompanionBridge();
    }
  });

  const bindCompInput = (id, key, isNum) => {
    const el = document.getElementById(id);
    if (!el) return;
    el.addEventListener(el.tagName === 'SELECT' ? 'change' : 'input', () => {
      if (!edSession) return;
      const cur = (CC && CC.normalizeCompositing) ? CC.normalizeCompositing(edSession.compositing) : {};
      cur[key] = isNum ? Number(el.value) : el.value;
      edSession.compositing = (CC && CC.normalizeCompositing) ? CC.normalizeCompositing(cur) : cur;
      edApplyVideoVisuals();
      edSaveCurrentProject();
    });
  };
  bindCompInput('edCompOp', 'opacity', true);
  bindCompInput('edCompBlur', 'blurPx', true);
  bindCompInput('edCompBlend', 'blendMode', false);
  bindCompInput('edMaskShape', 'maskShape', false);
  bindCompInput('edMaskFeather', 'maskFeather', true);
  const edFlipHBtn = document.getElementById('edFlipHBtn');
  if (edFlipHBtn) edFlipHBtn.addEventListener('click', () => {
    if (!edSession) return;
    edSession.compositing = Object.assign({}, edSession.compositing || {}, { flipH: !(edSession.compositing && edSession.compositing.flipH) });
    edApplyVideoVisuals(); edSaveCurrentProject();
  });
  const edFlipVBtn = document.getElementById('edFlipVBtn');
  if (edFlipVBtn) edFlipVBtn.addEventListener('click', () => {
    if (!edSession) return;
    edSession.compositing = Object.assign({}, edSession.compositing || {}, { flipV: !(edSession.compositing && edSession.compositing.flipV) });
    edApplyVideoVisuals(); edSaveCurrentProject();
  });
  const edCompResetBtn = document.getElementById('edCompResetBtn');
  if (edCompResetBtn) edCompResetBtn.addEventListener('click', () => {
    if (!edSession || !CC) return;
    edSession.compositing = CC.normalizeCompositing(null);
    edApplyVideoVisuals(); edSaveCurrentProject();
  });

  const bindTransInput = (id, key, isNum) => {
    const el = document.getElementById(id);
    if (!el) return;
    el.addEventListener(el.tagName === 'SELECT' ? 'change' : 'input', () => {
      if (!edSession) return;
      const cur = (CC && CC.normalizeTransition) ? CC.normalizeTransition(edSession.transition) : {};
      cur[key] = isNum ? Number(el.value) : el.value;
      edSession.transition = (CC && CC.normalizeTransition) ? CC.normalizeTransition(cur) : cur;
      edApplyVideoVisuals(); edSaveCurrentProject();
    });
  };
  bindTransInput('edTransIn', 'in', false);
  bindTransInput('edTransOut', 'out', false);
  bindTransInput('edTransDur', 'durS', true);

  const edSpeedCurveRow = document.getElementById('edSpeedCurveRow');
  if (edSpeedCurveRow) edSpeedCurveRow.addEventListener('click', (e) => {
    const b = e.target.closest('[data-speed-curve]');
    if (!b || !edSession) return;
    edSession.speedCurve = b.dataset.speedCurve;
    if (edSession.speedCurve === 'normal' && edVideo) {
      try { edVideo.playbackRate = Math.max(0.5, Math.min(2, Number(edSession.playbackRate) || 1)); } catch (_) {}
    }
    edSyncCapcutControlsUi(); edSaveCurrentProject();
  });
  const edCapStyleRow = document.getElementById('edCapStyleRow');
  if (edCapStyleRow) edCapStyleRow.addEventListener('click', (e) => {
    const b = e.target.closest('[data-cap-style]');
    if (!b || !edSession) return;
    edSession.capStyle = b.dataset.capStyle;
    edSyncCapcutControlsUi(); edRenderLiveOverlays(edCurrentTime); edSaveCurrentProject();
  });
  const edCapY = document.getElementById('edCapY');
  if (edCapY) edCapY.addEventListener('input', () => {
    if (!edSession) return;
    edSession.captionBandY = Math.max(0.2, Math.min(0.85, Number(edCapY.value) / 100));
    edSyncCapcutControlsUi(); edRenderLiveOverlays(edCurrentTime); edSaveCurrentProject();
  });
  const edDuckBtn = document.getElementById('edDuckBtn');
  if (edDuckBtn) edDuckBtn.addEventListener('click', () => {
    if (!edSession || !CC) return;
    const d = CC.normalizeDucking(edSession.ducking);
    d.enabled = !d.enabled;
    edSession.ducking = d;
    edSyncCapcutControlsUi(); edSaveCurrentProject();
  });
  const edDuckDb = document.getElementById('edDuckDb');
  if (edDuckDb) edDuckDb.addEventListener('input', () => {
    if (!edSession || !CC) return;
    const d = CC.normalizeDucking(edSession.ducking);
    d.amountDb = Number(edDuckDb.value);
    edSession.ducking = d;
    edSyncCapcutControlsUi(); edSaveCurrentProject();
  });
  const edPitch = document.getElementById('edPitch');
  if (edPitch) edPitch.addEventListener('input', () => {
    if (!edSession) return;
    edSession.pitchSemitones = Math.max(-12, Math.min(12, Number(edPitch.value)));
    edSyncCapcutControlsUi(); edSaveCurrentProject();
  });
  const edFadeCurve = document.getElementById('edFadeCurve');
  if (edFadeCurve) edFadeCurve.addEventListener('change', () => {
    if (!edSession) return;
    edSession.fadeCurve = edFadeCurve.value;
    edSaveCurrentProject();
  });

  const edMarkAddBtn = document.getElementById('edMarkAddBtn');
  if (edMarkAddBtn) edMarkAddBtn.addEventListener('click', edDropMarkerAtPlayhead);
  const edMarkPrevBtn = document.getElementById('edMarkPrevBtn');
  if (edMarkPrevBtn) edMarkPrevBtn.addEventListener('click', () => {
    if (!edSession || !CC) return;
    const m = CC.findAdjacentMarker(edSession.markers, edCurrentTime, -1);
    if (m) edSeek(m.t);
  });
  const edMarkNextBtn = document.getElementById('edMarkNextBtn');
  if (edMarkNextBtn) edMarkNextBtn.addEventListener('click', () => {
    if (!edSession || !CC) return;
    const m = CC.findAdjacentMarker(edSession.markers, edCurrentTime, 1);
    if (m) edSeek(m.t);
  });
  const edFreezeBtn = document.getElementById('edFreezeBtn');
  if (edFreezeBtn) edFreezeBtn.addEventListener('click', edToggleFreezeFrame);
  const edCopyAttrsBtn = document.getElementById('edCopyAttrsBtn');
  if (edCopyAttrsBtn) edCopyAttrsBtn.addEventListener('click', () => {
    if (!edSession || !edAttrClipboard) return;
    edAttrClipboard.copy(edSession);
    edSyncCapcutControlsUi();
    toast('Copied clip attributes', 1200);
  });
  const edPasteAttrsBtn = document.getElementById('edPasteAttrsBtn');
  if (edPasteAttrsBtn) edPasteAttrsBtn.addEventListener('click', () => {
    if (!edSession || !edAttrClipboard) return;
    if (edAttrClipboard.paste(edSession)) {
      edApplyVideoVisuals(); edRenderLiveOverlays(edCurrentTime); edSaveCurrentProject();
      toast('Pasted clip attributes', 1200);
    }
  });
  const edMarkerList = document.getElementById('edMarkerList');
  if (edMarkerList) edMarkerList.addEventListener('click', (e) => {
    const del = e.target.closest('[data-mk-del]');
    if (del && edSession && CC) {
      e.stopPropagation();
      edSession.markers = CC.removeMarkerAt(edSession.markers, Number(del.dataset.mkDel));
      edRenderMarkersUi(); edRenderVideoTrack(); edSaveCurrentProject();
      return;
    }
    const chip = e.target.closest('[data-mk-jump]');
    if (chip) edSeek(Number(chip.dataset.mkJump));
  });
  if (edV1Lane) edV1Lane.addEventListener('pointerdown', (e) => {
    const pin = e.target.closest('[data-mk-pin]');
    if (pin) e.stopPropagation();
  });
  if (edV1Lane) edV1Lane.addEventListener('click', (e) => {
    const pin = e.target.closest('[data-mk-pin]');
    if (pin) { e.stopPropagation(); edSeek(Number(pin.dataset.mkPin)); }
  });

  edRegisterAgentApiHost();

  edMediaRestorePromise = edRestorePersistedMedia();

  if (state.session) {
    if (state.session.ended) {
      showReport();
    } else if (state.session.index >= state.session.deck.length) {
      finishSession();
    } else {
      showStart();
    }
  } else {
    showStart();
  }

  // Optional auto-connect for live AI Swarm rooms: ?project=<id>&relay=<url>&key=<roomKey>
  const agentPresenceBar = document.getElementById('agentPresenceBar');
  const agentPresenceText = document.getElementById('agentPresenceText');
  const agentPresenceWatchBtn = document.getElementById('agentPresenceWatchBtn');
  let apActiveTarget = null;
  let apLastLocalTs = 0;

  function renderAgentPresence(info) {
    if (!agentPresenceBar || !agentPresenceText) return;
    if (!info || (!info.count && !info.activeCount)) {
      agentPresenceBar.classList.add('hidden');
      apActiveTarget = null;
      return;
    }
    const isGemini = String(info.source || '').toLowerCase() === 'gemini';
    const count = info.count || info.activeCount || 1;
    const room = info.room || 'job-1';
    const actor = isGemini ? 'Gemini agent' : (info.source === 'pipeline' ? 'Pipeline swarm' : 'AI Swarm');
    const detail = info.lastStatus ? (' — ' + String(info.lastStatus).slice(0, 42)) : '';
    agentPresenceBar.classList.remove('hidden');
    agentPresenceBar.classList.toggle('is-gemini', isGemini);
    agentPresenceText.textContent = actor + ' editing "' + room + '" (' + count + ' active)' + detail;
    apActiveTarget = { room, relay: info.relay || '' };
  }

  function resolvePresenceRelayBase() {
    try {
      const sp = new URLSearchParams(window.location.search || '');
      const paramRelay = sp.get('relay');
      if (paramRelay) {
        try { localStorage.setItem('soundfit-swarm-relay', paramRelay); } catch (_) {}
        return paramRelay.replace(/\/+$/, '');
      }
      const saved = localStorage.getItem('soundfit-swarm-relay');
      if (saved) return saved.replace(/\/+$/, '');
      if (location.hostname === '127.0.0.1' || location.hostname === 'localhost') {
        return 'http://127.0.0.1:8792';
      }
      if (typeof SYNC_URL === 'string' && SYNC_URL) {
        return SYNC_URL.replace(/\/+$/, '');
      }
    } catch (_) {}
    return '';
  }

  async function pollAgentPresence() {
    if (document.hidden) return;
    if (!startScreen || startScreen.classList.contains('hidden')) return;
    if (Date.now() - apLastLocalTs < 12000) return;
    const relayBase = resolvePresenceRelayBase();
    if (!relayBase) return;
    try {
      const sp = new URLSearchParams(window.location.search || '');
      const key = sp.get('key') || '';
      let roomsQp = '';
      try {
        const pair = JSON.parse(localStorage.getItem('soundfit-swarm-pair-v1') || 'null');
        if (pair && pair.projectId) roomsQp = '?rooms=' + encodeURIComponent(pair.projectId);
      } catch (_) {}
      const hdrs = key ? { Authorization: 'Bearer ' + key } : {};
      const res = await fetch(relayBase + '/api/presence' + roomsQp, {
        headers: hdrs,
        signal: AbortSignal.timeout ? AbortSignal.timeout(2000) : undefined
      });
      if (!res.ok) return;
      const data = await res.json();
      const top = data && Array.isArray(data.activeRooms) && data.activeRooms[0];
      if (top) renderAgentPresence(Object.assign({ relay: relayBase }, top));
      else renderAgentPresence(null);
    } catch (_) {
      // Relay offline: keep home menu completely quiet with zero console noise.
    }
  }

  if (typeof BroadcastChannel !== 'undefined') {
    try {
      const apBc = new BroadcastChannel('soundfit-swarm-presence');
      apBc.onmessage = (m) => {
        if (m && m.data && m.data.activeCount > 0) {
          apLastLocalTs = Date.now();
          renderAgentPresence(m.data);
        }
      };
    } catch (_) {}
  }

  if (agentPresenceWatchBtn) {
    agentPresenceWatchBtn.addEventListener('click', () => {
      const target = apActiveTarget || { room: 'job-1', relay: resolvePresenceRelayBase() || 'http://127.0.0.1:8792' };
      showEditor();
      if (window.SFX_SWARM) {
        window.SFX_SWARM.setPanelOpen(true);
        if (target.relay) {
          let readKey = '';
          try {
            const pair = JSON.parse(localStorage.getItem('soundfit-swarm-pair-v1') || 'null');
            if (pair && pair.projectId === target.room && pair.readKey) readKey = pair.readKey;
          } catch (_) {}
          window.SFX_SWARM.connect({ url: target.relay, projectId: target.room, key: readKey });
        }
      }
    });
  }

  pollAgentPresence();
  setInterval(pollAgentPresence, 8000);

  (() => {
    try {
      const sp = new URLSearchParams(window.location.search || '');
      const project = sp.get('project');
      const swarmMode = sp.get('swarm');
      if (project || swarmMode === 'demo') {
        showEditor();
        if (window.SFX_SWARM) {
          window.SFX_SWARM.setPanelOpen(true);
          if (swarmMode === 'demo') {
            window.SFX_SWARM.runDemo();
          } else if (project) {
            window.SFX_SWARM.connect({
              url: sp.get('relay') || resolvePresenceRelayBase() || 'http://127.0.0.1:8792',
              projectId: project,
              key: sp.get('key') || ''
            });
          }
        }
      }
    } catch (_) {}
  })();

  window.addEventListener('pagehide', () => {
    edSaveCurrentProject();
    edLocalClips.forEach(c => { try { if (c.src && c.src.startsWith('blob:')) URL.revokeObjectURL(c.src); } catch (_) {} });
    edMusicLibrary.forEach(m => { try { if (m.objectUrl && m.objectUrl.startsWith('blob:')) URL.revokeObjectURL(m.objectUrl); } catch (_) {} });
    selUrls.forEach(u => { try { if (u && u.startsWith('blob:')) URL.revokeObjectURL(u); } catch (_) {} });
    const g = edVideo && edVideoAudioGraphMap.get(edVideo);
    if (g && g.ctx) { try { g.ctx.close(); } catch (_) {} }
  });
})();

