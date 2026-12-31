/* Jarvis: det, den ved om en, og det, den selv foreslår.
   Noget fortæller man den (hukommelsen, som ligger i indstillingerne og synkroniseres), noget ser den i det, man krydser af.
   Alt her er faste regler på enheden, så det også virker uden AI og uden net. */
'use strict';
if(typeof module!=='undefined')Object.assign(globalThis,require('./core.js'),require('./tid.js'));

/* ---------- Det, man fortæller ---------- */
const sameText=s=>String(s||'').toLowerCase().replace(/[\s.!]+/g,' ').trim();
function remember(db,text){ // giver id'et på det nye, eller '' når det allerede er kendt
  const s=String(text||'').replace(/\s+/g,' ').trim().slice(0,500),mem=db.settings.memory||[];
  if(!s||mem.some(m=>sameText(m.text)===sameText(s)))return '';
  const m={id:uid(),text:s[0].toUpperCase()+s.slice(1),on:today()};
  db.settings=normSettings({...db.settings,memory:[...mem,m]});return m.id;
}
function forget(db,ids){ // giver det glemte tilbage, så det kan fortrydes
  const mem=db.settings.memory||[],gone=mem.filter(m=>ids.includes(m.id));
  if(gone.length){
    const keys=gone.map(m=>'f:'+m.id),free=k=>!keys.includes(k),map=db.settings.map; // grunden til en forbindelse kan nævne det, så den skal også væk
    db.settings=normSettings({...db.settings,memory:mem.filter(m=>!ids.includes(m.id)),
      map:map&&{...map,at:new Date().toISOString(),topics:map.topics.map(t=>({...t,keys:t.keys.filter(free)})),ties:map.ties.filter(t=>free(t.a)&&free(t.b))}});
  }
  return gone;
}
/* Uden AI: "husk, at jeg helst træner om morgenen". Er der en dag, et tidspunkt eller "jeg skal", er det en opgave. */
function factIn(s){
  const m=String(s||'').trim().match(/^(?:husk|du\s+skal\s+(?:vide|huske)|vid)\s*,?\s+(?:på\s+)?(?:at\s+)?((?:jeg|min|mit|mine)\s+.+?)[\s.!]*$/i);
  if(!m||/^jeg\s+(?:også\s+)?(?:skal|mangler)(?=\s)/i.test(m[1]))return '';
  const p=parseText(m[1],[]);return p.date||p.time||p.chore?'':m[1];
}
/* Uden "husk": noget, man bare fortæller. "Jeg hader løb", "Min bror hedder Emil", "Allergisk over for nødder".
   Har det en dag eller et tidspunkt, er det nok en aftale, medmindre det siges som en vane ("jeg træner helst kl. 7"). */
const TELL=new RegExp('^(?:(?:jeg|vi)\\s+\\S+|mit\\s+navn\\s+er\\s|(?:min|mit|mine)\\s+.*\\s(?:er|har|hedder|bor|kan|arbejder|går|hader|elsker|spiller|studerer|læser|spiser|fylder)\\s+\\S'+
  '|(?:mig\\s+og|vi)\\s+\\S+\\s+\\S+r\\s+\\S|\\S+\\s+(?:er\\s+(?:min|mit|mine)|hedder)\\s+\\S|(?:elsker|hader|foretrækker|bor|hedder|arbejder|studerer|plejer|spiller|træner|sover|vågner|kan\\s+(?:(?:ikke|godt|bedst)\\s+)?(?:lide|tåle)|går\\s+(?:på|i)|er(?!\\s+(?:der|det|du|den))|allergisk)\\s+\\S)','i');
const TODO=/^(?:jeg|vi)\s+(?:også\s+|lige\s+|virkelig\s+|stadig\s+)*(?:skal|skulle|mangler|vil(?!\s+(?:helst|altid|aldrig|ikke)\s)|ville|bør|burde|må(?!\s+(?:ikke|aldrig)\s+(?!glemme))|kan\s+(?:lige\s+)?(?:købe|ringe|hente)|ønsker|nåede|venter|planlægger|overvejer|har\s+(?:brug\s+for|lyst\s+til|tænkt|glemt|aftalt|ikke\s+nået))(?=\s)|\s(?:skal|mangler|bør|trænger\s+til)\s|\?\s*$/i;
const HABIT=/(?:^|\s)(?:helst|altid|aldrig|plejer|normalt|typisk|som\s+regel|foretrækker|elsker|hader|bedst|kan\s+(?:godt|ikke)\s+lide|om\s+(?:man|tirs|ons|tors|fre|lør|søn)dagen|om\s+(?:morgenen|aftenen|natten))(?=\s|[.,!]|$)/i;
function tellIn(s){
  const t=String(s||'').replace(/\s+/g,' ').trim();if(/^(?:jeg\s+er\s+)?(?:et\s+)?(?:a|b|morgen|aften|natte)-?menneske[.!]*$/i.test(t))return t;
  if(!TELL.test(t)||TODO.test(t))return '';
  if(HABIT.test(t))return t;
  const p=parseText(t,[]);
  if(!p.time&&(p.chore&&/^(?:jeg|vi)\s+\S+r\s/i.test(t)||/^jeg\s+(?:fylder|er\s+født)\s/i.test(t)))return t; // "jeg træner 3 gange om ugen" er sagt, ikke bestilt
  return p.date||p.time||p.chore?'':t;
}

/* ---------- Det, den ser ---------- */
const lagHist=tasks=>tasks.filter(t=>t.kind==='once'&&t.done&&isDay((t.doneAt||'').slice(0,10))).sort((a,b)=>a.doneAt+a.id<b.doneAt+b.id?-1:1).map(t=>[t.title,diff(t.created,t.doneAt.slice(0,10))]);
const daily=t=>often(t);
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
    out.push({name:k,task:done[done.length-1],open:ts.filter(t=>!t.done).map(t=>t.id),log:done.map(t=>t.doneAt),n:days.length,...(m%7===0?{every:m/7,unit:'w'}:m>=28&&m<=31?{every:1,unit:'m'}:{every:m,unit:'d'})});
  }
  return out;
}
const movable=t=>t.kind==='once'&&!t.done&&!t.prio&&!staysPut(t);
function ideas(db,load){
  const T=today(),out=[],{cap,learned:known}=capacity(db.tasks),quiet=db.settings.quiet||{},add=o=>{if(!(quiet[o.key]>=T))out.push(o)};
  const n=load(T),xs=db.tasks.filter(t=>movable(t)&&t.date===T).sort((a,b)=>(a.picked?0:1)-(b.picked?0:1)||(a.created+a.id>b.created+b.id?-1:1)).slice(0,Math.max(0,n-cap));
  if(xs.length)add({key:'fuld',kind:'full',tasks:xs.map(t=>t.id),text:`Der ligger ${n} ting i dag, og `+(known?`du når som regel højst ${cap}.`:'det er mange.')});
  for(const g of db.goals.filter(g=>!g.archived&&!g.won&&!g.felt&&!(parentOf(g,db.goals)||{}).felt&&!(typeof ratingGoal==='function'&&ratingGoal(g)))){ // skakmål og det, man bare vil nå i år, har ingen skridt at minde om
    const ts=db.tasks.filter(t=>t.goals.includes(g.id)),open=ts.filter(t=>t.kind==='chore'||!t.done),p=goalPace(g,db.tasks);
    if(!open.length&&g.created<T&&!subGoals(g,db.goals).length)add({key:'maal:'+g.id,kind:'goal',goal:g.id,text:ts.length?`Alt under “${g.name}” er klaret. Hvad er det næste?`:`“${g.name}” har ikke noget første skridt endnu.`});
    else if(p&&p.late>=20&&p.open)add({key:'maal:'+g.id,kind:'goal',goal:g.id,text:`“${g.name}” er bagud: ${p.left===0?'deadline er i dag':p.left+(p.left===1?' dag':' dage')+' tilbage'}, og ${p.open} ${p.open===1?'opgave':'opgaver'} mangler.`});
  }
  for(const t of db.tasks){ // skrevet som en vane, men gemt som noget, der kun gøres én gang
    const c=t.kind==='once'&&!t.done&&parseText(t.title).chore;
    if(c)add({key:'igen:'+t.id,kind:'habit',task:t.id,chore:c,text:`“${t.title}” er væk, når du krydser den af én gang. Skal den komme igen?`});
  }
  for(const t of db.tasks){
    if(t.kind==='once'){if(!t.done&&t.date&&t.moved&&t.moved.n>=3&&t.moved.to===t.date)add({key:'sidder:'+t.id,kind:'stuck',task:t.id,text:`“${t.title}” er blevet udskudt ${t.moved.n} gange.`});continue}
    const l=t.anchor==='done'&&learned(t);
    if(l)add({key:'rytme:'+t.id,kind:'pace',task:t.id,every:l.every,unit:l.unit,text:`Du gør “${t.title}” ca. ${everyText(l)}, men den står til ${everyText(t)}.`});
  }
  for(const r of routines(db.tasks))add({key:'vane:'+r.name.slice(0,60),kind:'routine',routine:r,every:r.every,unit:r.unit,text:`Du har gjort “${r.task.title}” ${r.n} gange, ca. ${everyText(r)}.`});
  const old=db.tasks.filter(t=>t.kind==='once'&&!t.done&&!t.date&&diff(t.created,T)>=14).sort((a,b)=>a.created+a.id<b.created+b.id?-1:1)[0];
  if(old)add({key:'uden:'+old.id,kind:'idle',task:old.id,text:`“${old.title}” har ligget uden en dag siden ${fmtShort(old.created)}.`});
  return out;
}
function makeHabit(db,id){ // teksten siger selv, hvor tit
  const i=db.tasks.findIndex(t=>t.id===id),t=db.tasks[i],p=t&&parseText(t.title);if(!p||!p.chore)return null;
  return db.tasks[i]=normTask({...t,...p.chore,kind:'chore',title:p.title,start:p.date||today(),log:[]});
}
function makeRoutine(db,r){ // det, der er gjort, bliver til historik, så næste gang passer
  const last=r.task,open=db.tasks.find(t=>r.open.includes(t.id)),c=normTask({id:uid(),title:last.title,kind:'chore',goals:last.goals,time:last.time,dur:last.dur,note:last.note,prio:last.prio,created:today(),every:r.every,unit:r.unit,anchor:'done',start:today(),log:r.log});
  if(open&&open.date>=today())c.next=open.date;
  db.tasks=db.tasks.filter(t=>!r.open.includes(t.id));db.tasks.push(c);return c;
}

if(typeof module!=='undefined')module.exports={remember,forget,factIn,tellIn,lagHist,capacity,dayBias,patterns,ideas,routines,makeRoutine,makeHabit};

/* ---------- I appen ---------- */
const MAY=[['roll','Rykke det, jeg ikke nåede','Aftaler og begivenheder bliver stående.'],['level','Flytte ting væk fra fyldte dage','Kun opgaver, hvor Jarvis selv har valgt dagen. Dem, du har sat en dag på, bliver stående.'],
  ['learn','Huske det, jeg fortæller om mig selv','Fx at du helst træner om morgenen.'],['think','Vurdere det, jeg tilføjer','Med API-nøglen ser Claude på, om det er et køb, et mål, en opgave eller noget om dig, hvor meget det betyder, hvad det hænger sammen med, og hvad et køb cirka koster. Ellers bruges enkle regler.'],['ideas','Komme med forslag på I dag','Intet sker, før du trykker.']];
const may=k=>!(DB.settings.may&&DB.settings.may[k]===false);
function planLoad(){const b=dayBias(DB.tasks);return d=>dayLoad(d)+(b[dt(d).getDay()]||0)} // travlhed, og hvor godt ugedagen plejer at gå
const hush=(key,days)=>{DB.settings=normSettings({...DB.settings,quiet:{...DB.settings.quiet,[key]:addDays(today(),days-1)}})};

function ideaCard(){
  if(!may('ideas'))return null;
  const xs=ideas(DB,dayLoad).slice(0,2);if(!xs.length)return null; // højst to ad gangen, så det ikke bliver støj
  const btn=(l,fn,main)=>h('button',{type:'button',class:'btn sm'+(main?'':' ghost'),onclick:fn},l),task=x=>DB.tasks.find(t=>t.id===x.task);
  const acts=x=>{
    if(x.kind==='full')return [btn(x.tasks.length===1?'Ryk 1 ting':'Ryk '+x.tasks.length+' ting',()=>commit(()=>{x.tasks.forEach(id=>{const t=DB.tasks.find(t=>t.id===id);if(t)t.date=t.picked=laterDay(t,planLoad(),DB.goals)})},x.tasks.length+' ting rykket'),true)];
    if(x.kind==='goal'){const g=goalById(x.goal);return [getKey()?btn('Lav en plan',()=>planGoal(g),true):btn('Skriv et skridt',()=>openAdd({goals:[g.id]}),true)]}
    if(x.kind==='stuck')return [getKey()?btn('Del den op',()=>{const s=task(x).title;hush(x.key,14);saveDB();syncSoon();openTale('Del “'+s+'” op i små skridt, så jeg kommer i gang.',true)},true):btn('Åbn den',()=>openTask(task(x)),true),
      btn('Tag dagen af',()=>commit(()=>{const t=task(x);t.date='';delete t.picked;hush('uden:'+t.id,14)},'Ligger under “Når der er tid”'))];
    if(x.kind==='habit')return [btn('Gentag '+everyText(x.chore),()=>commit(()=>makeHabit(DB,x.task),'Kommer nu '+everyText(x.chore)),true)];
    if(x.kind==='pace')return [btn('Ret til '+everyText(x),()=>commit(()=>Object.assign(task(x),{every:x.every,unit:x.unit}),'Rettet til '+everyText(x)),true)];
    if(x.kind==='routine')return [btn('Gentag '+everyText(x),()=>commit(()=>makeRoutine(DB,x.routine),'Kommer nu af sig selv '+everyText(x)),true)];
    return [btn('Find en dag',()=>{const t=task(x),d=suggestDay(t.title,planLoad(),goalEnd(t.goals,DB.goals),t.time,lagHist(DB.tasks));commit(()=>{t.date=t.picked=d},'Lagt '+relDay(d))},true)];
  };
  return h('div',{class:'panel ideas'},h('h2',null,'Jarvis foreslår'),
    xs.map(x=>h('div',{class:'idea'},h('p',null,x.text),h('div',{class:'row'},acts(x),btn('Ikke nu',()=>commit(()=>hush(x.key,x.kind==='full'?1:14),x.kind==='full'?'Det er i orden':'Jeg spørger ikke igen de næste 14 dage'))))));
}
const planGoal=g=>openTale('Lav en plan for målet “'+g.name+'”, og læg de næste skridt ind.',true);

/* ---------- Siden "Om dig" ---------- */
function viewAbout(){
  const mem=[...(DB.settings.memory||[])].reverse(),seen=patterns(DB.tasks),{topics}=branches(DB),left=new Set(mem.map(m=>m.id));
  const q=h('input',{placeholder:'Fortæl noget om dig','aria-label':'Fortæl Jarvis noget om dig',maxlength:500,autocomplete:'off',enterkeyhint:'done'});
  const add=()=>{const v=q.value.trim();if(!v)return;q.blur();let id;commit(()=>id=remember(DB,v),'Det husker jeg');if(!id)toast('Det ved jeg allerede.');relateSoon()};
  q.addEventListener('keydown',e=>{if(e.key==='Enter'&&!e.isComposing){e.preventDefault();add()}});
  const row=m=>{const n=tiesOf(DB,'f:'+m.id).length;return h('button',{type:'button',class:'aboutrow',onclick:()=>openFact(m)},h('span',null,m.text),n?h('small',{'aria-label':'Hænger sammen med '+n+' ting'},svg(I.link),n):null)};
  const group=(name,xs)=>{xs.forEach(m=>left.delete(m.id));return xs.length?h('div',{class:'panel about'},h('h2',null,name,h('span',{class:'n'},xs.length)),xs.map(row)):null};
  const parts=topics.map(t=>group(t.name,mem.filter(m=>t.keys.includes('f:'+m.id)))),rest=mem.filter(m=>left.has(m.id));
  relateSoon();
  return h('div',{class:'wrap fade-in settings'},
    h('div',{class:'hud'},h('div',{class:'t'},h('div',{class:'label'},'Om dig'),h('h1',null,'Det ved jeg om dig')),h('button',{class:'btn',onclick:()=>go('graf')},svg(I.graph),'Til grafen')),
    h('div',{class:'panel composer aboutadd'},h('div',{class:'qarow'},q,h('button',{type:'button',class:'qaadd','aria-label':'Husk det',onclick:add},svg(I.plus)))),
    h('div',{class:'goals'},parts,group(parts.some(Boolean)?'Andet':'Det har du fortalt',rest),
      h('div',{class:'panel'},h('h2',null,'Set i det, du krydser af'),seen.length?h('ul',{class:'facts'},seen.map(s=>h('li',null,h('span',null,s)))):h('small',null,'Når du har krydset nok af, begynder jeg også selv at se mønstre, fx hvilke dage der går bedst.')),
      !mem.length||!getKey()?h('div',{class:'panel'},h('h2',null,'Sådan virker det'),h('small',null,'Fortæl mig det samme sted, som du skriver opgaver. Jeg finder selv ud af, at det handler om dig.'),
        getKey()?null:h('small',null,'Med din API-nøgle under Mere finder Claude også, hvordan det hænger sammen med dine mål og opgaver.')):null));
}
/* Ark: noget, Jarvis ved. Her kan et forkert gæt rettes */
function openFact(m){
  const dlg=$('#sheet'),text=h('textarea',{class:'big',rows:3,maxlength:500,required:true,'aria-label':'Det ved jeg om dig'});text.value=m.text;
  const form=h('form',{method:'dialog'},h('header',null,h('h3',null,'Om dig'),h('button',{type:'button',class:'icon','aria-label':'Luk',onclick:()=>dlg.close()},svg(I.x))),
    text,h('small',null,'Fortalt '+relDay(m.on)),tieList('f:'+m.id,()=>dlg.close()),
    h('div',{class:'field'},h('span',{class:'label'},'Er det noget andet?'),h('div',{class:'row'},[['task','Gør til opgave'],['goal','Gør til mål']].map(([k,l])=>h('button',{type:'button',class:'btn sm',onclick:()=>{
      const x=makeItem(text.value.trim()||m.text,k);if(!x)return toast('Det mål har du allerede.');
      dlg.close();commit(()=>{forget(DB,[m.id]);DB[LIST[k]].push(x)},k==='goal'?'Lavet om til et mål':'Lavet om til en opgave');relateSoon()}},l)))),
    h('div',{class:'acts'},h('button',{type:'button',class:'btn danger grow',onclick:()=>{dlg.close();commit(()=>forget(DB,[m.id]),'Glemt')}},'Glem det'),h('button',{class:'btn main'},'Gem')));
  form.addEventListener('submit',e=>{e.preventDefault();const v=text.value.trim();if(!v)return;dlg.close();if(v!==m.text){commit(()=>{forget(DB,[m.id]);remember(DB,v)},'Gemt');relateSoon()}});
  dlg.replaceChildren(form);if(!dlg.open)dlg.showModal();
}

/* ---------- Under Mere ---------- */
function mayPanel(){
  return h('div',{class:'panel'},h('h2',null,'Det må Jarvis gøre selv'),h('small',null,'Gælder alle dine enheder. Det, Jarvis flytter, kan altid fortrydes, og den sletter aldrig noget uden at spørge.'),
    MAY.map(([k,l,sub])=>h('button',{type:'button',class:'mayrow',role:'switch','aria-checked':String(may(k)),onclick:()=>commit(()=>{const m={...DB.settings.may};if(may(k))m[k]=false;else delete m[k];DB.settings=normSettings({...DB.settings,may:m})},'Gemt')},
      h('span',null,l,h('small',null,sub)),h('i',{'aria-hidden':'true'}))));
}
