/* Jarvis: det der gør opgaver rare at skrive ind og krydse af.
   Tryk-feedback (vibration, lyd, gnister), hurtig indtastning på forsiden og ugens overblik.
   Der er med vilje ingen point eller streaks: en brudt streak får folk til at holde op. */
'use strict';

/* ---------- Vibration ---------- */
/* iPhone har ingen vibrations-API i browseren, men giver et lille tik, når en finger rammer en rigtig kontakt
   (<input type=checkbox switch>). Derfor ligger der en usynlig kontakt oven på krydset, kun hvor den findes. */
const HAS_SWITCH='switch' in HTMLInputElement.prototype&&matchMedia('(pointer:coarse)').matches;
function buzz(p=12){if(navigator.vibrate)try{navigator.vibrate(p)}catch(e){}}
function tapZone(button,onTap){ // giver krydset et større trykfelt og på iPhone et tik
  const z=h('span',{class:'tapzone'},button);
  if(HAS_SWITCH){
    const sw=h('input',{type:'checkbox',class:'haptic',tabindex:-1,'aria-hidden':'true'});sw.setAttribute('switch','');
    sw.addEventListener('click',e=>{e.stopPropagation();sw.blur();onTap(button)});
    z.append(sw);
  }
  z.addEventListener('click',e=>{e.stopPropagation();onTap(button)});
  return z;
}

/* ---------- Lyd ---------- */
const SOUND='jarvis-lyd';
const soundOn=()=>{try{return localStorage.getItem(SOUND)!=='0'}catch(e){return false}};
let actx=null;
function chime(notes,vol=.05){
  if(!soundOn())return;
  try{
    if(navigator.audioSession)navigator.audioSession.type='ambient'; // følger lydløs-knappen og stopper ikke musik
    actx=actx||new (window.AudioContext||window.webkitAudioContext)();
    if(actx.state!=='running')actx.resume();
    const t0=actx.currentTime+.01;
    notes.forEach(([f,at])=>{
      const o=actx.createOscillator(),g=actx.createGain(),t=t0+at;
      o.type='sine';o.frequency.value=f;
      g.gain.setValueAtTime(0,t);g.gain.linearRampToValueAtTime(vol,t+.008);g.gain.exponentialRampToValueAtTime(.0001,t+.32);
      o.connect(g).connect(actx.destination);o.start(t);o.stop(t+.35);
    });
  }catch(e){}
}
const SND={done:[[880,0],[1318.5,.07]],all:[[659.3,0],[880,.09],[1108.7,.18],[1318.5,.27]],test:[[880,0],[1318.5,.07]]};

/* ---------- Gnister ---------- */
const calm=()=>matchMedia('(prefers-reduced-motion:reduce)').matches;
function sparks(el,color,n=10,reach=34){
  if(!el||calm()||!el.animate)return;
  const r=el.getBoundingClientRect();if(!r.width)return;
  const box=h('div',{class:'sparks','aria-hidden':'true',style:{left:r.left+r.width/2+'px',top:r.top+r.height/2+'px','--c':color}});
  document.body.append(box);
  let last;
  for(let i=0;i<n;i++){
    const a=(i+Math.random()*.6)/n*2*Math.PI,d=reach*(.7+Math.random()*.5),r0=r.width*.45,s=h('i');
    box.append(s);
    const at=k=>`translate(${Math.cos(a)*k}px,${Math.sin(a)*k}px)`;
    last=s.animate([{transform:at(r0)+' scale(1)',opacity:1},{transform:at(r0+d)+' scale(.2)',opacity:0}],{duration:480+Math.random()*160,easing:'cubic-bezier(.15,.8,.3,1)',fill:'forwards'});
  }
  setTimeout(()=>box.remove(),750);
}

/* ---------- Krydse af ---------- */
/* Der gemmes med det samme. Kun tegningen venter, så animationen når at blive set, og så man kan
   krydse flere af i træk eller trykke igen for at fortryde. */
let settleT=0;
function settle(ms=640){
  clearTimeout(settleT);
  settleT=setTimeout(()=>{settleT=0;if(composing())render();else renderSoon()},ms);
}
function checkFx(el,color){ // el er selve krydset
  el.classList.add('on','pulse');
  sparks(el,color);buzz(12);
  const item=el.closest('.item');if(!item)return;
  item.classList.add('justdone');
  if(!calm()&&item.animate&&/^(idag)?$/.test(location.hash.slice(1))&&!item.closest('details')){
    const hgt=item.offsetHeight;
    setTimeout(()=>{if(item.fold)item.style.overflow='hidden'},340); // først når rækken folder sig sammen, så ringen ikke bliver klippet
    item.fold=item.animate([{height:hgt+'px',opacity:1},{height:hgt+'px',opacity:1,offset:.55,easing:'ease-in'},{height:0,paddingTop:0,paddingBottom:0,opacity:0}],{duration:620,fill:'forwards'});
  }
}
function uncheckFx(el){
  el.classList.remove('on','pulse');
  const item=el.closest('.item');if(!item)return;
  item.classList.remove('justdone','done');
  if(item.fold){item.fold.cancel();item.fold=null;item.style.overflow=''}
}
function celebrate(){ // dagens sidste ting er klaret
  chime(SND.all,.05);buzz([15,60,15,60,30]);
  setTimeout(()=>{const r=document.querySelector('.hud .orb');if(!r)return;r.classList.add('full');sparks(r,'#4cf0b8',26,80)},700);
}
function goalLift(t,before){ // "Komme i form 40 % → 60 %"
  for(const id of t.goals){const g=goalById(id);if(!g)continue;const now=goalStats(g).pct;if(now>before[id])return g.name+' '+before[id]+' % → '+now+' %'}
  return '';
}

/* ---------- Vælg dag og tid ---------- */
/* Browserens eget datofelt deler dag, måned og år op, så de skal skrives og slettes hver for sig.
   Her trykker man på en dag eller skriver den frit, og krydset sletter det hele. */
const dayLabel=d=>{const n=diff(today(),d);return n===0?'I dag':n===1?'I morgen':n>1&&n<14?WD[dt(d).getDay()].slice(0,3)+' '+dt(d).getDate()+'.':fmtShort(d)+(d.slice(0,4)!==today().slice(0,4)&&Math.abs(n)>300?' '+d.slice(0,4):'')};
const keepKb=e=>e.preventDefault(); // et tryk må ikke tage fokus fra feltet, for så lukker tastaturet
function dayPick(onPick,none){ // none() giver teksten til "ingen dag", eller '' når der skal være en
  const strip=h('div',{class:'chips scroll days'}),month=h('div',{class:'mpick',hidden:true});
  let val='',shown='';
  const pick=d=>{val=d;month.hidden=true;onPick(d)};
  const chip=(l,d)=>h('button',{type:'button',class:'chip','aria-pressed':val===d,onpointerdown:keepKb,onclick:()=>pick(d)},l);
  const drawMonth=()=>{
    const first=shown.slice(0,8)+'01',start=mondayOf(first),end=addDays(addMonths(first,1),-1),T=today(),cells=[];
    const nav=(n,l,ic)=>h('button',{type:'button',class:'icon','aria-label':l,onpointerdown:keepKb,onclick:()=>{shown=addMonths(first,n);drawMonth()}},svg(ic));
    for(let d=start;d<=end||dt(d).getDay()!==1;d=addDays(d,1)){const x=d;cells.push(h('button',{type:'button',class:(d.slice(0,7)!==first.slice(0,7)?'out ':'')+(d===T?'now ':'')+(d<T?'past':''),'aria-label':fmtDay(d),'aria-pressed':d===val,onpointerdown:keepKb,onclick:()=>pick(x)},dt(d).getDate()))}
    month.replaceChildren(h('div',{class:'mpnav'},nav(-1,'Forrige måned',I.left),h('b',null,cap(dt(first).toLocaleDateString('da-DK',{month:'long',year:'numeric'}))),nav(1,'Næste måned',I.right)),
      h('div',{class:'mpgrid'},['M','T','O','T','F','L','S'].map(w=>h('i',null,w)),cells));
  };
  const draw=v=>{
    const moved=val!==v;val=v;const T=today(),days=Array.from({length:14},(_,i)=>addDays(T,i)),old=strip.scrollLeft,no=none&&none();
    strip.replaceChildren(...[
      h('button',{type:'button',class:'chip cal','aria-label':'Vælg i kalender','aria-expanded':String(!month.hidden),onpointerdown:keepKb,onclick:()=>{month.hidden=!month.hidden;if(!month.hidden){shown=val||today();drawMonth();month.scrollIntoView({block:'nearest'})}}},svg(I.cal)),
      val&&!days.includes(val)?chip(dayLabel(val),val):null,...days.map(d=>chip(dayLabel(d),d)),no?chip(no,''):null].filter(Boolean));
    if(no)strip.children[0].after(strip.lastChild); // "ingen dag" skal være let at finde
    strip.scrollLeft=old;if(!month.hidden)drawMonth();
    if(moved)requestAnimationFrame(()=>{ // rul den valgte dag i syne
      const on=strip.querySelector('[aria-pressed=true]');if(!on)return;const a=on.getBoundingClientRect(),b=strip.getBoundingClientRect();
      if(a.left<b.left||a.right>b.right)strip.scrollLeft+=a.left-b.left-(b.width-a.width)/2;
    });
  };
  return {el:h('div',{class:'daypick'},strip,month),draw};
}
function smartField({value,parse,show,placeholder,label,bad,onChange,canClear=()=>true}){ // ét tekstfelt, der forstår det, man skriver
  let val=value||'',dirty=false;
  const input=h('input',{type:'text',value:val?show(val):'',placeholder,'aria-label':label,autocomplete:'off',enterkeyhint:'done'});
  const x=h('button',{type:'button',class:'sfx','aria-label':'Slet '+label.toLowerCase(),onpointerdown:keepKb,onclick:()=>{dirty=false;set('');input.value='';onChange('')}},svg(I.x));
  const note=h('small',{class:'sfnote',role:'status'});
  const mark=()=>{x.hidden=!canClear()||!(val||input.value)};
  const set=v=>{val=v;if(document.activeElement!==input||!dirty)input.value=v?show(v):'';note.textContent='';mark()};
  input.addEventListener('focus',()=>input.select()); // så det første tegn erstatter det hele
  input.addEventListener('input',()=>{
    dirty=true;const t=input.value.trim(),p=parse(t);
    if(p||!t&&canClear()){val=p;onChange(p)}
    note.textContent=p&&show(p).toLowerCase()!==t.toLowerCase()?show(p):'';mark();
  });
  input.addEventListener('keydown',e=>{if(e.key==='Enter'){e.preventDefault();input.blur()}});
  input.addEventListener('blur',()=>{
    if(!dirty)return;dirty=false;const t=input.value.trim(),wrong=t&&!parse(t);
    input.value=val?show(val):'';note.textContent=wrong?bad:'';mark();
  });
  mark();
  return {el:h('div',{class:'sf'},h('div',{class:'sfrow'},input,x),note),get value(){return val},set value(v){set(v||'')},mark};
}
function dateField({value='',label='Dato',none='Ingen dag',onChange=()=>{},canClear=()=>true}){
  const f=smartField({value,parse:parseDay,show:d=>cap(dt(d).toLocaleDateString('da-DK',{weekday:'long',day:'numeric',month:'long',...(d.slice(0,4)!==today().slice(0,4)?{year:'numeric'}:{})})),
    placeholder:none,label,bad:'Den dag forstod jeg ikke. Prøv fx fredag eller 5/1.',canClear,onChange:d=>{pick.draw(d);onChange(d)}});
  const pick=dayPick(d=>{f.value=d;pick.draw(d);onChange(d,true)},()=>canClear()?none:'');
  pick.draw(value);
  return {el:h('div',{class:'datefield'},f.el,pick.el),get value(){return f.value},set value(v){f.value=v;pick.draw(v||'')},redraw(){f.mark();pick.draw(f.value)}};
}
const timeField=({value='',onChange=()=>{}})=>smartField({value,parse:parseClock,show:t=>t,placeholder:'Ingen tid',label:'Tid',bad:'Skriv fx 14.30.',onChange});

/* ---------- Hurtig indtastning på forsiden ---------- */
/* Hvornår er det første valg, fordi en opgave med et tidspunkt oftere bliver gjort. */
const DRAFT={text:'',when:null,goals:[],kind:null,fix:false}; // when: null er ikke valgt, '' er ingen dag. kind: 'task', 'goal' eller 'wish', når man selv har valgt. fix: valget er foldet ud
const draftClear=()=>Object.assign(DRAFT,{text:'',when:null,goals:[],kind:null,fix:false});
const composing=()=>(document.activeElement||{}).id==='qa';
const FRESH=new Set(); // nye rækker, der skal lyse op ved næste tegning
function composer(){
  const q=h('input',{id:'qa',value:DRAFT.text,placeholder:'Skriv hvad som helst','aria-label':'Ny opgave, nyt mål eller noget at købe',autocomplete:'off',enterkeyhint:'done'});
  const add=h('button',{type:'button',class:'qaadd','aria-label':'Tilføj'},svg(I.plus));
  const mic=h('button',{type:'button',class:'qamic','aria-label':'Tal med Jarvis',title:'Tal med Jarvis',onclick:()=>openTale(q.value)},svg(MIC));
  const chips=h('div',{class:'qachips'}),said=h('div',{class:'qasaid','aria-hidden':'true'});
  const read=()=>{
    const text=q.value.trim(),p=parseText(text,DB.goals);
    const g=parseGoal(text),kind=DRAFT.kind||guessKind(text,{when:DRAFT.when}),wish=kind==='wish';
    if(kind==='goal')return {text,p,g,kind,wish,date:DRAFT.when??g.deadline,guess:false,goals:[]};
    const day=p.chore?p.date||today():thinkDay(text,p,[...new Set([...DRAFT.goals,...p.goals])]),date=DRAFT.when??day;
    return {text,p,g,kind,wish,date,guess:DRAFT.when==null&&!p.date&&!p.chore&&!!date,goals:[...new Set([...DRAFT.goals,...p.goals])]};
  };
  const chip=(label,on,fn,c)=>h('button',{type:'button',class:'chip','aria-pressed':on,style:c?{'--c':c}:null,onpointerdown:e=>e.preventDefault(),onclick:fn},c?h('i'):null,label);
  const kindSeg=h('div',{class:'seg qakind',role:'group','aria-label':'Hvad er det?'}),seenBox=h('div',{class:'chips scroll'}),goalBox=h('div',{class:'chips scroll'});
  const pick=dayPick(d=>{DRAFT.when=d;if(DRAFT.kind==='wish'&&d)DRAFT.kind='task';draw()},()=>{const r=read();return r.kind==='goal'?'Ingen deadline':r.p.chore?'':'Når der er tid'});
  chips.append(seenBox,kindSeg,pick.el,goalBox);
  const draw=()=>{
    const {text,p,kind,wish,date,guess,goals}=read(),aim=kind==='goal';
    add.disabled=!text;chips.hidden=!text;
    if(!text)return;
    said.textContent='';
    kindSeg.replaceChildren(...[['task',p.chore?'Gøremål':'Opgave'],['goal','Mål'],['wish','Køb']].map(([k,l])=>h('button',{type:'button','aria-pressed':kind===k,onpointerdown:keepKb,onclick:()=>{
      DRAFT.kind=k;DRAFT.fix=false;if(k==='wish')DRAFT.when=null;draw()}},l)));
    kindSeg.hidden=!DRAFT.fix;
    const what=(p.chore&&kind==='task'?'Gøremål':KINDNAME[kind])+(kind==='task'?' · '+WEIGHTS[taskWeight({title:p.title,goals,dur:p.dur,kind:p.chore?'chore':'once'})].toLowerCase()+' betydning':'');
    const seen=[];
    if(aim)seen.push(date?'Deadline: '+relDay(date):'Noget, du vil nå over tid');
    if(p.chore&&!aim)seen.push(everyText(p.chore));
    if(p.time&&!aim)seen.push('kl. '+p.time);
    if(p.dur&&!aim)seen.push(p.dur+' min');
    if(guess&&!wish)seen.push('Mit forslag: '+relDay(date));
    seenBox.replaceChildren(h('button',{type:'button',class:'chip what','aria-expanded':String(DRAFT.fix),'aria-label':what+'. Tryk for at rette',onpointerdown:keepKb,onclick:()=>{DRAFT.fix=!DRAFT.fix;draw()}},what),...seen.map(s=>h('span',{class:'chip seen'},s)));
    pick.draw(wish?null:date);
    const old=goalBox.scrollLeft;goalBox.hidden=aim||!DB.goals.length;
    goalBox.replaceChildren(...DB.goals.filter(g=>!g.archived).map(g=>chip(g.name,goals.includes(g.id),()=>{
      DRAFT.goals=DRAFT.goals.includes(g.id)?DRAFT.goals.filter(x=>x!==g.id):[...DRAFT.goals,g.id];draw()},g.color)));
    goalBox.scrollLeft=old;
  };
  const submit=()=>{
    const {text,g,kind,wish,goals}=read();if(!text)return;
    if(kind==='goal'&&sameGoal(DB.goals,g.name)){toast('Det mål har du allerede.');return}
    const o={when:DRAFT.when,goals,sure:!!DRAFT.kind},x=makeItem(text,kind,o);
    q.value='';draftClear();if(!x){draw();return}
    const d=kind==='task'?due(x):'',where=kind==='goal'?'Mål':wish?'Købelisten':!d?'Når der er tid':relDay(d);
    if(kind==='task')FRESH.add(x.id);
    commit(()=>DB[LIST[kind]].push(x),kind==='goal'?'Nyt mål · '+x.name:wish?'Sat på købelisten':'Tilføjet · '+where);
    think([noted(kind,x,text,o)]);
    buzz(8);draw();said.replaceChildren(svg(I.check),'Tilføjet · '+where);
  };
  q.addEventListener('input',()=>{DRAFT.text=q.value;if(!q.value.trim())draftClear();draw()});
  q.addEventListener('keydown',e=>{if(e.key==='Enter'&&!e.isComposing){e.preventDefault();if(q.value.trim())submit();else q.blur()}});
  q.addEventListener('paste',e=>{ // en hel liste åbnes i arket, hvor hver linje bliver til en opgave
    const s=(e.clipboardData||{getData:()=>''}).getData('text');if(!/\S\s*\n\s*\S/.test(s))return;
    e.preventDefault();openTask(null);const ta=$('#sheet textarea');ta.value=s.trim();ta.dispatchEvent(new Event('input'));
  });
  add.addEventListener('pointerdown',e=>e.preventDefault()); // behold tastaturet, så man kan skrive den næste
  add.addEventListener('click',()=>{submit();q.focus()});
  draw();
  return h('div',{class:'panel composer'},h('div',{class:'qarow'},q,mic,add),chips,said);
}

/* ---------- Ugens overblik ---------- */
function doneOn(day){let n=0;for(const t of DB.tasks)n+=t.kind==='chore'?t.log.filter(x=>x.slice(0,10)===day).length:t.done&&(t.doneAt||'').slice(0,10)===day?1:0;return n}
function weekCard(){
  const T=today(),mon=mondayOf(T),days=Array.from({length:7},(_,i)=>addDays(mon,i)),ns=days.map(d=>d>T?0:doneOn(d));
  const sum=ns.reduce((a,b)=>a+b,0);if(!sum)return null;
  let prev=0;for(let d=addDays(mon,-7);d<=addDays(T,-7);d=addDays(d,1))prev+=doneOn(d);
  const top=Math.max(...ns,3);
  return h('div',{class:'panel week'},h('h2',null,'Klaret i denne uge',h('span',{class:'n'},sum)),
    h('div',{class:'wbars',role:'img','aria-label':days.map((d,i)=>WD[dt(d).getDay()]+' '+ns[i]).join(', ')},
      days.map((d,i)=>h('div',{class:d===T?'now':d>T?'next':''},h('b',null,ns[i]||''),h('i',{style:{height:(ns[i]?12+ns[i]/top*36:3)+'px'}}),h('small',null,WD[dt(d).getDay()].slice(0,3))))),
    prev&&sum>prev?h('small',{class:'ok'},(sum-prev)+' flere end på samme tid i sidste uge'):null);
}

function soundPanel(){
  const b=h('button',{class:'btn',role:'switch','aria-checked':String(soundOn()),onclick:()=>{
    try{localStorage.setItem(SOUND,soundOn()?'0':'1')}catch(e){}
    b.textContent=soundOn()?'Lyd er slået til':'Lyd er slået fra';b.setAttribute('aria-checked',String(soundOn()));chime(SND.test)}},soundOn()?'Lyd er slået til':'Lyd er slået fra');
  return h('div',{class:'panel'},h('h2',null,'Når du krydser af'),h('small',null,'En kort, svag lyd, når noget er klaret. Gælder kun denne enhed.'),b);
}
