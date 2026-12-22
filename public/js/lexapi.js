/* ==========================================================================
   Lexicon — Lookup Engine
   Autocomplete, spelling correction, multi-source definitions and a robust
   Gemini client (explicit errors, model auto-discovery, response caching).
   ========================================================================== */

window.LexiconAPI = (function () {
  'use strict';

  const { OFFLINE_DICTIONARY, syllabifyWord, estimateIpa, offlineLookup } = window.LexiconDictionary;
  const GEMINI_BASE = 'https://generativelanguage.googleapis.com/v1beta';
  const CACHE_KEY = 'lexicon_lookup_cache_v3';
  const MODELS_KEY = 'lexicon_gemini_models_v1';
  const CACHE_LIMIT = 250;
  const GEMINI_GRACE_MS = 1500; // wait this long for Gemini before showing a dictionary result

  const SOURCES = {
    gemini: 'Gemini AI',
    dictionary: 'Free Dictionary',
    wiktionary: 'Wiktionary',
    wordnet: 'WordNet',
    offline: 'Offline Lexicon'
  };

  // -------------------------------------------------------------------------
  // Helpers
  // -------------------------------------------------------------------------
  const cap = s => s ? s.charAt(0).toUpperCase() + s.slice(1) : s;
  const strip = s => String(s || '').replace(/<[^>]*>/g, '').replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/\s+/g, ' ').trim();

  // Optimal-string-alignment distance (handles transpositions like "teh" -> "the")
  function levenshtein(a, b) {
    a = String(a).toLowerCase(); b = String(b).toLowerCase();
    if (a === b) return 0;
    if (!a.length) return b.length;
    if (!b.length) return a.length;
    const d = Array.from({ length: a.length + 1 }, (_, i) => [i]);
    for (let j = 1; j <= b.length; j++) d[0][j] = j;
    for (let i = 1; i <= a.length; i++) {
      for (let j = 1; j <= b.length; j++) {
        const cost = a[i - 1] === b[j - 1] ? 0 : 1;
        d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + cost);
        if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) d[i][j] = Math.min(d[i][j], d[i - 2][j - 2] + 1);
      }
    }
    return d[a.length][b.length];
  }

  async function fetchJSON(url, opts = {}, timeoutMs = 7000) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    if (opts.signal) opts.signal.addEventListener('abort', () => controller.abort(), { once: true });
    try {
      const res = await fetch(url, { ...opts, signal: controller.signal });
      let body = null;
      try { body = await res.json(); } catch (_) {}
      return { ok: res.ok, status: res.status, body };
    } finally {
      clearTimeout(timer);
    }
  }

  // Small persistent LRU so repeated lookups never burn API quota
  let cacheMem = null;
  function cacheLoad() {
    if (cacheMem) return cacheMem;
    try { cacheMem = JSON.parse(localStorage.getItem(CACHE_KEY) || '{}'); } catch (_) { cacheMem = {}; }
    return cacheMem;
  }
  function cacheGet(key) {
    const c = cacheLoad();
    const hit = c[key];
    if (!hit) return null;
    if (Date.now() - hit.t > 1000 * 60 * 60 * 24 * 30) { delete c[key]; return null; }
    return JSON.parse(JSON.stringify(hit.v));
  }
  function cacheSet(key, value) {
    const c = cacheLoad();
    c[key] = { t: Date.now(), v: value };
    const keys = Object.keys(c);
    if (keys.length > CACHE_LIMIT) {
      keys.sort((a, b) => c[a].t - c[b].t).slice(0, keys.length - CACHE_LIMIT).forEach(k => delete c[k]);
    }
    try { localStorage.setItem(CACHE_KEY, JSON.stringify(c)); } catch (_) {}
  }
  function clearCache() { cacheMem = {}; try { localStorage.removeItem(CACHE_KEY); } catch (_) {} }

  function isOnline(settings) { return navigator.onLine && !(settings && settings.simulateOffline); }

  // -------------------------------------------------------------------------
  // Autocomplete suggestions (as-you-type)
  // -------------------------------------------------------------------------
  const sugCache = new Map();
  let sugController = null;

  function localCandidates(prefix, libraryWords) {
    const p = prefix.toLowerCase();
    const out = [];
    const seen = new Set();
    const push = (word, kind, score) => {
      const k = word.toLowerCase();
      if (seen.has(k)) return;
      seen.add(k);
      out.push({ word, kind, score });
    };
    (libraryWords || []).forEach(w => {
      const lw = w.toLowerCase();
      if (lw.startsWith(p)) push(w, 'library', 1000 - lw.length);
      else if (p.length >= 3 && lw.includes(p)) push(w, 'library', 500 - lw.length);
      else if (p.length >= 4 && levenshtein(p, lw.slice(0, p.length + 1)) <= 1) push(w, 'library', 400 - lw.length);
    });
    Object.keys(OFFLINE_DICTIONARY).forEach(k => {
      if (k.startsWith(p)) push(k, 'offline', 300 - k.length);
      else if (p.length >= 4 && levenshtein(p, k.slice(0, p.length + 1)) <= 1) push(k, 'offline', 200 - k.length);
    });
    return out;
  }

  async function suggest(prefix, opts = {}) {
    const q = String(prefix || '').trim();
    if (q.length < 1) return [];
    const local = localCandidates(q, opts.libraryWords);
    let online = [];
    if (isOnline(opts.settings) && q.length >= 2 && /^[a-z' -]+$/i.test(q)) {
      const key = q.toLowerCase();
      if (sugCache.has(key)) {
        online = sugCache.get(key);
      } else {
        if (sugController) sugController.abort();
        sugController = new AbortController();
        try {
          const r = await fetchJSON(`https://api.datamuse.com/sug?s=${encodeURIComponent(key)}&max=10`, { signal: sugController.signal }, 3500);
          if (r.ok && Array.isArray(r.body)) {
            online = r.body.map(x => ({ word: x.word, kind: 'online', score: x.score || 0 }));
            sugCache.set(key, online);
          }
        } catch (_) { /* aborted or offline */ }
      }
    }
    const seen = new Set();
    const merged = [];
    [...local.filter(x => x.kind === 'library'), ...online, ...local.filter(x => x.kind !== 'library')].forEach(item => {
      const k = item.word.toLowerCase();
      if (seen.has(k)) return;
      seen.add(k);
      merged.push(item);
    });
    // Exact typed text first if it's in the library
    return merged.slice(0, opts.limit || 8);
  }

  // -------------------------------------------------------------------------
  // Spelling correction ("Did you mean ...?")
  // -------------------------------------------------------------------------
  async function spellCheck(rawWord, opts = {}) {
    const word = String(rawWord || '').trim().toLowerCase();
    if (word.length < 3 || /\s/.test(word)) return { likelyMisspelled: false, suggestions: [] };
    const cacheKey = 'spell:' + word;
    const cached = cacheGet(cacheKey);
    if (cached) return cached;

    const maxDist = Math.max(2, Math.floor(word.length / 3));
    const candidates = new Map();
    let selfFreq = null;
    let checked = false; // did a real word list answer?
    const inPack = !!(window.LexiconPacks && window.LexiconPacks.findPackWord(word));

    // Local candidates always (works offline)
    [...Object.keys(OFFLINE_DICTIONARY), ...(opts.libraryWords || []).map(w => w.toLowerCase())].forEach(k => {
      const d = levenshtein(word, k);
      if (d > 0 && d <= maxDist) candidates.set(k, { word: k, dist: d, freq: 5 });
    });

    if (isOnline(opts.settings)) {
      try {
        const [sl, sug] = await Promise.all([
          fetchJSON(`https://api.datamuse.com/words?sl=${encodeURIComponent(word)}&md=f&max=15`, {}, 4000),
          fetchJSON(`https://api.datamuse.com/sug?s=${encodeURIComponent(word)}&max=10`, {}, 4000)
        ]);
        checked = true;
        const freqOf = item => {
          const t = (item.tags || []).find(x => x.startsWith('f:'));
          return t ? parseFloat(t.slice(2)) : 0;
        };
        (sl.body || []).forEach(item => {
          const w = String(item.word || '').toLowerCase();
          if (!/^[a-z' -]+$/.test(w)) return;
          const f = freqOf(item);
          if (w === word) { selfFreq = f; return; }
          const d = levenshtein(word, w);
          if (d <= maxDist) candidates.set(w, { word: w, dist: d, freq: Math.max(f, candidates.get(w)?.freq || 0) });
        });
        (sug.body || []).forEach(item => {
          const w = String(item.word || '').toLowerCase();
          if (w === word || !/^[a-z' -]+$/.test(w)) return;
          const d = levenshtein(word, w);
          if (d <= maxDist && !candidates.has(w)) candidates.set(w, { word: w, dist: d, freq: 0.25 });
        });
      } catch (_) {}
    }

    const ranked = [...candidates.values()]
      .sort((a, b) => (a.dist - b.dist) || (b.freq - a.freq))
      .slice(0, 5);
    const best = ranked[0];
    // Misspelled when a close neighbour is far more common than what was typed
    const self = selfFreq || 0;
    // Offline we only know a few words, so an unknown word is not proof of a typo:
    // correct single-letter slips only ("lucit"), never "candor" to "candid".
    const likelyMisspelled = !OFFLINE_DICTIONARY[word] && !inPack && !!best && best.dist <= (checked ? 2 : 1) &&
      (self === 0 ? best.freq >= 0.02 : best.freq >= Math.max(0.5, self * 15));
    const known = !likelyMisspelled && (!!OFFLINE_DICTIONARY[word] || inPack || self >= 0.08);
    // Only offer alternatives that are real, reasonably common words
    const solid = ranked.filter(r => r.freq >= 0.3 || r === best);
    const result = { likelyMisspelled, known, suggestions: (likelyMisspelled ? solid : ranked).map(r => r.word) };
    if (checked) cacheSet(cacheKey, result);
    return result;
  }

  // -------------------------------------------------------------------------
  // Definition providers
  // -------------------------------------------------------------------------
  function baseResult(word, sourceId) {
    const off = OFFLINE_DICTIONARY[word.toLowerCase()];
    return {
      word,
      syllables: off ? off.syllables : syllabifyWord(word),
      ipa: off ? off.ipa : estimateIpa(word),
      category: off ? off.category : 'General',
      synonyms: off ? off.synonyms.slice() : [],
      antonyms: [],
      tip: off ? off.tip : '',
      etymology: '',
      meanings: [],
      source: SOURCES[sourceId],
      sourceId,
      audioUrl: ''
    };
  }

  async function fromDictionary(word) {
    const r = await fetchJSON(`https://api.dictionaryapi.dev/api/v2/entries/en/${encodeURIComponent(word.toLowerCase())}`, {}, 6000);
    if (!r.ok || !Array.isArray(r.body) || !r.body.length) return null;
    const res = baseResult(word, 'dictionary');
    const syns = new Set(res.synonyms);
    const ants = new Set();
    const perPos = {};
    for (const entry of r.body) {
      const phon = (entry.phonetics || []).find(p => p.text);
      const audio = (entry.phonetics || []).find(p => p.audio && /^https?:/.test(p.audio));
      if (!res.audioUrl && audio) res.audioUrl = audio.audio;
      if (entry.phonetic && !OFFLINE_DICTIONARY[word.toLowerCase()]) res.ipa = entry.phonetic;
      else if (phon && !OFFLINE_DICTIONARY[word.toLowerCase()] && res.ipa === estimateIpa(word)) res.ipa = phon.text;
      if (entry.origin && !res.etymology) res.etymology = strip(entry.origin);
      for (const m of entry.meanings || []) {
        const pos = (m.partOfSpeech || 'noun').toLowerCase();
        (m.synonyms || []).forEach(s => syns.add(s));
        (m.antonyms || []).forEach(s => ants.add(s));
        for (const d of m.definitions || []) {
          (d.synonyms || []).forEach(s => syns.add(s));
          (d.antonyms || []).forEach(s => ants.add(s));
          perPos[pos] = (perPos[pos] || 0) + 1;
          if (perPos[pos] <= 3 && res.meanings.length < 8) res.meanings.push({ pos, def: strip(d.definition), example: strip(d.example || '') });
        }
      }
    }
    res.synonyms = [...syns].slice(0, 6);
    res.antonyms = [...ants].slice(0, 4);
    return res.meanings.length ? res : null;
  }

  async function fromWiktionary(word) {
    const r = await fetchJSON(`https://en.wiktionary.org/api/rest_v1/page/definition/${encodeURIComponent(word.toLowerCase())}`, {}, 6000);
    if (!r.ok || !r.body) return null;
    const res = baseResult(word, 'wiktionary');
    for (const sec of (r.body.en || [])) {
      const pos = (sec.partOfSpeech || 'noun').toLowerCase();
      for (const d of (sec.definitions || []).slice(0, 3)) {
        const def = strip(d.definition);
        if (!def || res.meanings.length >= 8) continue;
        const ex = Array.isArray(d.examples) && d.examples.length ? strip(d.examples[0]) : '';
        res.meanings.push({ pos, def, example: ex });
      }
    }
    return res.meanings.length ? res : null;
  }

  async function fromWordNet(word) {
    const r = await fetchJSON(`https://api.datamuse.com/words?sp=${encodeURIComponent(word.toLowerCase())}&md=dps&max=1`, {}, 5000);
    const item = Array.isArray(r.body) ? r.body[0] : null;
    if (!item || item.word.toLowerCase() !== word.toLowerCase() || !Array.isArray(item.defs)) return null;
    const res = baseResult(word, 'wordnet');
    const posMap = { n: 'noun', v: 'verb', adj: 'adjective', adv: 'adverb', u: 'word' };
    res.meanings = item.defs.slice(0, 8).map(raw => {
      const [p, ...rest] = raw.split('\t');
      return { pos: posMap[p] || 'noun', def: strip(rest.join(' ')), example: '' };
    }).filter(m => m.def);
    return res.meanings.length ? res : null;
  }

  function fromOffline(word) {
    if (!OFFLINE_DICTIONARY[word.toLowerCase()]) return null;
    const r = offlineLookup(word);
    return { ...baseResult(word, 'offline'), ...r, antonyms: [], etymology: '', source: SOURCES.offline, sourceId: 'offline' };
  }

  // -------------------------------------------------------------------------
  // Gemini client
  // -------------------------------------------------------------------------
  class GeminiError extends Error {
    constructor(code, message, status) { super(message); this.code = code; this.status = status; }
  }

  function describeGeminiError(status, body, model) {
    const msg = body?.error?.message || '';
    const reason = (body?.error?.details || []).map(d => d.reason).filter(Boolean).join(',');
    if (status === 400 && /api key not valid|API_KEY_INVALID/i.test(msg + reason)) return new GeminiError('invalid-key', 'Gemini rejected this API key — re-copy it from Google AI Studio (Settings → Gemini AI).', status);
    if (status === 403) {
      if (/referer|referrer|blocked/i.test(msg + reason)) return new GeminiError('restricted', 'This API key is restricted (HTTP referrer / API restrictions). Allow this site\'s domain in Google AI Studio / Cloud Console.', status);
      return new GeminiError('forbidden', 'Gemini denied access for this key (' + (msg || 'permission denied') + ').', status);
    }
    if (status === 429) return new GeminiError('quota', 'Gemini rate limit / free quota reached — wait a minute or switch to a lighter model.', status);
    if (status === 404) return new GeminiError('model', `Gemini model ${model ? '"' + model + '" ' : ''}is not available for this key. Pick "Auto" in Settings → Gemini AI.`, status);
    if (status >= 500) return new GeminiError('server', 'Gemini is temporarily unavailable (' + status + ').', status);
    return new GeminiError('unknown', msg || ('Gemini error ' + status), status);
  }

  // ---- Model selection --------------------------------------------------
  // Google retires model IDs for new keys over time, so nothing is hard-coded:
  // list the models this key can use, probe the likely-fast ones in parallel,
  // and remember the ones that answered, fastest first.
  const PROBE_KEY = 'lexicon_gemini_probe_v2';
  const TCFG_KEY = 'lexicon_gemini_tcfg_v1';
  const PROBE_TTL = 1000 * 60 * 60 * 24 * 3;
  const isProModel = id => /(^|-)pro(-|$)/.test(id);

  function modelPriority(name) {
    const n = name.toLowerCase().replace(/^models\//, '');
    if (!/^gemini-/.test(n)) return -1;
    if (/(image|tts|audio|live|embedding|aqa|learnlm|gemma|imagen|veo|robotics|computer-use|native|deep-research|search)/.test(n)) return -1;
    let score = 0;
    if (/flash/.test(n)) score += 50;
    else if (/pro/.test(n)) score += 10;
    else score += 20;
    if (/lite/.test(n)) score += 4;           // lite models answer fastest
    if (/latest/.test(n)) score += 2;
    if (/(preview|exp|experimental)/.test(n)) score -= 12;
    const v = n.match(/gemini-(\d+(?:\.\d+)?)/);
    if (v) score += parseFloat(v[1]) * 4;
    return score;
  }

  // Thinking makes answers slow. Use the lowest setting each model accepts:
  // budget 0 on 2.5 Flash, "minimal" / "low" level on Gemini 3 and newer.
  function thinkingOptions(model) {
    const n = model.toLowerCase();
    if (/gemini-(1\.|2\.0)/.test(n)) return [null];
    if (/gemini-2\.5/.test(n)) return isProModel(n) ? [{ thinkingBudget: 128 }, null] : [{ thinkingBudget: 0 }, null];
    return [{ thinkingLevel: 'minimal' }, { thinkingLevel: 'low' }, { thinkingBudget: 0 }, null];
  }
  let thinkMem = null;
  function thinkStore() {
    if (!thinkMem) { try { thinkMem = JSON.parse(localStorage.getItem(TCFG_KEY) || '{}'); } catch (_) { thinkMem = {}; } }
    return thinkMem;
  }
  function rememberThinking(model, i) {
    const t = thinkStore();
    if (t[model] === i) return;
    t[model] = i;
    try { localStorage.setItem(TCFG_KEY, JSON.stringify(t)); } catch (_) {}
  }

  async function listGeminiModels(apiKey) {
    const r = await fetchJSON(`${GEMINI_BASE}/models?pageSize=200`, { headers: { 'x-goog-api-key': apiKey } }, 10000);
    if (!r.ok) throw describeGeminiError(r.status, r.body);
    const models = (r.body?.models || [])
      .filter(m => (m.supportedGenerationMethods || []).includes('generateContent'))
      .map(m => ({ id: m.name.replace(/^models\//, ''), label: m.displayName || m.name, score: modelPriority(m.name) }))
      .filter(m => m.score >= 0)
      .sort((a, b) => b.score - a.score);
    try { localStorage.setItem(MODELS_KEY, JSON.stringify({ t: Date.now(), keyTail: apiKey.slice(-6), models })); } catch (_) {}
    return models;
  }

  function cachedModels(apiKey) {
    try {
      const c = JSON.parse(localStorage.getItem(MODELS_KEY) || 'null');
      if (c && c.keyTail === apiKey.slice(-6) && Array.isArray(c.models)) return c.models;
    } catch (_) {}
    return null;
  }

  function readProbe(key) {
    try {
      const p = JSON.parse(localStorage.getItem(PROBE_KEY) || 'null');
      if (p && p.keyTail === key.slice(-6) && Array.isArray(p.verified)) return p;
    } catch (_) {}
    return null;
  }
  function writeProbe(key, p) { try { localStorage.setItem(PROBE_KEY, JSON.stringify({ ...p, keyTail: key.slice(-6) })); } catch (_) {} }
  function dropModel(key, model) {
    const p = readProbe(key);
    if (p) { p.verified = p.verified.filter(v => v.id !== model); writeProbe(key, p); }
  }

  const THINK_ERR = /thinking|budget|level|not supported|unknown name|invalid json payload|cannot find field/i;
  // One generateContent call; steps down thinking settings the model rejects.
  async function callModel(key, model, prompt, { json, schema, timeoutMs, maxTokens }) {
    const opts = thinkingOptions(model);
    const known = thinkStore()[model];
    let last = null;
    for (let i = Number.isInteger(known) && known < opts.length ? known : 0; i < opts.length; i++) {
      const generationConfig = { temperature: 0.3, maxOutputTokens: maxTokens };
      if (json) generationConfig.responseMimeType = 'application/json';
      if (json && schema) generationConfig.responseSchema = schema;
      if (opts[i]) generationConfig.thinkingConfig = opts[i];
      const r = await fetchJSON(`${GEMINI_BASE}/models/${encodeURIComponent(model)}:generateContent`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-goog-api-key': key },
        body: JSON.stringify({ contents: [{ role: 'user', parts: [{ text: prompt }] }], generationConfig })
      }, timeoutMs);
      const msg = r.body?.error?.message || '';
      if (r.status === 400 && opts[i] && THINK_ERR.test(msg) && !/api key/i.test(msg)) { last = r; continue; }
      if (r.ok) rememberThinking(model, i);
      return r;
    }
    return last;
  }

  let probing = null;
  async function probeModels(key, { force = false } = {}) {
    const cached = readProbe(key);
    if (!force && cached && cached.verified.length && Date.now() - cached.t < PROBE_TTL) return cached;
    if (probing && probing.key === key) return probing.promise;
    const run = (async () => {
      const models = await listGeminiModels(key);
      const candidates = models.filter(m => !isProModel(m.id)).slice(0, 5);
      if (!candidates.length) throw new GeminiError('model', 'This key has no Gemini Flash models available.');
      const results = await Promise.all(candidates.map(async m => {
        const t0 = Date.now();
        try {
          const r = await callModel(key, m.id, 'Reply with the single word: ok', { json: false, timeoutMs: 12000, maxTokens: 64 });
          if (r && r.ok) return { id: m.id, label: m.label, ms: Date.now() - t0 };
          return { id: m.id, error: describeGeminiError(r ? r.status : 0, r && r.body, m.id) };
        } catch (_) {
          return { id: m.id, error: new GeminiError('timeout', `${m.id} took too long to respond.`) };
        }
      }));
      const verified = results.filter(x => x.ms != null).sort((a, b) => a.ms - b.ms);
      const store = { t: Date.now(), verified, tried: results.length };
      writeProbe(key, store);
      if (!verified.length) {
        const errs = results.map(x => x.error).filter(Boolean);
        throw errs.find(e => ['invalid-key', 'restricted', 'forbidden', 'quota'].includes(e.code)) || errs[0] || new GeminiError('model', 'No Gemini model answered for this key.');
      }
      return store;
    })();
    probing = { key, promise: run.finally(() => { probing = null; }) };
    return probing.promise;
  }

  async function modelChain(settings) {
    const key = settings.geminiApiKey.trim();
    if (settings.geminiModel && settings.geminiModel !== 'auto') return [settings.geminiModel];
    let store = readProbe(key);
    if (!store || !store.verified.length) store = await probeModels(key);
    else if (Date.now() - store.t > PROBE_TTL) probeModels(key, { force: true }).catch(() => {});
    return store.verified.slice(0, 2).map(v => v.id);
  }

  async function geminiGenerate(settings, prompt, { json = true, schema = null, timeoutMs = 10000, budgetMs = 15000, maxTokens = 1024 } = {}) {
    const key = (settings.geminiApiKey || '').trim();
    if (!key) throw new GeminiError('no-key', 'No Gemini API key set.');
    const deadline = Date.now() + budgetMs;
    const auto = !settings.geminiModel || settings.geminiModel === 'auto';
    let lastErr = null;
    for (let round = 0; round < 2; round++) {
      const chain = await modelChain(settings);
      let modelGone = false;
      for (const model of chain) {
        const left = deadline - Date.now();
        if (left < 1500) { lastErr = lastErr || new GeminiError('timeout', 'Gemini took too long to respond.'); break; }
        let r;
        try {
          r = await callModel(key, model, prompt, { json, schema, timeoutMs: Math.min(timeoutMs, left), maxTokens });
        } catch (_) {
          lastErr = new GeminiError('timeout', `Gemini (${model}) took too long to respond.`);
          continue;
        }
        if (!r.ok) {
          const err = describeGeminiError(r.status, r.body, model);
          if (err.code === 'model') { dropModel(key, model); modelGone = true; lastErr = err; continue; }
          if (err.code === 'server' || err.code === 'quota') { lastErr = err; continue; }
          throw err;
        }
        const parts = r.body?.candidates?.[0]?.content?.parts || [];
        const text = parts.filter(p => !p.thought).map(p => p.text || '').join('').trim();
        if (!text) {
          lastErr = new GeminiError('empty', r.body?.promptFeedback?.blockReason ? 'Gemini blocked this request.' : 'Gemini returned an empty answer.');
          continue;
        }
        if (!json) return { text, model };
        try {
          return { data: JSON.parse(text.replace(/^```(?:json)?|```$/g, '').trim()), model };
        } catch (_) {
          lastErr = new GeminiError('parse', 'Gemini returned malformed JSON.');
          continue;
        }
      }
      // A model disappeared: re-check which models the key has, once.
      if (!(modelGone && auto && deadline - Date.now() > 3000)) break;
      await probeModels(key, { force: true }).catch(e => { lastErr = e; });
    }
    throw lastErr || new GeminiError('unknown', 'Gemini request failed.');
  }

  const ENTRY_SCHEMA = {
    type: 'OBJECT',
    properties: {
      word: { type: 'STRING' },
      corrected: { type: 'BOOLEAN' },
      syllables: { type: 'STRING' },
      ipa: { type: 'STRING' },
      category: { type: 'STRING' },
      synonyms: { type: 'ARRAY', items: { type: 'STRING' } },
      antonyms: { type: 'ARRAY', items: { type: 'STRING' } },
      tip: { type: 'STRING' },
      etymology: { type: 'STRING' },
      meanings: {
        type: 'ARRAY',
        items: {
          type: 'OBJECT',
          properties: { pos: { type: 'STRING' }, def: { type: 'STRING' }, example: { type: 'STRING' } },
          required: ['pos', 'def', 'example']
        }
      }
    },
    required: ['word', 'corrected', 'syllables', 'ipa', 'meanings']
  };

  async function fromGemini(word, settings) {
    const prompt = `You are a precise English learner's dictionary.
The user typed: "${word.replace(/"/g, "'")}".
- If it is misspelled, correct it to the most likely intended English word or phrase, set "corrected": true and define the corrected word.
- "syllables": the headword split with the middle dot "·" (e.g. "e·phem·er·al").
- "ipa": General American IPA wrapped in slashes.
- "category": one short theme (e.g. Literature, Work & Craft, Communication, Mindset, Science, Emotions, Everyday English).
- "meanings": up to 4 of the most common senses, most common first. Each "def" must be clear and under 25 words; each "example" is a natural, modern sentence using the word.
- "synonyms": up to 5, "antonyms": up to 3, "tip": one memorable usage nuance or memory hook, "etymology": one short sentence.
- If the input is not a real English word or phrase, return "meanings": [].`;
    const { data, model } = await geminiGenerate(settings, prompt, { schema: ENTRY_SCHEMA });
    if (!data || !Array.isArray(data.meanings)) return null;
    const head = String(data.word || word).trim() || word;
    const res = baseResult(head, 'gemini');
    res.syllables = data.syllables || res.syllables;
    res.ipa = data.ipa || res.ipa;
    res.category = data.category || res.category;
    res.synonyms = Array.isArray(data.synonyms) ? data.synonyms.slice(0, 6) : res.synonyms;
    res.antonyms = Array.isArray(data.antonyms) ? data.antonyms.slice(0, 4) : [];
    res.tip = data.tip || res.tip;
    res.etymology = data.etymology || '';
    res.meanings = data.meanings.slice(0, 6).map(m => ({ pos: String(m.pos || 'noun').toLowerCase(), def: String(m.def || '').trim(), example: String(m.example || '').trim() })).filter(m => m.def);
    res.source = `Gemini · ${model}`;
    if (data.corrected && head.toLowerCase() !== word.toLowerCase()) res.correctedFrom = word;
    return res.meanings.length ? res : null;
  }

  async function aiAssist(kind, payload, settings) {
    const w = payload.word;
    const prompts = {
      example: `Write ONE natural, modern example sentence using the English word "${w}" in this sense: "${payload.def}" (${payload.pos}). Return only the sentence.`,
      simplify: `Rewrite this dictionary definition of "${w}" (${payload.pos}) in plain, simple English under 18 words: "${payload.def}". Return only the definition.`,
      mnemonic: `Give ONE short, vivid memory trick (under 30 words) to remember the meaning of the English word "${w}"${payload.def ? ` (meaning: ${payload.def})` : ''}. Return only the tip.`,
      define: `Give one clear learner-friendly definition (under 25 words) of the English word "${w}"${payload.pos ? ` as a ${payload.pos}` : ''}. Return only the definition.`
    };
    const { text } = await geminiGenerate(settings, prompts[kind] || prompts.define, { json: false, timeoutMs: 10000, budgetMs: 14000, maxTokens: 256 });
    return text.replace(/^["“]|["”]$/g, '').trim();
  }

  /** General request for stories and sentence feedback. */
  async function ask(settings, prompt, schema = null, { maxTokens = 1024 } = {}) {
    if (!isOnline(settings)) throw new GeminiError('offline', 'This needs an internet connection.');
    const r = await geminiGenerate(settings, prompt, { json: !!schema, schema, maxTokens, timeoutMs: 20000, budgetMs: 30000 });
    return schema ? r.data : r.text;
  }

  async function testGemini(settings) {
    const key = (settings.geminiApiKey || '').trim();
    const store = await probeModels(key, { force: true });
    const models = cachedModels(key) || [];
    const chosen = settings.geminiModel && settings.geminiModel !== 'auto' ? settings.geminiModel : null;
    const t0 = Date.now();
    const { text, model } = await geminiGenerate({ ...settings, geminiApiKey: key }, 'Reply with the single word: ready', { json: false, timeoutMs: 12000, maxTokens: 64 });
    return { models, model, ms: Date.now() - t0, chosen, verified: store.verified, tried: store.tried, reply: text };
  }

  // -------------------------------------------------------------------------
  // Main enrichment orchestration
  // -------------------------------------------------------------------------
  const PROVIDERS = { gemini: fromGemini, dictionary: fromDictionary, wiktionary: fromWiktionary, wordnet: fromWordNet };

  /**
   * Look a word up. source = 'auto' walks Gemini (if keyed) -> Free Dictionary
   * -> Wiktionary -> WordNet -> Offline. Always resolves; never throws.
   * Returns { ...entry, notFound, notices[], didYouMean[] }.
   */
  async function enrich(rawWord, settings, opts = {}) {
    const word = String(rawWord || '').trim();
    const source = opts.source || 'auto';
    const online = isOnline(settings);
    const notices = [];
    const hasKey = (settings.geminiApiKey || '').trim().length > 10;
    const useAI = source === 'auto' && online && hasKey && settings.useGemini !== false;

    let order;
    if (source !== 'auto') order = [source];
    else if (!online) order = ['offline'];
    else order = [...(useAI ? ['gemini'] : []), 'dictionary', 'wiktionary', 'wordnet', 'offline'];

    const spellPromise = online && !/\s/.test(word)
      ? spellCheck(word, { settings, libraryWords: opts.libraryWords }).catch(() => null)
      : Promise.resolve(null);

    async function tryProvider(id) {
      if (id === 'offline') return fromOffline(word);
      if (!online) { notices.push(`${SOURCES[id]} needs an internet connection.`); return null; }
      if (id === 'gemini' && !hasKey) { notices.push('Add a Gemini API key in Settings to use AI definitions.'); return null; }
      const cacheKey = `${id}:${word.toLowerCase()}`;
      const cached = !opts.noCache && cacheGet(cacheKey);
      if (cached) { cached.fromCache = true; return cached; }
      try {
        if (opts.onStatus) opts.onStatus(`Asking ${SOURCES[id]}…`);
        const t0 = Date.now();
        const r = await PROVIDERS[id](word, settings);
        if (r) { r.ms = Date.now() - t0; cacheSet(cacheKey, r); return r; }
        notices.push(`${SOURCES[id]}: no entry found.`);
      } catch (e) {
        notices.push(e instanceof GeminiError ? e.message : `${SOURCES[id]} unavailable.`);
      }
      return null;
    }
    async function tryChain(ids) {
      for (const id of ids) { const r = await tryProvider(id); if (r) return r; }
      return null;
    }

    let result = null;
    let pendingAI = null;
    if (useAI) {
      // Run Gemini and the free dictionaries side by side. Gemini wins if it
      // answers within the grace period; otherwise show the dictionary result
      // now and hand Gemini's answer to opts.onUpgrade when it arrives.
      const gp = tryProvider('gemini');
      let gDone = false;
      gp.then(() => { gDone = true; });
      const quick = await Promise.race([gp, new Promise(r => setTimeout(() => r(undefined), GEMINI_GRACE_MS))]);
      if (quick) result = quick;
      else {
        const rest = await tryChain(order.filter(id => id !== 'gemini'));
        const ai = gDone ? await gp : null;
        if (ai) result = ai;
        else if (rest) { result = rest; if (!gDone) pendingAI = gp; }
        else result = await gp;
      }
    } else {
      result = await tryChain(order);
    }

    const spell = await spellPromise;
    const dymFor = r => spell && (r.notFound || spell.likelyMisspelled) ? spell.suggestions.filter(s => s.toLowerCase() !== r.word.toLowerCase()).slice(0, 4) : [];

    // Google-style autocorrect: "Showing results for separate (searched: seperate)"
    if (opts.autocorrect !== false && spell && spell.likelyMisspelled && spell.suggestions[0] &&
        !(result && result.correctedFrom) && !(result && result.sourceId === 'gemini' && !result.notFound)) {
      let better = null;
      const passUpgrade = opts.onUpgrade && (ai => {
        if (ai && better) { ai.correctedFrom = word; ai.didYouMean = better.didYouMean; }
        opts.onUpgrade(ai);
      });
      better = await enrich(spell.suggestions[0], settings, { ...opts, autocorrect: false, onUpgrade: passUpgrade });
      if (!better.notFound) {
        better.correctedFrom = word;
        better.didYouMean = spell.suggestions.filter(s => s.toLowerCase() !== better.word.toLowerCase()).slice(0, 3);
        better.notices = [...notices, ...(better.notices || [])];
        return better;
      }
    }

    if (!result) {
      result = baseResult(word, source === 'auto' ? 'offline' : source);
      result.notFound = true;
      result.source = 'No match';
      result.tip = '';
    }
    result.notices = notices;
    result.didYouMean = dymFor(result);

    if (pendingAI) {
      result.aiPending = true;
      pendingAI.then(ai => {
        result.aiPending = false;
        if (ai) { ai.notices = notices.filter(n => !/^Gemini/.test(n)); ai.didYouMean = dymFor(ai); }
        if (opts.onUpgrade) opts.onUpgrade(ai || null, notices);
      });
    }
    return result;
  }

  return {
    SOURCES,
    suggest,
    spellCheck,
    enrich,
    aiAssist,
    ask,
    testGemini,
    listGeminiModels,
    cachedModels,
    clearCache,
    levenshtein,
    isOnline,
    GeminiError
  };
})();
