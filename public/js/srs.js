/* ==========================================================================
   Lexicon — Memory engine (pure functions, no DOM)
   Spaced repetition based on the open FSRS-4.5 model: every word has a
   stability (days until recall drops to 90%) and a difficulty (1-10).
   Also: streaks with rest days, weekly progress and demo-data clean-up.
   ========================================================================== */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.LexiconSRS = api;
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  const W = [0.4872, 1.4003, 3.7145, 13.8206, 5.1618, 1.2298, 0.8975, 0.031, 1.6474, 0.1367, 1.0461, 2.1072, 0.0793, 0.3246, 1.587, 0.2272, 2.8755];
  const AGAIN = 1, HARD = 2, GOOD = 3, EASY = 4;
  const MAX_DAYS = 365;
  const SRS_FIELDS = ['stability', 'difficulty', 'lapses', 'lapsedOn', 'lastReviewed', 'nextReviewDate', 'reviews', 'mastery'];
  const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));

  // ---- Dates are local calendar days as YYYY-MM-DD strings ----------------
  const toDay = iso => Math.round(Date.parse(iso + 'T00:00:00Z') / 86400000);
  const fromDay = n => new Date(n * 86400000).toISOString().slice(0, 10);
  const addDays = (iso, n) => fromDay(toDay(iso) + n);
  const daysBetween = (a, b) => toDay(b) - toDay(a);

  // ---- Memory state --------------------------------------------------------
  /** Chance (0-1) of recalling the word today; null if never reviewed. */
  function recall(w, today) {
    if (!w.stability || !w.lastReviewed) return null;
    return Math.pow(1 + (19 / 81) * Math.max(0, daysBetween(w.lastReviewed, today)) / w.stability, -0.5);
  }
  /** 0-100 meter: full right after a review, about two thirds when due. */
  function strength(w, today) {
    const r = recall(w, today);
    return r == null ? 0 : Math.round(clamp((r - 0.7) / 0.3, 0.04, 1) * 100);
  }
  function level(w) {
    if (!w.reviews || !w.stability) return 0;
    return w.stability >= 21 ? 3 : w.stability >= 7 ? 2 : 1;
  }
  const isNew = w => !w.reviews;
  const isDue = (w, today) => !(w.nextReviewDate && w.nextReviewDate > today);
  const intervalFor = s => clamp(Math.round(s), 1, MAX_DAYS);

  const initDifficulty = g => clamp(W[4] - (g - 3) * W[5], 1, 10);
  function nextDifficulty(d, g) {
    return clamp(W[7] * initDifficulty(3) + (1 - W[7]) * (d - W[6] * (g - 3)), 1, 10);
  }
  function computeNext(w, grade, today, recognition) {
    const first = !w.stability || !w.lastReviewed;
    if (first) {
      const g = recognition && grade > HARD ? HARD : grade; // picking from a list proves less than recalling
      return { stability: W[g - 1], difficulty: initDifficulty(recognition ? 3 : grade) };
    }
    const s = w.stability, d = w.difficulty || W[4], r = recall(w, today);
    if (grade === AGAIN) {
      if (w.lapsedOn === today) return { stability: s, difficulty: d }; // one penalty per day
      const forget = W[11] * Math.pow(d, -W[12]) * (Math.pow(s + 1, W[13]) - 1) * Math.exp(W[14] * (1 - r));
      return { stability: clamp(Math.min(forget, s), 0.3, MAX_DAYS), difficulty: nextDifficulty(d, grade) };
    }
    let gain = Math.exp(W[8]) * (11 - d) * Math.pow(s, -W[9]) * (Math.exp(W[10] * (1 - r)) - 1);
    if (grade === HARD) gain *= W[15];
    if (grade === EASY) gain *= W[16];
    if (recognition) gain *= 0.5;
    // Same-day repeats have r = 1, so cramming never inflates the schedule.
    const sameDay = w.lastReviewed === today;
    return { stability: clamp(s * (1 + gain), 0.3, MAX_DAYS), difficulty: recognition || sameDay ? d : nextDifficulty(d, grade) };
  }

  /** Apply an answer to a word (mutates it). */
  function review(w, grade, today, { recognition = false } = {}) {
    const next = computeNext(w, grade, today, recognition);
    w.stability = Math.round(next.stability * 100) / 100;
    w.difficulty = Math.round(next.difficulty * 100) / 100;
    if (grade === AGAIN) {
      if (w.lapsedOn !== today && (w.reviews || 0) > 0) w.lapses = (w.lapses || 0) + 1;
      w.lapsedOn = today;
      w.nextReviewDate = today;
    } else {
      // Missed earlier today: see it again tomorrow whatever the maths says.
      w.nextReviewDate = addDays(today, w.lapsedOn === today ? 1 : intervalFor(w.stability));
    }
    w.reviews = (w.reviews || 0) + 1;
    w.lastReviewed = today;
    w.mastery = level(w);
    return w;
  }
  /** Days until the next review if the word were graded like this now. */
  function preview(w, grade, today) {
    if (grade === AGAIN) return 0;
    return w.lapsedOn === today ? 1 : intervalFor(computeNext(w, grade, today, false).stability);
  }

  /** Words saved by older versions only have mastery 0-3: estimate a state. */
  function migrate(w) {
    if (w.stability || !w.reviews) return w;
    w.stability = [1, 2, 7, 21][clamp(w.mastery || 0, 0, 3)];
    w.difficulty = W[4];
    w.mastery = level(w);
    if (!w.lastReviewed) w.lastReviewed = w.addedDate;
    return w;
  }
  /** Pick the side with the most recent review when two devices disagree. */
  function newerReview(a, b) {
    const la = a.lastReviewed || '', lb = b.lastReviewed || '';
    if (la !== lb) return la > lb ? a : b;
    return (a.reviews || 0) >= (b.reviews || 0) ? a : b;
  }

  // ---- Streaks: one rest day in any 7 never breaks a streak ---------------
  function streak(log, today) {
    let count = 0, lastRest = -Infinity;
    const rests = [];
    const t = toDay(today);
    for (let i = 0; i < 3000; i++) {
      const iso = fromDay(t - i);
      if ((log[iso] || 0) > 0) { count++; continue; }
      if (i === 0) continue; // today is still open
      if (i - lastRest < 7 || !((log[fromDay(t - i - 1)] || 0) > 0)) break;
      lastRest = i;
      rests.push(iso);
    }
    return { count, rests, activeToday: (log[today] || 0) > 0 };
  }
  function bestStreak(log) {
    return Object.keys(log).filter(k => log[k] > 0).reduce((m, k) => Math.max(m, streak(log, k).count), 0);
  }
  /** Monday-first week containing today. */
  function week(log, today) {
    const t = toDay(today);
    const dow = (new Date(t * 86400000).getUTCDay() + 6) % 7;
    const rests = new Set(streak(log, today).rests);
    return Array.from({ length: 7 }, (_, i) => {
      const iso = fromDay(t - dow + i);
      return { iso, count: log[iso] || 0, active: (log[iso] || 0) > 0, rest: rests.has(iso), today: iso === today, future: iso > today };
    });
  }
  function forecast(words, today, days = 7) {
    const out = Array.from({ length: days }, (_, i) => ({ iso: addDays(today, i), count: 0 }));
    words.forEach(w => {
      if (isNew(w)) return;
      const i = w.nextReviewDate ? Math.max(0, daysBetween(today, w.nextReviewDate)) : 0;
      if (i < days) out[i].count++;
    });
    return out;
  }

  // ---- Older versions seeded invented progress for every new visitor ------
  const DEMO_LOG = [2, 3, 5, 2, 6, 4, 2];
  const DEMO_WORDS = { ephemeral: [1, 1], lucid: [2, 3], pragmatic: [3, 5], serendipity: [2, 2], sanguine: [3, 4], nuance: [2, 3], perspicacious: [1, 1], ubiquitous: [3, 6], resilient: [2, 3], juxtapose: [1, 1] };
  /** Remove that demo history. Only touches exact matches; safe to re-run. */
  function removeDemoProgress(state) {
    let changed = false;
    const log = state.activityLog || {};
    const first = Object.keys(log).filter(k => log[k] > 0).sort()[0];
    if (first && DEMO_LOG.every((n, i) => (i < 6 ? log[addDays(first, i)] === n : (log[addDays(first, i)] || 0) >= n))) {
      DEMO_LOG.forEach((n, i) => {
        const k = addDays(first, i);
        log[k] -= n;
        if (log[k] <= 0) delete log[k];
      });
      if (state.stats) state.stats.bestStreak = bestStreak(log);
      changed = true;
    }
    (state.words || []).forEach(w => {
      const seed = DEMO_WORDS[String(w.word || '').toLowerCase()];
      if (seed && !w.stability && !w.nextReviewDate && w.mastery === seed[0] && w.reviews === seed[1]) {
        w.mastery = 0; w.reviews = 0; w.lastReviewed = null;
        changed = true;
      }
    });
    return changed;
  }

  return {
    AGAIN, HARD, GOOD, EASY, SRS_FIELDS, addDays, daysBetween, recall, strength, level, isNew, isDue,
    review, preview, migrate, newerReview, streak, bestStreak, week, forecast, removeDemoProgress
  };
});
