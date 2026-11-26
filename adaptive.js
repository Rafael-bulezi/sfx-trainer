(function (root) {
  'use strict';

  const RULES = {
    roundAnimations: 6,
    roundSounds: 10,
    benchRounds: 2,
    retireStrikes: 2,
    strikeScoreMax: 2,
    strikeTagMin: 3,
    exploreShare: 0.4,
    exploitShare: 0.3,
    provenMean: 7,
    ucbC: 0.28,
    priorWeight: 0.1,
    minSounds: 4,
    // The CSS entrance animations have a real break here: 400 ms then 420 ms.
    fastTextMaxMs: 400
  };

  // Text-use tiers. A riser, drone, bed or swell is never a text sound; a
  // whoosh or sweep only sits under text that lands fast. Everything else is core.
  const TEXT_ROLES = [
    { role: 'never', why: 'riser, drone, bed or swell', test: /(riser|drone|shimmer|bed|swell|reverse)/i },
    { role: 'fast', why: 'whoosh or sweep', test: /(whoosh|swoosh|sweep|movement|slice|wipe)/i }
  ];

  function textRoleOf(name, meta) {
    const hay = ((meta && meta.role) || '') + ' ' + (name || '');
    for (const role of TEXT_ROLES) {
      if (role.test.test(hay)) return role.role;
    }
    return 'core';
  }

  function isFastText(animation, maxMs) {
    const ms = Number(animation && animation.durationMs);
    return Number.isFinite(ms) && ms > 0 && ms <= (maxMs || RULES.fastTextMaxMs);
  }

  const FAMILY_ORDER = ['type', 'word', 'accent', 'line'];

  function tagsOf(rating) {
    const flaws = Array.isArray(rating && rating.flaws) ? rating.flaws.length
      : (rating && rating.flaw ? 1 : 0);
    const likes = Array.isArray(rating && rating.likes) ? rating.likes.length : 0;
    return flaws + likes;
  }

  function scoreOf(rating) {
    const n = Number(rating && rating.score);
    return Number.isFinite(n) && n >= 1 && n <= 10 ? n : null;
  }

  function isStrike(rating, rules) {
    const score = scoreOf(rating);
    return score != null && score <= rules.strikeScoreMax && tagsOf(rating) >= rules.strikeTagMin;
  }

  function soundEvidence(ratings, currentRound, rules) {
    const bySound = {};
    for (const rating of ratings) {
      const name = rating && rating.sound;
      if (!name) continue;
      if (!bySound[name]) {
        bySound[name] = {
          n: 0, sum: 0, mean: null, fits: 0, low: 0,
          strikes: 0, lastStrikeRound: null,
          animations: new Set(), lastRound: null
        };
      }
      const ev = bySound[name];
      const score = scoreOf(rating);
      const round = Number(rating.round);
      ev.n++;
      if (score != null) {
        ev.sum += score;
        if (score <= rules.strikeScoreMax) ev.low++;
      }
      if (rating.verdict === 'fits') ev.fits++;
      if (rating.animation) ev.animations.add(String(rating.animation));
      if (Number.isFinite(round)) {
        ev.lastRound = ev.lastRound == null ? round : Math.max(ev.lastRound, round);
      }
      if (isStrike(rating, rules)) {
        ev.strikes++;
        if (Number.isFinite(round)) {
          ev.lastStrikeRound = ev.lastStrikeRound == null ? round : Math.max(ev.lastStrikeRound, round);
        }
      }
    }
    for (const ev of Object.values(bySound)) {
      ev.mean = ev.n ? ev.sum / ev.n : null;
      ev.fitRate = ev.n ? ev.fits / ev.n : 0;
      ev.strikeActive = ev.lastStrikeRound == null ? false
        : currentRound - ev.lastStrikeRound <= rules.benchRounds;
      delete ev.sum;
      ev.animations = ev.animations.size;
    }
    return bySound;
  }

  function shuffle(list, rng) {
    const arr = list.slice();
    for (let i = arr.length - 1; i > 0; i--) {
      const j = Math.floor(rng() * (i + 1));
      [arr[i], arr[j]] = [arr[j], arr[i]];
    }
    return arr;
  }

  function jitter(rng) {
    return rng() * 0.001;
  }

  function soundScore(name, ev, prior, totalRatings, rules) {
    const e = ev || { n: 0, mean: null, fitRate: 0, strikes: 0, low: 0 };
    const p = Number.isFinite(prior) ? prior : 0.5;
    const quality = e.n
      ? (e.mean / 10) * 0.68 + e.fitRate * 0.22 + p * rules.priorWeight
      : p * 0.5;
    const exploration = rules.ucbC * Math.sqrt(Math.log(totalRatings + 2) / (e.n + 1));
    const lowPenalty = e.mean != null && e.mean <= 3 ? 0.35 : 0;
    return quality + exploration - lowPenalty;
  }

  function pickSounds(pool, ev, options) {
    const { roundSounds, rules, prior, totalRatings, rng, lastSounds, roleOf, maxFast } = options;
    const byName = name => ev[name] || { n: 0, mean: null, fitRate: 0 };
    const retired = [];
    const benched = [];
    const notRetired = [];
    for (const name of pool) {
      const e = byName(name);
      if (e.strikes >= rules.retireStrikes) retired.push(name);
      else if (e.strikeActive) benched.push(name);
      else notRetired.push(name);
    }

    const recent = new Set(lastSounds || []);
    let eligible = notRetired.filter(name => !recent.has(name));
    if (eligible.length < roundSounds) eligible = notRetired.slice();
    if (eligible.length < roundSounds) eligible = visibleBackup(pool, retired, rules);
    if (eligible.length < rules.minSounds) eligible = pool.slice();

    const unique = Array.from(new Set(eligible));
    const chosen = [];
    const used = new Set();
    // Only as many fast-text sounds as the round has fast-text animations;
    // anything more would be dealt onto text too slow for it.
    const fastCap = roleOf ? Math.max(0, Number.isFinite(maxFast) ? maxFast : roundSounds) : roundSounds;
    let fastChosen = 0;
    const add = name => {
      if (used.has(name) || chosen.length >= roundSounds) return;
      if (roleOf && roleOf(name) === 'fast') {
        if (fastChosen >= fastCap) return;
        fastChosen++;
      }
      used.add(name);
      chosen.push(name);
    };

    const fresh = shuffle(unique.filter(n => byName(n).n === 0), rng);
    const light = shuffle(unique.filter(n => byName(n).n > 0 && byName(n).n <= 2), rng)
      .sort((a, b) => byName(a).n - byName(b).n);
    const proven = shuffle(unique.filter(n => {
      const e = byName(n);
      return e.n > 0 && e.mean != null && e.mean >= rules.provenMean;
    }), rng).sort((a, b) => (byName(b).mean - byName(a).mean) || jitter(rng) - jitter(rng));

    const exploreQuota = Math.min(
      roundSounds,
      Math.round(roundSounds * rules.exploreShare) + (unique.length < roundSounds ? roundSounds - unique.length : 0)
    );
    const exploitQuota = Math.min(
      Math.floor(roundSounds * rules.exploitShare),
      proven.length
    );

    let explore = 0;
    for (const name of fresh.concat(light)) {
      if (explore >= exploreQuota) break;
      add(name);
      explore++;
    }
    let exploit = 0;
    for (const name of proven) {
      if (exploit >= exploitQuota) break;
      if (used.has(name)) continue;
      add(name);
      exploit++;
    }

    const remaining = unique.filter(name => !used.has(name))
      .map(name => ({ name, score: soundScore(name, byName(name), prior[name], totalRatings, rules) + jitter(rng) }))
      .sort((a, b) => b.score - a.score);
    for (const row of remaining) add(row.name);

    for (const name of shuffle(unique, rng)) add(name);
    if (chosen.length < roundSounds) {
      for (const name of unique) {
        if (used.has(name)) continue;
        used.add(name);
        chosen.push(name);
        if (chosen.length >= roundSounds) break;
      }
    }

    return {
      sounds: chosen.slice(0, roundSounds),
      retired,
      benched,
      explored: Math.max(0, explore),
      exploited: Math.max(0, exploit),
      fills: Math.max(0, chosen.length - explore - exploit)
    };
  }

  function visibleBackup(pool, retired, rules) {
    const retiredSet = new Set(retired);
    return pool.filter(name => !retiredSet.has(name));
  }

  function pickAnimations(animations, ratings, memory, count, rng, rules) {
    const counts = new Map(animations.map(a => [a.id, 0]));
    for (const rating of ratings) {
      if (counts.has(rating.animation)) counts.set(rating.animation, counts.get(rating.animation) + 1);
    }
    const recent = new Set(memory.lastAnimations || []);
    const all = shuffle(animations, rng);
    let available = all.filter(a => !recent.has(a.id));
    if (available.length < count) available = all.slice();

    const chosen = [];
    const used = new Set();
    const byFamily = family => shuffle(available.filter(a => (a.family || 'line') === family && !used.has(a.id)), rng)
      .sort((a, b) => counts.get(a.id) - counts.get(b.id));

    const quotas = count >= 6
      ? [['type', 1], ['word', 1], ['accent', 1], ['line', count - 3]]
      : [['type', 1], ['word', 1], ['accent', 1], ['line', count - 3]];
    for (const [family, quota] of quotas) {
      if (quota <= 0) continue;
      const picks = byFamily(family).slice(0, quota);
      for (const animation of picks) {
        if (chosen.length >= count) break;
        used.add(animation.id);
        chosen.push(animation.id);
      }
    }

    const leftovers = shuffle(available, rng)
      .filter(a => !used.has(a.id))
      .sort((a, b) => counts.get(a.id) - counts.get(b.id));
    for (const animation of leftovers) {
      if (chosen.length >= count) break;
      used.add(animation.id);
      chosen.push(animation.id);
    }
    for (const animation of all) {
      if (chosen.length >= count) break;
      if (!used.has(animation.id)) {
        used.add(animation.id);
        chosen.push(animation.id);
      }
    }
    return chosen.slice(0, count);
  }

  function assignCaptions(count, captions, rng) {
    const bag = [];
    const out = [];
    let previous = null;
    while (out.length < count) {
      if (!bag.length) {
        const next = shuffle(captions, rng);
        if (next.length > 1 && next[next.length - 1].raw === previous) {
          [next[0], next[next.length - 1]] = [next[next.length - 1], next[0]];
        }
        bag.push(...next);
      }
      const caption = bag.pop();
      if (caption.raw === previous && bag.length) {
        const substitute = bag.pop();
        bag.push(caption);
        out.push(substitute);
        previous = substitute.raw;
      } else {
        out.push(caption);
        previous = caption.raw;
      }
    }
    return out;
  }

  function scheduleDeck(sounds, animations, captions, styles, rng, roleOf, fastTextMaxMs) {
    const role = roleOf || (() => 'core');
    const cards = [];
    const soundList = shuffle(sounds, rng);
    const animationList = shuffle(animations, rng);
    const captionList = assignCaptions(soundList.length * animationList.length, captions, rng);
    const fastSounds = soundList.filter(name => role(name) === 'fast');
    const coreSounds = soundList.filter(name => role(name) !== 'fast');
    let captionIndex = 0;
    let previousSound = null;
    let previousAnimation = null;
    let previousCaption = null;

    // Each row shows every animation once. With fast-only sounds in the round
    // a whoosh only lands on a fast animation, and pairs already dealt this
    // round are the last resort, so a fast round still covers new pairings.
    const byRole = fastSounds.length > 0 && coreSounds.length > 0;
    const seenPairs = new Set();
    for (let row = 0; row < soundList.length; row++) {
      const used = new Set();
      const soundByColumn = new Array(animationList.length);
      const columns = animationList.map((animation, column) => column);
      if (byRole) {
        // Fast columns choose first while unique whoosh pairs are still open.
        columns.sort((a, b) => {
          const fa = isFastText(animationList[a], fastTextMaxMs) ? 0 : 1;
          const fb = isFastText(animationList[b], fastTextMaxMs) ? 0 : 1;
          return fa - fb || a - b;
        });
      }
      for (const column of columns) {
        const animation = animationList[column];
        const fastText = isFastText(animation, fastTextMaxMs);
        let sound;
        if (byRole) {
          let best = null;
          let bestScore = Infinity;
          for (let step = 0; step < soundList.length; step++) {
            const candidate = soundList[(row + column + step) % soundList.length];
            if (used.has(candidate)) continue;
            const isFast = role(candidate) === 'fast';
            if (!fastText && isFast) continue;
            const pair = animation.id + '::' + candidate;
            const score = (fastText && !isFast ? 10 : 0) + (seenPairs.has(pair) ? 20 : 0) + step * 0.001;
            if (score < bestScore) {
              bestScore = score;
              best = candidate;
            }
          }
          sound = best || soundList.find(s => !used.has(s)) || soundList[0];
          seenPairs.add(animation.id + '::' + sound);
        } else {
          sound = soundList[(row + column) % soundList.length];
          if (role(sound) === 'fast' && !fastText) {
            const swap = soundList.find(s => role(s) !== 'fast' && !used.has(s)) ||
              soundList.find(s => role(s) !== 'fast');
            if (swap) sound = swap;
          }
        }
        used.add(sound);
        soundByColumn[column] = sound;
      }
      const rowCards = animationList.map((animation, column) => {
        const caption = captionList[captionIndex];
        captionIndex++;
        return {
          animation: animation.id,
          sound: soundByColumn[column],
          caption: caption.raw,
          style: (styles[column] || { id: 'caps' }).id
        };
      });
      shuffle(rowCards, rng);

      // Keep the row boundary clean: the first card must differ from the last
      // card of the previous row in sound, animation and caption.
      if (rowCards.length > 1) {
        const clean = card => card.sound !== previousSound &&
          card.animation !== previousAnimation &&
          card.caption !== previousCaption;
        if (!clean(rowCards[0])) {
          const swapAt = rowCards.findIndex((card, i) => i > 0 && clean(card));
          if (swapAt > 0) {
            [rowCards[0], rowCards[swapAt]] = [rowCards[swapAt], rowCards[0]];
          } else if (rowCards[0].sound === previousSound || rowCards[0].caption === previousCaption) {
            [rowCards[0], rowCards[1]] = [rowCards[1], rowCards[0]];
          }
        }
      }
      for (const card of rowCards) cards.push(card);
      previousSound = rowCards[rowCards.length - 1].sound;
      previousAnimation = rowCards[rowCards.length - 1].animation;
      previousCaption = rowCards[rowCards.length - 1].caption;
    }
    return cards;
  }

  function buildSweepDeck(input) {
    const rng = input.rng || Math.random;
    const memory = input.memory || {};
    const currentRound = (memory.rounds || 0) + 1;
    const sounds = shuffle(input.sounds || [], rng);
    const animations = input.animations || [];
    const captions = input.captions || [];
    const styles = input.styles || [{ id: 'caps' }];
    if (!sounds.length || !animations.length || !captions.length) return null;
    const captionBag = assignCaptions(sounds.length, captions, rng);
    const cards = sounds.map((sound, i) => ({
      animation: animations[i % animations.length].id,
      sound,
      caption: captionBag[i].raw,
      style: (styles[i % styles.length] || { id: 'caps' }).id,
      round: currentRound
    }));
    return {
      deck: cards,
      meta: {
        round: currentRound,
        sweep: true,
        sounds: sounds.slice(),
        animations: animations.map(a => a.id),
        families: {},
        explore: sounds.length,
        exploit: 0,
        fill: 0,
        retired: [],
        benched: [],
        skippedRecent: 0,
        soundEvidence: sounds.map(name => {
          const rows = (input.ratings || []).filter(r => r && r.sound === name);
          const scores = rows.map(r => Number(r.score)).filter(n => Number.isFinite(n));
          return { sound: name, n: rows.length, mean: scores.length ? scores.reduce((a, b) => a + b, 0) / scores.length : null };
        })
      }
    };
  }

  function buildDeck(input) {
    const rules = Object.assign({}, RULES, input.rules || {});
    const rng = input.rng || Math.random;
    const ratings = Array.isArray(input.ratings) ? input.ratings.filter(Boolean) : [];
    const currentRound = ((input.memory && input.memory.rounds) || 0) + 1;
    const ev = soundEvidence(ratings, currentRound, rules);
    const totalRatings = ratings.length;
    const soundMeta = input.soundMeta || null;
    const roleOf = soundMeta ? (name => textRoleOf(name, soundMeta[name])) : (() => 'core');
    const pool = (input.deckPool && input.deckPool.length ? input.deckPool : input.sounds || []).slice();
    const eligiblePool = soundMeta ? pool.filter(name => roleOf(name) !== 'never') : pool;
    const sounds = eligiblePool.length ? eligiblePool : pool;
    const roundSounds = Math.min(rules.roundSounds, sounds.length);
    const roundAnimations = Math.min(rules.roundAnimations, (input.animations || []).length);
    const prior = input.prior || {};
    const memory = input.memory || {};

    // Animations are picked first so the sound round only takes as many
    // fast-text sounds as there are fast-text animations to place them on.
    const animationIds = pickAnimations(input.animations || [], ratings, memory, roundAnimations, rng, rules);
    const animationObjects = animationIds.map(id => (input.animations || []).find(a => a.id === id)).filter(Boolean);
    const fastSlots = soundMeta
      ? animationObjects.filter(a => isFastText(a, rules.fastTextMaxMs)).length
      : Infinity;
    const selection = pickSounds(sounds, ev, {
      roundSounds,
      rules,
      prior,
      totalRatings,
      rng,
      lastSounds: memory.lastSounds || [],
      roleOf: soundMeta ? roleOf : null,
      maxFast: fastSlots
    });
    const cards = scheduleDeck(
      selection.sounds,
      animationObjects,
      input.captions || [],
      input.styles || [{ id: 'caps', label: 'Heavy caps' }],
      rng,
      roleOf,
      rules.fastTextMaxMs
    ).map(card => ({ ...card, round: currentRound }));

    const animationFamily = {};
    for (const animation of animationObjects) animationFamily[animation.id] = animation.family || 'line';

    return {
      deck: cards,
      meta: {
        round: currentRound,
        sounds: selection.sounds,
        animations: animationIds,
        families: animationFamily,
        explore: selection.explored,
        exploit: selection.exploited,
        fill: selection.fills,
        retired: selection.retired,
        benched: selection.benched,
        skippedRecent: (memory.lastSounds || []).filter(name => selection.sounds.indexOf(name) === -1).length,
        soundEvidence: selection.sounds.map(name => {
          const e = ev[name] || { n: 0, mean: null };
          return { sound: name, n: e.n, mean: e.mean };
        })
      }
    };
  }

  const api = { RULES, textRoleOf, isFastText, buildDeck, buildSweepDeck, soundEvidence, isStrike, tagsOf, scheduleDeck, pickAnimations };
  root.SFX_ADAPT = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
