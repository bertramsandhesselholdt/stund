/* Jarvis: visninger og interaktion. */
'use strict';

/* ---------- Små hjælpere ---------- */
const $=s=>document.querySelector(s);
function h(tag,props,...kids){
  const e=document.createElement(tag);
  if(props)for(const [k,v] of Object.entries(props)){
    if(v==null||v===false)continue;
    if(k==='class')e.className=v;
    else if(k==='style'&&typeof v==='object')Object.entries(v).flatMap(([p,x])=>p==='--c'?Object.entries(toneVars(x)):[[p,p==='color'?tone(x):x]]).forEach(([p,x])=>e.style.setProperty(p.startsWith('--')?p:p.replace(/[A-Z]/g,c=>'-'+c.toLowerCase()),x)); // setProperty kender kun navne med bindestreg
    else if(k.startsWith('on'))e.addEventListener(k.slice(2),v);
    else if(k==='html')e.innerHTML=v; // kun til vores egne SVG-ikoner
    else if(k in e&&!['list','form'].includes(k))e[k]=v;
    else e.setAttribute(k,v===true&&!k.startsWith('aria-')?'':String(v));
  }
  for(const k of kids.flat(9))if(k!=null&&k!==false)e.append(k.nodeType?k:String(k));
  return e;
}
const svg=(d,cls='')=>h('span',{class:cls,'aria-hidden':'true',style:{display:'inline-flex'},html:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">'+d+'</svg>'});
const I={
  today:'<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="4.5"/><path d="M12 3v2M12 19v2M3 12h2M19 12h2"/>',
  cal:'<rect x="3.5" y="5" width="17" height="15" rx="2"/><path d="M3.5 10h17M8 3v4M16 3v4"/>',
  goal:'<circle cx="12" cy="12" r="8.5"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1.5" fill="currentColor"/>',
  graph:'<circle cx="6" cy="7" r="2.5"/><circle cx="18" cy="6" r="2"/><circle cx="12" cy="17" r="3"/><path d="M8 8.5l2.8 6M16.4 7.4l-3.2 7.2M8.4 7l7.6-.8"/>',
  set:'<path d="M4 7h8.5M17.5 7H20M4 17h2.5M11.5 17H20"/><circle cx="15" cy="7" r="2.5"/><circle cx="9" cy="17" r="2.5"/>',
  plus:'<path d="M12 5v14M5 12h14"/>',
  check:'<path d="M5 12.5l4.5 4.5L19 7.5" stroke-width="3"/>',
  rep:'<path d="M17 2.5l3 3-3 3"/><path d="M4 11.5v-1a5 5 0 015-5h11"/><path d="M7 21.5l-3-3 3-3"/><path d="M20 12.5v1a5 5 0 01-5 5H4"/>',
  x:'<path d="M6 6l12 12M18 6L6 18"/>',
  left:'<path d="M15 5l-7 7 7 7"/>',right:'<path d="M9 5l7 7-7 7"/>',
  edit:'<path d="M4 20h4L19 9l-4-4L4 16z"/>',
  wish:'<path d="M12 3l2.6 5.6 6 .7-4.5 4.1 1.2 6-5.3-3-5.3 3 1.2-6-4.5-4.1 6-.7z"/>',
  cart:'<path d="M3 4h2.5l2.2 11h10.6L20.5 7H7"/><circle cx="9" cy="19.5" r="1.3"/><circle cx="17" cy="19.5" r="1.3"/>',
  link:'<path d="M10 14a4 4 0 005.7 0l3-3a4 4 0 00-5.7-5.7l-1 1"/><path d="M14 10a4 4 0 00-5.7 0l-3 3a4 4 0 005.7 5.7l1-1"/>',
  chess:'<path d="M8 20h9M9 17h7c.5-3-.5-4.500-1-6.500C14.500 7.500 12.500 6 10 6l-.500-2-1.500 2.500C6.500 8 6 10 5.500 12l1.500 1.500L10.500 12c0 2-2 2.500-1.500 5z"/>',
  keep:'<path d="M12 20s-7.500-4.600-7.500-10A4.300 4.300 0 0112 7.300 4.300 4.300 0 0119.500 10c0 5.400-7.500 10-7.500 10z"/>',
  sun:'<circle cx="12" cy="12" r="4.2"/><path d="M12 2.5V5M12 19v2.5M2.5 12H5M19 12h2.5M5.3 5.3l1.8 1.8M16.9 16.9l1.8 1.8M5.3 18.7l1.8-1.8M16.9 7.1l1.8-1.8"/>',
  moon:'<path d="M20 14.5A8.5 8.5 0 119.5 4a7 7 0 0010.5 10.5z"/>',
  person:'<circle cx="12" cy="8" r="4"/><path d="M4.5 20.5c.8-4 3.700-6 7.500-6s6.700 2 7.500 6"/>',
  clock:'<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/>',
};
function ring(pct,color='#3fd0ff',label='',size=56,stroke=4,spin=false){
  color=tone(color);
  const r=size/2-stroke-2,c=2*Math.PI*r,p=Math.max(0,Math.min(100,pct||0));
  const ticks=spin?Array.from({length:24},(_,i)=>{const a=i/24*2*Math.PI,r1=size/2-1,r2=r1-(i%6?2:4);return `<line x1="${size/2+r1*Math.cos(a)}" y1="${size/2+r1*Math.sin(a)}" x2="${size/2+r2*Math.cos(a)}" y2="${size/2+r2*Math.sin(a)}" stroke="${color}" stroke-opacity=".45" stroke-width="1"/>`}).join(''):'';
  return h('div',{class:'ring',html:`<svg viewBox="0 0 ${size} ${size}">${spin?`<g class="spin">${ticks}</g>`:''}<circle cx="${size/2}" cy="${size/2}" r="${r}" stroke="${color}" stroke-opacity=".15" stroke-width="${stroke}" fill="none"/><circle cx="${size/2}" cy="${size/2}" r="${r}" stroke="${color}" stroke-width="${stroke}" fill="none" stroke-linecap="round" stroke-dasharray="${c*p/100} ${c}"/></svg>`},
    h('div',{class:'v'},h('div',null,label||Math.round(p)+'%')));
}
const nowStamp=()=>{const d=new Date();return iso(d)+'T'+pad(d.getHours())+':'+pad(d.getMinutes())};

/* ---------- Gem, fortryd, toast ---------- */
let undoSnap=null,toastT=0;
function commit(fn,msg){
  const before=JSON.stringify(DB),had=new Set(DB.goals.map(g=>g.id));fn();
  const born=DB.goals.filter(g=>!had.has(g.id)).map(g=>g.id);if(born.length&&born.length<4){const n=adopt(DB,born);if(n&&msg)msg+=' · '+n+' ting lagt under'}
  const ok=saveDB();render();syncSoon();
  toast(ok?msg:'Kunne ikke gemme. Lageret er fuldt eller slået fra.',ok&&msg?before:null);
}
function toast(msg,snap){
  if(!msg)return;
  undoSnap=snap||null;const t=$('#toast');
  t.replaceChildren(h('span',null,msg),undoSnap?h('button',{class:'btn sm ghost',onclick:()=>{const s=JSON.parse(undoSnap);Object.assign(DB,s);saveDB();syncSoon();undoSnap=null;t.hidden=true;render()}},'Fortryd'):'');
  t.hidden=false;clearTimeout(toastT);toastT=setTimeout(()=>t.hidden=true,5000);
}

/* ---------- Handlinger på opgaver ---------- */
function toggle(t,el){
  const was=t.kind==='chore'?doneToday(t):t.done,left=()=>{const {open,late}=todayData();return open.length+late.length};
  const goals=Object.fromEntries(t.goals.map(goalById).filter(Boolean).map(g=>[g.id,goalStats(g).pct])),had=left();
  const snap=JSON.stringify(DB);
  if(t.kind==='chore'){
    if(was)t.log=t.log.filter(x=>x.slice(0,10)!==today());
    else{t.log.push(nowStamp());delete t.next}
  }else{t.done=!was;t.doneAt=t.done?nowStamp():''}
  const ok=saveDB();syncSoon();
  const lift=was?'':goalLift(t,goals),all=!was&&had>0&&left()===0;
  toast(!ok?'Kunne ikke gemme. Lageret er fuldt eller slået fra.':was?'Åbnet igen':
    [all?'Alt er klaret i dag':t.kind==='chore'?'Gjort':'Klaret',lift||(t.kind==='chore'?'næste gang '+relDay(due(t)):'')].filter(Boolean).join(' · '),ok?snap:null);
  if(was){if(el)uncheckFx(el)}
  else{if(el)checkFx(el,taskColor(t));if(all)celebrate();else chime(SND.done)}
  if(el&&(!was||settleT))settle();else render();
}
const dueOf=due;

/* ---------- Rækker ---------- */
function goalChips(t){
  return t.goals.map(goalById).filter(Boolean).map(g=>h('span',{class:'chip',style:{'--c':g.color}},h('i'),g.name));
}
const weekDays=()=>Array.from({length:7},(_,i)=>addDays(mondayOf(today()),i));
function weekDots(t){ // ugens syv dage hver for sig
  const T=today(),did=new Set(t.log.map(x=>x.slice(0,10))),ds=weekDays();
  return h('div',{class:'ugedage',role:'img','aria-label':'Gjort i denne uge: '+(ds.filter(d=>did.has(d)).map(d=>WD[dt(d).getDay()]).join(', ')||'ingen dage')},
    ds.map(d=>h('span',{class:(did.has(d)?'on':'')+(d===T?' now':d>T?' next':'')},WD[dt(d).getDay()][0].toUpperCase())));
}
function row(t,o={}){
  const isDone=t.kind==='chore'?doneToday(t):t.done,c=taskColor(t),d=dueOf(t);
  const check=h('button',{class:'check'+(t.kind==='chore'?' chore':'')+(isDone?' on':''),style:{'--c':c},'aria-label':(isDone?'Fortryd ':'Markér ')+t.title,
    },svg(I.check));
  const meta=[];
  if(t.kind==='chore')meta.push(h('span',{class:'rep'},svg(I.rep),everyText(t)),h('span',null,t.times?weekHits(t)+' af '+t.times+' i denne uge'+(weekHits(t)>=t.times?' · målet er nået':''):sinceText(t)));
  if(o.showDate&&d&&!everyDay(t))meta.push(h('span',{class:d<today()?'late':''},relDay(d)));
  else if(d&&d<today()&&!isDone&&!o.plain)meta.push(h('span',{class:'late'},t.kind==='chore'?'skulle være gjort '+relDay(d):'fra '+relDay(d)));
  if(t.dur)meta.push(h('span',null,t.dur+' min'));
  meta.push(...goalChips(t));
  return h('div',{class:'item'+(isDone?' done':'')+(FRESH.delete(t.id)?' fresh':''),style:{'--c':c}},
    tapZone(check,el=>toggle(t,el)),
    h('button',{class:'body',onclick:()=>openTask(t)},h('div',{class:'title'},t.prio?'★ ':'',t.title),meta.length?h('div',{class:'meta'},meta):null,t.times?weekDots(t):null),
    t.time?h('div',{class:'when'},t.time):null);
}
const section=(title,n,kids,cls)=>h('div',{class:'sec'},h('h2',{class:cls},title,n!=null?h('span',{class:'n'},n):null),kids);

/* ---------- I dag ---------- */
/* Engangsopgaver, hvis tid er gået, skal ikke fylde på forsiden. Dage før i dag
   vises kun i kalenderen; i dag ryger de ned under listen, når tidspunktet er overstået. */
const nowMin=()=>{const n=new Date();return n.getHours()*60+n.getMinutes()};
const endMin=t=>mins(t.time)+(t.dur||30);
function timeGone(t){ // engangsopgave, hvis dato/tidspunkt er passeret
  if(t.kind!=='once'||!t.date)return false;
  const T=today();
  return t.date<T||t.date===T&&!!t.time&&endMin(t)<=nowMin();
}
function todayData(){
  const T=today(),open=[],late=[],gone=[],done=[];
  for(const t of DB.tasks){
    if(doneToday(t)){done.push(t);continue}
    if(t.kind==='once'&&t.done)continue;
    const d=dueOf(t);if(!d||d>T)continue;
    if(t.kind==='once'){if(d===T)(timeGone(t)?gone:open).push(t);continue}
    (d<T?late:open).push(t);
  }
  const byTime=(a,b)=>(a.time||'99')<(b.time||'99')?-1:(a.time||'99')>(b.time||'99')?1:b.prio-a.prio;
  open.sort(byTime);gone.sort(byTime);late.sort((a,b)=>dueOf(a)<dueOf(b)?-1:1);
  return {open,late,gone,done};
}
// signatur til at genopfriske forsiden, når en dag skifter eller et tidspunkt passeres
const todaySig=()=>{const {open,late,gone}=todayData();return today()+'|'+open.length+'|'+late.length+'|'+gone.length+'|'+(nextUp(open,late)||{}).id};
// det næste med klokkeslæt, ellers det vigtige, ellers det første
const nextUp=(open,late)=>open.find(t=>t.time&&endMin(t)>nowMin())||open.find(t=>t.prio)||open[0]||late[0]||null;
function greet(){const h=new Date().getHours(),n=DB.settings.name?', '+DB.settings.name:'';return (h<5?'God nat':h<10?'Godmorgen':h<17?'God eftermiddag':'Godaften')+n}
function viewToday(){
  const {open,late,gone,done}=todayData(),T=today(),left=open.length+late.length,total=left+done.length,next=nextUp(open,late);
  const hud=h('div',{class:'hud hero'},
    h('div',{class:'t'},h('div',{class:'label'},greet()),h('h1',null,left?left+' ting':total?'Alt klaret':'Intet',h('br'),'i dag'),
      h('div',{class:'sub'},cap(fmtDay(T)),h('br'),'Uge '+weekNo(T)),
      done.length?h('div',{class:'dagbar'},h('b',null,done.length+' af '+total+' klaret'),h('span',{'aria-hidden':'true'},h('i',{style:{width:done.length/total*100+'%'}}))):null),
    orbButton());

  const main=h('div',{class:'panel corner'});
  // engangsopgaver øverst; gentagne gøremål (også dem, der er bagud) samlet nedenunder
  const ahead=aheadTasks(DB.tasks);
  const rest=t=>t!==next,once=open.filter(t=>t.kind==='once'&&rest(t)),chores=[...late,...open.filter(t=>t.kind==='chore')].filter(rest);
  if(!next||once.length)main.append(section('I dag',once.length,once.length?h('div',{class:'list'},once.map(t=>row(t))):h('div',{class:'empty'},chores.length?'Ingen enkeltopgaver i dag.':done.length?'Ikke mere i dag.':ahead.length?'Intet, der skal være i dag.':'Skriv det første ovenfor.')));
  if(chores.length)main.append(section('Gøremål',chores.length,h('div',{class:'list'},chores.map(t=>row(t))),late.length?'warmhead':''));
  if(ahead.length)main.append(section('Kan også gøres i dag',ahead.length,h('div',{class:'list'},ahead.map(t=>row(t,{showDate:true})))));
  if(gone.length)main.append(h('details',{class:'sec'},h('summary',{class:'label',style:{cursor:'pointer',padding:'.4rem 0'}},'Tidspunktet er gået · '+gone.length),h('div',{class:'list'},gone.map(t=>row(t)))));
  if(done.length)main.append(h('details',{class:'sec'},h('summary',{class:'label',style:{cursor:'pointer',padding:'.4rem 0'}},'Klaret i dag · '+done.length),h('div',{class:'list'},done.map(t=>row(t)))));

  // målene står efter det, der kan gøres: under listen på telefonen og ved siden af den på computeren
  const side=h('div',{class:'stack'},DB.goals.length||DB.tasks.length||DB.wishes.length?goalTanks():null,weekCard(),proteinCard(),photoCard(),skakCard(),buyMini(),agenda(boundDay,7,'Aftaler næste 7 dage',true),undated());
  return h('div',{class:'wrap fade-in home'},hud,composer(),next?h('div',{class:'naeste'},h('h2',null,'Næste'),row(next)):null,h('div',{class:'grid2'},h('div',{class:'stack'},weekReview(),movedCard(),main,gmailCard(),ideaCard()),side));
}
function buyMini(){
  const open=DB.wishes.filter(w=>!w.got).sort((a,b)=>b.prio-a.prio);
  const q=h('input',{placeholder:'Skal købes …','aria-label':'Ny ting at købe'});
  q.addEventListener('keydown',e=>{if(e.key==='Enter'&&q.value.trim()){e.preventDefault();const v=q.value;commit(()=>{const w=normWish({...parseWish(v,DB.goals),id:uid(),created:today()});if(w)DB.wishes.push(w)},'Sat på købelisten')}});
  return h('div',{class:'panel'},h('h2',null,'Skal købes',h('span',{class:'n'},open.length||'')),
    h('div',{class:'quick'},q),
    open.length?h('div',{class:'list'},open.slice(0,5).map(wishRow)):null,
    open.length>5?h('button',{class:'btn sm ghost',onclick:()=>go('kob')},'Se alle '+open.length,svg(I.right)):null);
}
// hvert mål er en beholder, der fyldes op. Tallet står i den største del, så det altid kan læses
const tank=pct=>h('span',{class:'tank'+(pct>=50?' hi':'')},h('i',{style:{height:pct+'%'}}),h('strong',null,pct+'%'));
const goalTank=(g,s=goalStats(g))=>{if(s.life)return h('span',{class:'tank liv'},h('em',null,'Livsstil'),lifeDots(g));const e=tank(s.pct);if(s.rating&&Rate.now==null)e.lastChild.textContent='–';return e}; // skakrating, der ikke er hentet endnu
function goalTanks(){
  return h('div',{class:'maalene'},DB.goals.length?h('h2',null,'Mål'):null,h('div',{class:'tanks'},DB.goals.length?[[...goalTree()].sort((a,b)=>isLife(a)-isLife(b)).filter(g=>!g.won&&!g.archived&&(!g.felt||goalStats(g).ts.length)).map(g=>h('button',{class:isLife(g)?'liv':'',style:{'--c':g.color},onclick:()=>go('maal/'+g.id)},goalTank(g),h('b',null,g.name),ratingLine(g)?h('small',null,ratingLine(g)):null)),boardTank()]:
    h('button',{class:'newgoal',onclick:()=>openAdd(ONBOARD)},svg(I.plus),'Sæt dit første mål')));
}
function itemsOn(d){ // alt der hører til en dag (til agenda og kalender)
  const out=[];
  for(const t of DB.tasks){
    if(t.kind==='once'){if(t.date===d)out.push({t,date:d})}
    else{
      const nd=dueOf(t);
      if(nd===d)out.push({t,date:d});
      else if(nd&&nd<d){let x=nextTime(t,nd),i=0;while(x<d&&i++<400)x=nextTime(t,x);if(x===d)out.push({t,date:d,ghost:true})}
    }
  }
  return out.sort((a,b)=>(a.t.time||'99')<(b.t.time||'99')?-1:1);
}
function agenda(filter=null,n=7,title='Næste 7 dage',hide=false){
  const p=h('div',{class:'panel agenda'},h('h2',null,title));
  let any=false;
  for(let i=1;i<=n;i++){
    const d=addDays(today(),i);
    // daglige gøremål fylder for meget som fremskrivninger, så de vises kun første gang
    const its=itemsOn(d).filter(x=>(!filter||filter(x.t))&&!(x.ghost&&often(x.t)));
    if(!its.length)continue;any=true;
    p.append(h('div',{class:'d'},h('div',{class:'dl'},WD[dt(d).getDay()].slice(0,3),h('b',null,dt(d).getDate())),
      h('div',null,its.slice(0,6).map(x=>h('button',{class:'ev',style:{'--c':taskColor(x.t),opacity:x.ghost?.6:1},onclick:()=>openTask(x.t)},h('i'),x.t.time?h('span',{class:'tm'},x.t.time):null,h('span',null,x.t.title),x.t.kind==='chore'?svg(I.rep,'rep'):null)),
        its.length>6?h('small',null,'+'+(its.length-6)+' mere'):null)));
  }
  if(!any&&hide)return null;
  if(!any)p.append(h('div',{class:'empty'},filter?'Intet planlagt for målet de næste '+n+' dage.':'Intet planlagt den næste uge.'));
  p.append(h('button',{class:'btn sm ghost',onclick:()=>go('kalender')},'Åbn kalender',svg(I.right)));
  return p;
}
function undated(){
  const ts=DB.tasks.filter(t=>t.kind==='once'&&!t.done&&!t.date);
  if(!ts.length)return null;
  return h('div',{class:'panel'},h('h2',null,'Når der er tid',h('span',{class:'n'},ts.length)),h('div',{class:'list'},ts.sort((a,b)=>b.prio-a.prio).map(t=>row(t))));
}

/* ---------- Kalender ---------- */
const CAL={mode:matchMedia('(min-width:700px)').matches?'week':'day',date:today(),H:52};
const CAL_MODES=[['day','Dag'],['week','Uge'],['month','Måned'],['year','År']];
function calBar(title,sub,move){
  CAL.move=move; // bruges også, når man stryger
  const T=today();
  return h('div',{class:'calbar'},
    h('h1',null,h('small',{class:'label'},sub),cap(title)),
    h('div',{class:'seg'},CAL_MODES.map(([k,l])=>h('button',{'aria-pressed':CAL.mode===k,onclick:()=>{CAL.mode=k;render()}},l))),
    h('button',{class:'icon','aria-label':'Forrige',onclick:()=>{CAL.date=move(-1);render()}},svg(I.left)),
    h('button',{class:'btn sm',onclick:()=>{CAL.date=T;render()}},'I dag'),
    h('button',{class:'icon','aria-label':'Næste',onclick:()=>{CAL.date=move(1);render()}},svg(I.right)));
}
/* Månedsvisning: hele måneden i et gitter. Et tryk på en dag viser dagens ting nedenunder. */
function viewMonth(){
  const T=today(),first=CAL.date.slice(0,8)+'01',start=mondayOf(first);
  const m=dt(first).getMonth(),last=addDays(addMonths(first,1),-1);
  const weeks=Math.ceil((diff(start,last)+1)/7);
  const title=dt(first).toLocaleDateString('da-DK',{month:'long',year:'numeric'});
  const bar=calBar(title,weeks+' uger · uge '+weekNo(start)+'–'+weekNo(addDays(start,(weeks-1)*7)),n=>addMonths(CAL.date,n));
  const late=todayData().late;
  // daglige gøremål ville stå i alle felter, så de vises kun på den dag, de rent faktisk skal gøres;
  // gøremål, der er bagud, står på i dag i stedet for på den dag, de skulle have været gjort
  const its=d=>itemsOn(d).filter(x=>!(x.ghost&&often(x.t))&&!(x.t.kind==='chore'&&d<T)).concat(d===T?late.map(t=>({t,date:d,late:true})):[]);
  const grid=h('div',{class:'mgrid'});
  grid.append(...['man','tir','ons','tor','fre','lør','søn'].map(w=>h('div',{class:'mhead'},w)));
  for(let i=0;i<weeks*7;i++){
    const d=addDays(start,i),xs=its(d),out=dt(d).getMonth()!==m;
    const cell=h('div',{class:'mday'+(out?' out':'')+(d===T?' today':'')+(d===CAL.date?' sel':'')+(d<T?' past':'')+(holiday(d)?' holi':''),role:'button',tabindex:0,
      title:holiday(d)||null,'aria-label':fmtDay(d)+(holiday(d)?', '+holiday(d):'')+(xs.length?', '+xs.length+' ting':''),'aria-pressed':d===CAL.date,'data-day':d,
      onclick:e=>{if(e.target.closest('.pill'))return;if(CAL.date===d&&!out){CAL.mode='day';render();return}CAL.date=d;render()},
      onkeydown:e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();CAL.date=d;render()}}},
      h('b',null,dt(d).getDate()),
      h('div',{class:'mlist'},xs.slice(0,3).map(x=>pill(x)),xs.length>3?h('small',null,'+'+(xs.length-3)+' mere'):null),
      h('i',{class:'mdots'},xs.slice(0,4).map(x=>h('u',{style:{'--c':taskColor(x.t)}}))));
    grid.append(cell);
  }
  const sel=its(CAL.date);
  const dayBox=h('div',{class:'panel mdaybox'},
    h('h2',null,cap(fmtDay(CAL.date)),h('span',{class:'n'},sel.length||'')),holiday(CAL.date)?h('small',{class:'holiname'},cap(holiday(CAL.date))):null,
    sel.length?h('div',{class:'list'},sel.map(x=>row(x.t))):h('div',{class:'empty'},CAL.date<T?'Intet den dag.':'Intet planlagt endnu.'),
    h('div',{class:'row',style:{display:'flex',gap:'.5rem',flexWrap:'wrap',marginTop:'.6rem'}},
      h('button',{class:'btn sm',onclick:()=>openAdd({when:CAL.date})},svg(I.plus),'Ny den dag'),
      h('button',{class:'btn sm ghost',onclick:()=>{CAL.mode='day';render()}},'Åbn dagen',svg(I.right))));
  return h('div',{class:'wrap fade-in'},bar,h('div',{class:'panel cal month'},grid),dayBox,
    h('p',{class:'mut',style:{fontSize:'.85rem'}},'Tryk på en dag for at se den nedenunder. Tryk igen for at åbne dagen.'));
}
/* Årsvisning: 12 små måneder. Prikker viser, hvor der er noget; et tryk åbner måneden. */
function viewYear(){
  const T=today(),y=dt(CAL.date).getFullYear();
  const bar=calBar(String(y),'År',n=>addMonths(CAL.date,12*n));
  // antal ting pr. dag (uden fremskrevne gøremål, så det viser rigtige aftaler og deadlines)
  const count=new Map();
  for(const t of DB.tasks){
    if(t.kind==='once'){if(t.date&&t.date.startsWith(y+'-'))count.set(t.date,(count.get(t.date)||0)+1)}
    else{const d=dueOf(t);if(d&&d.startsWith(y+'-')&&d>=T)count.set(d,(count.get(d)||0)+1)}
  }
  for(const g of DB.goals)if(g.deadline&&g.deadline.startsWith(y+'-'))count.set(g.deadline,(count.get(g.deadline)||0)+1);
  const months=h('div',{class:'ygrid'});
  for(let m=0;m<12;m++){
    const first=`${y}-${pad(m+1)}-01`,start=mondayOf(first),last=addDays(addMonths(first,1),-1);
    const n=[...count].filter(([d])=>d.slice(0,7)===first.slice(0,7)).reduce((a,[,v])=>a+v,0);
    const grid=h('div',{class:'ymini'},['M','T','O','T','F','L','S'].map(w=>h('i',null,w)));
    const end=addDays(mondayOf(last),6);
    for(let d=start;d<=end;d=addDays(d,1)){
      const out=d.slice(0,7)!==first.slice(0,7),c=out?0:count.get(d)||0;
      grid.append(h('button',{class:'yd'+(out?' out':'')+(d===T?' today':'')+(c?' has':'')+(c>2?' many':''),'aria-label':out?'':fmtDay(d)+(c?', '+c+' ting':''),tabindex:out?-1:0,
        onclick:e=>{e.stopPropagation();if(out)return;CAL.date=d;CAL.mode='month';render()}},out?'':dt(d).getDate()));
    }
    const isNow=T.slice(0,7)===first.slice(0,7);
    months.append(h('div',{class:'panel ymonth'+(isNow?' now':'')},
      h('button',{class:'ytitle',onclick:()=>{CAL.date=first;CAL.mode='month';render()}},cap(dt(first).toLocaleDateString('da-DK',{month:'long'})),n?h('span',{class:'n'},n):null),
      grid));
  }
  return h('div',{class:'wrap fade-in'},bar,months,h('p',{class:'mut',style:{fontSize:'.85rem'}},'Prikkerne viser dage med aftaler, opgaver eller deadlines. Tryk på en dag eller en måned for at åbne den.'));
}
function viewCal(){
  if(CAL.mode==='year')return viewYear();
  if(CAL.mode==='month')return viewMonth();
  const T=today(),days=CAL.mode==='week'?Array.from({length:7},(_,i)=>addDays(mondayOf(CAL.date),i)):[CAL.date];
  const step=CAL.mode==='week'?7:1;
  const title=CAL.mode==='week'?`Uge ${weekNo(days[0])}`:fmtDay(CAL.date);
  const sub=CAL.mode==='week'?`${fmtShort(days[0])} – ${fmtShort(days[6])} ${dt(days[6]).getFullYear()}`:[relDay(CAL.date),holiday(CAL.date)].filter(Boolean).join(' · ');
  const bar=calBar(title,sub,n=>addDays(CAL.date,n*step));

  const late=todayData().late; // kun gøremål; gamle engangsopgaver bliver på deres egen dag
  const cal=h('div',{class:'panel cal',style:{'--cols':days.length,'--h':CAL.H+'px'}});
  if(CAL.mode==='day'){
    const wk=Array.from({length:7},(_,i)=>addDays(mondayOf(CAL.date),i));
    cal.append(h('div',{class:'strip'},wk.map(d=>{const n=itemsOn(d).length+(d===T?late.length:0);
      return h('button',{class:d===T?'today':'','aria-pressed':d===CAL.date,onclick:()=>{CAL.date=d;render()}},WD[dt(d).getDay()].slice(0,3),h('b',null,dt(d).getDate()),h('i',null,Array.from({length:Math.min(4,n)},()=>h('u'))))})));
  }else cal.append(h('div',{class:'heads'},h('div'),days.map(d=>h('button',{class:(d===T?'today':'')+(holiday(d)?' holi':''),title:holiday(d)||null,onclick:()=>{CAL.mode='day';CAL.date=d;render()}},WD[dt(d).getDay()].slice(0,3),h('b',null,dt(d).getDate())))));

  const all=h('div',{class:'allday'},h('div',{class:'lab'},'hele'));
  const perDay=days.map(d=>itemsOn(d));
  days.forEach((d,i)=>{
    const cell=h('div');
    if(d===T)late.forEach(t=>cell.append(pill({t,late:true})));
    perDay[i].filter(x=>!x.t.time).forEach(x=>cell.append(pill(x)));
    all.append(cell);
  });
  cal.append(all);

  const body=h('div',{class:'body'}),hours=h('div',{class:'hours'});
  for(let i=0;i<24;i++)hours.append(h('div',null,i?pad(i)+':00':''));
  body.append(hours);
  days.forEach((d,i)=>{
    const col=h('div',{class:'col'+(d===T?' today':''),style:{height:24*CAL.H+'px'},'data-day':d});
    col.addEventListener('click',e=>{if(e.target!==col)return;const m=Math.floor(e.offsetY/CAL.H*60/30)*30;openAdd({when:d,time:hhmm(m)})});
    layoutEvents(perDay[i].filter(x=>x.t.time)).forEach(x=>col.append(eventEl(x,d)));
    if(d===T){const n=new Date(),m=n.getHours()*60+n.getMinutes();col.append(h('div',{class:'now',style:{top:m/60*CAL.H+'px'}}))}
    body.append(col);
  });
  const scroll=h('div',{class:'scroll'},body);
  cal.append(scroll);
  // bliv samme sted, når den samme dag tegnes igen, fx efter en ny opgave
  const at=CAL.mode+days[0],keep=CAL.at===at&&CAL.top!=null?CAL.top:null;CAL.at=at;
  requestAnimationFrame(()=>{const n=new Date();scroll.scrollTop=keep??Math.max(0,((days.includes(T)?n.getHours()-1.5:7))*CAL.H);CAL.top=scroll.scrollTop;scroll.addEventListener('scroll',()=>{if(scroll.isConnected&&CAL.at===at)CAL.top=scroll.scrollTop},{passive:true})});
  return h('div',{class:'wrap fade-in'},bar,cal,h('p',{class:'mut',style:{fontSize:'.85rem'}},'Tryk på et tomt tidsrum for at lægge noget ind. Træk i en opgave for at flytte den (på telefonen: hold fingeren på den først).'));
}
const cap=s=>s?s[0].toUpperCase()+s.slice(1):s;
// lille hurtigt kryds på engangsopgaver, hvis tid er gået (eller som er klaret)
function quickCheck(t){
  if(t.kind!=='once'||!(t.done||timeGone(t)))return null;
  const c=h('span',{class:'qcheck'+(t.done?' on':''),role:'button',tabindex:0,'aria-label':(t.done?'Fortryd ':'Jeg gjorde det: ')+t.title,title:t.done?'Fortryd':'Jeg gjorde det'},svg(I.check));
  const hit=e=>{e.stopPropagation();e.preventDefault();toggle(t)};
  c.addEventListener('pointerdown',e=>e.stopPropagation());
  c.addEventListener('click',hit);
  c.addEventListener('keydown',e=>{if(e.key==='Enter'||e.key===' ')hit(e)});
  return c;
}
function pill(x){
  const t=x.t,done=x.date===today()&&doneToday(t)||t.kind==='once'&&t.done;
  const gone=!done&&timeGone(t);
  return h('button',{class:'pill'+(x.late?' late':'')+(done?' done':'')+(gone?' gone':'')+(x.ghost?' ghost':''),style:{'--c':taskColor(t)},title:t.title,onclick:()=>openTask(t)},quickCheck(t),t.kind==='chore'?svg(I.rep,'rep'):null,' ',t.title);
}
function layoutEvents(xs){ // fordel overlappende opgaver i baner
  const ev=xs.map(x=>{const s=mins(x.t.time);return {...x,s,e:s+Math.max(x.t.dur||30,20)}}).sort((a,b)=>a.s-b.s);
  let group=[],end=-1;const flush=()=>{const lanes=[];group.forEach(e=>{let l=lanes.findIndex(v=>v<=e.s);if(l<0){l=lanes.length;lanes.push(0)}lanes[l]=e.e;e.lane=l});group.forEach(e=>e.lanes=lanes.length);group=[]};
  ev.forEach(e=>{if(e.s>=end)flush();group.push(e);end=Math.max(end,e.e)});flush();
  return ev;
}
function eventEl(x,day){
  const t=x.t,done=x.date===today()&&doneToday(t)||t.kind==='once'&&t.done;
  const e=h('button',{class:'ev'+(x.ghost?' ghost':'')+(done?' done':'')+(!done&&timeGone(t)?' gone':'')+(x.e-x.s<45?' short':''),style:{'--c':taskColor(t),top:x.s/60*CAL.H+'px',height:Math.max(18,(x.e-x.s)/60*CAL.H-2)+'px',left:`calc(${x.lane/x.lanes*100}% + 2px)`,right:'auto',width:`calc(${100/x.lanes}% - 4px)`}},
    quickCheck(t),h('span',{class:'tm'},t.time+(t.dur?'–'+hhmm(x.s+t.dur):'')),t.kind==='chore'?svg(I.rep,'rep'):null,' ',t.title);
  if(x.ghost){e.onclick=()=>openTask(t);return e}
  dragEvent(e,t,day);
  return e;
}
function dragEvent(e,t,day){
  let st=null,timer=0,dragging=false,moved=false;
  const begin=()=>{dragging=moved=true;e.classList.add('drag');try{e.setPointerCapture(st.id)}catch(_){}if(navigator.vibrate)navigator.vibrate(10)};
  e.addEventListener('pointerdown',p=>{
    if(p.button)return;moved=false;st={id:p.pointerId,x:p.clientX,y:p.clientY,top:e.offsetTop,touch:p.pointerType!=='mouse'};
    if(st.touch)timer=setTimeout(begin,320);
  });
  e.addEventListener('touchmove',ev=>{if(dragging)ev.preventDefault()},{passive:false});
  e.addEventListener('pointermove',p=>{
    if(!st)return;const dx=p.clientX-st.x,dy=p.clientY-st.y;
    if(!dragging){if(Math.hypot(dx,dy)>6){if(st.touch){clearTimeout(timer);st=null;return}begin()}else return}
    const m=Math.max(0,Math.min(24*60-15,Math.round((st.top+dy)/CAL.H*60/15)*15));
    e.style.top=m/60*CAL.H+'px';e.dataset.m=m;
    const cols=[...document.querySelectorAll('.cal .col')],hit=cols.find(c=>{const r=c.getBoundingClientRect();return p.clientX>=r.left&&p.clientX<r.right});
    e.dataset.day=hit?hit.dataset.day:day;
    const cur=e.closest('.col');if(hit&&cur!==hit){const r=hit.getBoundingClientRect(),c=cur.getBoundingClientRect();e.style.transform=`translateX(${r.left-c.left}px)`}else if(hit===cur)e.style.transform='';
    e.querySelector('.tm').textContent=hhmm(m)+(t.dur?'–'+hhmm(m+t.dur):'');
  });
  const end=p=>{
    clearTimeout(timer);
    if(!st)return;const was=dragging;st=null;dragging=false;e.classList.remove('drag');
    if(!was)return;
    if(p.type==='pointercancel'){render();return}
    const m=+e.dataset.m,d=e.dataset.day||day;
    if(isNaN(m)){render();return}
    commit(()=>{t.time=hhmm(m);if(t.kind==='chore'){if(d!==due(t))t.next=d;else delete t.next}else t.date=d},'Flyttet til '+relDay(d)+' kl. '+hhmm(m));
  };
  e.addEventListener('pointerup',end);e.addEventListener('pointercancel',end);
  // Åbn først på click: åbnes arket allerede på pointerup, rammer det samme tryk en knap i arket
  e.addEventListener('click',()=>{if(!moved)openTask(t)});
}

/* ---------- Mål ---------- */
function unlinked(){
  const ts=DB.tasks.filter(t=>!t.goals.length&&!(t.kind==='once'&&t.done));
  if(!ts.length||!DB.goals.length)return null;
  return h('div',{class:'panel',style:{marginTop:'1rem'}},h('h2',null,'Uden mål',h('span',{class:'n'},ts.length)),h('small',null,'Tryk på en opgave for at koble den til et mål.'),h('div',{class:'list'},ts.map(t=>row(t,{showDate:true}))));
}
function viewGoal(id){
  const g=goalById(id);if(!g)return viewGoals();
  const s=goalStats(g),open=s.once.filter(t=>!t.done).sort((a,b)=>(a.date||'9')<(b.date||'9')?-1:1),closed=s.once.filter(t=>t.done);
  let tempo='';
  if(g.deadline&&s.once.length&&!s.life&&!s.rating&&!g.won){const tot=diff(g.created,g.deadline),gone=diff(g.created,today());if(tot>0&&gone>=0){const exp=Math.min(1,gone/tot)*100,real=s.done/s.once.length*100;tempo=real>=exp+10?'Foran tidsplanen':real<=exp-10?'Bagud i forhold til deadline':'På sporet'}}
  const q=h('input',{placeholder:'Ny opgave til målet','aria-label':'Ny opgave til målet'});
  const addQ=()=>{if(!q.value.trim())return;quickAdd(q.value,{goals:[g.id]});q.value=''};
  q.addEventListener('keydown',e=>{if(e.key==='Enter'){e.preventDefault();addQ()}});
  return h('div',{class:'wrap fade-in',style:{'--c':g.color}},
    h('button',{class:'back',onclick:()=>go('maal')},svg(I.left),'Alle mål'),
    parentOf(g)?h('button',{class:'back upgoal',onclick:()=>go('maal/'+parentOf(g).id)},svg(I.goal),'Del af '+parentOf(g).name):null,
    h('div',{class:'hud'},s.life||g.felt&&!g.won&&!s.ts.length&&!subGoals(g).length?null:ring(s.pct,g.color,s.rating&&Rate.now==null&&!g.won?'–':'',80,5,true),
      h('div',{class:'t'},h('div',{class:'label',style:{color:g.color}},g.deadline?'Deadline '+fmtShort(g.deadline)+(s.left>=0&&!g.won?' · '+s.left+' dage':''):g.felt?'Det vil jeg i '+g.felt:s.life?'Livsstil':'Mål'),h('h1',null,g.name),g.desc?h('div',{class:'sub'},g.desc):null,s.life&&lifeWeek(g).any?h('div',{class:'livuge'},lifeDots(g),h('span',null,'Gjort '+lifeText(g))):null,tempo?h('div',{class:'sub',style:{color:g.color}},tempo):null,
        h('div',{class:'row',style:{marginTop:'.7rem'}},wonButton(g),getKey()&&!g.won?h('button',{class:'btn sm',onclick:()=>planGoal(g)},'Lad Jarvis lave en plan'):null)),
      h('button',{class:'icon','aria-label':'Redigér mål',onclick:()=>openGoal(g)},svg(I.edit))),
    subBoard(g),
    h('div',{class:'grid2'},
      h('div',{class:'stack'},ratingPanel(g),h('div',{class:'panel corner'},
        h('div',{class:'quick'},q,h('button',{class:'btn main',onclick:addQ},'Tilføj')),
        section('Opgaver',open.length,open.length?h('div',{class:'list'},open.map(t=>row(t,{showDate:true}))):h('div',{class:'empty'},'Ingen åbne opgaver.')),
        closed.length?h('details',{class:'sec'},h('summary',{class:'label',style:{cursor:'pointer',padding:'.4rem 0'}},'Klaret · '+closed.length),h('div',{class:'list'},closed.map(t=>row(t)))):null)),
      h('div',{class:'stack'},
        g.felt&&!s.chores.length?null:h('div',{class:'panel'},section('Gøremål',s.chores.length,s.chores.length?h('div',{class:'list'},s.chores.map(t=>row(t,{showDate:true}))):h('div',{class:'empty'},'Gøremål, der holder målet ved lige.'))),
        goalPhotos(g),
        goalWishes(g),
        (l=>l&&h('div',{class:'panel'},l))(tieList('g:'+g.id)),
        agenda(t=>t.goals.includes(g.id),14,'Plan · næste 14 dage'))));
}
/* ---------- Skal købes (gemt som 'wishes') ---------- */
const WISHC='#ff6b8b';
const wishColor=w=>{const g=w.goals.map(goalById).find(Boolean);return g?g.color:WISHC};
function wishRow(w){
  const c=wishColor(w);
  const meta=[];
  if(w.price||w.est)meta.push(h('span',{class:'mono'},w.price?kr(w.price):caKr(w.est)));
  if(w.url)meta.push(h('a',{href:w.url,target:'_blank',rel:'noopener noreferrer',onclick:e=>e.stopPropagation(),class:'rep'},svg(I.link),new URL(w.url).hostname.replace(/^www\./,'')));
  if(w.got)meta.push(h('span',null,'købt '+relDay(w.gotAt.slice(0,10)||today())));
  meta.push(...w.goals.map(goalById).filter(Boolean).map(g=>h('span',{class:'chip',style:{'--c':g.color}},h('i'),g.name)));
  return h('div',{class:'item'+(w.got?' done':''),style:{'--c':w.goals.some(goalById)?c:NOGOAL}},
    tapZone(h('button',{class:'check wish'+(w.got?' on':''),style:{'--c':c},'aria-label':(w.got?'Fortryd ':'Købt: ')+w.title},svg(I.check)),el=>{
      const was=w.got,snap=JSON.stringify(DB);
      w.got=!was;w.gotAt=w.got?nowStamp():'';
      const ok=saveDB();syncSoon();toast(!ok?'Kunne ikke gemme. Lageret er fuldt eller slået fra.':was?'Åbnet igen':'Købt',ok?snap:null);
      if(was)uncheckFx(el);else{checkFx(el,c);chime(SND.done)}
      if(!was||settleT)settle();else render();
    }),
    h('button',{class:'body',onclick:()=>openWish(w)},h('div',{class:'title'},w.prio?'★ ':'',w.title),meta.length?h('div',{class:'meta'},meta):null));
}
function viewWishes(){
  const open=DB.wishes.filter(w=>!w.got).sort((a,b)=>b.prio-a.prio||(a.created<b.created?1:-1)),got=DB.wishes.filter(w=>w.got);
  const sum=open.reduce((a,w)=>a+(w.price||w.est||0),0),rough=open.some(w=>!w.price&&w.est);priceSoon();
  const q=h('input',{placeholder:'Hvad skal købes?','aria-label':'Ny ting at købe'});
  const add=()=>{const lines=q.value.split('\n').map(s=>s.trim()).filter(Boolean);if(!lines.length)return;
    commit(()=>lines.forEach(l=>{const w=normWish({...parseWish(l,DB.goals),id:uid(),created:today()});if(w)DB.wishes.push(w)}),'Sat på købelisten');q.value=''};
  q.addEventListener('keydown',e=>{if(e.key==='Enter'){e.preventDefault();add()}});
  const groups=[...DB.goals.map(g=>[g,open.filter(w=>w.goals[0]===g.id)]),[null,open.filter(w=>!w.goals.length||!goalById(w.goals[0]))]].filter(([,ws])=>ws.length);
  return h('div',{class:'wrap fade-in'},
    h('div',{class:'hud'},h('div',{class:'t'},h('div',{class:'label',style:{color:WISHC}},'Skal købes'),h('h1',null,'Ting du skal købe'),
      h('div',{class:'sub'},open.length?`${open.length} ting`+(sum?' · i alt '+(rough?'ca. ':'')+kr(sum):''):'Listen er tom.'))),
    h('div',{class:'grid2'},
      h('div',{class:'panel corner'},
        h('div',{class:'quick'},q,h('button',{class:'btn main',onclick:add},'Tilføj')),
        groups.length?groups.map(([g,ws])=>section(g?g.name:(groups.length>1?'Andet':'Liste'),ws.length,h('div',{class:'list'},ws.map(wishRow)))):h('div',{class:'empty'},'Skriv noget, du gerne vil købe, ovenfor. Pris og link er valgfrit.'),
        got.length?h('details',{class:'sec'},h('summary',{class:'label',style:{cursor:'pointer',padding:'.4rem 0'}},'Købt · '+got.length),h('div',{class:'list'},got.map(wishRow))):null),
      h('div',{class:'stack'},skyCard(),h('div',{class:'panel'},h('h2',null,'Sådan bruges listen'),
        h('p',{class:'mut',style:{margin:0,fontSize:'.92rem'}},'Alt det, du skal have købt, fra mælk til nye løbesko. Skriv en pris som "900 kr" og sæt evt. et link ind. Sæt flueben, når det er købt. Med # kobler du til et mål, fx "#form". I plus-knappen kan du også bare skrive "Køb mælk".')))));
}
function goalWishes(g){
  const ws=DB.wishes.filter(w=>w.goals.includes(g.id)&&!w.got);
  return h('div',{class:'panel'},section('Skal købes',ws.length,ws.length?h('div',{class:'list'},ws.map(wishRow)):h('div',{class:'empty'},'Ting at købe, der hører til målet.')),
    h('button',{class:'btn sm ghost',onclick:()=>openAdd({kind:'wish',goals:[g.id]})},svg(I.plus),'Tilføj til købelisten'));
}
function openWish(w){
  const dlg=$('#sheet'),st={goals:[...w.goals],prio:w.prio};
  const title=h('input',{class:'big',value:w.title,required:true,'aria-label':'Ting at købe'});
  const price=h('input',{type:'number',min:0,value:w.price||'',placeholder:w.est?caKr(w.est):'Pris i kr.'}),link=h('input',{type:'url',value:w.url,placeholder:'https://'});
  const note=h('textarea',{rows:3,value:w.note,placeholder:'Note, fx størrelse eller farve'});
  const goalsBox=h('div',{class:'chips'}),prioBtn=h('button',{type:'button',class:'chip',style:{'--c':'#ffb547'}});
  const drawP=()=>{prioBtn.setAttribute('aria-pressed',!!st.prio);prioBtn.textContent=st.prio?'★ Vigtig':'☆ Markér som vigtig'};prioBtn.onclick=()=>{st.prio=st.prio?0:1;drawP()};
  const drawGoals=()=>goalsBox.replaceChildren(...pickGoals(st.goals).map(g=>h('button',{type:'button',class:'chip',style:{'--c':g.color},'aria-pressed':st.goals.includes(g.id),onclick:()=>{st.goals=st.goals.includes(g.id)?st.goals.filter(x=>x!==g.id):[...st.goals,g.id];drawGoals()}},h('i'),g.name)));
  const vals=()=>({...w,title:title.value,price:+price.value||0,est:title.value.trim()===w.title?w.est:undefined,url:link.value,note:note.value,goals:st.goals,loose:w.loose||!!w.goals.length,prio:st.prio}); // loose gemmes kun, når der ikke er et mål tilbage
 
  const save=(fn,msg)=>commit(()=>{const i=DB.wishes.findIndex(x=>x.id===w.id);const n=normWish(vals());if(i>=0&&n)DB.wishes[i]=n;fn&&fn(n)},msg);
  const form=h('form',{method:'dialog'},
    h('header',null,h('h3',{style:{color:WISHC}},'Skal købes'),h('button',{type:'button',class:'icon','aria-label':'Luk',onclick:()=>dlg.close()},svg(I.x))),
    title,
    h('div',{class:'dtrow'},h('label',{class:'field'},h('span',{class:'label'},'Pris'),price),h('label',{class:'field',style:{gridColumn:'span 2'}},h('span',{class:'label'},'Link'),link)),
    shopBox(w,a=>commit(()=>{const x=DB.wishes.find(x=>x.id===w.id);if(x){x.ai=a;w.ai=a}},'Fundet '+a.offers.length+' tilbud')),
    h('div',{class:'field'},h('span',{class:'label'},'Er det ikke et køb?'),h('div',{class:'row'},[['task','Gør til opgave'],['goal','Gør til mål'],['about','Om mig']].map(([k,l])=>h('button',{type:'button',class:'btn sm',onclick:()=>{dlg.close();commit(()=>wishTo(w.id,k,title.value),k==='goal'?'Lavet om til et mål':k==='about'?'Det husker jeg om dig':'Lavet om til en opgave')}},l)))),
    h('div',{class:'chips'},prioBtn),
    DB.goals.length?h('div',{class:'field'},h('span',{class:'label'},'Mål'),goalsBox):null,
    h('label',{class:'field'},h('span',{class:'label'},'Note'),note),
    h('div',{class:'field'},h('span',{class:'label'},'Planlæg købet'),h('div',{class:'row'},
      h('button',{type:'button',class:'btn sm',onclick:()=>{dlg.close();save(n=>{const t=normTask({id:uid(),title:'Køb '+n.title[0].toLowerCase()+n.title.slice(1),kind:'once',goals:n.goals,note:[n.url,n.note].filter(Boolean).join('\n'),created:today()});DB.tasks.push(t)},'Købe-opgave oprettet')}},'Lav en købe-opgave'),
      )),
    h('div',{class:'acts'},
      h('button',{type:'button',class:'btn danger grow',onclick:()=>{dlg.close();commit(()=>DB.wishes=DB.wishes.filter(x=>x.id!==w.id),'Fjernet fra købelisten')}},'Slet'),
      h('button',{type:'button',class:'btn',onclick:()=>{dlg.close();save(n=>{n.got=!w.got;n.gotAt=n.got?nowStamp():'';DB.wishes[DB.wishes.findIndex(x=>x.id===n.id)]=n},w.got?'Åbnet igen':'Købt')}},w.got?'Åbn igen':'Købt'),
      h('button',{class:'btn main'},'Gem')));
  form.addEventListener('submit',e=>{e.preventDefault();if(!title.value.trim())return;dlg.close();save(null,'Gemt')});
  dlg.replaceChildren(form);drawP();drawGoals();
  if(!dlg.open)dlg.showModal();
}

/* Den ene vej ind for alt, man skriver. Hver linje bliver til sin egen ting, og Jarvis afgør hvad.
   o: {kind,goals,when,time} er det, stedet i appen allerede siger, fx et tryk i kalenderen. Giver en kort kvittering, eller '' når intet blev lagt ind. */
function quickAdd(text,o={}){
  const lines=String(text).split(/\n+/).map(s=>s.trim()).filter(Boolean),had=DB.goals.length;
  if(!lines.length)return '';
  const before=JSON.stringify(DB),made=lines.flatMap(l=>!o.kind&&!o.when&&guessKind(l,o)==='task'?eachDay(l):[l]).map(l=>addAuto(l,o)).filter(Boolean);
  if(!made.length){toast(lines.some(l=>guessKind(l,o)==='about')?'Det ved jeg allerede.':'Det har du allerede.');return ''}
  const [m]=made,x=onShelf(m.kind).find(x=>x.id===m.id),d=m.kind==='task'&&due(x);
  const msg=made.length>1?made.length+' ting tilføjet':m.kind==='about'?'Det husker jeg om dig':m.kind==='goal'?'Nyt mål · '+x.name+(n=>n?' · '+n+' ting lagt under':'')([...DB.tasks,...DB.wishes].filter(t=>t.goals.includes(x.id)).length):m.kind==='wish'?'Sat på købelisten':'Tilføjet · '+(d?relDay(d):'når der er tid');
  const ok=saveDB();render();syncSoon();toast(ok?msg:'Kunne ikke gemme. Lageret er fuldt eller slået fra.',ok?before:null);
  if(DB.goals.length>had)loadRating();
  think(made).then(()=>{relateSoon();priceSoon()});
  return msg;
}
/* Ark: tilføj. Kun ét felt og én knap. Alt andet finder Jarvis ud af, og det kan rettes på tingen bagefter. */
function openAdd(o={},after){ // after får det nye mål, når arket er åbnet for at lave et
  const dlg=$('#sheet').open?$('#sheet2'):$('#sheet'),g=o.goals&&goalById(o.goals[0]);
  const text=h('textarea',{class:'big',rows:2,required:true,placeholder:o.parent?'Hvad hjælper dig derhen?':o.board?'Hvad vil du i '+boardYear()+'?':o.kind==='goal'?'Hvad vil du nå?':o.kind==='wish'?'Hvad skal købes?':o.kind==='about'?'Fortæl noget om dig':'Skriv hvad som helst','aria-label':'Tilføj',enterkeyhint:'done'});
  const said=h('div',{class:'qasaid',role:'status'}); // på pladen bliver arket åbent, så man kan skrive den ene ting efter den anden
  const form=h('form',{method:'dialog'},
    h('header',null,h('h3',null,o.parent?goalById(o.parent).name:o.when?cap(relDay(o.when))+(o.time?' kl. '+o.time:''):g?g.name:'Tilføj'),h('button',{type:'button',class:'icon','aria-label':'Luk',onclick:()=>dlg.close()},svg(I.x))),
    text,said,h('div',{class:'acts'},h('button',{class:'btn main'},'Tilføj')));
  text.addEventListener('keydown',e=>{if(e.key==='Enter'&&!e.shiftKey&&!e.isComposing){e.preventDefault();form.requestSubmit()}});
  form.addEventListener('submit',e=>{
    e.preventDefault();if(!text.value.trim())return;
    if(o.many){const v=text.value.trim(),ok=quickAdd(v,o);if(ok){text.value='';buzz(8)}said.replaceChildren(...(ok?[svg(I.check),v.includes('\n')?ok:v+(p=>p&&o.board?' · lagt under '+p.name:'')(parentOf(DB.goals[DB.goals.length-1]))]:['Den har du allerede.']));text.focus();return}
    dlg.close();
    const n=DB.goals.length;if(quickAdd(text.value,o)&&after&&DB.goals.length>n)after(DB.goals[n]);
  });
  dlg.replaceChildren(form);if(!dlg.open)dlg.showModal();text.focus();
}
function fromParsed(p,extra={}){
  const base={id:uid(),title:p.title,goals:p.goals,time:p.time,dur:p.dur,created:today()};
  return normTask(p.chore?{...base,kind:'chore',...p.chore,start:p.date||today(),...extra}:{...base,kind:'once',date:p.date,...extra});
}

/* ---------- Ark: opgave ---------- */
function openTask(t){
  const dlg=$('#sheet');
  const st={every:1,unit:'w',anchor:'done',...t,goals:[...t.goals],date:t.kind==='chore'?dueOf(t):t.date};
  const touched=new Set();let dtBox,timeRow,goalField,weightField;
  const head3=h('h3',null,t.kind==='chore'?'Gøremål':'Opgave');
  const title=h('input',{class:'big',value:st.title,required:true,'aria-label':'Titel'});
  const kindSeg=h('div',{class:'seg kinds'}),weightSeg=h('div',{class:'seg'});
  const drawWeight=()=>weightSeg.replaceChildren(...[1,2,3].map(n=>h('button',{type:'button','aria-pressed':(st.weight||taskWeight(st))===n,onclick:()=>{st.weight=n;st.prio=n===3?st.prio:0;touched.add('weight');drawWeight()}},WEIGHTS[n])));
  const every=h('input',{type:'number',min:1,max:365,value:st.times||st.every,style:{width:'5rem',flex:'none'},'aria-label':'Interval'});
  const unit=h('select',{'aria-label':'Enhed'},[...Object.entries(UNIT).map(([k,v])=>h('option',{value:k,selected:!st.times&&st.unit===k},v[1])),h('option',{value:'x',selected:!!st.times},'gange om ugen')]);
  const anchorSeg=h('div',{class:'seg'});
  const plural=()=>[...unit.options].forEach(o=>{const x=o.value==='x';o.textContent=x?(+every.value===1?'gang':'gange')+' om ugen':UNIT[o.value][+every.value===1?0:1]});
  const hver=h('span',{style:{flex:'none'}},'Hver'),how=()=>{const x=unit.value==='x';hver.hidden=anchorSeg.hidden=x;every.max=x?7:365;if(+every.value>+every.max)every.value=every.max;plural()};
  every.addEventListener('input',plural);unit.addEventListener('change',how);
  const date=dateField({value:st.date||'',onChange:()=>{touched.add('date');drawFix()},canClear:()=>st.kind!=='chore'}),time=timeField({value:st.time||'',onChange:()=>drawFix()});
  const dur=h('select',{'aria-label':'Varighed'},[0,15,30,45,60,90,120,180].map(m=>h('option',{value:m,selected:+st.dur===m},m?m<60?m+' min':m/60+' t':'Varighed')));
  if(st.dur&&![0,15,30,45,60,90,120,180].includes(+st.dur))dur.append(h('option',{value:st.dur,selected:true},st.dur+' min'));
  const goalsBox=h('div',{class:'chips'});
  const note=h('textarea',{rows:3,value:st.note||'',placeholder:'Note'});
  const choreBox=h('div',{class:'field'},h('span',{class:'label'},'Gentages'),h('div',{class:'row'},hver,every,unit),anchorSeg);
  const dateLab=h('span',{class:'label'}),fixSeg=h('div',{class:'seg'});
  const drawFix=()=>{ // må Jarvis rykke den, hvis den ikke bliver nået?
    fixSeg.hidden=st.kind!=='once'||!date.value;
    const on=staysPut({fixed:st.fixed,time:time.value,title:title.value});
    fixSeg.replaceChildren(...[[false,'Må rykkes'],[true,'Hører til dagen']].map(([v,l])=>h('button',{type:'button','aria-pressed':on===v,onclick:()=>{st.fixed=v;drawFix()}},l)));
  };
  const drawKind=()=>{
    kindSeg.replaceChildren(...[['once','Opgave'],['chore','Gøremål'],...(t.kind==='once'?[['goal','Mål'],['wish','Køb'],['about','Om mig']]:[])].map(([k,l])=>h('button',{type:'button','aria-pressed':st.kind===k,onclick:()=>{
      if(t.picked===t.date&&!touched.has('date'))date.value=k==='goal'?'':t.date; // Jarvis' eget forslag er ikke en deadline
      st.kind=k;drawKind()}},k==='chore'?svg(I.rep,'rep'):k==='wish'?svg(I.cart,'rep'):k==='about'?svg(I.person,'rep'):k==='goal'?svg(I.goal,'rep'):null,' ',l)));
    anchorSeg.replaceChildren(...[['done','Regn fra sidst gjort'],['fixed','Fast rytme']].map(([k,l])=>h('button',{type:'button','aria-pressed':st.anchor===k,onclick:()=>{st.anchor=k;drawKind()}},l)));
    const aim=st.kind==='goal',me=st.kind==='about';timeRow.hidden=goalField.hidden=aim||me;note.hidden=me;weightField.hidden=aim||me||st.kind==='wish';
    date.redraw();choreBox.hidden=st.kind!=='chore';dtBox.hidden=me||st.kind==='wish';dateLab.textContent=st.kind==='chore'?'Næste gang':aim?'Deadline (valgfri)':'Dato';drawFix();
  };
  const drawGoals=()=>goalsBox.replaceChildren(...pickGoals(st.goals).map(g=>h('button',{type:'button',class:'chip',style:{'--c':g.color},'aria-pressed':st.goals.includes(g.id),onclick:()=>{st.goals=st.goals.includes(g.id)?st.goals.filter(x=>x!==g.id):[...st.goals,g.id];drawGoals()}},h('i'),g.name)),
    h('button',{type:'button',class:'chip','aria-pressed':'false',style:{opacity:.9},onclick:()=>openAdd({kind:'goal'},g=>{st.goals.push(g.id);drawGoals()})},'+ Nyt mål'));

  const extras=[];
  if(t.kind==='chore'){
    if(t.times){ // en dag, man glemte at krydse af, kan rettes her
      const box=h('div',{class:'ugedage ret'}),T=today(),drawDays=()=>box.replaceChildren(...weekDays().map(d=>{const on=st.log.some(x=>x.slice(0,10)===d);
        return h('button',{type:'button',class:on?'on':'',disabled:d>T,'aria-pressed':String(on),'aria-label':cap(fmtDay(d)),onclick:()=>{st.log=on?st.log.filter(x=>x.slice(0,10)!==d):[...st.log,d===T?nowStamp():d].sort();touched.add('log');drawDays()}},WD[dt(d).getDay()][0].toUpperCase())}));
      drawDays();extras.push(h('div',{class:'field'},h('span',{class:'label'},'Gjort i denne uge'),box));
    }
    const l=learned(t),ht=habitTime(t);
    if(l)extras.push(h('div',{class:'hint'},h('span',null,`Du gør det i praksis ca. hver ${l.days}. dag. Skal intervallet være ${everyText(l)}?`),h('button',{type:'button',class:'btn sm',onclick:()=>{every.value=l.every;unit.value=l.unit;how()}},'Brug det')));
    if(ht)extras.push(h('div',{class:'hint'},h('span',null,`Du plejer at gøre det ${ht}.`)));
    if(t.log.length)extras.push(h('div',{class:'field'},h('span',{class:'label'},'Historik · '+sinceText(t)),h('div',{class:'hist'},t.log.slice(-12).reverse().map(x=>h('span',null,fmtShort(x.slice(0,10)))))));
  }
  const form=h('form',{method:'dialog'},
    h('header',null,head3,h('button',{type:'button',class:'icon','aria-label':'Luk',onclick:()=>dlg.close()},svg(I.x))),
    title,kindSeg,choreBox,
    dtBox=h('div',{class:'field'},dateLab,date.el,timeRow=h('div',{class:'dtrow'},h('div',{class:'field'},h('span',{class:'label'},'Tid'),time.el),h('label',{class:'field'},h('span',{class:'label'},'Længde'),dur)),fixSeg),
    goalField=h('div',{class:'field'},h('span',{class:'label'},'Mål'),goalsBox),
    weightField=h('div',{class:'field'},h('span',{class:'label'},'Betydning'),weightSeg),
    extras,
    placeRow(t),
    due(t)&&!(t.kind==='once'&&t.done)?calButtons(t):null,
    h('details',{open:!!st.note},h('summary',{class:'label',style:{cursor:'pointer'}},'Note'),note),
    h('div',{class:'acts'},
      h('button',{type:'button',class:'btn danger grow',onclick:()=>{dlg.close();commit(()=>DB.tasks=DB.tasks.filter(x=>x.id!==t.id),'Slettet')}},'Slet'),
      h('button',{type:'button',class:'btn',onclick:()=>{dlg.close();toggle(t)}},(t.kind==='chore'?doneToday(t):t.done)?'Åbn igen':t.kind==='chore'?'Gjort nu':'Klaret'),
      h('button',{class:'btn main'},'Gem')));
  form.addEventListener('submit',e=>{
    e.preventDefault();
    const vals={kind:st.kind,goals:st.goals,loose:t.loose||!!t.goals.length,date:date.value,time:time.value,dur:+dur.value,...(unit.value!=='x'?{every:+every.value,unit:unit.value,times:0}:+every.value>=7?{every:1,unit:'d',times:0}:{every:1,unit:'w',times:+every.value}),anchor:st.anchor,note:note.value,fixed:st.fixed};
    if(!title.value.trim())return;
    dlg.close();
    if(st.kind==='about'){
      commit(()=>{remember(DB,title.value);DB.tasks=DB.tasks.filter(x=>x.id!==t.id)},'Det husker jeg om dig');relateSoon();
      return;
    }
    if(st.kind==='wish'){
      commit(()=>taskToWish(DB,t.id,{title:title.value,note:note.value,goals:st.goals}),'Sat på købelisten');
      return;
    }
    if(st.kind==='goal'){
      commit(()=>{Object.assign(DB.tasks.find(x=>x.id===t.id)||{},{title:title.value,note:note.value,date:date.value,picked:''});taskToGoal(DB,t.id)},'Lavet om til et mål');
      return;
    }
    commit(()=>{
      const i=DB.tasks.findIndex(x=>x.id===t.id);
      const o={...t,...vals,title:title.value,...(touched.has('weight')?{weight:st.weight,prio:st.prio}:{})};
      if(o.kind==='chore'){
        if(t.kind!=='chore'){o.start=vals.date||today();o.log=t.done?[t.doneAt||nowStamp()]:[]}
        else if(vals.date&&vals.date!==dueOf(t)){if(!lastDone(t))o.start=vals.date;else o.next=vals.date}
      }
      if(o.kind==='chore'&&touched.has('log'))o.log=st.log;
      if(touched.has('date')||vals.fixed!==t.fixed)delete o.picked; // nu er dagen valgt af en selv
      const n=normTask(o);
      if(n)DB.tasks[i]=n;
    },'Gemt');
  });
  dlg.replaceChildren(form);drawKind();drawGoals();drawWeight();how();
  if(!dlg.open)dlg.showModal();
}

/* ---------- Ark: mål ---------- */
function openGoal(g){
  const dlg=$('#sheet'),was=parentOf(g);let color=g.color,up=was?was.id:'';
  const name=h('input',{class:'big',value:g.name,placeholder:'Hvad vil du nå?',required:true,'aria-label':'Navn'});
  const desc=h('textarea',{rows:3,value:g.desc,placeholder:'Hvorfor er målet vigtigt, og hvordan ser det ud, når det er nået?'});
  const dl=dateField({value:g.deadline,label:'Deadline',none:'Ingen deadline'}),rate=ratingField(g,name);
  const sw=h('div',{class:'chips'});
  const drawSw=()=>sw.replaceChildren(...COLORS.map(c=>h('button',{type:'button',class:'chip',style:{'--c':c,width:'2.2rem',height:'2.2rem',justifyContent:'center',padding:0},'aria-pressed':c===color,'aria-label':'Farve '+c,onclick:()=>{color=c;drawSw()}},h('i'))));
  const ups=DB.goals.filter(x=>x!==g&&(x===was||!x.archived&&!x.won&&!x.felt)&&!goalsAbove(x).includes(g)),upBox=h('div',{class:'chips'});let felt=g.felt||0,life=isLife(g),own=typeof g.life==='boolean';
  const kindHint=h('small'),kind=h('div',{class:'seg'}),drawKind=()=>(kind.replaceChildren(...[[0,'Mål'],[0,'Livsstil',true],[g.felt||boardYear(),'I '+(g.felt||boardYear())]].map(([v,l,liv=false])=>h('button',{type:'button','aria-pressed':String(felt===v&&life===liv),onclick:()=>{felt=v;life=liv;own=true;drawKind()}},l))),
    kindHint.textContent=felt?'Noget, du bare vil nå i løbet af året, og som krydses af.':life?'Noget, du bliver ved med. Det har ingen procent og bliver aldrig færdigt.':'Kan nås, og viser fremdrift i procent.');
  const drawUp=()=>upBox.replaceChildren(...ups.map(x=>h('button',{type:'button',class:'chip',style:{'--c':x.color},'aria-pressed':String(x.id===up),onclick:()=>{up=up===x.id?'':x.id;drawUp()}},h('i'),x.name)));
  const form=h('form',{method:'dialog'},
    h('header',null,h('h3',null,'Redigér mål'),h('button',{type:'button',class:'icon','aria-label':'Luk',onclick:()=>dlg.close()},svg(I.x))),
    name,h('div',{class:'field'},h('span',{class:'label'},'Slags'),kind,kindHint),h('label',{class:'field'},h('span',{class:'label'},'Beskrivelse'),desc),
    h('div',{class:'field'},h('span',{class:'label'},'Deadline (valgfri)'),dl.el),rate.el,
    ups.length?h('div',{class:'field'},h('span',{class:'label'},'Del af et større mål (valgfri)'),upBox):null,
    h('div',{class:'field'},h('span',{class:'label'},'Farve'),sw),
    h('div',{class:'acts'},
      h('button',{type:'button',class:'btn danger grow',onclick:()=>{dlg.close();commit(()=>{DB.goals=DB.goals.filter(x=>x.id!==g.id);DB.goals.forEach(x=>{if(x.parent===g.id)delete x.parent});DB.tasks.forEach(t=>t.goals=t.goals.filter(x=>x!==g.id));DB.wishes.forEach(w=>w.goals=w.goals.filter(x=>x!==g.id))},'Målet er slettet. Opgaverne er beholdt.');go('maal')}},'Slet mål'),
      !goalStats(g).ts.length&&!DB.wishes.some(w=>w.goals.includes(g.id))?h('button',{type:'button',class:'btn',onclick:()=>{dlg.close();commit(()=>goalToTask(DB,g.id,g.deadline?'':thinkDay(g.name,parseText(g.name))),'Lavet om til en opgave');go('maal')}},'Gør til opgave'):null,
      h('button',{class:'btn main'},'Gem')));
  form.addEventListener('submit',e=>{
    e.preventDefault();if(!name.value.trim())return;dlg.close();
    commit(()=>{
      const o=normGoal({...g,name:name.value,desc:desc.value,deadline:dl.value,color,rating:rate.value(),parent:up,felt,life:own&&!felt?life:undefined,top:!up&&(!!was||g.top)});
      DB.goals[DB.goals.findIndex(x=>x.id===g.id)]=o;
    },'Gemt');loadRating();
  });
  dlg.replaceChildren(form);drawSw();drawUp();drawKind();
  if(!dlg.open)dlg.showModal();name.focus();
}

/* ---------- Indstillinger ---------- */
function viewSettings(){
  const name=h('input',{value:DB.settings.name||'',placeholder:'Dit navn'});
  name.addEventListener('change',()=>commit(()=>DB.settings.name=name.value.trim(),'Gemt'));
  const file=h('input',{type:'file',accept:'application/json,.json',hidden:true});
  file.addEventListener('change',async()=>{
    const f=file.files[0];if(!f)return;
    try{const raw=JSON.parse(await f.text());if(!raw||!Array.isArray(raw.tasks))throw 0;
      commit(()=>{DB.goals=(raw.goals||[]).map(normGoal).filter(Boolean);DB.tasks=raw.tasks.map(normTask).filter(Boolean);DB.wishes=(raw.wishes||[]).map(normWish).filter(Boolean);DB.settings=normSettings({...DB.settings,...(raw.settings||{})})},'Backup indlæst')}
    catch(e){toast('Filen kunne ikke læses som en Jarvis-backup.')}
    file.value='';
  });
  const exportJSON=()=>{const b=new Blob([JSON.stringify(DB,null,1)],{type:'application/json'});const a=h('a',{href:URL.createObjectURL(b),download:'jarvis-backup-'+today()+'.json'});document.body.append(a);a.click();a.remove()};
  const hasStund=(()=>{try{return (JSON.parse(localStorage.getItem('tasks'))||[]).length}catch(e){return 0}})();
  const base=location.origin+location.pathname;
  const til=v=>v?'Til':'Fra',valgt=(list,k)=>list.find(x=>x[0]===k)[1];
  return h('div',{class:'wrap fade-in settings'},
    h('div',{class:'hud'},h('div',{class:'t'},h('div',{class:'label'},'System'),h('h1',null,'Indstillinger'))),
    h('div',{class:'setgrps'},
      appsGroup(),
      setGroup('Udseende og lyd',
        setFold('tema','Udseende',()=>valgt(TEMAER,temaPick())+' · '+valgt(FARVER,farvePick()),temaPanel()),
        setFold('lyd','Når du krydser af',()=>soundOn()?'Lyd til':'Lyd fra',soundPanel())),
      setGroup('Jarvis',
        setFold('dig','Dig',()=>DB.settings.name||'',h('div',{class:'panel'},h('h2',null,'Dig'),h('label',{class:'field'},h('span',{class:'label'},'Navn'),name))),
        setFold('maa','Det må Jarvis gøre selv',()=>MAY.filter(([k])=>may(k)).length+' af '+MAY.length,mayPanel()),
        setFold('besked','Beskeder',()=>til(pushOn()),pushPanel()),
        setFold('ai','AI',()=>getKey()?'Nøgle sat ind':'Mangler nøgle',h('div',{class:'panel'},h('h2',null,'AI'),
        h('small',null,'Claude Haiku forstår det, du siger til Jarvis, og finder det bedste køb på nettet. Det kræver din egen API-nøgle fra console.anthropic.com. Er du logget ind, ligger nøglen krypteret på din egen server og virker på alle dine enheder, og det, der sendes til Claude, går gennem den uden at blive gemt. Ellers ligger den kun på denne enhed. Den kommer ikke med i backup. Når du tilføjer noget, sendes teksten til Anthropic sammen med navnene på dine mål og det, Jarvis ved om dig, så Claude kan vurdere, hvad det er, og hvor meget det betyder. Navnene på ting på købelisten og ønsker uden pris sendes også, så Claude kan skønne, hvad de koster. For at finde ud af, hvad der hænger sammen, sendes også dine åbne opgaver og købelisten. De åbne opgaver, du har i forvejen, vurderes på samme måde. Det kan slås fra under “Det må Jarvis gøre selv”. Når du taler med Jarvis, sendes det, du siger, til Anthropic sammen med navnene på dine mål, åbne opgaver og købeliste og det, der står under “Om dig”. Noter sendes ikke. Billeder sendes kun, når du trykker “Send” eller “Få feedback”. Tale koster under 1 øre pr. gang. Søgning efter køb koster mere.'),
        keyPanel())),
        setFold('samtale','Talt samtale',()=>earKey()?'Nøgle sat ind':'',earPanel())),
      setGroup('Forbindelser',
        setFold('sync','Synkronisering',()=>!syncReady()?'':!session()?'Ikke logget ind':Sync.choose?'Vælg':Sync.error?'Fejl':'Logget ind',syncPanel(),!!Sync.choose),
        setFold('apps','Mine apps',()=>myApps().length?myApps().length+' forbundet':'Ikke forbundet',appsPanel()),
        setFold('onsker','Ønskeskyen',()=>DB.settings.sky?'Forbundet':'Ikke forbundet',skyPanel()),
        setFold('gmail','Gmail',()=>gmailState().on?'Forbundet':'',gmailPanel()),
        setFold('kalender','Andre kalendere',null,h('div',{class:'panel'},h('h2',null,'Andre kalendere'),h('small',null,'Gem alt det kommende som en kalenderfil, du kan åbne i Apple Kalender, Google Kalender eller Outlook. Ting med klokkeslæt giver besked en halv time før. Henter du den igen senere, opdateres de samme aftaler i de fleste kalendere.'),
        h('button',{class:'btn',onclick:()=>{const xs=upcoming();if(xs.length)saveICS(xs);else toast('Der er ikke noget med en dag på endnu.')}},'Gem kalenderfil'),
        h('small',null,'Du kan også hente en fil ind, fx et skema, en billet eller en eksport fra en anden kalender. Du ser, hvad der er i den, før noget bliver lagt ind.'),icsPick())),
        setFold('genveje','Genveje og links',null,h('div',{class:'panel'},h('h2',null,'Genveje og links'),h('small',null,'Åbn appen med en adresse for at tilføje noget direkte. Kan bruges fra iPhone Genveje.'),
        h('div',null,h('code',null,'?ny=Køb mælk i morgen')),h('div',null,h('code',null,'?ny=Løb hver mandag&maal=Komme i form')),h('div',null,h('code',null,'?kob=Mælk, brød')),h('div',null,h('code',null,'?tale=Alt det du siger')),h('div',null,h('code',null,'?vis=kalender')),
        h('small',null,'Fx ',h('a',{href:base+'?ny='+encodeURIComponent('Eksempel i morgen kl 9')},'tilføj et eksempel')))),
        outPanel()),
      setGroup('Data',
        setFold('backup','Backup',null,h('div',{class:'panel'},h('h2',null,'Backup'),h('small',null,(session()?'Dine ting ligger også i skyen, og der bliver selv gemt en kopi hver nat.':'Alt ligger kun i denne browser. Gem en backup en gang imellem.')),
        h('div',{class:'row'},h('button',{class:'btn',onclick:exportJSON},'Gem backup'),h('button',{class:'btn',onclick:()=>file.click()},'Indlæs backup')),file,cloudBackup())),
        (p=>p&&setFold('billeder','Billeder',()=>PH.shots.length+PH.food.length?countText(PH.shots.length+PH.food.length):'',p))(photoPanel()),
        hasStund?setFold('stund','Fra den gamle app',null,h('div',{class:'panel'},h('h2',null,'Fra den gamle app'),h('small',null,`Der ligger ${hasStund} ting fra den tidligere udgave. Gentagne og vaner bliver til gøremål.`),
        h('button',{class:'btn',onclick:()=>{let n=0;commit(()=>n=migrateStund(),'Hentet fra den gamle app');toast(n?n+' ting hentet fra den gamle app':'Alt fra den gamle app er allerede hentet.')}},'Hent opgaver'))):null,
        setFold('slet','Slet alt',null,h('div',{class:'panel'},h('h2',null,'Slet alt'),h('small',null,(session()?'Fjerner alle mål og opgaver, og det Jarvis ved om dig, fra alle dine enheder.':'Fjerner alle mål og opgaver, og det Jarvis ved om dig, fra denne enhed.')+' Billeder slettes for sig.'+(session()?' De automatiske kopier ligger der, til de er 30 dage gamle.':'')),
        h('button',{class:'btn danger',onclick:()=>{if(confirm('Slet alle mål, opgaver og købelisten på '+(session()?'ALLE dine enheder?':'denne enhed?')))commit(()=>{DB.goals=[];DB.tasks=[];DB.wishes=[];DB.settings=normSettings({...DB.settings,memory:[],quiet:{},map:{at:new Date().toISOString()}})},'Alt er slettet')}},'Slet alt'))))));
}
const setGroup=(title,...rows)=>h('section',{class:'setgrp'},h('h2',null,title),h('div',{class:'setbox'},rows));
function setFold(key,title,state,body,open){ // én linje, der foldes ud. state er det korte svar til højre
  const now=h('span',{class:'now'}),say=()=>now.textContent=state?state():'';say();
  const d=h('details',{class:'setrow',open,ontoggle:say},h('summary',null,h('span',null,title),now,svg(I.right,'chev')),body);
  d.dataset.fold=key;return d;
}
function openSetting(key){ // hop til én bestemt indstilling
  const show=()=>{const d=$('[data-fold='+key+']');if(d){d.open=true;d.scrollIntoView({block:'center'})}};
  if(route==='indstillinger'){show();return}
  addEventListener('hashchange',()=>setTimeout(show,0),{once:true});go('indstillinger');
}

/* ---------- Tema ---------- */
function temaButton(cls,text){ // skifter mellem lyst og mørkt med ét tryk
  const dark=temaDark(),to=dark?'Lyst':'Mørkt';
  return h('button',{class:cls,'aria-label':'Skift til '+to.toLowerCase()+' tema',onclick:()=>{temaSet(dark?'lys':'moerk');render()}},svg(dark?I.sun:I.moon),text?to:null);
}
function temaPanel(){
  const seg=(list,now,set,cls,kids)=>h('div',{class:cls},list.map(([k,l])=>h('button',{type:'button','aria-pressed':String(now===k),'data-farve':cls==='farver'?k:null,onclick:()=>{set(k);render()}},kids&&kids(k),l)));
  return h('div',{class:'panel'},h('h2',null,'Udseende'),h('small',null,'Gælder kun denne enhed.'),
    seg(TEMAER,temaPick(),temaSet,'seg'),
    seg(FARVER,farvePick(),farveSet,'farver',k=>h('span',{class:'prove','aria-hidden':'true'},h('i'),...['#ff8f5a','#3fd0ff','#ffb547'].map(c=>h('i',{style:{background:fillFor(c,k)}})))));
}

/* ---------- Navigation ---------- */
const ROUTES={idag:['I dag',I.today],kalender:['Kalender',I.cal],maal:['Mål',I.goal],kob:['Køb',I.cart],graf:['Graf',I.graph],billeder:['Billeder',picIcon],skak:['Skak',I.chess],om:['Om dig',I.person],indstillinger:['Mere',I.set]};
let route='idag',unmount=null,shown=null,going=false;
const scrolls={}; // hvor langt nede hver side var, så "tilbage" lander samme sted
function go(r){if(location.hash!=='#'+r){going=true;location.hash=r}else render()}
function render(){
  const was=shown;
  clearTimeout(settleT);settleT=0;
  route=(location.hash.slice(1)||'idag');
  const [base,arg]=route.split('/');
  const rail=$('#rail');
  rail.replaceChildren(
    h('div',{class:'brand'},h('span',{class:'logo',role:'img','aria-label':'Jarvis'})),
    ...Object.entries(ROUTES).filter(([k])=>k!=='om').map(([k,[l,ic]],i)=>{
      const b=h('button',{class:'nav'+(['indstillinger','billeder','skak'].includes(k)?' more':''),'aria-current':base===k||base==='om'&&k==='graf'?'page':null,onclick:()=>go(k)},svg(ic),l);
      return i===2?[h('button',{class:'add','aria-label':'Ny opgave',onclick:()=>openAdd(base==='kob'?{kind:'wish'}:base==='om'?{kind:'about'}:base==='maal'?arg?{goals:[arg]}:ONBOARD:base==='kalender'&&CAL.mode==='day'?{when:CAL.date}:{})},svg(I.plus)),b]:b;
    }).flat(),temaButton('nav more temab',true));
  $('#top').replaceChildren(h('span',{class:'logo','aria-hidden':'true'}),h('b',null,'Jarvis'),temaButton('icon'),h('button',{class:'icon','aria-label':'Indstillinger',onclick:()=>go('indstillinger')},svg(I.set)));
  if(unmount){unmount();unmount=null}
  document.body.dataset.side=ROUTES[base]?base:'idag';
  const main=$('#main');
  let v;
  if(base==='kalender')v=viewCal();
  else if(base==='maal')v=arg?viewGoal(arg):viewGoals();
  else if(base==='kob'||base==='onsker')v=viewWishes();
  else if(base==='graf'){v=h('div',{class:'wrap fade-in'});unmount=mountGraph(v,{openTask,openGoal:g=>go('maal/'+g.id)})}
  else if(base==='billeder')v=viewPhotos(arg);
  else if(base==='skak')v=viewSkak();
  else if(base==='om')v=viewAbout();
  else if(base==='indstillinger')v=viewSettings();
  else v=viewToday();
  // samme side tegnet igen: hold det åbent, der var foldet ud, og blink ikke
  const same=was===route,sum=d=>d.dataset.fold||(d.querySelector('summary')||d).textContent.replace(/\d+/g,'');
  if(same){
    const open=new Set([...main.querySelectorAll('details[open]')].map(sum));
    v.querySelectorAll('details').forEach(d=>{if(open.has(sum(d)))d.open=true});
    v.classList.remove('fade-in');
  }
  // skriver man på forsiden, bliver feltet stående, så tastaturet ikke lukker
  const old=main.firstElementChild;
  if(same&&old&&composing())for(const s of ['.hud','.tanks','.grid2'])old.querySelector(':scope>'+s).replaceWith(v.querySelector(':scope>'+s));
  else main.replaceChildren(v);
  shown=route;FRESH.clear();appBadge();
  document.title='Jarvis · '+(ROUTES[base]||ROUTES.idag)[0];
}
if('scrollRestoration' in history)history.scrollRestoration='manual';
addEventListener('hashchange',()=>{
  document.querySelectorAll('dialog[open]').forEach(d=>d.close()); // fx et stryg tilbage, mens et ark er åbent
  if(takeConnect())return;
  scrolls[shown]=scrollY;const back=!going;going=false;
  render();scrollTo(0,back&&scrolls[shown]||0);
});

/* ---------- Tastatur på telefonen ----------
   iPhone lægger tastaturet oven på siden uden at gøre den mindre, så knapperne nederst i et ark ville ligge gemt bag det. */
if(window.visualViewport){
  const vv=visualViewport,fit=()=>{
    const hid=$('#rail').getBoundingClientRect().bottom-(vv.offsetTop+vv.height);
    document.documentElement.style.setProperty('--kb',(vv.scale<1.05&&hid>80?Math.round(hid):0)+'px');
  };
  vv.addEventListener('resize',fit);vv.addEventListener('scroll',fit);
}

/* ---------- Start ---------- */
function incoming(){ // ?ny=, ?maal=, ?vis=, ?tale= og delt tekst
  const q=new URLSearchParams(location.search);if(![...q.keys()].length)return;
  history.replaceState(null,'',location.pathname+location.hash);
  const vis={idag:'idag',kalender:'kalender',maal:'maal','mål':'maal',graf:'graf',billeder:'billeder',skak:'skak',om:'om',kob:'kob','køb':'kob',onsker:'kob','ønsker':'kob'}[q.get('vis')];
  if(vis)location.hash=vis;
  if(q.get('gmail'))setTimeout(()=>gmailBack(q.get('gmail')),50);
  let goalIds=[];
  const mn=q.get('maal')||q.get('mål');
  if(mn){let g=DB.goals.find(g=>g.name.toLowerCase()===mn.trim().toLowerCase());if(!g){g=normGoal({id:uid(),name:mn,color:COLORS[DB.goals.length%COLORS.length]});DB.goals.push(g)}goalIds=[g.id]}
  if(q.get('ny'))quickAdd(q.get('ny').slice(0,2000),{goals:goalIds});
  const ow=q.get('kob')||q.get('køb')||q.get('indkoeb')||q.get('onske')||q.get('ønske');
  if(ow)commit(()=>ow.slice(0,2000).split(/\n|,\s*/).forEach(l=>{const w=normWish({...parseWish(l,DB.goals),id:uid(),created:today()});if(w){w.goals=[...new Set([...goalIds,...w.goals])];DB.wishes.push(w)}}),'Sat på købelisten');
  if(q.get('tale')){const said=q.get('tale').slice(0,8000);setTimeout(()=>openTale(said,true),50);return}
  const shared=[q.get('title'),q.get('text'),q.get('url')].filter(Boolean).join(' ').slice(0,2000);
  if(shared)setTimeout(()=>{openAdd(goalIds.length?{goals:goalIds}:{});const ta=$('#sheet textarea');ta.value=shared},50);
}
loadDB();syncGuard();
if(!localStorage.getItem('jarvis-stund-checked')){if(!DB.tasks.length&&migrateStund())saveDB();try{localStorage.setItem('jarvis-stund-checked','1')}catch(e){}}
render();takeConnect();incoming();loadSkak();startSync();setTimeout(catchUp,4000);setTimeout(weighOld,6000);startRating();phLoad();pushCheck();startGmail();startCloud();if(!session())rollOver();
addEventListener('storage',e=>{if(e.key===KEY){loadDB();if(!$('#sheet').open)render()}});
let seen=today(),seenSig='';
const busy=()=>$('#sheet').open||$('#sheet2').open||/^(INPUT|TEXTAREA|SELECT)$/.test((document.activeElement||{}).tagName||'');
function tick(){ // hold øje med klokken: ny dag, eller et tidspunkt der er passeret
  if(document.hidden||busy())return;
  const r=(location.hash.slice(1)||'idag').split('/')[0];
  if(!session())rollOver();
  if(seen!==today()){seen=today();seenSig=todaySig();if(r==='kalender')CAL.date=today();render();return}
  const s=todaySig();
  if(s!==seenSig){seenSig=s;if(r==='idag'||r==='')render()}
}
document.addEventListener('visibilitychange',tick);
setInterval(tick,30000);
addEventListener('keydown',e=>{if(e.key==='n'&&!e.metaKey&&!e.ctrlKey&&!document.querySelector('dialog[open]')&&!/INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName)){e.preventDefault();openAdd()}});

if('serviceWorker' in navigator&&location.protocol.startsWith('http')){
  navigator.serviceWorker.register('sw.js').then(reg=>{
    // På en telefon kan appen ligge åben i dagevis, så der spørges også efter en ny version, når den tages frem igen
    let asked=Date.now();document.addEventListener('visibilitychange',()=>{if(!document.hidden&&Date.now()-asked>6e4){asked=Date.now();reg.update().catch(()=>{})}});
    const idle=()=>!document.querySelector('dialog[open]')&&!DRAFT.text&&!busy()&&$('#toast').hidden;
    reg.addEventListener('updatefound',()=>{const w=reg.installing;w&&w.addEventListener('statechange',()=>{if(w.state==='installed'&&navigator.serviceWorker.controller){
      if(idle())return location.reload(); // intet er i gang, så den nye version kommer af sig selv
      const t=$('#toast');t.replaceChildren(h('span',null,'Ny version klar'),h('button',{class:'btn sm',onclick:()=>location.reload()},'Genindlæs'));t.hidden=false;clearTimeout(toastT);
    }})});
  }).catch(()=>{});
}
