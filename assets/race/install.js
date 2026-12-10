(() => {
  'use strict';
  const button = document.getElementById('install-app'), help = document.getElementById('install-help');
  const guide = document.getElementById('install-guide'), hint = document.getElementById('install-hint'), status = document.getElementById('offline-status');
  const standalone = matchMedia('(display-mode: standalone)');
  const local = location.protocol === 'file:', nativeInstall = 'onbeforeinstallprompt' in window && !local;
  let prompt = null, installed = standalone.matches || navigator.standalone === true;
  function showGuide() {
    guide.hidden = !guide.hidden;
    for (const control of [button, help]) control.setAttribute('aria-expanded', String(!guide.hidden));
  }
  function showInstalled() {
    installed = true; prompt = null; button.hidden = false; button.disabled = true;
    button.textContent = 'Installed'; button.title = 'CampRace is installed';
    hint.textContent = 'CampRace is installed. Open it from your Home Screen, Dock, or apps. Wait for “Ready offline” before disconnecting.';
  }
  function waiting(message) {
    button.hidden = nativeInstall; button.disabled = false;
    button.textContent = 'How to install';
    button.title = 'See installation steps for your device';
    hint.textContent = message || (nativeInstall ? 'Your browser is preparing installation. Keep this page open and try a race. Install app appears when the browser is ready; you can also use its install option in the address bar or menu.' : 'Choose the steps for your device below.');
  }
  if (installed) showInstalled();
  else waiting();
  help.addEventListener('click', showGuide);
  addEventListener('error', () => {
    if (!window.campRaceReady) document.getElementById('boot-status').textContent = 'CampRace could not start. Reload it in your browser, or open the online app to install it.';
  });
  addEventListener('beforeinstallprompt', event => {
    event.preventDefault();
    if (installed || local) return;
    prompt = event; button.hidden = false; button.disabled = false; button.textContent = 'Install app';
    button.title = 'Open your browser’s installation dialog';
    hint.textContent = 'Ready to install. Choose Install app to open your browser’s installation dialog.';
  });
  addEventListener('appinstalled', showInstalled);
  const displayChanged = () => { if (standalone.matches || navigator.standalone === true) showInstalled(); };
  if (standalone.addEventListener) standalone.addEventListener('change', displayChanged);
  button.addEventListener('click', async () => {
    if (installed) return;
    if (!prompt) { showGuide(); return; }
    const request = prompt; prompt = null; button.disabled = true;
    guide.hidden = true;
    for (const control of [button, help]) control.setAttribute('aria-expanded', 'false');
    try {
      // Call synchronously in this click handler: Chrome requires a user gesture.
      const response = await request.prompt();
      const choice = response || await request.userChoice;
      if (installed || choice?.outcome === 'accepted') showInstalled();
      else waiting('Installation cancelled. You can install later from your browser’s install option, or use the steps below.');
    } catch {
      if (!installed) {
        waiting('The install dialog is unavailable right now. Use your browser’s install option or the steps below.');
        guide.hidden = false;
        for (const control of [button, help]) control.setAttribute('aria-expanded', 'true');
      }
    }
  });
  if (local) { status.textContent = 'HTML edition'; hint.textContent = 'To install CampRace, open the online app first, then follow the steps for your device.'; return; }
  if (!('serviceWorker' in navigator)) { status.textContent = 'Offline mode unavailable in this browser'; return; }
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
