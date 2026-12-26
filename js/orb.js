/* Jarvis: lysende kugle på forsiden. Et lille, levende billede af grafen:
   mål og opgaver lyser op inde i en kugle af prikker, forbundet med tynde linjer.
   Et tryk åbner den store graf. */
'use strict';

function orbButton(){
  const goals=DB.goals.filter(g=>!g.archived),tasks=DB.tasks.filter(t=>!(t.kind==='once'&&t.done));
  const cv=h('canvas',{class:'orbcv','aria-hidden':'true'});
  requestAnimationFrame(()=>mountOrb(cv,goals,tasks));
  return h('button',{class:'orb','aria-label':'Åbn grafen over mål og opgaver',onclick:()=>go('graf')},cv);
}

function mountOrb(cv,goals,tasks){
  if(!cv.isConnected)return;
  const ctx=cv.getContext('2d'),still=matchMedia('(prefers-reduced-motion: reduce)').matches;
  const small=matchMedia('(max-width:600px)').matches;
  // fast tilfældighed, så kuglen ser ens ud fra gang til gang
  let seed=7;const rnd=()=>(seed=(seed*16807)%2147483647)/2147483647;
  const unit=()=>{const u=rnd()*2-1,a=rnd()*Math.PI*2,s=Math.sqrt(1-u*u);return [s*Math.cos(a),u,s*Math.sin(a)]};
  const hex=c=>{const m=/^#?([0-9a-f]{6})$/i.exec(c||'');const n=m?parseInt(m[1],16):0x3fd0ff;return [n>>16,n>>8&255,n&255]};
  const dark=temaDark(); // på hvid bund: mørkere farver, ingen glød
  const CY=dark?[92,196,255]:[11,87,227],GR=dark?[82,217,191]:[18,165,184],PK=dark?[255,154,98]:[217,72,15];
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
  const nodes=[],nlinks=[],gi=new Map();
  goals.forEach((g,i)=>{const u=unit();const n={p:u.map(v=>v*.62),c:hex(tone(g.color)),s:5,goal:1};gi.set(g.id,nodes.length);nodes.push(n)});
  tasks.slice(0,80).forEach(t=>{
    const gs=t.goals.map(id=>gi.get(id)).filter(x=>x!=null);
    let p;
    if(gs.length){const b=nodes[gs[0]].p,u=unit();p=b.map((v,k)=>v+u[k]*.28);const l=Math.hypot(...p);if(l>.92)p=p.map(v=>v/l*.92)}
    else p=unit().map(v=>v*(.45+rnd()*.4));
    const n={p,c:hex(tone(taskColor(t))),s:t.kind==='chore'?2.8:2.4};
    gs.forEach(g=>nlinks.push([g,nodes.length]));nodes.push(n);
  });

  let W=0,H=0,dpr=1,raf=0,last=0,t0=0,tx=0,ty=0,cx=0,cy=0;
  function size(){const r=cv.getBoundingClientRect();dpr=Math.min(2,devicePixelRatio||1);W=r.width;H=r.height;cv.width=W*dpr;cv.height=H*dpr}
  const card=cv.closest('.orb');
  if(card&&!still){
    card.addEventListener('pointermove',e=>{const r=cv.getBoundingClientRect();tx=((e.clientX-r.left)/r.width-.5)*.6;ty=((e.clientY-r.top)/r.height-.5)*.6});
    card.addEventListener('pointerleave',()=>{tx=ty=0});
  }
  function proj(p,ry,rx){
    let [x,y,z]=p;const c=Math.cos(ry),s=Math.sin(ry);[x,z]=[x*c+z*s,-x*s+z*c];
    const c2=Math.cos(rx),s2=Math.sin(rx);[y,z]=[y*c2-z*s2,y*s2+z*c2];
    const f=3.2/(3.2-z),R=Math.min(W,H)*.43;
    return [W/2+x*R*f,H/2+y*R*f,z,f];
  }
  function draw(now){
    const t=(now-t0)/1000;cx+=(tx-cx)*.06;cy+=(ty-cy)*.06;
    const ry=t*.16+cx,rx=-.32+cy;
    ctx.setTransform(dpr,0,0,dpr,0,0);ctx.clearRect(0,0,W,H);
    const R=Math.min(W,H)*.43;
    if(dark){const g=ctx.createRadialGradient(W/2,H/2,0,W/2,H/2,R*1.15);
    g.addColorStop(0,'rgba(92,196,255,.14)');g.addColorStop(.55,'rgba(40,150,220,.06)');g.addColorStop(1,'rgba(0,0,0,0)');
    ctx.fillStyle=g;ctx.fillRect(0,0,W,H);
    ctx.globalCompositeOperation='lighter'}
    const P=pts.map(o=>proj(o.p,ry,rx));
    ctx.lineWidth=.6;
    for(const [i,k] of edges){const a=P[i],b=P[k],d=(a[2]+b[2])/2;ctx.strokeStyle=`rgba(${pts[i].c},${(.05+(dark?.16:.3)*(d+1)/2).toFixed(3)})`;ctx.beginPath();ctx.moveTo(a[0],a[1]);ctx.lineTo(b[0],b[1]);ctx.stroke()}
    pts.forEach((o,i)=>{const q=P[i],dep=(q[2]+1)/2,tw=.75+.25*Math.sin(t*1.7+o.tw);
      ctx.fillStyle=`rgba(${o.c},${((.18+.82*dep)*tw*(o.core?.75:1)).toFixed(3)})`;
      const r=o.s*q[3]*1.15;ctx.beginPath();ctx.arc(q[0],q[1],r,0,6.283);ctx.fill()});
    const NP=nodes.map(n=>proj(n.p,ry,rx));
    ctx.lineWidth=.9;
    for(const [a,b] of nlinks){const p=NP[a],q=NP[b];ctx.strokeStyle=`rgba(${nodes[b].c},${(.25+.4*((p[2]+q[2])/2+1)/2).toFixed(3)})`;ctx.beginPath();ctx.moveTo(p[0],p[1]);ctx.lineTo(q[0],q[1]);ctx.stroke()}
    nodes.forEach((n,i)=>{const q=NP[i],dep=(q[2]+1)/2,r=n.s*q[3];
      const gl=ctx.createRadialGradient(q[0],q[1],0,q[0],q[1],r*(n.goal?5:3.5));
      gl.addColorStop(0,`rgba(${n.c},${((dark?.55:.22)*(.4+.6*dep)).toFixed(3)})`);gl.addColorStop(1,`rgba(${n.c},0)`);
      ctx.fillStyle=gl;ctx.beginPath();ctx.arc(q[0],q[1],r*(n.goal?5:3.5),0,6.283);ctx.fill();
      ctx.fillStyle=`rgba(${dark?mix(n.c,[255,255,255],.45):n.c},${(.5+.5*dep).toFixed(3)})`;ctx.beginPath();ctx.arc(q[0],q[1],r,0,6.283);ctx.fill()});
    ctx.globalCompositeOperation='source-over';
  }
  function loop(now){
    if(!cv.isConnected){cancelAnimationFrame(raf);return}
    raf=requestAnimationFrame(loop);
    if(document.hidden||now-last<33)return;last=now;draw(now);
  }
  size();
  if(typeof ResizeObserver!=='undefined')new ResizeObserver(()=>{size();if(still)draw(t0)}).observe(cv);
  if(still)draw(t0);else raf=requestAnimationFrame(loop);
}
