const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const http = require('node:http');
const os = require('node:os');
const { launchHeadlessSession } = require('../security-demo/browser-session');
const root = path.resolve(__dirname, '..');
const pause = ms => new Promise(resolve => setTimeout(resolve, ms));
async function until(check, label) {
  const end = Date.now() + 20000;
  while (Date.now() < end) { if (await check()) return; await pause(80); }
  throw new Error('Timed out: ' + label);
}

test('cross-device PWA: install dialog handoff, responsive offline reload, touch race and sound', { timeout:60000 }, async () => {
  let server, session;
  try {
    let base = process.env.RACE_LIVE_BASE_URL;
    if (!base) {
      server = http.createServer((req, res) => {
        let pathname = new URL(req.url, 'http://localhost').pathname;
        if (pathname === '/race') pathname = '/race.html';
        if (pathname === '/assets/race/camp-race-offline') pathname += '.html';
        const file = path.resolve(root, '.' + pathname);
        if (!file.startsWith(root + path.sep) || !fs.existsSync(file) || !fs.statSync(file).isFile()) { res.writeHead(404).end(); return; }
        res.setHeader('Content-Type', ({ '.html':'text/html', '.webmanifest':'application/manifest+json', '.css':'text/css', '.js':'text/javascript', '.png':'image/png', '.ico':'image/x-icon' })[path.extname(file)] || 'application/octet-stream');
        for (const h of require('../vercel.json').headers.find(rule => rule.source === '/(.*)').headers) res.setHeader(h.key, h.value);
        fs.createReadStream(file).pipe(res);
      });
      await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
      base = 'http://127.0.0.1:' + server.address().port;
    }
    session = await launchHeadlessSession();
    const { cdp } = session;
    const evaluate = async expression => {
      const r = await cdp.send('Runtime.evaluate', { expression, awaitPromise:true, returnByValue:true, userGesture:true });
      if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description || r.exceptionDetails.text);
      return r.result.value;
    };
    const errors = [];
    cdp.on('Runtime.exceptionThrown', e => errors.push(e.exceptionDetails.exception?.description || e.exceptionDetails.text));
    await cdp.send('Network.enable');
    await cdp.send('Network.setUserAgentOverride',{userAgent:'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/143.0.0.0 Safari/537.36',platform:'Win32'});
    await cdp.send('Emulation.setDeviceMetricsOverride', { width:820, height:1180, deviceScaleFactor:2, mobile:true });
    await cdp.send('Emulation.setTouchEmulationEnabled', { enabled:true, maxTouchPoints:5 });
    await cdp.send('Page.addScriptToEvaluateOnNewDocument', { source:`
      delete CanvasRenderingContext2D.prototype.roundRect;
      const NativeAudio = window.AudioContext;
      window.AudioContext = class extends NativeAudio { constructor(...args) { super(...args); window.testAudio = this; } };
      Object.defineProperty(crypto, 'getRandomValues', { value: array => { array[0] = 285; return array; } });
    ` });
    await cdp.send('Page.navigate', { url:base + '/race' });
    await until(() => evaluate('window.campRaceReady === true'), 'initial draw');
    await until(() => evaluate('document.getElementById("offline-status").textContent === "Ready offline" && Boolean(navigator.serviceWorker.controller)'), 'offline cache ready');
    assert.equal(await evaluate('window.testAudio === undefined'), true, 'no audio before gesture');
    const installability = await cdp.send('Page.getInstallabilityErrors');
    assert.deepEqual(installability.installabilityErrors, [], 'Chromium reports no installability errors');
    // Exercise the browser-event handoff without installing anything into the host OS.
    await evaluate(`window.installCalls=0;window.installHadGesture=false;const offer=new Event('beforeinstallprompt',{cancelable:true});offer.prompt=()=>{window.installCalls++;window.installHadGesture=navigator.userActivation.isActive;return Promise.resolve({outcome:'dismissed'});};dispatchEvent(offer);`);
    assert.equal(await evaluate('document.getElementById("install-app").hidden'),false);
    const installPoint=await evaluate('(()=>{const r=document.getElementById("install-app").getBoundingClientRect();return {x:r.x+r.width/2,y:r.y+r.height/2}})()');
    await cdp.send('Input.dispatchMouseEvent',{type:'mousePressed',button:'left',clickCount:1,...installPoint});
    await cdp.send('Input.dispatchMouseEvent',{type:'mouseReleased',button:'left',clickCount:1,...installPoint});
    await until(()=>evaluate('window.installCalls===1'),'native prompt handoff');
    assert.equal(await evaluate('window.installHadGesture'),true,'prompt called with browser user activation');
    const assets = await evaluate('(async()=>{const names=(await caches.keys()).filter(n=>n.startsWith("camp-race-"));return (await (await caches.open(names[0])).keys()).map(r=>new URL(r.url).pathname)})()');
    assert.ok(assets.includes('/race'));
    assert.ok(assets.includes('/assets/upi/qrcode.js'));
    assert.ok(assets.includes('/assets/race/sound.js'));
    assert.ok(!assets.some(url => /sales|api|contact/.test(url)));
    const manifest = await cdp.send('Page.getAppManifest');
    assert.equal(manifest.errors.length, 0);
    assert.equal(JSON.parse(manifest.data).start_url, '/race');
    await cdp.send('Network.clearBrowserCache');
    await session.setOffline(true);
    await evaluate('window.campRaceReady=false');
    await cdp.send('Network.emulateNetworkConditions', { offline:true, latency:0, downloadThroughput:0, uploadThroughput:0 });
    await cdp.send('Page.navigate', { url:base + '/race' });
    await until(() => evaluate('window.campRaceReady === true && document.getElementById("offline-status").textContent.includes("ready to race")'), 'offline reload');
    assert.equal(await evaluate('document.querySelector("#boot-status").hidden'), true);
    await evaluate('document.getElementById("install-guide").hidden=!document.getElementById("install-guide").hidden');
    assert.match(await evaluate('document.getElementById("install-platform").textContent'),/Chrome|Chromium/);
    assert.equal(await evaluate('document.getElementById("install-desktop").hidden'),false);
    for(const [width,height,mobile] of [[320,568,true],[390,844,true],[844,390,true],[820,1180,true],[1366,768,false],[1920,1080,false]]) {
      await cdp.send('Emulation.setDeviceMetricsOverride',{width,height,deviceScaleFactor:1,mobile});
      await pause(100);
      assert.equal(await evaluate('document.documentElement.scrollWidth<=innerWidth'),true,'install help fits '+width+'×'+height);
    }
    await evaluate('document.getElementById("install-guide").hidden=!document.getElementById("install-guide").hidden');
    await cdp.send('Emulation.setDeviceMetricsOverride',{width:820,height:1180,deviceScaleFactor:2,mobile:true});
    assert.equal(await evaluate('document.querySelector("#race").disabled'), false);
    assert.equal(await evaluate('document.querySelectorAll("#grid .grid-car").length'), 6);
    assert.equal(await evaluate('document.documentElement.scrollWidth <= innerWidth'), true);
    assert.equal(await evaluate('(()=>{const c=document.getElementById("track");return c.width>0 && new Set(c.getContext("2d").getImageData(0,0,c.width,c.height).data).size>50})()'), true, 'track and cars render offline');
    await evaluate('document.querySelector("[data-edition=hardcover]").click();document.querySelector("#race").scrollIntoView({block:"center"})');
    const point = await evaluate('(()=>{const r=document.getElementById("race").getBoundingClientRect();return {x:r.x+r.width/2,y:r.y+r.height/2}})()');
    await cdp.send('Input.dispatchTouchEvent', { type:'touchStart', touchPoints:[{...point,radiusX:4,radiusY:4}] });
    await cdp.send('Input.dispatchTouchEvent', { type:'touchEnd', touchPoints:[] });
    await until(() => evaluate('document.querySelector("#race span").textContent === "Racing…"'), 'touch starts race');
    assert.equal(await evaluate('CampRaceSound.running'), true);
    await until(() => evaluate('window.testAudio.state === "running" && window.testAudio.currentTime > .1'), 'Web Audio playing after touch');
    await evaluate('document.getElementById("sound-toggle").click()');
    assert.equal(await evaluate('CampRaceSound.running'), false);
    assert.equal(await evaluate('document.getElementById("sound-toggle").getAttribute("aria-pressed")'), 'false');
    await evaluate('document.getElementById("sound-toggle").click()');
    assert.equal(await evaluate('CampRaceSound.running'), true);
    await until(() => evaluate('!document.getElementById("finish").hidden'), 'offline ten-second finish');
    assert.equal(await evaluate('document.getElementById("result-price").textContent'), '₹519');
    assert.equal(await evaluate('document.querySelectorAll("#payment-qr svg").length'), 1);
    assert.equal(await evaluate('CampRaceSound.running'), false);
    await pause(900);
    assert.deepEqual(errors, []);
    const output = process.env.RACE_QA_DIR || fs.mkdtempSync(path.join(os.tmpdir(), 'camp-race-pwa-'));
    fs.mkdirSync(output, {recursive:true});
    const image = await cdp.send('Page.captureScreenshot', {format:'png', captureBeyondViewport:true});
    fs.writeFileSync(path.join(output, 'ipad-pwa-offline-519.png'), Buffer.from(image.data, 'base64'));
    console.log('Offline PWA screenshot: ' + output);
  } finally {
    if (session) await session.close();
    if (server) await new Promise(resolve => server.close(resolve));
  }
});
