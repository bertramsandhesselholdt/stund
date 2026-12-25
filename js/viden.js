/* Jarvis: det, den ved om en, og det, den selv foreslår.
   Noget fortæller man den (hukommelsen, som ligger i indstillingerne og synkroniseres), noget ser den i det, man krydser af.
   Alt her er faste regler på enheden, så det også virker uden AI og uden net. */
'use strict';
if(typeof module!=='undefined')Object.assign(globalThis,require('./core.js'),require('./tid.js'));

/* ---------- Det, man fortæller ---------- */
const sameText=s=>String(s||'').toLowerCase().replace(/[\s.!]+/g,' ').trim();
function remember(db,text){ // giver id'et på det nye, eller '' når det allerede er kendt
  const s=String(text||'').replace(/\s+/g,' ').trim().slice(0,200),mem=db.settings.memory||[];
  if(!s||mem.some(m=>sameText(m.text)===sameText(s)))return '';
  const m={id:uid(),text:s[0].toUpperCase()+s.slice(1),on:today()};
  db.settings=normSettings({...db.settings,memory:[...mem,m]});return m.id;
}
function forget(db,ids){ // giver det glemte tilbage, så det kan fortrydes
  const mem=db.settings.memory||[],gone=mem.filter(m=>ids.includes(m.id));
  if(gone.length)db.settings=normSettings({...db.settings,memory:mem.filter(m=>!ids.includes(m.id))});
  return gone;
}
/* Uden AI: "husk, at jeg helst træner om morgenen". Er der en dag, et tidspunkt eller "jeg skal", er det en opgave. */
function factIn(s){
  const m=String(s||'').trim().match(/^(?:husk|du\s+skal\s+(?:vide|huske)|vid)\s*,?\s+(?:på\s+)?(?:at\s+)?((?:jeg|min|mit|mine)\s+.+?)[\s.!]*$/i);
  if(!m||/^jeg\s+(?:også\s+)?(?:skal|mangler)(?=\s)/i.test(m[1]))return '';
  const p=parseText(m[1],[]);return p.date||p.time||p.chore?'':m[1];
}

/* ---------- Det, den ser ---------- */
const lagHist=tasks=>tasks.filter(t=>t.kind==='once'&&t.done&&isDay((t.doneAt||'').slice(0,10))).sort((a,b)=>a.doneAt+a.id<b.doneAt+b.id?-1:1).map(t=>[t.title,diff(t.created,t.doneAt.slice(0,10))]);
const daily=t=>t.kind==='chore'&&t.unit==='d'&&t.every===1;
function doneStamps(tasks,days,skip=()=>false){
  const from=addDays(today(),-days),T=today();
  return tasks.filter(t=>!skip(t)).flatMap(t=>t.kind==='chore'?t.log:t.done&&t.doneAt?[t.doneAt]:[]).filter(x=>x.slice(0,10)>=from&&x.slice(0,10)<=T);
}
/* Hvor meget man plejer at nå på en god dag. Uden nok at gå ud fra er det 6. */
function capacity(tasks){
  const n={};doneStamps(tasks,60,daily).forEach(x=>{const d=x.slice(0,10);if(d<today())n[d]=(n[d]||0)+1});
  const ns=Object.values(n).sort((a,b)=>a-b);
  return ns.length<8?{cap:6,learned:false}:{cap:Math.max(3,ns[Math.floor(ns.length*.75)]),learned:true};
}
/* Ugedage, hvor man sjældent får gjort noget, koster mere, når der skal vælges en dag */
function weekdays(tasks){
  const xs=doneStamps(tasks,120,t=>t.kind==='chore').map(x=>x.slice(0,10)),n=Array(7).fill(0);
  if(xs.length<15||new Set(xs).size<8||new Set(xs.map(mondayOf)).size<3)return null;
  xs.forEach(d=>n[dt(d).getDay()]++);return n.map(x=>x/(xs.length/7));
}
const dayBias=tasks=>(weekdays(tasks)||[]).map(r=>r>=1?0:(1-r)*1.5);
function patterns(tasks){ // det samme i ord
  const out=[],w=weekdays(tasks),list=xs=>xs.length>1?xs.slice(0,-1).join(', ')+' og '+xs[xs.length-1]:xs[0],order=[1,2,3,4,5,6,0];
  if(w){
    const best=order.filter(d=>w[d]>=1.6),low=order.filter(d=>w[d]<=.3);
    if(best.length)out.push('Du får mest fra hånden '+list(best.map(d=>WD[d]))+'.');
    if(low.length&&low.length<5)out.push('Du får sjældent gjort noget '+list(low.map(d=>WD[d]))+', så de dage foreslår jeg sjældnere.');
  }
  const hs=doneStamps(tasks,120).filter(x=>x.length>10).map(x=>+x.slice(11,13)),part=h=>h<5?'om natten':h<12?'om formiddagen':h<17?'om eftermiddagen':'om aftenen',c={};
  hs.forEach(h=>c[part(h)]=(c[part(h)]||0)+1);
  const top=Object.entries(c).sort((a,b)=>b[1]-a[1])[0];if(hs.length>=12&&top[1]>=hs.length*.55)out.push('Du krydser mest af '+top[0]+'.');
  const cap=capacity(tasks);if(cap.learned)out.push('Du når op til '+cap.cap+' ting på en god dag.');
  const lag=lagHist(tasks).slice(-30).map(x=>x[1]).filter(n=>n>=0);
  if(lag.length>=10){const m=Math.round(median(lag));out.push(m?'Der går typisk '+(m===1?'en dag':m+' dage')+', fra du skriver en opgave ind, til den er klaret.':'Du klarer tit en opgave samme dag, som du skriver den ind.')}
  return out;
}

/* ---------- Det, den foreslår ----------
   forslag: {key,kind,text,task?,goal?,...}. key bruges til "ikke nu", så det samme ikke kommer igen med det samme. */
function goalPace(g,tasks){ // hvor langt bagud i procentpoint, målt på tiden, der er gået
  const once=tasks.filter(t=>t.kind==='once'&&t.goals.includes(g.id)),T=today(),tot=g.deadline?diff(g.created,g.deadline):0;
  if(!g.deadline||g.deadline<T||tot<=0||once.length<3)return null;
  const done=once.filter(t=>t.done).length;return {late:Math.min(1,diff(g.created,T)/tot)*100-done/once.length*100,left:diff(T,g.deadline),open:once.length-done};
}
function routines(tasks){ // en engangsopgave, der bliver ved med at komme igen
  const by=new Map(),T=today(),chores=new Set(tasks.filter(t=>t.kind==='chore').map(t=>sameText(t.title)));
  for(const t of tasks){const k=sameText(t.title);if(t.kind==='once'&&!chores.has(k)&&(!t.done||t.doneAt))by.set(k,[...(by.get(k)||[]),t])}
  const out=[];
  for(const [k,ts] of by){
    const done=ts.filter(t=>t.done).sort((a,b)=>a.doneAt<b.doneAt?-1:1),days=[...new Set(done.map(t=>t.doneAt.slice(0,10)))];if(days.length<3)continue;
    const gaps=days.slice(1).map((d,i)=>diff(days[i],d)).slice(-5),m=Math.round(median(gaps));
    if(m<2||gaps.some(g=>Math.abs(g-m)>Math.max(1,m*.4))||diff(days[days.length-1],T)>m*2)continue;
    out.push({name:k,task:done[done.length-1],open:ts.filter(t=>!t.done).map(t=>t.id),log:done.map(t=>t.doneAt),times:days.length,...(m%7===0?{every:m/7,unit:'w'}:m>=28&&m<=31?{every:1,unit:'m'}:{every:m,unit:'d'})});
  }
  return out;
}
const movable=t=>t.kind==='once'&&!t.done&&!t.prio&&!staysPut(t);
function ideas(db,load){
  const T=today(),out=[],{cap,learned:known}=capacity(db.tasks),quiet=db.settings.quiet||{},add=o=>{if(!(quiet[o.key]>=T))out.push(o)};
  const n=load(T),xs=db.tasks.filter(t=>movable(t)&&t.date===T).sort((a,b)=>(a.picked?0:1)-(b.picked?0:1)||(a.created+a.id>b.created+b.id?-1:1)).slice(0,Math.max(0,n-cap));
  if(xs.length)add({key:'fuld',kind:'full',tasks:xs.map(t=>t.id),text:`Der ligger ${n} ting i dag, og `+(known?`du når som regel højst ${cap}.`:'det er mange.')});
  for(const g of db.goals.filter(g=>!g.archived)){
    const ts=db.tasks.filter(t=>t.goals.includes(g.id)),open=ts.filter(t=>t.kind==='chore'||!t.done),p=goalPace(g,db.tasks);
    if(!open.length&&g.created<T)add({key:'maal:'+g.id,kind:'goal',goal:g.id,text:ts.length?`Alt under “${g.name}” er klaret. Hvad er det næste?`:`“${g.name}” har ikke noget første skridt endnu.`});
    else if(p&&p.late>=20&&p.open)add({key:'maal:'+g.id,kind:'goal',goal:g.id,text:`“${g.name}” er bagud: ${p.left===0?'deadline er i dag':p.left+(p.left===1?' dag':' dage')+' tilbage'}, og ${p.open} ${p.open===1?'opgave':'opgaver'} mangler.`});
  }
  for(const t of db.tasks){
    if(t.kind==='once'){if(!t.done&&t.date&&t.moved&&t.moved.n>=3&&t.moved.to===t.date)add({key:'sidder:'+t.id,kind:'stuck',task:t.id,text:`“${t.title}” er blevet udskudt ${t.moved.n} gange.`});continue}
    const l=t.anchor==='done'&&learned(t);
    if(l)add({key:'rytme:'+t.id,kind:'pace',task:t.id,every:l.every,unit:l.unit,text:`Du gør “${t.title}” ca. ${everyText(l)}, men den står til ${everyText(t)}.`});
  }
  for(const r of routines(db.tasks))add({key:'vane:'+r.name.slice(0,60),kind:'routine',routine:r,every:r.every,unit:r.unit,text:`Du har gjort “${r.task.title}” ${r.times} gange, ca. ${everyText(r)}.`});
  const old=db.tasks.filter(t=>t.kind==='once'&&!t.done&&!t.date&&diff(t.created,T)>=14).sort((a,b)=>a.created+a.id<b.created+b.id?-1:1)[0];
  if(old)add({key:'uden:'+old.id,kind:'idle',task:old.id,text:`“${old.title}” har ligget uden en dag siden ${fmtShort(old.created)}.`});
  return out;
}
function makeRoutine(db,r){ // det, der er gjort, bliver til historik, så næste gang passer
  const last=r.task,open=db.tasks.find(t=>r.open.includes(t.id)),c=normTask({id:uid(),title:last.title,kind:'chore',goals:last.goals,time:last.time,dur:last.dur,note:last.note,prio:last.prio,created:today(),every:r.every,unit:r.unit,anchor:'done',start:today(),log:r.log});
  if(open&&open.date>=today())c.next=open.date;
  db.tasks=db.tasks.filter(t=>!r.open.includes(t.id));db.tasks.push(c);return c;
}

if(typeof module!=='undefined')module.exports={remember,forget,factIn,lagHist,capacity,dayBias,patterns,ideas,routines,makeRoutine};

/* ---------- I appen ---------- */
const MAY=[['roll','Rykke det, jeg ikke nåede','Aftaler og begivenheder bliver stående.'],['level','Flytte ting væk fra fyldte dage','Kun opgaver, hvor Jarvis selv har valgt dagen. Dem, du har sat en dag på, bliver stående.'],
  ['learn','Huske det, jeg fortæller om mig selv','Fx at du helst træner om morgenen.'],['ideas','Komme med forslag på I dag','Intet sker, før du trykker.']];
const may=k=>!(DB.settings.may&&DB.settings.may[k]===false);
function planLoad(){const b=dayBias(DB.tasks);return d=>dayLoad(d)+(b[dt(d).getDay()]||0)} // travlhed, og hvor godt ugedagen plejer at gå
const hush=(key,days)=>{DB.settings=normSettings({...DB.settings,quiet:{...DB.settings.quiet,[key]:addDays(today(),days-1)}})};

function ideaCard(){
  if(!may('ideas'))return null;
  const xs=[...outIdeas(DB,Out).slice(0,1),...ideas(DB,dayLoad)].slice(0,2);if(!xs.length)return null; // højst to ad gangen, så det ikke bliver støj
  const btn=(l,fn,main)=>h('button',{type:'button',class:'btn sm'+(main?'':' ghost'),onclick:fn},l),task=x=>DB.tasks.find(t=>t.id===x.task);
  const acts=x=>{
    if(x.kind==='weather')return [btn('Flyt til '+relDay(x.to),()=>commit(()=>takeOutIdea(DB,x),'Flyttet til '+relDay(x.to)),true)];
    if(x.kind==='power')return [btn('Sæt til kl. '+x.time,()=>commit(()=>takeOutIdea(DB,x),'Sat til kl. '+x.time),true)];
    if(x.kind==='full')return [btn(x.tasks.length===1?'Ryk 1 ting':'Ryk '+x.tasks.length+' ting',()=>commit(()=>{x.tasks.forEach(id=>{const t=DB.tasks.find(t=>t.id===id);if(t)t.date=t.picked=laterDay(t,planLoad(),DB.goals)})},x.tasks.length+' ting rykket'),true)];
    if(x.kind==='goal'){const g=goalById(x.goal);return [getKey()?btn('Lav en plan',()=>planGoal(g),true):btn('Skriv et skridt',()=>openTask(null,{goals:[g.id]}),true)]}
    if(x.kind==='stuck')return [getKey()?btn('Del den op',()=>{const s=task(x).title;hush(x.key,14);saveDB();syncSoon();openTale('Del “'+s+'” op i små skridt, så jeg kommer i gang.',true)},true):btn('Åbn den',()=>openTask(task(x)),true),
      btn('Tag dagen af',()=>commit(()=>{const t=task(x);t.date='';delete t.picked;hush('uden:'+t.id,14)},'Ligger under “Når der er tid”'))];
    if(x.kind==='pace')return [btn('Ret til '+everyText(x),()=>commit(()=>Object.assign(task(x),{every:x.every,unit:x.unit}),'Rettet til '+everyText(x)),true)];
    if(x.kind==='routine')return [btn('Gentag '+everyText(x),()=>commit(()=>makeRoutine(DB,x.routine),'Kommer nu af sig selv '+everyText(x)),true)];
    return [btn('Find en dag',()=>{const t=task(x),d=suggestDay(t.title,planLoad(),goalEnd(t.goals,DB.goals),t.time,lagHist(DB.tasks));commit(()=>{t.date=t.picked=d},'Lagt '+relDay(d))},true)];
  };
  return h('div',{class:'panel ideas'},h('h2',null,'Jarvis foreslår'),
    xs.map(x=>h('div',{class:'idea'},h('p',null,x.text),h('div',{class:'row'},acts(x),btn('Ikke nu',()=>commit(()=>hush(x.key,x.kind==='full'?1:14),x.kind==='full'?'Det er i orden':'Jeg spørger ikke igen de næste 14 dage'))))));
}
const planGoal=g=>openTale('Lav en plan for målet “'+g.name+'”, og læg de næste skridt ind.',true);

/* ---------- Under Mere ---------- */
function memoryPanel(){
  const mem=DB.settings.memory||[],seen=patterns(DB.tasks),q=h('input',{placeholder:'Fx jeg træner helst om morgenen','aria-label':'Fortæl Jarvis noget om dig',maxlength:200,enterkeyhint:'done'});
  const add=()=>{const v=q.value.trim();if(!v)return;q.blur();commit(()=>remember(DB,v),'Det husker jeg')};
  q.addEventListener('keydown',e=>{if(e.key==='Enter'&&!e.isComposing){e.preventDefault();add()}});
  return h('div',{class:'panel'},h('h2',null,'Det ved jeg om dig',h('span',{class:'n'},mem.length||'')),
    h('small',null,'Fortæl mig det her eller i samtalen, så bruger jeg det, når vi taler sammen.'),
    mem.length?h('ul',{class:'facts'},mem.map(m=>h('li',null,h('span',null,m.text),h('button',{type:'button',class:'icon','aria-label':'Glem: '+m.text,onclick:()=>commit(()=>forget(DB,[m.id]),'Glemt')},svg(I.x))))):null,
    h('div',{class:'quick'},q,h('button',{type:'button',class:'btn',onclick:add},'Husk')),
    seen.length?h('div',{class:'field'},h('span',{class:'label'},'Set i det, du krydser af'),h('ul',{class:'facts'},seen.map(s=>h('li',null,h('span',null,s))))):h('small',null,'Når du har krydset nok af, begynder jeg også selv at se mønstre, fx hvilke dage der går bedst.'));
}
function mayPanel(){
  return h('div',{class:'panel'},h('h2',null,'Det må Jarvis gøre selv'),h('small',null,'Gælder alle dine enheder. Det, Jarvis flytter, kan altid fortrydes, og den sletter aldrig noget uden at spørge.'),
    MAY.map(([k,l,sub])=>h('button',{type:'button',class:'mayrow',role:'switch','aria-checked':String(may(k)),onclick:()=>commit(()=>{const m={...DB.settings.may};if(may(k))m[k]=false;else delete m[k];DB.settings=normSettings({...DB.settings,may:m})},'Gemt')},
      h('span',null,l,h('small',null,sub)),h('i',{'aria-hidden':'true'}))));
}
