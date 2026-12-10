'use strict';
const CACHE = 'camp-race-1ade8834410802dd';
const ASSETS = [
  "/race",
  "/race.webmanifest",
  "/assets/race/base.css",
  "/assets/race/race.css",
  "/assets/race/install.js",
  "/assets/race/sound.js",
  "/assets/race/model.js",
  "/assets/race/race.js",
  "/assets/upi/qrcode.js",
  "/assets/race/icons/icon-192.png",
  "/assets/race/icons/icon-512.png",
  "/assets/race/icons/apple-touch-icon.png",
  "/assets/race/camp-race-offline"
];
const ALLOWED = new Set(ASSETS);
const DOCUMENTS = new Set(['/race', '/race/', '/race.html', '/race/index.html']);
const SINGLE_FILE = '/assets/race/camp-race-offline';
async function complete(cache) {
  return (await Promise.all(ASSETS.map(url => cache.match(url)))).every(Boolean);
}
async function inlineShell(cache) {
  const saved = await cache.match(SINGLE_FILE);
  if (!saved) return null;
  const headers = new Headers(saved.headers);
  // The downloadable edition is a complete app, not a download when used as a recovery shell.
  for (const name of ['Content-Disposition', 'Content-Encoding', 'Content-Length']) headers.delete(name);
  headers.set('Content-Type', 'text/html; charset=utf-8');
  return new Response(await saved.text(), { status:200, headers });
}
async function shell() {
  const cache = await caches.open(CACHE);
  if (await complete(cache)) return cache.match('/race');
  const saved = await inlineShell(cache);
  if (saved) return saved;
  // Retain one previous self-contained edition so updates can recover without mixing script versions.
  const previous = (await caches.keys()).filter(name => name.startsWith('camp-race-') && name !== CACHE).reverse();
  for (const name of previous) {
    const fallback = await inlineShell(await caches.open(name));
    if (fallback) return fallback;
  }
  return null;
}
async function prepare() {
  const cache = await caches.open(CACHE);
  if (!(await shell())) {
    const missing = [];
    for (const url of ASSETS) if (!(await cache.match(url))) missing.push(new Request(url, { cache:'reload' }));
    try { await cache.addAll(missing); } catch { /* Report the actual saved state below. */ }
  }
  return { type:'OFFLINE_STATUS', ready:Boolean(await shell()), complete:await complete(cache), version:CACHE };
}
self.addEventListener('install', event => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE);
    await cache.addAll(ASSETS.map(url => new Request(url, { cache:'reload' })));
    await self.skipWaiting();
  })());
});
self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    const previous = (await caches.keys()).filter(name => name.startsWith('camp-race-') && name !== CACHE);
    for (const name of previous.slice(0, -1)) await caches.delete(name);
    await self.clients.claim();
  })());
});
self.addEventListener('message', event => {
  if (event.data?.type !== 'PREPARE_OFFLINE' || !event.ports[0]) return;
  event.waitUntil(prepare().then(result => event.ports[0].postMessage(result)).catch(() => event.ports[0].postMessage({type:'OFFLINE_STATUS',ready:false,version:CACHE})));
});
self.addEventListener('fetch', event => {
  if (event.request.method !== 'GET') return;
  const url = new URL(event.request.url);
  if (url.origin !== self.location.origin) return;
  if (event.request.mode === 'navigate' && DOCUMENTS.has(url.pathname)) {
    event.respondWith((async () => {
      const saved = await shell();
      if (saved) return saved;
      try { return await fetch(event.request); }
      catch { return new Response('<!doctype html><html lang="en"><meta name="viewport" content="width=device-width"><title>CampRace offline setup</title><h1>CampRace needs to finish saving</h1><p>Connect once and reload CampRace. Wait for Ready offline before disconnecting.</p><p><a href="/race">Reload CampRace</a></p></html>', {status:200,headers:{'Content-Type':'text/html; charset=utf-8','X-Robots-Tag':'noindex'}}); }
    })());
    return;
  }
  let key = url.pathname;
  if (key === '/race.html') key = '/race';
  if (key === '/assets/race/camp-race-offline.html') key = SINGLE_FILE;
  if (!ALLOWED.has(key)) return;
  event.respondWith((async () => {
    const cache = await caches.open(CACHE);
    return (await cache.match(key)) || fetch(event.request);
  })());
});
