# Lexicon — Focused Offline-First Vocabulary App

A clean, fast desktop & mobile web app for capturing and mastering new words.

## Features
- **Smart capture** — as-you-type autocomplete (your library, built-in lexicon, Datamuse) with keyboard navigation (↑ ↓ Tab ↵).
- **Spelling correction** — Google-style "Showing results for *separate* · search instead for *seperate*", plus "Did you mean…?" chips.
- **Multiple definition sources** — Gemini AI, Free Dictionary, Wiktionary, WordNet and an offline lexicon. Don't like a definition? Switch source with one click or open Google.
- **Full manual editor** — every field is editable: rewrite any definition, add your own meanings, untick all suggestions, reorder, add synonyms/antonyms, memory tips, personal notes, multiple categories and a star.
- **Gemini AI** — key is tested on save with clear errors (invalid key, referrer restriction, quota), auto-picks an available Flash model, caches results so quota isn't wasted, and adds ✨ "simpler definition", "new example" and "memory trick" helpers. The key never leaves your device (it is stripped from cloud sync and exports).
- **Practice** — spaced-repetition flashcards with flip animation and three quiz modes (definition → word, word → definition, listen & spell).
- **Progress** — daily goal ring, streaks, SVG learning-peaks chart, 16-week activity heatmap, word of the day, confetti on milestones.
- **Library tools** — bulk add (with auto-fixed spelling), starred filter, undo delete, CSV/Anki + JSON export, Google sign-in sync across devices (deletions sync too).

## Structure
- `public/index.html` — App layout (desktop rail + mobile dock)
- `src/app.css` — Stylesheet source (Tailwind + custom design system & animations) → built to `public/css/app.css`
- `public/js/dictionary.js` — Embedded offline lexicon, syllabifier & IPA estimator
- `public/js/lexapi.js` — Lookup engine: autocomplete, spell-check, dictionary providers, Gemini client & cache
- `public/js/app.js` — UI, state, editor, review, quiz, charts
- `public/js/fx.js` — Motion helpers (confetti, count-up numbers, view transitions)
- `public/js/cloud.js` — Firebase auth & sync (SDK lazy-loaded after first paint)
- `public/js/icons.js` — Generated icon subset (only the icons used)
- `tools/build-icons.mjs` — Generates `icons.js` from `lucide-static`

## Develop
```bash
npm install
npm run build      # builds public/css/app.css + public/js/icons.js
npm run serve      # http://localhost:5173
```
While editing styles, run `npm run watch:css`. Built files are committed, so `public/` is always deployable as-is.

## Deploy
Pushing to `main` runs `.github/workflows/firebase-hosting-merge.yml`, which builds and deploys to Firebase Hosting (`lexicon-prc`). Manual deploy:
```bash
npm run build
firebase deploy --only hosting
```
