/* Jarvis: graf over mål og opgaver, tegnet på canvas med en lille kraft-simulering. */
'use strict';
const GRAPH={pos:new Map(),view:null,showDone:true};

function mountGraph(root,{openTask,openGoal}){
  const panel=h('div',{class:'panel graphwrap corner'}),cv=h('canvas',{'aria-label':'Graf over mål og opgaver'});
  const doneBtn=h('button',{class:'btn sm','aria-pressed':GRAPH.showDone,onclick:()=>{GRAPH.showDone=!GRAPH.showDone;doneBtn.setAttribute('aria-pressed',GRAPH.showDone);doneBtn.textContent=GRAPH.showDone?'Skjul klarede':'Vis klarede';build();kick(.6)}},GRAPH.showDone?'Skjul klarede':'Vis klarede');
  panel.append(cv,
    h('div',{class:'tools'},doneBtn,h('button',{class:'btn sm',onclick:()=>{fit();draw()}},'Centrér'),h('button',{class:'btn sm',onclick:()=>openGoal2()},'+ Mål')),
    h('div',{class:'legend'},
      h('span',null,h('i',{style:{width:'14px',height:'14px',border:'2px solid var(--acc)'}}),'Mål'),
      h('span',null,h('i',{style:{width:'7px',height:'7px',background:'var(--acc)'}}),'Opgave'),
      h('span',null,h('i',{style:{width:'13px',height:'13px',background:'var(--acc)'}}),'Betyder meget'),
      h('span',null,h('i',{style:{width:'11px',height:'11px',border:'1.5px dashed var(--acc)'}}),'Gøremål'),
      h('span',null,h('i',{style:{width:'8px',height:'8px',background:tone('#ff6b8b'),borderRadius:'1px',transform:'rotate(45deg)'}}),'Køb')));
  root.append(h('div',{class:'hud',style:{marginBottom:'.8rem'}},h('div',{class:'t'},h('div',{class:'label'},'Graf'),h('h1',null,'Sådan hænger det sammen'))),panel);
  const openGoal2=()=>window.openGoal&&window.openGoal();

  const ctx=cv.getContext('2d'),dark=temaDark();
  const still=matchMedia('(prefers-reduced-motion: reduce)').matches;
  let W=0,H=0,dpr=1,nodes=[],links=[],alpha=1,raf=0,hover=null;
  const V=GRAPH.view||(GRAPH.view={x:0,y:0,k:1,fitted:false});

  function build(){
    nodes=[];links=[];
    const byId=new Map();
    DB.goals.forEach((g,i)=>{const n={id:'g:'+g.id,type:'goal',ref:g,color:tone(g.color),label:g.name,r:15};byId.set(n.id,n);nodes.push(n)});
    DB.tasks.forEach(t=>{
      if(t.kind==='once'&&t.done&&!GRAPH.showDone)return;
      const n={id:'t:'+t.id,type:'task',ref:t,color:tone(taskColor(t)),label:t.title,r:[0,3.4,5.6,10][taskWeight(t)],big:taskWeight(t)===3&&!(t.kind==='once'&&t.done),chore:t.kind==='chore',done:t.kind==='once'&&t.done,free:!t.goals.length,late:(due(t)||'9')<today()};
      byId.set(n.id,n);nodes.push(n);
      t.goals.forEach(gid=>{const g=byId.get('g:'+gid);if(g){links.push({s:n,t:g});g.r+=1.6}});
    });
    DB.wishes.forEach(w=>{
      if(w.got&&!GRAPH.showDone)return;
      const n={id:'w:'+w.id,type:'wish',ref:w,color:tone(wishColor(w)),label:w.title,r:5,done:w.got,free:!w.goals.length};
      byId.set(n.id,n);nodes.push(n);
      w.goals.forEach(gid=>{const g=byId.get('g:'+gid);if(g){links.push({s:n,t:g});g.r+=1.6}});
    });
    nodes.forEach(n=>{if(n.type==='goal')n.r=Math.min(34,n.r)});
    // placér nye knuder, behold gamle positioner
    const G=nodes.filter(n=>n.type==='goal');
    nodes.forEach((n,i)=>{
      const p=GRAPH.pos.get(n.id);
      if(p){n.x=p.x;n.y=p.y}
      else if(n.type==='goal'){const a=G.indexOf(n)/Math.max(1,G.length)*Math.PI*2;n.x=Math.cos(a)*140;n.y=Math.sin(a)*140}
      else{const l=links.find(l=>l.s===n),a=Math.random()*Math.PI*2,d=l?40+Math.random()*30:260+Math.random()*60;n.x=(l?l.t.x:0)+Math.cos(a)*d;n.y=(l?l.t.y:0)+Math.sin(a)*d}
      n.vx=0;n.vy=0;
    });
  }

  function tick(){
    const N=nodes.length;
    for(let i=0;i<N;i++){const a=nodes[i];
      for(let j=i+1;j<N;j++){const b=nodes[j];let dx=b.x-a.x,dy=b.y-a.y,d2=dx*dx+dy*dy;if(d2<1){dx=Math.random()-.5;dy=Math.random()-.5;d2=1}
        const qa=a.type==='goal'?9:1,qb=b.type==='goal'?9:1,f=Math.min(40,(160*qa*qb)/d2)*alpha,d=Math.sqrt(d2);
        const fx=dx/d*f,fy=dy/d*f;a.vx-=fx/qa;a.vy-=fy/qa;b.vx+=fx/qb;b.vy+=fy/qb}}
    for(const l of links){const dx=l.t.x-l.s.x,dy=l.t.y-l.s.y,d=Math.sqrt(dx*dx+dy*dy)||1,want=l.t.r+l.s.r+33,f=(d-want)*.06*alpha;
      l.s.vx+=dx/d*f;l.s.vy+=dy/d*f;l.t.vx-=dx/d*f*.15;l.t.vy-=dy/d*f*.15}
    const linked=nodes.filter(n=>!n.free);
    let R=120;linked.forEach(n=>{R=Math.max(R,Math.hypot(n.x,n.y)+60)});
    for(const n of nodes){
      if(n.free){const d=Math.hypot(n.x,n.y)||1,f=(d-R)*.02*alpha;n.vx-=n.x/d*f;n.vy-=n.y/d*f}
      else{n.vx-=n.x*.008*alpha*(n.type==='goal'?1:.3);n.vy-=n.y*.008*alpha*(n.type==='goal'?1:.3)}
      if(n.fixed){n.vx=n.vy=0;continue}
      n.vx*=.62;n.vy*=.62;n.x+=n.vx;n.y+=n.vy;
    }
    alpha*=.985;
  }

  function resize(){
    const r=cv.getBoundingClientRect();dpr=Math.min(2,devicePixelRatio||1);W=r.width;H=r.height;
    cv.width=Math.round(W*dpr);cv.height=Math.round(H*dpr);if(!V.fitted)fit();draw();
  }
  function fit(){
    if(!nodes.length||!W)return;
    let x0=1e9,y0=1e9,x1=-1e9,y1=-1e9;nodes.forEach(n=>{x0=Math.min(x0,n.x-n.r);y0=Math.min(y0,n.y-n.r);x1=Math.max(x1,n.x+n.r);y1=Math.max(y1,n.y+n.r)});
    const k=Math.min(2.2,Math.max(.25,Math.min((W-60)/(x1-x0||1),(H-110)/(y1-y0||1))));
    V.k=k;V.x=W/2-(x0+x1)/2*k;V.y=H/2-(y0+y1)/2*k+10;V.fitted=true;
  }
  const near=new Set();
  // stjernestøv med tynde linjer i baggrunden, samme stil som kuglen på forsiden
  const dust=(()=>{let sd=11;const r=()=>(sd=(sd*16807)%2147483647)/2147483647;const pts=[],ed=[];
    for(let i=0;i<260;i++){const a=r()*6.283,d=Math.sqrt(r())*760;pts.push([Math.cos(a)*d,Math.sin(a)*d,.5+r()*1.1,r()<.06?(dark?'255,154,98':'217,72,15'):r()<.35?(dark?'82,217,191':'18,165,184'):(dark?'92,196,255':'11,87,227')])}
    for(let i=0;i<pts.length;i++)for(let k=i+1;k<pts.length;k++){const dx=pts[i][0]-pts[k][0],dy=pts[i][1]-pts[k][1];if(dx*dx+dy*dy<70*70&&r()<.5)ed.push([i,k])}
    return {pts,ed}})();
  function drawDust(){
    ctx.lineWidth=.7/V.k;
    for(const [i,k] of dust.ed){const a=dust.pts[i],b=dust.pts[k];ctx.strokeStyle=`rgba(${a[3]},.07)`;ctx.beginPath();ctx.moveTo(a[0],a[1]);ctx.lineTo(b[0],b[1]);ctx.stroke()}
    for(const p of dust.pts){ctx.fillStyle=`rgba(${p[3]},.35)`;ctx.beginPath();ctx.arc(p[0],p[1],p[2]/Math.sqrt(V.k),0,6.283);ctx.fill()}
  }
  function draw(){
    ctx.setTransform(dpr,0,0,dpr,0,0);ctx.clearRect(0,0,W,H);
    // svag radar i baggrunden
    ctx.save();ctx.translate(V.x,V.y);ctx.scale(V.k,V.k);
    ctx.strokeStyle=dark?'rgba(205,184,255,.07)':'rgba(74,47,168,.09)';ctx.lineWidth=1/V.k;
    for(let r=100;r<=500;r+=100){ctx.beginPath();ctx.arc(0,0,r,0,Math.PI*2);ctx.stroke()}
    drawDust();
    near.clear();if(hover){near.add(hover);links.forEach(l=>{if(l.s===hover)near.add(l.t);if(l.t===hover)near.add(l.s)})}
    const dimmed=n=>hover&&!near.has(n);
    for(const l of links){
      ctx.globalAlpha=(l.s.done?.18:.45)*(hover&&!(near.has(l.s)&&near.has(l.t))?.25:1);
      ctx.strokeStyle=l.t.color;ctx.lineWidth=(hover&&near.has(l.s)&&near.has(l.t)?1.8:1)/Math.sqrt(V.k);
      ctx.beginPath();ctx.moveTo(l.s.x,l.s.y);ctx.lineTo(l.t.x,l.t.y);ctx.stroke();
    }
    for(const n of nodes){
      ctx.globalAlpha=(n.done?.35:1)*(dimmed(n)?.3:1);
      if(n.type==='goal'){
        const g=ctx.createRadialGradient(n.x,n.y,n.r*.4,n.x,n.y,n.r*2.4);g.addColorStop(0,n.color+'55');g.addColorStop(1,n.color+'00');
        ctx.fillStyle=g;ctx.beginPath();ctx.arc(n.x,n.y,n.r*2.4,0,Math.PI*2);ctx.fill();
        ctx.fillStyle=dark?'#15131b':'#ffffff';ctx.strokeStyle=n.color;ctx.lineWidth=2.2;ctx.beginPath();ctx.arc(n.x,n.y,n.r,0,Math.PI*2);ctx.fill();ctx.stroke();
        const s=goalStats(n.ref);ctx.lineWidth=3;ctx.beginPath();ctx.arc(n.x,n.y,n.r-5,-Math.PI/2,-Math.PI/2+Math.PI*2*s.pct/100);ctx.stroke();
        ctx.fillStyle=n.color;ctx.beginPath();ctx.arc(n.x,n.y,3,0,Math.PI*2);ctx.fill();
      }else if(n.type==='wish'){
        const r=n.r+1;ctx.fillStyle=n.color;ctx.beginPath();ctx.moveTo(n.x,n.y-r);ctx.lineTo(n.x+r,n.y);ctx.lineTo(n.x,n.y+r);ctx.lineTo(n.x-r,n.y);ctx.closePath();ctx.fill();
      }else{
        ctx.fillStyle=n.late&&!n.done?tone('#ffb547'):n.color;ctx.beginPath();if(n.big){const g=ctx.createRadialGradient(n.x,n.y,n.r*.6,n.x,n.y,n.r*2.2);g.addColorStop(0,ctx.fillStyle+'66');g.addColorStop(1,ctx.fillStyle+'00');const c=ctx.fillStyle;ctx.fillStyle=g;ctx.arc(n.x,n.y,n.r*2.2,0,Math.PI*2);ctx.fill();ctx.fillStyle=c;ctx.beginPath()}
        ctx.arc(n.x,n.y,n.chore?n.r*.6:n.r,0,Math.PI*2);ctx.fill();
        if(n.chore){ctx.strokeStyle=n.color;ctx.lineWidth=1.3;ctx.setLineDash([2.5,2]);ctx.beginPath();ctx.arc(n.x,n.y,n.r+1.5,0,Math.PI*2);ctx.stroke();ctx.setLineDash([])}
      }
    }
    // etiketter
    ctx.textAlign='center';ctx.textBaseline='top';
    for(const n of nodes){
      const show=n.type==='goal'||n.big&&V.k>.3||V.k>1.25||near.has(n);if(!show)continue;
      ctx.globalAlpha=(n.done?.45:1)*(dimmed(n)?.3:1);
      const fs=(n.type==='goal'?13:11)/Math.max(.8,Math.min(1.6,V.k));
      ctx.font=(n.type==='goal'?'600 ':'')+fs+'px Figtree,-apple-system,system-ui,sans-serif';
      const txt=n.label.length>28?n.label.slice(0,27)+'…':n.label;
      ctx.fillStyle=n.type==='goal'?dark?'#f7f4fc':'#191720':dark?'#b3adc2':'#5d5968';ctx.fillText(txt,n.x,n.y+n.r+(n.type==='goal'?7:4));
    }
    ctx.restore();ctx.globalAlpha=1;
    if(!nodes.length){ctx.fillStyle=dark?'#9badc4':'#56647a';ctx.font='15px Figtree,-apple-system,system-ui,sans-serif';ctx.textAlign='center';ctx.fillText('Opret et mål og nogle opgaver, så tegnes grafen her.',W/2,H/2)}
  }
  function loop(){raf=0;for(let i=0;i<2;i++)tick();if(!V.fitted||alpha>.3&&!drag)fit();draw();if(alpha>.02)raf=requestAnimationFrame(loop)}
  function kick(a=.5){alpha=Math.max(alpha,a);if(still){for(let i=0;i<250&&alpha>.02;i++)tick();draw();return}if(!raf)raf=requestAnimationFrame(loop)}

  // ---- træk, panorér, zoom ----
  const pts=new Map();let drag=null,pinch=null,down=null,tapped=null;
  const world=(cx,cy)=>{const r=cv.getBoundingClientRect();return {x:(cx-r.left-V.x)/V.k,y:(cy-r.top-V.y)/V.k}};
  const hit=(cx,cy)=>{const p=world(cx,cy);let best=null,bd=1e9;for(const n of nodes){const d=Math.hypot(n.x-p.x,n.y-p.y);if(d<n.r+10/V.k&&d<bd){bd=d;best=n}}return best};
  cv.addEventListener('pointerdown',e=>{
    tapped=null;cv.setPointerCapture(e.pointerId);pts.set(e.pointerId,{x:e.clientX,y:e.clientY});
    if(pts.size===2){const [a,b]=[...pts.values()];pinch={d:Math.hypot(a.x-b.x,a.y-b.y),k:V.k,cx:(a.x+b.x)/2,cy:(a.y+b.y)/2,vx:V.x,vy:V.y};if(drag&&drag.n)drag.n.fixed=false;drag=null;down=null;return}
    const n=hit(e.clientX,e.clientY);down={x:e.clientX,y:e.clientY,t:Date.now(),n};
    drag=n?{n}:{pan:true,vx:V.x,vy:V.y};if(n){n.fixed=true;hover=n}
    cv.style.cursor='grabbing';
  });
  cv.addEventListener('pointermove',e=>{
    if(!pts.has(e.pointerId)){const n=hit(e.clientX,e.clientY);if(n!==hover){hover=n;cv.style.cursor=n?'pointer':'grab';draw()}return}
    pts.set(e.pointerId,{x:e.clientX,y:e.clientY});
    if(pinch&&pts.size===2){const [a,b]=[...pts.values()],r=cv.getBoundingClientRect(),k=Math.max(.2,Math.min(4,pinch.k*Math.hypot(a.x-b.x,a.y-b.y)/pinch.d));
      const cx=pinch.cx-r.left,cy=pinch.cy-r.top;V.x=cx-(cx-pinch.vx)*k/pinch.k+((a.x+b.x)/2-pinch.cx);V.y=cy-(cy-pinch.vy)*k/pinch.k+((a.y+b.y)/2-pinch.cy);V.k=k;draw();return}
    if(!drag||!down)return;
    if(drag.n){const p=world(e.clientX,e.clientY);drag.n.x=p.x;drag.n.y=p.y;kick(.25);draw()}
    else{V.x=drag.vx+e.clientX-down.x;V.y=drag.vy+e.clientY-down.y;draw()}
  });
  const up=e=>{
    pts.delete(e.pointerId);if(pts.size<2)pinch=null;
    if(down&&Math.hypot(e.clientX-down.x,e.clientY-down.y)<6&&Date.now()-down.t<500&&e.type==='pointerup'){
      const n=down.n;if(n){n.fixed=false;tapped=n}
    }else if(drag&&drag.n){drag.n.fixed=false;kick(.15)}
    if(e.pointerType!=='mouse')hover=null;
    drag=null;down=null;cv.style.cursor='grab';draw();
  };
  // Åbn først på click, ellers rammer det samme tryk en knap i arket, der lige er kommet frem
  cv.addEventListener('click',()=>{const n=tapped;tapped=null;if(!n)return;if(n.type==='goal')openGoal(n.ref);else if(n.type==='wish')openWish(n.ref);else openTask(n.ref)});
  cv.addEventListener('pointerup',up);cv.addEventListener('pointercancel',up);
  cv.addEventListener('pointerleave',()=>{if(!pts.size&&hover){hover=null;draw()}});
  cv.addEventListener('wheel',e=>{e.preventDefault();const r=cv.getBoundingClientRect(),cx=e.clientX-r.left,cy=e.clientY-r.top,k=Math.max(.2,Math.min(4,V.k*Math.exp(-e.deltaY*.0015)));
    V.x=cx-(cx-V.x)*k/V.k;V.y=cy-(cy-V.y)*k/V.k;V.k=k;draw()},{passive:false});

  build();
  const ro=new ResizeObserver(resize);ro.observe(cv);
  requestAnimationFrame(()=>{resize();kick(GRAPH.pos.size?.3:1)});
  return ()=>{cancelAnimationFrame(raf);ro.disconnect();nodes.forEach(n=>GRAPH.pos.set(n.id,{x:n.x,y:n.y}))};
}
