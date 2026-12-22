/* ==========================================================================
   Lexicon — Application
   ========================================================================== */

(function () {
  'use strict';

  const { OFFLINE_DICTIONARY, syllabifyWord, estimateIpa } = window.LexiconDictionary;
  const API = window.LexiconAPI;
  const SRS = window.LexiconSRS;
  const PACKS = window.LexiconPacks;
  const FX = window.LexiconFX;
  const Icons = window.LexiconIcons;
  const STORAGE_KEY = 'lexicon_studio_state_v1';
  const POS_OPTIONS = ['noun', 'verb', 'adjective', 'adverb', 'phrase', 'idiom', 'pronoun', 'preposition', 'conjunction', 'interjection'];
  const $ = id => document.getElementById(id);
  const icon = (name, cls = 'w-3.5 h-3.5') => Icons.svg(name, cls);
  const hydrateIcons = root => Icons.hydrate(root || document);

  // =========================================================================
  // 1. DATES, IDS & SMALL UTILITIES
  // =========================================================================
  function isoOf(d) {
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  }
  function todayISO() { return isoOf(new Date()); }
  function dateOffsetISO(daysAgo) { const d = new Date(); d.setDate(d.getDate() - daysAgo); return isoOf(d); }
  function futureDateISO(daysAhead) { const d = new Date(); d.setDate(d.getDate() + daysAhead); return isoOf(d); }
  function uid() { return 'w_' + Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4); }
  function cap(s) { s = String(s || '').trim(); return s ? s.charAt(0).toUpperCase() + s.slice(1) : s; }
  function h(str) {
    return String(str == null ? '' : str).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }
  function splitList(str) { return String(str || '').split(/[,;\n]/).map(s => s.trim()).filter(Boolean); }
  function googleDefineUrl(word) { return `https://www.google.com/search?q=${encodeURIComponent('define ' + word)}`; }
  function debounce(fn, ms) { let t; return (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), ms); }; }

  // Due = seen before and ready to be refreshed. Brand-new words are not "due".
  function isWordDue(w) { return !SRS.isNew(w) && SRS.isDue(w, todayISO()); }
  function gradeWord(word, grade, opts) {
    SRS.review(word, grade, todayISO(), opts);
    word.updatedAt = Date.now();
  }
  function dayCount(n) { return n >= 60 ? `${Math.round(n / 30)} months` : n === 1 ? '1 day' : `${n} days`; }
  function plural(n, one, many) { return `${n} ${n === 1 ? one : many || one + 's'}`; }

  // =========================================================================
  // 2. STATE & PERSISTENCE
  // =========================================================================
  const STARTER_KEYS = ['ephemeral', 'lucid', 'pragmatic', 'serendipity', 'sanguine', 'nuance', 'perspicacious', 'ubiquitous', 'resilient', 'juxtapose'];
  function buildStarterWords() {
    return STARTER_KEYS.filter(k => OFFLINE_DICTIONARY[k]).map(k => {
      const d = OFFLINE_DICTIONARY[k];
      return normalizeWord({
        word: cap(k), syllables: d.syllables, ipa: d.ipa, categories: [d.category],
        synonyms: d.synonyms.slice(), tip: d.tip, meanings: d.meanings.map(m => ({ ...m })), updatedAt: Date.now()
      });
    });
  }

  function normalizeWord(w) {
    return {
      id: w.id || uid(),
      word: cap(w.word || ''),
      syllables: w.syllables || syllabifyWord(w.word || ''),
      ipa: w.ipa || '',
      categories: Array.isArray(w.categories) && w.categories.length ? w.categories : ['General'],
      synonyms: Array.isArray(w.synonyms) ? w.synonyms : [],
      antonyms: Array.isArray(w.antonyms) ? w.antonyms : [],
      tip: w.tip || '',
      notes: w.notes || '',
      etymology: w.etymology || '',
      meanings: (Array.isArray(w.meanings) ? w.meanings : []).filter(m => m && (m.def || m.example)).map(m => ({ pos: String(m.pos || 'noun').toLowerCase(), def: m.def || '', example: m.example || '' })),
      addedDate: w.addedDate || todayISO(),
      mastery: typeof w.mastery === 'number' ? w.mastery : 0,
      reviews: typeof w.reviews === 'number' ? w.reviews : 0,
      lastReviewed: w.lastReviewed || null,
      nextReviewDate: w.nextReviewDate || null,
      stability: Number(w.stability) > 0 ? Number(w.stability) : null,
      difficulty: Number(w.difficulty) > 0 ? Number(w.difficulty) : null,
      lapses: Number(w.lapses) || 0,
      lapsedOn: w.lapsedOn || null,
      sentences: (Array.isArray(w.sentences) ? w.sentences : []).filter(x => x && x.t).map(x => ({ t: String(x.t).slice(0, 400), src: x.src === 'found' ? 'found' : 'mine', d: x.d || '' })).slice(0, 20),
      starred: !!w.starred,
      audioUrl: w.audioUrl || '',
      updatedAt: w.updatedAt || 0
    };
  }

  function defaultState() {
    return {
      words: [],
      categories: ['Literature', 'Communication', 'Work & Craft', 'Mindset', 'Books & Ideas', 'Everyday Precision', 'General'],
      activityLog: {},
      deletedKeys: {},
      reportedQuizIds: [],
      sessionHistory: [],
      stats: { totalReviewed: 0, quizzesCompleted: 0, bestStreak: 0, sessionsCompleted: 0 },
      profile: null,
      lastSession: null,
      savedReview: null,
      savedQuiz: null,
      settings: {
        theme: 'dark', dailyGoal: 5, voiceGender: 'female', googleRhythm: true, voiceURI: 'auto', speechRate: 1,
        geminiApiKey: '', geminiModel: 'auto', useGemini: true, simulateOffline: false, chartRange: 7,
        showInspector: true, motion: true, quizMode: 'def2word', reviewScope: 'due',
        sessionMinutes: 3, weeklyGoal: 5, reminder: { on: false, time: '19:00' }
      }
    };
  }

  function loadState() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return defaultState();
      const parsed = JSON.parse(raw);
      const def = defaultState();
      const merged = { ...def, ...parsed, settings: { ...def.settings, ...(parsed.settings || {}) }, stats: { ...def.stats, ...(parsed.stats || {}) } };
      merged.words = (merged.words || []).map(normalizeWord);
      merged.deletedKeys = merged.deletedKeys || {};
      merged.categories = Array.isArray(merged.categories) ? merged.categories : def.categories;
      merged.activityLog = merged.activityLog || {};
      SRS.removeDemoProgress(merged);
      merged.words.forEach(SRS.migrate);
      return merged;
    } catch (_) {
      return defaultState();
    }
  }

  let persistTimer = null;
  function saveState() {
    clearTimeout(persistTimer);
    persistTimer = setTimeout(() => {
      try { localStorage.setItem(STORAGE_KEY, JSON.stringify(state)); } catch (_) { showToast('Storage is full — export a backup.', 'error'); }
    }, 60);
    if (window.LexiconCloud) window.LexiconCloud.scheduleSync(state);
  }
  window.addEventListener('pagehide', () => { try { localStorage.setItem(STORAGE_KEY, JSON.stringify(state)); } catch (_) {} });

  function mergeRemoteState(remote) {
    if (!remote || typeof remote !== 'object') return;
    const tomb = { ...(state.deletedKeys || {}) };
    Object.entries(remote.deletedKeys || {}).forEach(([k, t]) => { if (!tomb[k] || t > tomb[k]) tomb[k] = t; });
    const cutoff = Date.now() - 1000 * 60 * 60 * 24 * 120;
    Object.keys(tomb).forEach(k => { if (tomb[k] < cutoff) delete tomb[k]; });

    const localMap = new Map(state.words.map(w => [w.word.toLowerCase(), w]));
    const merged = [];
    const seen = new Set();
    (Array.isArray(remote.words) ? remote.words : []).forEach(raw => {
      if (!raw || !raw.word) return;
      const rw = normalizeWord(raw);
      const key = rw.word.toLowerCase();
      if (seen.has(key)) return;
      seen.add(key);
      const lw = localMap.get(key);
      const newest = Math.max(rw.updatedAt || 0, lw ? (lw.updatedAt || 0) : 0);
      if (tomb[key] && tomb[key] >= newest) return;
      if (lw) {
        const base = (lw.updatedAt || 0) > (rw.updatedAt || 0) ? lw : rw;
        const memory = SRS.newerReview(lw, rw);
        const out = { ...base, id: lw.id };
        SRS.SRS_FIELDS.forEach(f => { out[f] = memory[f]; });
        const said = new Set();
        out.sentences = [...lw.sentences, ...rw.sentences].filter(x => !said.has(x.t) && said.add(x.t)).slice(0, 20);
        merged.push(out);
      } else merged.push(rw);
    });
    state.words.forEach(lw => {
      const key = lw.word.toLowerCase();
      if (seen.has(key)) return;
      if (tomb[key] && tomb[key] >= (lw.updatedAt || 0)) return;
      merged.push(lw);
    });
    merged.sort((a, b) => (b.addedDate || '').localeCompare(a.addedDate || '') || (b.updatedAt || 0) - (a.updatedAt || 0));
    state.words = merged;
    state.deletedKeys = tomb;
    if (Array.isArray(remote.categories)) remote.categories.forEach(c => { if (!state.categories.includes(c)) state.categories.push(c); });
    if (remote.activityLog && typeof remote.activityLog === 'object') {
      Object.keys(remote.activityLog).forEach(day => { state.activityLog[day] = Math.max(state.activityLog[day] || 0, remote.activityLog[day] || 0); });
    }
    if (remote.stats) {
      ['totalReviewed', 'quizzesCompleted', 'bestStreak', 'sessionsCompleted'].forEach(k => { state.stats[k] = Math.max(state.stats[k] || 0, remote.stats[k] || 0); });
    }
    if (!state.profile && remote.profile) state.profile = remote.profile;
    if (remote.lastSession && (!state.lastSession || remote.lastSession.date > state.lastSession.date)) state.lastSession = remote.lastSession;
    SRS.removeDemoProgress(state);
    state.words.forEach(SRS.migrate);
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(state)); } catch (_) {}
    renderActiveView();
    document.dispatchEvent(new CustomEvent('lexicon:remote'));
  }

  let state = loadState();
  let activeTab = 'dashboard';
  let reviewSession = state.savedReview || null;
  let quizSession = state.savedQuiz || null;
  let confirmCallback = null;
  let renamingCategoryName = null;
  let vocabLimit = 40;
  let vocabStarOnly = false;

  function findWord(text) { const k = String(text || '').trim().toLowerCase(); return state.words.find(w => w.word.toLowerCase() === k); }
  function libraryWords() { return state.words.map(w => w.word); }
  function geminiReady() { return (state.settings.geminiApiKey || '').trim().length > 10; }

  // =========================================================================
  // 3. TOASTS, OVERLAYS & MORPH PILLS
  // =========================================================================
  function showToast(message, type = 'info', action = null) {
    const container = $('toastContainer');
    const el = document.createElement('div');
    el.className = `toast ${type === 'success' ? 'is-success' : type === 'error' ? 'is-error' : ''}`;
    el.setAttribute('role', type === 'error' ? 'alert' : 'status');
    const span = document.createElement('span');
    span.textContent = message;
    el.appendChild(span);
    let dismissed = false;
    const dismiss = () => {
      if (dismissed) return;
      dismissed = true;
      el.classList.add('is-leaving');
      setTimeout(() => el.remove(), 230);
    };
    if (action) {
      const b = document.createElement('button');
      b.textContent = action.label;
      b.addEventListener('click', () => { action.run(); dismiss(); });
      el.appendChild(b);
    }
    container.appendChild(el);
    while (container.children.length > 4) container.firstElementChild.remove();
    setTimeout(dismiss, action ? 6000 : 2600);
  }

  const overlayStack = [];
  function openOverlay(id) {
    const el = $(id);
    if (!el) return;
    el.classList.remove('hidden', 'is-closing');
    el.classList.add('flex');
    if (!overlayStack.includes(id)) overlayStack.push(id);
    hydrateIcons(el);
  }
  function closeOverlay(id) {
    const el = $(id);
    if (!el || el.classList.contains('hidden')) return;
    const i = overlayStack.indexOf(id);
    if (i >= 0) overlayStack.splice(i, 1);
    document.dispatchEvent(new CustomEvent('overlay:closed', { detail: { id } }));
    if (!FX.motionAllowed()) { el.classList.add('hidden'); el.classList.remove('flex'); return; }
    el.classList.add('is-closing');
    setTimeout(() => { el.classList.add('hidden'); el.classList.remove('flex', 'is-closing'); }, 190);
  }
  function isOverlayOpen(id) { return !$(id).classList.contains('hidden') && !$(id).classList.contains('is-closing'); }
  function anyOverlayOpen() { return overlayStack.length > 0; }

  function movePill(wrapId, pillId, activeSel, axis) {
    const wrap = $(wrapId), pill = $(pillId);
    const active = wrap && wrap.querySelector(activeSel);
    if (!wrap || !pill || !active) return;
    const w = wrap.getBoundingClientRect(), b = active.getBoundingClientRect();
    if (!b.width) return;
    if (axis === 'y') {
      pill.style.transform = `translateY(${b.top - w.top}px)`;
      pill.style.height = `${b.height}px`;
      pill.style.opacity = '1';
    } else {
      pill.style.transform = `translateX(${b.left - w.left}px)`;
      pill.style.width = `${b.width}px`;
    }
  }
  function syncAllMorphPills() {
    requestAnimationFrame(() => {
      movePill('sidebarNavWrap', 'sidebarMorphPill', '.nav-item.active', 'y');
      movePill('mobileDockInner', 'mobileDockPill', '.mobile-tab-btn.active', 'x');
      movePill('timeframeButtons', 'tfMorphPill', '.tf-btn.active', 'x');
    });
  }

  // =========================================================================
  // 4. SPEECH
  // =========================================================================
  let lastSpokenWord = '';
  let speakTapStep = 0;
  const NOVELTY_VOICES = /zarvox|trinoids|bells|bubbles|whisper|fred|ralph|albert|bad news|good news|cellos|boing|hysterical|pipe organ|bahh|deranged|junior|kathy|princess|espeak/i;
  const FEMALE_PREF = [/google us english/i, /microsoft aria online/i, /microsoft jenny online/i, /microsoft ava online/i, /samantha/i, /google uk english female/i, /microsoft zira/i, /ava|allison|karen|victoria|tessa|moira|serena|kate|female/i];
  const MALE_PREF = [/google uk english male/i, /microsoft andrew online/i, /microsoft guy online/i, /microsoft brian online/i, /daniel/i, /alex/i, /microsoft david/i, /microsoft mark/i, /arthur|aaron|oliver|tom|frederick|male/i];

  function pickBestStandardVoice(gender) {
    if (!('speechSynthesis' in window)) return null;
    const all = window.speechSynthesis.getVoices() || [];
    const english = all.filter(v => /^en[-_]/i.test(v.lang) && !NOVELTY_VOICES.test(v.name));
    const pool = english.length ? english : all.filter(v => /^en/i.test(v.lang));
    if (!pool.length) return all[0] || null;
    for (const pattern of (gender === 'male' ? MALE_PREF : FEMALE_PREF)) {
      const match = pool.find(v => pattern.test(v.name));
      if (match) return match;
    }
    return pool.find(v => /en[-_]US/i.test(v.lang)) || pool[0];
  }

  function updateVoiceGenderUI() {
    const g = state.settings.voiceGender || 'female';
    document.querySelectorAll('.vg-btn, .vg-settings-btn').forEach(btn => {
      const act = btn.dataset.voiceGender === g;
      btn.style.background = act ? 'var(--btn-bg)' : 'transparent';
      btn.style.color = act ? 'var(--btn-text)' : 'var(--text-muted)';
    });
  }

  function speakWord(text) {
    if (!text) return;
    const key = text.trim().toLowerCase();
    const useRhythm = state.settings.googleRhythm !== false;
    if (useRhythm && lastSpokenWord === key) speakTapStep = (speakTapStep + 1) % 3;
    else { lastSpokenWord = key; speakTapStep = 0; }
    const isSlow = useRhythm && speakTapStep === 1;
    speakViaWebSpeech(text, isSlow ? 0.65 : (Number(state.settings.speechRate) || 1), isSlow);
  }

  function speakViaWebSpeech(text, rate, isSlow) {
    if (!('speechSynthesis' in window)) { showToast('Speech is not available in this browser.', 'error'); return; }
    try {
      window.speechSynthesis.cancel();
      if (window.speechSynthesis.paused) window.speechSynthesis.resume();
      const utter = new SpeechSynthesisUtterance(text);
      utter.lang = 'en-US';
      utter.rate = rate;
      const voices = window.speechSynthesis.getVoices();
      const chosen = state.settings.voiceURI && state.settings.voiceURI !== 'auto' ? voices.find(v => v.voiceURI === state.settings.voiceURI) : null;
      const v = chosen || pickBestStandardVoice(state.settings.voiceGender || 'female');
      if (v) utter.voice = v;
      setTimeout(() => window.speechSynthesis.speak(utter), 35);
      showToast(isSlow ? 'Slow · syllable pace' : `Normal (${rate}×)`);
    } catch (_) {
      showToast('Unable to play pronunciation.', 'error');
    }
  }

  function populateVoices() {
    const sel = $('voiceSelect');
    if (!sel) return;
    const voices = ('speechSynthesis' in window) ? window.speechSynthesis.getVoices() : [];
    sel.innerHTML = `<option value="auto">Automatic · best clear ${state.settings.voiceGender === 'male' ? 'male' : 'female'} English voice</option>` +
      voices.filter(v => !NOVELTY_VOICES.test(v.name) && /^en/i.test(v.lang))
        .map(v => `<option value="${h(v.voiceURI)}">${h(v.name)} (${h(v.lang)})${v.localService ? ' · offline' : ''}</option>`).join('');
    sel.value = Array.from(sel.options).some(o => o.value === state.settings.voiceURI) ? state.settings.voiceURI : 'auto';
    updateVoiceGenderUI();
  }

  // =========================================================================
  // 5. STREAKS, ACTIVITY & SMALL VIEW HELPERS
  // =========================================================================
  function computeStreak() { return SRS.streak(state.activityLog, todayISO()).count; }

  function recordActivity(amount = 1, { quiet = false } = {}) {
    const key = todayISO();
    const goal = Math.max(1, Number(state.settings.dailyGoal) || 5);
    const before = state.activityLog[key] || 0;
    state.activityLog[key] = before + amount;
    const streak = computeStreak();
    if (streak > state.stats.bestStreak) state.stats.bestStreak = streak;
    if (!quiet && before < goal && before + amount >= goal) {
      setTimeout(() => { FX.confetti({ count: 90 }); showToast(`Daily goal reached · ${goal} today`, 'success'); }, 250);
    }
    if (window.LexiconExtras && !before) window.LexiconExtras.refreshReminderMeta();
    saveState();
  }

  function masteryMeta(level) {
    return [
      { label: 'New', color: 'var(--text-muted)', bg: 'var(--bg-hover)' },
      { label: 'Learning', color: 'var(--text-secondary)', bg: 'var(--bg-hover)' },
      { label: 'Familiar', color: 'var(--accent-2)', bg: 'color-mix(in srgb, var(--accent-2) 12%, transparent)' },
      { label: 'Mastered', color: 'var(--success)', bg: 'var(--success-soft)' }
    ][Math.min(3, Math.max(0, level || 0))];
  }

  function allPartsOfSpeech() {
    const set = new Set();
    state.words.forEach(w => (w.meanings || []).forEach(m => { if (m.pos) set.add(m.pos.toLowerCase()); }));
    return Array.from(set).sort();
  }

  function meaningBlock(m, size = 'md') {
    const defCls = size === 'lg' ? 'text-[14px]' : 'text-[13px]';
    return `
      <div class="elevated rounded-lg p-2.5 space-y-1">
        <span class="font-mono-code text-[10px] uppercase" style="color:var(--text-muted);">${h(m.pos)}</span>
        <p class="${defCls} leading-relaxed">${h(m.def)}</p>
        ${m.example ? `<p class="text-[12px] italic" style="color:var(--text-secondary);">"${h(m.example)}"</p>` : ''}
      </div>`;
  }

  function copyTextToClipboard(text) {
    const done = () => showToast('Copied to clipboard.', 'success');
    if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(text).then(done).catch(() => fallbackCopy(text, done));
    else fallbackCopy(text, done);
  }
  function fallbackCopy(text, done) {
    const ta = document.createElement('textarea');
    ta.value = text; ta.style.position = 'fixed'; ta.style.opacity = '0';
    document.body.appendChild(ta); ta.select();
    try { document.execCommand('copy'); done(); } catch (_) {}
    ta.remove();
  }

  function deleteWord(word) {
    const idx = state.words.findIndex(x => x.id === word.id);
    if (idx < 0) return;
    const [removed] = state.words.splice(idx, 1);
    state.deletedKeys[removed.word.toLowerCase()] = Date.now();
    saveState(); renderActiveView();
    showToast(`Deleted "${removed.word}".`, 'info', {
      label: 'Undo',
      run: () => {
        delete state.deletedKeys[removed.word.toLowerCase()];
        removed.updatedAt = Date.now();
        state.words.splice(Math.min(idx, state.words.length), 0, removed);
        saveState(); renderActiveView();
      }
    });
  }

  function toggleStar(word, btn) {
    word.starred = !word.starred;
    word.updatedAt = Date.now();
    saveState();
    if (btn) { btn.setAttribute('aria-pressed', String(word.starred)); btn.classList.toggle('star-on', word.starred); FX.replayClass(btn, 'star-pop'); }
  }

  // =========================================================================
  // 6. THEME, MOTION, NETWORK & NAVIGATION
  // =========================================================================
  function applyTheme() {
    const html = document.documentElement;
    const light = state.settings.theme === 'light';
    html.classList.toggle('light', light);
    html.classList.toggle('dark', !light);
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute('content', light ? '#FAFAFB' : '#0A0A0B');
    const ic = $('themeIcon');
    if (ic) { ic.setAttribute('data-lucide', light ? 'moon' : 'sun'); hydrateIcons($('themeToggleBtn')); }
    chartSignature = '';
    renderCharts();
  }

  function applyMotion() { document.documentElement.classList.toggle('no-motion', state.settings.motion === false); }

  function applyInspectorVisibility() {
    const pane = $('rightInspector');
    const show = state.settings.showInspector !== false;
    pane.classList.toggle('xl:flex', show);
    pane.classList.toggle('xl:hidden', !show);
    syncAllMorphPills();
  }

  function updateNetworkPill() {
    const online = API.isOnline(state.settings);
    const dot = $('networkDot');
    dot.className = `status-dot ${online ? 'is-online' : 'is-offline'}`;
    const ai = geminiReady() && state.settings.useGemini !== false;
    $('networkLabel').textContent = online ? (ai ? 'Online · AI' : 'Online') : 'Offline';
    $('composerEngineLabel').textContent = online
      ? (ai ? 'Gemini AI → Dictionary fallback' : 'Free Dictionary · Wiktionary · WordNet')
      : 'Offline lexicon · built-in';
    const ig = $('inspectorGemini');
    if (ig) { ig.textContent = ai ? 'on' : (geminiReady() ? 'paused' : 'off'); ig.style.color = ai ? 'var(--success)' : 'var(--text-muted)'; }
    const io = $('inspectorOnline');
    if (io) { io.textContent = online ? 'ready' : 'offline'; io.style.color = online ? 'var(--success)' : 'var(--warning)'; }
  }

  const TAB_LABELS = { dashboard: 'Today', vocabulary: 'Vocabulary', review: 'Review Cards', quiz: 'Practice Quiz', progress: 'Progress', recap: 'Word History', categories: 'Categories', settings: 'Settings & AI', backup: 'Backup' };

  function switchTab(tab) {
    if (!TAB_LABELS[tab]) return;
    const changed = tab !== activeTab;
    const apply = () => {
      activeTab = tab;
      document.querySelectorAll('main section[id^="view-"]').forEach(sec => sec.classList.toggle('hidden', sec.id !== 'view-' + tab));
      if (changed) FX.replayClass($('view-' + tab), 'view');
      document.querySelectorAll('.nav-item[data-tab]').forEach(btn => btn.classList.toggle('active', btn.dataset.tab === tab));
      const mobileKey = ['dashboard', 'vocabulary', 'review', 'progress'].includes(tab) ? tab : 'more';
      document.querySelectorAll('.mobile-tab-btn[data-mobile-tab]').forEach(btn => btn.classList.toggle('active', btn.dataset.mobileTab === mobileKey));
      $('topbarViewLabel').textContent = TAB_LABELS[tab];
      closeOverlay('mobileMoreSheet');
      renderActiveView();
      if (changed) $('mainContent').scrollTo({ top: 0 });
    };
    apply();
    syncAllMorphPills();
  }

  function updateGlobalBadges() {
    const todayCount = state.activityLog[todayISO()] || 0;
    const goal = Math.max(1, Number(state.settings.dailyGoal) || 5);
    const pct = Math.min(100, Math.round((todayCount / goal) * 100));
    const streak = computeStreak();
    const mastered = state.words.filter(w => (w.mastery || 0) >= 3).length;
    const due = state.words.filter(isWordDue).length;

    FX.countTo($('navVocabCount'), state.words.length);
    const dueBadge = $('navDueCount');
    FX.countTo(dueBadge, due);
    dueBadge.classList.toggle('has-due', due > 0);
    $('headerStreakCount').textContent = streak + 'd';
    $('sidebarGoalText').textContent = `${todayCount} / ${goal}`;
    $('sidebarGoalBar').style.width = pct + '%';

    $('kpiTodayCount').textContent = `${todayCount} / ${goal}`;
    $('kpiTodayPct').textContent = pct + '%';
    $('kpiGoalHint').textContent = pct >= 100 ? 'Goal complete — great work' : todayCount === 0 ? "Let's get started" : `${goal - todayCount} more to go`;
    const ring = $('goalRing');
    if (ring) {
      ring.querySelector('.goal-ring-fill').setAttribute('stroke-dashoffset', String(97.4 * (1 - pct / 100)));
      ring.classList.toggle('is-done', pct >= 100);
    }
    $('kpiStreak').textContent = streak + 'd';
    $('kpiBestStreak').textContent = `best ${Math.max(streak, state.stats.bestStreak)}d`;
    FX.countTo($('kpiTotalWords'), state.words.length);
    $('kpiMasteredSub').textContent = `${mastered} mastered`;
    FX.countTo($('kpiDueCount'), due);
    $('mobTodayCount').textContent = `${todayCount} / ${goal}`;
    $('mobStreak').textContent = streak + 'd';
    FX.countTo($('mobDueCount'), due);

    const dictCount = Object.keys(OFFLINE_DICTIONARY).length;
    $('offlineDictCountBadge').textContent = `${dictCount} built-in entries + linguistic engine`;
    $('inspectorDictCount').textContent = `${dictCount} words`;

    $('sidebarRecentsList').innerHTML = state.words.slice(0, 8).map(w => `
      <button data-word-sheet="${h(w.word)}" class="w-full px-2.5 py-1.5 rounded-md text-left text-[12px] hover:bg-[var(--bg-hover)] transition-colors flex items-center justify-between gap-2" style="color:var(--text-secondary);">
        <span class="truncate">${w.starred ? '<span style="color:var(--warning)">★</span> ' : ''}${h(w.word)}</span>
        <span class="font-mono-code text-[10px] shrink-0" style="color:var(--text-muted);">${h((w.meanings[0] && w.meanings[0].pos || '').replace(/^(adj|adv).*/, '$1'))}</span>
      </button>`).join('');
  }

  function renderActiveView() {
    updateGlobalBadges();
    populateFilterDropdowns();
    renderCharts();
    if (activeTab === 'dashboard') renderDashboard();
    if (activeTab === 'vocabulary') renderVocabulary();
    if (activeTab === 'review') renderReview();
    if (activeTab === 'quiz') renderQuiz();
    if (activeTab === 'progress') renderProgress();
    if (activeTab === 'recap') renderRecap();
    if (activeTab === 'categories') renderCategories();
    if (activeTab === 'settings') renderSettings();
    hydrateIcons();
    syncAllMorphPills();
    applyFocusMode();
  }

  // Cards and quizzes take over the screen: nothing else competes for attention.
  function applyFocusMode() {
    const on = (activeTab === 'review' && !!currentReviewWord()) ||
      (activeTab === 'quiz' && !!quizSession && quizSession.index < quizSession.questions.length);
    document.body.classList.toggle('focus-mode', on);
  }

  function populateFilterDropdowns() {
    const poses = allPartsOfSpeech();
    const catOptions = `<option value="all">All categories</option>` + state.categories.map(c => `<option value="${h(c)}">${h(c)}</option>`).join('') + `<option value="Uncategorized">Uncategorized</option>`;
    const posOptions = `<option value="all">All parts of speech</option>` + poses.map(p => `<option value="${h(p)}">${h(p)}</option>`).join('');
    ['vocabCategoryFilter', 'reviewCategoryFilter', 'quizCategoryFilter'].forEach(id => {
      const el = $(id); const prev = el.value || 'all';
      if (el.dataset.sig !== catOptions) { el.innerHTML = catOptions; el.dataset.sig = catOptions; }
      el.value = Array.from(el.options).some(o => o.value === prev) ? prev : 'all';
    });
    ['vocabPosFilter', 'reviewPosFilter', 'quizPosFilter'].forEach(id => {
      const el = $(id); const prev = el.value || 'all';
      if (el.dataset.sig !== posOptions) { el.innerHTML = posOptions; el.dataset.sig = posOptions; }
      el.value = Array.from(el.options).some(o => o.value === prev) ? prev : 'all';
    });
  }

  // =========================================================================
  // 7. AUTOCOMPLETE (shared by composer & editor)
  // =========================================================================
  function createAutocomplete(input, list, { onPick, onExact, shouldSuggest }) {
    let items = [];
    let active = -1;
    let reqId = 0;
    let open = false;

    function setOpen(v) {
      open = v;
      list.classList.toggle('open', v);
      input.setAttribute('aria-expanded', String(v));
      if (!v) { active = -1; input.removeAttribute('aria-activedescendant'); }
    }
    function render(q) {
      const ql = q.toLowerCase();
      list.innerHTML = items.map((it, i) => {
        const w = it.word;
        const label = w.toLowerCase().startsWith(ql) ? `<mark>${h(w.slice(0, q.length))}</mark>${h(w.slice(q.length))}` : h(w);
        const kind = it.kind === 'library' ? '<span class="suggest-kind is-lib">in library</span>' : it.kind === 'offline' ? '<span class="suggest-kind">built-in</span>' : '';
        return `<button type="button" role="option" id="${list.id}-opt-${i}" data-i="${i}" class="suggest-item ${i === active ? 'active' : ''}" aria-selected="${i === active}" style="animation-delay:${i * 18}ms">${label}${kind}</button>`;
      }).join('') + `<div class="suggest-hint"><span>↑↓ move · Tab / ↵ pick</span><span>Esc close</span></div>`;
    }
    function highlight(i) {
      active = i;
      list.querySelectorAll('.suggest-item').forEach((el, j) => { el.classList.toggle('active', j === i); el.setAttribute('aria-selected', String(j === i)); });
      const el = list.querySelector(`[data-i="${i}"]`);
      if (el) { input.setAttribute('aria-activedescendant', el.id); el.scrollIntoView({ block: 'nearest' }); }
    }
    async function update() {
      const q = input.value.trim();
      if (!q || q.length > 40 || (shouldSuggest && !shouldSuggest(q))) { setOpen(false); return; }
      const id = ++reqId;
      const res = await API.suggest(q, { settings: state.settings, libraryWords: libraryWords(), limit: 8 });
      if (id !== reqId || input.value.trim() !== q || document.activeElement !== input || (shouldSuggest && !shouldSuggest(q))) return;
      const exact = res.some(r => r.word.toLowerCase() === q.toLowerCase());
      items = res.filter(r => r.word.toLowerCase() !== q.toLowerCase() || r.kind === 'library');
      active = -1;
      if (items.length) { render(q); setOpen(true); } else setOpen(false);
      if (exact && onExact) onExact(q);
    }
    let timer = null;
    const debounced = () => { clearTimeout(timer); timer = setTimeout(update, 110); };
    function pick(i) {
      const it = items[i];
      if (!it) return;
      input.value = it.word;
      setOpen(false);
      reqId++;
      onPick(it.word, it);
    }
    list.addEventListener('pointerdown', e => e.preventDefault());
    list.addEventListener('click', e => {
      const b = e.target.closest('.suggest-item');
      if (b) pick(Number(b.dataset.i));
    });
    input.addEventListener('blur', () => setTimeout(() => setOpen(false), 120));
    return {
      update: debounced,
      close: () => { clearTimeout(timer); reqId++; setOpen(false); },
      isOpen: () => open,
      handleKey(e) {
        if (!open || !items.length) return false;
        if (e.key === 'ArrowDown') { e.preventDefault(); highlight((active + 1) % items.length); return true; }
        if (e.key === 'ArrowUp') { e.preventDefault(); highlight(active <= 0 ? items.length - 1 : active - 1); return true; }
        if (e.key === 'Tab' && !e.shiftKey) { e.preventDefault(); pick(active >= 0 ? active : 0); return true; }
        if (e.key === 'Enter' && active >= 0) { e.preventDefault(); pick(active); return true; }
        if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); setOpen(false); return true; }
        return false;
      }
    };
  }

  function sourceChips(activeId, { compact = false, includeAuto = false, includeBlank = false } = {}) {
    const sm = compact ? ' source-chip--sm' : '';
    const chips = [];
    if (includeAuto) chips.push(['auto', 'Best match', 'wand-sparkles']);
    chips.push(['gemini', geminiReady() ? 'Gemini AI' : 'Gemini AI (add key)', 'sparkles']);
    chips.push(['dictionary', 'Dictionary', 'book-open']);
    chips.push(['wiktionary', 'Wiktionary', 'globe']);
    chips.push(['wordnet', 'WordNet', 'layers']);
    chips.push(['offline', 'Built-in', 'hard-drive']);
    return chips.map(([id, label, ic]) => `<button type="button" data-source="${id}" class="source-chip${sm} ${activeId === id ? 'active' : ''}">${icon(ic, 'w-3 h-3')}${h(label)}</button>`).join('') +
      `<a data-google class="source-chip${sm}" target="_blank" rel="noopener noreferrer">${icon('external-link', 'w-3 h-3')}Google</a>` +
      (includeBlank ? `<button type="button" data-source="blank" class="source-chip${sm}">${icon('pencil', 'w-3 h-3')}Write my own</button>` : '');
  }

  function didYouMeanHtml(list) {
    return `${icon('wand-sparkles', 'w-3.5 h-3.5')}<span>Did you mean</span>` +
      list.map((s, i) => `<button type="button" data-dym="${h(s)}">${h(s)}</button>${i < list.length - 1 ? '<span style="color:var(--text-muted)">·</span>' : ''}`).join('') + '<span>?</span>';
  }

  // =========================================================================
  // 8. INLINE COMPOSER
  // =========================================================================
  const inline = { result: null, selected: new Set(), category: 'General', firstRender: true, lookupSeq: 0 };
  let inlineAC = null;
  let autoLookupTimer = null;

  function setInlineAction() {
    const val = $('inlineWordInput').value.trim().toLowerCase();
    const ready = inline.result && !inline.result.notFound && inline.result.word.toLowerCase() === val;
    $('inlineActionLabel').textContent = ready ? (findWord(val) ? 'Update' : 'Save') : 'Look up';
  }

  function collapseInline() {
    $('inlineEnrichPanel').classList.remove('open');
    $('heroCaptureWrap').classList.remove('is-open');
    $('inlineStatusText').textContent = '';
    inline.result = null;
    inline.loading = false;
    inline.lookupSeq++;
    setInlineAction();
  }

  function resetInlineCapture() {
    $('inlineWordInput').value = '';
    $('inlineClearBtn').classList.add('hidden');
    inlineAC && inlineAC.close();
    clearTimeout(autoLookupTimer);
    collapseInline();
  }

  async function runInlineEnrich(rawWord, source = 'auto', extra = {}) {
    const word = rawWord.trim();
    if (word.length < 2) { collapseInline(); return; }
    clearTimeout(autoLookupTimer);
    inlineAC && inlineAC.close();
    const seq = ++inline.lookupSeq;
    inline.loading = true;
    const online = API.isOnline(state.settings);
    $('inlineEnrichPanel').classList.add('open');
    $('heroCaptureWrap').classList.add('is-open');
    $('inlineStatusText').textContent = online ? `Looking up "${word}"…` : `Offline lookup "${word}"…`;
    $('inlineSourceTag').textContent = source === 'auto' ? (online ? 'online' : 'offline') : API.SOURCES[source] || source;
    $('inlineResultBody').classList.add('hidden');
    $('inlineSkeleton').classList.remove('hidden');

    const result = await API.enrich(word, state.settings, {
      source, libraryWords: libraryWords(), autocorrect: extra.autocorrect,
      onStatus: msg => { if (seq === inline.lookupSeq && inline.loading) $('inlineStatusText').textContent = msg; },
      onUpgrade: ai => applyInlineUpgrade(seq, ai)
    });
    if (seq !== inline.lookupSeq) return;
    inline.loading = false;
    const typed = $('inlineWordInput').value.trim().toLowerCase();
    if (typed !== word.toLowerCase() && typed !== (result.word || '').toLowerCase()) return;

    if (result.correctedFrom) $('inlineWordInput').value = result.word;
    inline.result = result;
    inline.selected = new Set(result.meanings.length ? [0] : []);
    const existing = findWord(result.word);
    inline.category = existing ? existing.categories[0] : (state.categories.includes(result.category) ? result.category : (state.categories.includes('General') ? 'General' : state.categories[0] || 'General'));
    inline.firstRender = true;

    $('inlineSkeleton').classList.add('hidden');
    inline.touched = false;
    inline.aiReady = null;
    $('inlineStatusText').textContent = inlineStatus(result);
    $('inlineSourceTag').textContent = sourceLabel(result);
    renderInlineEnrichResult();
    $('inlineResultBody').classList.remove('hidden');
    setInlineAction();
  }

  function sourceLabel(r) {
    return r.ms && !r.fromCache && !r.notFound ? `${r.source} · ${(r.ms / 1000).toFixed(1)}s` : r.source;
  }
  function inlineStatus(r) {
    if (r.notFound) return r.aiPending ? 'Not in free dictionaries · ✨ asking Gemini…' : 'No definition found';
    return `Ready${r.fromCache ? ' · from cache' : ''}${r.aiPending ? ' · ✨ Gemini refining…' : ''} · ↵ to save`;
  }

  // Gemini answered after the dictionary result was already shown.
  function applyInlineUpgrade(seq, ai) {
    if (seq !== inline.lookupSeq || !inline.result) return;
    if (!ai) {
      inline.result.aiPending = false;
      $('inlineStatusText').textContent = inlineStatus(inline.result);
      renderInlineEnrichResult();
      return;
    }
    if (inline.touched && !inline.result.notFound) {
      // Don't yank the list away from someone mid-choice: offer it instead.
      inline.aiReady = ai;
      inline.result.aiPending = false;
      $('inlineStatusText').textContent = inlineStatus(inline.result);
      renderInlineEnrichResult();
      return;
    }
    useInlineResult(ai, true);
  }

  function useInlineResult(ai, animate) {
    if (ai.correctedFrom) $('inlineWordInput').value = ai.word;
    inline.result = ai;
    inline.aiReady = null;
    inline.touched = false;
    inline.selected = new Set(ai.meanings.length ? [0] : []);
    if (!findWord(ai.word) && state.categories.includes(ai.category)) inline.category = ai.category;
    inline.firstRender = true;
    $('inlineStatusText').textContent = `Ready · ✨ upgraded by Gemini · ↵ to save`;
    $('inlineSourceTag').textContent = sourceLabel(ai);
    renderInlineEnrichResult();
    if (animate) FX.replayClass($('inlineResultBody'), 'ai-upgraded');
    setInlineAction();
  }

  function renderInlineEnrichResult() {
    const res = inline.result;
    if (!res) return;
    const existing = findWord(res.word);
    $('inlineResWord').textContent = cap(res.word);
    $('inlineResSyllables').textContent = res.syllables || '';
    $('inlineResIpa').textContent = res.ipa || '';
    $('inlineInLibrary').classList.toggle('hidden', !existing);

    const dym = $('inlineDidYouMean');
    if (res.didYouMean && res.didYouMean.length) { dym.innerHTML = didYouMeanHtml(res.didYouMean); dym.classList.remove('hidden'); }
    else dym.classList.add('hidden');

    const notice = $('inlineNotice');
    const notes = [];
    if (res.correctedFrom) notes.push(`Showing results for <strong>${h(res.word)}</strong>. <button type="button" data-search-instead="${h(res.correctedFrom)}" class="underline decoration-dotted">Search instead for "${h(res.correctedFrom)}"</button>`);
    if (inline.aiReady) notes.push(`✨ Gemini's definitions are ready. <button type="button" data-use-ai class="underline decoration-dotted">Show them</button>`);
    if (res.notices && res.notices.length && (res.sourceId !== 'gemini' || res.notFound)) notes.push(...res.notices.filter(n => /Gemini|key|quota/i.test(n) || res.notFound).map(h));
    notice.innerHTML = notes.join('<br />');
    notice.classList.toggle('hidden', !notes.length);
    notice.classList.toggle('is-warn', notes.some(n => /quota|key|not available|too long|unavailable|rejected|denied/i.test(n)));
    if (res.correctedFrom && res.didYouMean && res.didYouMean.length) dym.innerHTML = didYouMeanHtml(res.didYouMean).replace('Did you mean', 'Or did you mean');

    const list = $('inlineMeaningsList');
    if (res.notFound || !res.meanings.length) {
      list.innerHTML = `
        <div class="elevated rounded-lg p-3 text-[12px] space-y-2" style="color:var(--text-secondary);">
          <p>No dictionary has a definition for "<strong style="color:var(--text-primary)">${h(res.word)}</strong>"${res.didYouMean && res.didYouMean.length ? ' — check the suggestions above' : ''}.</p>
          <div class="flex flex-wrap gap-1.5">
            <button type="button" data-inline-act="own" class="btn-primary h-7 px-2.5 rounded-lg text-[11px] font-medium inline-flex items-center gap-1">${icon('pencil', 'w-3 h-3')} Write my own definition</button>
            <a href="${googleDefineUrl(res.word)}" target="_blank" rel="noopener noreferrer" class="btn-ghost h-7 px-2.5 rounded-lg text-[11px] inline-flex items-center gap-1">${icon('external-link', 'w-3 h-3')} Search Google</a>
          </div>
        </div>`;
    } else {
      list.innerHTML = res.meanings.map((m, i) => {
        const on = inline.selected.has(i);
        return `
          <button type="button" data-imidx="${i}" class="meaning-pick ${inline.firstRender ? 'stagger-item' : ''} ${on ? 'is-checked' : ''} w-full text-left rounded-lg px-3 py-2 flex items-start gap-2.5"
            style="animation-delay:${i * 40}ms;background:${on ? 'var(--bg-elevated)' : 'transparent'};border:1px solid ${on ? 'var(--border-strong)' : 'var(--border)'};" aria-pressed="${on}">
            <span class="check-box mt-0.5">${icon('check')}</span>
            <span class="space-y-0.5 min-w-0 block">
              <span class="font-mono-code text-[10px] uppercase block" style="color:var(--text-muted);">${h(m.pos)}</span>
              <span class="text-[13px] leading-relaxed block" style="color:var(--text-primary);">${h(m.def)}</span>
              ${m.example ? `<span class="text-[12px] italic block" style="color:var(--text-secondary);">"${h(m.example)}"</span>` : ''}
            </span>
          </button>`;
      }).join('') + (res.meanings.length > 1 ? `<div class="text-[11px] px-1" style="color:var(--text-muted);">${inline.selected.size} of ${res.meanings.length} selected · tap to toggle · none selected opens the editor</div>` : '');
    }
    inline.firstRender = false;

    const syns = res.synonyms && res.synonyms.length ? ` · Synonyms: ${res.synonyms.slice(0, 4).join(', ')}` : '';
    const tipText = (res.tip || '') + syns;
    $('inlineTipRow').textContent = tipText;
    $('inlineTipRow').classList.toggle('hidden', !tipText);

    $('inlineSourceChips').innerHTML = sourceChips(res.sourceId, { compact: true });
    const g = $('inlineSourceChips').querySelector('[data-google]');
    if (g) g.href = googleDefineUrl(res.word);

    const cats = state.categories.slice(0, 6);
    if (!cats.includes(inline.category)) cats.push(inline.category);
    $('inlineCategoryPills').innerHTML = cats.map(c => {
      const on = c === inline.category;
      return `<button type="button" data-icat="${h(c)}" class="px-2 py-0.5 rounded-md text-[11px] transition-colors"
        style="background:${on ? 'var(--bg-hover)' : 'transparent'};color:${on ? 'var(--text-primary)' : 'var(--text-muted)'};border:1px solid ${on ? 'var(--border-strong)' : 'var(--border)'};">${h(c)}</button>`;
    }).join('');
  }

  function saveInlineWord() {
    const res = inline.result;
    if (!res) return;
    if (res.notFound || inline.selected.size === 0) {
      openEditor({ result: res, selected: inline.selected, category: inline.category });
      if (!res.notFound) showToast('No meaning selected — pick one or write your own.');
      return;
    }
    const meanings = res.meanings.filter((_, i) => inline.selected.has(i));
    const saved = upsertWord({
      word: res.word, syllables: res.syllables, ipa: res.ipa, synonyms: res.synonyms, antonyms: res.antonyms,
      tip: res.tip, etymology: res.etymology, audioUrl: res.audioUrl, meanings, categories: [inline.category]
    }, { mergeCategories: true });
    FX.replayClass(document.querySelector('.hero-capture'), 'saved-flash');
    FX.haptic(12);
    resetInlineCapture();
    renderActiveView();
    showToast(saved.isNew ? `Saved "${saved.word.word}"` : `Updated "${saved.word.word}"`, 'success', {
      label: 'Edit', run: () => openEditor({ word: saved.word })
    });
    $('inlineWordInput').focus();
  }

  /** Insert or update a word. Returns { word, isNew }. */
  function upsertWord(data, { id = null, mergeCategories = false, quiet = false } = {}) {
    const headword = cap(data.word);
    let target = id ? state.words.find(w => w.id === id) : null;
    if (!target) target = findWord(headword);
    const now = Date.now();
    if (target) {
      const cats = mergeCategories ? Array.from(new Set([...(target.categories || []), ...(data.categories || [])])) : (data.categories && data.categories.length ? data.categories : target.categories);
      Object.assign(target, {
        word: headword,
        syllables: data.syllables != null ? data.syllables : target.syllables,
        ipa: data.ipa != null ? data.ipa : target.ipa,
        meanings: data.meanings != null ? data.meanings : target.meanings,
        synonyms: data.synonyms != null ? data.synonyms : target.synonyms,
        antonyms: data.antonyms != null ? data.antonyms : target.antonyms,
        tip: data.tip != null ? data.tip : target.tip,
        notes: data.notes != null ? data.notes : target.notes,
        etymology: data.etymology != null ? data.etymology : target.etymology,
        starred: data.starred != null ? data.starred : target.starred,
        audioUrl: data.audioUrl || target.audioUrl,
        categories: cats.filter(c => c !== 'Uncategorized' || cats.length === 1),
        updatedAt: now
      });
      delete state.deletedKeys[headword.toLowerCase()];
      attachFoundSentence(target);
      saveState();
      return { word: target, isNew: false };
    }
    const w = normalizeWord({ ...data, word: headword, addedDate: todayISO(), updatedAt: now });
    state.words.unshift(w);
    delete state.deletedKeys[headword.toLowerCase()];
    attachFoundSentence(w);
    recordActivity(1, { quiet });
    return { word: w, isNew: true };
  }

  function addSentence(word, text, src = 'mine') {
    const t = String(text || '').trim().slice(0, 400);
    if (!word || !t) return;
    word.sentences = [{ t, src, d: todayISO() }, ...(word.sentences || []).filter(x => x.t !== t)].slice(0, 20);
    word.updatedAt = Date.now();
    saveState();
  }
  /** Words shared from another app or the extension bring their sentence along. */
  function attachFoundSentence(word) {
    const found = window.LexiconExtras && window.LexiconExtras.takeContext(word.word);
    if (found) addSentence(word, found, 'found');
  }

  function addPackWord(entry, { quiet = false } = {}) {
    const known = findWord(entry.word);
    if (known) return known;
    const { word } = upsertWord({
      word: entry.word, meanings: [{ pos: entry.pos, def: entry.def, example: entry.example }],
      synonyms: (entry.synonyms || []).slice(), tip: entry.tip || '',
      categories: [state.categories.includes(entry.category) ? entry.category : 'General']
    }, { quiet });
    // Pronunciation is a nicety: fetch it in the background when online.
    if (API.isOnline(state.settings)) {
      API.enrich(entry.word, state.settings, { source: 'dictionary', autocorrect: false }).then(r => {
        const w = findWord(entry.word);
        if (!w || r.notFound || r.word.toLowerCase() !== entry.word.toLowerCase()) return;
        if (!w.ipa) w.ipa = r.ipa || '';
        if (!w.audioUrl) w.audioUrl = r.audioUrl || '';
        saveState();
      }).catch(() => {});
    }
    return word;
  }

  // =========================================================================
  // 9. WORD EDITOR (full manual control)
  // =========================================================================
  let draft = null;
  let editorAC = null;
  let editorSeq = 0;
  let editorBusy = false;

  function emptyDraft(word = '') {
    return { id: null, word, syllables: '', ipa: '', audioUrl: '', synonyms: [], antonyms: [], tip: '', notes: '', etymology: '', categories: ['General'], starred: false, meanings: [], lookedUp: '', sourceId: null };
  }

  function openEditor(opts = {}) {
    editorSeq++;
    const input = $('quickWordInput');
    $('editorDidYouMean').classList.add('hidden');
    $('editorNotice').classList.add('hidden');
    $('enrichStatusStrip').classList.add('hidden');

    if (opts.word) {
      const w = opts.word;
      draft = {
        ...emptyDraft(w.word), id: w.id, syllables: w.syllables || '', ipa: w.ipa || '', audioUrl: w.audioUrl || '',
        synonyms: (w.synonyms || []).slice(), antonyms: (w.antonyms || []).slice(), tip: w.tip || '', notes: w.notes || '',
        etymology: w.etymology || '', categories: (w.categories || ['General']).slice(), starred: !!w.starred,
        meanings: (w.meanings || []).map(m => ({ ...m, on: true, origin: 'Saved' })), lookedUp: w.word.toLowerCase()
      };
    } else if (opts.result) {
      const r = opts.result;
      draft = draftFromResult(r, opts.selected);
      draft.categories = [opts.category || r.category || 'General'];
      const existing = findWord(r.word);
      if (existing) mergeExistingIntoDraft(existing);
      if (r.notFound) draft.meanings.push({ pos: 'noun', def: '', example: '', on: true, origin: 'Yours' });
    } else {
      draft = emptyDraft(opts.text || '');
    }

    input.value = draft.word;
    openOverlay('quickAddModal');
    renderEditor();
    setTimeout(() => {
      if (opts.result && opts.result.notFound) {
        const t = document.querySelector('#resMeaningsList textarea[data-field="def"]');
        if (t) { t.focus(); return; }
      }
      input.focus();
      if (!opts.word && !opts.result) input.select();
    }, 60);

    const tryWords = ['alacrity', 'equanimity', 'ineffable', 'recieve', 'sagacious'];
    $('quickTryChips').innerHTML = tryWords.map(tw => `<button type="button" data-try="${tw}" class="code-chip">${tw}</button>`).join('');
  }

  function draftFromResult(r, selected) {
    const d = emptyDraft(r.word);
    Object.assign(d, {
      syllables: r.syllables || '', ipa: r.ipa || '', audioUrl: r.audioUrl || '',
      synonyms: (r.synonyms || []).slice(), antonyms: (r.antonyms || []).slice(), tip: r.tip || '', etymology: r.etymology || '',
      categories: [state.categories.includes(r.category) ? r.category : 'General'],
      meanings: (r.meanings || []).map((m, i) => ({ ...m, on: selected ? selected.has(i) : i === 0, origin: r.source })),
      lookedUp: r.word.toLowerCase(), sourceId: r.sourceId
    });
    return d;
  }

  function mergeExistingIntoDraft(existing) {
    draft.id = existing.id;
    draft.notes = existing.notes || draft.notes;
    draft.starred = !!existing.starred;
    draft.categories = Array.from(new Set([...(existing.categories || []), ...draft.categories]));
    // The user's saved meanings come first (kept); freshly fetched ones are offered unticked
    const saved = (existing.meanings || []).map(m => ({ ...m, on: true, origin: 'Saved' }));
    const savedDefs = new Set(saved.map(m => m.def.trim().toLowerCase()));
    const fetched = draft.meanings.filter(m => !savedDefs.has(m.def.trim().toLowerCase()))
      .map(m => (saved.length && m.origin !== 'Yours' ? { ...m, on: false } : m));
    draft.meanings = [...saved, ...fetched];
  }

  function closeEditor() {
    closeOverlay('quickAddModal');
    editorAC && editorAC.close();
    draft = null;
  }

  function readEditorFieldsIntoDraft() {
    if (!draft) return;
    draft.syllables = $('manualSyllables').value.trim();
    draft.ipa = $('manualIpa').value.trim();
    draft.synonyms = splitList($('editorSynonyms').value);
    draft.antonyms = splitList($('editorAntonyms').value);
    draft.tip = $('editorTip').value.trim();
    draft.notes = $('editorNotes').value.trim();
  }

  function renderEditor() {
    if (!draft) return;
    const has = !!(draft.word || draft.meanings.length || draft.id);
    $('quickEmptyHint').classList.toggle('hidden', has);
    $('quickResultWrap').classList.toggle('hidden', !has);
    $('saveQuickBtnLabel').textContent = draft.id ? 'Update Word' : 'Save Word';
    $('deleteFromEditorBtn').classList.toggle('hidden', !draft.id);
    $('saveQuickWordBtn').disabled = !$('quickWordInput').value.trim();
    if (!has) { hydrateIcons($('quickAddModal')); return; }

    const existing = !draft.id && findWord($('quickWordInput').value);
    const note = $('editorExistingNote');
    note.textContent = existing ? `"${existing.word}" is already in your library — saving will update it (your progress is kept).` : '';
    note.classList.toggle('hidden', !existing);

    $('manualSyllables').value = draft.syllables;
    $('manualIpa').value = draft.ipa;
    $('editorSynonyms').value = draft.synonyms.join(', ');
    $('editorAntonyms').value = draft.antonyms.join(', ');
    $('editorTip').value = draft.tip;
    $('editorNotes').value = draft.notes;
    const star = $('editorStarBtn');
    star.setAttribute('aria-pressed', String(draft.starred));

    $('editorSourceChips').innerHTML = sourceChips(draft.sourceId, { includeAuto: true, includeBlank: true });
    const g = $('editorSourceChips').querySelector('[data-google]');
    if (g) g.href = googleDefineUrl($('quickWordInput').value.trim() || draft.word || '');

    document.querySelectorAll('#quickAddModal [data-ai="mnemonic"]').forEach(b => { b.classList.toggle('hidden', !geminiReady()); b.classList.toggle('inline-flex', geminiReady()); });
    renderEditorMeanings();
    renderEditorCategories();
    hydrateIcons($('quickAddModal'));
  }

  function renderEditorMeanings() {
    const list = $('resMeaningsList');
    const ai = geminiReady();
    const onCount = draft.meanings.filter(m => m.on).length;
    $('editorMeaningCount').textContent = draft.meanings.length ? `· ${onCount} of ${draft.meanings.length} kept` : '';
    if (!draft.meanings.length) {
      list.innerHTML = `<div class="elevated rounded-xl p-4 text-center text-xs space-y-2" style="color:var(--text-muted);">
        <p>No meanings yet. Fetch them from a source above, or write your own.</p>
        <button type="button" data-act="add" class="btn-ghost h-7 px-2.5 rounded-lg text-[11px] inline-flex items-center gap-1">${icon('plus', 'w-3 h-3')} Add a meaning</button>
      </div>`;
      return;
    }
    list.innerHTML = draft.meanings.map((m, i) => `
      <div class="meaning-card ${m.on ? 'is-checked' : ''}" data-idx="${i}">
        <div class="flex items-center gap-2 mb-1">
          <button type="button" data-act="toggle" class="p-0.5" aria-pressed="${m.on}" title="${m.on ? 'Keep this meaning (click to drop)' : 'Click to keep this meaning'}"><span class="check-box">${icon('check')}</span></button>
          <div class="meaning-fields flex items-center gap-2 min-w-0 flex-1">
            <input data-field="pos" list="posOptions" class="meaning-pos" value="${h(m.pos)}" aria-label="Part of speech" placeholder="part of speech" />
            <span class="origin-tag truncate">${h(m.origin || '')}</span>
          </div>
          <div class="flex items-center gap-0.5 shrink-0">
            ${ai ? `<button type="button" data-act="ai-simplify" class="ai-btn text-[11px] items-center gap-1" title="Rewrite in simpler words">${icon('sparkles', 'w-3 h-3')}<span class="hidden sm:inline">Simpler</span></button>
            <button type="button" data-act="ai-example" class="ai-btn text-[11px] items-center gap-1" title="Write a new example">${icon('sparkles', 'w-3 h-3')}<span class="hidden sm:inline">Example</span></button>` : ''}
            ${i > 0 ? `<button type="button" data-act="up" class="icon-btn" title="Move up" aria-label="Move up">${icon('arrow-up', 'w-3.5 h-3.5')}</button>` : ''}
            <button type="button" data-act="remove" class="icon-btn is-danger" title="Remove" aria-label="Remove meaning">${icon('trash-2', 'w-3.5 h-3.5')}</button>
          </div>
        </div>
        <div class="meaning-fields space-y-0.5 pl-6">
          <textarea data-field="def" rows="1" placeholder="Write the definition in your own words…" aria-label="Definition">${h(m.def)}</textarea>
          <textarea data-field="example" rows="1" class="meaning-example" placeholder="Example sentence (optional)" aria-label="Example">${h(m.example)}</textarea>
        </div>
      </div>`).join('');
    list.querySelectorAll('textarea').forEach(autoGrow);
  }

  function autoGrow(t) { t.style.height = 'auto'; t.style.height = Math.min(t.scrollHeight + 2, 220) + 'px'; }

  function renderEditorCategories() {
    const cats = Array.from(new Set([...state.categories, ...draft.categories]));
    $('resCategoryPills').innerHTML = cats.map(c => {
      const on = draft.categories.includes(c);
      return `<button type="button" data-cat-pick="${h(c)}" class="px-2.5 py-0.5 rounded-md text-[11px] transition-colors" aria-pressed="${on}"
        style="background:${on ? 'var(--btn-bg)' : 'var(--bg-elevated)'};color:${on ? 'var(--btn-text)' : 'var(--text-secondary)'};border:1px solid ${on ? 'var(--btn-bg)' : 'var(--border)'};">${h(c)}</button>`;
    }).join('') + `<input id="editorNewCategory" type="text" placeholder="+ new category" class="input-field h-[22px] px-2 rounded-md text-[11px] w-28" aria-label="New category" />`;
  }

  function applyEditorUpgrade(seq, ai) {
    if (seq !== editorSeq || !draft) return;
    if (!ai) { $('enrichStatusText').textContent = $('enrichStatusText').textContent.replace(' · ✨ Gemini refining…', ''); return; }
    if (draft.lookedUp && draft.lookedUp !== ai.word.toLowerCase() && !ai.correctedFrom) return;
    readEditorFieldsIntoDraft();
    const defs = new Set(draft.meanings.map(m => m.def.trim().toLowerCase()));
    if (ai.meanings.length) draft.meanings = draft.meanings.filter(m => !(m.origin === 'Yours' && !m.def.trim()));
    const mine = m => m.origin === 'Yours' || m.origin === 'Saved';
    const anyOn = draft.meanings.some(m => m.on && mine(m));
    const fresh = ai.meanings.filter(m => !defs.has(m.def.trim().toLowerCase()));
    // Nothing written or saved by the user is ticked: lead with Gemini's wording.
    if (!anyOn) draft.meanings.forEach(m => { if (!mine(m)) m.on = false; });
    draft.meanings = [...fresh.map((m, i) => ({ ...m, on: !anyOn && i === 0, origin: ai.source })), ...draft.meanings];
    draft.syllables = draft.syllables || ai.syllables;
    draft.ipa = draft.ipa || ai.ipa;
    draft.synonyms = Array.from(new Set([...(ai.synonyms || []), ...draft.synonyms])).slice(0, 8);
    draft.antonyms = Array.from(new Set([...(ai.antonyms || []), ...draft.antonyms])).slice(0, 6);
    if (!draft.tip) draft.tip = ai.tip;
    draft.sourceId = 'gemini';
    renderEditor();
    $('enrichStatusText').textContent = `✨ Gemini added ${fresh.length} meaning${fresh.length === 1 ? '' : 's'} · ${(ai.ms / 1000).toFixed(1)}s`;
    FX.replayClass($('resMeaningsList'), 'ai-upgraded');
  }

  async function editorLookup(source = 'auto', extra = {}) {
    const input = $('quickWordInput');
    const word = input.value.trim();
    if (word.length < 2) return;
    editorAC && editorAC.close();
    readEditorFieldsIntoDraft();
    const seq = ++editorSeq;
    editorBusy = true;
    const strip = $('enrichStatusStrip');
    strip.classList.remove('hidden');
    $('enrichStatusText').textContent = `Looking up "${word}"…`;
    $('enrichSourceBadge').textContent = source === 'auto' ? 'best match' : (API.SOURCES[source] || source);
    const chip = document.querySelector(`#editorSourceChips [data-source="${source}"]`);
    if (chip) chip.classList.add('is-loading');

    const r = await API.enrich(word, state.settings, {
      source, libraryWords: libraryWords(), autocorrect: source === 'auto' ? extra.autocorrect : false,
      onStatus: msg => { if (seq === editorSeq && editorBusy) $('enrichStatusText').textContent = msg; },
      onUpgrade: ai => applyEditorUpgrade(seq, ai)
    });
    if (seq !== editorSeq || !draft) return;
    editorBusy = false;

    const sameWord = draft.lookedUp && (draft.lookedUp === r.word.toLowerCase() || draft.lookedUp === word.toLowerCase());
    if (!sameWord && !draft.id) {
      // New headword: start a fresh draft but keep the user's own notes/categories/star
      const keep = { notes: draft.notes, categories: draft.categories, starred: draft.starred };
      const ownMeanings = draft.meanings.filter(m => m.origin === 'Yours' && m.def.trim());
      draft = draftFromResult(r, null);
      if (keep.notes) draft.notes = keep.notes;
      if (keep.categories.some(c => c !== 'General')) draft.categories = keep.categories;
      draft.starred = keep.starred;
      draft.meanings = [...ownMeanings, ...draft.meanings];
      const existing = findWord(r.word);
      if (existing) mergeExistingIntoDraft(existing);
    } else {
      // Same word (switching source): append new candidate meanings, keep the user's edits
      const defs = new Set(draft.meanings.map(m => m.def.trim().toLowerCase()));
      const anyOn = draft.meanings.some(m => m.on);
      const fresh = r.meanings.filter(m => !defs.has(m.def.trim().toLowerCase()));
      fresh.forEach((m, i) => draft.meanings.push({ ...m, on: !anyOn && i === 0, origin: r.source }));
      if (!draft.syllables) draft.syllables = r.syllables;
      if (!draft.ipa || r.sourceId === 'gemini') draft.ipa = draft.ipa || r.ipa;
      draft.synonyms = Array.from(new Set([...draft.synonyms, ...(r.synonyms || [])])).slice(0, 8);
      draft.antonyms = Array.from(new Set([...draft.antonyms, ...(r.antonyms || [])])).slice(0, 6);
      if (!draft.tip) draft.tip = r.tip;
      if (!draft.audioUrl) draft.audioUrl = r.audioUrl;
      if (!fresh.length && !r.notFound) showToast(`${API.SOURCES[r.sourceId] || r.source} had no new meanings.`);
    }
    if (r.correctedFrom) input.value = r.word;
    draft.word = input.value.trim();
    draft.lookedUp = r.word.toLowerCase();
    draft.sourceId = r.notFound ? draft.sourceId : r.sourceId;

    $('enrichStatusText').textContent = (r.notFound ? `No definition found for "${word}"` : `Loaded from ${r.source}${r.fromCache ? ' · cached' : (r.ms ? ` · ${(r.ms / 1000).toFixed(1)}s` : '')}`) + (r.aiPending ? ' · ✨ Gemini refining…' : '');
    $('enrichSourceBadge').textContent = r.notFound ? 'write your own ↓' : `${r.meanings.length} meaning${r.meanings.length === 1 ? '' : 's'}`;

    const dym = $('editorDidYouMean');
    if (r.didYouMean && r.didYouMean.length) { dym.innerHTML = didYouMeanHtml(r.didYouMean); dym.classList.remove('hidden'); }
    else dym.classList.add('hidden');
    const notice = $('editorNotice');
    const lines = [];
    if (r.correctedFrom) lines.push(`Showing results for <strong>${h(r.word)}</strong>. <button type="button" data-search-instead="${h(r.correctedFrom)}" class="underline decoration-dotted">Search instead for "${h(r.correctedFrom)}"</button>`);
    (r.notices || []).forEach(n => { if (/Gemini|key|quota|restricted/i.test(n) || r.notFound) lines.push(h(n)); });
    notice.innerHTML = lines.join('<br />');
    notice.classList.toggle('hidden', !lines.length);
    notice.classList.toggle('is-warn', lines.some(l => /Gemini|quota|key/i.test(l)));
    if (r.notFound && !draft.meanings.length) draft.meanings.push({ pos: 'noun', def: '', example: '', on: true, origin: 'Yours' });
    renderEditor();
  }

  async function runAiAssist(kind, idx, btn) {
    if (!geminiReady()) { showToast('Add a Gemini API key in Settings first.', 'error'); return; }
    readEditorFieldsIntoDraft();
    const m = idx != null ? draft.meanings[idx] : null;
    const word = $('quickWordInput').value.trim() || draft.word;
    btn && btn.classList.add('is-loading');
    try {
      const text = await API.aiAssist(kind, { word, def: m ? m.def : (draft.meanings.find(x => x.on) || {}).def, pos: m ? m.pos : '' }, state.settings);
      if (!draft) return;
      if (kind === 'mnemonic') { draft.tip = text; $('editorTip').value = text; FX.replayClass($('editorTip'), 'correct-pulse'); return; }
      if (kind === 'example') m.example = text;
      if (kind === 'simplify') m.def = text;
      m.on = true;
      renderEditorMeanings();
      hydrateIcons($('resMeaningsList'));
      const card = document.querySelector(`#resMeaningsList [data-idx="${idx}"]`);
      FX.replayClass(card, 'correct-pulse');
    } catch (e) {
      showToast(e.message || 'Gemini request failed.', 'error');
    } finally {
      btn && btn.classList.remove('is-loading');
    }
  }

  function saveEditor() {
    if (!draft) return;
    readEditorFieldsIntoDraft();
    const headword = $('quickWordInput').value.trim();
    if (!headword) { showToast('Type the word first.', 'error'); $('quickWordInput').focus(); return; }
    const meanings = draft.meanings.filter(m => m.on && (m.def.trim() || m.example.trim()))
      .map(m => ({ pos: (m.pos || 'noun').trim().toLowerCase(), def: m.def.trim(), example: m.example.trim() }));
    const res = upsertWord({
      word: headword, syllables: draft.syllables || syllabifyWord(headword), ipa: draft.ipa,
      meanings, synonyms: draft.synonyms, antonyms: draft.antonyms, tip: draft.tip, notes: draft.notes,
      etymology: draft.etymology, categories: draft.categories.length ? draft.categories : ['General'],
      starred: draft.starred, audioUrl: draft.audioUrl
    }, { id: draft.id });
    closeEditor();
    if ($('inlineWordInput').value.trim().toLowerCase() === headword.toLowerCase()) resetInlineCapture();
    renderActiveView();
    showToast(`${res.isNew ? 'Saved' : 'Updated'} "${res.word.word}"${meanings.length ? '' : ' (no meaning yet)'}`, 'success');
  }

  // =========================================================================
  // 10. DASHBOARD, CHARTS, HEATMAP & WORD OF THE DAY
  // =========================================================================
  let wotdOffset = 0;

  function renderDashboard() {
    $('dashboardDateTag').textContent = new Date().toLocaleDateString(undefined, { weekday: 'long', month: 'short', day: 'numeric' }).toUpperCase();
    renderSessionCard();
    renderRecentWords();
    renderWordOfTheDay();
  }

  function weekDots(size = '') {
    const names = ['M', 'T', 'W', 'T', 'F', 'S', 'S'];
    return `<div class="week-dots ${size}" role="img" aria-label="${plural(SRS.week(state.activityLog, todayISO()).filter(d => d.active).length, 'active day')} this week">${SRS.week(state.activityLog, todayISO()).map((d, i) =>
      `<span class="wd ${d.active ? 'is-on' : ''} ${d.rest ? 'is-rest' : ''} ${d.today ? 'is-today' : ''} ${d.future ? 'is-future' : ''}" title="${d.rest ? 'Rest day' : plural(d.count, 'activity', 'activities')}"><i>${d.active ? icon('check') : ''}</i>${names[i]}</span>`).join('')}</div>`;
  }

  function renderSessionCard() {
    const card = $('sessionCard');
    if (!card || !window.LexiconSession) return;
    const today = todayISO();
    const done = state.lastSession && state.lastSession.date === today;
    const plan = window.LexiconSession.plan({ more: !!done });
    const week = SRS.week(state.activityLog, today);
    const active = week.filter(d => d.active).length;
    const goal = Math.min(7, Math.max(1, Number(state.settings.weeklyGoal) || 5));
    const streak = SRS.streak(state.activityLog, today);
    const tomorrow = SRS.forecast(state.words, today, 2)[1].count;
    const restNote = streak.count && !streak.activeToday && streak.rests.length && SRS.daysBetween(streak.rests[0], today) === 1
      ? 'Yesterday counted as your rest day.' : '';
    const parts = [plan.due ? `${plan.due} to refresh` : '', plan.fresh ? `${plan.fresh} new` : ''].filter(Boolean).join(' · ');
    let title, sub, cta, primary = true;
    if (done) {
      title = 'Done for today';
      sub = tomorrow ? `${plural(tomorrow, 'word')} will be ready tomorrow.` : 'Nothing is waiting for you.';
      cta = plan.total ? 'A few more' : ''; primary = false;
    } else if (plan.total) {
      title = `Today's ${plural(plan.minutes, 'minute')}`;
      sub = parts; cta = 'Start today';
    } else if (state.words.length) {
      title = 'All caught up';
      sub = tomorrow ? `${plural(tomorrow, 'word')} due tomorrow. Add a word below, or pick a word pack.` : 'Add a word below, or pick a word pack for new ones.';
      cta = '';
    } else {
      title = 'Start with a few good words';
      sub = 'Pick a word pack, or type any word below.'; cta = '';
    }
    card.classList.toggle('is-done', !!done);
    card.innerHTML = `
      <div class="flex items-start justify-between gap-4">
        <div class="min-w-0 space-y-1">
          <h1 class="session-title">${done ? `<span class="done-tick">${icon('check', 'w-4 h-4')}</span>` : ''}${h(title)}</h1>
          <p class="text-[13px]" style="color:var(--text-secondary);">${h(sub)}</p>
        </div>
      </div>
      <div class="flex flex-wrap items-center justify-between gap-x-5 gap-y-4">
        <div class="space-y-1.5">
          ${weekDots()}
          <p class="text-[11px]" style="color:var(--text-muted);">${active >= goal ? `Weekly goal met · ${active} of ${goal} days` : `${active} of ${goal} days this week`}${restNote ? ` · ${restNote}` : ''}</p>
        </div>
        ${cta ? `<button data-today="${done ? 'more' : 'start'}" class="${primary ? 'btn-primary session-cta' : 'btn-ghost'} h-11 px-6 rounded-full text-sm font-medium inline-flex items-center justify-center gap-2">${h(cta)}${primary ? icon('arrow-right', 'w-4 h-4') : ''}</button>`
          : (!plan.total && !done ? `<button data-today="packs" class="btn-primary h-11 px-6 rounded-full text-sm font-medium">Choose a word pack</button>` : '')}
      </div>`;
    hydrateIcons(card);
  }

  // =========================================================================
  // 10b. PROGRESS
  // =========================================================================
  function renderProgress() {
    const today = todayISO();
    const week = SRS.week(state.activityLog, today);
    const active = week.filter(d => d.active).length;
    const goal = Math.min(7, Math.max(1, Number(state.settings.weeklyGoal) || 5));
    const s = SRS.streak(state.activityLog, today);
    $('progressWeek').innerHTML = `
      <div class="flex items-center justify-between gap-3">
        <h2 class="text-sm font-medium">This week</h2>
        <span class="text-[11px]" style="color:var(--text-muted);">${active} of ${goal} days</span>
      </div>
      ${weekDots('is-large')}
      <p class="text-[12px] leading-relaxed" style="color:var(--text-secondary);">${s.count ? `${plural(s.count, 'active day')} in your streak.` : 'Your streak starts with your next word or review.'} One missed day a week counts as rest and never breaks it.</p>`;

    const levels = [0, 0, 0, 0];
    state.words.forEach(w => { levels[SRS.level(w)]++; });
    const total = state.words.length;
    const colors = ['var(--border-strong)', 'color-mix(in srgb, var(--accent) 45%, var(--bg-hover))', 'var(--accent)', 'var(--success)'];
    const names = ['New', 'Learning', 'Familiar', 'Mastered'];
    const hints = ['not practiced yet', 'under a week', 'one to three weeks', 'three weeks or more'];
    $('progressMemory').innerHTML = `
      <h2 class="text-sm font-medium">How well words are sticking</h2>
      ${total ? `<div class="memory-stack" role="img" aria-label="${names.map((n, i) => `${levels[i]} ${n}`).join(', ')}">${levels.map((n, i) => n ? `<span style="flex:${n};background:${colors[i]}"></span>` : '').join('')}</div>` : ''}
      <dl class="grid grid-cols-2 sm:grid-cols-4 gap-3">${names.map((n, i) => `
        <div><dt class="text-[11px] flex items-center gap-1.5" style="color:var(--text-secondary);"><i class="legend-dot" style="background:${colors[i]}"></i>${n}</dt>
        <dd class="font-mono-code text-lg font-semibold mt-0.5">${levels[i]}</dd><dd class="text-[10px]" style="color:var(--text-muted);">${hints[i]}</dd></div>`).join('')}</dl>`;

    const fc = SRS.forecast(state.words, today, 7);
    const max = Math.max(1, ...fc.map(d => d.count));
    $('progressForecast').innerHTML = `
      <h2 class="text-sm font-medium">Coming up</h2>
      <div class="forecast" role="img" aria-label="${h(fc.map((d, i) => `${i === 0 ? 'today' : d.iso}: ${d.count}`).join(', '))}">${fc.map((d, i) => `
        <div class="fc-col"><b>${d.count || ''}</b><span style="height:${d.count ? Math.max(6, Math.round(d.count / max * 72)) : 2}px" class="${i === 0 ? 'is-today' : ''}"></span>
        <i>${i === 0 ? 'Today' : new Date(d.iso + 'T12:00:00').toLocaleDateString(undefined, { weekday: 'short' })}</i></div>`).join('')}</div>
      <p class="text-[11px]" style="color:var(--text-muted);">Reviews already scheduled. Refreshing a word pushes its next review further away.</p>`;

    const fading = state.words.filter(w => !SRS.isNew(w)).sort((a, b) => SRS.recall(a, today) - SRS.recall(b, today)).filter(w => SRS.recall(w, today) < 0.95).slice(0, 5);
    $('progressFading').classList.toggle('hidden', !fading.length);
    $('progressFading').innerHTML = `<h2 class="text-sm font-medium">Fading first</h2><div class="space-y-0.5">${fading.map(w => `
      <button data-word-sheet="${h(w.word)}" class="fading-row"><span class="truncate">${h(w.word)}</span>${strengthMeter(w)}<span class="font-mono-code text-[11px] w-20 text-right" style="color:var(--text-muted);">${Math.round(SRS.recall(w, today) * 100)}% recall</span></button>`).join('')}</div>`;
    hydrateIcons($('view-progress'));
  }

  function strengthMeter(w) {
    const v = SRS.strength(w, todayISO());
    const label = SRS.isNew(w) ? 'Not practiced yet' : `Memory strength ${v}%`;
    return `<span class="strength-meter" title="${label}" role="img" aria-label="${label}"><i style="width:${v}%" class="${v < 67 ? 'is-low' : ''}"></i></span>`;
  }

  function renderRecentWords() {
    const list = $('recentWordsList');
    const recent = state.words.slice(0, 4);
    if (!recent.length) {
      list.innerHTML = `<div class="p-6 text-center text-xs" style="color:var(--text-muted);">No words yet — type a word above and press Enter.</div>`;
      return;
    }
    list.innerHTML = recent.map((w, idx) => {
      const m0 = w.meanings[0] || { def: '' };
      const meta = masteryMeta(w.mastery);
      return `
        <div class="stagger-item px-4 py-3 flex items-center justify-between gap-4 hover:bg-[var(--bg-elevated)] transition-colors cursor-pointer" data-word-sheet="${h(w.word)}" style="animation-delay:${idx * 35}ms;">
          <div class="min-w-0 flex-1">
            <div class="flex items-center gap-2 flex-wrap">
              <span class="font-medium text-[14px]">${h(w.word)}</span>
              <span class="code-chip">${h(w.syllables || syllabifyWord(w.word))}</span>
              <span class="font-mono-code text-[10px]" style="color:${meta.color};">${meta.label}</span>
              ${w.starred ? `<span style="color:var(--warning)" class="text-[11px]">★</span>` : ''}
            </div>
            <p class="text-[13px] truncate mt-1" style="color:var(--text-secondary);">${h(m0.def || w.notes || 'No meaning yet — click to add one.')}</p>
          </div>
          <button data-speak="${h(w.word)}" class="p-1.5 rounded-lg hover:bg-[var(--bg-hover)] shrink-0" style="color:var(--text-secondary);" title="Listen" aria-label="Listen to ${h(w.word)}">
            ${icon('volume-2', 'w-4 h-4')}
          </button>
        </div>`;
    }).join('');
  }

  function renderWordOfTheDay() {
    const card = $('wotdCard');
    const keys = Object.keys(OFFLINE_DICTIONARY);
    const pool = keys.filter(k => !findWord(k));
    const source = pool.length ? pool : keys;
    if (!source.length) { card.classList.add('hidden'); return; }
    const d = new Date();
    const seed = d.getFullYear() * 372 + d.getMonth() * 31 + d.getDate();
    const key = source[(seed + wotdOffset) % source.length];
    const e = OFFLINE_DICTIONARY[key];
    const inLib = !!findWord(key);
    card.classList.remove('hidden');
    card.innerHTML = `
      <div class="flex items-center justify-between gap-2 relative z-[1]">
        <span class="text-[11px] font-medium uppercase tracking-wider flex items-center gap-1.5" style="color:var(--text-muted);">${icon('sparkles', 'w-3 h-3 ai-glyph')} Word of the day</span>
        <button data-wotd="next" class="icon-btn" title="Show another" aria-label="Show another word">${icon('shuffle', 'w-3.5 h-3.5')}</button>
      </div>
      <div class="relative z-[1] space-y-1.5 pop-in">
        <div class="flex items-center gap-2 flex-wrap">
          <span class="text-lg font-semibold tracking-tight">${h(cap(key))}</span>
          <span class="code-chip">${h(e.syllables)}</span>
          <span class="font-mono-code text-[11px]" style="color:var(--text-muted);">${h(e.ipa)}</span>
        </div>
        <p class="text-[13px] leading-relaxed" style="color:var(--text-secondary);"><span class="font-mono-code text-[10px] uppercase" style="color:var(--text-muted);">${h(e.meanings[0].pos)}</span> ${h(e.meanings[0].def)}</p>
        <div class="flex items-center gap-1.5 pt-1">
          <button data-wotd="listen" data-word="${h(key)}" class="btn-ghost h-7 px-2.5 rounded-lg text-[11px] inline-flex items-center gap-1">${icon('volume-2', 'w-3 h-3')} Listen</button>
          ${inLib ? `<span class="badge-soft is-ok">in library</span>` : `<button data-wotd="add" data-word="${h(key)}" class="btn-primary h-7 px-2.5 rounded-lg text-[11px] font-medium inline-flex items-center gap-1">${icon('plus', 'w-3 h-3')} Add to library</button>`}
        </div>
      </div>`;
  }

  let chartSignature = '';
  function renderCharts() {
    const range = Number(state.settings.chartRange) || 7;
    document.querySelectorAll('.tf-btn').forEach(btn => btn.classList.toggle('active', Number(btn.dataset.range) === range));
    if (activeTab !== 'progress') { chartSignature = ''; return; }
    const sig = range + '|' + JSON.stringify(state.activityLog) + '|' + state.settings.dailyGoal + '|' + window.innerWidth;
    if (sig === chartSignature) return;
    const animate = !chartSignature.startsWith(range + '|');
    chartSignature = sig;

    const labels = [], values = [];
    let peakVal = 0, peakLabel = '', sum = 0;
    for (let i = range - 1; i >= 0; i--) {
      const d = new Date(); d.setDate(d.getDate() - i);
      const v = state.activityLog[isoOf(d)] || 0;
      const label = range <= 14 ? d.toLocaleDateString(undefined, { weekday: 'short', day: 'numeric' }) : d.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
      labels.push(label); values.push(v); sum += v;
      if (v > peakVal) { peakVal = v; peakLabel = label; }
    }
    const peakText = peakVal > 0 ? `Peak: ${peakVal} (${peakLabel})` : 'Peak: 0';
    $('peakDayBadge').textContent = peakText;
    $('avgDailyRate').textContent = `Avg: ${(sum / range).toFixed(1)}/d`;
    drawLineChart($('peaksChart'), labels, values, animate);
    ['heatmapDesktop', 'heatmapDrawer'].forEach(id => drawHeatmap($(id)));
  }

  function drawLineChart(el, labels, values, animate) {
    if (!el) return;
    const W = el.clientWidth || 280, H = el.clientHeight || 160;
    if (!el.offsetParent) { el.dataset.pending = '1'; }
    const padL = 22, padR = 8, padT = 10, padB = 20;
    const max = Math.max(4, ...values);
    const n = values.length;
    const x = i => padL + (n === 1 ? 0 : (i * (W - padL - padR)) / (n - 1));
    const y = v => padT + (H - padT - padB) * (1 - v / max);
    const pts = values.map((v, i) => [x(i), y(v)]);
    let d = '';
    pts.forEach(([px, py], i) => {
      if (i === 0) { d += `M${px},${py}`; return; }
      const [qx, qy] = pts[i - 1];
      const cx = (qx + px) / 2;
      d += ` C${cx},${qy} ${cx},${py} ${px},${py}`;
    });
    const area = `${d} L${x(n - 1)},${H - padB} L${x(0)},${H - padB} Z`;
    const ticks = [0, Math.round(max / 2), max];
    const step = Math.max(1, Math.ceil(n / 5));
    const peakIdx = values.indexOf(Math.max(...values));
    const gid = el.id + 'Grad';
    el.innerHTML = `
      <svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Words per day chart">
        <defs><linearGradient id="${gid}" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stop-color="var(--accent)" stop-opacity="0.32"/><stop offset="100%" stop-color="var(--accent)" stop-opacity="0"/>
        </linearGradient></defs>
        ${ticks.map(t => `<line class="peaks-grid" x1="${padL}" x2="${W - padR}" y1="${y(t)}" y2="${y(t)}" stroke-dasharray="2 4"/><text class="peaks-label" x="${padL - 6}" y="${y(t) + 3}" text-anchor="end">${t}</text>`).join('')}
        <path class="peaks-area" d="${area}" fill="url(#${gid})" ${animate ? '' : 'style="opacity:1;animation:none"'}/>
        <path class="peaks-line ${animate ? 'animate' : ''}" d="${d}" pathLength="1000" style="--len:1000"/>
        ${pts.map(([px, py], i) => `
          <rect class="peaks-hit" data-i="${i}" x="${px - (W / n) / 2}" y="0" width="${W / n}" height="${H}" fill="transparent"/>
          ${n <= 31 || i === peakIdx ? `<circle class="peaks-dot ${i === peakIdx && values[i] > 0 ? 'is-peak' : ''}" cx="${px}" cy="${py}" r="${n <= 14 ? 2.6 : 1.6}"/>` : ''}`).join('')}
        ${labels.map((l, i) => (i % step === 0 || i === n - 1) && !(i !== n - 1 && n - 1 - i < step / 2) ? `<text class="peaks-label" x="${x(i)}" y="${H - 5}" text-anchor="${i === 0 ? 'start' : i === n - 1 ? 'end' : 'middle'}">${h(l)}</text>` : '').join('')}
      </svg>
      <div class="peaks-tip"></div>`;
    const tip = el.querySelector('.peaks-tip');
    el.querySelectorAll('.peaks-hit').forEach(r => {
      r.addEventListener('pointerenter', () => {
        const i = Number(r.dataset.i);
        tip.textContent = `${labels[i]} · ${values[i]} word${values[i] === 1 ? '' : 's'}`;
        tip.style.left = `${(pts[i][0] / W) * 100}%`;
        tip.style.top = `${(pts[i][1] / H) * 100}%`;
        tip.style.opacity = '1';
      });
      r.addEventListener('pointerleave', () => { tip.style.opacity = '0'; });
    });
  }

  function drawHeatmap(el) {
    if (!el) return;
    const weeks = 16;
    const goal = Math.max(1, Number(state.settings.dailyGoal) || 5);
    const today = new Date();
    const start = new Date(today);
    start.setDate(start.getDate() - start.getDay() - (weeks - 1) * 7);
    const cells = [];
    const todayIso = todayISO();
    for (let i = 0; i < weeks * 7; i++) {
      const d = new Date(start); d.setDate(start.getDate() + i);
      const iso = isoOf(d);
      const v = state.activityLog[iso] || 0;
      const future = iso > todayIso;
      const l = v === 0 ? 0 : v < goal / 2 ? 1 : v < goal ? 2 : v < goal * 2 ? 3 : 4;
      cells.push(`<div class="hm ${iso === todayIso ? 'is-today' : ''} ${future ? 'is-future' : ''}" data-l="${l}" title="${d.toLocaleDateString(undefined, { month: 'short', day: 'numeric' })} · ${v}" style="animation-delay:${Math.floor(i / 7) * 18}ms"></div>`);
    }
    el.innerHTML = cells.join('');
  }

  // =========================================================================
  // 11. VOCABULARY
  // =========================================================================
  function getFilteredWords(searchId, catId, posId) {
    const q = ($(searchId)?.value || '').trim().toLowerCase();
    const cat = $(catId)?.value || 'all';
    const pos = $(posId)?.value || 'all';
    return state.words.filter(w => {
      if (cat !== 'all' && !((w.categories && w.categories.length ? w.categories : ['Uncategorized']).includes(cat))) return false;
      if (pos !== 'all' && !w.meanings.some(m => (m.pos || '').toLowerCase() === pos)) return false;
      if (q) {
        const hay = [w.word, w.syllables, w.tip, w.notes, ...w.synonyms, ...w.antonyms, ...w.meanings.flatMap(m => [m.def, m.example, m.pos])].join(' ').toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }

  function renderVocabulary() {
    const grid = $('vocabGrid');
    $('loadStarterBtn').classList.toggle('hidden', state.words.length > 0);
    const starBtn = $('vocabStarFilter');
    starBtn.setAttribute('aria-pressed', String(vocabStarOnly));
    starBtn.classList.toggle('star-on', vocabStarOnly);

    let list = getFilteredWords('vocabSearchInput', 'vocabCategoryFilter', 'vocabPosFilter');
    if (vocabStarOnly) list = list.filter(w => w.starred);
    const sort = $('vocabSortSelect').value;
    if (sort === 'az') list = [...list].sort((a, b) => a.word.localeCompare(b.word));
    else if (sort === 'mastery') list = [...list].sort((a, b) => (b.stability || 0) - (a.stability || 0));
    else if (sort === 'due') list = [...list].sort((a, b) => (isWordDue(b) ? 1 : 0) - (isWordDue(a) ? 1 : 0) || (SRS.recall(a, todayISO()) ?? 2) - (SRS.recall(b, todayISO()) ?? 2));

    const starredCount = state.words.filter(w => w.starred).length;
    $('vocabSubtitle').textContent = `${state.words.length} words · ${state.words.reduce((a, w) => a + w.meanings.length, 0)} meanings · ${starredCount} starred`;

    if (!list.length) {
      grid.innerHTML = `<div class="col-span-full surface rounded-xl p-8 text-center space-y-3"><p class="text-xs" style="color:var(--text-muted);">${vocabStarOnly ? 'No starred words yet — tap ☆ on any word.' : 'No matching words found.'}</p><button data-vocab-empty-add class="btn-primary h-8 px-4 rounded-lg text-xs font-medium">+ Add Word</button></div>`;
      $('vocabMore').innerHTML = '';
      return;
    }
    const shown = list.slice(0, vocabLimit);
    grid.innerHTML = shown.map((w, idx) => {
      const meta = masteryMeta(w.mastery);
      const m = w.meanings[0];
      const extra = w.meanings.length - 1;
      return `
        <article class="word-card stagger-item surface card-hover rounded-xl" style="animation-delay:${Math.min(idx * 25, 250)}ms;">
          <button class="word-card-main" data-action="open" data-id="${w.id}">
            <span class="flex items-center justify-between gap-2">
              <span class="flex items-baseline gap-2 min-w-0"><strong class="text-[15px] font-semibold tracking-tight truncate">${h(w.word)}</strong><span class="font-mono-code text-[10px]" style="color:var(--text-muted);">${h(m ? m.pos : '')}</span></span>
              <span class="flex items-center gap-2 shrink-0"><span class="text-[10px]" style="color:${meta.color};">${isWordDue(w) ? 'Due' : meta.label}</span>${strengthMeter(w)}</span>
            </span>
            <span class="word-card-def">${m ? h(m.def) : 'No meaning yet. Tap to write one.'}</span>
            ${extra > 0 ? `<span class="text-[11px]" style="color:var(--text-muted);">+ ${plural(extra, 'more meaning')}</span>` : ''}
          </button>
          <div class="word-card-actions">
            <span class="text-[11px] truncate" style="color:var(--text-muted);">${h((w.categories || []).join(' · ') || 'General')}</span>
            <span class="flex items-center">
              <button data-action="listen" data-id="${w.id}" class="icon-btn tap" title="Listen" aria-label="Listen to ${h(w.word)}">${icon('volume-2')}</button>
              <button data-action="star" data-id="${w.id}" class="star-btn icon-btn tap ${w.starred ? 'star-on' : ''}" aria-pressed="${w.starred}" title="Star" aria-label="Star ${h(w.word)}">${icon('star')}</button>
              <button data-action="edit" data-id="${w.id}" class="icon-btn tap" title="Edit" aria-label="Edit ${h(w.word)}">${icon('pencil')}</button>
              <button data-action="delete" data-id="${w.id}" class="icon-btn is-danger tap" title="Delete" aria-label="Delete ${h(w.word)}">${icon('trash-2')}</button>
            </span>
          </div>
        </article>`;
    }).join('');
    $('vocabMore').innerHTML = list.length > vocabLimit
      ? `<button data-vocab-more class="btn-ghost h-8 px-4 rounded-lg text-xs">Show more (${list.length - vocabLimit} left)</button>` : '';
  }

  // =========================================================================
  // 12. REVIEW (spaced repetition)
  // =========================================================================
  function shuffle(arr) {
    const copy = arr.slice();
    for (let i = copy.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [copy[i], copy[j]] = [copy[j], copy[i]]; }
    return copy;
  }

  function buildReviewDeck() {
    const scope = $('reviewScopeSelect').value || 'due';
    let pool = getFilteredWords('reviewSearchInput', 'reviewCategoryFilter', 'reviewPosFilter');
    if (scope === 'starred') pool = pool.filter(w => w.starred);
    const today = todayISO();
    const ordered = scope === 'due'
      ? [...pool.filter(isWordDue).sort((a, b) => SRS.recall(a, today) - SRS.recall(b, today)), ...pool.filter(SRS.isNew)]
      : shuffle(pool);
    reviewSession = { date: today, ids: ordered.map(w => w.id), index: 0, revealed: false, gotIt: 0, revisit: 0, returns: {} };
    state.savedReview = reviewSession;
    saveState();
  }

  function renderReview(anim = null) {
    const stage = $('reviewStage');
    if (!reviewSession || !reviewSession.ids || !reviewSession.ids.length || reviewSession.date !== todayISO()) buildReviewDeck();
    if (!reviewSession.ids.length) {
      const next = state.words.map(w => w.nextReviewDate).filter(d => d && d > todayISO()).sort()[0];
      const caughtUp = $('reviewScopeSelect').value === 'due' && state.words.length > 0;
      stage.innerHTML = `<div class="surface rounded-xl p-8 text-center space-y-4 pop-in">
        <span class="done-tick is-large">${icon('check', 'w-5 h-5')}</span>
        <h2 class="text-base font-semibold">${caughtUp ? 'Nothing is due' : 'No cards here yet'}</h2>
        <p class="text-[13px]" style="color:var(--text-secondary);">${caughtUp ? (next ? `The next review is in ${dayCount(SRS.daysBetween(todayISO(), next))}. Waiting is part of how it works.` : 'New words will show up here.') : 'Add some words, or change the filters.'}</p>
        ${caughtUp ? `<button data-review="everything" class="btn-ghost h-10 px-4 rounded-lg text-xs">Browse all cards anyway</button>` : ''}</div>`;
      return;
    }
    if (reviewSession.index >= reviewSession.ids.length) {
      const perfect = reviewSession.revisit === 0 && reviewSession.gotIt > 0;
      stage.innerHTML = `
        <div class="surface rounded-xl p-8 text-center space-y-4 pop-in">
          <div class="text-3xl">${perfect ? '🏆' : '✓'}</div>
          <h2 class="text-base font-semibold">Review complete</h2>
          <p class="text-xs" style="color:var(--text-secondary);">${reviewSession.gotIt + reviewSession.revisit} answers · <span style="color:var(--success);">${reviewSession.gotIt} got it</span> · <span style="color:var(--warning);">${reviewSession.revisit} needed another look</span></p>
          <button data-review="done" class="btn-primary h-10 px-5 rounded-lg text-xs font-medium">Back to Today</button>
        </div>`;
      return;
    }
    const word = state.words.find(w => w.id === reviewSession.ids[reviewSession.index]);
    if (!word) { reviewSession.index++; renderReview(); return; }
    const total = reviewSession.ids.length;
    const pct = Math.round((reviewSession.index / total) * 100);
    const revealed = reviewSession.revealed;
    stage.innerHTML = `
      <div class="space-y-3.5">
        <div class="flex items-center justify-between text-[11px] font-mono-code" style="color:var(--text-muted);">
          <span>CARD ${reviewSession.index + 1} / ${total}${(reviewSession.returns || {})[word.id] ? ' · again' : SRS.isNew(word) ? ' · new' : isWordDue(word) ? ' · due' : ''}</span>
          <span>${reviewSession.gotIt} got it · ${reviewSession.revisit} again</span>
        </div>
        <div class="w-full h-1 rounded-full overflow-hidden" style="background:var(--bg-hover);"><div class="goal-bar h-full rounded-full" style="width:${pct}%;"></div></div>
        <div class="flip-scene">
          <div id="flashcard" class="surface flashcard ${anim || ''} rounded-xl p-6 sm:p-8 space-y-5 text-center" style="${revealed ? 'border-color:var(--border-strong);border-radius:18px;' : ''}">
            <div class="space-y-2">
              <div class="flex items-center justify-center gap-2">
                <h2 class="text-3xl font-semibold tracking-tight">${h(word.word)}</h2>
                <button data-review="star" class="star-btn icon-btn ${word.starred ? 'star-on' : ''}" aria-pressed="${word.starred}" aria-label="Star">${icon('star', 'w-4 h-4')}</button>
              </div>
              <div class="flex items-center justify-center gap-2">
                <span class="code-chip">${h(word.syllables || syllabifyWord(word.word))}</span>
                <span class="font-mono-code text-xs" style="color:var(--text-muted);">${h(word.ipa || '')}</span>
              </div>
            </div>
            <div><button data-review="listen" class="btn-ghost h-8 px-3 rounded-lg text-xs inline-flex items-center gap-1.5">${icon('volume-2')} Listen <span class="kbd ml-1 hidden sm:inline">L</span></button></div>
            ${revealed ? `
              <div class="text-left space-y-2 pt-3 border-t" style="border-color:var(--border);">
                ${word.meanings.length ? word.meanings.map(m => meaningBlock(m, 'lg')).join('') : `<p class="text-xs" style="color:var(--text-muted);">No meaning saved yet.</p>`}
                ${word.tip ? `<p class="text-[12px] pl-2.5 border-l-2" style="border-color:var(--border-strong);color:var(--text-secondary);">${h(word.tip)}</p>` : ''}
                ${word.notes ? `<p class="text-[12px] pl-2.5 border-l-2" style="border-color:var(--accent);color:var(--text-secondary);">${h(word.notes)}</p>` : ''}
              </div>
              <div class="grid grid-cols-3 gap-2 pt-2">
                ${[['again-card', 'Again', 1], ['got', 'Got it', 3], ['easy', 'Easy', 4]].map(([a, label, g], i) => `
                <button data-review="${a}" class="${a === 'got' ? 'btn-primary' : 'btn-ghost'} rate-btn"><span>${label} <span class="kbd ml-0.5 hidden sm:inline">${i + 1}</span></span><small>${g === 1 ? 'soon' : dayCount(SRS.preview(word, g, todayISO()))}</small></button>`).join('')}
              </div>
              <p class="text-[11px] sm:hidden" style="color:var(--text-muted);">Or swipe: left for again, right for got it</p>` : `
              <p class="text-[12px]" style="color:var(--text-muted);">Recall the meaning, then flip.</p>
              <div class="flex items-center justify-center gap-2.5 pt-1">
                <button data-review="skip" class="btn-ghost h-11 px-4 rounded-lg text-xs">Skip</button>
                <button data-review="reveal" class="btn-primary h-11 px-6 rounded-lg text-xs font-medium">Flip card <span class="kbd ml-1 hidden sm:inline" style="background:rgba(0,0,0,0.14);color:var(--btn-text);border-color:transparent;">Space</span></button>
              </div>`}
          </div>
        </div>
      </div>`;
  }

  /** Touch: drag the revealed card left (again) or right (got it). */
  function bindCardSwipe(stage) {
    let start = null, card = null;
    const reset = () => { if (card) { card.style.transform = ''; card.style.transition = ''; card.removeAttribute('data-swipe'); } start = card = null; };
    stage.addEventListener('touchstart', e => {
      if (e.touches.length !== 1 || !reviewSession || !reviewSession.revealed) return;
      card = e.target.closest('#flashcard');
      if (card) start = { x: e.touches[0].clientX, y: e.touches[0].clientY, locked: false };
    }, { passive: true });
    stage.addEventListener('touchmove', e => {
      if (!start) return;
      const dx = e.touches[0].clientX - start.x, dy = e.touches[0].clientY - start.y;
      if (!start.locked) {
        if (Math.abs(dy) > 12 && Math.abs(dy) > Math.abs(dx)) { reset(); return; }
        if (Math.abs(dx) < 12) return;
        start.locked = true;
      }
      start.dx = dx;
      card.style.transition = 'none';
      card.style.transform = `translateX(${dx}px) rotate(${dx / 30}deg)`;
      card.dataset.swipe = dx > 90 ? 'right' : dx < -90 ? 'left' : '';
    }, { passive: true });
    stage.addEventListener('touchend', () => {
      const dx = start && start.locked ? start.dx : 0;
      reset();
      const w = currentReviewWord();
      if (Math.abs(dx) > 90 && w) { FX.haptic(12); finishReviewCard(w, dx > 0 ? SRS.GOOD : SRS.AGAIN); hydrateIcons(stage); }
    });
    stage.addEventListener('touchcancel', reset);
  }

  function currentReviewWord() {
    if (!reviewSession || reviewSession.index >= reviewSession.ids.length) return null;
    return state.words.find(x => x.id === reviewSession.ids[reviewSession.index]) || null;
  }

  function revealCard() {
    reviewSession.revealed = true;
    state.savedReview = reviewSession;
    saveState();
    renderReview('flip');
  }

  function finishReviewCard(word, grade) {
    if (grade > SRS.AGAIN) reviewSession.gotIt++; else reviewSession.revisit++;
    gradeWord(word, grade);
    const returns = reviewSession.returns = reviewSession.returns || {};
    // A missed card comes back a few cards later, while the answer is still fresh.
    if (grade === SRS.AGAIN && (returns[word.id] || 0) < 3) {
      returns[word.id] = (returns[word.id] || 0) + 1;
      reviewSession.ids.splice(Math.min(reviewSession.index + 4, reviewSession.ids.length), 0, word.id);
    }
    state.stats.totalReviewed++;
    recordActivity(1);
    reviewSession.index++;
    reviewSession.revealed = false;
    if (reviewSession.index >= reviewSession.ids.length) {
      state.sessionHistory.unshift({ timestamp: new Date().toLocaleString(), type: 'Review', summary: `${reviewSession.gotIt} got it, ${reviewSession.revisit} to revisit` });
      state.savedReview = null;
      if (reviewSession.revisit === 0 && reviewSession.gotIt >= 3) setTimeout(() => FX.confetti(), 150);
    } else state.savedReview = reviewSession;
    saveState();
    renderReview('slide-next');
    updateGlobalBadges();
    applyFocusMode();
  }

  // =========================================================================
  // 13. QUIZ (3 modes)
  // =========================================================================
  const QUIZ_MODES = {
    def2word: { label: 'Definition → word', hint: 'Read a definition, pick the word.' },
    word2def: { label: 'Word → definition', hint: 'See a word, pick its meaning.' },
    spelling: { label: 'Spelling (listen & type)', hint: 'Hear the word and read its meaning, then type it.' }
  };

  function buildQuizQuestions(mode, customIds = null) {
    const pool = customIds ? state.words.filter(w => customIds.includes(w.id)) : getFilteredWords('quizSearchInput', 'quizCategoryFilter', 'quizPosFilter');
    const withDef = state.words.filter(w => w.meanings[0] && w.meanings[0].def);
    const questions = [];
    for (const w of pool) {
      if (state.reportedQuizIds.includes(w.id)) continue;
      const m = w.meanings[0];
      if (!m || !m.def) continue;
      if (mode === 'spelling') { questions.push({ wordId: w.id, mode, pos: m.pos, prompt: m.def, example: m.example || '', answer: w.word }); continue; }
      if (withDef.length < 4) continue;
      // A synonym would be a second right answer
      const syn = (x, y) => (x.synonyms || []).some(t => String(t).toLowerCase() === y.word.toLowerCase());
      const wrong = withDef.filter(o => o.id !== w.id && !syn(w, o) && !syn(o, w));
      const samePos = wrong.filter(o => o.meanings.some(om => om.pos === m.pos));
      const other = wrong.filter(o => !samePos.includes(o));
      const distractors = [...shuffle(samePos), ...shuffle(other)].slice(0, 3);
      if (distractors.length < 3) continue;
      const options = shuffle([w, ...distractors]).map(o => ({ id: o.id, label: mode === 'word2def' ? o.meanings[0].def : o.word }));
      questions.push({ wordId: w.id, mode, pos: m.pos, prompt: mode === 'word2def' ? w.word : m.def, example: m.example || '', answer: w.word, options });
    }
    return shuffle(questions);
  }

  function renderQuiz() {
    const stage = $('quizStage');
    const filterBar = $('quizFilterControls');
    if (!quizSession) {
      filterBar.classList.remove('hidden');
      const mode = state.settings.quizMode || 'def2word';
      const eligible = buildQuizQuestions(mode);
      const reported = state.reportedQuizIds.length;
      stage.innerHTML = `
        <div class="surface rounded-xl p-5 space-y-4 pop-in">
          <div class="grid grid-cols-1 sm:grid-cols-3 gap-2" role="radiogroup" aria-label="Quiz mode">
            ${Object.entries(QUIZ_MODES).map(([id, m]) => `
              <button data-quiz-mode="${id}" role="radio" aria-checked="${id === mode}" class="text-left rounded-xl p-3 transition-colors" style="background:${id === mode ? 'var(--bg-hover)' : 'var(--bg-elevated)'};border:1px solid ${id === mode ? 'var(--border-strong)' : 'var(--border)'};">
                <div class="text-xs font-medium">${m.label}</div>
                <div class="text-[11px] mt-0.5" style="color:var(--text-muted);">${m.hint}</div>
              </button>`).join('')}
          </div>
          <div class="flex items-center justify-between gap-3">
            <p class="text-xs" style="color:var(--text-secondary);"><strong class="font-mono-code">${eligible.length}</strong> questions ready${mode !== 'spelling' && state.words.length < 4 ? ' · needs at least 4 words with meanings' : ''}.</p>
            ${reported > 0 ? `<button data-quiz="restore" class="btn-ghost h-8 px-3 rounded-lg text-xs">Restore ${reported} reported</button>` : ''}
          </div>
          <div class="flex flex-col sm:flex-row gap-2.5">
            <select id="quizLengthSelect" class="input-field flex-1 h-9 px-3 rounded-lg text-xs" aria-label="Quiz length">
              <option value="10">Up to 10 questions</option>
              <option value="20">Up to 20 questions</option>
              <option value="all">All (${eligible.length})</option>
            </select>
            <button data-quiz="start" class="btn-primary h-9 px-5 rounded-lg text-xs font-medium disabled:opacity-40" ${eligible.length ? '' : 'disabled'}>Start practice →</button>
          </div>
        </div>`;
      return;
    }
    filterBar.classList.add('hidden');

    if (quizSession.index >= quizSession.questions.length) {
      const total = quizSession.questions.length;
      const missed = quizSession.missedIds.length;
      stage.innerHTML = `
        <div class="surface rounded-xl p-8 text-center space-y-4 pop-in">
          <div class="text-3xl">${missed === 0 ? '🏆' : '✓'}</div>
          <h2 class="text-base font-semibold">Quiz complete</h2>
          <p class="text-xs" style="color:var(--text-secondary);">Score: <strong class="font-mono-code" style="color:var(--success);">${quizSession.correct} / ${total}</strong>${missed ? ` · ${missed} missed` : ' · perfect run'}</p>
          <div class="flex flex-wrap justify-center gap-2 pt-1">
            ${missed ? `<button data-quiz="retry" class="btn-primary h-9 px-4 rounded-lg text-xs font-medium">Retry ${missed} missed</button>` : ''}
            <button data-quiz="new" class="btn-ghost h-9 px-4 rounded-lg text-xs">New quiz</button>
          </div>
        </div>`;
      return;
    }

    const q = quizSession.questions[quizSession.index];
    const pct = Math.round((quizSession.index / quizSession.questions.length) * 100);
    const letters = ['A', 'B', 'C', 'D'];
    const answered = quizSession.answered;
    const isCorrect = answered && (q.mode === 'spelling' ? answered.correct : answered.id === q.wordId);
    const promptLabel = q.mode === 'def2word' ? 'Which word matches this definition?' : q.mode === 'word2def' ? 'What does this word mean?' : 'Listen and spell the word';
    let body;
    if (q.mode === 'spelling') {
      body = `
        <div class="space-y-3">
          <button data-quiz="listen" class="btn-ghost h-9 px-4 rounded-lg text-xs inline-flex items-center gap-1.5">${icon('volume-2')} Play word <span class="kbd ml-1 hidden sm:inline">L</span></button>
          <input id="spellInput" type="text" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="Type the word…" class="input-field w-full h-11 px-3.5 rounded-lg text-base font-medium ${answered ? (isCorrect ? 'correct-pulse' : 'shake') : ''}" value="${answered ? h(answered.text) : ''}" ${answered ? 'disabled' : ''} style="${answered ? `border-color:${isCorrect ? 'var(--success)' : 'var(--danger)'}` : ''}" />
          ${answered ? '' : `<button data-quiz="check" class="btn-primary h-9 px-5 rounded-lg text-xs font-medium">Check ↵</button>`}
        </div>`;
    } else {
      body = `
        <div class="grid grid-cols-1 ${q.mode === 'def2word' ? 'sm:grid-cols-2' : ''} gap-2.5">
          ${q.options.map((opt, idx) => {
            let extra = '', cls = '';
            if (answered) {
              if (opt.id === q.wordId) { extra = 'border-color:var(--success);background:var(--success-soft);color:var(--success);'; cls = 'correct-pulse'; }
              else if (opt.id === answered.id) { extra = 'border-color:var(--danger);background:var(--danger-soft);color:var(--danger);'; cls = 'shake'; }
            }
            return `<button data-opt-id="${opt.id}" class="quiz-opt-btn elevated rounded-lg p-3 text-left flex items-start gap-2.5 transition-all hover:border-[var(--border-strong)] ${cls}" style="${extra}" ${answered ? 'disabled' : ''}>
              <span class="kbd shrink-0">${letters[idx]}</span>
              <span class="${q.mode === 'def2word' ? 'font-medium text-sm' : 'text-[13px] leading-relaxed'}">${h(opt.label)}</span>
            </button>`;
          }).join('')}
        </div>`;
    }
    stage.innerHTML = `
      <div class="space-y-3.5">
        <div class="flex items-center justify-between text-[11px] font-mono-code" style="color:var(--text-muted);">
          <span>QUESTION ${quizSession.index + 1} / ${quizSession.questions.length} · ${quizSession.correct} correct</span>
          <span class="uppercase">${h(q.pos)}</span>
        </div>
        <div class="w-full h-1 rounded-full overflow-hidden" style="background:var(--bg-hover);"><div class="goal-bar h-full rounded-full" style="width:${pct}%;"></div></div>
        <div class="surface rounded-xl p-6 space-y-5 ${answered ? '' : 'pop-in'}">
          <div class="space-y-1.5">
            <div class="text-[11px] font-mono-code uppercase" style="color:var(--text-muted);">${promptLabel}</div>
            <p class="${q.mode === 'word2def' ? 'text-2xl font-semibold tracking-tight' : 'text-[15px] font-medium leading-relaxed'}">${h(q.prompt)}</p>
          </div>
          ${body}
          ${answered ? `
            <div class="elevated rounded-lg p-3 space-y-1 pop-in">
              <div class="text-xs font-medium" style="color:${isCorrect ? 'var(--success)' : 'var(--danger)'};">${isCorrect ? '✓ Correct' : `✕ Answer: ${h(q.answer)}`}${!isCorrect && q.mode === 'spelling' && answered.text ? ` <span style="color:var(--text-muted)">· you typed "${h(answered.text)}"${API.levenshtein(answered.text, q.answer) === 1 ? ' — so close!' : ''}</span>` : ''}</div>
              ${q.example ? `<p class="text-xs italic" style="color:var(--text-secondary);">"${h(q.example)}"</p>` : ''}
            </div>
            <div class="flex items-center justify-between">
              <button data-quiz="report" class="btn-ghost h-8 px-3 rounded-lg text-xs">Report</button>
              <button data-quiz="next" class="btn-primary h-9 px-5 rounded-lg text-xs font-medium">Next ↵</button>
            </div>` : `
            <div class="flex items-center justify-between">
              <button data-quiz="report" class="btn-ghost h-8 px-3 rounded-lg text-xs">Report</button>
              <button data-quiz="skip" class="btn-ghost h-8 px-3.5 rounded-lg text-xs">Skip</button>
            </div>`}
        </div>
      </div>`;
    if (q.mode === 'spelling' && !answered) {
      setTimeout(() => { const i = $('spellInput'); if (i) i.focus(); }, 40);
      if (!quizSession.spoke) { quizSession.spoke = true; setTimeout(() => speakWord(q.answer), 300); }
    }
  }

  function answerQuiz(answer) {
    const q = quizSession.questions[quizSession.index];
    const word = state.words.find(w => w.id === q.wordId);
    let correct;
    if (q.mode === 'spelling') {
      const text = String(answer || '').trim();
      correct = text.toLowerCase() === q.answer.toLowerCase();
      quizSession.answered = { text, correct };
    } else {
      correct = answer === q.wordId;
      quizSession.answered = { id: answer };
    }
    if (correct) {
      quizSession.correct++;
      // Extra practice before a word is due should not push its schedule around.
      if (word && (isWordDue(word) || SRS.isNew(word))) gradeWord(word, SRS.GOOD, { recognition: q.mode !== 'spelling' });
      FX.haptic(10);
    } else {
      if (!quizSession.missedIds.includes(q.wordId)) quizSession.missedIds.push(q.wordId);
      if (word) gradeWord(word, SRS.AGAIN);
      FX.haptic(30);
    }
    recordActivity(1);
    state.savedQuiz = quizSession;
    saveState();
    renderQuiz();
    hydrateIcons($('quizStage'));
    updateGlobalBadges();
  }

  function advanceQuizQuestion() {
    quizSession.index++;
    quizSession.answered = null;
    quizSession.spoke = false;
    if (quizSession.index >= quizSession.questions.length) {
      state.stats.quizzesCompleted++;
      state.sessionHistory.unshift({ timestamp: new Date().toLocaleString(), type: 'Quiz', summary: `${QUIZ_MODES[quizSession.mode || 'def2word'].label}: ${quizSession.correct} / ${quizSession.questions.length}` });
      state.savedQuiz = null;
      if (quizSession.missedIds.length === 0 && quizSession.questions.length >= 3) setTimeout(() => FX.confetti({ count: 160 }), 150);
    } else state.savedQuiz = quizSession;
    saveState();
    renderQuiz();
    hydrateIcons($('quizStage'));
    applyFocusMode();
    updateGlobalBadges();
  }

  // =========================================================================
  // 14. RECAP, CATEGORIES & SETTINGS
  // =========================================================================
  function renderRecap() {
    const container = $('recapList');
    const quick = $('recapQuickFilter').value;
    const picked = $('recapDatePicker').value;
    let words = state.words.slice();
    if (picked) words = words.filter(w => w.addedDate === picked);
    else if (quick === 'today') words = words.filter(w => w.addedDate === dateOffsetISO(0));
    else if (quick === 'yesterday') words = words.filter(w => w.addedDate === dateOffsetISO(1));
    else if (quick === '3days') words = words.filter(w => w.addedDate === dateOffsetISO(3));
    else if (quick === '7days') words = words.filter(w => w.addedDate === dateOffsetISO(7));
    else if (quick === 'unknown') words = words.filter(w => !w.addedDate);
    if (!words.length) { container.innerHTML = `<div class="surface rounded-xl p-8 text-center text-xs" style="color:var(--text-muted);">No words recorded for this date filter.</div>`; return; }

    const groups = {};
    words.forEach(w => { const k = w.addedDate || 'Unknown date'; (groups[k] = groups[k] || []).push(w); });
    container.innerHTML = Object.keys(groups).sort((a, b) => b.localeCompare(a)).map((dateKey, gi) => {
      const label = dateKey === 'Unknown date' ? 'Date unknown' : new Date(dateKey + 'T12:00:00').toLocaleDateString(undefined, { weekday: 'long', month: 'short', day: 'numeric', year: 'numeric' });
      return `
        <div class="space-y-2 stagger-item" style="animation-delay:${Math.min(gi * 40, 240)}ms">
          <div class="flex items-center justify-between px-0.5">
            <h2 class="text-xs font-mono-code uppercase" style="color:var(--text-secondary);">${h(label)}</h2>
            <span class="text-[11px] font-mono-code" style="color:var(--text-muted);">${groups[dateKey].length}</span>
          </div>
          <div class="surface rounded-xl divide-y overflow-hidden" style="border-color:var(--border);">
            ${groups[dateKey].map(w => `
              <div class="p-4 space-y-2">
                <div class="flex items-center justify-between gap-2 flex-wrap">
                  <div class="flex items-center gap-2.5"><span class="font-medium text-sm">${h(w.word)}</span><span class="code-chip">${h(w.syllables || '')}</span></div>
                  <div class="flex items-center gap-1.5">
                    <button data-speak="${h(w.word)}" class="btn-ghost h-7 px-2.5 rounded-md text-[11px] flex items-center gap-1">${icon('volume-2', 'w-3 h-3')} Listen</button>
                    <button data-open-word="${w.id}" class="btn-ghost h-7 px-2.5 rounded-md text-[11px]">Edit</button>
                  </div>
                </div>
                <details>
                  <summary class="cursor-pointer text-xs select-none" style="color:var(--text-secondary);">Recall, then reveal meanings</summary>
                  <div class="mt-2 space-y-1.5">${w.meanings.map(m => meaningBlock(m)).join('') || '<p class="text-xs" style="color:var(--text-muted)">No meaning saved.</p>'}</div>
                </details>
              </div>`).join('')}
          </div>
        </div>`;
    }).join('');
  }

  function renderCategories() {
    $('categoriesList').innerHTML = state.categories.map((cat, i) => {
      const count = state.words.filter(w => (w.categories || []).includes(cat)).length;
      return `
        <div class="surface card-hover rounded-xl p-3.5 flex items-center justify-between gap-3 stagger-item" style="animation-delay:${Math.min(i * 30, 240)}ms">
          <button class="text-left min-w-0" data-cat-open="${h(cat)}">
            <div class="font-medium text-sm truncate">${h(cat)}</div>
            <div class="text-[11px] font-mono-code" style="color:var(--text-muted);">${count} ${count === 1 ? 'word' : 'words'}</div>
          </button>
          <div class="flex items-center gap-1.5">
            <button data-cat-rename="${h(cat)}" class="btn-ghost h-7 px-2.5 rounded-md text-xs">Rename</button>
            <button data-cat-delete="${h(cat)}" class="btn-danger h-7 px-2.5 rounded-md text-xs">Delete</button>
          </div>
        </div>`;
    }).join('');
  }

  function renderSettings() {
    $('simulateOfflineToggle').checked = !!state.settings.simulateOffline;
    $('googleRhythmToggle').checked = state.settings.googleRhythm !== false;
    $('useGeminiToggle').checked = state.settings.useGemini !== false;
    $('motionToggle').checked = state.settings.motion !== false;
    if (document.activeElement !== $('geminiKeyInput')) $('geminiKeyInput').value = state.settings.geminiApiKey || '';
    $('dailyGoalInput').value = state.settings.dailyGoal || 5;
    $('sessionMinutesSelect').value = String(state.settings.sessionMinutes || 3);
    $('weeklyGoalSelect').value = String(state.settings.weeklyGoal || 5);
    if (window.LexiconExtras) window.LexiconExtras.renderReminderSettings($('reminderSettings'));
    $('speedSelect').value = String(state.settings.speechRate || 1);
    populateModelSelect();
    renderGeminiBadge();
    populateVoices();
  }

  function populateModelSelect(models) {
    const sel = $('geminiModelSelect');
    const key = (state.settings.geminiApiKey || '').trim();
    const list = models || (key ? API.cachedModels(key) : null) || [];
    const current = state.settings.geminiModel || 'auto';
    sel.innerHTML = `<option value="auto">Auto · fastest Flash</option>` +
      list.map(m => `<option value="${h(m.id)}">${h(m.label)} (${h(m.id)})</option>`).join('') +
      (current !== 'auto' && !list.some(m => m.id === current) ? `<option value="${h(current)}">${h(current)}</option>` : '');
    sel.value = current;
  }

  // Gemini-only options stay visibly off and locked until a key is saved.
  function syncGeminiControls() {
    const hasKey = !!(state.settings.geminiApiKey || '').trim();
    document.querySelectorAll('#geminiOptions [data-needs-key]').forEach(row => {
      row.classList.toggle('is-locked', !hasKey);
      row.querySelectorAll('input, select').forEach(el => { el.disabled = !hasKey; });
    });
    $('useGeminiToggle').checked = hasKey && state.settings.useGemini !== false;
    const hint = document.querySelector('#geminiOptions [data-key-hint]');
    if (hint) hint.textContent = hasKey ? 'Falls back to free dictionaries if Gemini is unavailable.' : 'Add and save an API key above to turn this on.';
  }

  let geminiHealth = null; // null | {ok:true, model} | {ok:false, message}
  function renderGeminiBadge() {
    const badge = $('geminiStatusBadge');
    badge.classList.remove('is-ok', 'is-bad');
    syncGeminiControls();
    if (!geminiReady()) { badge.textContent = 'not set'; return; }
    if (!geminiHealth) { badge.textContent = 'saved'; return; }
    if (geminiHealth.ok) { badge.textContent = 'connected'; badge.classList.add('is-ok'); }
    else { badge.textContent = 'error'; badge.classList.add('is-bad'); }
  }

  async function saveAndTestGemini() {
    const key = $('geminiKeyInput').value.trim();
    state.settings.geminiApiKey = key;
    saveState();
    updateNetworkPill();
    const out = $('geminiTestResult');
    geminiHealth = null;
    if (!key) { out.textContent = 'Key cleared. Lookups use free dictionaries.'; out.style.color = 'var(--text-muted)'; renderGeminiBadge(); return; }
    if (!API.isOnline(state.settings)) { out.textContent = 'Saved. Go online to test the key.'; renderGeminiBadge(); return; }
    out.textContent = 'Testing connection…';
    out.style.color = 'var(--text-muted)';
    const btn = $('saveGeminiKeyBtn');
    btn.disabled = true;
    try {
      const r = await API.testGemini(state.settings);
      geminiHealth = { ok: true, model: r.model };
      populateModelSelect(r.models);
      out.textContent = `✓ Connected · ${r.model} · answered in ${(r.ms / 1000).toFixed(1)}s` + (r.chosen ? '' : ` · fastest of ${r.verified.length} working model${r.verified.length === 1 ? '' : 's'}`);
      out.style.color = 'var(--success)';
      showToast('Gemini connected.', 'success');
    } catch (e) {
      geminiHealth = { ok: false, message: e.message };
      out.textContent = '✕ ' + (e.message || 'Could not reach Gemini.');
      out.style.color = 'var(--danger)';
    } finally {
      btn.disabled = false;
      renderGeminiBadge();
    }
  }

  // =========================================================================
  // 15. BULK ADD
  // =========================================================================
  let bulkRunning = false;
  function openBulkAdd() {
    $('bulkCategorySelect').innerHTML = state.categories.map(c => `<option value="${h(c)}">${h(c)}</option>`).join('');
    $('bulkCategorySelect').value = state.categories.includes('General') ? 'General' : state.categories[0];
    $('bulkProgress').classList.add('hidden');
    openOverlay('bulkAddModal');
    setTimeout(() => $('bulkAddInput').focus(), 60);
  }

  async function runBulkAdd() {
    if (bulkRunning) return;
    const words = Array.from(new Set(splitList($('bulkAddInput').value).map(w => w.toLowerCase()))).slice(0, 100);
    if (!words.length) { showToast('Paste some words first.', 'error'); return; }
    bulkRunning = true;
    const cat = $('bulkCategorySelect').value || 'General';
    const fixSpelling = $('bulkFixSpelling').checked;
    const log = $('bulkLog');
    const bar = $('bulkProgressBar');
    $('bulkProgress').classList.remove('hidden');
    log.innerHTML = '';
    $('bulkStartBtn').disabled = true;
    let added = 0;
    for (let i = 0; i < words.length; i++) {
      if (!isOverlayOpen('bulkAddModal')) break;
      let w = words[i];
      const line = document.createElement('div');
      line.textContent = `… ${w}`;
      line.style.color = 'var(--text-muted)';
      log.appendChild(line);
      log.scrollTop = log.scrollHeight;
      let r = await API.enrich(w, state.settings, { libraryWords: libraryWords() });
      if (fixSpelling && (r.notFound || (r.didYouMean && r.didYouMean.length && !r.meanings.length)) && r.didYouMean && r.didYouMean[0]) {
        w = r.didYouMean[0];
        r = await API.enrich(w, state.settings, { libraryWords: libraryWords() });
      }
      if (r.notFound || !r.meanings.length) {
        line.textContent = `✕ ${words[i]} — not found${r.didYouMean && r.didYouMean.length ? ` (did you mean ${r.didYouMean[0]}?)` : ''}`;
        line.style.color = 'var(--danger)';
      } else {
        const res = upsertWord({ word: r.word, syllables: r.syllables, ipa: r.ipa, synonyms: r.synonyms, antonyms: r.antonyms, tip: r.tip, etymology: r.etymology, audioUrl: r.audioUrl, meanings: r.meanings.slice(0, 2), categories: [cat] }, { mergeCategories: true });
        added += res.isNew ? 1 : 0;
        line.textContent = `${res.isNew ? '✓' : '↻'} ${r.word}${r.word.toLowerCase() !== words[i] ? ` (from "${words[i]}")` : ''} · ${r.source}`;
        line.style.color = res.isNew ? 'var(--success)' : 'var(--text-secondary)';
      }
      bar.style.width = `${Math.round(((i + 1) / words.length) * 100)}%`;
    }
    bulkRunning = false;
    $('bulkStartBtn').disabled = false;
    renderActiveView();
    if (added) { showToast(`Added ${added} new word${added === 1 ? '' : 's'}.`, 'success'); FX.confetti({ count: 60 + added * 4 }); }
  }

  // =========================================================================
  // 16. DRAWER, CONFIRM, IMPORT & EXPORT
  // =========================================================================
  function openProfileDrawer() {
    $('profReviewedCount').textContent = state.stats.totalReviewed || 0;
    $('profQuizCount').textContent = state.stats.quizzesCompleted || 0;
    $('profBestStreak').textContent = Math.max(computeStreak(), state.stats.bestStreak || 0) + 'd';
    $('sessionHistoryList').innerHTML = state.sessionHistory.length
      ? state.sessionHistory.slice(0, 15).map(s => `
          <div class="elevated rounded-lg p-2.5 text-xs space-y-0.5">
            <div class="flex items-center justify-between font-mono-code text-[10px]" style="color:var(--text-muted);"><span>${h(s.type)}</span><span>${h(s.timestamp)}</span></div>
            <div style="color:var(--text-secondary);">${h(s.summary)}</div>
          </div>`).join('')
      : `<p class="text-xs" style="color:var(--text-muted);">No sessions yet.</p>`;
    openOverlay('profileDrawer');
    drawHeatmap($('heatmapDrawer'));
  }

  function openConfirmModal(title, message, onConfirm) {
    $('confirmTitle').textContent = title;
    $('confirmMessage').textContent = message;
    confirmCallback = onConfirm;
    openOverlay('confirmModal');
    setTimeout(() => $('confirmCancelBtn').focus(), 40);
  }

  function downloadFile(content, filename, type) {
    const blob = new Blob([content], { type });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url; a.download = filename;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
  function downloadJson(obj, filename) { downloadFile(JSON.stringify(obj, null, 2), filename, 'application/json'); }
  function exportableState() { const copy = JSON.parse(JSON.stringify(state)); delete copy.settings.geminiApiKey; return copy; }

  function exportCsv() {
    const esc = v => `"${String(v == null ? '' : v).replace(/"/g, '""')}"`;
    const rows = [['Word', 'Syllables', 'IPA', 'Meaning', 'Example', 'Synonyms', 'Antonyms', 'Tip', 'Notes', 'Categories', 'Added', 'Mastery', 'Starred']];
    state.words.forEach(w => rows.push([
      w.word, w.syllables, w.ipa,
      w.meanings.map(m => `(${m.pos}) ${m.def}`).join(' | '),
      w.meanings.map(m => m.example).filter(Boolean).join(' | '),
      w.synonyms.join(', '), w.antonyms.join(', '), w.tip, w.notes, w.categories.join(', '), w.addedDate, masteryMeta(w.mastery).label, w.starred ? 'yes' : ''
    ]));
    downloadFile('﻿' + rows.map(r => r.map(esc).join(',')).join('\r\n'), `lexicon-${todayISO()}.csv`, 'text/csv;charset=utf-8');
    showToast('CSV downloaded — import into Sheets, Excel or Anki.', 'success');
  }

  function handleImportFile(file, isFullProfile = false) {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const data = JSON.parse(reader.result);
        if (isFullProfile && data.words && data.settings) {
          const key = state.settings.geminiApiKey;
          state = { ...defaultState(), ...data, settings: { ...defaultState().settings, ...data.settings, geminiApiKey: data.settings.geminiApiKey || key } };
          state.words = state.words.map(normalizeWord);
          state.deletedKeys = state.deletedKeys || {};
          SRS.removeDemoProgress(state);
          state.words.forEach(SRS.migrate);
          saveState(); applyTheme(); updateNetworkPill(); renderActiveView();
          showToast('Profile restored.', 'success');
          return;
        }
        const raw = Array.isArray(data.words) ? data.words : (Array.isArray(data) ? data : null);
        if (!raw) { showToast('Invalid JSON backup.', 'error'); return; }
        const normalized = raw.map(w => {
          const text = (w.word || w.base || '').trim();
          if (!text) return null;
          return normalizeWord({
            ...w, word: text, addedDate: w.addedDate || w.addedOn || todayISO(),
            meanings: (w.meanings || []).map(m => ({ pos: (m.pos || 'noun').toLowerCase(), def: m.def || m.definition || '', example: m.example || (Array.isArray(m.examples) ? (m.examples[0] || '') : '') })),
            categories: Array.isArray(w.categories) && w.categories.length ? w.categories : ['General']
          });
        }).filter(Boolean);
        normalized.forEach(SRS.migrate);
        if (($('importMethodSelect').value || 'merge') === 'replace') {
          state.words = normalized;
          state.activityLog = {};
          normalized.forEach(w => { if (w.addedDate) state.activityLog[w.addedDate] = (state.activityLog[w.addedDate] || 0) + 1; });
          if (Array.isArray(data.categories)) state.categories = data.categories;
        } else {
          const set = new Set(state.words.map(w => w.word.toLowerCase()));
          normalized.forEach(w => {
            if (set.has(w.word.toLowerCase())) return;
            state.words.push(w); set.add(w.word.toLowerCase());
            if (w.addedDate) state.activityLog[w.addedDate] = (state.activityLog[w.addedDate] || 0) + 1;
          });
          if (Array.isArray(data.categories)) data.categories.forEach(c => { if (!state.categories.includes(c)) state.categories.push(c); });
        }
        saveState(); renderActiveView(); showToast(`Imported ${normalized.length} words.`, 'success');
      } catch (_) { showToast('Could not read that JSON file.', 'error'); }
    };
    reader.readAsText(file);
  }

  // =========================================================================
  // 17. EVENT BINDING
  // =========================================================================
  function on(id, ev, fn) { const el = $(id); if (el) el.addEventListener(ev, fn); }

  function bindEvents() {
    // Global delegated actions
    document.addEventListener('click', e => {
      const t = e.target;
      const openW = t.closest('[data-open-word]');
      if (openW && !t.closest('[data-speak]')) { const w = state.words.find(x => x.id === openW.dataset.openWord); if (w) openEditor({ word: w }); return; }
      const sp = t.closest('[data-speak]');
      if (sp) { speakWord(sp.dataset.speak); return; }
    });

    document.querySelectorAll('.nav-item[data-tab]').forEach(btn => btn.addEventListener('click', () => switchTab(btn.dataset.tab)));
    document.querySelectorAll('.mobile-tab-btn[data-mobile-tab]').forEach(btn => btn.addEventListener('click', () => {
      if (btn.dataset.mobileTab === 'more') openOverlay('mobileMoreSheet');
      else switchTab(btn.dataset.mobileTab);
    }));
    document.querySelectorAll('.sheet-nav-btn[data-sheet-tab]').forEach(btn => btn.addEventListener('click', () => switchTab(btn.dataset.sheetTab)));
    on('closeMobileSheetBtn', 'click', () => closeOverlay('mobileMoreSheet'));
    // Click on backdrop closes any overlay
    document.querySelectorAll('.overlay').forEach(ov => ov.addEventListener('click', e => {
      if (e.target === ov && ov.id !== 'confirmModal') {
        if (ov.id === 'quickAddModal') closeEditor(); else closeOverlay(ov.id);
      }
    }));

    // ---- Composer ----
    const inlineInput = $('inlineWordInput');
    inlineAC = createAutocomplete(inlineInput, $('inlineSuggest'), {
      shouldSuggest: q => !(inline.loading || (inline.result && inline.result.word.toLowerCase() === q.toLowerCase())),
      onPick: word => { $('inlineClearBtn').classList.remove('hidden'); runInlineEnrich(word); },
      onExact: q => {
        clearTimeout(autoLookupTimer);
        if (inline.result && inline.result.word.toLowerCase() === q.toLowerCase()) return;
        autoLookupTimer = setTimeout(() => { if (inlineInput.value.trim() === q) runInlineEnrich(q); }, 900);
      }
    });
    inlineInput.addEventListener('input', () => {
      const val = inlineInput.value.trim();
      $('inlineClearBtn').classList.toggle('hidden', !val);
      clearTimeout(autoLookupTimer);
      if (inline.result && inline.result.word.toLowerCase() !== val.toLowerCase()) collapseInline();
      if (val) inlineAC.update(); else { inlineAC.close(); collapseInline(); }
      setInlineAction();
    });
    inlineInput.addEventListener('focus', () => { if (inlineInput.value.trim() && !inline.result) inlineAC.update(); });
    inlineInput.addEventListener('keydown', e => {
      if (inlineAC.handleKey(e)) return;
      if (e.key === 'Enter') {
        e.preventDefault();
        const val = inlineInput.value.trim();
        if (inline.result && inline.result.word.toLowerCase() === val.toLowerCase()) saveInlineWord();
        else if (val.length >= 2) runInlineEnrich(val);
      } else if (e.key === 'Escape') resetInlineCapture();
    });
    on('inlineActionBtn', 'click', () => {
      const val = inlineInput.value.trim();
      if (inline.result && inline.result.word.toLowerCase() === val.toLowerCase()) saveInlineWord();
      else if (val.length >= 2) runInlineEnrich(val);
      else inlineInput.focus();
    });
    on('inlineClearBtn', 'click', () => { resetInlineCapture(); inlineInput.focus(); });
    on('inlineListenBtn', 'click', () => { if (inline.result) speakWord(inline.result.word); });
    on('inlineCustomizeBtn', 'click', () => { if (inline.result) openEditor({ result: inline.result, selected: inline.selected, category: inline.category }); });
    $('inlineResultBody').addEventListener('click', e => {
      const pick = e.target.closest('[data-imidx]');
      if (pick) {
        const i = Number(pick.dataset.imidx);
        inline.selected.has(i) ? inline.selected.delete(i) : inline.selected.add(i);
        inline.touched = true;
        renderInlineEnrichResult();
        setInlineAction();
        return;
      }
      if (e.target.closest('[data-use-ai]') && inline.aiReady) { useInlineResult(inline.aiReady, true); return; }
      const cat = e.target.closest('[data-icat]');
      if (cat) { inline.category = cat.dataset.icat; renderInlineEnrichResult(); return; }
      const dym = e.target.closest('[data-dym]');
      if (dym) { inlineInput.value = dym.dataset.dym; runInlineEnrich(dym.dataset.dym, 'auto', { autocorrect: false }); return; }
      const inst = e.target.closest('[data-search-instead]');
      if (inst) { inlineInput.value = inst.dataset.searchInstead; runInlineEnrich(inst.dataset.searchInstead, 'auto', { autocorrect: false }); return; }
      const src = e.target.closest('[data-source]');
      if (src) {
        if (src.dataset.source === 'gemini' && !geminiReady()) { showToast('Add your Gemini API key in Settings first.'); switchTab('settings'); setTimeout(() => $('geminiKeyInput').focus(), 200); return; }
        runInlineEnrich(inline.result ? inline.result.word : inlineInput.value, src.dataset.source, { autocorrect: false });
        return;
      }
      if (e.target.closest('[data-inline-act="own"]')) openEditor({ result: inline.result, selected: new Set(), category: inline.category });
    });
    document.querySelectorAll('.inline-try').forEach(btn => btn.addEventListener('click', () => {
      inlineInput.value = btn.dataset.quickTry;
      $('inlineClearBtn').classList.remove('hidden');
      runInlineEnrich(btn.dataset.quickTry);
    }));

    // ---- Openers ----
    on('openQuickAddBar', 'click', () => openEditor());
    on('sidebarNewWordBtn', 'click', () => openEditor());
    on('vocabAddBtn', 'click', () => openEditor());
    on('mobDueBtn', 'click', () => switchTab('review'));
    on('viewAllVocabBtn', 'click', () => switchTab('vocabulary'));
    on('bulkAddBtn', 'click', openBulkAdd);
    on('openBulkAddInline', 'click', openBulkAdd);
    $('wotdCard').addEventListener('click', e => {
      const b = e.target.closest('[data-wotd]');
      if (!b) return;
      if (b.dataset.wotd === 'next') { wotdOffset++; renderWordOfTheDay(); }
      if (b.dataset.wotd === 'listen') speakWord(b.dataset.word);
      if (b.dataset.wotd === 'add') {
        const e2 = OFFLINE_DICTIONARY[b.dataset.word];
        upsertWord({ word: b.dataset.word, syllables: e2.syllables, ipa: e2.ipa, meanings: e2.meanings.map(m => ({ ...m })), synonyms: e2.synonyms.slice(), tip: e2.tip, categories: [state.categories.includes(e2.category) ? e2.category : 'General'] });
        FX.burstFrom(b, 36);
        renderActiveView();
        showToast(`Saved "${cap(b.dataset.word)}"`, 'success');
      }
    });

    // ---- Top bar ----
    on('toggleInspectorBtn', 'click', () => { state.settings.showInspector = state.settings.showInspector === false; saveState(); applyInspectorVisibility(); setTimeout(() => { chartSignature = ''; renderCharts(); }, 50); });
    on('themeToggleBtn', 'click', () => { FX.transition(() => { state.settings.theme = state.settings.theme === 'dark' ? 'light' : 'dark'; applyTheme(); }); saveState(); });
    on('networkStatusPill', 'click', () => {
      state.settings.simulateOffline = !state.settings.simulateOffline;
      saveState(); updateNetworkPill();
      showToast(state.settings.simulateOffline ? 'Offline mode — using the built-in lexicon.' : 'Online mode.');
    });
    window.addEventListener('online', updateNetworkPill);
    window.addEventListener('offline', updateNetworkPill);
    window.addEventListener('resize', debounce(() => { syncAllMorphPills(); renderCharts(); }, 150));
    document.querySelectorAll('.tf-btn').forEach(btn => btn.addEventListener('click', () => {
      state.settings.chartRange = Number(btn.dataset.range); saveState(); renderCharts(); syncAllMorphPills();
    }));

    // ---- Vocabulary ----
    const rerenderVocab = () => { vocabLimit = 40; renderVocabulary(); hydrateIcons($('vocabGrid')); };
    on('vocabSearchInput', 'input', debounce(rerenderVocab, 120));
    ['vocabCategoryFilter', 'vocabPosFilter', 'vocabSortSelect'].forEach(id => on(id, 'change', rerenderVocab));
    on('vocabStarFilter', 'click', () => { vocabStarOnly = !vocabStarOnly; rerenderVocab(); });
    on('loadStarterBtn', 'click', () => window.LexiconExtras.openPacks());
    on('packsBtn', 'click', () => window.LexiconExtras.openPacks());
    $('vocabMore').addEventListener('click', e => { if (e.target.closest('[data-vocab-more]')) { vocabLimit += 40; renderVocabulary(); hydrateIcons($('vocabGrid')); } });
    $('vocabGrid').addEventListener('click', e => {
      if (e.target.closest('[data-vocab-empty-add]')) { openEditor(); return; }
      const btn = e.target.closest('[data-action]');
      if (!btn) return;
      const word = state.words.find(x => x.id === btn.dataset.id);
      if (!word) return;
      const a = btn.dataset.action;
      if (a === 'open') { if (word.meanings.length) window.LexiconExtras.openWord(word.word); else openEditor({ word }); }
      if (a === 'listen') speakWord(word.word);
      if (a === 'star') toggleStar(word, btn);
      if (a === 'edit') openEditor({ word });
      if (a === 'delete') deleteWord(word);
    });

    // ---- Review ----
    const rebuildReview = () => { state.settings.reviewScope = $('reviewScopeSelect').value; buildReviewDeck(); renderReview(); hydrateIcons($('reviewStage')); applyFocusMode(); };
    bindCardSwipe($('reviewStage'));
    ['reviewCategoryFilter', 'reviewPosFilter', 'reviewScopeSelect'].forEach(id => on(id, 'change', rebuildReview));
    on('reviewSearchInput', 'input', debounce(rebuildReview, 200));
    on('restartReviewBtn', 'click', rebuildReview);
    $('reviewStage').addEventListener('click', e => {
      const b = e.target.closest('[data-review]');
      if (!b) return;
      const w = currentReviewWord();
      const a = b.dataset.review;
      if (a === 'done') { reviewSession = null; state.savedReview = null; switchTab('dashboard'); return; }
      if (a === 'everything') { $('reviewScopeSelect').value = 'all'; rebuildReview(); applyFocusMode(); return; }
      if (!w) return;
      if (a === 'listen') speakWord(w.word);
      else if (a === 'star') toggleStar(w, b);
      else if (a === 'reveal') revealCard();
      else if (a === 'skip') { reviewSession.index++; reviewSession.revealed = false; state.savedReview = reviewSession; saveState(); renderReview('slide-next'); applyFocusMode(); }
      else if (a === 'again-card') finishReviewCard(w, SRS.AGAIN);
      else if (a === 'got') finishReviewCard(w, SRS.GOOD);
      else if (a === 'easy') finishReviewCard(w, SRS.EASY);
      hydrateIcons($('reviewStage'));
    });

    // ---- Quiz ----
    ['quizCategoryFilter', 'quizPosFilter'].forEach(id => on(id, 'change', () => { renderQuiz(); hydrateIcons($('quizStage')); }));
    on('quizSearchInput', 'input', debounce(() => renderQuiz(), 200));
    $('quizStage').addEventListener('click', e => {
      const mode = e.target.closest('[data-quiz-mode]');
      if (mode) { state.settings.quizMode = mode.dataset.quizMode; saveState(); renderQuiz(); return; }
      const opt = e.target.closest('.quiz-opt-btn');
      if (opt && !quizSession.answered) { answerQuiz(opt.dataset.optId); return; }
      const b = e.target.closest('[data-quiz]');
      if (!b) return;
      const a = b.dataset.quiz;
      if (a === 'restore') { state.reportedQuizIds = []; saveState(); renderQuiz(); showToast('Restored reported questions.', 'success'); }
      if (a === 'start') {
        const m = state.settings.quizMode || 'def2word';
        const eligible = buildQuizQuestions(m);
        const len = $('quizLengthSelect').value;
        quizSession = { mode: m, questions: len === 'all' ? eligible : eligible.slice(0, Number(len)), index: 0, correct: 0, missedIds: [], answered: null };
        state.savedQuiz = quizSession; saveState(); renderQuiz();
      }
      if (a === 'retry') { quizSession = { mode: quizSession.mode, questions: buildQuizQuestions(quizSession.mode || 'def2word', quizSession.missedIds), index: 0, correct: 0, missedIds: [], answered: null }; state.savedQuiz = quizSession; saveState(); renderQuiz(); }
      if (a === 'new') { quizSession = null; state.savedQuiz = null; saveState(); renderQuiz(); }
      if (a === 'listen') speakWord(quizSession.questions[quizSession.index].answer);
      if (a === 'check') answerQuiz($('spellInput').value);
      if (a === 'report') {
        const q = quizSession.questions[quizSession.index];
        if (!state.reportedQuizIds.includes(q.wordId)) state.reportedQuizIds.push(q.wordId);
        advanceQuizQuestion();
        showToast('Question reported & excluded.');
      }
      if (a === 'skip' || a === 'next') advanceQuizQuestion();
      hydrateIcons($('quizStage'));
      applyFocusMode();
    });
    $('quizStage').addEventListener('keydown', e => {
      if (e.target.id === 'spellInput' && e.key === 'Enter') { e.preventDefault(); e.stopPropagation(); if (e.target.value.trim()) answerQuiz(e.target.value); }
    });

    // ---- Recap & categories ----
    on('recapQuickFilter', 'change', () => { $('recapDatePicker').value = ''; renderRecap(); hydrateIcons($('recapList')); });
    on('recapDatePicker', 'change', () => { renderRecap(); hydrateIcons($('recapList')); });
    const createCategory = () => {
      const inp = $('newCategoryInput');
      const val = inp.value.trim();
      if (!val) return;
      if (state.categories.some(c => c.toLowerCase() === val.toLowerCase())) { showToast('Category already exists.', 'error'); return; }
      state.categories.push(val); inp.value = ''; saveState(); renderActiveView(); showToast(`Created "${val}".`, 'success');
    };
    on('createCategoryBtn', 'click', createCategory);
    on('newCategoryInput', 'keydown', e => { if (e.key === 'Enter') createCategory(); });
    $('categoriesList').addEventListener('click', e => {
      const ren = e.target.closest('[data-cat-rename]');
      const del = e.target.closest('[data-cat-delete]');
      const open = e.target.closest('[data-cat-open]');
      if (ren) {
        renamingCategoryName = ren.dataset.catRename;
        $('renameCategoryInput').value = renamingCategoryName;
        openOverlay('renameModal');
        setTimeout(() => $('renameCategoryInput').select(), 50);
      } else if (del) {
        const name = del.dataset.catDelete;
        openConfirmModal('Delete category', `Delete "${name}"? Its words are kept (moved to "Uncategorized" if they have no other category).`, () => {
          state.categories = state.categories.filter(c => c !== name);
          state.words.forEach(w => { w.categories = w.categories.filter(c => c !== name); if (!w.categories.length) w.categories = ['Uncategorized']; w.updatedAt = Date.now(); });
          saveState(); renderActiveView(); showToast(`Deleted "${name}".`);
        });
      } else if (open) {
        switchTab('vocabulary');
        $('vocabCategoryFilter').value = open.dataset.catOpen;
        renderVocabulary(); hydrateIcons($('vocabGrid'));
      }
    });
    const doRename = () => {
      const next = $('renameCategoryInput').value.trim();
      if (!next || !renamingCategoryName) return;
      state.categories = state.categories.map(c => c === renamingCategoryName ? next : c);
      state.words.forEach(w => { w.categories = w.categories.map(c => c === renamingCategoryName ? next : c); });
      saveState(); closeOverlay('renameModal'); renderActiveView(); showToast(`Renamed to "${next}".`, 'success');
    };
    on('renameCancelBtn', 'click', () => closeOverlay('renameModal'));
    on('renameSaveBtn', 'click', doRename);
    on('renameCategoryInput', 'keydown', e => { if (e.key === 'Enter') doRename(); });

    // ---- Editor ----
    const quickInput = $('quickWordInput');
    editorAC = createAutocomplete(quickInput, $('quickSuggest'), {
      shouldSuggest: q => !(editorBusy || (draft && draft.lookedUp === q.toLowerCase())),
      onPick: () => editorLookup('auto')
    });
    on('closeQuickAddBtn', 'click', closeEditor);
    on('cancelQuickAddBtn', 'click', closeEditor);
    quickInput.addEventListener('input', () => {
      $('saveQuickWordBtn').disabled = !quickInput.value.trim();
      if (quickInput.value.trim()) editorAC.update(); else editorAC.close();
      if (draft && !draft.word && quickInput.value.trim()) { /* typing a fresh word */ }
    });
    quickInput.addEventListener('keydown', e => {
      if (editorAC.handleKey(e)) return;
      if (e.key === 'Enter' && !(e.metaKey || e.ctrlKey)) {
        e.preventDefault();
        const val = quickInput.value.trim();
        if (draft && draft.lookedUp && draft.lookedUp === val.toLowerCase() && draft.meanings.length) saveEditor();
        else if (val.length >= 2) editorLookup('auto');
      }
    });
    on('quickLookupBtn', 'click', () => editorLookup('auto'));
    on('startBlankBtn', 'click', () => {
      draft = draft || emptyDraft();
      draft.word = quickInput.value.trim();
      draft.meanings.push({ pos: 'noun', def: '', example: '', on: true, origin: 'Yours' });
      renderEditor();
      if (!draft.word) quickInput.focus();
      else { const t = document.querySelector('#resMeaningsList textarea'); if (t) t.focus(); }
    });
    $('quickTryChips').addEventListener('click', e => { const c = e.target.closest('[data-try]'); if (c) { quickInput.value = c.dataset.try; editorLookup('auto'); } });
    on('resListenBtn', 'click', () => speakWord(quickInput.value.trim()));
    on('editorStarBtn', 'click', () => { if (!draft) return; draft.starred = !draft.starred; $('editorStarBtn').setAttribute('aria-pressed', String(draft.starred)); FX.replayClass($('editorStarBtn'), 'star-pop'); });
    on('saveQuickWordBtn', 'click', saveEditor);
    on('deleteFromEditorBtn', 'click', () => {
      const w = draft && state.words.find(x => x.id === draft.id);
      if (!w) return;
      closeEditor();
      deleteWord(w);
    });
    on('addMeaningBtn', 'click', () => {
      readEditorFieldsIntoDraft();
      draft.meanings.push({ pos: (draft.meanings[draft.meanings.length - 1] || {}).pos || 'noun', def: '', example: '', on: true, origin: 'Yours' });
      renderEditorMeanings(); hydrateIcons($('resMeaningsList'));
      const ts = document.querySelectorAll('#resMeaningsList textarea[data-field="def"]');
      if (ts.length) ts[ts.length - 1].focus();
    });
    on('selectNoneMeaningsBtn', 'click', () => {
      const allOff = draft.meanings.every(m => !m.on);
      draft.meanings.forEach(m => { m.on = allOff; });
      $('selectNoneMeaningsBtn').textContent = allOff ? 'Unselect all' : 'Select all';
      renderEditorMeanings(); hydrateIcons($('resMeaningsList'));
    });
    const mList = $('resMeaningsList');
    mList.addEventListener('input', e => {
      const card = e.target.closest('[data-idx]');
      const field = e.target.dataset.field;
      if (!card || !field || !draft) return;
      const m = draft.meanings[Number(card.dataset.idx)];
      m[field] = e.target.value;
      if (m.origin && m.origin !== 'Yours' && m.origin !== 'Saved' && !/edited/.test(m.origin)) { m.origin += ' · edited'; card.querySelector('.origin-tag').textContent = m.origin; }
      if (!m.on && e.target.value.trim()) { m.on = true; card.classList.add('is-checked'); }
      if (e.target.tagName === 'TEXTAREA') autoGrow(e.target);
      $('editorMeaningCount').textContent = `· ${draft.meanings.filter(x => x.on).length} of ${draft.meanings.length} kept`;
    });
    mList.addEventListener('click', e => {
      const b = e.target.closest('[data-act]');
      if (!b || !draft) return;
      const act = b.dataset.act;
      if (act === 'add') { $('addMeaningBtn').click(); return; }
      const card = b.closest('[data-idx]');
      const i = Number(card.dataset.idx);
      if (act === 'toggle') { draft.meanings[i].on = !draft.meanings[i].on; card.classList.toggle('is-checked', draft.meanings[i].on); b.setAttribute('aria-pressed', String(draft.meanings[i].on)); $('editorMeaningCount').textContent = `· ${draft.meanings.filter(x => x.on).length} of ${draft.meanings.length} kept`; return; }
      if (act === 'remove') { draft.meanings.splice(i, 1); renderEditorMeanings(); hydrateIcons(mList); return; }
      if (act === 'up' && i > 0) { [draft.meanings[i - 1], draft.meanings[i]] = [draft.meanings[i], draft.meanings[i - 1]]; renderEditorMeanings(); hydrateIcons(mList); return; }
      if (act === 'ai-example') runAiAssist('example', i, b);
      if (act === 'ai-simplify') runAiAssist('simplify', i, b);
    });
    $('quickAddModal').addEventListener('click', e => {
      const ai = e.target.closest('[data-ai="mnemonic"]');
      if (ai) { runAiAssist('mnemonic', null, ai); return; }
      const src = e.target.closest('#editorSourceChips [data-source]');
      if (src) {
        const s = src.dataset.source;
        if (s === 'blank') { $('startBlankBtn').click(); return; }
        if (s === 'gemini' && !geminiReady()) { showToast('Add your Gemini API key in Settings first.'); return; }
        editorLookup(s);
        return;
      }
      const dym = e.target.closest('#editorDidYouMean [data-dym]');
      if (dym) { quickInput.value = dym.dataset.dym; editorLookup('auto', { autocorrect: false }); return; }
      const inst = e.target.closest('#editorNotice [data-search-instead]');
      if (inst) { quickInput.value = inst.dataset.searchInstead; draft.lookedUp = ''; editorLookup('auto', { autocorrect: false }); return; }
      const cat = e.target.closest('[data-cat-pick]');
      if (cat && draft) {
        const c = cat.dataset.catPick;
        draft.categories = draft.categories.includes(c) ? draft.categories.filter(x => x !== c) : [...draft.categories, c];
        renderEditorCategories();
      }
    });
    $('quickAddModal').addEventListener('keydown', e => {
      if (e.target.id === 'editorNewCategory' && e.key === 'Enter') {
        e.preventDefault();
        const val = e.target.value.trim();
        if (!val) return;
        if (!state.categories.includes(val)) { state.categories.push(val); saveState(); }
        if (!draft.categories.includes(val)) draft.categories.push(val);
        renderEditorCategories();
        const inp = $('editorNewCategory'); if (inp) inp.focus();
        return;
      }
      if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) { e.preventDefault(); saveEditor(); }
    });

    // ---- Bulk ----
    on('closeBulkAddBtn', 'click', () => closeOverlay('bulkAddModal'));
    on('bulkCancelBtn', 'click', () => closeOverlay('bulkAddModal'));
    on('bulkStartBtn', 'click', runBulkAdd);

    // ---- Settings ----
    on('simulateOfflineToggle', 'change', e => { state.settings.simulateOffline = e.target.checked; saveState(); updateNetworkPill(); });
    on('useGeminiToggle', 'change', e => { state.settings.useGemini = e.target.checked; saveState(); updateNetworkPill(); });
    on('motionToggle', 'change', e => { state.settings.motion = e.target.checked; saveState(); applyMotion(); });
    on('saveGeminiKeyBtn', 'click', saveAndTestGemini);
    on('geminiKeyInput', 'keydown', e => { if (e.key === 'Enter') saveAndTestGemini(); });
    on('toggleKeyVisibility', 'click', () => {
      const i = $('geminiKeyInput');
      const show = i.type === 'password';
      i.type = show ? 'text' : 'password';
      const b = $('toggleKeyVisibility');
      b.innerHTML = icon(show ? 'eye-off' : 'eye');
    });
    on('geminiModelSelect', 'change', e => { state.settings.geminiModel = e.target.value; saveState(); showToast(`Model: ${e.target.value === 'auto' ? 'Auto' : e.target.value}`); });
    on('clearLookupCacheBtn', 'click', () => { API.clearCache(); showToast('Lookup cache cleared.', 'success'); });
    on('saveGoalBtn', 'click', () => {
      const val = Math.max(1, Math.min(50, Number($('dailyGoalInput').value) || 5));
      state.settings.dailyGoal = val; saveState(); updateGlobalBadges(); renderCharts(); showToast(`Daily goal set to ${val}.`, 'success');
    });
    on('sessionMinutesSelect', 'change', e => { state.settings.sessionMinutes = Number(e.target.value); saveState(); showToast(`Sessions are now about ${e.target.value} minutes.`, 'success'); });
    on('weeklyGoalSelect', 'change', e => { state.settings.weeklyGoal = Number(e.target.value); saveState(); showToast(`Weekly goal: ${plural(state.settings.weeklyGoal, 'day')}.`, 'success'); });
    on('voiceSelect', 'change', e => { state.settings.voiceURI = e.target.value; saveState(); });
    on('speedSelect', 'change', e => { state.settings.speechRate = Number(e.target.value); saveState(); });
    document.querySelectorAll('.vg-btn, .vg-settings-btn').forEach(btn => btn.addEventListener('click', () => {
      state.settings.voiceGender = btn.dataset.voiceGender;
      state.settings.voiceURI = 'auto';
      saveState(); populateVoices();
      showToast(`Voice: ${btn.dataset.voiceGender === 'male' ? 'Male' : 'Female'}.`);
    }));
    on('googleRhythmToggle', 'change', e => { state.settings.googleRhythm = e.target.checked; saveState(); });
    on('refreshVoicesBtn', 'click', () => { populateVoices(); showToast('Voices refreshed.'); });
    on('previewVoiceBtn', 'click', () => speakWord($('previewWordInput').value.trim() || 'ephemeral'));
    on('stopVoiceBtn', 'click', () => { if ('speechSynthesis' in window) window.speechSynthesis.cancel(); });

    // ---- Backup ----
    on('exportJsonBtn', 'click', () => { downloadJson({ words: state.words, categories: state.categories, exportedAt: new Date().toISOString() }, `lexicon-backup-${todayISO()}.json`); showToast('Backup downloaded.', 'success'); });
    on('exportCsvBtn', 'click', exportCsv);
    on('exportFullProfileBtn', 'click', () => { downloadJson(exportableState(), `lexicon-profile-${todayISO()}.json`); showToast('Full profile downloaded.', 'success'); });
    on('importJsonInput', 'change', e => { handleImportFile(e.target.files[0], false); e.target.value = ''; });
    on('resetDemoBtn', 'click', () => { const missing = buildStarterWords().filter(w => !findWord(w.word));
      missing.forEach(w => { delete state.deletedKeys[w.word.toLowerCase()]; state.words.push(w); });
      saveState(); renderActiveView();
      showToast(missing.length ? `Added ${plural(missing.length, 'starter word')}.` : 'The starter words are already in your library.', 'success'); });
    on('clearAllDataBtn', 'click', () => openConfirmModal('Clear all vocabulary', 'Remove all saved words from this browser? Export a backup first if needed.', () => {
      const now = Date.now();
      state.words.forEach(w => { state.deletedKeys[w.word.toLowerCase()] = now; });
      state.words = []; reviewSession = null; quizSession = null; state.savedReview = null; state.savedQuiz = null;
      saveState(); renderActiveView(); showToast('All vocabulary cleared.');
    }));

    // ---- Drawer & confirm ----
    on('profileDrawerBtn', 'click', openProfileDrawer);
    on('closeProfileDrawerBtn', 'click', () => closeOverlay('profileDrawer'));
    on('resumeSavedReviewBtn', 'click', () => { closeOverlay('profileDrawer'); switchTab('review'); });
    on('resumeSavedQuizBtn', 'click', () => { closeOverlay('profileDrawer'); switchTab('quiz'); });
    on('drawerExportProfileBtn', 'click', () => { downloadJson(exportableState(), `lexicon-profile-${todayISO()}.json`); showToast('Profile exported.', 'success'); });
    on('drawerRestoreProfileInput', 'change', e => { handleImportFile(e.target.files[0], true); e.target.value = ''; closeOverlay('profileDrawer'); });
    on('confirmCancelBtn', 'click', () => { closeOverlay('confirmModal'); confirmCallback = null; });
    on('confirmOkBtn', 'click', () => { const cb = confirmCallback; confirmCallback = null; closeOverlay('confirmModal'); if (cb) cb(); });
    on('openShortcutsBtn', 'click', () => openOverlay('shortcutsModal'));
    on('closeShortcutsBtn', 'click', () => closeOverlay('shortcutsModal'));

    // ---- Today, progress, focus mode ----
    document.addEventListener('click', e => {
      const sheet = e.target.closest('[data-word-sheet]');
      if (sheet && !e.target.closest('[data-speak]')) { window.LexiconExtras.openWord(sheet.dataset.wordSheet); return; }
      if (e.target.closest('[data-exit-focus]')) { switchTab('dashboard'); return; }
      const filt = e.target.closest('[data-toggle-filters]');
      if (filt) {
        const bar = $(filt.dataset.toggleFilters);
        const open = bar.classList.toggle('is-open');
        filt.setAttribute('aria-expanded', String(open));
        return;
      }
      const t = e.target.closest('[data-today]');
      if (!t) return;
      const X = window.LexiconExtras, S = window.LexiconSession;
      ({ start: () => S.start(), more: () => S.start({ more: true }), packs: () => X.openPacks(), story: () => X.openStory(), quiz: () => switchTab('quiz'), cards: () => switchTab('review'), challenge: () => X.createChallenge(), share: () => X.shareWeek() }[t.dataset.today] || (() => {}))();
    });

    // ---- Keyboard ----
    let gPrefix = 0;
    document.addEventListener('keydown', e => {
      const editorOpen = isOverlayOpen('quickAddModal');
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        if (editorOpen) closeEditor();
        else if (activeTab === 'dashboard' && !anyOverlayOpen()) $('inlineWordInput').focus();
        else openEditor();
        return;
      }
      if (e.key === 'Escape' && overlayStack.length) {
        const top = overlayStack[overlayStack.length - 1];
        if (top === 'quickAddModal') closeEditor(); else closeOverlay(top);
        if (top === 'confirmModal') confirmCallback = null;
        return;
      }
      if (e.key === 'Escape' && document.body.classList.contains('focus-mode')) { switchTab('dashboard'); return; }
      const tag = (document.activeElement && document.activeElement.tagName || '').toLowerCase();
      if (tag === 'input' || tag === 'textarea' || tag === 'select' || anyOverlayOpen() || e.metaKey || e.ctrlKey || e.altKey) return;

      if (gPrefix && Date.now() - gPrefix < 900) {
        const map = { t: 'dashboard', v: 'vocabulary', r: 'review', q: 'quiz', p: 'progress', d: 'recap', c: 'categories', s: 'settings', b: 'backup' };
        gPrefix = 0;
        if (map[e.key]) { e.preventDefault(); switchTab(map[e.key]); return; }
      }
      if (e.key === 'g') { gPrefix = Date.now(); return; }
      if (e.key === '/') { e.preventDefault(); if (activeTab === 'dashboard') $('inlineWordInput').focus(); else openEditor(); return; }
      if (e.key === '?') { e.preventDefault(); openOverlay('shortcutsModal'); return; }

      if (activeTab === 'review') {
        const w = currentReviewWord();
        if (!w) return;
        if (e.key === ' ' && !reviewSession.revealed) { e.preventDefault(); revealCard(); hydrateIcons($('reviewStage')); }
        else if (e.key.toLowerCase() === 'l') speakWord(w.word);
        else if (reviewSession.revealed && ['1', '2', '3'].includes(e.key)) { finishReviewCard(w, [SRS.AGAIN, SRS.GOOD, SRS.EASY][e.key - 1]); hydrateIcons($('reviewStage')); }
      }
      if (activeTab === 'quiz' && quizSession && quizSession.index < quizSession.questions.length) {
        const q = quizSession.questions[quizSession.index];
        if (e.key.toLowerCase() === 'l' && q.mode === 'spelling') { speakWord(q.answer); return; }
        if (!quizSession.answered && q.mode !== 'spelling') {
          const idx = { '1': 0, '2': 1, '3': 2, '4': 3, a: 0, b: 1, c: 2, d: 3 }[e.key.toLowerCase()];
          if (idx !== undefined && q.options[idx]) answerQuiz(q.options[idx].id);
        } else if (quizSession.answered && e.key === 'Enter') { e.preventDefault(); advanceQuizQuestion(); }
      }
    });

    if ('speechSynthesis' in window) window.speechSynthesis.onvoiceschanged = populateVoices;
  }

  // =========================================================================
  // 18. CLOUD AUTH, SYNC UI, STATS & FEEDBACK
  // =========================================================================
  let popupThumbedUp = false;

  function renderAuthUI(user) {
    const firstName = user ? (user.displayName || user.email || 'Account').split(' ')[0] : '';
    $('topAuthLabel').textContent = user ? firstName : 'Sign in';
    const topAvatar = $('topAuthAvatar');
    const topIcon = $('topAuthIcon');
    if (user && user.photoURL) {
      topAvatar.innerHTML = `<img src="${h(user.photoURL)}" alt="" class="w-4 h-4 rounded-full object-cover" referrerpolicy="no-referrer" />`;
      topAvatar.classList.remove('hidden');
      if (topIcon) topIcon.classList.add('hidden');
    } else {
      topAvatar.classList.add('hidden');
      if (topIcon) topIcon.classList.remove('hidden');
    }
    $('drawerUserAvatar').innerHTML = user ? (user.photoURL ? `<img src="${h(user.photoURL)}" alt="" class="w-8 h-8 rounded-full object-cover" referrerpolicy="no-referrer" />` : h(firstName.charAt(0).toUpperCase())) : 'G';
    $('drawerUserName').textContent = user ? (user.displayName || 'Google User') : 'Not signed in';
    $('drawerUserEmail').textContent = user ? (user.email || '') : 'Sign in to sync phone & PC';
    $('drawerGoogleSignInBtn').classList.toggle('hidden', !!user);
    $('drawerSyncNowBtn').classList.toggle('hidden', !user);
    $('drawerSignOutBtn').classList.toggle('hidden', !user);
    $('mobileDrawerUserLabel').textContent = user ? (user.displayName || user.email || 'Signed in') : 'Local notebook';
    $('mobileDrawerSyncLabel').textContent = user ? (user.email || 'Cloud sync active') : 'Sign in to sync phone & PC';
    $('mobileDrawerSignInBtn').classList.toggle('hidden', !!user);
    $('mobileDrawerSignOutBtn').classList.toggle('hidden', !user);
    $('sheetAccountName').textContent = user ? (user.displayName || 'Google User') : 'Not signed in';
    $('sheetAccountEmail').textContent = user ? (user.email || 'Synced') : 'Sync across phone & PC';
    $('sheetSignInBtn').classList.toggle('hidden', !!user);
    $('sheetSignOutBtn').classList.toggle('hidden', !user);
  }

  function renderSyncStatus(status) {
    const pill = $('syncStatusPill');
    const map = { synced: ['synced', 'var(--success)'], syncing: ['syncing…', 'var(--text-primary)'], offline: ['offline', 'var(--warning)'] };
    const [text, color] = map[status] || ['local', 'var(--text-muted)'];
    pill.textContent = text;
    pill.style.color = color;
  }

  function renderPublicStats(m) {
    FX.countTo($('statVisitsCount'), Number(m.visits || 1), { format: v => v.toLocaleString() });
    FX.countTo($('statUsersCount'), Number(m.signedInUsers || 0), { format: v => v.toLocaleString() });
    FX.countTo($('statThumbsCount'), Number(m.thumbsUp || 0), { format: v => v.toLocaleString() });
    if (m.userThumbedUp) { popupThumbedUp = true; $('footerThumbsBtn').style.color = 'var(--success)'; }
  }

  function updatePopupThumbUI() {
    const btn = $('popupThumbBtn');
    btn.style.background = popupThumbedUp ? 'var(--success-soft)' : 'transparent';
    btn.style.borderColor = popupThumbedUp ? 'var(--success)' : 'var(--border)';
    btn.style.color = popupThumbedUp ? 'var(--success)' : 'var(--text-secondary)';
    $('popupThumbLabel').textContent = popupThumbedUp ? 'Thumbs up added ✓' : 'Give a Thumbs Up';
  }

  function openFeedbackPopup() { $('feedbackPopup').classList.remove('hidden'); updatePopupThumbUI(); hydrateIcons($('feedbackPopup')); }
  function closeFeedbackPopup(markDismissed) {
    $('feedbackPopup').classList.add('hidden');
    if (markDismissed) { try { localStorage.setItem('lexicon_feedback_dismissed', '1'); } catch (_) {} }
  }

  function bindCloudAndFeedbackEvents() {
    const signIn = async () => {
      if (!window.LexiconCloud) return;
      const res = await window.LexiconCloud.signInWithGoogle();
      if (res.ok) showToast('Signed in · syncing your library…', 'success');
      else if (res.error) showToast(res.error, 'error');
    };
    const signOut = async () => { if (window.LexiconCloud) { await window.LexiconCloud.signOut(); showToast('Signed out · local words kept safely.'); } };
    on('googleAuthTopBtn', 'click', () => { if (window.LexiconCloud && window.LexiconCloud.getUser()) openProfileDrawer(); else signIn(); });
    on('drawerGoogleSignInBtn', 'click', signIn);
    on('drawerSyncNowBtn', 'click', () => { if (window.LexiconCloud) { window.LexiconCloud.scheduleSync(state, true); showToast('Sync started.', 'success'); } });
    on('drawerSignOutBtn', 'click', signOut);
    on('sheetSignInBtn', 'click', () => { closeOverlay('mobileMoreSheet'); signIn(); });
    on('sheetSignOutBtn', 'click', () => { closeOverlay('mobileMoreSheet'); signOut(); });
    on('mobileDrawerSignInBtn', 'click', signIn);
    on('mobileDrawerSignOutBtn', 'click', signOut);

    on('footerThumbsBtn', 'click', async e => {
      if (!window.LexiconCloud) return;
      const res = await window.LexiconCloud.toggleThumbsUp();
      popupThumbedUp = true;
      updatePopupThumbUI();
      if (!res.alreadyDone) FX.burstFrom(e.currentTarget, 30);
      showToast(res.alreadyDone ? 'You already gave a thumbs up — thanks!' : 'Thanks for the thumbs up!', 'success');
    });
    on('openFeedbackBtn', 'click', openFeedbackPopup);
    on('closeFeedbackBtn', 'click', () => closeFeedbackPopup(true));
    on('dismissFeedbackBtn', 'click', () => closeFeedbackPopup(true));
    on('popupThumbBtn', 'click', () => { popupThumbedUp = !popupThumbedUp; updatePopupThumbUI(); });
    on('submitFeedbackBtn', 'click', async () => {
      const comment = $('feedbackCommentInput').value.trim();
      if (!popupThumbedUp && !comment) { showToast('Tap thumbs up or write a quick note first.'); return; }
      if (window.LexiconCloud) await window.LexiconCloud.submitFeedback(comment, popupThumbedUp);
      $('feedbackCommentInput').value = '';
      closeFeedbackPopup(true);
      showToast('Thank you for your feedback!', 'success');
    });
    setTimeout(() => {
      try {
        const m = window.LexiconCloud ? window.LexiconCloud.getLocalMetrics() : {};
        if (!localStorage.getItem('lexicon_feedback_dismissed') && !m.feedbackSent && !anyOverlayOpen()) openFeedbackPopup();
      } catch (_) {}
    }, 90000);
  }

  // =========================================================================
  // 19. BOOT
  // =========================================================================
  function boot() {
    const dl = document.createElement('datalist');
    dl.id = 'posOptions';
    dl.innerHTML = POS_OPTIONS.map(p => `<option value="${p}"></option>`).join('');
    document.body.appendChild(dl);
    $('reviewScopeSelect').value = state.settings.reviewScope || 'due';

    if (!$('reviewScopeSelect').value) $('reviewScopeSelect').value = 'due';
    applyMotion();
    bindEvents();
    bindCloudAndFeedbackEvents();
    applyTheme();
    applyInspectorVisibility();
    updateNetworkPill();
    populateVoices();
    renderActiveView();
    setTimeout(() => {
      syncAllMorphPills();
      if (activeTab === 'dashboard' && window.innerWidth >= 1024 && !anyOverlayOpen()) $('inlineWordInput').focus({ preventScroll: true });
    }, 80);

    if (window.LexiconCloud) {
      window.LexiconCloud.init({
        onAuthChange: renderAuthUI,
        onSyncStatus: renderSyncStatus,
        onStatsUpdate: renderPublicStats,
        onRemoteState: mergeRemoteState,
        getLocalState: () => state
      });
    }
    if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost')) {
      window.addEventListener('load', () => navigator.serviceWorker.register('./sw.js').catch(() => {}));
    }
  }

  /** What session.js and extras.js may use. `state` must always be re-read. */
  window.LexiconApp = {
    get state() { return state; },
    $, h, icon, cap, todayISO, saveState, findWord, upsertWord, addPackWord, addSentence, recordActivity,
    speak: speakWord, showToast, openOverlay, closeOverlay, switchTab, renderActiveView, openEditor, geminiReady, downloadFile,
    isOnline: () => API.isOnline(state.settings),
    askGemini: (prompt, schema, opts) => API.ask(state.settings, prompt, schema, opts),
    lookupInComposer(word) {
      switchTab('dashboard');
      $('inlineWordInput').value = word;
      $('inlineClearBtn').classList.remove('hidden');
      $('inlineWordInput').scrollIntoView({ block: 'center' });
      runInlineEnrich(word);
    },
    FX, API, SRS, PACKS, OFFLINE_DICTIONARY
  };

  // The other scripts are deferred too, so they have run by DOMContentLoaded.
  document.addEventListener('DOMContentLoaded', () => {
    boot();
    window.LexiconExtras.handleIncoming();
    window.LexiconExtras.maybeOnboard();
    window.LexiconExtras.refreshReminderMeta();
  });
})();
