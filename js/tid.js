/* Jarvis: tænker over tid. Hvornår passer en ny opgave, hvad hører til en bestemt dag,
   og hvor skal det hen, man ikke nåede? Faste regler på enheden, så det også virker uden AI og uden net. */
'use strict';
if(typeof module!=='undefined')Object.assign(globalThis,require('./core.js'));

/* ---------- En rimelig dag ---------- */
const OFFICE=/(?:^|\s)(?:ring|ringe|bestil|bestille)(?=\s)|læge|bank|kommune|forsikring|værksted/i;
const closed=d=>[0,6].includes(dt(d).getDay())||/-(12-2[456]|12-31|01-01)$/.test(d);
const FREE=/(?:^|\s)(?:på\s+et\s+tidspunkt|en\s+dag|engang|når\s+(?:der|jeg)\s+(?:er|har|får)\s+tid)(?=[\s,.]|$)/i;
const HORIZON=[ // [genkendes på, tidligst om, senest om, helst weekend]
  [/haster|med\s+det\s+samme|akut/i,0,0],
  [OFFICE,1,5],
  [/kælder|loftet|garage|haven(?![a-zæøå])|(?:^|\s)male?(?=\s|$)|hovedrengør|(?:^|\s)flytte?(?=\s|$)|(?:^|\s)samle?\s/i,1,14,true],
  [/rapport|projekt|eksamen|ansøg|budget|planlæg|undersøg|forbered|(?:^|\s)lære?(?=\s)|(?:^|\s)cv(?=\s|$)/i,3,10],
  [/^(?:hente?|købe?|sende?|svare?|betale?|vaske?|støvsuge?|tømme?|pakke?|printe?|smide?|gå)(?=\s|$)|skrald/i,0,2],
];
/* hist er [titel, dage fra den blev skrevet ind til den blev klaret]. Er der nok af samme slags, bruges det i stedet for et gæt. */
function horizon(title,hist=[]){
  const at=s=>HORIZON.findIndex(x=>x[0].test(s)),i=at(title),x=HORIZON[i],o=x?{min:x[1],max:x[2],weekend:!!x[3]}:{min:1,max:6,weekend:false};
  const lags=i===0?[]:hist.filter(([s,n])=>n>=0&&at(s)===i).slice(-20).map(([,n])=>n);if(lags.length<5)return o;
  const m=Math.min(21,Math.round(median(lags))),min=Math.min(o.min,m);
  return {...o,min,max:Math.max(min,m+2)};
}
/* Den dag i vinduet med mindst på og helst snart. ends er den sidste dag, det må blive. */
function pickDay(title,load,{from=today(),min,max,weekend=false,ends=''}){
  const days=Array.from({length:max-min+1},(_,i)=>addDays(from,min+i)),fit=days.filter(d=>!ends||d<=ends);
  if(!fit.length)return ends>=today()?ends:days[0];
  const cost=(d,i)=>load(d)+i*.3+(OFFICE.test(title)&&closed(d)?100:0)+(weekend&&![0,6].includes(dt(d).getDay())?6:0);
  let best=0;fit.forEach((d,i)=>{if(cost(d,i)<cost(fit[best],best))best=i});
  return fit[best];
}
const firstDeadline=ds=>ds.filter(d=>d&&d>=today()).sort()[0]||'';
const goalEnd=(ids,goals)=>firstDeadline(ids.map(id=>(goals.find(g=>g.id===id)||{}).deadline));
function suggestDay(title,load,ends='',time='',hist=[]){
  if(time)return mins(time)>new Date().getHours()*60+new Date().getMinutes()?today():addDays(today(),1); // "møde kl. 15" er den næste kl. 15
  const w=horizon(title,hist),late=new Date().getHours()>=18; // om aftenen er i dag for sent til noget nyt
  return pickDay(title,load,{...w,min:late&&w.max?Math.max(1,w.min):w.min,ends});
}

/* ---------- Hører den til en bestemt dag? ---------- */
/* En aftale eller begivenhed kan ikke rykkes, fordi man ikke nåede den. fixed siger det direkte, når det er valgt; ellers gættes der. */
const EVENT=/fødselsdag|bryllup|konfirmation|barnedåb|begravelse|koncert|eksamen|møde|(?:^|\s|jule|firma)(?:fest|frokost)|middag|brunch|juleaften|(?:^|\s)jul(?=\s|$)|nytår|(?:^|\s)rejse|ferie|(?:^|\s)fly(?:ver|vning)?(?=\s|$)|kamp(?=\s|$)|turnering|stævne|forestilling|biograf|teater|festival|tandlæge|(?:^|\s)læge|frisør|interview|samtale|besøg|arrangement|(?:^|\s)vagt(?=\s|$)|\shos\s/i;
const ACTION=/^(?:at\s+)?(?:ring|bestil|book|køb|læs|skriv|lav|find|send|pak|forbered|øv|planlæg|gør|ryd|vask|hent|betal|svar|undersøg|aflever|inviter|tjek|sæt|saml|bag|pynt|aflys|meld)|gave/i;
const staysPut=t=>typeof t.fixed==='boolean'?t.fixed:!!t.time||EVENT.test(t.title)&&!ACTION.test(t.title);
/* Hører til bestemte dage: aftaler og gøremål med fast rytme. Resten kan lige så godt gøres før. */
const boundDay=t=>t.kind==='chore'?t.anchor==='fixed':staysPut(t);
function aheadTasks(tasks,n=7){ // det, der først skal være gjort de næste n dage, men kan gøres i dag
  const T=today(),end=addDays(T,n);
  return tasks.filter(t=>!boundDay(t)&&!doneToday(t)&&!(t.kind==='once'&&t.done)&&due(t)>T&&due(t)<=end)
    .sort((a,b)=>due(a)<due(b)?-1:due(a)>due(b)?1:b.prio-a.prio);
}

/* ---------- Det, man ikke nåede ---------- */
const missed=t=>t.kind==='once'&&!t.done&&!!t.date&&t.date<today();
/* En ny dag længere fremme. Bliver den ved med at blive rykket, får den mere luft. */
function laterDay(t,load,goals,n=1){
  const T=today(),cur=due(t),w=n<2?{min:1,max:4}:n<3?{min:2,max:7}:{min:4,max:14},from=cur>T?cur:T;
  return pickDay(t.title,load,{...w,from,ends:t.kind==='once'?goalEnd(t.goals,goals):''});
}
/* Rykker det, der ikke blev nået. moved husker hvorfra, så det kan vises og fortrydes på alle enheder.
   Aftaler bliver stående, men nævnes én gang (from og to er så den samme dag). */
function rollTasks(tasks,load,goals=[]){
  const T=today();let n=0;
  const xs=tasks.filter(t=>missed(t)&&diff(t.date,T)<=30&&!(t.moved&&t.moved.to===t.date&&t.moved.from===t.date)).sort((a,b)=>a.date+a.id<b.date+b.id?-1:1);
  for(const t of xs){
    const from=t.date;
    if(staysPut(t)){if(diff(from,T)>3)continue;t.moved={from,to:from,on:T,n:0,seen:false}}
    else{const k=(t.moved?t.moved.n:0)+1;t.date=t.picked=laterDay(t,load,goals,k);t.moved={from,to:t.date,on:T,n:k,seen:false}}
    n++;
  }
  return n;
}
const movedNews=tasks=>tasks.filter(t=>t.kind==='once'&&!t.done&&t.moved&&!t.moved.seen&&t.moved.to===t.date);
const missedNews=tasks=>movedNews(tasks).filter(t=>t.moved.from!==t.moved.to&&t.moved.why!=='fuld');
/* Er der for meget på en dag, flyttes noget til en dag med plads. Kun det, Jarvis selv har valgt dagen til, og som ikke er skrevet ind i dag. */
function levelTasks(tasks,load,cap,goals=[]){
  const T=today();let n=0;
  for(let i=0;i<7;i++){
    const d=addDays(T,i),xs=tasks.filter(t=>t.kind==='once'&&!t.done&&t.date===d&&t.picked===d&&!t.prio&&t.created<T&&!staysPut(t)&&!(t.moved&&t.moved.on===T)).sort((a,b)=>a.created+a.id>b.created+b.id?-1:1);
    for(const t of xs){
      if(load(d)<=cap)break;
      const ends=goalEnd(t.goals,goals),to=pickDay(t.title,x=>load(x)<cap?load(x):50,{from:d,min:1,max:10,ends});
      if(to<=d||load(to)>=cap||ends&&to>ends)continue;
      t.date=t.picked=to;t.moved={from:d,to,on:T,n:t.moved?t.moved.n:0,seen:false,why:'fuld'};n++;
    }
  }
  return n;
}

if(typeof module!=='undefined')module.exports={OFFICE,closed,FREE,horizon,pickDay,suggestDay,goalEnd,firstDeadline,staysPut,aheadTasks,missed,laterDay,rollTasks,movedNews,missedNews,levelTasks};

/* ---------- I appen ---------- */
const dayLoad=d=>itemsOn(d).filter(x=>!(x.t.kind==='once'&&x.t.done)&&!(x.t.kind==='chore'&&x.t.unit==='d'&&x.t.every===1)).length; // daglige gøremål er der alle dage
const thinkDay=(text,p,goals=p.goals)=>p.date||p.chore||FREE.test(text)?p.date:suggestDay(p.title,planLoad(),goalEnd(goals,DB.goals),p.time,lagHist(DB.tasks));
/* Med login køres den først, når andre enheders ændringer er hentet, så noget, der er klaret på telefonen, ikke rykkes af computeren. */
function rollOver(){
  if(busyUI()||!$('#toast').hidden&&undoSnap)return;
  const n=(may('roll')?rollTasks(DB.tasks,planLoad(),DB.goals):0)+(may('level')?levelTasks(DB.tasks,dayLoad,capacity(DB.tasks).cap,DB.goals):0);
  if(!n)return;
  undoSnap=null;saveDB();syncSoon();renderSoon();
}
let movedEdit='';
function movedCard(){
  const news=movedNews(DB.tasks),moved=news.filter(t=>t.moved.to!==t.moved.from),kept=news.filter(t=>t.moved.to===t.moved.from);
  if(!news.length)return null;
  const quiet=(fn,msg)=>{movedEdit='';commit(fn,msg)};
  const back=t=>{t.date=t.moved.from;delete t.picked;if(t.moved.why!=='fuld')t.fixed=true;t.moved={...t.moved,to:t.date,seen:true}};
  const one=t=>{
    const day=h('button',{type:'button',class:'chip dayb','aria-expanded':String(movedEdit===t.id),'aria-label':'Ny dag for '+t.title+': '+relDay(t.date),onclick:()=>{movedEdit=movedEdit===t.id?'':t.id;render()}},svg(I.cal),relDay(t.date));
    const el=h('div',{class:'movedrow'},row(t,{plain:true}),h('div',{class:'movedto'},h('small',null,'fra '+fmtShort(t.moved.from)+(t.moved.why==='fuld'?' · for meget den dag':t.moved.n>1?' · rykket '+t.moved.n+' gange':'')),day,
      h('button',{type:'button',class:'btn sm ghost',onclick:()=>quiet(()=>back(t),'Står igen på '+fmtShort(t.moved.from))},'Lad stå')));
    if(movedEdit===t.id){const p=dayPick(d=>quiet(()=>{t.date=d;t.moved={...t.moved,seen:true}},d?'Flyttet til '+relDay(d):'Flyttet til “Når der er tid”'),()=>'Når der er tid');p.draw(t.date);el.append(p.el)}
    return el;
  };
  const n=moved.length,full=moved.filter(t=>t.moved.why==='fuld').length,it=n===1?'den':'dem';
  return h('div',{class:'panel moved',role:'status'},
    h('h2',null,n?'Jarvis har rykket '+(n===1?'1 ting':n+' ting'):'Dagen er gået'),
    n?h('small',null,(full===n?'Der lå for meget den dag, så jeg har givet '+it+' en dag med bedre plads.':full?'Noget nåede du ikke, og noget lå på en dag, der var for fuld. Jeg har fundet nye dage.':'Du nåede '+it+' ikke, så jeg har fundet en ny dag.')+' Tryk på dagen, hvis en anden passer bedre.'):null,
    ...moved.map(one),
    kept.length?h('small',{class:'keptlab'},(kept.length===1?'Den her hører':'De her hører')+' til en bestemt dag, så '+(kept.length===1?'den':'de')+' er ikke rykket. Kryds af, hvis det blev til noget.'):null,
    ...kept.map(t=>h('div',{class:'movedrow'},row(t,{plain:true}),h('div',{class:'movedto'},h('small',null,relDay(t.date)),
      h('button',{type:'button',class:'btn sm ghost',onclick:()=>quiet(()=>{t.fixed=false;const d=laterDay(t,planLoad(),DB.goals);t.moved={from:t.date,to:d,on:today(),n:1,seen:false};t.date=t.picked=d},'Rykket')},'Ryk den')))),
    h('div',{class:'acts'},n>1?h('button',{type:'button',class:'btn grow',onclick:()=>quiet(()=>moved.forEach(back),'Alle står, hvor de stod')},'Fortryd alle'):null,
      h('button',{type:'button',class:'btn main',onclick:()=>quiet(()=>news.forEach(t=>t.moved={...t.moved,seen:true}),'')},'Fint')));
}
