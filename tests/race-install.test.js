const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const source = fs.readFileSync(require('node:path').join(__dirname, '../assets/race/install.js'), 'utf8');
function setup({ native=true, installed=false, local=false }={}) {
  const events = new Map(), elements = new Map();
  for (const id of ['install-app','install-help','install-guide','install-hint','offline-status','boot-status']) {
    elements.set(id, {hidden:id==='install-guide',disabled:false,textContent:'',attributes:{},listeners:{},setAttribute(k,v){this.attributes[k]=v;},addEventListener(k,f){this.listeners[k]=f;},click(){if(!this.disabled)return this.listeners.click?.();}});
  }
  const media = {matches:installed,addEventListener(){}};
  const window = native ? {onbeforeinstallprompt:null} : {};
  vm.runInNewContext(source, {window,document:{getElementById:id=>elements.get(id)},navigator:{standalone:installed},location:{protocol:local?'file:':'https:'},matchMedia:()=>media,addEventListener:(name,fn)=>events.set(name,fn)});
  return {get:id=>elements.get(id),emit:(name,event={})=>events.get(name)?.(event)};
}
function offer(app, prompt) {
  let prevented=false;
  app.emit('beforeinstallprompt',{preventDefault(){prevented=true;},prompt});
  assert.ok(prevented);
}
test('native install button waits for the browser event and consumes its prompt only on click',async()=>{
  const app=setup(),button=app.get('install-app');
  assert.equal(button.hidden,true);
  app.get('install-help').click();assert.equal(app.get('install-guide').hidden,false);
  let calls=0,resolve;
  offer(app,()=>{calls++;return new Promise(r=>{resolve=r;});});
  assert.equal(button.hidden,false);assert.equal(button.textContent,'Install app');assert.equal(calls,0);
  const pending=button.click();assert.equal(calls,1,'prompt called synchronously in click handler');
  assert.equal(button.disabled,true);button.click();assert.equal(calls,1);
  resolve({outcome:'accepted'});await pending;
  assert.equal(button.textContent,'Installed');assert.equal(button.disabled,true);
  assert.equal(app.get('install-guide').hidden,true);
});
test('dismissal and prompt failure can recover when the browser offers installation again',async()=>{
  const app=setup(),button=app.get('install-app');
  offer(app,async()=>({outcome:'dismissed'}));await button.click();
  assert.equal(button.hidden,true);assert.match(app.get('install-hint').textContent,/cancelled/);
  offer(app,async()=>{throw new Error('NotAllowedError');});await button.click();
  assert.match(app.get('install-hint').textContent,/unavailable/);assert.equal(app.get('install-guide').hidden,false);
  offer(app,async()=>({outcome:'accepted'}));await button.click();assert.equal(button.textContent,'Installed');
});
test('installed apps suppress prompts, including an install completed through the browser menu',()=>{
  const app=setup();app.emit('appinstalled');
  let calls=0;offer(app,()=>{calls++;});app.get('install-app').click();assert.equal(calls,0);assert.equal(app.get('install-app').textContent,'Installed');
  assert.equal(setup({installed:true}).get('install-app').disabled,true);
});
test('browsers without a native prompt show device-neutral installation help',()=>{
  const app=setup({native:false});
  assert.equal(app.get('install-app').hidden,false);assert.equal(app.get('install-app').textContent,'How to install');
  app.get('install-app').click();assert.equal(app.get('install-guide').hidden,false);
  assert.equal(app.get('install-help').attributes['aria-expanded'],'true');
  assert.doesNotMatch(app.get('offline-status').textContent,/Safari|iPad/);
});
test('downloaded HTML directs installation to the online app without registering a worker',()=>{
  const app=setup({local:true});
  assert.equal(app.get('offline-status').textContent,'HTML edition');assert.match(app.get('install-hint').textContent,/online app/);
  let calls=0;offer(app,()=>{calls++;});app.get('install-app').click();assert.equal(calls,0);
});
