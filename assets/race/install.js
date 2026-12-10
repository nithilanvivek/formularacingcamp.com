(() => {
  'use strict';
  const $ = id => document.getElementById(id);
  const button = $('install-app'), help = $('install-help'), guide = $('install-guide'), hint = $('install-hint');
  const status = $('offline-status'), installState = $('install-state');
  const ua = navigator.userAgent || '', hints = navigator.userAgentData || {}, brands = (hints.brands || []).map(item => item.brand).join(' ');
  let os = 'your device', browser = 'Your browser';
  if (/iPad/i.test(ua) || (/Macintosh|MacIntel/i.test(ua + ' ' + (navigator.platform || '')) && navigator.maxTouchPoints > 1)) os = 'iPadOS';
  else if (/iPhone|iPod/i.test(ua)) os = 'iOS';
  else if (/Android/i.test(hints.platform + ' ' + ua)) os = 'Android';
  else if (/CrOS|Chrome OS/i.test(hints.platform + ' ' + ua)) os = 'ChromeOS';
  else if (/Windows/i.test(hints.platform + ' ' + ua)) os = 'Windows';
  else if (/macOS|Macintosh|Mac OS X/i.test(hints.platform + ' ' + ua)) os = 'macOS';
  else if (/Linux/i.test(hints.platform + ' ' + ua)) os = 'Linux';
  if (/Edg(?:e|A|iOS)?\//i.test(ua) || /Microsoft Edge/i.test(brands)) browser = 'Edge';
  else if (/OPR\/|Opera/i.test(ua + ' ' + brands)) browser = 'Opera';
  else if (/SamsungBrowser\//i.test(ua)) browser = 'Samsung Internet';
  else if (/Firefox\/|FxiOS\//i.test(ua)) browser = 'Firefox';
  else if (/Chrome\/|CriOS\/|HeadlessChrome\//i.test(ua) || /Google Chrome/i.test(brands)) browser = 'Chrome';
  else if (/Chromium/i.test(ua + ' ' + brands)) browser = 'Chromium';
  else if (/Safari\//i.test(ua) && /Version\//i.test(ua)) browser = 'Safari';
  const appleMobile = os === 'iOS' || os === 'iPadOS';
  const local = location.protocol === 'file:';
  const nativeInstall = !local && ('onbeforeinstallprompt' in window || (!appleMobile && ['Chrome','Edge','Chromium'].includes(browser)));
  const kind = appleMobile ? 'ios' : os === 'Android' ? 'android' : os === 'macOS' && browser === 'Safari' ? 'mac-safari' : os === 'your device' ? 'all' : 'desktop';
  $('install-platform').textContent = browser + ' · ' + os;
  for (const name of ['android','desktop','ios','mac-safari']) $('install-' + name).hidden = kind !== 'all' && kind !== name;
  help.hidden = nativeInstall;
  const standalone = matchMedia('(display-mode: standalone)');
  let prompt = null, installed = standalone.matches || navigator.standalone === true, offlineReady = false, registration = null, verification = 0;
  function guideVisible(visible) {
    guide.hidden = !visible;
    for (const control of [button, help]) control.setAttribute('aria-expanded', String(visible));
  }
  function installedState() {
    installed = true; prompt = null; button.hidden = false; button.disabled = true; button.textContent = 'Installed'; button.title = 'CampRace is installed';
    installState.hidden = true;
    hint.textContent = 'CampRace is installed. Wait for “Ready offline” before disconnecting.';
  }
  function render(message) {
    if (installed) { installedState(); return; }
    button.hidden = false; button.disabled = nativeInstall && (!prompt || !offlineReady);
    button.textContent = nativeInstall ? 'Install app' : 'How to install';
    button.title = nativeInstall ? 'Open ' + browser + '’s installation dialog when ready' : 'See installation steps for ' + os;
    installState.hidden = !nativeInstall || (Boolean(prompt) && offlineReady);
    installState.textContent = message || (!offlineReady ? 'Saving CampRace for offline use…' : 'Waiting for ' + browser + ' to enable installation. Keep this page open and try a race.');
    hint.textContent = message || (nativeInstall ? 'Install app opens ' + browser + '’s own installation dialog when it is ready.' : 'Installation steps for ' + browser + ' on ' + os + '.');
  }
  render();
  help.addEventListener('click', () => guideVisible(guide.hidden));
  addEventListener('error', () => {
    if (!window.campRaceReady) $('boot-status').textContent = 'CampRace could not start. Reload it in your browser, or open the online app to install it.';
  });
  addEventListener('beforeinstallprompt', event => {
    event.preventDefault(); if (installed || local) return;
    prompt = event; render();
  });
  addEventListener('appinstalled', installedState);
  if (standalone.addEventListener) standalone.addEventListener('change', () => { if (standalone.matches || navigator.standalone === true) installedState(); });
  button.addEventListener('click', async () => {
    if (installed) return;
    if (!nativeInstall) { guideVisible(guide.hidden); return; }
    // The Chrome/Edge action never opens instructions in place of the native dialog.
    if (!prompt || !offlineReady) return;
    const request = prompt; prompt = null; button.disabled = true; guideVisible(false);
    try {
      const response = await request.prompt();
      const choice = response || await request.userChoice;
      if (installed || choice?.outcome === 'accepted') installedState();
      else render('Installation cancelled. You can install later from ' + browser + '’s install option.');
    } catch {
      if (!installed) { render('The install dialog is unavailable right now. Use ' + browser + '’s install option in its address bar or menu.'); guideVisible(true); }
    }
  });
  if (local) { status.textContent = 'HTML edition'; hint.textContent = 'To install CampRace, open the online app first, then follow the steps for your device.'; return; }
  if (!('serviceWorker' in navigator)) { status.textContent = 'Offline mode unavailable in this browser'; return; }
  function probe(worker) {
    return new Promise((resolve, reject) => {
      const channel = new MessageChannel();
      const timer = setTimeout(() => { channel.port1.close(); reject(new Error('Offline verification timed out')); }, 15000);
      channel.port1.onmessage = event => { clearTimeout(timer); channel.port1.close(); resolve(event.data); };
      worker.postMessage({type:'PREPARE_OFFLINE'}, [channel.port2]);
    });
  }
  async function refreshOffline() {
    if (!registration) return;
    const attempt = ++verification;
    if (!offlineReady) status.textContent = 'Preparing offline…';
    try {
      const result = await probe(navigator.serviceWorker.controller || registration.active);
      if (attempt !== verification) return;
      offlineReady = result.type === 'OFFLINE_STATUS' && result.ready === true;
      status.textContent = offlineReady ? (navigator.onLine ? 'Ready offline' : 'Offline · ready to race') : 'Offline setup incomplete · reconnect to finish';
      render();
    } catch {
      if (attempt !== verification) return;
      offlineReady = false; status.textContent = 'Offline setup unavailable · reopen online'; render();
    }
  }
  status.textContent = 'Preparing offline…';
  navigator.serviceWorker.addEventListener('controllerchange', refreshOffline);
  addEventListener('online', refreshOffline); addEventListener('offline', refreshOffline);
  navigator.serviceWorker.register('/race-sw.js', {scope:'/race'}).then(async value => {
    registration = value; await navigator.serviceWorker.ready; await refreshOffline();
  }).catch(() => { status.textContent = 'Offline setup unavailable · reopen online'; });
})();
