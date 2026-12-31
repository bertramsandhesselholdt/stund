/* Jarvis: lysende kugle på forsiden. Et lille, levende billede af grafen:
   mål, opgaver, billeder og det, Jarvis ved om en, lyser op inde i en kugle af prikker, forbundet med tynde linjer.
   Den drejer af sig selv, kan drejes med fingeren, og et tryk åbner den store graf. */
'use strict';

const ORB={y:0,x:0,v:0}; // hvordan kuglen er drejet, så den ikke springer, når forsiden tegnes igen

function orbButton(){
  const goals=DB.goals.filter(g=>!g.archived),tasks=DB.tasks.filter(t=>!(t.kind==='once'&&t.done));
  const cv=h('canvas',{class:'orbcv','aria-hidden':'true'});
  requestAnimationFrame(()=>mountOrb(cv,goals,tasks));
  return h('button',{class:'orb','aria-label':'Åbn grafen over mål og opgaver',onclick:()=>{if(!ORB.moved)go('graf')}},cv);
}

function mountOrb(cv,goals,tasks){
  if(!cv.isConnected)return;
  const ctx=cv.getContext('2d'),still=matchMedia('(prefers-reduced-motion: reduce)').matches;
  const small=matchMedia('(max-width:600px)').matches;
  // fast tilfældighed, så kuglen ser ens ud fra gang til gang
  let seed=7;const rnd=()=>(seed=(seed*16807)%2147483647)/2147483647;
  const unit=()=>{const u=rnd()*2-1,a=rnd()*Math.PI*2,s=Math.sqrt(1-u*u);return [s*Math.cos(a),u,s*Math.sin(a)]};
  const hex=c=>{const m=/^#?([0-9a-f]{6})$/i.exec(c||'');const n=m?parseInt(m[1],16):0x3fd0ff;return [n>>16,n>>8&255,n&255]};
  const CY=[63,208,255],GR=[93,255,176],PK=[255,107,139],farve=farvePick();
  const light=!temaDark(),deep=getComputedStyle(cv).getPropertyValue('--kugle').trim(); // i det lyse tema ligger lyset i en mørk glaskugle, ellers kan det ikke ses
  const mix=(a,b,t)=>a.map((v,i)=>Math.round(v+(b[i]-v)*t));

  // skallen: jævnt fordelte prikker (Fibonacci-kugle)
  const N=330,pts=[];
  for(let i=0;i<N;i++){
    const y=1-2*(i+.5)/N,r=Math.sqrt(1-y*y),a=i*2.39996323;
    const j=.04;const p=[r*Math.cos(a)+(rnd()-.5)*j,y,r*Math.sin(a)+(rnd()-.5)*j];
    const c=rnd()<.05?PK:mix(CY,GR,Math.min(1,Math.max(0,(-y+.15)*.9)));
    pts.push({p,c,s:.5+rnd()*.9,tw:rnd()*6.28});
  }
  // indre sky, tættest i midten
  const inner=small?60:100;
  for(let i=0;i<inner;i++){const u=unit(),d=Math.pow(rnd(),.7)*.85;pts.push({p:u.map(v=>v*d),c:rnd()<.08?PK:mix(CY,GR,rnd()*.6),s:.6+rnd()*1.1,tw:rnd()*6.28,core:1})}
  // tynde linjer mellem naboer på skallen
  const edges=[];
  for(let i=0;i<N;i++){
    const a=pts[i].p,near=[];
    for(let k=i+1;k<N;k++){const b=pts[k].p,d=(a[0]-b[0])**2+(a[1]-b[1])**2+(a[2]-b[2])**2;if(d<.05)near.push([d,k])}
    near.sort((x,y)=>x[0]-y[0]).slice(0,2).forEach(([,k])=>{if(rnd()<.55)edges.push([i,k])});
  }
  // rigtige knuder: mål og opgaver
  const nodes=[],nlinks=[],gi=new Map(),at=new Map(); // at: nøgle -> nummer i nodes
  const pull=(p,d)=>{const u=unit(),q=p.map((v,k)=>v+u[k]*d),l=Math.hypot(...q);return l>.92?q.map(v=>v/l*.92):q};
  // grenene er svage punkter inde i kuglen, så alt hænger fast i noget
  const B=branches(DB),hub=new Map();
  B.topics.filter(t=>t.keys.some(k=>goals.some(g=>'g:'+g.id===k)||tasks.some(t=>'t:'+t.id===k)||k[0]==='w'||k[0]==='f')).forEach(t=>{const i=nodes.length;nodes.push({p:unit().map(v=>v*.42),c:[190,184,220],s:2});t.keys.forEach(k=>hub.set(k,i))});
  const place=(key,to,n,far)=>{const home=to.length?to:hub.has(key)?[hub.get(key)]:[],i=nodes.length;n.p=home.length?pull(nodes[home[0]].p,far):unit().map(v=>v*(.45+rnd()*.35));home.forEach(h=>nlinks.push([h,i]));at.set(key,i);nodes.push(n);return i};
  goalTree(goals).forEach(g=>{const up=parentOf(g),key='g:'+g.id,to=up&&gi.has(up.id)?[gi.get(up.id)]:[],tiny=isTiny(DB,key,g);
    gi.set(g.id,place(key,to,{c:hex(fillFor(g.color,farve)),s:tiny?1.8:g.felt?3:to.length?4.2:5.4,goal:!tiny},to.length?.42:.5))});
  const mine=t=>t.goals.map(id=>gi.get(id)).filter(x=>x!=null);
  tasks.slice(0,120).forEach(t=>place('t:'+t.id,mine(t),{c:hex(t.goals.some(goalById)?fillFor(taskColor(t),farve):'#e8e4f5'),s:isTiny(DB,'t:'+t.id,t)?.8:[0,1.6,2.4,4.2][taskWeight(t)]},.28));
  DB.wishes.filter(w=>!w.got).slice(0,60).forEach(w=>place('w:'+w.id,mine(w),{c:hex(fillFor(wishColor(w),farve)),s:isTiny(DB,'w:'+w.id,w)?.8:1.8},.28));

  // det, Jarvis ved om en, ligger tæt på det, det hænger sammen med
  const kin=B.ties;
  (DB.settings.memory||[]).slice(-60).forEach(m=>{
    const key='f:'+m.id,to=kin.filter(t=>t.a===key||t.b===key).map(t=>at.get(t.a===key?t.b:t.a)).filter(x=>x!=null);
    place(key,to,{c:[205,184,255],s:2.2},.34);
  });

  // det, billederne viser: ude ved målet, og måltiderne ude ved maden
  const pi=new Map(),shots=photoThings(PH,DB);
  [...shots.filter(x=>x.kind!=='andet'),...shots.filter(x=>x.kind==='andet').slice(-30)].forEach(x=>{
    const to=x.parent?[pi.get(x.parent)]:x.goals.map(id=>gi.get(id)).filter(i=>i!=null),u=unit();let p=u.map(v=>v*(.35+rnd()*.45));
    if(to.length){p=nodes[to[0]].p.map((v,k)=>v+u[k]*(x.parent?.16:.3));const l=Math.hypot(...p);if(l>.92)p=p.map(v=>v/l*.92)}
    to.forEach(i=>nlinks.push([i,nodes.length]));pi.set(x.key,nodes.length);nodes.push({p,c:[99,214,195],s:x.parent?1.4:3});
  });

  let W=0,H=0,dpr=1,raf=0,last=0,tx=0,ty=0,cx=0,cy=0;
  function size(){const r=cv.getBoundingClientRect();dpr=Math.min(2,devicePixelRatio||1);W=r.width;H=r.height;cv.width=W*dpr;cv.height=H*dpr}
  const card=cv.closest('.orb');
  if(card&&!still){
    card.addEventListener('pointermove',e=>{const r=cv.getBoundingClientRect();tx=((e.clientX-r.left)/r.width-.5)*.6;ty=((e.clientY-r.top)/r.height-.5)*.6});
    card.addEventListener('pointerleave',()=>{tx=ty=0});
  }
  let held=null;
  if(card){ // træk til siden drejer; op og ned ruller stadig siden på telefonen
    card.addEventListener('pointerdown',e=>{held={x:e.clientX,y:e.clientY,far:0};ORB.moved=false;ORB.v=0;try{card.setPointerCapture(e.pointerId)}catch(_){}});
    card.addEventListener('pointermove',e=>{
      if(!held)return;const dx=e.clientX-held.x,dy=e.clientY-held.y;held.x=e.clientX;held.y=e.clientY;held.far+=Math.hypot(dx,dy);
      if(held.far<6)return;
      ORB.moved=true;ORB.y+=dx*.009;ORB.x=Math.max(-.8,Math.min(.8,ORB.x+dy*.006));ORB.v=still?0:dx*.35;if(still)draw(0);
    });
    for(const n of ['pointerup','pointercancel'])card.addEventListener(n,()=>{held=null;setTimeout(()=>{ORB.moved=false},60)});
  }
  function proj(p,ry,rx){
    let [x,y,z]=p;const c=Math.cos(ry),s=Math.sin(ry);[x,z]=[x*c+z*s,-x*s+z*c];
    const c2=Math.cos(rx),s2=Math.sin(rx);[y,z]=[y*c2-z*s2,y*s2+z*c2];
    const f=3.2/(3.2-z),R=Math.min(W,H)*.43;
    return [W/2+x*R*f,H/2+y*R*f,z,f];
  }
  function draw(now){
    const t=now/1000;cx+=(tx-cx)*.06;cy+=(ty-cy)*.06;
    const ry=ORB.y+cx,rx=-.32+ORB.x+cy;
    ctx.setTransform(dpr,0,0,dpr,0,0);ctx.clearRect(0,0,W,H);
    const R=Math.min(W,H)*.43;
    if(light){const g=ctx.createRadialGradient(W/2-R*.3,H/2-R*.35,R*.1,W/2,H/2,R*1.16);g.addColorStop(0,deep);g.addColorStop(1,'#120d22');
      ctx.fillStyle=g;ctx.beginPath();ctx.arc(W/2,H/2,R*1.16,0,6.283);ctx.fill()}
    {const g=ctx.createRadialGradient(W/2,H/2,0,W/2,H/2,R*1.15);
    g.addColorStop(0,'rgba(63,208,255,.16)');g.addColorStop(.55,'rgba(40,150,220,.06)');g.addColorStop(1,'rgba(0,0,0,0)');
    ctx.fillStyle=g;ctx.fillRect(0,0,W,H);
    ctx.globalCompositeOperation='lighter'}
    const P=pts.map(o=>proj(o.p,ry,rx));
    ctx.lineWidth=.6;
    for(const [i,k] of edges){const a=P[i],b=P[k],d=(a[2]+b[2])/2;ctx.strokeStyle=`rgba(${pts[i].c},${(.05+.2*(d+1)/2).toFixed(3)})`;ctx.beginPath();ctx.moveTo(a[0],a[1]);ctx.lineTo(b[0],b[1]);ctx.stroke()}
    pts.forEach((o,i)=>{const q=P[i],dep=(q[2]+1)/2,tw=.75+.25*Math.sin(t*1.7+o.tw);
      ctx.fillStyle=`rgba(${o.c},${((.18+.82*dep)*tw*(o.core?.75:1)).toFixed(3)})`;
      const r=o.s*q[3]*1.15;ctx.beginPath();ctx.arc(q[0],q[1],r,0,6.283);ctx.fill()});
    const NP=nodes.map(n=>proj(n.p,ry,rx));
    ctx.lineWidth=.9;
    for(const [a,b] of nlinks){const p=NP[a],q=NP[b];ctx.strokeStyle=`rgba(${nodes[b].c},${(.25+.4*((p[2]+q[2])/2+1)/2).toFixed(3)})`;ctx.beginPath();ctx.moveTo(p[0],p[1]);ctx.lineTo(q[0],q[1]);ctx.stroke()}
    nodes.forEach((n,i)=>{const q=NP[i],dep=(q[2]+1)/2,r=n.s*q[3];
      const gl=ctx.createRadialGradient(q[0],q[1],0,q[0],q[1],r*(n.goal?5:3.5));
      gl.addColorStop(0,`rgba(${n.c},${((.55)*(.4+.6*dep)).toFixed(3)})`);gl.addColorStop(1,`rgba(${n.c},0)`);
      ctx.fillStyle=gl;ctx.beginPath();ctx.arc(q[0],q[1],r*(n.goal?5:3.5),0,6.283);ctx.fill();
      ctx.fillStyle=`rgba(${mix(n.c,[255,255,255],n.goal?0:.35)},${(.5+.5*dep).toFixed(3)})`;ctx.beginPath();ctx.arc(q[0],q[1],r,0,6.283);ctx.fill()});
    ctx.globalCompositeOperation='source-over';
  }
  function loop(now){
    if(!cv.isConnected){cancelAnimationFrame(raf);return}
    raf=requestAnimationFrame(loop);
    if(document.hidden||now-last<33)return;
    const dt=Math.min(.1,(now-last)/1000);last=now;
    if(!held){ORB.v*=Math.pow(.05,dt);ORB.y+=(.16+ORB.v)*dt}
    draw(now);
  }
  size();
  if(typeof ResizeObserver!=='undefined')new ResizeObserver(()=>{size();if(still)draw(0)}).observe(cv);
  if(still)draw(0);else raf=requestAnimationFrame(loop);
}
