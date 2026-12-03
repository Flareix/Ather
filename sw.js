// The app's service worker (the Service worker card, cards/service-worker.md; its pre-mortem: premortems/premortem_2026-11-15_1233_v74.41_service-worker/).
// The build script writes it out as sw.js beside the build, with the build's own version filled in for the placeholder below.
// The page comes from the network whenever there is one, the stored copy only when there isn't (p.SW1, p.SW11, p.SW14); a new worker takes
// over at once (p.SW2); one store per build, the others deleted (p.SW6); only the app's own files and its fonts are stored, everything else
// (GitHub's API above all) passes through untouched (p.SW3, p.SW9, p.SW13).
const BUILD = '74.161';   // fixed: this build's own version, written in at build time (one worker per build)
const STORE = 'aether-quests-' + BUILD;
const FONTS = ["https://fonts.googleapis.com/", "https://fonts.gstatic.com/"];   // the font addresses the app's head names, written in by the build script from src/00-head.html
const HOME = new URL('./', self.location.href).pathname;   // this worker's own folder: nothing outside it is handled (p.SW15)
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', e => e.waitUntil((async () => {
  try { for (const k of await caches.keys()) if (k.startsWith('aether-quests-') && k !== STORE) await caches.delete(k); } catch (err) {}
  await self.clients.claim();
  storeOpenPages();   // not awaited: the takeover never waits on the network, or every request would wait behind it (p.SW19)
})()));
async function storeOpenPages() {   // the pages open now, stored once the worker is in charge (p.SW1's other side)
  let store = null; try { store = await caches.open(STORE); } catch (err) { return; }   // none when storage is refused (p.SW18)
  for (const c of await self.clients.matchAll({ type: 'window' })) {
    const u = new URL(c.url); u.hash = ''; u.search = '';   // stored under the address without its query (p.SW21)
    if (u.origin !== self.location.origin || !u.pathname.startsWith(HOME)) continue;
    const ctl = new AbortController(), limit = setTimeout(() => ctl.abort(), 15000);   // fixed: a time limit on each request here, so none is held forever
    try { const res = await fetch(u.href, { cache: 'no-store', signal: ctl.signal }); if (res.ok) await store.put(u.href, res); } catch (err) {} finally { clearTimeout(limit); }
  }
}
self.addEventListener('fetch', e => {
  const r = e.request; if (r.method !== 'GET') return;
  const u = new URL(r.url), own = u.origin === self.location.origin && u.pathname.startsWith(HOME), font = FONTS.some(f => r.url.startsWith(f));
  if (!own && !font) return;   // not the app's own file nor its fonts: passed through, never stored
  e.respondWith((async () => {
    let store = null;
    try { store = await caches.open(STORE); } catch (err) {}   // a store that can't open (storage refused) never takes the page down (p.SW18)
    const keyed = new URL(r.url); keyed.search = ''; keyed.hash = '';   // one entry per file, whatever its query (p.SW21)
    try {
      const res = await fetch(r);
      if (store && res && res.ok) store.put(keyed.href, res.clone()).catch(() => {});   // only an answer that is ok is stored, never an opaque one, which counts far above its size against the site's room (p.SW20); a store that fails or is full changes nothing
      return res;
    } catch (err) {
      const kept = store ? await store.match(r, { ignoreSearch: true }).catch(() => null) : null;
      if (kept) return kept;
      throw err;
    }
  })());
});
