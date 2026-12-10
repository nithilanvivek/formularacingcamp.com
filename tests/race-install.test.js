const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const source = fs.readFileSync(require('node:path').join(__dirname, '../assets/race/install.js'), 'utf8');
const chrome='Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/143.0.0.0 Safari/537.36';
const safari='Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 Version/18.0 Safari/605.1.15';
function setup({native=true,installed=false,local=false,cacheReady=true,nav={}}={}) {
  const events=new Map(),elements=new Map(),swEvents=new Map();
  for(const id of ['install-app','install-help','install-guide','install-hint','install-state','install-platform','offline-status','boot-status','install-android','install-desktop','install-ios','install-mac-safari']){
    elements.set(id,{hidden:id==='install-guide',disabled:false,textContent:'',attributes:{},listeners:{},setAttribute(k,v){this.attributes[k]=v;},addEventListener(k,f){this.listeners[k]=f;},click(){if(!this.disabled)return this.listeners.click?.();}});
  }
  class Channel {
    constructor(){this.port1={onmessage:null,close(){}};this.port2={postMessage:data=>queueMicrotask(()=>this.port1.onmessage({data}))};}
  }
  const worker={postMessage(data,ports){assert.equal(data.type,'PREPARE_OFFLINE');ports[0].postMessage({type:'OFFLINE_STATUS',ready:cacheReady});}};
  const reg={active:worker};
  const navigator={onLine:true,userAgent:native?chrome:safari,standalone:installed,serviceWorker:{controller:worker,ready:Promise.resolve(reg),register:()=>Promise.resolve(reg),addEventListener:(name,fn)=>swEvents.set(name,fn)},...nav};
  vm.runInNewContext(source,{window:native?{onbeforeinstallprompt:null}:{},document:{getElementById:id=>elements.get(id)},navigator,location:{protocol:local?'file:':'https:'},matchMedia:()=>({matches:installed,addEventListener(){}}),MessageChannel:Channel,setTimeout,clearTimeout,addEventListener:(name,fn)=>events.set(name,fn)});
  return {get:id=>elements.get(id),emit:(name,event={})=>events.get(name)?.(event),settled:()=>new Promise(setImmediate)};
}
function offer(app,prompt){let prevented=false;app.emit('beforeinstallprompt',{preventDefault(){prevented=true;},prompt});assert.ok(prevented);}
test('Chrome keeps an install action visible, waits for saved offline files, then opens its native prompt on click',async()=>{
  const app=setup(),button=app.get('install-app');let calls=0,resolve;
  assert.equal(button.hidden,false);assert.equal(button.textContent,'Install app');assert.equal(button.disabled,true);assert.equal(app.get('install-help').hidden,true);
  offer(app,()=>{calls++;return new Promise(r=>{resolve=r;});});button.click();assert.equal(calls,0,'do not install before offline cache is verified');
  await app.settled();assert.equal(button.disabled,false);assert.equal(app.get('offline-status').textContent,'Ready offline');
  const pending=button.click();assert.equal(calls,1,'prompt called synchronously in click handler');button.click();assert.equal(calls,1);
  assert.equal(app.get('install-guide').hidden,true,'Chrome click does not substitute instructions');
  resolve({outcome:'accepted'});await pending;assert.equal(button.textContent,'Installed');
});
test('an active worker without saved files does not claim Ready offline or enable installation',async()=>{
  const app=setup({cacheReady:false});await app.settled();offer(app,()=>{throw new Error('should not prompt');});
  assert.match(app.get('offline-status').textContent,/incomplete/);assert.equal(app.get('install-app').disabled,true);
});
test('dismissal and prompt failure recover on a new browser offer',async()=>{
  const app=setup(),button=app.get('install-app');await app.settled();
  offer(app,async()=>({outcome:'dismissed'}));await button.click();assert.equal(button.hidden,false);assert.equal(button.disabled,true);assert.match(app.get('install-state').textContent,/cancelled/);
  offer(app,async()=>{throw new Error('NotAllowedError');});await button.click();assert.match(app.get('install-hint').textContent,/unavailable/);assert.equal(app.get('install-guide').hidden,false);
  offer(app,async()=>({outcome:'accepted'}));await button.click();assert.equal(button.textContent,'Installed');
});
test('installed apps suppress prompts, including an install completed through the browser menu',async()=>{
  const app=setup();await app.settled();app.emit('appinstalled');let calls=0;offer(app,()=>{calls++;});app.get('install-app').click();assert.equal(calls,0);assert.equal(app.get('install-app').textContent,'Installed');
  const installed=setup({installed:true});await installed.settled();assert.equal(installed.get('install-app').disabled,true);
});
test('OS and browser detection choose only the relevant installation card',async()=>{
  const cases=[
    [{userAgent:chrome},'Chrome · Windows','desktop'],
    [{userAgent:chrome+' Edg/143.0'},'Edge · Windows','desktop'],
    [{userAgent:safari},'Safari · macOS','mac-safari'],
    [{userAgent:safari,platform:'MacIntel',maxTouchPoints:5},'Safari · iPadOS','ios'],
    [{userAgent:'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) CriOS/143.0 Safari/604.1'},'Chrome · iOS','ios'],
    [{userAgent:'Mozilla/5.0 (Linux; Android 15) Chrome/143.0 Mobile Safari/537.36'},'Chrome · Android','android'],
    [{userAgent:'Mozilla/5.0 (Linux; Android 15) Chrome/143.0 SamsungBrowser/25.0'},'Samsung Internet · Android','android'],
    [{userAgent:'Mozilla/5.0 (X11; Linux x86_64) Firefox/143.0'},'Firefox · Linux','desktop'],
    [{userAgent:'Mozilla/5.0 (X11; CrOS x86_64) Chrome/143.0'},'Chrome · ChromeOS','desktop'],
    [{userAgent:'',userAgentData:{platform:'Windows',brands:[{brand:'Microsoft Edge'}]}},'Edge · Windows','desktop']
  ];
  for(const [nav,label,kind] of cases){
    const app=setup({native:false,nav});await app.settled();assert.equal(app.get('install-platform').textContent,label);
    for(const name of ['android','desktop','ios','mac-safari'])assert.equal(app.get('install-'+name).hidden,name!==kind,label+' card');
  }
});
test('Safari uses device-specific instructions; downloaded HTML directs installation online',async()=>{
  const app=setup({native:false});await app.settled();assert.equal(app.get('install-app').textContent,'How to install');app.get('install-app').click();assert.equal(app.get('install-guide').hidden,false);
  const file=setup({local:true});assert.equal(file.get('offline-status').textContent,'HTML edition');assert.match(file.get('install-hint').textContent,/online app/);let calls=0;offer(file,()=>{calls++;});file.get('install-app').click();assert.equal(calls,0);
});
