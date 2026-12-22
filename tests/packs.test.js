const test = require('node:test');
const assert = require('node:assert');
const P = require('../public/js/packs.js');

const CATEGORIES = ['Literature', 'Communication', 'Work & Craft', 'Mindset', 'Books & Ideas', 'Everyday Precision', 'General'];
const POS = ['noun', 'verb', 'adjective', 'adverb', 'preposition'];
const all = P.PACKS.flatMap(p => p.words);
const count = (text, word) => (text.match(new RegExp(`(?<![\\w-])${word}(?![\\w-])`, 'gi')) || []).length;

test('five packs of thirty words with allowed categories', () => {
  assert.deepEqual(P.PACKS.map(p => p.id), ['everyday', 'academic', 'exam', 'work', 'reading']);
  P.PACKS.forEach(p => {
    assert.equal(p.words.length, 30, p.id);
    assert.ok(p.name && p.blurb, p.id);
    assert.ok(CATEGORIES.includes(p.category), p.category);
  });
});

test('no word appears twice across packs', () => {
  assert.equal(new Set(all.map(w => w.word.toLowerCase())).size, all.length);
});

test('every word is complete and has no stray source separators', () => {
  all.forEach(w => {
    assert.match(w.word, /^[a-z]+$/);
    assert.ok(POS.includes(w.pos), `${w.word}: ${w.pos}`);
    assert.match(w.def, /^[A-Z].*\.$/, w.word);
    assert.match(w.example, /^[A-Z].*[.?]$/, w.word);
    assert.ok(w.tip && w.tip.length <= 140, `${w.word} tip`);
    assert.ok(w.synonyms.length >= 2 && w.synonyms.length <= 3, w.word);
    assert.equal(new Set(w.synonyms).size, w.synonyms.length, w.word);
    w.synonyms.forEach(s => assert.ok(s && s.toLowerCase() !== w.word, w.word));
    assert.ok(![w.def, w.example, w.tip, ...w.synonyms].some(s => s.includes('|')), w.word);
  });
});

test('definitions are under 20 words and never give the word away', () => {
  all.forEach(w => {
    assert.ok(w.def.split(/\s+/).length < 20, `${w.word}: ${w.def}`);
    assert.ok(!w.def.toLowerCase().includes(w.word), `${w.word}: ${w.def}`);
  });
});

test('examples contain the exact headword once', () => {
  all.forEach(w => {
    assert.equal(count(w.example, w.word), 1, `${w.word}: ${w.example}`);
    assert.equal(w.example.toLowerCase().split(w.word).length, 2, `${w.word} inside another word`);
  });
});

test('roots are well formed', () => {
  assert.ok(P.ROOTS.length >= 40 && P.ROOTS.length <= 70);
  assert.equal(new Set(P.ROOTS.map(r => r.root)).size, P.ROOTS.length);
  P.ROOTS.forEach(r => {
    assert.ok(r.meaning, r.root);
    assert.ok(r.words.length >= 4 && r.words.length <= 7, r.root);
    assert.equal(new Set(r.words).size, r.words.length, r.root);
    r.words.forEach(w => assert.match(w, /^[a-z]+$/, r.root));
  });
});

test('confusables are well formed and each note names every word', () => {
  assert.ok(P.CONFUSABLES.length >= 38);
  P.CONFUSABLES.forEach(c => {
    assert.ok(c.words.length === 2 || c.words.length === 3, c.words.join());
    c.words.forEach(w => assert.ok(c.note.toLowerCase().includes(w), `${w}: ${c.note}`));
  });
});

test('helpers are case-insensitive and safe on unknown input', () => {
  const hit = P.findPackWord(' Reluctant ');
  assert.equal(hit.word, 'reluctant');
  assert.equal(hit.packId, 'everyday');
  assert.equal(hit.category, 'Everyday Precision');
  hit.synonyms.push('changed');
  assert.ok(!P.findPackWord('reluctant').synonyms.includes('changed'));
  assert.deepEqual(P.rootsFor('SOLILOQUY').map(r => r.root), ['loqu, locut', 'sol']);
  assert.deepEqual(P.confusablesFor('Effect')[0].words, ['affect', 'effect']);
  [undefined, null, '', 'zzz', 'constructor', '__proto__'].forEach(x => {
    assert.equal(P.findPackWord(x), null);
    assert.deepEqual(P.rootsFor(x), []);
    assert.deepEqual(P.confusablesFor(x), []);
  });
});
