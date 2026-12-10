const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const http = require('node:http');
const { launchHeadlessSession } = require('../security-demo/browser-session');
const root = path.resolve(__dirname,'..');
const config = require('../vercel.json');
const output = process.env.RACE_QA_DIR || fs.mkdtempSync(path.join(os.tmpdir(),'camp-race-'));
const sleep = ms => new Promise(resolve=>setTimeout(resolve,ms));
async function until(check, label, timeout=15000) {
  const deadline=Date.now()+timeout;
  while(Date.now()<deadline){if(await check())return;await sleep(60);}
  throw new Error('Timed out: '+label);
}

test('CampRace: 2D races, discount-only confetti, both editions and fully offline replay', {timeout:90000}, async()=>{
  let server, session;
  try {
    fs.mkdirSync(output,{recursive:true});
    let base=process.env.RACE_LIVE_BASE_URL;
    if(!base) {
    server=http.createServer((req,res)=>{
      const url=new URL(req.url,'http://localhost'),file=path.resolve(root,'.'+(url.pathname==='/race'?'/race.html':url.pathname==='/assets/race/camp-race-offline'?'/assets/race/camp-race-offline.html':url.pathname));
      if(!file.startsWith(root+path.sep)||!fs.existsSync(file)||!fs.statSync(file).isFile()){res.writeHead(404).end();return;}
      for(const h of config.headers.find(rule=>rule.source==='/(.*)').headers)res.setHeader(h.key,h.value);
      res.setHeader('Content-Type',({'.html':'text/html; charset=utf-8','.js':'text/javascript','.css':'text/css','.png':'image/png','.webmanifest':'application/manifest+json','.webp':'image/webp','.ico':'image/x-icon'})[path.extname(file)]||'application/octet-stream');
      fs.createReadStream(file).pipe(res);
    });
    await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
    base='http://127.0.0.1:'+server.address().port;
    }
    session=await launchHeadlessSession();const {cdp}=session;
    const evaluate=async expression=>{
      const response=await cdp.send('Runtime.evaluate',{expression,awaitPromise:true,returnByValue:true,userGesture:true});
      if(response.exceptionDetails)throw new Error(response.exceptionDetails.exception?.description||response.exceptionDetails.text);
      return response.result.value;
    };
    const errors=[],requests=[];
    cdp.on('Runtime.exceptionThrown',event=>errors.push(event.exceptionDetails.exception?.description||JSON.stringify(event.exceptionDetails)));
    await cdp.send('Network.enable');
    cdp.on('Network.requestWillBeSent',e=>requests.push(e.request.url));
    await cdp.send('Page.addScriptToEvaluateOnNewDocument',{source:`window.violations=[]; addEventListener('securitypolicyviolation',e=>violations.push(e.violatedDirective)); window.drawCalls=0; Object.defineProperty(crypto,'getRandomValues',{value:array=>{window.drawCalls++;array[0]=window.testTicket||0;return array;}});`});
    await cdp.send('Emulation.setDeviceMetricsOverride',{width:1440,height:1120,deviceScaleFactor:1,mobile:false});
    const screenshot=async name=>{const shot=await cdp.send('Page.captureScreenshot',{format:'png',captureBeyondViewport:true});fs.writeFileSync(path.join(output,name+'.png'),Buffer.from(shot.data,'base64'));};
    const click=selector=>evaluate(`document.querySelector(${JSON.stringify(selector)}).click()`);
    const hidden=()=>evaluate('document.getElementById("finish").hidden');
    const loaded=()=>evaluate('window.campRaceReady===true && document.querySelectorAll("#grid .grid-car").length>0 && document.getElementById("track").width>0');
    await cdp.send('Page.navigate',{url:base+'/race'});await until(loaded,'page ready');
    assert.equal(await evaluate('document.title'),'Camp Race — Race for your price');
    assert.equal(await evaluate('document.querySelectorAll("#grid .grid-car").length'),6);
    assert.equal(await evaluate('window.drawCalls'),0);
    assert.equal(await evaluate('document.querySelectorAll("[data-view]").length'),0);
    assert.equal(await evaluate('document.getElementById("view-label").textContent'),'2D · GRANDSTAND SEATS');
    await evaluate(`window.raceReveals=[];document.getElementById('race').addEventListener('click',()=>{if(!document.getElementById('race').disabled)window.raceStart=performance.now();},true);new MutationObserver(()=>{if(!document.getElementById('finish').hidden)window.raceReveals.push(performance.now()-window.raceStart);}).observe(document.getElementById('finish'),{attributes:true,attributeFilter:['hidden']});`);
    await screenshot('desktop-2d-ready');
    await click('#odds-toggle');assert.match(await evaluate('document.getElementById("odds").textContent'),/19%/);
    const begin=Date.now();await click('#race');await click('#race');
    assert.equal(await evaluate('window.drawCalls'),1);
    assert.equal(await evaluate('CampRaceSound.running'),true);
    await click('#sound-toggle');assert.equal(await evaluate('CampRaceSound.running'),false);assert.equal(await evaluate('CampRaceSound.enabled'),false);
    await click('#sound-toggle');assert.equal(await evaluate('CampRaceSound.running'),true);
    assert.equal(await hidden(),true);assert.equal(await evaluate('document.getElementById("result-price").textContent'),'');
    assert.equal(await evaluate('document.getElementById("payment-qr").hidden && !document.querySelector("#payment-qr svg")'),true);
    assert.equal(await evaluate('Array.from(document.querySelectorAll("[data-edition]")).every(b=>b.disabled)'),true);
    await sleep(1300);await screenshot('desktop-2d-racing');
    // Record reveal time in the page so a slow screenshot/CDP round-trip cannot create a false early-reveal failure.
    await until(async()=>!(await hidden()),'paperback finish');
    assert.equal(await evaluate('CampRaceSound.running'),false);
    assert.ok(Date.now()-begin>=10000);assert.ok((await evaluate('window.raceReveals'))[0]>=10000,'no early price reveal');assert.equal(await evaluate('document.getElementById("result-price").textContent'),'₹299');
    assert.equal(await evaluate('document.activeElement.id'),'again');
    assert.equal(await evaluate('document.querySelectorAll("#payment-qr svg").length'),1);
    assert.match(await evaluate('document.getElementById("payment-qr").getAttribute("aria-label")'),/₹299.*srilatha\.tirumale@oksbi/);
    const confettiVisible=()=>evaluate('Array.from(document.getElementById("confetti").getContext("2d").getImageData(0,0,document.getElementById("confetti").width,document.getElementById("confetti").height).data).some((v,i)=>i%4===3&&v>0)');
    assert.equal(await confettiVisible(),false,'no confetti at ₹299');
    await screenshot('desktop-result');
    await click('[data-edition="hardcover"]');
    assert.equal(await evaluate('document.querySelectorAll("#grid .grid-car").length'),6);
    assert.doesNotMatch(await evaluate('document.getElementById("grid").textContent'),/489/);
    assert.equal(await evaluate('document.getElementById("result-price").textContent'),'');
    assert.equal(await evaluate('document.getElementById("payment-qr").hidden && !document.querySelector("#payment-qr svg")'),true);
    await evaluate('window.testTicket=599');await click('#race');await until(async()=>!(await hidden()),'hardcover finish');
    assert.equal(await evaluate('document.getElementById("result-price").textContent'),'FREE');
    assert.equal(await evaluate('document.getElementById("payment-qr").hidden && !document.querySelector("#payment-qr svg")'),true);
    assert.equal(await confettiVisible(),true,'Free celebrates');
    for(const width of [320,375,768]) {
      await cdp.send('Emulation.setDeviceMetricsOverride',{width,height:900,deviceScaleFactor:1,mobile:width<600});
      await sleep(150);
      assert.equal(await evaluate('document.documentElement.scrollWidth<=window.innerWidth'),true,'responsive at '+width);
      await screenshot('width-'+width+'-result');
    }
    await cdp.send('Emulation.setDeviceMetricsOverride',{width:375,height:900,deviceScaleFactor:1,mobile:true});
    await click('[data-edition="paperback"]');await sleep(150);await screenshot('mobile-2d-ready');
    const {targetInfo}=await cdp.send('Target.getTargetInfo');
    await cdp.send('Browser.setDownloadBehavior',{behavior:'allow',downloadPath:output,browserContextId:targetInfo.browserContextId});
    await click('.download-html');
    const downloaded=path.join(output,'CampRace.html');await until(()=>fs.existsSync(downloaded),'HTML download');
    assert.ok(fs.statSync(downloaded).size>10000);
    assert.equal(fs.readFileSync(downloaded,'utf8'),fs.readFileSync(path.join(root,'assets/race/camp-race-offline.html'),'utf8'));
    assert.deepEqual(await evaluate('violations'),[]);
    const requestStart=requests.length;
    await cdp.send('Network.setBlockedURLs',{urls:['http://*','https://*']});
    await evaluate('window.campRaceReady=false');await cdp.send('Page.navigate',{url:'file://'+downloaded});await until(loaded,'download ready offline');
    // The offline font-import removal must preserve the following :root rule.
    // A broken rule made the white Race label invisible until its hover colour.
    assert.equal(await evaluate('getComputedStyle(document.documentElement).getPropertyValue("--blue").trim()'),'#2457df');
    await evaluate('document.getElementById("race").scrollIntoView({block:"center"})');
    await cdp.send('Input.dispatchMouseEvent',{type:'mouseMoved',x:0,y:0});
    assert.equal(await evaluate('document.getElementById("race").matches(":hover")'),false);
    assert.equal(await evaluate('getComputedStyle(document.getElementById("race")).backgroundColor'),'rgb(36, 87, 223)');
    assert.equal(await evaluate('getComputedStyle(document.getElementById("race")).color'),'rgb(255, 255, 255)');
    assert.equal(await evaluate('document.querySelector("#race span").textContent'),'Race');
    await screenshot('offline-ready-before-hover');
    await click('[data-edition="hardcover"]');await evaluate('window.testTicket=285');await click('#race');
    await until(async()=>{if(errors.length)throw new Error(errors.join('\n'));return !(await hidden());},'offline race finishes');
    assert.equal(await evaluate('document.getElementById("result-price").textContent'),'₹519');
    assert.equal(await evaluate('document.querySelectorAll("#payment-qr svg").length'),1);
    assert.match(await evaluate('document.getElementById("payment-qr").getAttribute("aria-label")'),/₹519.*srilatha\.tirumale@oksbi/);
    assert.equal(await evaluate('document.querySelector(".finish-card").getBoundingClientRect().height <= document.getElementById("circuit").clientHeight'),true,'paid result fits the circuit');
    const paymentSVG=await evaluate('document.querySelector("#payment-qr svg").outerHTML');
    fs.writeFileSync(path.join(output,'offline-payment-519.svg'),paymentSVG);
    assert.equal(await confettiVisible(),false,'no confetti at ₹519');
    assert.equal(requests.slice(requestStart).some(url=>/^https?:/.test(url)),false,'offline edition makes zero network requests');
    await screenshot('offline-hardcover-519');
    // Reduced-motion preference suppresses the celebration but retains the ten-second race.
    await cdp.send('Emulation.setEmulatedMedia',{features:[{name:'prefers-reduced-motion',value:'reduce'}]});
    await evaluate('window.campRaceReady=false');await cdp.send('Page.navigate',{url:'file://'+downloaded});await until(loaded,'reduced motion load');
    assert.equal(await evaluate('matchMedia("(prefers-reduced-motion: reduce)").matches'),true);
    assert.equal(await evaluate('getComputedStyle(document.querySelector(".finish-card")).animationName'),'none');
    assert.deepEqual(errors,[]);
    console.log('CampRace screenshots and offline download: '+output);
  } finally {
    if(session)await session.close();
    if(server)await new Promise(resolve=>server.close(resolve));
  }
});
