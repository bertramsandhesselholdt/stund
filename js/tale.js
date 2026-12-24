/* Jarvis: sig flere ting på én gang, og få dem delt op i mål, opgaver, gøremål og køb.
   Claude Haiku sorterer, når der er en API-nøgle. Ellers bruges en enklere opdeling på enheden.
   Intet gemmes, før man har set listen og trykket "Læg ind". */
'use strict';
if(typeof module!=='undefined')Object.assign(globalThis,require('./core.js'));

/* ---------- Fra svar til plan (rene funktioner) ----------
   plan: {goals:[{key,name,desc,deadline}],items:[{kind:'once'|'chore'|'wish',title,goals:[mål-id eller key],date,time,dur,every,unit,anchor,price}]} */
const lowName=s=>String(s||'').toLowerCase().replace(/\s+/g,' ').trim();
const upFirst=s=>s?s[0].toUpperCase()+s.slice(1):s;
function normPlan(raw,goals=[]){
  const plan={goals:[],items:[]},ref=new Map(goals.map(g=>[lowName(g.name),g.id]));
  const list=x=>Array.isArray(x)?x:[],text=x=>typeof x==='string'?upFirst(x.trim()):'',future=d=>isDay(d)&&d>=today()?d:'';
  for(const g of list(raw&&raw.goals).slice(0,20)){
    const name=text(g&&g.name).slice(0,120);if(!name||ref.has(lowName(name)))continue; // findes målet allerede, kobles der til det
    const key='ny:'+plan.goals.length;ref.set(lowName(name),key);
    plan.goals.push({key,name,desc:text(g.desc),deadline:future(g.deadline)});
  }
  for(const x of list(raw&&raw.items).slice(0,60)){
    const title=text(x&&x.title).slice(0,300);if(!title)continue;
    const it={kind:x.type==='chore'?'chore':x.type==='buy'?'wish':'once',title,goals:[...new Set(list(x.goals).map(n=>ref.get(lowName(n))).filter(Boolean))]};
    if(it.kind==='wish')it.price=Math.max(0,Math.round(+x.price||0));
    else{
      it.date=future(x.date);if(it.kind==='once'){it.guess=!!it.date&&x.day==='suggested';it.free=x.day==='none'&&!it.date}it.time=isTime(x.time)?x.time:'';it.dur=Math.max(0,Math.min(720,Math.round(+x.minutes||0)));
      if(it.kind==='chore'){it.every=Math.max(1,Math.min(365,Math.round(+x.every||1)));it.unit=['d','w','m'].includes(x.unit)?x.unit:'w';it.anchor=x.fixed?'fixed':'done'}
    }
    plan.items.push(it);
  }
  return plan;
}

/* Foreslå en dag til det, der ikke er sagt en dag til: den dag med mindst på de næste 7 dage, opkald på hverdage, og inden målets deadline. */
const OFFICE=/(?:^|\s)(?:ring|ringe|bestil|bestille)(?=\s)|læge|bank|kommune|forsikring|værksted/i;
const closed=d=>[0,6].includes(dt(d).getDay())||/-(12-2[456]|12-31|01-01)$/.test(d);
function suggestDays(plan,load,goals=[]){
  const T=today(),days=Array.from({length:7},(_,i)=>addDays(T,i+1)),n=new Map(days.map(d=>[d,load(d)]));
  plan.items.forEach(x=>{if(x.date&&n.has(x.date))n.set(x.date,n.get(x.date)+1)});
  for(const x of plan.items){
    if(x.kind!=='once'||x.date||x.free)continue;
    const ends=x.goals.map(k=>(plan.goals.find(g=>g.key===k)||goals.find(g=>g.id===k)||{}).deadline).filter(d=>d&&d>=T).sort();
    const fit=days.filter(d=>!ends[0]||d<=ends[0]);
    const cost=d=>n.get(d)+(OFFICE.test(x.title)&&closed(d)?100:0);
    x.date=fit.length?fit.reduce((a,b)=>cost(b)<cost(a)?b:a):T;x.guess=true;
    n.set(x.date,(n.get(x.date)||0)+1);
  }
  return plan;
}

/* "hver mandag og torsdag" bliver til én sætning pr. ugedag */
function eachDay(s){
  const wd=WD.join('|'),m=s.match(new RegExp('(^|\\s)(hver\\s+|på\\s+)?((?:'+wd+')(?:(?:\\s*,\\s*|\\s+og\\s+)(?:hver\\s+|på\\s+)?(?:'+wd+'))+)(?![a-zæøå])','i'));
  return m?m[3].match(new RegExp(wd,'gi')).map(d=>s.replace(m[0],m[1]+(m[2]||'')+d)):[s];
}

/* Uden AI: del ved punktum, ny linje og "og så", og tolk hver bid med de samme regler som skrevet tekst. */
const GOAL_RE=/^(?:(?:mit|et)\s+(?:nye?\s+|andet\s+|stort?e?\s+)?mål\s+(?:er|bliver)(?:\s+at)?|jeg\s+har\s+(?:et|som)\s+mål(?:\s+om)?(?:\s+at)?)\s+/i;
function localPlan(text,goals=[]){
  const parts=String(text||'').replace(/(^|\s)(?:øhm?|hmm?|altså)(?=[\s,.]|$),?/gi,'$1').replace(/\bkl\./gi,'kl')
    .replace(/([^\d\s])[.!?;]+(?:\s+|$)/g,'$1\n') // "20. december" skal ikke deles
    .replace(/,?\s+og\s+så\s+/gi,'\n').replace(/,?\s+og\s+(?=(?:jeg\s+(?:skal|vil)|mit\s+mål)\s)/gi,'\n').split('\n');
  const raw={goals:[],items:[]};
  for(let s of parts.flatMap(eachDay)){
    s=s.trim().replace(/^(?:(?:og|så|også|derefter|bagefter)\s+)+/i,'').replace(/^skal\s+jeg\s+(?:også\s+)?/i,'jeg skal ').replace(/^jeg\s+skal\s+(?:også\s+|huske\s+(?:at\s+)?)/i,'jeg skal ');
    if(!/[a-zæøå0-9]/i.test(s))continue;
    if(GOAL_RE.test(s)){const p=parseText(s.replace(GOAL_RE,''),[]);raw.goals.push({name:p.title,deadline:p.date});continue}
    const free=/(?:^|\s)(?:på\s+et\s+tidspunkt|en\s+dag|engang|når\s+(?:der|jeg)\s+(?:er|har|får)\s+tid)(?=[\s,.]|$)/i,none=free.test(s);if(none)s=s.replace(free,' ').trim();
    const p=parseText(s,goals),names=p.goals.map(id=>goals.find(g=>g.id===id).name);
    if(isWishText(s)&&!p.date&&!p.time&&!p.chore){const w=parseWish(s,goals);raw.items.push({type:'buy',title:w.title,price:w.price,goals:names});continue}
    raw.items.push({type:p.chore?'chore':'task',title:p.title,goals:names,date:p.date,day:none?'none':'said',time:p.time,minutes:p.dur,...(p.chore?{every:p.chore.every,unit:p.chore.unit,fixed:p.chore.anchor==='fixed'}:{})});
  }
  return normPlan(raw,goals);
}

function applyPlan(db,plan){ // lægger planen ind i db og giver de nye opgavers id'er tilbage
  const ids=new Map(db.goals.map(g=>[g.id,g.id])),made=[];
  for(const g of plan.goals){
    const n=normGoal({...g,id:uid(),color:COLORS[db.goals.length%COLORS.length],created:today()});
    if(n){db.goals.push(n);ids.set(g.key,n.id)}
  }
  for(const x of plan.items){
    const o={...x,id:uid(),created:today(),goals:x.goals.map(k=>ids.get(k)).filter(Boolean)};
    if(x.kind==='wish'){const w=normWish(o);if(w)db.wishes.push(w);continue}
    const t=normTask(x.kind==='chore'?{...o,start:x.date||today()}:o);
    if(t){db.tasks.push(t);made.push(t.id)}
  }
  return made;
}

/* ---------- Claude Haiku ---------- */
const orNull=type=>({type:[type,'null']}),obj=properties=>({type:'object',properties,required:Object.keys(properties),additionalProperties:false});
const PLAN_SCHEMA=obj({
  goals:{type:'array',items:obj({name:{type:'string'},desc:{type:'string'},deadline:orNull('string')})},
  items:{type:'array',items:obj({type:{type:'string',enum:['task','chore','buy']},title:{type:'string'},goals:{type:'array',items:{type:'string'}},
    day:{type:'string',enum:['said','suggested','none']},date:orNull('string'),time:orNull('string'),minutes:orNull('integer'),every:orNull('integer'),unit:{anyOf:[{type:'string',enum:['d','w','m']},{type:'null'}]},fixed:{type:'boolean'},price:orNull('integer')})},
});
function planPrompt(goals,load=()=>0){
  const T=today(),days=Array.from({length:14},(_,i)=>{const d=addDays(T,i),n=load(d);return WD[dt(d).getDay()]+' '+d+(n?` (${n} ting i forvejen)`:'')}).join(', ');
  return `Du sorterer det, en person har sagt højt til sin personlige assistent på dansk. Personen siger ofte flere ting i samme sætning. Del det op, så hver ting bliver til ét punkt.

I dag er det ${WD[dt(T).getDay()]} ${T}. De næste dage: ${days}.
Personens nuværende mål: ${goals.length?goals.map(g=>JSON.stringify(g.name)+(g.deadline?' (deadline '+g.deadline+')':'')).join(', '):'ingen'}.

"goals" er nye mål: noget større, personen vil opnå over tid, fx "Komme i form" eller "Løbe et halvmaraton". Skriv ikke et nuværende mål igen. En enkelt handling er ikke et mål.
"items" er alt det, der skal gøres eller købes:
- type "task": gøres én gang.
- type "chore": gentages. Sæt every og unit (d=dag, w=uge, m=måned), fx hver 14. dag er every 2, unit "w". Siger personen en bestemt ugedag, så sæt fixed til true og date til den første dag, det gælder. Flere ugedage bliver til ét punkt pr. ugedag. "Tre gange om ugen" uden ugedage er every 2, unit "d".
- type "buy": en ting, der skal købes, uden dag eller tidspunkt. Én ting pr. punkt. Med dag eller tidspunkt er det en task.
"goals" på et punkt er navnene på de mål, det tydeligt hører til, skrevet præcis som ovenfor eller som i dine nye mål. Ellers en tom liste.

Titler er korte og på dansk, uden dato, tid og fyldord som "øh" og "jeg skal". Teksten kommer fra talegenkendelse, så ret ord, der tydeligt er hørt forkert. Retter personen sig selv undervejs, gælder det sidste.
Dage:
- Har personen sagt en dag, også løst som "inden jul", "i slutningen af måneden" eller "om en uges tid", så regn datoen ud og sæt day til "said". En frist er den sidste dag, det kan gøres.
- Har personen ikke sagt en dag for en task, så foreslå selv en god dag og sæt day til "suggested". Tænk over, hvad det er: det, der haster, i dag eller i morgen; opkald til fx læge og bank på en hverdag, der ikke er helligdag; forberedelse før det, den hører til; større ting i weekenden; ellers en dag de næste 7 dage med få ting i forvejen. Hold dig inden målets deadline, og læg ikke det hele på samme dag.
- Siger personen, at det ikke har nogen bestemt dag, så er date null og day "none". Det samme gælder type "buy".
date og deadline skrives YYYY-MM-DD, time som TT:MM i 24 timer, minutes er varigheden, og price er i hele kroner. Brug null, når personen ikke har sagt det. Bortset fra den foreslåede dag må du ikke finde på noget, heller ikke deadlines eller tidspunkter.`;
}
async function aiPlan(text,goals,signal){
  const data=await askClaude({model:'claude-haiku-5-5',max_tokens:8000,system:planPrompt(goals,d=>itemsOn(d).length),
    messages:[{role:'user',content:text}],output_config:{effort:'low',format:{type:'json_schema',schema:PLAN_SCHEMA}}},signal);
  if(data.stop_reason==='max_tokens')throw new Error('Det var for meget på én gang. Prøv med lidt mindre.');
  const out=(data.content||[]).filter(b=>b.type==='text').pop();
  try{return normPlan(JSON.parse(out.text),goals)}catch(e){throw new Error('Kunne ikke læse svaret fra Claude.')}
}

if(typeof module!=='undefined')module.exports={suggestDays,normPlan,localPlan,applyPlan,planPrompt,PLAN_SCHEMA};

/* ---------- Mikrofon ---------- */
/* På iPhone virker browserens talegenkendelse ikke fra hjemmeskærmen og er ustabil i Safari,
   så dér bruges mikrofonen på tastaturet. */
const IOS=typeof navigator!=='undefined'&&(/iPhone|iPad|iPod/.test(navigator.userAgent)||navigator.platform==='MacIntel'&&navigator.maxTouchPoints>1);
const Speech=typeof window!=='undefined'&&!IOS&&(window.SpeechRecognition||window.webkitSpeechRecognition)||null;
function listen({base,onText,onEnd}){ // giver en funktion, der stopper. Venter på det sidste ord, før onEnd kaldes
  const join=(a,b)=>[a.trim(),b.trim()].filter(Boolean).join(' ');
  let r,text=base,stopped=false,ended=false,fails=0,error='';
  const end=()=>{if(!ended){ended=true;onEnd(error)}};
  const start=()=>{
    const from=text,t0=Date.now();
    r=new Speech();r.lang='da-DK';r.continuous=true;r.interimResults=true;
    r.onresult=e=>{if(ended)return;text=join(from,[...e.results].map(x=>x[0].transcript.trim()).join(' '));onText(text)};
    r.onerror=e=>{
      if(e.error==='no-speech'||e.error==='aborted')return;
      stopped=true;error=/not-allowed/.test(e.error)?'Jarvis må ikke bruge mikrofonen. Giv lov i browseren, eller skriv her.':e.error==='audio-capture'?'Der blev ikke fundet en mikrofon.':'Talegenkendelsen svarer ikke. Prøv igen, eller skriv her.';
    };
    r.onend=()=>{ // browseren stopper selv efter en pause, så den startes igen, til man er færdig
      fails=Date.now()-t0<1000?fails+1:0;
      if(!stopped&&fails<4)try{start();return}catch(e){}
      end();
    };
    r.start();
  };
  try{start()}catch(e){error='Mikrofonen kunne ikke startes.';setTimeout(end)}
  return ()=>{stopped=true;try{r.stop()}catch(e){}setTimeout(end,1500)};
}

/* ---------- Arket ---------- */
const MIC='<rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5.5 11.5a6.5 6.5 0 0013 0M12 18v3"/>';
function openTale(text='',auto=false){
  const dlg=$('#sheet'),ctl=new AbortController();
  let stop=null,sortAfter=false;
  const alive=()=>!ctl.signal.aborted;
  const say=h('textarea',{class:'big',rows:5,value:text,placeholder:'Sig alt det, du har i hovedet','aria-label':'Det du siger'});
  const state=h('div',{class:'talestate',role:'status'}),acts=h('div',{class:'acts'});
  const shell=(title,...kids)=>h('form',{method:'dialog'},h('header',null,h('h3',null,title),h('button',{type:'button',class:'icon','aria-label':'Luk',onclick:()=>dlg.close()},svg(I.x))),...kids);
  const show=form=>dlg.replaceChildren(form);

  const drawActs=()=>{
    acts.replaceChildren(...[
      Speech?h('button',{type:'button',class:'btn grow',onclick:()=>stop?finish(false):hear()},svg(MIC),stop?'Stop':'Tal'):null,
      h('button',{class:'btn main'},stop?'Færdig':'Del op')].filter(Boolean));
  };
  const hear=()=>{
    say.blur();
    stop=listen({base:say.value,onText:t=>{if(alive()&&stop){say.value=t;say.scrollTop=say.scrollHeight}},onEnd:err=>{
      stop=null;if(!alive())return;
      state.className='talestate';state.textContent=err;drawActs();
      const go=sortAfter;sortAfter=false;if(go&&say.value.trim())sort();
    }});
    state.className='talestate on';state.replaceChildren(h('i'),h('i'),h('i'),h('span',null,'Jarvis lytter'));drawActs();
  };
  const finish=andSort=>{sortAfter=andSort;stop()};
  say.addEventListener('input',()=>{if(stop){const s=stop;stop=null;s();state.className='talestate';state.textContent='';drawActs()}}); // skriver man selv, holder den op med at lytte

  const input=()=>{
    const f=shell('Sig det til Jarvis',say,state,acts);
    f.addEventListener('submit',e=>{e.preventDefault();if(stop)finish(true);else if(say.value.trim())sort();else say.focus()});
    drawActs();show(f);
  };
  const failed=msg=>{
    input();state.replaceChildren(h('div',{class:'hint'},h('span',null,msg),h('button',{type:'button',class:'btn sm',onclick:()=>review(localPlan(say.value,DB.goals),'')},'Del op uden AI')));
  };
  const sort=async()=>{
    const said=say.value.trim(),goals=DB.goals.filter(g=>!g.archived);
    if(!getKey()){review(localPlan(said,goals),'key');return}
    if(!navigator.onLine){failed('Du er offline, så AI kan ikke dele det op.');return}
    show(shell('Jarvis sorterer',h('p',{class:'talesaid'},said),h('div',{class:'talestate on',role:'status'},h('i'),h('i'),h('i'),h('span',null,'Deler op i mål og opgaver'))));
    const slow=setTimeout(()=>ctl.signal.aborted||late(),45000);let gaveUp=false;
    const late=()=>{gaveUp=true;failed('Claude svarer ikke lige nu.')};
    try{const p=await aiPlan(said,goals,ctl.signal);if(alive()&&!gaveUp)review(p,'')}
    catch(e){if(alive()&&!gaveUp)failed(e.name==='TypeError'?'Ingen forbindelse til Claude.':String(e.message||e))}
    finally{clearTimeout(slow)}
  };

  const review=(plan,why)=>{
    suggestDays(plan,d=>itemsOn(d).length,DB.goals);let editing=null;
    const box=h('div',{class:'taleplan'}),add=h('button',{class:'btn main'});
    const nameOf=k=>{const g=plan.goals.find(g=>g.key===k)||goalById(k);return g&&g.name};
    const line=(x,arr,field,icon,bits,chips=[])=>{
      const t=h('input',{value:x[field],'aria-label':'Titel'});t.addEventListener('input',()=>x[field]=t.value);
      t.addEventListener('keydown',e=>{if(e.key==='Enter'){e.preventDefault();t.blur()}}); // Enter retter kun titlen og lægger ikke det hele ind
      if(field==='name')t.addEventListener('change',draw); // navnet står også på opgaverne
      return h('div',{class:'taleitem'},svg(icon,'rep'),h('div',{class:'body'},t,bits.length||chips.length?h('div',{class:'meta'},bits.map(b=>h('span',null,b)),chips.map(c=>h('span',{class:'chip'},h('i'),c))):null),
        h('button',{type:'button',class:'icon','aria-label':'Fjern '+x[field],onclick:()=>{arr.splice(arr.indexOf(x),1);draw()}},svg(I.x)));
    };
    const withDay=(x,k,label,none,el)=>{ // dagen på en linje: tryk for at ændre den
      const b=h('button',{type:'button',class:'chip dayb','aria-expanded':String(editing===x),onclick:()=>{editing=editing===x?null:x;draw()}});
      const name=()=>{b.classList.toggle('guess',!!x.guess);b.replaceChildren(svg(I.cal),x[k]?label+(k==='deadline'?fmtShort(x[k]):relDay(x[k])):none,x.guess?' · mit forslag':'')};name();
      const body=el.querySelector('.body');let meta=body.querySelector('.meta');if(!meta)body.append(meta=h('div',{class:'meta'}));meta.prepend(b);
      if(editing===x){const f=dateField({value:x[k],none:k==='deadline'?'Ingen deadline':'Ingen dag',label:k==='deadline'?'Deadline':'Dato',canClear:()=>x.kind!=='chore',onChange:(d,picked)=>{x[k]=d;x.guess=false;name();if(picked){editing=null;draw()}}});body.append(f.el)}
      return el;
    };
    const draw=()=>{
      const n=plan.goals.length+plan.items.length,of=k=>plan.items.filter(x=>x.kind===k);
      const when=x=>[x.kind==='chore'?everyText(x):'',x.time?'kl. '+x.time:'',x.dur?x.dur+' min':''].filter(Boolean);
      const group=(title,xs,f)=>xs.length?section(title,xs.length,xs.map(f)):null;
      const item=icon=>x=>{const el=line(x,plan.items,'title',icon,x.kind==='wish'?[kr(x.price)].filter(Boolean):when(x),x.goals.map(nameOf).filter(Boolean));return x.kind==='wish'?el:withDay(x,'date',x.kind==='chore'?'fra ':'',x.kind==='chore'?'fra i dag':'når der er tid',el)};
      box.replaceChildren(...[
        group('Nye mål',plan.goals,g=>withDay(g,'deadline','inden ','ingen deadline',line(g,plan.goals,'name',I.goal,[g.desc].filter(Boolean)))),
        group('Opgaver',of('once'),item(I.today)),group('Gøremål',of('chore'),item(I.rep)),group('Skal købes',of('wish'),item(I.cart)),
        n?null:h('div',{class:'empty'},'Der var ikke noget at lægge ind.')].filter(Boolean));
      add.textContent=n===1?'Læg ind':'Læg alle '+n+' ind';add.hidden=!n;
    };
    const f=shell('Det forstod jeg',
      why==='key'?h('div',{class:'hint'},h('span',null,'Delt op uden AI, så det er mere usikkert. Med en API-nøgle forstår Jarvis dig bedre.'),h('button',{type:'button',class:'btn sm',onclick:()=>{dlg.close();go('indstillinger')}},'Sæt nøgle ind')):null,
      box,h('div',{class:'acts'},h('button',{type:'button',class:'btn grow',onclick:()=>{input();if(!Speech)say.focus()}},'Ret teksten'),add));
    f.addEventListener('submit',e=>{
      e.preventDefault();const n=plan.goals.length,m=plan.items.length;if(!n&&!m)return;
      dlg.close();DRAFT.text='';DRAFT.when=null;DRAFT.goals=[];
      commit(()=>applyPlan(DB,plan).forEach(id=>FRESH.add(id)),[n?n+' mål':'',m?m+' ting':''].filter(Boolean).join(' og ')+' lagt ind');
      buzz(12);
    });
    draw();show(f);
  };

  input();
  if(!dlg.open)dlg.showModal();
  dlg.addEventListener('close',()=>{ctl.abort();if(stop)stop()},{once:true});
  if(auto&&text.trim())sort();
  else if(Speech)hear();
  else{state.textContent=IOS?'Tryk på mikrofonen på tastaturet, og sig det hele på én gang.':'Skriv det hele på én gang. Browseren her kan ikke lytte.';say.focus()}
}
