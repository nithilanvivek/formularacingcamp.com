(() => {
  'use strict';
  const button = document.getElementById('install-app'), guide = document.getElementById('install-guide'), status = document.getElementById('offline-status');
  let prompt = null;
  addEventListener('error', () => {
    if (!window.campRaceReady) document.getElementById('boot-status').textContent = 'CampRace could not start. Reload this page in Safari, or open the online app to install it.';
  });
  addEventListener('beforeinstallprompt', event => { event.preventDefault(); prompt = event; });
  button.addEventListener('click', async () => {
    if (prompt) { const request = prompt; prompt = null; await request.prompt(); }
    else { guide.hidden = !guide.hidden; button.setAttribute('aria-expanded', String(!guide.hidden)); }
  });
  if (location.protocol === 'file:') { status.textContent = 'HTML edition'; return; }
  if (!('serviceWorker' in navigator)) { status.textContent = 'Open in Safari to install'; return; }
  status.textContent = 'Preparing offline…';
  navigator.serviceWorker.register('/race-sw.js', { scope:'/race' }).then(async registration => {
    await navigator.serviceWorker.ready;
    const showStatus = () => { status.textContent = navigator.onLine ? 'Ready offline' : 'Offline · ready to race'; };
    showStatus(); addEventListener('online', showStatus); addEventListener('offline', showStatus);
    registration.addEventListener('updatefound', () => {
      const worker = registration.installing;
      if (worker) worker.addEventListener('statechange', () => {
        if (worker.state === 'installed' && navigator.serviceWorker.controller) status.textContent = 'Update ready · reopen app';
      });
    });
  }).catch(() => { status.textContent = 'Offline setup unavailable · reopen online'; });
})();
