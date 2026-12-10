const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const source=fs.readFileSync(require('node:path').join(__dirname,'../race-sw.js'),'utf8');
const current=source.match(/const CACHE = '([^']+)'/)[1];
const assets=JSON.parse(source.match(/const ASSETS = (\[[\s\S]*?\]);/)[1]);
const inline='/assets/race/camp-race-offline';
function worker({fill=false}={}){
  const stores=new Map(),handlers=new Map(),origin='https://example.test';let network=0;
  const key=value=>new URL(typeof value==='string'?value:value.url,origin).pathname;
  const cache=name=>{
    if(!stores.has(name))stores.set(name,new Map());const data=stores.get(name);
    return {async match(url){return data.get(key(url))?.clone();},async addAll(urls){if(!fill)throw new Error('offline');for(const url of urls)data.set(key(url),new Response(key(url)===inline?'INLINE SHELL':key(url)==='/race'?'NORMAL SHELL':'asset'));}};
  };
  class WorkerRequest extends Request {constructor(url,options){super(new URL(url,origin),options);}}
  vm.runInNewContext(source,{URL,Request:WorkerRequest,Response,Headers,Set,caches:{open:async name=>cache(name),keys:async()=>[...stores.keys()],delete:async name=>stores.delete(name)},fetch:async()=>{network++;throw new Error('offline');},self:{location:{origin},addEventListener:(name,fn)=>handlers.set(name,fn),clients:{claim:async()=>{}},skipWaiting:async()=>{}}});
  return {
    stores,cache,
    save(name,url,body){cache(name);stores.get(name).set(url,new Response(body,{headers:{'Content-Type':'text/html','Content-Disposition':'attachment; filename="CampRace.html"'}}));},
    seed(){for(const url of assets)this.save(current,url,url===inline?'INLINE SHELL':url==='/race'?'NORMAL SHELL':'asset');},
    fetch(url,{method='GET',mode='navigate'}={}){let response;handlers.get('fetch')({request:{url:new URL(url,origin).href,method,mode},respondWith:p=>{response=p;}});return response;},
    async prepare(){let result,pending;handlers.get('message')({data:{type:'PREPARE_OFFLINE'},ports:[{postMessage:value=>{result=value;}}],waitUntil:p=>{pending=p;}});await pending;return result;},
    async activate(){let pending;handlers.get('activate')({waitUntil:p=>{pending=p;}});await pending;},
    network:()=>network
  };
}
test('all race URL forms and query strings launch the cached app with zero network',async()=>{
  const w=worker();w.seed();for(const url of ['/race','/race/','/race.html','/race/index.html','/race?source=pwa'])assert.equal(await(await w.fetch(url)).text(),'NORMAL SHELL');assert.equal(w.network(),0);
});
test('missing external assets use a complete inline edition and remove download headers',async()=>{
  const w=worker();w.seed();w.stores.get(current).delete('/assets/race/base.css');
  const response=await w.fetch('/race/');assert.equal(await response.text(),'INLINE SHELL');assert.equal(response.headers.get('Content-Disposition'),null);
  assert.equal((await w.prepare()).ready,true);assert.equal((await w.prepare()).complete,false);assert.equal(w.network(),0);
});
test('an older self-contained edition recovers a missing current cache without mixing script versions',async()=>{
  const w=worker();w.save('camp-race-previous',inline,'PREVIOUS INLINE');assert.equal(await(await w.fetch('/race')).text(),'PREVIOUS INLINE');assert.equal((await w.prepare()).ready,true);
});
test('offline readiness verifies saved files and repairs an empty cache when network returns',async()=>{
  const offline=worker();assert.equal((await offline.prepare()).ready,false);
  const online=worker({fill:true});const state=await online.prepare();assert.equal(state.ready,true);assert.equal(state.complete,true);
});
test('race worker never intercepts sales, APIs, cross-origin requests or writes',()=>{
  const w=worker();for(const url of ['/sales','/api/sales','/','https://other.test/race'])assert.equal(w.fetch(url),undefined);assert.equal(w.fetch('/race',{method:'POST'}),undefined);
});
test('activation retains one old race recovery copy and preserves unrelated caches',async()=>{
  const w=worker();w.cache('unrelated');w.cache('camp-race-ancient');w.cache('camp-race-previous');w.cache(current);await w.activate();assert.deepEqual([...w.stores.keys()],['unrelated','camp-race-previous',current]);
});
