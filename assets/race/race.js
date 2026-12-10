(() => {
  'use strict';
  const model = window.CampRaceModel, $ = id => document.getElementById(id);
  const canvas = $('track'), ctx = canvas.getContext('2d'), confetti = $('confetti'), fx = confetti.getContext('2d');
  const colors = ['#ed4156', '#2e73ec', '#f5b52e', '#9b63d9', '#13a98c', '#ed7d32', '#e94a9a'];
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
  let edition = 'paperback', race = null, started = 0, state = 'ready', frame = 0, width = 0, height = 0;
  let particles = [], celebrationStart = 0, lastTimer = '', lastPhase = '';
  const sound = window.CampRaceSound;
  function roundedRect(x,y,w,h,r) {
    ctx.moveTo(x+r,y);ctx.lineTo(x+w-r,y);ctx.quadraticCurveTo(x+w,y,x+w,y+r);
    ctx.lineTo(x+w,y+h-r);ctx.quadraticCurveTo(x+w,y+h,x+w-r,y+h);
    ctx.lineTo(x+r,y+h);ctx.quadraticCurveTo(x,y+h,x,y+h-r);
    ctx.lineTo(x,y+r);ctx.quadraticCurveTo(x,y,x+r,y);ctx.closePath();
  }
  const mod = (v, n) => ((v % n) + n) % n;
  function shade(hex,amount) { const rgb=parseInt(hex.slice(1),16);return `rgb(${Math.round((rgb>>16)*amount)},${Math.round((rgb>>8&255)*amount)},${Math.round((rgb&255)*amount)})`; }
  function stadiumBackdrop(scroll=0) {
    const sky=ctx.createLinearGradient(0,0,0,height*.62);sky.addColorStop(0,'#ccdfed');sky.addColorStop(1,'#eff4f3');ctx.fillStyle=sky;ctx.fillRect(0,0,width,height);
    // Floodlights and a covered grandstand sit opposite our spectator seats.
    for(let i=-1;i<5;i++) {
      const x=i*330-mod(scroll*.08,330);
      ctx.fillStyle='#859caa';ctx.fillRect(x+170,67,3,height*.32);
      ctx.fillStyle='#f7fafb';ctx.fillRect(x+153,62,38,8);
    }
    const roof=height*.37,standBottom=height*.57;
    ctx.fillStyle='#526777';ctx.fillRect(0,roof,width,standBottom-roof);
    for(let row=0;row<6;row++) {
      const y=roof+10+row*12;
      ctx.fillStyle=row%2?'#627788':'#435b6f';ctx.fillRect(0,y,width,12);
      for(let seat=0;seat<Math.ceil(width/13)+2;seat++) {
        const x=seat*13-mod(scroll*.16,13),shade=['#e4c29f','#e9dfca','#ed6673','#5ba1df','#eecc55'][(seat*3+row*7)%5];
        ctx.fillStyle=shade;ctx.beginPath();ctx.arc(x,y+3,2.5,0,Math.PI*2);ctx.fill();ctx.fillRect(x-3,y+6,6,4);
      }
    }
    ctx.fillStyle='#263e50';ctx.beginPath();ctx.moveTo(0,roof-7);ctx.lineTo(width,roof-7);ctx.lineTo(width,roof+3);ctx.lineTo(0,roof+3);ctx.fill();
    ctx.fillStyle='#f3f5f4';ctx.fillRect(0,standBottom,width,25);
    ctx.font='700 12px "Space Grotesk",sans-serif';ctx.textAlign='center';
    for(let i=-1;i<Math.ceil(width/240)+1;i++){ctx.fillStyle=i%2?'#2457df':'#344f5c';ctx.fillText(i%2?'FORMULA RACING CAMP':'READ TODAY. RACE TOMORROW.',i*240+120-mod(scroll*.25,240),standBottom+17);}
    ctx.fillStyle='#adc5ab';ctx.fillRect(0,standBottom+25,width,height-standBottom-25);
  }
  function resize() {
    const rect=$('circuit').getBoundingClientRect(),dpr=Math.min(devicePixelRatio||1,2);
    // ResizeObserver can briefly report a collapsed layout during navigation.
    // Keep the last valid frame until the circuit has usable dimensions.
    if(rect.width<120 || rect.height<160)return;
    width=rect.width;height=rect.height;
    for(const c of [canvas,confetti]){c.width=Math.round(width*dpr);c.height=Math.round(height*dpr);c.getContext('2d').setTransform(dpr,0,0,dpr,0,0);}
    paint(performance.now());
  }
  function spectator2D(racers,elapsed) {
    const low=Math.min(...racers.map(r=>r.progress)),high=Math.max(...racers.map(r=>r.progress));
    const middle=(low+high)/2,worldScale=Math.min(width*5.5,(width-125)/Math.max(.05,high-low));
    stadiumBackdrop(middle*12000);
    const roadTop=height*.66,roadBottom=height*.86;
    ctx.fillStyle='#4d565e';ctx.fillRect(0,roadTop,width,roadBottom-roadTop);
    ctx.fillStyle='#626a70';ctx.fillRect(0,roadTop,width,3);
    for(let i=-1;i<width/45+2;i++){
      const x=i*45-mod(middle*9000,45);ctx.fillStyle=i%2?'#e6e6de':'#db5456';ctx.fillRect(x,roadTop-5,45,5);ctx.fillRect(x,roadBottom,45,5);
    }
    ctx.strokeStyle='#ffffff40';ctx.lineWidth=1;ctx.setLineDash([28,35]);ctx.lineDashOffset=middle*5000;ctx.beginPath();ctx.moveTo(0,height*.78);ctx.lineTo(width,height*.78);ctx.stroke();ctx.setLineDash([]);
    const finishX=width*.5+(1-middle)*worldScale;
    if(finishX>-20&&finishX<width+20) {
      for(let row=0;row<8;row++)for(let col=0;col<2;col++){ctx.fillStyle=(row+col)%2?'#26343e':'#f6f7f3';ctx.fillRect(finishX+col*7,roadTop+row*(roadBottom-roadTop)/8,7,(roadBottom-roadTop)/8);}
      ctx.fillStyle='#304856';ctx.fillRect(finishX,roadTop-65,3,65);
      for(let y=0;y<3;y++)for(let x=0;x<5;x++){ctx.fillStyle=(x+y)%2?'#213442':'white';ctx.fillRect(finishX+3+x*6,roadTop-65+y*6,6,6);}
    }
    const plates=[];
    racers.slice().sort((a,b)=>(a.car.grid%3)-(b.car.grid%3)).forEach(({car,progress})=>{
      const row=car.grid%3,x=width*.5+(progress-middle)*worldScale,y=roadTop+17+row*24;
      const scale=(width<600?.47:.75)+row*.035;
      ctx.save();ctx.translate(x,y);ctx.scale(scale,scale);
      ctx.fillStyle='#172b3b38';ctx.beginPath();ctx.ellipse(0,5,62,6,0,0,Math.PI*2);ctx.fill();
      // Side silhouette: slick tyres, floor, sidepod, sculpted nose, halo and wings.
      for(const wheelX of [-34,35]) {
        ctx.fillStyle='#18232d';ctx.beginPath();ctx.arc(wheelX,-5,13,0,Math.PI*2);ctx.fill();
        ctx.strokeStyle='#c2c8cc';ctx.lineWidth=2;ctx.beginPath();ctx.arc(wheelX,-5,8,0,Math.PI*2);ctx.stroke();
        ctx.save();ctx.translate(wheelX,-5);ctx.rotate(state==='running'?elapsed*.04:0);ctx.strokeStyle='#76838b';ctx.beginPath();ctx.moveTo(-7,0);ctx.lineTo(7,0);ctx.moveTo(0,-7);ctx.lineTo(0,7);ctx.stroke();ctx.restore();
      }
      ctx.fillStyle='#25333d';ctx.fillRect(-48,-5,105,5);
      ctx.fillStyle=colors[car.index];ctx.beginPath();ctx.moveTo(-42,-11);ctx.lineTo(-27,-22);ctx.lineTo(-10,-22);ctx.lineTo(0,-30);ctx.lineTo(13,-17);ctx.lineTo(49,-10);ctx.lineTo(54,-5);ctx.lineTo(-43,-5);ctx.closePath();ctx.fill();
      ctx.fillStyle=shade(colors[car.index],.75);ctx.fillRect(-26,-16,34,10);
      ctx.fillStyle='#eef2f3';ctx.fillRect(-23,-14,23,3);
      ctx.fillStyle='#1b2c3a';ctx.fillRect(-52,-29,4,23);ctx.fillRect(-58,-32,21,5);ctx.fillRect(46,-7,17,4);
      ctx.fillStyle=colors[car.index];ctx.fillRect(-58,-35,21,4);ctx.fillRect(46,-10,17,3);
      ctx.fillStyle='#f0eee3';ctx.beginPath();ctx.arc(4,-26,6,0,Math.PI*2);ctx.fill();ctx.fillStyle='#273f50';ctx.fillRect(5,-29,6,4);
      ctx.strokeStyle='#c4cfd7';ctx.lineWidth=3;ctx.beginPath();ctx.moveTo(-7,-21);ctx.quadraticCurveTo(5,-42,20,-18);ctx.stroke();
      ctx.restore();
      let py=y-42*scale;
      while(plates.some(p=>Math.abs(p.x-x)<39&&Math.abs(p.y-py)<20))py-=21;
      plates.push({x,y:py});ctx.fillStyle=colors[car.index];ctx.beginPath();roundedRect(x-19,py-14,38,19,4);ctx.fill();ctx.fillStyle=car.index===2?'#273040':'white';ctx.textAlign='center';ctx.font='700 11px sans-serif';ctx.fillText(String(car.label),x,py);
    });
    // The near-side safety barrier places the viewer in the spectator enclosure.
    ctx.fillStyle='#80919a';ctx.fillRect(0,height*.91,width,3);ctx.fillStyle='#b1bfc4';ctx.fillRect(0,height*.935,width,4);
    for(let i=0;i<width;i+=130){ctx.fillStyle='#6c818c';ctx.fillRect(i,height*.89,4,height*.11);}
  }
  function positions(fraction) {
    const cars=race?race.cars:model.editions[edition].map((label,index)=>({label,index,grid:index}));
    return cars.map(car=>({car,progress:race?model.progress(race,car,fraction):-.007*car.grid}));
  }
  function paint(now) {
    if(!width || !height)return;
    const elapsed=state==='running'?Math.min(model.duration,now-started):state==='finished'?model.duration:0;
    const fraction=elapsed/model.duration;
    spectator2D(positions(fraction),elapsed);
    if(state==='running') {
      sound.update(fraction);
      const remaining=(Math.max(0,model.duration-elapsed)/1000).toFixed(1);
      if(lastTimer!==remaining){$('timer').innerHTML=remaining+'<small> SEC</small>';lastTimer=remaining;}
      const phase=fraction<.15?'LIGHTS OUT':fraction<.55?'THE CHASE':fraction<.83?'WHEEL TO WHEEL':'FINAL SECTOR';
      if(lastPhase!==phase){$('phase').textContent=phase;$('track-message').textContent=fraction<.15?'Lights out. Away we go!':fraction<.55?'Braking late. Chasing the pack.':fraction<.83?'A move is building…':'Side by side. All the way to the line.';lastPhase=phase;}
      if(elapsed>=model.duration)finish(now);
    }
  }
  function burst(now) {
    celebrationStart=now;
    particles=Array.from({length:reduced?0:150},(_,i)=>({x:i%2?width*.13:width*.87,y:height*.62,vx:(i%2?1:-1)*(1+Math.random()*5),vy:-3-Math.random()*7,spin:Math.random()*6,color:colors[i%colors.length]}));
  }
  function drawConfetti(now) {
    fx.clearRect(0,0,width,height);
    if(!particles.length)return;
    const t=(now-celebrationStart)/16.667;
    if(t>180){particles=[];return;}
    fx.globalAlpha=Math.min(1,(180-t)/35);
    for(const p of particles){fx.save();fx.translate(p.x+p.vx*t,p.y+p.vy*t+.055*t*t);fx.rotate(p.spin+t*.08);fx.fillStyle=p.color;fx.fillRect(-3,-2,6,4*Math.cos(t*.1+p.spin));fx.restore();}
    fx.globalAlpha=1;
  }
  function animate(now) {
    frame=0;paint(now);drawConfetti(now);
    if(state==='running'||particles.length)frame=requestAnimationFrame(animate);
  }
  function schedule(){if(!frame)frame=requestAnimationFrame(animate);}
  function updateGrid() {
    $('grid').replaceChildren(...model.editions[edition].map((price,index)=>{const span=document.createElement('span');span.className='grid-car';span.style.setProperty('--car',colors[index]);const dot=document.createElement('i');dot.setAttribute('aria-hidden','true');span.append(dot,document.createTextNode(price==='Free'?'Free':'₹'+price));return span;}));
    $('grid-title').textContent='THE '+edition.toUpperCase()+' GRID';
    $('odds').textContent=(edition==='paperback'?'Paperback: ₹299, ₹289, ₹279, ₹269 and ₹259 each have a 19% chance.':'Hardcover: ₹499, ₹509, ₹519, ₹529 and ₹539 each have a 19% chance.')+' Free has a 5% chance. Race picks the outcome at the start with your device’s secure random generator. The ten-second race animates that draw, with the selected car coming through to win.';
    document.querySelectorAll('[data-edition]').forEach(button=>button.setAttribute('aria-pressed',String(button.dataset.edition===edition)));
  }
  function clearResult() {
    $('finish').hidden=true;$('result-price').textContent='';$('result-detail').textContent='';$('announcement').textContent='';
    $('payment-qr').hidden=true;$('payment-qr').replaceChildren();$('payment-qr').removeAttribute('aria-label');
    document.querySelector('.finish-card').classList.remove('has-payment');
    particles=[];fx.clearRect(0,0,width,height);
  }
  function startRace() {
    if(state==='running')return;
    clearResult();
    try {race=model.createRace(edition,model.choose(edition,model.draw(window.crypto)));}
    catch { $('announcement').textContent='Secure random selection is unavailable in this browser. Please open CampRace in a current browser.';return; }
    state='running';started=performance.now();lastTimer='';lastPhase='';
    $('race').disabled=true;$('race').querySelector('span').textContent='Racing…';$('race-badge').textContent='RACE IN PROGRESS';
    document.querySelectorAll('[data-edition]').forEach(button=>button.disabled=true);
    canvas.setAttribute('aria-label','The '+edition+' price race is in progress. The winner is revealed after ten seconds.');
    $('announcement').textContent='Lights out! Your '+edition+' race has started. The price will be revealed at the finish.';
    sound.start();
    schedule();
  }
  function finish(now) {
    state='finished';const price=model.editions[edition][race.winner];
    sound.finish(model.shouldCelebrate(edition,price));
    $('result-price').textContent=price==='Free'?'FREE':'₹'+price;
    $('result-title').textContent=price==='Free'?'You won a free book!':'Your winning price';
    $('result-detail').textContent=edition==='paperback'?'Formula Racing Camp · Paperback':'Formula Racing Camp · Hardcover';
    const payment=model.paymentURI(edition,price);
    if(payment) {
      const qr=qrcode(0,'H');qr.addData(payment);qr.make();
      $('payment-qr').innerHTML=qr.createSvgTag({cellSize:4,margin:16,scalable:true}).replace('<svg','<svg shape-rendering="crispEdges"');
      $('payment-qr').setAttribute('aria-label','Scan to pay ₹'+price+' to srilatha.tirumale@oksbi');
      $('payment-qr').hidden=false;document.querySelector('.finish-card').classList.add('has-payment');
    }
    $('timer').innerHTML='0.0<small> SEC</small>';$('phase').textContent='CHEQUERED FLAG';$('race-badge').textContent='RACE COMPLETE';$('track-message').textContent='Across the line. Your price is ready.';
    $('finish').hidden=false;$('race').disabled=false;$('race').querySelector('span').textContent='Race again';
    document.querySelectorAll('[data-edition]').forEach(button=>button.disabled=false);
    const message=edition+' race finished. '+(price==='Free'?'You won a free book!':'Your winning price is '+price+' rupees.');
    canvas.setAttribute('aria-label',message);$('announcement').textContent=message;$('again').focus({preventScroll:true});if(model.shouldCelebrate(edition,price))burst(now);
  }
  document.querySelectorAll('[data-edition]').forEach(button=>button.addEventListener('click',()=>{
    if(state==='running'||edition===button.dataset.edition)return;
    edition=button.dataset.edition;state='ready';race=null;clearResult();updateGrid();$('timer').innerHTML='10.0<small> SEC</small>';$('phase').textContent='READY TO RACE';$('race-badge').textContent='READY ON THE GRID';$('track-message').textContent='Your grid is ready. Let’s race.';$('race').querySelector('span').textContent='Race';canvas.setAttribute('aria-label',edition+' cars ready on the starting grid. Choose Race to start.');paint(performance.now());
  }));
  $('race').addEventListener('click',startRace);$('again').addEventListener('click',startRace);
  $('sound-toggle').disabled=!sound.supported;
  if(!sound.supported)$('sound-toggle').textContent='Sound unavailable';
  $('sound-toggle').addEventListener('click',()=>{
    sound.setEnabled(!sound.enabled);$('sound-toggle').textContent=sound.enabled?'Sound on':'Sound off';
    $('sound-toggle').setAttribute('aria-pressed',String(sound.enabled));
    if(sound.enabled && state==='running')sound.start();
  });
  $('odds-toggle').addEventListener('click',()=>{const open=$('odds-toggle').getAttribute('aria-expanded')!=='true';$('odds-toggle').setAttribute('aria-expanded',String(open));$('odds').hidden=!open;});
  // Keep the elapsed race time when a background tab resumes; never redraw a winner.
  document.addEventListener('visibilitychange',()=>{if(document.hidden)sound.stop();else if(state==='running'){sound.start();schedule();}});
  updateGrid();resize();
  if(window.ResizeObserver)new ResizeObserver(resize).observe($('circuit'));
  else addEventListener('resize',resize);
  window.campRaceReady=true;$('boot-status').hidden=true;$('race').disabled=false;
})();
