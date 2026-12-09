(() => {
  'use strict';
  const model = window.CampRaceModel, $ = id => document.getElementById(id);
  const canvas = $('track'), ctx = canvas.getContext('2d'), confetti = $('confetti'), fx = confetti.getContext('2d');
  const colors = ['#ed4156', '#2e73ec', '#f5b52e', '#9b63d9', '#13a98c', '#ed7d32', '#e94a9a'];
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
  let edition = 'paperback', view = '3d', race = null, started = 0, state = 'ready', frame = 0, width = 0, height = 0;
  let particles = [], celebrationStart = 0, lastTimer = '', lastPhase = '';
  let camera = { x:0, z:0, yaw:null, zoom:1 };
  const control = [[90,100],[-135,100],[-210,85],[-232,35],[-205,-30],[-145,-80],[-85,-76],[-65,-30],[-15,-20],[12,-83],[105,-95],[205,-73],[230,-23],[195,15],[142,12],[111,53]];
  const mod = (v, n) => ((v % n) + n) % n;
  const lerp = (a, b, t) => a + (b - a) * t;
  function spline(t) {
    const f = mod(t, 1) * control.length, i = Math.floor(f), u = f - i;
    const p = [-1,0,1,2].map(n => control[mod(i + n, control.length)]);
    return [0,1].map(axis => .5 * ((2*p[1][axis]) + (-p[0][axis]+p[2][axis])*u + (2*p[0][axis]-5*p[1][axis]+4*p[2][axis]-p[3][axis])*u*u + (-p[0][axis]+3*p[1][axis]-3*p[2][axis]+p[3][axis])*u*u*u));
  }
  // Resample by distance, then build a travel-time map: accelerate out of corners,
  // brake into hairpins. Both spectator views use the same race progress.
  const raw = Array.from({length:1601}, (_,i) => spline(i/1600));
  const lengths = [0];
  for (let i=1;i<raw.length;i++) lengths[i] = lengths[i-1] + Math.hypot(raw[i][0]-raw[i-1][0],raw[i][1]-raw[i-1][1]);
  const trackLength = lengths.at(-1), track = [];
  let cursor = 1;
  for (let i=0;i<=800;i++) {
    const distance = i/800*trackLength;
    while (cursor<lengths.length-1 && lengths[cursor]<distance) cursor++;
    const t = (distance-lengths[cursor-1])/(lengths[cursor]-lengths[cursor-1]);
    track.push(raw[cursor-1].map((v,axis)=>lerp(v,raw[cursor][axis],t)));
  }
  function location(progress, lane = 0) {
    const f = mod(progress,1)*800, i = Math.floor(f), t = f-i;
    const p = track[i], q = track[(i+1)%800], before = track[mod(i-2,800)], after = track[(i+2)%800];
    const angle = Math.atan2(after[1]-before[1],after[0]-before[0]);
    return {x:lerp(p[0],q[0],t)-Math.sin(angle)*lane,z:lerp(p[1],q[1],t)+Math.cos(angle)*lane,angle};
  }
  const travel = [0];
  for(let i=1;i<=800;i++) {
    const a=location((i-2)/800).angle,b=location((i+2)/800).angle;
    const bend=Math.abs(Math.atan2(Math.sin(b-a),Math.cos(b-a)));
    travel[i]=travel[i-1]+1+Math.min(2,bend*9);
  }
  const travelTotal=travel.at(-1);
  function distanceAt(time) {
    const laps=Math.floor(time), target=mod(time,1)*travelTotal;
    let low=0,high=800;
    while(high-low>1){const mid=(low+high)>>1;if(travel[mid]>target)high=mid;else low=mid;}
    return laps+(low+(target-travel[low])/(travel[high]-travel[low]))/800;
  }
  function project(x,y,z) {
    x-=camera.x;z-=camera.z;
    // A spectator's eye line, about ten degrees above the road, rather than an
    // aerial/isometric view. The lens pans with the pack around the circuit.
    const yaw=camera.yaw??0, tilt=1.40;
    const xx=x*Math.cos(yaw)+z*Math.sin(yaw),zz=z*Math.cos(yaw)-x*Math.sin(yaw);
    const depth=zz*Math.sin(tilt)+y*Math.cos(tilt), perspective=900/(900-depth);
    const scale=Math.min((width-65)/(width<600?390:560),(height-145)/(width<600?380:260))*camera.zoom;
    return {x:width/2+xx*scale*perspective,y:height*.73+(zz*Math.cos(tilt)-y*Math.sin(tilt))*scale*perspective,depth,scale:scale*perspective};
  }
  function polygon(points, color, stroke) {
    ctx.beginPath(); points.forEach((p,i)=>{const q=project(...p);if(i===0)ctx.moveTo(q.x,q.y);else ctx.lineTo(q.x,q.y);});ctx.closePath();
    ctx.fillStyle=color;ctx.fill();if(stroke){ctx.strokeStyle=stroke;ctx.lineWidth=.7;ctx.stroke();}
  }
  function strip(from,to,inner,outer,color,y=.05) {
    const points=[];
    for(let p=from;p<=to+.00001;p+=(to-from)/3){const q=location(p,inner);points.push([q.x,y,q.z]);}
    for(let p=to;p>=from-.00001;p-=(to-from)/3){const q=location(p,outer);points.push([q.x,y,q.z]);}
    polygon(points,color);
  }
  function lineAt(progress,from,to,color,lineWidth=1) {
    const a=location(progress,from),b=location(progress,to),p=project(a.x,.12,a.z),q=project(b.x,.12,b.z);
    ctx.beginPath();ctx.moveTo(p.x,p.y);ctx.lineTo(q.x,q.y);ctx.strokeStyle=color;ctx.lineWidth=lineWidth;ctx.stroke();
  }
  function boxFaces(x,y,z,sx,sy,sz,color, transform = p => p) {
    const p=[[x-sx/2,y,z-sz/2],[x+sx/2,y,z-sz/2],[x+sx/2,y,z+sz/2],[x-sx/2,y,z+sz/2],
      [x-sx/2,y+sy,z-sz/2],[x+sx/2,y+sy,z-sz/2],[x+sx/2,y+sy,z+sz/2],[x-sx/2,y+sy,z+sz/2]].map(transform);
    return [[[0,1,5,4],shade(color,.66)],[[1,2,6,5],shade(color,.82)],[[2,3,7,6],shade(color,.7)],[[3,0,4,7],shade(color,.86)],[[4,5,6,7],color]].map(([ids,c])=>({points:ids.map(i=>p[i]),color:c}));
  }
  function shade(hex,amount) { const rgb=parseInt(hex.slice(1),16);return `rgb(${Math.round((rgb>>16)*amount)},${Math.round((rgb>>8&255)*amount)},${Math.round((rgb&255)*amount)})`; }
  function renderFaces(faces) {
    faces.forEach(face=>face.depth=face.points.reduce((sum,p)=>sum+project(...p).depth,0)/face.points.length);
    faces.sort((a,b)=>a.depth-b.depth).forEach(face=>polygon(face.points,face.color));
  }
  let background;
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
  function drawBackground() {
    stadiumBackdrop();
    ctx.save();ctx.beginPath();ctx.rect(0,height*.62,width,height*.38);ctx.clip();
    // Grass, run-off, tyre barriers and red/white kerbs follow the actual circuit.
    for(let i=0;i<200;i++)strip(i/200,(i+1)/200,-24,24,'#c7d6c9',0);
    for(let i=0;i<200;i++)strip(i/200,(i+1)/200,-15,15,i%3===0?'#424c52':'#444e54',.02);
    for(let i=0;i<180;i++)for(const side of [-1,1])strip(i/180,(i+1)/180,side*13.1,side*15.5,i%2?'#f4f2e9':'#dd5658',.07);
    for(let i=0;i<120;i++)for(const side of [-1,1])strip(i/120,(i+1)/120,side*15.8,side*16.2,'#e3e9e0',.03);
    // Broken centre line and starting boxes on the main straight.
    for(let i=0;i<72;i++)strip(i/72,(i+.35)/72,-.17,.17,'#c4cac6',.09);
    for(let row=0;row<4;row++)for(let side=0;side<2;side++) {
      const p=mod(-.008-row*.009-side*.004,1),lane=side?4:-4;
      lineAt(p,lane-2,lane+2,'#a9b1ae',.8);
    }
    for(let row=0;row<2;row++)for(let col=0;col<12;col++)strip(row*.002,(row+1)*.002,-13+col*26/12,-13+(col+1)*26/12,(row+col)%2?'#18272e':'#f6f7ee',.14);
    // The pit building and grandstand are full 3D solids in the perspective view.
    const scenery=[];
    scenery.push(...boxFaces(-46,0,144,155,8,16,'#b9c7d3'));
    scenery.push(...boxFaces(-46,8,144,159,2,20,'#eff2f3'));
    for(let i=0;i<11;i++)scenery.push(...boxFaces(-114+i*14,1,134,10,5,1,'#334956'));
    for(let row=0;row<4;row++)scenery.push(...boxFaces(-85,row*2,-116-row*3,105,2,3,row%2?'#7d8db0':'#dbe2e5'));
    scenery.push(...boxFaces(91,0,119,2,19,2,'#52636c'),...boxFaces(91,0,81,2,19,2,'#52636c'),...boxFaces(91,19,100,3,3,40,'#263b49'));
    renderFaces(scenery);
    // Sparse trees beyond the run-off, without obscuring the track.
    for(const [x,z] of [[-255,-35],[-242,-88],[-192,-111],[242,70],[222,104],[174,135],[55,-130],[10,135]]) {
      const p=project(x,2,z),q=project(x,12,z),s=p.scale;
      ctx.fillStyle='#778b77';ctx.fillRect(p.x-1*s,q.y,2*s,12*s);
      ctx.beginPath();ctx.ellipse(q.x,q.y,5*s,view==='2d'?5*s:7*s,0,0,Math.PI*2);ctx.fillStyle='#739b81';ctx.fill();
    }
    ctx.restore();
    if(!background)background=document.createElement('canvas');
    if(background.width!==canvas.width||background.height!==canvas.height){background.width=canvas.width;background.height=canvas.height;}
    background.getContext('2d').drawImage(canvas,0,0);
  }
  function resize() {
    const rect=$('circuit').getBoundingClientRect(),dpr=Math.min(devicePixelRatio||1,2);
    // ResizeObserver can briefly report a collapsed layout during navigation.
    // Keep the last valid projection until the circuit has usable dimensions.
    if(rect.width<120 || rect.height<160)return;
    width=rect.width;height=rect.height;
    for(const c of [canvas,confetti]){c.width=Math.round(width*dpr);c.height=Math.round(height*dpr);c.getContext('2d').setTransform(dpr,0,0,dpr,0,0);}
    drawBackground();paint(performance.now());
  }
  function carGeometry(car,p,elapsed) {
    const color=colors[car.index],faces=[];
    const transform=([x,y,z])=>[p.x+Math.cos(p.angle)*x-Math.sin(p.angle)*z,y,p.z+Math.sin(p.angle)*x+Math.cos(p.angle)*z];
    const box=(x,y,z,sx,sy,sz,c)=>faces.push(...boxFaces(x,y,z,sx,sy,sz,c,transform));
    // Low-slung monocoque, tapered nose, sidepods, front and rear wings.
    box(0,1,0,9,1.4,3.4,color);box(3.4,1.4,0,4.5,.7,1.1,color);
    box(-.6,1.5,-2.1,4,1.2,1.1,color);box(-.6,1.5,2.1,4,1.2,1.1,color);
    box(5.4,.5,0,1.4,.6,7.5,'#24323c');box(5.35,1.1,0,.6,.3,7,color);
    box(-4.7,2.6,0,1.6,.5,6.3,color);box(-4.7,1.3,-2.8,.6,1.4,.4,'#24323c');box(-4.7,1.3,2.8,.6,1.4,.4,'#24323c');
    for(const x of [-3.2,3.5])for(const z of [-3.3,3.3]) {
      box(x,.15,z,2.8,2.5,1.7,'#1d252e');box(x,2.65,z,1.8,.12,1.1,'#343e45');
      if(state==='running' && Math.floor(elapsed/60)%2)box(x,2.78,z,.35,.08,1.1,'#798078');
    }
    box(-.4,2.4,0,2.8,.4,1.7,'#172831');box(.1,2.8,0,1.2,.8,1.1,'#f1efe4');
    box(.6,2.7,-.9,1.8,.3,.2,'#c0c9ce');box(.6,2.7,.9,1.8,.3,.2,'#c0c9ce');box(1.4,2.7,0,.2,.3,1.9,'#c0c9ce');
    return faces;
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
      plates.push({x,y:py});ctx.fillStyle=colors[car.index];ctx.beginPath();ctx.roundRect(x-19,py-14,38,19,4);ctx.fill();ctx.fillStyle=car.index===2?'#273040':'white';ctx.textAlign='center';ctx.font='700 11px sans-serif';ctx.fillText(String(car.label),x,py);
    });
    // The near-side safety barrier places the viewer in the spectator enclosure.
    ctx.fillStyle='#80919a';ctx.fillRect(0,height*.91,width,3);ctx.fillStyle='#b1bfc4';ctx.fillRect(0,height*.935,width,4);
    for(let i=0;i<width;i+=130){ctx.fillStyle='#6c818c';ctx.fillRect(i,height*.89,4,height*.11);}
  }
  function positions(fraction) {
    const cars=race?race.cars:model.editions[edition].map((label,index)=>({label,index,grid:index,phase:index}));
    return cars.map(car=>{
      const progress=race?model.progress(race,car,fraction):-.007*car.grid;
      const lane=(car.grid%2===0?-4:4)+(state==='running'?Math.sin(fraction*9+car.phase)*1.2*Math.sin(fraction*Math.PI):0);
      return {car,p:location(distanceAt(progress),lane),progress};
    });
  }
  function paint(now) {
    if(!background)return;
    const elapsed=state==='running'?Math.min(model.duration,now-started):state==='finished'?model.duration:0;
    const fraction=elapsed/model.duration, racers=positions(fraction);
    if(view==='3d') {
      const middle=racers.reduce((sum,r)=>sum+r.progress,0)/racers.length;
      const focus=location(distanceAt(middle));
      const desired=focus.angle+.26, previous=camera.yaw??desired;
      camera={x:focus.x,z:focus.z,yaw:previous+Math.atan2(Math.sin(desired-previous),Math.cos(desired-previous))*.14,zoom:width<600?4.1:4.8};
      const extent=Math.max(...racers.map(({p})=>Math.abs(project(p.x,0,p.z).x-width/2)));
      if(extent>width/2-40)camera.zoom*=(width/2-40)/extent;
      drawBackground();
    }
    if(view==='2d')spectator2D(racers,elapsed);
    else {
    ctx.save();ctx.setTransform(1,0,0,1,0,0);ctx.drawImage(background,0,0);ctx.restore();
    // A soft tyre shadow anchors each car to the surface.
    for(const {p} of racers){const q=project(p.x,.1,p.z);ctx.save();ctx.translate(q.x,q.y);ctx.rotate(view==='2d'?(width<600?p.angle-Math.PI/2:p.angle):0);ctx.fillStyle='#101c2b30';ctx.beginPath();ctx.ellipse(0,1,7*q.scale,3.5*q.scale,0,0,Math.PI*2);ctx.fill();ctx.restore();}
    renderFaces(racers.flatMap(({car,p})=>carGeometry(car,p,elapsed)));
    // Number plates stay readable in both views; no selected outcome is marked.
    const labels=[];
    racers.sort((a,b)=>a.progress-b.progress).forEach(({car,p})=>{
      const q=project(p.x,12,p.z);let y=q.y-8;
      for(let attempt=0;attempt<12 && labels.some(label=>Math.abs(label.x-q.x)<35 && Math.abs(label.y-y)<18);attempt++)y-=18;
      labels.push({x:q.x,y});
      ctx.beginPath();ctx.moveTo(q.x,y+8);const anchor=project(p.x,4,p.z);ctx.lineTo(anchor.x,anchor.y);ctx.strokeStyle=colors[car.index]+'80';ctx.lineWidth=1;ctx.stroke();
      ctx.fillStyle=colors[car.index];ctx.beginPath();ctx.roundRect(q.x-18,y-10,36,18,4);ctx.fill();ctx.fillStyle=car.index===2?'#273040':'#fff';ctx.font='700 11px "DM Sans",sans-serif';ctx.textAlign='center';ctx.fillText(String(car.label),q.x,y+3);
    });
    // A rail in the foreground makes the trackside seat explicit in 3D too.
    ctx.fillStyle='#8a9ca6';ctx.fillRect(0,height*.93,width,4);
    for(let x=35;x<width;x+=180){ctx.fillStyle='#718891';ctx.fillRect(x,height*.91,5,height*.09);}
    }
    if(state==='running') {
      const remaining=(Math.max(0,model.duration-elapsed)/1000).toFixed(1);
      if(lastTimer!==remaining){$('timer').innerHTML=remaining+'<small> SEC</small>';lastTimer=remaining;}
      const phase=fraction<.15?'LIGHTS OUT':fraction<.55?'THE CHASE':fraction<.83?'WHEEL TO WHEEL':'FINAL SECTOR';
      if(lastPhase!==phase){$('phase').textContent=phase;$('track-message').textContent=fraction<.15?'Lights out. Away we go!':fraction<.55?'Braking late. Chasing the pack.':fraction<.83?'A move is building…':'The finish line is calling.';lastPhase=phase;}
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
    $('odds').textContent=(edition==='paperback'?'Paperback: ₹299, ₹289, ₹279, ₹269 and ₹259 each have a 19% chance.':'Hardcover: ₹489, ₹499, ₹509, ₹519, ₹529 and ₹539 each have an equal share of 95% (15⅚% each).')+' Free has a 5% chance. Race picks the outcome at the start with your device’s secure random generator. The ten-second race animates that draw, with the selected car coming through to win.';
    document.querySelectorAll('[data-edition]').forEach(button=>button.setAttribute('aria-pressed',String(button.dataset.edition===edition)));
  }
  function clearResult() {
    $('finish').hidden=true;$('result-price').textContent='';$('result-detail').textContent='';$('announcement').textContent='';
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
    schedule();
  }
  function finish(now) {
    state='finished';const price=model.editions[edition][race.winner];
    $('result-price').textContent=price==='Free'?'FREE':'₹'+price;
    $('result-title').textContent=price==='Free'?'You won a free book!':'Your winning price';
    $('result-detail').textContent=edition==='paperback'?'Formula Racing Camp · Paperback':'Formula Racing Camp · Hardcover';
    $('timer').innerHTML='0.0<small> SEC</small>';$('phase').textContent='CHEQUERED FLAG';$('race-badge').textContent='RACE COMPLETE';$('track-message').textContent='Across the line. A price worth celebrating.';
    $('finish').hidden=false;$('race').disabled=false;$('race').querySelector('span').textContent='Race again';
    document.querySelectorAll('[data-edition]').forEach(button=>button.disabled=false);
    const message=edition+' race finished. '+(price==='Free'?'You won a free book!':'Your winning price is '+price+' rupees.');
    canvas.setAttribute('aria-label',message);$('announcement').textContent=message;$('again').focus({preventScroll:true});burst(now);
  }
  document.querySelectorAll('[data-view]').forEach(button=>button.addEventListener('click',()=>{
    view=button.dataset.view;document.querySelectorAll('[data-view]').forEach(b=>b.setAttribute('aria-pressed',String(b===button)));
    $('view-label').textContent=view==='2d'?'2D · GRANDSTAND SEATS':'3D · TRACKSIDE SEATS';paint(performance.now());
  }));
  document.querySelectorAll('[data-edition]').forEach(button=>button.addEventListener('click',()=>{
    if(state==='running'||edition===button.dataset.edition)return;
    edition=button.dataset.edition;state='ready';race=null;clearResult();updateGrid();$('timer').innerHTML='10.0<small> SEC</small>';$('phase').textContent='READY TO RACE';$('race-badge').textContent='READY ON THE GRID';$('track-message').textContent='Your grid is ready. Let’s race.';$('race').querySelector('span').textContent='Race';canvas.setAttribute('aria-label',edition+' cars ready on the starting grid. Choose Race to start.');paint(performance.now());
  }));
  $('race').addEventListener('click',startRace);$('again').addEventListener('click',startRace);
  $('odds-toggle').addEventListener('click',()=>{const open=$('odds-toggle').getAttribute('aria-expanded')!=='true';$('odds-toggle').setAttribute('aria-expanded',String(open));$('odds').hidden=!open;});
  // Keep the elapsed race time when a background tab resumes; never redraw a winner.
  document.addEventListener('visibilitychange',()=>{if(!document.hidden && state==='running')schedule();});
  updateGrid();new ResizeObserver(resize).observe($('circuit'));
})();
