const test = require('node:test');
const assert = require('node:assert');
const S = require('../public/js/srs.js');
const T = '2026-03-10';
const fresh = () => ({ word: 'X', reviews: 0, mastery: 0, addedDate: T });

test('intervals grow past 21 days when reviews are on time', () => {
  const w = fresh(); let day = T; const gaps = [];
  for (let i = 0; i < 4; i++) { S.review(w, S.GOOD, day); gaps.push(S.daysBetween(day, w.nextReviewDate)); day = w.nextReviewDate; }
  for (let i = 1; i < gaps.length; i++) assert.ok(gaps[i] > gaps[i - 1], gaps.join());
  assert.ok(gaps.at(-1) > 60, gaps.join());
  assert.equal(w.mastery, 3);
});
test('cramming on one day does not create mastery', () => {
  const w = fresh();
  for (let i = 0; i < 10; i++) S.review(w, S.GOOD, T);
  assert.equal(w.mastery, 1);
  assert.equal(w.nextReviewDate, S.addDays(T, 4));
});
test('a miss is due today, then tomorrow once relearned, with one penalty', () => {
  const w = { ...fresh(), reviews: 5, stability: 30, difficulty: 5, lastReviewed: S.addDays(T, -30) };
  S.review(w, S.AGAIN, T);
  assert.equal(w.nextReviewDate, T); assert.ok(w.stability < 10); assert.equal(w.lapses, 1);
  const s = w.stability;
  S.review(w, S.AGAIN, T);
  assert.equal(w.stability, s); assert.equal(w.lapses, 1);
  S.review(w, S.GOOD, T);
  assert.equal(w.nextReviewDate, S.addDays(T, 1));
});
test('recognition counts for less than recall', () => {
  const base = { ...fresh(), reviews: 2, stability: 7, difficulty: 5, lastReviewed: S.addDays(T, -7) };
  const a = S.review({ ...base }, S.GOOD, T), b = S.review({ ...base }, S.GOOD, T, { recognition: true });
  assert.ok(b.stability > base.stability && b.stability < a.stability);
});
test('strength fades with time; preview matches review', () => {
  const w = S.review(fresh(), S.GOOD, T);
  assert.equal(S.strength(w, T), 100);
  assert.ok(S.strength(w, S.addDays(T, 10)) < S.strength(w, S.addDays(T, 3)));
  const later = S.addDays(T, 4), p = S.preview(w, S.GOOD, later);
  S.review(w, S.GOOD, later);
  assert.equal(S.daysBetween(later, w.nextReviewDate), p);
});
const log = (...offs) => Object.fromEntries(offs.map(o => [S.addDays(T, -o), 1]));
test('streak: one rest day is forgiven, two in a week are not', () => {
  assert.equal(S.streak({}, T).count, 0);
  assert.equal(S.streak(log(0, 1, 2), T).count, 3);
  assert.equal(S.streak(log(1, 2), T).count, 2);
  assert.equal(S.streak(log(0, 1, 3, 4), T).count, 4);
  assert.equal(S.streak(log(2, 3), T).count, 2);
  assert.equal(S.streak(log(3, 4), T).count, 0);
  assert.equal(S.streak(log(0, 2, 4, 5), T).count, 2);
  assert.equal(S.streak(log(0, 2, 3, 4, 5, 6, 7, 8, 10), T).count, 9);
});
test('dates survive month, year and leap boundaries', () => {
  assert.equal(S.addDays('2026-12-31', 1), '2027-01-01');
  assert.equal(S.addDays('2028-02-28', 1), '2028-02-29');
  assert.equal(S.week({}, '2026-03-15')[6].today, true);
});
test('demo progress is removed, real progress is kept', () => {
  const mk = extra => { const l = {}; [2, 3, 5, 2, 6, 4, 2].forEach((n, i) => { l[S.addDays(T, i - 6)] = n; }); return { ...l, ...extra }; };
  const st = { activityLog: mk({ [T]: 5, [S.addDays(T, 1)]: 4 }), stats: { bestStreak: 8 }, words: [{ word: 'Lucid', mastery: 2, reviews: 3, nextReviewDate: null }, { word: 'Nuance', mastery: 2, reviews: 4, nextReviewDate: '2026-03-12' }] };
  assert.equal(S.removeDemoProgress(st), true);
  assert.deepEqual(st.activityLog, { [T]: 3, [S.addDays(T, 1)]: 4 });
  assert.equal(st.stats.bestStreak, 2);
  assert.equal(st.words[0].reviews, 0); assert.equal(st.words[1].reviews, 4);
  assert.equal(S.removeDemoProgress(st), false);
  const real = { activityLog: log(0, 1, 2, 3, 4, 5, 6, 7), words: [], stats: {} };
  assert.equal(S.removeDemoProgress(real), false);
});
test('old mastery levels migrate; newest review wins a merge', () => {
  assert.equal(S.migrate({ ...fresh(), reviews: 4, mastery: 3, lastReviewed: T }).mastery, 3);
  assert.equal(S.migrate(fresh()).stability, undefined);
  const a = { lastReviewed: T, reviews: 1 }, b = { lastReviewed: S.addDays(T, -1), reviews: 9 };
  assert.equal(S.newerReview(b, a), a);
});
