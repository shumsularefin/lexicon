// Lexicon service worker. Pages are network-first (fresh deploys show up
// immediately), static assets are stale-while-revalidate.
// VERSION must match the ?v= query that index.html puts on its scripts and CSS.
const VERSION = '9';
const CACHE_NAME = 'lexicon-v' + VERSION;
const META_CACHE = 'lexicon-meta'; // reminder settings written by the page; survives updates
const META_KEY = '/__lexicon_meta';
const REMINDER_TAG = 'lexicon-reminder';
const SHELL = '/index.html';
const START_URL = '/?start=1';

const SCRIPTS = ['srs', 'dictionary', 'packs', 'icons', 'lexapi', 'fx', 'cloud', 'app', 'session', 'extras'];
const ASSETS = [
  '/',
  SHELL,
  '/manifest.json',
  '/icon.svg',
  '/icons/icon-192.png',
  '/icons/icon-512.png',
  '/icons/maskable-512.png',
  '/icons/apple-touch-icon.png',
  `/css/app.css?v=${VERSION}`,
  ...SCRIPTS.map(name => `/js/${name}.js?v=${VERSION}`)
];

const isHtml = res => (res.headers.get('content-type') || '').includes('text/html');
const cacheable = res => res.status === 200 && res.type === 'basic' && !res.redirected;
// Hosting answers unknown paths with index.html and a 200, so a missing
// script would otherwise be stored as HTML.
const cacheableAsset = res => cacheable(res) && !isHtml(res);

async function precache() {
  const cache = await caches.open(CACHE_NAME);
  await Promise.all(ASSETS.map(async url => {
    const res = await fetch(url, { cache: 'reload' });
    const page = url === '/' || url === SHELL;
    if (!(page ? cacheable(res) && isHtml(res) : cacheableAsset(res))) throw new Error('Could not precache ' + url);
    await cache.put(url, res);
  }));
}

self.addEventListener('install', event => {
  event.waitUntil(precache().then(() => self.skipWaiting()));
});

self.addEventListener('activate', event => {
  event.waitUntil(
    caches.keys()
      .then(keys => Promise.all(keys.filter(k => k !== CACHE_NAME && k !== META_CACHE).map(k => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

const store = (key, copy) => caches.open(CACHE_NAME).then(cache => cache.put(key, copy)).catch(() => {});
const lookup = key => caches.open(CACHE_NAME).then(cache => cache.match(key));

self.addEventListener('fetch', event => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin || url.pathname.startsWith('/__/') || url.pathname.endsWith('.zip')) return;

  if (req.mode === 'navigate') {
    event.respondWith(
      fetch(req)
        .then(res => {
          // Clone before returning: the page starts reading the body right away.
          if (cacheable(res) && isHtml(res)) event.waitUntil(store(SHELL, res.clone()));
          return res;
        })
        .catch(() => lookup(SHELL).then(cached => cached || Response.error()))
    );
    return;
  }

  const network = fetch(req).then(res => {
    if (cacheableAsset(res)) event.waitUntil(store(req, res.clone()));
    return res;
  });
  event.waitUntil(network.catch(() => {}));
  event.respondWith(lookup(req).then(cached => cached || network));
});

// ---- Daily reminder ----

const pad = n => String(n).padStart(2, '0');

// Pure: what to do at local time `now`. Returns null or {date, title, body}.
function reminderFor(meta, now) {
  if (!meta || !meta.on || !/^\d{2}:\d{2}$/.test(meta.time || '')) return null;
  const date = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
  if (`${pad(now.getHours())}:${pad(now.getMinutes())}` < meta.time) return null;
  if (meta.lastActive === date || meta.lastNotified === date) return null;
  const due = Math.max(0, Math.floor(Number(meta.due) || 0));
  const body = due === 0 ? 'A new word is waiting whenever you like.'
    : due === 1 ? '1 word is ready to revisit. It only takes a moment.'
    : `${due} words are ready to revisit. A few minutes is plenty.`;
  return { date, title: 'Ready for a quick session?', body };
}

async function readMeta() {
  try {
    const res = await (await caches.open(META_CACHE)).match(META_KEY);
    return res ? await res.json() : null;
  } catch (e) {
    return null;
  }
}

async function checkReminder(now = new Date()) {
  const reminder = reminderFor(await readMeta(), now);
  if (!reminder) return false;
  await self.registration.showNotification(reminder.title, {
    body: reminder.body,
    icon: '/icons/icon-192.png',
    badge: '/icons/icon-192.png',
    tag: REMINDER_TAG,
    data: { url: START_URL }
  });
  // Re-read so a setting the page changed meanwhile is not overwritten.
  const meta = { ...(await readMeta()), lastNotified: reminder.date };
  await (await caches.open(META_CACHE)).put(META_KEY, new Response(JSON.stringify(meta), {
    headers: { 'Content-Type': 'application/json' }
  }));
  return true;
}

self.addEventListener('periodicsync', event => {
  if (event.tag === REMINDER_TAG) event.waitUntil(checkReminder());
});

async function openSession() {
  const target = new URL(START_URL, self.location.origin).href;
  const windows = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
  for (const client of windows) {
    try {
      const focused = await client.focus();
      if (await focused.navigate(target)) return;
    } catch (e) { /* a page this worker does not control cannot be navigated */ }
  }
  await self.clients.openWindow(target);
}

self.addEventListener('notificationclick', event => {
  event.notification.close();
  event.waitUntil(openSession());
});
