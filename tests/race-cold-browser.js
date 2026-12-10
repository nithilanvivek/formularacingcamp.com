const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const http = require('node:http');
const {launchHeadlessSession} = require('../security-demo/browser-session');
const root=path.resolve(__dirname,'..');
const pause=ms=>new Promise(r=>setTimeout(r,ms));
async function until(check,label){const end=Date.now()+20000;while(Date.now()<end){if(await check())return;await pause(80);}throw new Error('Timed out: '+label);}
test('CampRace survives a full browser restart and offline reload with the origin server stopped',{timeout:90000},async()=>{
  const profileDir=fs.mkdtempSync(path.join(os.tmpdir(),'camp-race-profile-'));
  let server,session;
  let base=process.env.RACE_LIVE_BASE_URL;
  try{
    if(!base){
      server=http.createServer((req,res)=>{
        let file=new URL(req.url,'http://localhost').pathname;
        if(['/race','/race/','/race.html'].includes(file))file='/race.html';
        if(file==='/assets/race/camp-race-offline')file+='.html';
        file=path.resolve(root,'.'+file);
        if(!file.startsWith(root+path.sep)||!fs.existsSync(file)||!fs.statSync(file).isFile()){res.writeHead(404).end();return;}
        res.setHeader('Content-Type',({'.html':'text/html','.js':'text/javascript','.css':'text/css','.webmanifest':'application/manifest+json','.png':'image/png'})[path.extname(file)]||'application/octet-stream');
        fs.createReadStream(file).pipe(res);
      });
      await new Promise(r=>server.listen(0,'127.0.0.1',r));base='http://127.0.0.1:'+server.address().port;
    }
    const connect=async offline=>{
      session=await launchHeadlessSession({profileDir,offline});await session.setOffline(offline);
      await session.cdp.send('Network.enable');
      await session.cdp.send('Network.emulateNetworkConditions',{offline,latency:0,downloadThroughput:-1,uploadThroughput:-1});
      return async expression=>{const r=await session.cdp.send('Runtime.evaluate',{expression,awaitPromise:true,returnByValue:true,userGesture:true});if(r.exceptionDetails)throw new Error(r.exceptionDetails.exception?.description||r.exceptionDetails.text);return r.result.value;};
    };
    let evaluate=await connect(false);
    await session.cdp.send('Page.navigate',{url:base+'/race'});
    await until(()=>evaluate('window.campRaceReady===true && document.getElementById("offline-status").textContent==="Ready offline" && !!navigator.serviceWorker.controller'),'warm complete offline cache');
    await session.cdp.send('Network.enable');await session.cdp.send('Network.clearBrowserCache');
    await session.close();session=null;
    // No origin exists during the cold run: worker network fetches cannot hide missing precaches.
    if(server){await new Promise(r=>server.close(r));server=null;}
    evaluate=await connect(true);
    await session.cdp.send('Page.addScriptToEvaluateOnNewDocument',{source:'Object.defineProperty(crypto,"getRandomValues",{value:array=>{array[0]=285;return array;}});'});
    for(const url of ['/race','/race/','/race.html?from=app','/race?source=pwa']){
      await evaluate('window.campRaceReady=false');
      const navigation=await session.cdp.send('Page.navigate',{url:base+url});
      console.log('Cold navigation',url,navigation.errorText||'OK');
      await until(()=>evaluate('window.campRaceReady===true'),'cold offline launch '+url);
      assert.equal(await evaluate('navigator.onLine'),false);
      assert.equal(await evaluate('document.getElementById("race").disabled'),false);
      await evaluate('window.campRaceReady=false');
      await session.cdp.send('Page.reload',{ignoreCache:false});
      await until(()=>evaluate('window.campRaceReady===true'),'offline reload '+url);
    }
    await evaluate('(async()=>{const name=(await caches.keys()).find(n=>n.startsWith("camp-race-"));await(await caches.open(name)).delete("/assets/race/base.css");window.campRaceReady=false;})()');
    await session.cdp.send('Page.reload',{ignoreCache:false});
    await until(()=>evaluate('window.campRaceReady===true'),'self-contained recovery after a missing cached asset');
    assert.equal(await evaluate('document.querySelector(".offline-label").textContent'),'Offline edition');
    await evaluate('document.querySelector("[data-edition=hardcover]").click();document.getElementById("race").click()');
    await until(()=>evaluate('!document.getElementById("finish").hidden'),'cold offline race finish');
    assert.equal(await evaluate('document.getElementById("result-price").textContent'),'₹519');
    assert.equal(await evaluate('document.querySelectorAll("#payment-qr svg").length'),1);
    console.log('Cold offline launch and reload passed; browser profile was isolated and origin was stopped.');
  }finally{
    if(session)await session.close();
    if(server)await new Promise(r=>server.close(r));
    fs.rmSync(profileDir,{recursive:true,force:true});
  }
});
