'use strict';
const CACHE = 'camp-race-7dea6b22524e01ab';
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
self.addEventListener('install', event => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE);
    await cache.addAll(ASSETS.map(url => new Request(url, { cache:'reload' })));
    await self.skipWaiting();
  })());
});
self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    for (const name of await caches.keys()) if (name.startsWith('camp-race-') && name !== CACHE) await caches.delete(name);
    await self.clients.claim();
  })());
});
self.addEventListener('fetch', event => {
  if (event.request.method !== 'GET') return;
  const url = new URL(event.request.url);
  if (url.origin !== self.location.origin) return;
  let key = url.pathname;
  if (key === '/race.html') key = '/race';
  if (key === '/assets/race/camp-race-offline.html') key = '/assets/race/camp-race-offline';
  if (!ALLOWED.has(key)) return;
  event.respondWith((async () => {
    const cache = await caches.open(CACHE);
    const cached = await cache.match(key);
    return cached || fetch(event.request);
  })());
});
