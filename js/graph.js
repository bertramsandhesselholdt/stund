/* Jarvis: graf over mål, opgaver, køb og det, Jarvis ved om en. Grenene kommer fra js/grene.js. Tegnet på canvas med en lille kraft-simulering. */
'use strict';
const GRAPH={pos:new Map(),view:null,showDone:true};

function mountGraph(root,{openTask,openGoal}){
  const FACT=temaDark()?'#cdb8ff':'#7a5be0',SOFT=temaDark()?'#8d86a0':'#8a8499',PIC=temaDark()?'#63d6c3':'#0f8f80';
  const panel=h('div',{class:'panel graphwrap corner'}),cv=h('canvas',{'aria-label':'Graf over dig, dine mål og dine opgaver'});
  const doneBtn=h('button',{class:'btn sm','aria-pressed':GRAPH.showDone,onclick:()=>{GRAPH.showDone=!GRAPH.showDone;doneBtn.setAttribute('aria-pressed',GRAPH.showDone);doneBtn.textContent=GRAPH.showDone?'Skjul klarede':'Vis klarede';build();kick(.6)}},GRAPH.showDone?'Skjul klarede':'Vis klarede');
  panel.append(cv,
    h('div',{class:'tools'},doneBtn,h('button',{class:'btn sm',onclick:()=>{pin=null;glide()}},'Centrér'),h('button',{class:'btn sm',onclick:()=>openAdd({kind:'goal'})},'+ Mål')),
    h('div',{class:'legend'},
      h('span',null,h('i',{style:{width:'14px',height:'14px',border:'2px solid var(--acc)'}}),'Mål'),
      h('span',null,h('i',{style:{width:'7px',height:'7px',background:'var(--acc)'}}),'Opgave'),
      h('span',null,h('i',{style:{width:'13px',height:'13px',background:'var(--acc)'}}),'Betyder meget'),
      h('span',null,h('i',{style:{width:'11px',height:'11px',border:'1.5px dashed var(--acc)'}}),'Gøremål'),
      h('span',null,h('i',{style:{width:'8px',height:'8px',background:tone('#ff6b8b'),borderRadius:'1px',transform:'rotate(45deg)'}}),'Køb'),
      h('span',null,h('i',{style:{width:'9px',height:'9px',background:FACT,borderRadius:'2.5px'}}),'Om dig'),
      PH.series.length||PH.food.length||PH.notes.length?h('span',null,h('i',{style:{width:'11px',height:'11px',border:'3px solid '+PIC}}),'Billeder'):null),
    h('div',{id:'grstat',class:'grstat',role:'status',hidden:!relating&&!relErr},relating?'Jarvis finder sammenhænge …':relErr));
  root.append(h('div',{class:'hud',style:{marginBottom:'.8rem'}},h('div',{class:'t'},h('div',{class:'label'},'Graf'),h('h1',null,'Sådan hænger det sammen')),h('button',{class:'btn omdig','aria-label':'Om dig',onclick:()=>go('om')},svg(I.person),h('span',null,'Om dig'))),panel);

  const ctx=cv.getContext('2d'),dark=temaDark();
  const still=matchMedia('(prefers-reduced-motion: reduce)').matches;
  let W=0,H=0,dpr=1,nodes=[],links=[],alpha=1,raf=0,hover=null,pin=null;
  const V=GRAPH.view||(GRAPH.view={x:0,y:0,k:1,fitted:false});

  function build(){
    nodes=[];links=[];
    const byId=new Map();
    DB.goals.forEach((g,i)=>{const n={id:'g:'+g.id,type:'goal',ref:g,color:tone(g.color),label:g.name,tiny:isTiny(DB,'g:'+g.id,g),up:parentOf(g)};n.r=n.tiny?6:g.felt?8:n.up?11:15;byId.set(n.id,n);nodes.push(n)});
    nodes.slice().forEach(n=>{const p=n.up&&byId.get('g:'+n.up.id);if(p){links.push({s:n,t:p});p.r+=2.4}}); // delmål
    DB.tasks.forEach(t=>{
      if(t.kind==='once'&&t.done&&!GRAPH.showDone)return;
      const n={id:'t:'+t.id,type:'task',ref:t,color:tone(taskColor(t)),label:t.title,tiny:isTiny(DB,'t:'+t.id,t),r:isTiny(DB,'t:'+t.id,t)?1.8:[0,3.4,5.6,10][taskWeight(t)],big:taskWeight(t)===3&&!(t.kind==='once'&&t.done),chore:t.kind==='chore',done:t.kind==='once'&&t.done,free:!t.goals.length,late:(due(t)||'9')<today()};
      byId.set(n.id,n);nodes.push(n);
      t.goals.forEach(gid=>{const g=byId.get('g:'+gid);if(g){links.push({s:n,t:g});g.r+=1.6}});
    });
    DB.wishes.forEach(w=>{
      if(w.got&&!GRAPH.showDone)return;
      const n={id:'w:'+w.id,type:'wish',ref:w,color:tone(wishColor(w)),label:w.title,tiny:isTiny(DB,'w:'+w.id,w),r:isTiny(DB,'w:'+w.id,w)?2:5,done:w.got,free:!w.goals.length};
      byId.set(n.id,n);nodes.push(n);
      w.goals.forEach(gid=>{const g=byId.get('g:'+gid);if(g){links.push({s:n,t:g});g.r+=1.6}});
    });
    (DB.settings.memory||[]).forEach(m=>{const n={id:'f:'+m.id,type:'fact',ref:m,color:FACT,label:m.text,r:5,free:true};byId.set(n.id,n);nodes.push(n)});
    // grenene: dig i midten, områderne ud fra dig, og tingene på dem
    const B=branches(DB);
    photoThings(PH,DB).forEach(x=>{ // det, billederne viser
      const n={id:x.key,type:'pic',ref:x,color:PIC,label:x.text,r:x.kind==='maaltid'?3.4:x.kind==='andet'?5.5:Math.min(10,6.5+x.n*.3),dot:x.kind==='maaltid'};
      byId.set(n.id,n);nodes.push(n);if(x.parent){links.push({s:n,t:byId.get(x.parent)});return}
      x.goals.forEach(gid=>{const g=byId.get('g:'+gid);if(g){links.push({s:n,t:g});g.r+=1.6}});if(x.goals.length)return;
      n.free=true;if(!x.topic)return;
      const t=B.topics.find(t=>t.name.toLowerCase()===x.topic.toLowerCase());if(t)t.keys.push(x.key);else B.topics.push({name:x.topic,keys:[x.key]});
    });
    const on=B.topics.map(t=>({name:t.name,xs:t.keys.map(k=>byId.get(k)).filter(Boolean)})).filter(t=>t.xs.length);
    const alone=nodes.filter(n=>(n.type==='goal'&&!n.up||n.type==='fact'||n.type==='pic'&&n.free)&&!on.some(t=>t.xs.includes(n)));
    if(on.length||alone.length){
      const me={id:'me',type:'me',color:FACT,label:'Dig',r:15};nodes.push(me);
      on.forEach(t=>{const b={id:'b:'+t.name.toLowerCase(),type:'topic',color:SOFT,label:t.name,r:15};nodes.push(b);links.push({s:b,t:me,trunk:true});b.xs=t.xs;
        t.xs.forEach(n=>{n.free=false;links.push({s:n,t:b,twig:true})})});
      alone.forEach(n=>{n.free=false;links.push({s:n,t:me,trunk:n.type==='goal'})}); // det, der ikke passer på en gren, sidder på dig selv
    }
    // hver gren får sit eget udsnit af cirklen efter størrelse, så grenene ikke krydser hinanden
    if(on.length){
      const kids=n=>n.type==='goal'?nodes.filter(x=>x.up&&'g:'+x.up.id===n.id):[],span=n=>Math.max(1,kids(n).reduce((a,x)=>a+span(x),0)); // så bredt et mål fylder med sine delmål
      const secs=nodes.filter(n=>n.type==='topic'||n.type==='goal'&&!n.up&&!on.some(t=>t.xs.includes(n))).map(n=>{const gs=n.xs?n.xs.filter(x=>x.type==='goal'):[];return {n,gs,w:1.2+(gs.length?gs.reduce((a,g)=>a+span(g),0):span(n)-1)*1.1+Math.sqrt(n.xs?n.xs.length-gs.length:0)*.6}});
      const sum=secs.reduce((a,x)=>a+x.w,0),put=(n,a,d)=>{n.tx=Math.cos(a)*d/tall;n.ty=Math.sin(a)*d*tall};let a=-Math.PI/2-secs[0].w/sum*Math.PI;
      for(const {n,gs,w} of secs){const wide=w/sum*Math.PI*2,mid=a+wide/2;put(n,mid,n.xs?gs.length?120:150:200);const fan=(xs,mid,wide,d)=>{const all=xs.reduce((a,x)=>a+span(x),0);let a=mid-wide/2;xs.forEach((x,i)=>{const w=wide*span(x)/all,far=d+(xs.length>2&&i%2?60:0);put(x,a+w/2,far);fan(kids(x),a+w/2,Math.max(w,.35*span(x)),far+95);a+=w})};
        if(gs.length)fan(gs,mid,Math.min(wide*.95,.6*gs.reduce((a,g)=>a+span(g),0)),225);else fan(kids(n),mid,wide*.95,295);a+=wide}
    }
    B.ties.forEach(t=>{const a=byId.get(t.a),b=byId.get(t.b);if(a&&b)links.push({s:a,t:b,tie:true,why:t.why})});
    nodes.forEach(n=>{if(n.type==='goal')n.r=Math.min(34,n.r)});
    // placér nye knuder, behold gamle positioner
    const G=nodes.filter(n=>n.type==='goal'),rank={me:0,topic:1,goal:2};
    const home=n=>links.find(l=>l.s===n&&!l.tie);
    [...nodes].sort((a,b)=>(rank[a.type]??3)-(rank[b.type]??3)).forEach(n=>{
      const p=GRAPH.pos.get(n.id);
      if(n.type==='me'){n.x=n.y=0}
      else if(p){n.x=p.x;n.y=p.y}
      else if(n.tx!=null){n.x=n.tx*.7;n.y=n.ty*.7}
      else if(n.type==='goal'&&!home(n)){const a=G.indexOf(n)/Math.max(1,G.length)*Math.PI*2;n.x=Math.cos(a)*140;n.y=Math.sin(a)*140}
      else{const l=home(n),out=l&&Math.hypot(l.t.x,l.t.y)>1,a=out?Math.atan2(l.t.y,l.t.x)+(Math.random()-.5)*2:Math.random()*Math.PI*2,d=l?40+Math.random()*30:260+Math.random()*60;n.x=(l?l.t.x:0)+Math.cos(a)*d;n.y=(l?l.t.y:0)+Math.sin(a)*d}
      n.vx=0;n.vy=0;
    });
  }

  const box=cv.getBoundingClientRect.bind(cv);let tall=1; // på en telefon breder grafen sig opad i stedet for ud til siden
  const shape=()=>{const r=box();if(r.width&&r.height)tall=Math.min(1.35,Math.max(.8,Math.sqrt(r.height/r.width)))};
  const mass=n=>n.type==='goal'?9:n.type==='me'?10:n.type==='topic'?10:1;
  function tick(){
    const N=nodes.length;
    for(let i=0;i<N;i++){const a=nodes[i];
      for(let j=i+1;j<N;j++){const b=nodes[j];let dx=b.x-a.x,dy=b.y-a.y,d2=dx*dx+dy*dy;if(d2<1){dx=Math.random()-.5;dy=Math.random()-.5;d2=1}
        const qa=mass(a),qb=mass(b),f=Math.min(40,(160*qa*qb)/d2)*alpha,d=Math.sqrt(d2);
        const fx=dx/d*f,fy=dy/d*f;a.vx-=fx/qa;a.vy-=fy/qa;b.vx+=fx/qb;b.vy+=fy/qb}}
    for(const l of links){const dx=l.t.x-l.s.x,dy=l.t.y-l.s.y,d=Math.sqrt(dx*dx+dy*dy)||1,want=l.t.r+l.s.r+(l.t.type==='topic'?28:33),f=(d-want)*(l.tie?d>want?.004:0:.06)*alpha; // en forbindelse på tværs må ikke trække grenene sammen
      if(l.s.tx!=null&&!l.tie)continue; // grene og mål har deres egen plads
      l.s.vx+=dx/d*f;l.s.vy+=dy/d*f;l.t.vx-=dx/d*f*.15;l.t.vy-=dy/d*f*.15}
    const linked=nodes.filter(n=>!n.free);
    let R=120;linked.forEach(n=>{R=Math.max(R,Math.hypot(n.x*tall,n.y/tall)+15)});
    for(const l of links)if(!l.tie&&l.s.tx==null&&l.t.tx!=null){const d=Math.hypot(l.t.x,l.t.y)||1;l.s.vx+=l.t.x/d*.5*alpha;l.s.vy+=l.t.y/d*.5*alpha} // bladene peger udad
    for(const n of nodes){
      if(n.tx!=null){n.vx+=(n.tx-n.x)*.12*alpha;n.vy+=(n.ty-n.y)*.12*alpha}
      else if(n.free){const d=Math.hypot(n.x*tall,n.y/tall)||1,f=(d-R)*.02*alpha;n.vx-=n.x/d*f;n.vy-=n.y/d*f}
      else{const g=.008*alpha*(n.type==='goal'?1:.3);n.vx-=n.x*g;n.vy-=n.y*g}
      if(n.fixed||n.type==='me'){n.vx=n.vy=0;continue}
      n.vx*=.62;n.vy*=.62;n.x+=n.vx;n.y+=n.vy;
    }
    alpha*=.985;
  }

  function resize(){
    const r=cv.getBoundingClientRect();dpr=Math.min(2,devicePixelRatio||1);W=r.width;H=r.height;
    cv.width=Math.round(W*dpr);cv.height=Math.round(H*dpr);if(!V.fitted)fit();draw();
  }
  function fit(only){
    const xs=only?nodes.filter(n=>only.has(n)):nodes;if(!xs.length||!W)return;
    const foot=W<600?50:0; // forklaringen fylder to linjer på en telefon
    let x0=1e9,y0=1e9,x1=-1e9,y1=-1e9;xs.forEach(n=>{x0=Math.min(x0,n.x-n.r);y0=Math.min(y0,n.y-n.r);x1=Math.max(x1,n.x+n.r);y1=Math.max(y1,n.y+n.r)});
    const k=Math.min(2.2,Math.max(.25,Math.min((W-(only?130:foot?72:60))/(x1-x0||1),(H-(only?170:110)-foot)/(y1-y0||1))));
    V.k=k;V.x=W/2-(x0+x1)/2*k;V.y=(H-foot)/2-(y0+y1)/2*k+(foot?18:10);V.fitted=true;
  }
  const near=new Set();
  let glideT=0;
  function glide(only){ // zoomer roligt ind på en gren, eller ud igen
    cancelAnimationFrame(glideT);const a={...V};fit(only);const b={...V};if(still){draw();return}
    const t0=performance.now(),step=t=>{const u=Math.min(1,(t-t0)/280),e=1-(1-u)**3;for(const k of ['x','y','k'])V[k]=a[k]+(b[k]-a[k])*e;draw();if(u<1)glideT=requestAnimationFrame(step)};
    Object.assign(V,a);glideT=requestAnimationFrame(step);
  }
  function branchOf(t){const s=new Set([t]);links.forEach(l=>{if(l.twig&&l.t===t)s.add(l.s)});for(let n=0;n!==s.size;){n=s.size;links.forEach(l=>{if(!l.tie&&!l.twig&&!l.trunk&&s.has(l.t))s.add(l.s)})}return s} // også delmålenes ting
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
  const bend=l=>({x:(l.s.x+l.t.x)/2+(l.t.y-l.s.y)*.16,y:(l.s.y+l.t.y)/2-(l.t.x-l.s.x)*.16}); // forbindelser på tværs buer, så de ikke ligner grene
  function draw(){
    ctx.setTransform(dpr,0,0,dpr,0,0);ctx.clearRect(0,0,W,H);
    // svag radar i baggrunden
    ctx.save();ctx.translate(V.x,V.y);ctx.scale(V.k,V.k);
    ctx.strokeStyle=dark?'rgba(205,184,255,.07)':'rgba(74,47,168,.09)';ctx.lineWidth=1/V.k;
    for(let r=100;r<=500;r+=100){ctx.beginPath();ctx.arc(0,0,r,0,Math.PI*2);ctx.stroke()}
    drawDust();
    const at=hover||pin;near.clear();
    if(at){near.add(at);links.forEach(l=>{if(l.s===at)near.add(l.t);if(l.t===at)near.add(l.s)});
      if(at.type==='topic')branchOf(at).forEach(n=>near.add(n))} // hele grenen, også målenes opgaver
    const dimmed=n=>at&&!near.has(n),lit=l=>at&&near.has(l.s)&&near.has(l.t)&&(at.type==='topic'||l.s===at||l.t===at);
    for(const l of links){
      ctx.globalAlpha=(l.s.done?.18:l.tie?.6:.45)*(at&&!lit(l)?.25:lit(l)?1.5:1);
      ctx.strokeStyle=l.t.color;ctx.lineWidth=(lit(l)?1.8:l.trunk?2.2:l.twig?1.4:1)/Math.sqrt(V.k);
      ctx.beginPath();ctx.moveTo(l.s.x,l.s.y);
      if(l.tie){const m=bend(l);ctx.strokeStyle=FACT;ctx.setLineDash([4,4]);ctx.quadraticCurveTo(m.x,m.y,l.t.x,l.t.y)}else ctx.lineTo(l.t.x,l.t.y);
      ctx.stroke();ctx.setLineDash([]);
    }
    for(const n of nodes){
      ctx.globalAlpha=(n.done?.35:1)*(dimmed(n)?.3:1);
      if(n.type==='goal'){
        const g=ctx.createRadialGradient(n.x,n.y,n.r*.4,n.x,n.y,n.r*2.4);g.addColorStop(0,n.color+'55');g.addColorStop(1,n.color+'00');
        ctx.fillStyle=g;ctx.beginPath();ctx.arc(n.x,n.y,n.r*2.4,0,Math.PI*2);ctx.fill();
        ctx.fillStyle=dark?'#15131b':'#ffffff';ctx.strokeStyle=n.color;ctx.lineWidth=2.2;ctx.beginPath();ctx.arc(n.x,n.y,n.r,0,Math.PI*2);ctx.fill();ctx.stroke();
        if(n.tiny)continue;const s=goalStats(n.ref);ctx.lineWidth=3;ctx.beginPath();ctx.arc(n.x,n.y,n.r-5,-Math.PI/2,-Math.PI/2+Math.PI*2*s.pct/100);ctx.stroke();
        ctx.fillStyle=n.color;ctx.beginPath();ctx.arc(n.x,n.y,3,0,Math.PI*2);ctx.fill();
      }else if(n.type==='me'){
        const g=ctx.createRadialGradient(n.x,n.y,n.r*.4,n.x,n.y,n.r*2.6);g.addColorStop(0,n.color+'66');g.addColorStop(1,n.color+'00');
        ctx.fillStyle=g;ctx.beginPath();ctx.arc(n.x,n.y,n.r*2.6,0,Math.PI*2);ctx.fill();ctx.fillStyle=n.color;ctx.beginPath();ctx.arc(n.x,n.y,n.r,0,Math.PI*2);ctx.fill();
      }else if(n.type==='topic'){
        ctx.fillStyle=n.color;ctx.beginPath();ctx.arc(n.x,n.y,4,0,Math.PI*2);ctx.fill(); // navnet tegnes til sidst, oven på det hele
      }else if(n.type==='fact'){
        ctx.fillStyle=n.color;ctx.beginPath();ctx.roundRect(n.x-n.r,n.y-n.r,n.r*2,n.r*2,3);ctx.fill();
      }else if(n.type==='pic'){
        ctx.beginPath();if(n.dot){ctx.fillStyle=n.color;ctx.arc(n.x,n.y,n.r,0,Math.PI*2);ctx.fill()}
        else{ctx.fillStyle=dark?'#15131b':'#ffffff';ctx.strokeStyle=n.color;ctx.lineWidth=n.r*.5;ctx.arc(n.x,n.y,n.r*.75,0,Math.PI*2);ctx.fill();ctx.stroke()} // som en linse
      }else if(n.type==='wish'){
        const r=n.r+1;ctx.fillStyle=n.color;ctx.beginPath();ctx.moveTo(n.x,n.y-r);ctx.lineTo(n.x+r,n.y);ctx.lineTo(n.x,n.y+r);ctx.lineTo(n.x-r,n.y);ctx.closePath();ctx.fill();
      }else{
        ctx.fillStyle=n.late&&!n.done?tone('#ffb547'):n.color;ctx.beginPath();if(n.big){const g=ctx.createRadialGradient(n.x,n.y,n.r*.6,n.x,n.y,n.r*2.2);g.addColorStop(0,ctx.fillStyle+'66');g.addColorStop(1,ctx.fillStyle+'00');const c=ctx.fillStyle;ctx.fillStyle=g;ctx.arc(n.x,n.y,n.r*2.2,0,Math.PI*2);ctx.fill();ctx.fillStyle=c;ctx.beginPath()}
        ctx.arc(n.x,n.y,n.chore?n.r*.6:n.r,0,Math.PI*2);ctx.fill();
        if(n.chore){ctx.strokeStyle=n.color;ctx.lineWidth=1.3;ctx.setLineDash([2.5,2]);ctx.beginPath();ctx.arc(n.x,n.y,n.r+1.5,0,Math.PI*2);ctx.stroke();ctx.setLineDash([])}
      }
    }
    // etiketter: grene og mål altid, resten når der er plads
    ctx.textAlign='center';ctx.textBaseline='middle';
    const font='px Figtree,-apple-system,system-ui,sans-serif',taken=[],px=v=>v/V.k;
    const clear=b=>!taken.some(o=>b[0]<o[2]&&b[2]>o[0]&&b[1]<o[3]&&b[3]>o[1]),box4=(x,y,w,hh)=>[x-w/2,y-hh/2,x+w/2,y+hh/2];
    const short=(t,n)=>t.length>n?t.slice(0,n-1).trimEnd()+'…':t;
    const pill=(txt,spots,size,strong)=>{const fs=px(size);ctx.font=(strong?'700 ':'')+fs+font;const w=ctx.measureText(txt).width+fs*1.3,hh=fs*1.85,p=spots.find(q=>clear(box4(q.x,q.y,w,hh)))||(strong&&spots[0]);if(!p)return 0;
      taken.push(box4(p.x,p.y,w,hh));ctx.fillStyle=dark?'#2a2635':'#eeebf3';ctx.beginPath();ctx.roundRect(p.x-w/2,p.y-hh/2,w,hh,hh/2);ctx.fill();ctx.fillStyle=dark?'#f7f4fc':'#191720';ctx.fillText(txt,p.x,p.y+fs*.06);return w};
    for(const n of nodes)if(n.type==='topic'){ctx.globalAlpha=dimmed(n)?.3:1;n.w=pill(n.label,[n],Math.min(15,Math.max(11.5,13*V.k)),true)}
    for(const n of nodes)if(n.type==='goal'||n.type==='me'||n.big||near.has(n))taken.push(box4(n.x,n.y,n.r*1.6,n.r*1.6));
    if(at&&at.type!=='topic')for(const l of links)if(l.tie&&l.why&&lit(l)){const m=bend(l),on=t=>({x:(1-t)**2*l.s.x+2*t*(1-t)*m.x+t*t*l.t.x,y:(1-t)**2*l.s.y+2*t*(1-t)*m.y+t*t*l.t.y});ctx.globalAlpha=1;
      const o=l.s===at?l.t:l.s;pill(l.why,[on(.5),on(.35),on(.65),{x:o.x,y:o.y-o.r-px(14)},{x:o.x,y:o.y+o.r+px(30)},{x:o.x,y:o.y-o.r-px(34)}],11.5)}
    const order=n=>n===at?0:n.type==='goal'&&!n.tiny||n.type==='me'?1:near.has(n)?2:n.big?3:4;
    for(const n of [...nodes].sort((a,b)=>order(a)-order(b))){
      const o=order(n);if(n.type==='topic'||o===3&&V.k<=.3||o===4&&V.k<=(n.tiny?1.8:1.1))continue;
      const main=o===1||n.type==='goal'&&!n.tiny,fs=px(main?Math.min(16,Math.max(11.5,13*V.k)):Math.min(13,Math.max(10.5,11*V.k)));ctx.font=(main?'600 ':'')+fs+font;
      const gap=n.r+(main?px(5):px(3))+fs*.6,edge=(x,w)=>Math.max((6-V.x)/V.k+w/2,Math.min((W-6-V.x)/V.k-w/2,x)); // navnet bliver inden for kanten
      const fit=(len,side)=>{const txt=short(n.label,len),w=ctx.measureText(txt).width,at=side?[{x:n.x+n.r+w/2+px(5),y:n.y},{x:n.x-n.r-w/2-px(5),y:n.y}]:[{x:edge(n.x,w),y:n.y+gap},{x:edge(n.x,w),y:n.y-gap}];
        const p=at.map(q=>({x:q.x,y:q.y,w,txt})).find(q=>q.x===edge(q.x,w)&&clear(box4(q.x,q.y,w,fs*1.1)));return p||null};
      const len=main?26:at?30:24;let p=fit(len)||main&&fit(14)||fit(len,true); // hellere et kort navn ved målet end et langt ved siden af et andet
      if(!p&&o<2){const txt=short(n.label,14),w=ctx.measureText(txt).width;p={x:edge(n.x,w),y:n.y+gap,w,txt}}
      if(!p)continue;const {txt,w}=p;
      taken.push(box4(p.x,p.y,w,fs*1.1));ctx.globalAlpha=(n.done?.45:1)*(dimmed(n)?.3:1);
      ctx.fillStyle=main?dark?'#f7f4fc':'#191720':dark?'#b3adc2':'#5d5968';ctx.fillText(txt,p.x,p.y);
    }
    ctx.restore();ctx.globalAlpha=1;
    if(!nodes.length){ctx.fillStyle=dark?'#9badc4':'#56647a';ctx.font='15px Figtree,-apple-system,system-ui,sans-serif';ctx.textAlign='center';ctx.fillText('Opret et mål og nogle opgaver, så tegnes grafen her.',W/2,H/2)}
  }
  function loop(){raf=0;for(let i=0;i<2;i++)tick();if(!V.fitted||alpha>.3&&!drag&&!pin)fit();draw();if(alpha>.02)raf=requestAnimationFrame(loop)}
  function kick(a=.5){alpha=Math.max(alpha,a);if(still){for(let i=0;i<250&&alpha>.02;i++)tick();draw();return}if(!raf)raf=requestAnimationFrame(loop)}

  // ---- træk, panorér, zoom ----
  const pts=new Map();let drag=null,pinch=null,down=null,tapped=null;
  const world=(cx,cy)=>{const r=cv.getBoundingClientRect();return {x:(cx-r.left-V.x)/V.k,y:(cy-r.top-V.y)/V.k}};
  const hit=(cx,cy)=>{const p=world(cx,cy);let best=null,bd=1e9;for(const n of nodes){const d=Math.hypot(n.x-p.x,n.y-p.y);if((d<n.r+10/V.k||n.w&&Math.abs(n.x-p.x)<n.w/2&&Math.abs(n.y-p.y)<14/V.k)&&d<bd){bd=d;best=n}}return best};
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
      const was=pin;pin=n&&n.type==='topic'&&n!==pin?n:null;hover=null; // et tryk på en gren går tæt på den, næste tryk går ud igen
      if(pin||was&&(!n||n===was))glide(pin&&branchOf(pin));else pin=was;
    }else if(drag&&drag.n){drag.n.fixed=false;kick(.15)}
    if(e.pointerType!=='mouse')hover=null;
    drag=null;down=null;cv.style.cursor='grab';draw();
  };
  // Åbn først på click, ellers rammer det samme tryk en knap i arket, der lige er kommet frem
  cv.addEventListener('click',()=>{const n=tapped;tapped=null;if(!n)return;if(n.type==='topic')return;if(n.type==='me')go('om');else if(n.type==='fact')openFact(n.ref);else if(n.type==='goal')openGoal(n.ref);else if(n.type==='wish')openWish(n.ref);else if(n.type==='pic')openPic(n.ref);else openTask(n.ref)});
  cv.addEventListener('pointerup',up);cv.addEventListener('pointercancel',up);
  cv.addEventListener('pointerleave',()=>{if(!pts.size&&hover){hover=null;draw()}});
  cv.addEventListener('wheel',e=>{e.preventDefault();const r=cv.getBoundingClientRect(),cx=e.clientX-r.left,cy=e.clientY-r.top,k=Math.max(.2,Math.min(4,V.k*Math.exp(-e.deltaY*.0015)));
    V.x=cx-(cx-V.x)*k/V.k;V.y=cy-(cy-V.y)*k/V.k;V.k=k;draw()},{passive:false});

  build();
  const ro=new ResizeObserver(resize);ro.observe(cv);
  requestAnimationFrame(()=>{shape();if(!GRAPH.pos.size)build();resize();if(GRAPH.fresh)V.fitted=false;kick(GRAPH.pos.size&&!GRAPH.fresh?.3:1);GRAPH.fresh=false;relateSoon(300)});
  return ()=>{cancelAnimationFrame(raf);cancelAnimationFrame(glideT);ro.disconnect();nodes.forEach(n=>GRAPH.pos.set(n.id,{x:n.x,y:n.y}))};
}
