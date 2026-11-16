(function (root) {
  'use strict';

  const RULES = {
    notTextScoreMax: 3,
    notTextTapsToPark: 2,
    notTextParkMinCaptions: 2,
    lowParkMinScores: 3,
    lowParkMinCaptions: 3,
    lowParkMinAnimations: 2,
    lowFallbackMinScores: 4,
    lowFallbackMeanMax: 3.5,
    watchMeanMax: 4,
    watchMeanMinN: 3,
    categoryParkedToWatch: 2,
    categoryParkedPlusSignalToWatch: 1,
    categorySignalMin: 2,
    acousticKinMinCos: 0.7,
    longTransitionSeconds: 1.5,
    minActiveSounds: 4
  };

  const STATUS_ORDER = { parked: 0, watch: 1, contextual: 2, fit: 3, mixed: 4, unrated: 5 };
  const LABELS = {
    parked: 'NOT FOR TEXT',
    watch: 'WATCH',
    contextual: 'BOTH WAYS',
    fit: 'TEXT-READY',
    mixed: 'MIXED',
    unrated: 'UNRATED'
  };

  function verdictOf(r) {
    if (r && (r.verdict === 'fits' || r.verdict === 'off' || r.verdict === 'not-for-text')) return r.verdict;
    if (r && r.flaw) return 'off';
    if (r && Array.isArray(r.flaws) && r.flaws.length) return 'off';
    return null;
  }

  function validScore(v) {
    const n = Number(v);
    return Number.isFinite(n) && n >= 1 && n <= 10 ? n : null;
  }

  function baseEvidence(ratings) {
    const ev = {
      n: 0, fits: 0, off: 0, notForText: 0, low: 0, high: 0,
      scoreSum: 0, mean: null,
      captions: new Set(), animations: new Set(),
      notTextCaptions: new Set(), lowCaptions: new Set(), lowAnimations: new Set()
    };
    for (const r of ratings) {
      const verdict = verdictOf(r);
      const score = validScore(r.score);
      const caption = String(r.caption || r.captionPlain || '').trim();
      const animation = String(r.animation || '').trim();
      ev.n++;
      if (score != null) {
        ev.scoreSum += score;
        if (score <= RULES.notTextScoreMax) ev.low++;
        if (score >= 7) ev.high++;
      }
      if (caption) ev.captions.add(caption);
      if (animation) ev.animations.add(animation);
      if (verdict === 'fits') ev.fits++;
      else if (verdict === 'not-for-text') {
        ev.notForText++;
        if (caption) ev.notTextCaptions.add(caption);
      } else if (verdict === 'off') ev.off++;
      if (score != null && score <= RULES.notTextScoreMax) {
        if (caption) ev.lowCaptions.add(caption);
        if (animation) ev.lowAnimations.add(animation);
      }
    }
    ev.mean = ev.n ? ev.scoreSum / ev.n : null;
    ev.distinctCaptions = ev.captions.size;
    ev.distinctAnimations = ev.animations.size;
    ev.notTextDistinctCaptions = ev.notTextCaptions.size;
    ev.lowDistinctCaptions = ev.lowCaptions.size;
    ev.lowDistinctAnimations = ev.lowAnimations.size;
    delete ev.scoreSum;
    delete ev.captions;
    delete ev.animations;
    delete ev.notTextCaptions;
    delete ev.lowCaptions;
    delete ev.lowAnimations;
    return ev;
  }

  function parkReason(ev) {
    if (ev.fits > 0) return null;
    if (ev.notForText >= RULES.notTextTapsToPark && ev.notTextDistinctCaptions >= RULES.notTextParkMinCaptions) {
      return 'direct';
    }
    if (ev.notForText >= 1 &&
        ev.low >= RULES.lowParkMinScores &&
        ev.lowDistinctCaptions >= RULES.lowParkMinCaptions &&
        ev.lowDistinctAnimations >= RULES.lowParkMinAnimations) {
      return 'scores';
    }
    if (ev.low >= RULES.lowFallbackMinScores &&
        ev.lowDistinctCaptions >= RULES.lowParkMinCaptions + 1 &&
        ev.lowDistinctAnimations >= RULES.lowParkMinAnimations &&
        ev.mean != null && ev.mean <= RULES.lowFallbackMeanMax) {
      return 'scores';
    }
    return null;
  }

  function watchReason(ev) {
    if (ev.fits > 0) return null;
    if (ev.notForText >= 1) return 'direct';
    if (ev.low >= RULES.lowParkMinScores && ev.lowDistinctAnimations >= 2) return 'scores';
    if (ev.mean != null && ev.mean <= RULES.watchMeanMax && ev.n >= RULES.watchMeanMinN && ev.distinctAnimations >= 2) return 'scores';
    return null;
  }

  // A riser or a long whoosh is punctuation for scene changes, not for a
  // caption that lands in under a second. Keep them out of text decks even
  // before anyone rates them.
  function isBlockedForText(meta) {
    if (!meta) return false;
    const role = String(meta.role || '').toLowerCase();
    if (/riser|reverse swell/.test(role)) return true;
    const duration = Number(meta.duration) || 0;
    return duration >= RULES.longTransitionSeconds && /whoosh|swoosh|reverse crash/.test(role);
  }

  function makeBase(ev, meta) {
    if (isBlockedForText(meta)) return { status: 'parked', source: 'rule' };
    const park = parkReason(ev);
    const watch = park ? null : watchReason(ev);
    const bothWays = ev.fits > 0 && ev.notForText > 0;
    let status = 'mixed';
    let source = 'none';
    if (park) { status = 'parked'; source = park; }
    else if (bothWays) { status = 'contextual'; source = 'direct'; }
    else if (watch) { status = 'watch'; source = watch; }
    else if (ev.fits > 0) { status = 'fit'; source = 'fit'; }
    else if (ev.n === 0) { status = 'unrated'; source = 'none'; }
    else if (ev.mean != null && ev.mean >= 7 && ev.low === 0 && ev.notForText === 0) { status = 'fit'; source = 'scores'; }
    return { status, source };
  }

  function confidenceFor(status, ev, source) {
    if (status === 'parked') return ev.notForText >= RULES.notTextTapsToPark ? 3 : 2;
    if (status === 'contextual') return 2;
    if (status === 'watch') {
      if (source === 'category' || source === 'acoustics') return 1;
      if (ev.notForText >= 1 && ev.low >= 2) return 3;
      return 2;
    }
    if (status === 'fit') {
      if (ev.fits >= 2 || (ev.fits >= 1 && ev.n >= 3)) return 3;
      if (ev.fits >= 1 || (ev.n >= 3 && ev.mean != null && ev.mean >= 7)) return 2;
      return 1;
    }
    return 0;
  }

  function reasonsFor(item) {
    const ev = item.evidence;
    const reasons = [];
    if (item.status === 'parked') {
      reasons.push(item.source === 'rule'
        ? 'Hidden by rule: risers and long whooshes are scene punctuation, not caption sounds.'
        : 'No fits yet, so this is parked as a non-text sound.');
    } else if (item.status === 'watch') {
      reasons.push('Not enough breadth to park it; it stays in the deck.');
    } else if (item.status === 'contextual') {
      reasons.push('It fits some contexts and not others; keep it as a conditional choice.');
    } else if (item.status === 'fit') {
      reasons.push('Use it under captions before reaching for a park.');
    } else if (item.status === 'unrated') {
      reasons.push('No ratings yet.');
    }
    if (item.categoryWatch && item.categoryWatch.reason) reasons.push(item.categoryWatch.reason);
    if (item.kinParked && item.kinParked.length) {
      item.kinParked.forEach(k => {
        reasons.push('CLAP acoustic kin ' + k.sound + ' (cos ' + k.cos.toFixed(2) + ') is parked.');
      });
    }
    if (ev.notForText > 0) {
      reasons.push(ev.notForText + ' not-for-text tap' + (ev.notForText === 1 ? '' : 's') +
        ' across ' + ev.notTextDistinctCaptions + ' caption' + (ev.notTextDistinctCaptions === 1 ? '' : 's') + '.');
    }
    if (ev.low > 0) {
      reasons.push(ev.low + ' score' + (ev.low === 1 ? '' : 's') + ' at ' + RULES.notTextScoreMax +
        ' or below across ' + ev.lowDistinctAnimations + ' animation' + (ev.lowDistinctAnimations === 1 ? '' : 's') + '.');
    }
    if (ev.fits > 0) reasons.push(ev.fits + ' IT FITS tap' + (ev.fits === 1 ? '' : 's') + '.');
    if (ev.mean != null) reasons.push('Mean ' + ev.mean.toFixed(1) + '/10 across ' + ev.n + ' rating' + (ev.n === 1 ? '' : 's') + '.');
    return reasons;
  }

  function inferAll(soundNames, ratings, catalog) {
    const list = Array.isArray(ratings) ? ratings : [];
    const names = Array.isArray(soundNames) ? soundNames.slice() : Object.keys((catalog && catalog.sounds) || {});
    const bySound = {};
    const blockedNames = [];
    for (const name of names) {
      const rs = list.filter(r => r && r.sound === name);
      const ev = baseEvidence(rs);
      const meta = (catalog && catalog.sounds && catalog.sounds[name]) || {};
      const blocked = isBlockedForText(meta);
      if (blocked) blockedNames.push(name);
      const base = makeBase(ev, meta);
      bySound[name] = {
        sound: name,
        status: base.status,
        source: base.source,
        label: LABELS[base.status],
        blocked,
        confidence: confidenceFor(base.status, ev, base.source),
        evidence: ev,
        kind: meta.kind || 'unknown',
        kindLabel: meta.kindLabel || 'Uncategorised',
        role: meta.role || '',
        note: meta.note || '',
        path: meta.path || ('assets/sfx/' + name),
        ref: meta.ref || ('catalog.json#sounds/' + name),
        neighbors: (meta.neighbors || []).map(n => ({ ...n })),
        kinParked: [],
        categoryWatch: null,
        reasons: []
      };
    }

    for (const name of names) {
      const item = bySound[name];
      const meta = (catalog && catalog.sounds && catalog.sounds[name]) || {};
      for (const n of item.neighbors) {
        const other = bySound[n.sound];
        if (other && !other.blocked && other.status === 'parked' && n.cos >= RULES.acousticKinMinCos) {
          item.kinParked.push({ sound: n.sound, cos: n.cos });
        }
      }
      if (!item.blocked && item.status !== 'parked' && item.evidence.fits === 0) {
        const peers = names.map(x => bySound[x]).filter(x => x.kind === item.kind && !x.blocked);
        const parkedPeers = peers.filter(x => x.status === 'parked');
        const signalPeers = peers.filter(x => x.evidence.notForText > 0);
        let watchReason = null;
        let watchSource = null;
        if (parkedPeers.length >= RULES.categoryParkedToWatch) {
          watchReason = parkedPeers.length + ' of ' + peers.length + ' ' + (item.kindLabel || item.kind).toLowerCase() + ' sounds are parked for text.';
          watchSource = 'category';
        } else if (parkedPeers.length >= RULES.categoryParkedPlusSignalToWatch && signalPeers.length >= RULES.categorySignalMin) {
          watchReason = 'This category is showing repeated not-for-text signals (' + signalPeers.length + ' of ' + peers.length + ').';
          watchSource = 'category';
        }
        if (!watchReason && item.kinParked.length) {
          watchReason = 'An acoustically close sound is parked; treat this as a sibling risk, not a verdict.';
          watchSource = 'acoustics';
        }
        if (watchReason) {
          item.categoryWatch = { kind: item.kind, kindLabel: item.kindLabel, peers: peers.length, parkedPeers: parkedPeers.length, source: watchSource, reason: watchReason };
          if (item.status === 'unrated' || (item.status === 'mixed' && item.evidence.mean != null && item.evidence.mean < 6.5)) {
            item.status = 'watch';
            item.source = watchSource;
            item.label = watchSource === 'category' ? 'CATEGORY WATCH' : 'WATCH';
            item.confidence = 1;
          }
        }
      }
    }

    for (const name of names) {
      const item = bySound[name];
      item.reasons = reasonsFor(item);
    }

    const parked = names.filter(n => bySound[n].status === 'parked');
    const watch = names.filter(n => bySound[n].status === 'watch');
    const fit = names.filter(n => bySound[n].status === 'fit');
    const eligible = names.filter(n => !bySound[n].blocked);
    const active = eligible.filter(n => bySound[n].status !== 'parked');
    const useActive = active.length >= RULES.minActiveSounds ? active : eligible.slice();
    const counts = { parked: parked.length, blocked: blockedNames.length, watch: watch.length, fit: fit.length, contextual: names.filter(n => bySound[n].status === 'contextual').length, mixed: names.filter(n => bySound[n].status === 'mixed').length, unrated: names.filter(n => bySound[n].status === 'unrated').length };
    const sorted = names.slice().sort((a, b) => {
      const d = STATUS_ORDER[bySound[a].status] - STATUS_ORDER[bySound[b].status];
      if (d) return d;
      if (bySound[a].confidence !== bySound[b].confidence) return bySound[b].confidence - bySound[a].confidence;
      return a.localeCompare(b);
    });
    return { bySound, sorted, parked, watch, fit, active, blocked: blockedNames, deckPool: useActive, counts, rules: RULES };
  }

  const api = { RULES, STATUS_ORDER, LABELS, verdictOf, inferAll, baseEvidence, isBlockedForText };
  root.SFX_INFER = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
