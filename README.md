# Lexicon — Learn words that stay with you

A fast, offline-first vocabulary app for desktop and mobile. Save words you meet, understand them, and review each one just before you would forget it.

## Features
- **Smart capture** — as-you-type autocomplete (your library, built-in lexicon, Datamuse) with keyboard navigation (↑ ↓ Tab ↵).
- **Spelling correction** — Google-style "Showing results for *separate* · search instead for *seperate*", plus "Did you mean…?" chips.
- **Multiple definition sources** — Gemini AI, Free Dictionary, Wiktionary, WordNet and an offline lexicon. Don't like a definition? Switch source with one click or open Google.
- **Full manual editor** — every field is editable: rewrite any definition, add your own meanings, untick all suggestions, reorder, add synonyms/antonyms, memory tips, personal notes, multiple categories and a star.
- **Gemini AI** — key is tested on save with clear errors (invalid key, referrer restriction, quota), auto-picks an available Flash model, caches results so quota isn't wasted, and adds ✨ "simpler definition", "new example" and "memory trick" helpers. The key never leaves your device (it is stripped from cloud sync and exports).
- **Daily session** — one "Start today" button: due words first, a couple of new ones, missed words come back before the end, and a clear finish.
- **Adaptive schedule** — FSRS-style memory model (stability and difficulty per word). Quizzes feed the same schedule; a memory bar shows how well each word is sticking.
- **Kind streaks** — one rest day a week never breaks a streak, and there is a weekly goal.
- **Practice** — full-screen flashcards (swipe or keys 1–3), three quiz modes, writing your own sentences and short stories made from your words (feedback and new stories use your Gemini key).
- **Word packs and connections** — curated starter packs, shared roots, families and easily confused words.
- **Progress** — week view, memory distribution, 7-day review forecast, activity chart and heatmap, shareable week image.
- **Capture anywhere** — browser extension (`extension/`) and Android share target save a word with the sentence you found it in.
- **Challenges and reminders** — challenge a friend with a link (no account, nothing stored on a server); opt-in daily reminder through your calendar or, on supported browsers, a notification.
- **Library tools** — bulk add (with auto-fixed spelling), starred filter, undo delete, CSV/Anki + JSON export, Google sign-in sync across devices (deletions sync too).

## Structure
- `public/index.html` — App layout (desktop rail + mobile dock)
- `src/main.css` — Stylesheet entry (imports `app.css`, `session.css`, `extras.css`) → built to `public/css/app.css`
- `public/js/srs.js` — Review schedule, memory strength, streaks (pure functions, unit-tested)
- `public/js/packs.js` — Word packs, roots and confusable words
- `public/js/session.js` — The daily session
- `public/js/extras.js` — Onboarding, packs, word sheet, stories, sharing, challenges, reminders, incoming links
- `public/sw.js` — Offline cache and reminder notifications
- `public/js/dictionary.js` — Embedded offline lexicon, syllabifier & IPA estimator
- `public/js/lexapi.js` — Lookup engine: autocomplete, spell-check, dictionary providers, Gemini client & cache
- `public/js/app.js` — UI, state, editor, review, quiz, charts
- `public/js/fx.js` — Motion helpers (confetti, count-up numbers, view transitions)
- `public/js/cloud.js` — Firebase auth & sync (SDK lazy-loaded after first paint)
- `public/js/icons.js` — Generated icon subset (only the icons used)
- `tools/build-icons.mjs` — Generates `icons.js` from `lucide-static`
- `tools/build-extension.sh` — Packs `extension/` into `public/lexicon-extension.zip`

## Develop
```bash
npm install
npm run build      # builds public/css/app.css + public/js/icons.js
npm test           # schedule, content and release checks
npm run serve      # http://localhost:5173
```
While editing styles, run `npm run watch:css`. Built files are committed, so `public/` is always deployable as-is.

## Deploy
**Each release:** raise `VERSION` in `public/sw.js` and every `?v=` in `public/index.html` together (`npm test` checks that they match), so nobody runs a new page with old cached scripts.

Pushing to `main` runs `.github/workflows/firebase-hosting-merge.yml`, which builds and deploys to Firebase Hosting (`lexicon-prc`). Manual deploy:
```bash
npm run build
firebase deploy --only hosting
```
