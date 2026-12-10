const test = require('node:test');
const assert = require('node:assert/strict');
const model = require('../assets/race/model');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

test('CampRace and its offline download carry noindex and stay outside the sitemap', () => {
  const root=path.resolve(__dirname,'..'),config=require('../vercel.json');
  for(const route of ['/race','/race.html','/assets/race/camp-race-offline.html','/assets/race/camp-race-offline']) {
    const rule=config.headers.find(rule=>rule.source===route);
    assert.ok(rule?.headers.some(h=>h.key==='X-Robots-Tag'&&/\bnoindex\b/.test(h.value)),route+' HTTP noindex');
  }
  for(const file of ['race.html','assets/race/camp-race-offline.html']) {
    assert.match(fs.readFileSync(path.join(root,file),'utf8'),/<meta name="robots" content="noindex,/);
  }
  const offline=fs.readFileSync(path.join(root,'assets/race/camp-race-offline.html'),'utf8');
  const scripts=Array.from(offline.matchAll(/<script>([\s\S]*?)<\/script>/g));
  assert.equal(scripts.length,5);
  for(const script of scripts)assert.doesNotThrow(()=>new vm.Script(script[1]),'bundled scripts must parse without replacement-string expansion');
  for(const route of ['/assets/race/camp-race-offline','/assets/race/camp-race-offline.html']) {
    assert.ok(config.headers.find(rule=>rule.source===route).headers.some(h=>h.key==='Content-Disposition'&&h.value==='attachment; filename="CampRace.html"'));
  }
  assert.doesNotMatch(fs.readFileSync(path.join(root,'sitemap.xml'),'utf8'),/\/race(?:[<./]|$)/);
  assert.doesNotMatch(fs.readFileSync(path.join(root,'robots.txt'),'utf8'),/Disallow:\s*\/race/);
});

test('all draw tickets give exact paperback odds and equal hardcover price odds', () => {
  assert.deepEqual(model.editions.hardcover,[499,509,519,529,539,'Free']);
  for (const [edition, expected] of [['paperback',[114,114,114,114,114,30]], ['hardcover',[114,114,114,114,114,30]]]) {
    const counts = model.editions[edition].map(() => 0);
    for (let ticket=0;ticket<600;ticket++) counts[model.choose(edition,ticket)]++;
    assert.deepEqual(counts,expected);
  }
  assert.throws(()=>model.choose('other',0));
  for(const ticket of [-1,600,NaN,.5])assert.throws(()=>model.choose('paperback',ticket));
});

test('secure draw rejects the biased tail before mapping a ticket', () => {
  const values=[4294967295, 4294966800, 569];
  assert.equal(model.draw({getRandomValues: array => {array[0]=values.shift();}}),569);
  assert.equal(values.length,0);
});

test('confetti is reserved for prices below the poster price and Free', () => {
  assert.deepEqual(model.editions.paperback.map(price=>model.shouldCelebrate('paperback',price)),[false,false,false,true,true,true]);
  assert.deepEqual(model.editions.hardcover.map(price=>model.shouldCelebrate('hardcover',price)),[true,true,false,false,false,true]);
});

test('paid race outcomes request the exact amount at the configured UPI ID; Free has no payment', () => {
  for(const [edition,prices] of Object.entries(model.editions)) for(const price of prices) {
    const value=model.paymentURI(edition,price);
    if(price==='Free'){assert.equal(value,'');continue;}
    const uri=new URL(value);
    assert.equal(uri.protocol,'upi:');assert.equal(uri.hostname,'pay');
    assert.equal(uri.searchParams.get('pa'),'srilatha.tirumale@oksbi');
    assert.equal(uri.searchParams.get('am'),price.toFixed(2));
    assert.equal(uri.searchParams.get('cu'),'INR');
    assert.equal(uri.searchParams.get('tn'),'CampRace '+(edition==='paperback'?'Paperback':'Hardcover'));
  }
  assert.throws(()=>model.paymentURI('paperback',0));
  assert.throws(()=>model.paymentURI('hardcover',489));
});

test('every possible winner starts behind, stays monotonic and finishes first at ten seconds', () => {
  assert.equal(model.duration,10000);
  for(const edition of Object.keys(model.editions))for(let winner=0;winner<model.editions[edition].length;winner++)for(const random of [()=>.05,()=>.5,()=>.95]) {
    const race=model.createRace(edition,winner,random), chosen=race.cars[winner];
    for(const t of [0,.01,.1,.25,.5]) assert.ok(race.cars.some(car=>model.progress(race,car,t)>model.progress(race,chosen,t)),'winner starts behind the pack');
    for(const car of race.cars) {
      let previous=-Infinity;
      for(let step=0;step<=1000;step++) {
        const p=model.progress(race,car,step/1000);
        assert.ok(p>=previous,'cars must never reverse');previous=p;
        if(step<1000)assert.ok(p<1,'no car crosses the finish early');
      }
    }
    assert.equal(model.progress(race,chosen,1),1);
    assert.ok(race.cars.filter(car=>car!==chosen).every(car=>model.progress(race,car,1)<1));
  }
});


test('the final chase closes smoothly without a last-second speed jump', () => {
  for (const edition of Object.keys(model.editions)) for (let winner=0;winner<6;winner++) {
    const race=model.createRace(edition,winner,()=>.5), chosen=race.cars[winner];
    const lead=t=>model.progress(race,chosen,t)-Math.max(...race.cars.filter(c=>c!==chosen).map(c=>model.progress(race,c,t)));
    for (const t of [.8,.9,.94]) assert.ok(lead(t)<0,'chosen car remains in the chase');
    assert.ok(lead(.97)>0);
    const rival=race.cars.find(c=>c.grid===1);assert.notEqual(rival.grid%3,chosen.grid%3,'closest rival is in another spectator row');
    for(const car of race.cars)for(const other of race.cars)if(car.grid<other.grid && car.grid%3===other.grid%3)assert.ok(Math.abs(model.progress(race,car,1)-model.progress(race,other,1))>.02,'same-row cars stay visually separated at the line'); assert.ok(lead(1)>0 && lead(1)<.002,'narrow winning margin');
    const speed=t=>(model.progress(race,chosen,t+.001)-model.progress(race,chosen,t))/.001;
    assert.ok(speed(.98)/speed(.6)<1.12,'no finish-line speed spike');
  }
});

test('PWA precaches a complete, isolated race with versioned assets', () => {
  const root=path.resolve(__dirname,'..');
  const manifest=JSON.parse(fs.readFileSync(path.join(root,'race.webmanifest'),'utf8'));
  assert.equal(manifest.scope,'/race'); assert.equal(manifest.start_url,'/race'); assert.equal(manifest.display,'standalone');
  const source=fs.readFileSync(path.join(root,'race-sw.js'),'utf8');
  assert.match(source,/camp-race-[a-f0-9]{16}/); assert.doesNotMatch(source,/__VERSION__|__ASSETS__/);
  const assets=JSON.parse(source.match(/const ASSETS = ([\s\S]*?);/)[1]);
  for(const asset of assets) {
    const file=asset==='/race'?'race.html':asset==='/assets/race/camp-race-offline'?'assets/race/camp-race-offline.html':asset.slice(1);
    assert.ok(fs.existsSync(path.join(root,file)),file);
  }
  assert.ok(assets.includes('/assets/race/sound.js'));
  assert.ok(assets.includes('/assets/upi/qrcode.js'));
  assert.ok(!assets.some(url=>/sales|api|contact/.test(url)));
  assert.doesNotMatch(fs.readFileSync(path.join(root,'assets/race/base.css'),'utf8'),/@import/);
  assert.doesNotMatch(fs.readFileSync(path.join(root,'assets/race/race.js'),'utf8'),/ctx\.roundRect/);
});
