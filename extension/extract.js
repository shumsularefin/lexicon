const APP_URL = 'https://lexicon-prc.web.app/';
const MAX_WORD = 60;
const MAX_SENTENCE = 300;

// Cuts at a word boundary where possible.
function clip(text, max) {
  if (text.length <= max) return text;
  const cut = text.slice(0, max);
  const space = cut.lastIndexOf(' ');
  return (space > max / 2 && text[max] !== ' ' ? cut.slice(0, space) : cut).trim();
}

function cleanWord(text) {
  const word = String(text || '').replace(/\s+/g, ' ').replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}\p{M}]+$/gu, '');
  return clip(word, MAX_WORD);
}

function buildUrl(text, sentence) {
  const word = cleanWord(text);
  if (!word) return APP_URL;
  const from = clip(String(sentence || '').replace(/\s+/g, ' ').trim(), MAX_SENTENCE);
  // toWellFormed: encodeURIComponent throws on half of a surrogate pair.
  return `${APP_URL}#add=${encodeURIComponent(word.toWellFormed())}`
    + (from ? `&from=${encodeURIComponent(from.toWellFormed())}` : '');
}

// Runs inside the page, so it must not use anything defined outside itself.
// Returns {word, sentence}; sentence is '' when there is no useful context.
function extractSelection() {
  const LIMIT = 300;
  const BREAK = '\u0000'; // marks a paragraph boundary inside the collected text
  const ALWAYS_ABBR = new Set(('mr mrs ms mx dr prof st mt sgt capt lt col gen gov sen rep rev hon pres vs cf ca approx '
    + 'e.g i.e viz dept jan feb mar apr jun jul aug sep sept oct nov dec').split(' '));
  const BEFORE_NUMBER = new Set('no nos fig figs p pp vol ch sec eq art'.split(' '));

  // Is the full stop at `dot` part of an abbreviation rather than a sentence end?
  function isAbbreviation(text, dot, next) {
    const token = (text.slice(Math.max(0, dot - 20), dot).match(/[\p{L}.]+$/u) || [''])[0];
    const lower = token.toLowerCase();
    if (ALWAYS_ABBR.has(lower)) return true;
    if (BEFORE_NUMBER.has(lower)) return /\d/.test(next);
    // Initials and dotted acronyms: "J. Smith", "U.S. Army".
    return /^(\p{Lu}\.)*\p{Lu}$/u.test(token) && token !== 'I';
  }

  function sentenceAround(text, start, end) {
    let from = 0;
    let to = text.length;
    const marks = /\u0000|[。！？]+[」』”’）]*|[.!?…]+["'”’»)\]]*(?=[\s\u0000])/gu;
    for (let m; (m = marks.exec(text));) {
      const after = m.index + m[0].length;
      if (m[0] !== BREAK && !/^[。！？]/.test(m[0])) {
        const next = (text.slice(after).match(/^\s*["'“‘«([]*(.)/su) || ['', ''])[1];
        if (/\p{Ll}/u.test(next)) continue; // "Really?" she asked.
        if (m[0] === '.' && isAbbreviation(text, m.index, next)) continue;
      }
      if (after <= start) from = after;
      else if (m.index >= end || after >= end) { to = m[0] === BREAK ? m.index : after; break; }
      else if (m[0] === BREAK) { to = m.index; break; } // selection runs into the next paragraph
    }
    const raw = text.slice(from, to);
    const lead = raw.length - raw.trimStart().length;
    return { sentence: raw.trim(), at: Math.max(0, start - from - lead) };
  }

  // Keeps the part around the word when a sentence is longer than the limit.
  function fit(sentence, at, length) {
    const squash = s => s.replace(/\s+/g, ' ');
    at = squash(sentence.slice(0, at)).length;
    sentence = squash(sentence);
    if (sentence.length <= LIMIT) return sentence;
    const room = LIMIT - 2;
    let from = Math.max(0, Math.min(at - Math.floor((room - Math.min(length, room)) / 2), sentence.length - room));
    let to = Math.min(sentence.length, from + room);
    if (from > 0) { const s = sentence.indexOf(' ', from); if (s >= 0 && s < at) from = s + 1; }
    if (to < sentence.length) { const s = sentence.lastIndexOf(' ', to); if (s >= at + length) to = s; }
    return (from > 0 ? '…' : '') + sentence.slice(from, to).trim() + (to < sentence.length ? '…' : '');
  }

  function result(word, text, start, end) {
    word = word.replace(/\s+/g, ' ').trim();
    if (!word || start < 0) return { word, sentence: '' };
    while (start < end && /\s/.test(text[start])) start++;
    while (end > start && /\s/.test(text[end - 1])) end--;
    const { sentence, at } = sentenceAround(text, start, end);
    const fitted = fit(sentence, at, end - start);
    const bare = s => s.replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
    return { word, sentence: bare(fitted) === bare(word) ? '' : fitted };
  }

  const field = document.activeElement;
  if (field && (field.tagName === 'TEXTAREA' || (field.tagName === 'INPUT' && /^(text|search)$/.test(field.type)))
    && field.selectionEnd > field.selectionStart) {
    const { value, selectionStart, selectionEnd } = field;
    return result(value.slice(selectionStart, selectionEnd), value.replace(/\n/g, BREAK), selectionStart, selectionEnd);
  }

  const selection = window.getSelection();
  if (!selection || !selection.rangeCount || selection.isCollapsed) return { word: '', sentence: '' };
  const range = selection.getRangeAt(0);

  const isInline = el => /^(inline|contents|ruby)/.test(getComputedStyle(el).display);
  let block = range.startContainer.nodeType === 1 ? range.startContainer : range.startContainer.parentElement;
  while (block && block !== document.body && isInline(block) && block.parentElement) block = block.parentElement;
  if (!block) return { word: selection.toString().trim(), sentence: '' };

  let text = '';
  let start = -1;
  let end = -1;
  (function collect(node) {
    for (const child of node.childNodes) {
      if (child.nodeType === 3) {
        if (range.intersectsNode(child)) {
          const s = child === range.startContainer ? range.startOffset : 0;
          const e = child === range.endContainer ? range.endOffset : child.data.length;
          if (e > s && child.data.slice(s, e).trim()) {
            if (start < 0) start = text.length + s;
            end = text.length + e;
          }
        }
        text += child.data;
      } else if (child.nodeType === 1) {
        if (/^(SCRIPT|STYLE|NOSCRIPT|TEMPLATE|SELECT|TEXTAREA|RT|RP)$/.test(child.tagName)) continue;
        if (child.tagName === 'BR') { text += /\n\s*$/.test(text) ? BREAK : '\n'; continue; }
        if (child.tagName === 'SUP' && /^\s*\[[^\]]*\]\s*$/.test(child.textContent)) continue; // footnote markers
        const style = getComputedStyle(child);
        if (style.display === 'none' || style.visibility === 'hidden') continue;
        const inline = isInline(child);
        if (!inline) text += BREAK;
        collect(child);
        if (!inline) text += BREAK;
      }
    }
  })(block);
  return result(selection.toString(), text, start, end);
}
