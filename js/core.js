/* Jarvis: datamodel, datoer og tolkning af dansk tekst. Ingen afhængigheder. */
'use strict';

/* ---------- Datoer ---------- */
const pad=n=>String(n).padStart(2,'0');
const iso=d=>d.getFullYear()+'-'+pad(d.getMonth()+1)+'-'+pad(d.getDate());
const dt=s=>new Date(s+'T12:00');
const today=()=>iso(new Date());
const addDays=(s,n)=>{const d=dt(s);d.setDate(d.getDate()+n);return iso(d)};
const addMonths=(s,n)=>{const d=dt(s),day=d.getDate();d.setDate(1);d.setMonth(d.getMonth()+n);d.setDate(Math.min(day,new Date(d.getFullYear(),d.getMonth()+1,0).getDate()));return iso(d)};
const diff=(a,b)=>Math.round((dt(b)-dt(a))/864e5); // b - a i dage
const isDay=v=>/^\d{4}-\d\d-\d\d$/.test(v||'')&&!isNaN(dt(v));
const isTime=v=>/^\d\d:\d\d$/.test(v||'');
const mondayOf=s=>addDays(s,-((dt(s).getDay()+6)%7));
const mins=t=>isTime(t)?+t.slice(0,2)*60+ +t.slice(3):null;
const hhmm=m=>pad(Math.floor(m/60)%24)+':'+pad(m%60);
const WD=['søndag','mandag','tirsdag','onsdag','torsdag','fredag','lørdag'];
const MO=['januar','februar','marts','april','maj','juni','juli','august','september','oktober','november','december'];
const fmtDay=s=>dt(s).toLocaleDateString('da-DK',{weekday:'long',day:'numeric',month:'long'});
const fmtShort=s=>dt(s).toLocaleDateString('da-DK',{day:'numeric',month:'short'});
const weekNo=s=>{const d=dt(mondayOf(s));d.setDate(d.getDate()+3);const y=new Date(d.getFullYear(),0,4);return 1+Math.round((d-y)/864e5/7+((y.getDay()+6)%7-3)/7)};
function relDay(s){
  const n=diff(today(),s);
  if(n===0)return 'i dag';if(n===1)return 'i morgen';if(n===-1)return 'i går';
  if(n<0)return -n+' dage siden';if(n<7)return WD[dt(s).getDay()];
  return fmtShort(s);
}
/* Danske helligdage og de dage, hvor meget er lukket. Påsken flytter sig, og resten følger den. '' når det er en almindelig dag. */
const easter=y=>{const a=y%19,b=y/100|0,c=y%100,d=(19*a+b-(b/4|0)-((b-((b+8)/25|0)+1)/3|0)+15)%30,e=(32+2*(b%4)+2*(c/4|0)-d-c%4)%7,f=d+e-7*((a+11*d+22*e)/451|0)+114;return y+'-'+pad(f/31|0)+'-'+pad(f%31+1)};
const FIXED_HOLI={'01-01':'nytårsdag','06-05':'grundlovsdag','12-24':'juleaften','12-25':'1. juledag','12-26':'2. juledag','12-31':'nytårsaften'};
const EASTER_HOLI={'-3':'skærtorsdag','-2':'langfredag','0':'påskedag','1':'2. påskedag','39':'Kristi himmelfartsdag','49':'pinsedag','50':'2. pinsedag'};
const holiday=s=>FIXED_HOLI[s.slice(5)]||EASTER_HOLI[diff(easter(+s.slice(0,4)),s)]||'';
const uid=()=>Math.random().toString(36).slice(2,9)+Date.now().toString(36).slice(-4);

/* ---------- Gentagelse ---------- */
const UNIT={d:['dag','dage'],w:['uge','uger'],m:['måned','måneder']};
const stepDate=(s,every,unit)=>unit==='m'?addMonths(s,every):addDays(s,every*(unit==='w'?7:1));
const unitDays=u=>u==='w'?7:u==='m'?30:1;
function everyText(c){
  if(!c)return '';
  if(c.times)return c.times+' gange om ugen';
  if(c.every===1)return c.unit==='d'?'hver dag':c.unit==='w'?'hver uge':'hver måned';
  if(c.every===2)return c.unit==='d'?'hver anden dag':c.unit==='w'?'hver anden uge':'hver anden måned';
  return 'hver '+c.every+'. '+UNIT[c.unit][0];
}

/* ---------- Datamodel ----------
   goal: {id,name,desc,deadline,color,created,archived,rating,parent,top,felt,won,life,board}  rating: {from,to} eller false, se js/rating.js
         parent: det større mål, det er et delmål af. top: man har selv taget det ud, så Jarvis lægger det ikke tilbage
         felt: årstal, når det bare er en ting, man vil nå i det år ("Tage i biografen alene"). won: ISO-tid, da målet blev nået
         life: true/false, når man selv har valgt, om målet er en livsstil, der aldrig bliver færdig. Ellers afgør isLife det
         board: skrevet på pladen, så målet bliver stående dér, også når det er et undermål
   task: {id,title,kind:'once'|'chore',goals:[id],date,time,dur,note,prio,created,
          once:  done, doneAt, fixed (hører til dagen; mangler den, gættes der), moved {from,to,on,n,seen,why} når Jarvis har rykket den,
                picked: den dag, Jarvis selv valgte. Er den lig date, må Jarvis flytte den igen
          weight: betydning 1-3, sat af en selv eller Claude. Mangler den, regner js/vurder.js den ud
          chore: every, unit:'d'|'w'|'m', anchor:'done'|'fixed', start, log:[ISO-tid],
                 times: 2-6 gange om ugen på frie dage. Så er every 1 og unit 'w' */
const KEY='jarvis-data';
const COLORS=['#3fd0ff','#5b8cff','#3cf2c4','#ffb547','#ff6b8b','#b48cff','#7ee081','#ff8f5a'];
const DB={v:1,goals:[],tasks:[],wishes:[],settings:{name:''}};
/* settings: {name, memory:[{id,text,on}] det Jarvis ved om en, quiet:{forslag:dato} "ikke nu" til og med datoen, may:{ting:false} det Jarvis ikke må,
   map:{at,sig,topics:[{name,keys}],ties:[{a,b,why}],tiny:[nøgler på det, der næsten intet siger],life:[nøgler på mål, der er en livsstil]} hvordan tingene hænger sammen, se js/grene.js}
   Tomme felter udelades, så en enhed uden dem ikke ser ud til at have slettet dem. */
function normMap(m){ // -> null, hvis der ikke er et kort
  if(!m||typeof m!=='object'||typeof m.at!=='string'||!m.at)return null;
  const list=v=>Array.isArray(v)?v:[],isKey=k=>typeof k==='string'&&/^[gftw]:./.test(k),seen=new Set();
  return {at:m.at.slice(0,30),sig:String(m.sig||'').slice(0,40),
    topics:list(m.topics).map(t=>({name:String(t&&t.name||'').trim().slice(0,28),keys:list(t&&t.keys).filter(isKey)})).filter(t=>t.name&&t.keys.length&&!seen.has(t.name.toLowerCase())&&seen.add(t.name.toLowerCase())).slice(0,8),
    ...(list(m.tiny).some(isKey)?{tiny:[...new Set(list(m.tiny).filter(isKey))].slice(0,300)}:{}),
    ...(list(m.life).some(isKey)?{life:[...new Set(list(m.life).filter(isKey))].slice(0,60)}:{}),
    ties:list(m.ties).filter(t=>t&&isKey(t.a)&&isKey(t.b)&&t.a!==t.b).map(t=>({a:t.a,b:t.b,why:String(t.why||'').trim().slice(0,90)})).slice(0,150)};
}
/* week: {at: mandagen i ugen, text, next:[{title,day,goal}], seen, log:[{at,text}]} ugens tilbageblik og det, de sidste uger viste, se js/uge.js */
function normWeek(w){
  if(!w||typeof w!=='object'||!isDay(w.at))return null;
  const list=v=>Array.isArray(v)?v:[];
  return {at:w.at,text:String(w.text||'').trim().slice(0,900),next:list(w.next).filter(x=>x&&String(x.title||'').trim()&&isDay(x.day)).map(x=>({title:String(x.title).trim().slice(0,200),day:x.day,goal:String(x.goal||'')})).slice(0,3),seen:!!w.seen,
    log:list(w.log).filter(x=>x&&isDay(x.at)&&x.text).map(x=>({at:x.at,text:String(x.text).trim().slice(0,240)})).sort((a,b)=>a.at<b.at?-1:1).slice(-8)};
}
/* apps: [{id,name,url}] ens egne apps, sky: id på ønskelisten hos Ønskeskyen, skyIn: de ønsker, der har været lagt ind, se js/apps.js */
const FLYTTET={ // to af appsne boede på claude.ai og har nu deres egen side samme sted som Jarvis
  'https://claude.ai/artifact/R3kQUvmwY8xdNt7obu7uSa':'https://bertramsandhesselholdt.github.io/stund/traening/',
  'https://claude.ai/artifact/Xp1vkUMf14EDNXtdTebR7P':'https://bertramsandhesselholdt.github.io/garderobe-/'};
function normApp(a){
  const name=String(a&&a.name||'').replace(/\s+/g,' ').trim().slice(0,60);let url='';
  try{const u=new URL(String(a&&a.url||'').trim());if(u.protocol==='https:')url=(FLYTTET[u.origin+u.pathname]||u.href).slice(0,2000)}catch(e){}
  return name&&url?{id:String(a.id||uid()),name,url}:null;
}
function normSettings(s){
  s=s&&typeof s==='object'?s:{};
  const {memory,quiet,may,map,ude,week,apps,sky,skyIn,...rest}=s,o={...rest,name:String(s.name||'').slice(0,120)},seen=new Set();
  const mem=(Array.isArray(memory)?memory:[]).filter(m=>m&&typeof m.text==='string'&&m.text.trim()&&m.id&&!seen.has(String(m.id))&&seen.add(String(m.id)))
    .map(m=>({id:String(m.id),text:m.text.trim().slice(0,500),on:isDay(m.on)?m.on:today()})).slice(-200);
  const q=Object.entries(quiet&&typeof quiet==='object'?quiet:{}).filter(([,d])=>isDay(d)&&d>=today());
  const no=Object.entries(may&&typeof may==='object'?may:{}).filter(([,v])=>v===false);
  if(mem.length)o.memory=mem;if(q.length)o.quiet=Object.fromEntries(q);if(no.length)o.may=Object.fromEntries(no);
  const kort=normMap(map);if(kort)o.map=kort;
  const uge=normWeek(week);if(uge)o.week=uge;
  const links=new Set(),mine=(Array.isArray(apps)?apps:[]).map(normApp).filter(a=>a&&!links.has(a.url)&&links.add(a.url)).slice(0,30);
  if(mine.length)o.apps=mine;if(typeof sky==='string'&&/^[\w-]{6,40}$/.test(sky)){o.sky=sky;const ids=[...new Set((Array.isArray(skyIn)?skyIn:[]).filter(x=>/^sky-[\w-]{1,60}$/.test(x)))].slice(-1000);if(ids.length)o.skyIn=ids}
  return o;
}
/* Den prøve, Claude skal bruge, når den lægger noget under et mål. Den samme i alle spørgsmål. */
const GOAL_RULE=`Prøv sådan: "Når personen har købt eller gjort det her, er målet så kommet tættere på?" Kun ved et klart ja hører tingen til målet. Er du i tvivl, så lad være. De fleste køb hører ikke til noget mål, og det er helt i orden.
Et mål om udseende eller krop handler om selve kroppen: hud, hår, skæg, tænder, form og holdning. Tøj, hue, pandebånd, smykker, ur og parfume hører ikke til det, medmindre målet selv nævner tøj eller stil. Udstyr til træning, fx løbesko, hører til et mål om træning.`;
/* wish: {id,title,price,est,url,note,goals:[id],prio,created,got,gotAt} */
/* est: Jarvis' skøn over prisen, når den ikke er kendt. 0 betyder, at den ikke kunne skønnes, så der ikke spørges igen */
function normWish(w){
  if(!w||typeof w.title!=='string'||!w.title.trim())return null;
  const url=String(w.url||'').trim();
  return {id:String(w.id||uid()),title:w.title.trim().slice(0,300),price:Math.max(0,Math.round(+w.price||0)),
    url:/^https?:\/\//i.test(url)?url.slice(0,2000):'',note:String(w.note||'').slice(0,4000),
    goals:Array.isArray(w.goals)?[...new Set(w.goals.map(String))]:[],...(!Math.round(+w.price||0)&&Number.isInteger(w.est)&&w.est>=0&&w.est<1e6?{est:w.est}:{}),...(w.loose===true&&!(w.goals||[]).length?{loose:true}:{}),prio:[0,1,2].includes(+w.prio)?+w.prio:0,
    created:isDay(w.created)?w.created:today(),got:!!w.got,gotAt:w.got&&typeof w.gotAt==='string'?w.gotAt:'',
    ...(w.ai&&typeof normAI==='function'&&normAI(w.ai)?{ai:normAI(w.ai)}:{})};
}

const isTimes=n=>Number.isInteger(n)&&n>=2&&n<=6;
const isYear=n=>Number.isInteger(n)&&n>=2020&&n<=2100;
const boardYear=()=>{const T=today();return +T.slice(0,4)+(T.slice(5)>='12-25'?1:0)}; // sidst i december handler "i år" om det nye år
const isElo=n=>Number.isInteger(n)&&n>=100&&n<=3500;
function normGoal(g){
  if(!g||typeof g.name!=='string'||!g.name.trim())return null;
  return {id:String(g.id||uid()),name:g.name.trim().slice(0,120),desc:String(g.desc||'').slice(0,2000),
    deadline:isDay(g.deadline)?g.deadline:'',color:/^#[0-9a-f]{6}$/i.test(g.color||'')?g.color:COLORS[0],
    created:isDay(g.created)?g.created:today(),archived:!!g.archived,
    ...(g.parent&&String(g.parent)!==String(g.id||'')?{parent:String(g.parent)}:g.top===true?{top:true}:{}),
    ...(isYear(g.felt)?{felt:g.felt}:{}),...(typeof g.won==='string'&&isDay(g.won.slice(0,10))?{won:g.won}:{}),...(typeof g.life==='boolean'?{life:g.life}:{}),
    ...(b=>typeof b==='boolean'?{board:b}:{})(g.board??(g.parent&&(g.created==='2026-12-31'||g.created==='2027-01-01')||undefined)), // de to dage blev det ikke gemt, og målene forsvandt fra pladen
    ...(g.rating===false?{rating:false}:g.rating&&isElo(g.rating.from)&&isElo(g.rating.to)&&g.rating.from<g.rating.to?{rating:{from:g.rating.from,to:g.rating.to}}:{})};
}
function normTask(t){
  if(!t||typeof t.title!=='string'||!t.title.trim())return null;
  const o={id:String(t.id||uid()),title:t.title.trim().slice(0,300),kind:t.kind==='chore'?'chore':'once',
    goals:Array.isArray(t.goals)?[...new Set(t.goals.map(String))]:[],
    date:isDay(t.date)?t.date:'',time:isTime(t.time)?t.time:'',dur:Math.max(0,Math.min(720,+t.dur||0)),
    note:String(t.note||'').slice(0,4000),prio:[0,1,2].includes(+t.prio)?+t.prio:0,created:isDay(t.created)?t.created:today()};
  if([1,2,3].includes(t.weight))o.weight=t.weight;
  if(t.loose===true&&!o.goals.length)o.loose=true; // man har selv taget den af et mål, så Jarvis lægger den ikke tilbage
  if(o.kind==='chore'){
    o.every=Math.max(1,Math.min(365,Math.round(+t.every)||1));o.unit='dwm'.includes(t.unit)&&t.unit?t.unit:'w';
    o.anchor=t.anchor==='fixed'?'fixed':'done';o.start=isDay(t.start)?t.start:(o.date||today());
    o.log=(Array.isArray(t.log)?t.log:[]).filter(x=>typeof x==='string'&&isDay(x.slice(0,10))).sort();
    if(isTimes(t.times)){o.times=t.times;o.every=1;o.unit='w';o.anchor='done'}
    if(isDay(t.next))o.next=t.next;
    delete o.date; // gøremål har en udregnet næste dato
  }else{o.done=!!t.done;o.doneAt=o.done&&typeof t.doneAt==='string'?t.doneAt:'';
    if(typeof t.fixed==='boolean')o.fixed=t.fixed;
    const m=t.moved;if(m&&isDay(m.from)&&isDay(m.to))o.moved={from:m.from,to:m.to,on:isDay(m.on)?m.on:today(),n:Math.max(0,Math.min(99,Math.round(+m.n||0))),seen:!!m.seen,...(m.why==='fuld'?{why:'fuld'}:{})};
    if(isDay(t.picked)&&t.picked===o.date)o.picked=t.picked;
  }
  return o;
}
function loadDB(){
  let raw=null;try{raw=JSON.parse(localStorage.getItem(KEY))}catch(e){}
  if(raw&&typeof raw==='object'){
    DB.goals=(raw.goals||[]).map(normGoal).filter(Boolean);
    const ids=new Set(DB.goals.map(g=>g.id));
    DB.tasks=(raw.tasks||[]).map(normTask).filter(Boolean);
    DB.tasks.forEach(t=>t.goals=t.goals.filter(id=>ids.has(id)));
    DB.wishes=(raw.wishes||[]).map(normWish).filter(Boolean);
    DB.wishes.forEach(w=>w.goals=w.goals.filter(id=>ids.has(id)));
    DB.settings=normSettings(raw.settings);
  }
  return DB;
}
function saveDB(){try{localStorage.setItem(KEY,JSON.stringify(DB));return true}catch(e){return false}}

/* ---------- Gøremål: næste gang og læring ---------- */
/* "5 gange om ugen": hvor mange gange man skal være nået til efter ugedag i (mandag er 0), når de fordeles jævnt */
const paceAt=(n,i)=>Math.ceil(n*(i+1)/7);
const weekHits=(t,d=today())=>{const a=mondayOf(d),b=addDays(a,7);return new Set(t.log.map(x=>x.slice(0,10)).filter(x=>x>=a&&x<b)).size};
function timesDue(t){ // den næste dag, der skal til for at følge med. Den bliver aldrig bagud, for ugen starter forfra
  const T=today(),mon=mondayOf(T),n=weekHits(t);
  if(t.next&&t.next>=T&&t.next>=lastDone(t))return t.next;
  if(t.start>T&&!lastDone(t))return t.start;
  if(n<t.times)for(let i=diff(mon,T)+(lastDone(t)===T?1:0);i<7;i++)if(paceAt(t.times,i)>n)return addDays(mon,i);
  return addDays(mon,7);
}
function nextTime(t,d){ // gangen efter d
  if(!t.times)return stepDate(d,t.every,t.unit);
  for(let i=0;i<7;i++){d=addDays(d,1);const w=(dt(d).getDay()+6)%7;if(paceAt(t.times,w)>(w?paceAt(t.times,w-1):0))break}
  return d;
}
const often=t=>t.kind==='chore'&&(t.unit==='d'&&t.every===1||t.times>=5); // så tit, at det ikke skal fylde på hver dag i kalenderen
const lastDone=t=>t.log&&t.log.length?t.log[t.log.length-1].slice(0,10):'';
function due(t){ // dato hvor opgaven skal gøres ('' = ingen dato)
  if(t.kind!=='chore')return t.date;
  if(t.times)return timesDue(t);
  const last=lastDone(t);
  if(t.next&&t.next>=last)return t.next; // flyttet i kalenderen
  if(!last)return t.start;
  if(t.anchor==='done')return stepDate(last,t.every,t.unit);
  let d=t.start,i=0; // fast rytme: første dato efter sidst udført
  while(d<=last&&i++<2000)d=stepDate(d,t.every,t.unit);
  return d;
}
function occurrences(t,from,to){ // gøremålets datoer i et tidsrum. Kun den første er "rigtig", resten er fremskrivninger
  const out=[];let d=due(t),i=0;
  for(;d&&d<=to&&i<400;i++,d=nextTime(t,d))if(d>=from)out.push({date:d,ghost:i>0});
  return out;
}
function doneToday(t){return t.kind==='chore'?lastDone(t)===today():t.done&&(t.doneAt||'').slice(0,10)===today()}
function sinceText(t){const l=lastDone(t);if(!l)return 'ikke gjort endnu';const n=diff(l,today());return n===0?'gjort i dag':n===1?'gjort i går':n+' dage siden'}
const median=a=>{const s=[...a].sort((x,y)=>x-y),m=s.length>>1;return s.length%2?s[m]:(s[m-1]+s[m])/2};
function learned(t){ // forslag til interval ud fra hvornår det faktisk bliver gjort
  if(t.kind!=='chore'||t.times||t.log.length<4)return null;
  const days=[...new Set(t.log.map(x=>x.slice(0,10)))];
  const gaps=[];for(let i=1;i<days.length;i++)gaps.push(diff(days[i-1],days[i]));
  const g=gaps.slice(-6).filter(x=>x>0);if(g.length<3)return null;
  const real=Math.round(median(g)),set=t.every*unitDays(t.unit);
  if(Math.abs(real-set)<Math.max(1,set*.15))return null;
  const c=real%7===0&&real>=14?{every:real/7,unit:'w'}:real%30===0?{every:real/30,unit:'m'}:{every:real,unit:'d'};
  return {...c,days:real};
}
function habitTime(t){ // hvornår på ugen og dagen gøremålet plejer at blive gjort
  const ts=t.log.filter(x=>x.length>10).slice(-10);if(ts.length<3)return null;
  const wd={},part={};
  ts.forEach(x=>{const d=new Date(x);wd[d.getDay()]=(wd[d.getDay()]||0)+1;const h=d.getHours(),p=h<12?'formiddag':h<17?'eftermiddag':'aften';part[p]=(part[p]||0)+1});
  const top=o=>Object.entries(o).sort((a,b)=>b[1]-a[1])[0];
  const [w,wn]=top(wd),[p,pn]=top(part);
  if(wn<ts.length*.5&&pn<ts.length*.5)return null;
  return (wn>=ts.length*.5?WD[w]+' ':'')+(pn>=ts.length*.5?p:'');
}

/* ---------- Delmål ---------- */
function parentOf(g,goals=DB.goals){ // det mål, g ligger under, eller null. To enheder kan have lavet en ring, og så ligger det første i den øverst
  const up=x=>x.parent&&goals.find(y=>y.id===x.parent&&!y.archived)||null,p=up(g),seen=[g];let x=p;
  while(x&&!seen.includes(x)){seen.push(x);x=up(x)}
  return x===g&&seen.every(y=>y.id>=g.id)?null:p;
}
const onBoard=(g,goals=DB.goals)=>!g.archived&&(!!g.felt||g.board===true||!parentOf(g,goals)); // et undermål står også på pladen, når det er skrevet dér
const goalsAbove=(g,goals=DB.goals)=>{const out=[];for(let p=parentOf(g,goals);p&&!out.includes(p);p=parentOf(p,goals))out.push(p);return out};
const subGoals=(g,goals=DB.goals)=>goals.filter(x=>!x.archived&&parentOf(x,goals)===g);
const goalTree=(goals=DB.goals)=>{const out=[],add=g=>{if(!out.includes(g)){out.push(g);subGoals(g,goals).forEach(add)}};goals.filter(g=>!parentOf(g,goals)).forEach(add);return [...out,...goals.filter(g=>!out.includes(g))]}; // delmål lige efter det mål, de hører til
/* ---------- Mål: fremdrift ---------- */
/* En livsstil er noget, man bliver ved med, fx "Lære at kede mig". Den har ingen procent og bliver ikke færdig.
   Har man ikke selv valgt, afgør navnet det, og ellers Claude (settings.map.life). Et tal eller en deadline betyder, at målet kan nås. */
const LIFE=new RegExp('livsstil|hygiejne'+E0()+'|(?:^|\\s)(?:gode|sunde|bedre|sundere)\\s+\\S*vaner|som\\s+muligt\\s*$'+
  '|^(?:lære?|øve?\\s+mig\\s+i|blive?\\s+(?:bedre|god)\\s+til)\\s+at\\s+(?:kede|slappe|hvile|nyde|være|leve|mærke|acceptere|lytte|sige|holde\\s+af|elske|tage\\s+det|stresse|give\\s+slip|prioritere|koncentrere|fokusere|sætte\\s+grænser)'+E0()+
  '|^(?:leve?|spise?|sove?|drikke?|bevæge?|være?)\\s+(?:\\S+\\s+)?(?:sundt|sundere|bedre|godt|mere|mindre|nok|grønnere|roligere|gladere)'+E0()+
  '|^(?:(?:få|have)\\s+)?(?:mere|mindre|bedre)\\s+(?:\\S*søvn|skærmtid|energi|ro|overskud|motion|stress|balance|tålmodighed)'+E0()+'|^holde?\\s+.+\\s(?:rent?|ryddeligt?|i\\s+orden|ved\\s+lige|i\\s+form)\\s*$','i');
function E0(){return '(?![0-9a-zæøå])'}
function isLife(g){
  if(g.won||g.felt||typeof ratingGoal==='function'&&ratingGoal(g))return false;
  if(typeof g.life==='boolean')return g.life;
  return !g.deadline&&!/\d/.test(g.name)&&(LIFE.test(g.name)||!g.board&&((DB.settings.map||{}).life||[]).includes('g:'+g.id));
}
function lifeWeek(g){ // de seneste 7 dage, i dag sidst: blev der gjort noget for målet eller dets undermål?
  const ids=[g,...DB.goals.filter(x=>goalsAbove(x).includes(g))].map(x=>x.id),ts=DB.tasks.filter(t=>t.goals.some(id=>ids.includes(id)));
  const on=new Set(ts.flatMap(t=>t.kind==='chore'?t.log:t.done?[t.doneAt||'']:[]).map(x=>x.slice(0,10)));
  return {any:ts.length>0,days:Array.from({length:7},(_,i)=>on.has(addDays(today(),i-6)))};
}
/* Hvor meget af et gøremål der er gjort de seneste 4 uger (eller én gang, hvis det er sjældnere). Et nyt gøremål starter på 0. */
function choreScore(t){
  const step=t.every*unitDays(t.unit),span=t.times?28:Math.max(28,step),want=t.times?t.times*4:Math.max(1,Math.round(span/step)),from=addDays(today(),-span);
  return {did:Math.min(want,new Set(t.log.map(x=>x.slice(0,10)).filter(d=>d>from&&d<=today())).size),want};
}
function goalStats(g){
  const ts=DB.tasks.filter(t=>t.goals.includes(g.id));
  const once=ts.filter(t=>t.kind==='once'),chores=ts.filter(t=>t.kind==='chore');
  const done=once.filter(t=>t.done).length;
  const scores=chores.map(choreScore),sum=k=>scores.reduce((a,s)=>a+s[k],0);
  const parts=[];if(once.length)parts.push(done/once.length);if(chores.length)parts.push(scores.reduce((a,s)=>a+s.did/s.want,0)/chores.length);
  const all=subGoals(g).map(x=>goalStats(x)),any=all.some(s=>s.won),subs=all.filter(s=>!s.life&&(s.counts||any));if(subs.length)parts.push(subs.reduce((a,s)=>a+s.pct,0)/subs.length/100); // delmålene tæller med, når der er noget at måle på
  const r=typeof ratingGoal==='function'?ratingGoal(g):null; // skakmål følger ratingen, ikke opgaverne
  const life=isLife(g),pct=g.won?100:life?0:r?ratingPct(r,Rate.now):parts.length?Math.round(parts.reduce((a,b)=>a+b,0)/parts.length*100):0;
  return {ts,once,chores,done,did:sum('did'),want:sum('want'),pct,life,won:!!g.won,counts:!!(r||parts.length||g.won||g.felt),rating:r,left:g.deadline?diff(today(),g.deadline):null};
}
const goalById=id=>DB.goals.find(g=>g.id===id);
const taskColor=t=>{const g=t.goals.map(goalById).find(Boolean);return g?g.color:'#8d8a99'}; // grå (NOGOAL i tema.js), når opgaven ikke hører til et mål

/* ---------- Dansk tekst -> opgave ----------
   "Støvsug hver 2. uge #lejlighed", "Ring til tandlægen i morgen kl 10", "Løb 30 min hver mandag" */
const E='(?![0-9a-zæøå])',S='(?:^|\\s)';
const NUMW={en:1,et:1,to:2,tre:3,fire:4,fem:5,seks:6,syv:7,otte:8,ni:9,ti:10,elleve:11,tolv:12,tretten:13,fjorten:14,femten:15,seksten:16,sytten:17,atten:18,nitten:19,tyve:20,tredive:30,anden:2,andet:2,tredje:3,fjerde:4};
const ORDW={};'første anden tredje fjerde femte sjette syvende ottende niende tiende ellevte tolvte trettende fjortende femtende sekstende syttende attende nittende tyvende enogtyvende toogtyvende treogtyvende fireogtyvende femogtyvende seksogtyvende syvogtyvende otteogtyvende niogtyvende tredivte enogtredivte'.split(' ').forEach((w,i)=>ORDW[w]=i+1);
const unitOf=w=>/^dag/i.test(w)?'d':/^uge/i.test(w)?'w':'m';
const nextWd=(w,allowToday)=>{const n=(w-dt(today()).getDay()+7)%7;return addDays(today(),n===0&&!allowToday?7:n)};
function parseText(raw,goals=[],dayOnly=false){ // dayOnly: tag kun datoen ud, så "5 km under 25 min" bliver stående i et mål
  let text=' '+String(raw||'').replace(/\s+/g,' ').trim()+' ';
  const r={title:'',date:'',time:'',dur:0,chore:null,goals:[],found:[]};
  let off=dayOnly;
  const take=(re,fn)=>{const m=!off&&text.match(re);if(m){text=text.replace(m[0],' ');fn(m)}return m};
  const wdRe=WD.join('|');
  // mål: #navn
  text=text.replace(/#([0-9a-zæøå_-]+)/gi,(all,tag)=>{
    const k=tag.toLowerCase().replace(/[_-]/g,'');
    const g=goals.find(g=>g.name.toLowerCase().replace(/\s+/g,'').startsWith(k))||goals.find(g=>g.name.toLowerCase().replace(/\s+/g,'').includes(k));
    if(g){r.goals.push(g.id);return ' '}return all;
  });
  // gentagelse
  const chore=(every,unit,anchor='done',start='')=>{r.chore={every:Math.max(1,every),unit,anchor};if(start)r.date=start};
  const perWeek=w=>{const n=+w||NUMW[w.toLowerCase()]||1;if(n>=7)chore(1,'d');else{chore(1,'w');if(n>1)r.chore.times=n}},NW='(\\d+|en|én|to|tre|fire|fem|seks|syv)';
  take(new RegExp(S+'(?:(?:i|på)\\s+)?'+NW+'\\s+(?:ud\\s+)?af\\s+(?:ugens\\s+)?(?:7|syv)\\s+dage(?:\\s+(?:om|i)\\s+ugen)?'+E,'i'),m=>perWeek(m[1]))||
  take(new RegExp(S+'(?:på\\s+)?'+NW+'\\s*(?:gange?|x|dage?)\\s*(?:(?:om|i)\\s+ugen|(?:hver|per|pr\\.?)\\s+uge|ugentligt)'+E,'i'),m=>perWeek(m[1]))||
  take(new RegExp(S+'hver\\s+(\\d+)\\.?\\s*('+wdRe+')'+E,'i'),m=>chore(+m[1],'w','fixed',nextWd(WD.indexOf(m[2].toLowerCase()),true)))||
  take(new RegExp(S+'hver\\s+(anden|andet)\\s+('+wdRe+')'+E,'i'),m=>chore(2,'w','fixed',nextWd(WD.indexOf(m[2].toLowerCase()),true)))||
  take(new RegExp(S+'(?:hver|om)\\s+('+wdRe+')(?:en)?'+E,'i'),m=>chore(1,'w','fixed',nextWd(WD.indexOf(m[1].toLowerCase()),true)))||
  take(new RegExp(S+'hver\\s+(\\d+|anden|andet|tredje|fjerde)\\.?\\s*(dag|dage|uge|uger|måned|måneder)'+E,'i'),m=>chore(+m[1]||NUMW[m[1].toLowerCase()],unitOf(m[2])))||
  take(new RegExp(S+'(?:hver|en gang om|1 gang om|én gang om)\\s+(dag|dagen|uge|ugen|måned|måneden)'+E,'i'),m=>chore(1,unitOf(m[1])))||
  take(new RegExp(S+'(dagligt|ugentligt|månedligt)'+E,'i'),m=>chore(1,unitOf(m[1].replace('lig',''))))||
  take(new RegExp(S+'(\\d+|to|tre|fire)\\s*(?:gange|x)\\s*(?:om|i)\\s+måneden'+E,'i'),m=>chore(Math.max(1,Math.round(30/(+m[1]||NUMW[m[1].toLowerCase()]))),'d'))||
  /\d/.test(text)&&take(new RegExp(S+'(?:om\\s+dagen|(?:per|pr\\.?)\\s+dag)'+E,'i'),()=>chore(1,'d')); // "2 liter vand om dagen"
  if(!off&&!r.chore&&/\smorgen\s+og\s+aften\s/i.test(text)&&!/\si\s+morgen\s+og\s/i.test(text))chore(1,'d'); // ordene bliver stående i titlen
  // tidspunkt og del af dagen: "klokken halv fire", "kvart over 2", "kl. 8 i aften"
  let part='';
  const partOf=w=>/^form/i.test(w)?'am':/^(efter|aften)/i.test(w)?'pm':'am';
  take(new RegExp(S+'hver\\s+(morgen|formiddag|eftermiddag|aften)'+E,'i'),m=>{part=partOf(m[1]);if(!r.chore)chore(1,'d')});
  text=text.replace(new RegExp('(\\s(?:i\\s+dag|i\\s+morgen|i\\s+overmorgen|'+wdRe+'))\\s+(tidlig|morgen|formiddag|eftermiddag|aften)'+E,'i'),(a,d,w)=>{part=partOf(w);return d})
    .replace(new RegExp(S+'i\\s+(formiddag|eftermiddag|aften)'+E,'i'),(a,w)=>{part=partOf(w);return ' i dag'});
  const at=(H,M)=>{ // "klokken 3" er om eftermiddagen, når der ikke er sagt andet
    const w=text.match(new RegExp(S+'om\\s+(morgenen|formiddagen|eftermiddagen|aftenen)'+E,'i'));
    if(w){part=partOf(w[1]);text=text.replace(w[0],' ')}
    if(H<12&&(part==='pm'||!part&&H>=1&&H<6))H+=12;
    if(H<24&&M<60)r.time=pad(H)+':'+pad(M);
  };
  const HN='\\d{1,2}|'+Object.keys(NUMW).filter(k=>NUMW[k]<13&&!/^and|^tred|^fjerd/.test(k)).join('|'),num=w=>+w||NUMW[w.toLowerCase()]||0;
  take(new RegExp(S+'(?:kl\\.?|klokken)?\\s*(halv|kvart\\s+over|kvart\\s+i)\\s+('+HN+')(?!\\s*(?:time|min|liter|kilo|kg))'+E,'i'),m=>{const n=num(m[2])*60+(/^halv/i.test(m[1])?-30:/over/i.test(m[1])?15:-15);at(Math.floor(n/60),n%60)})||
  take(/\s(?:kl\.?|klokken)\s*(\d{1,2})[.:](\d\d)(?!\d)/i,m=>{if(+m[1]<24&&+m[2]<60)r.time=pad(+m[1])+':'+m[2]})||
  take(new RegExp('\\s(?:kl\\.?|klokken)\\s*('+HN+')'+E,'i'),m=>/^0/.test(m[1])?r.time=pad(+m[1]%24)+':00':at(num(m[1]),0))||
  take(/\s(\d{1,2}):(\d\d)(?!\d)/,m=>{if(+m[1]<24&&+m[2]<60)r.time=pad(+m[1])+':'+m[2]});
  // varighed
  take(/\s(?:i\s+)?(\d+(?:[.,]\d+)?|en|et|halv(?:anden)?)\s*(min(?:utter)?|timer?|t)(?![0-9a-zæøå])/i,m=>{
    const n=m[1]==='halvanden'?1.5:m[1]==='halv'?.5:NUMW[m[1]]||parseFloat(m[1].replace(',','.'));
    r.dur=Math.round(/^t/i.test(m[2])?n*60:n);
  });
  off=false;
  // dato
  if(!r.date){
    const mon='jan(?:uar)?|feb(?:ruar)?|mar(?:ts)?|apr(?:il)?|maj|juni?|juli?|aug(?:ust)?|sep(?:t(?:ember)?)?|okt(?:ober)?|nov(?:ember)?|dec(?:ember)?';
    const ahead=(d,m,y)=>{if(m<0||m>11||d<1||d>31)return '';const yy=y?(y<100?2000+y:y):new Date().getFullYear();let x=iso(new Date(yy,m,d,12));if(+x.slice(8)!==d)return '';if(!y&&x<today())x=iso(new Date(yy+1,m,d,12));return x};
    const T=today(),W='(?:(?:senest|inden|før|til|på|fra|nu)\\s+)*',yr=dt(T).getFullYear();
    const monIx=w=>MO.findIndex(x=>x.startsWith(w.toLowerCase().slice(0,3)));
    const next=(m,d)=>ahead(d,m,0),endOf=d=>addDays(addMonths(d.slice(0,8)+'01',1),-1);
    const dayNo=d=>{let x=T.slice(0,8)+'01';for(let i=0;i<4;i++,x=addMonths(x,1)){const y=x.slice(0,8)+pad(d);if(d>0&&d<=+endOf(x).slice(8)&&y>=T)return y}return ''}; // "den 28." er den næste 28.
    const ORD=Object.keys(ORDW).join('|'),ord=w=>+w||ORDW[w.toLowerCase()]||0;
    const lateInWeek=mon=>{const f=addDays(mon,4);return f>=T?f:addDays(mon,6)};
    take(new RegExp(S+W+'i\\s+dag'+E+'|'+S+'hurtigst\\s+muligt'+E,'i'),()=>r.date=T)||
    take(new RegExp(S+W+'i\\s+overmorgen'+E,'i'),()=>r.date=addDays(T,2))||
    take(new RegExp(S+W+'i\\s+morgen'+E,'i'),()=>r.date=addDays(T,1))||
    // dag og måned: "5. januar", "den femte januar", "den 5. i første", "5/1"
    take(new RegExp(S+W+'(?:d\\.?\\s*|den\\s+)?(\\d{1,2}|'+ORD+')\\.?\\s*('+mon+')\\.?(?:\\s+(\\d{4}))?'+E,'i'),m=>r.date=ahead(ord(m[1]),monIx(m[2]),+m[3]))||
    take(new RegExp(S+W+'den\\s+(\\d{1,2}|'+ORD+')\\.?\\s+i\\s+(\\d{1,2}\\.?|'+ORD+')'+E,'i'),m=>r.date=ahead(ord(m[1]),ord(m[2].replace('.',''))-1,0))||
    take(new RegExp(S+W+'(?:d\\.?\\s*|den\\s+)?(\\d{1,2})[/.](\\d{1,2})(?:[/.-](\\d{2,4}))?'+E,'i'),m=>r.date=ahead(+m[1],+m[2]-1,+m[3]))||
    take(new RegExp(S+W+'(?:den|d\\.)\\s+(?:(\\d{1,2})\\.|(\\d{1,2}|'+ORD.replace('første|anden|','')+')(?=\\s*$))','i'),m=>r.date=dayNo(ord(m[1]||m[2])))||
    // højtider
    take(new RegExp(S+'(?:mellem\\s+jul\\s+og\\s+nytår|efter\\s+jul(?:en)?)'+E,'i'),()=>{const a=next(11,27);r.date=T.slice(5)>='12-28'?T:a})||
    take(new RegExp(S+'(?:inden|før)\\s+jul(?:en)?'+E,'i'),()=>r.date=next(11,23))||
    take(new RegExp(S+'(?:senest|inden|før|til|på)\\s+juleaften(?:sdag)?'+E,'i'),()=>r.date=next(11,24))||
    take(new RegExp(S+W+'(første|1\\.|anden|2\\.)\\s+juledag'+E,'i'),m=>r.date=next(11,/^(f|1)/i.test(m[1])?25:26))||
    take(new RegExp(S+'(?:(?:inden|før)\\s+nytår|(?:senest|inden|før|til|på)\\s+nytårsaften)'+E,'i'),()=>r.date=next(11,31))||
    take(new RegExp(S+'efter\\s+nytår'+E,'i'),()=>r.date=next(0,2))||
    take(new RegExp(S+'(?:inden|før|til)\\s+(sommer|efterår|vinter|forår)(?:en|et|ferien)?'+E,'i'),m=>r.date=next({s:5,e:8,v:11,f:2}[m[1][0].toLowerCase()],1))||
    // "om 14 dage", "om en uges tid", "om halvanden uge", "om et par dage"
    take(new RegExp(S+'om\\s+(?:cirka\\s+|ca\\.?\\s+)?(\\d+|et\\s+par|halvanden|'+Object.keys(NUMW).join('|')+')\\s+(dage?s?|uger?s?|måneders?|måneds?)(?:\\s+tid)?'+E,'i'),m=>{
      const w=m[1].toLowerCase(),n=/^et\s+par/.test(w)?2:w==='halvanden'?1.5:+w||NUMW[w],u=unitOf(m[2]);r.date=u==='m'&&n%1===0?addMonths(T,n):addDays(T,Math.floor(n*unitDays(u)))})||
    // uger og måneder: starten, midten og slutningen af dem
    take(new RegExp(S+W+'('+wdRe+')\\s+i\\s+næste\\s+uge'+E,'i'),m=>r.date=addDays(mondayOf(T),7+(WD.indexOf(m[1].toLowerCase())+6)%7))||
    take(new RegExp(S+'(?=(?:senest|inden|før|til|fra|i|sidst|midt|først|starten|begyndelsen|midten|slutningen|udgangen|næste|denne|uge\\s+\\d+)\\s)'+W+'(?:i\\s+)?(?:(starten|begyndelsen|midten|slutningen|udgangen)\\s+af\\s+|(sidst|midt|først)\\s+(?:på|i)\\s+)?(denne\\s+uge|ugen|næste\\s+uge|uge\\s+\\d{1,2}|denne\\s+måned|måneden|næste\\s+måned|(?:'+mon+'))'+E,'i'),m=>{
      const w=(m[1]||m[2]||'').toLowerCase(),p=m[3].toLowerCase(),late=/^(slut|udg|sidst)/.test(w),mid=/^mid/.test(w);
      if(/uge/.test(p)){
        let mo=mondayOf(T);const n=+(p.match(/\d+/)||[0])[0];
        if(/næste/.test(p))mo=addDays(mo,7);
        else if(n){if(n>53)return;let i=0;while(weekNo(mo)!==n&&i++<54)mo=addDays(mo,7)}
        r.date=late||!n&&!/næste/.test(p)&&!mid&&!w?lateInWeek(mo):addDays(mo,mid?2:0);
      }else{
        let a=/næste/.test(p)?addMonths(T.slice(0,8)+'01',1):/måned/.test(p)?T.slice(0,8)+'01':yr+'-'+pad(monIx(p)+1)+'-01';
        if(endOf(a)<T)a=addMonths(a,12);
        r.date=late||!w&&a<T?endOf(a):mid?a.slice(0,8)+'15':a;
      }
      if(r.date<T)r.date=T;
    })||
    take(new RegExp(S+W+'næste\\s+weekend'+E,'i'),()=>r.date=addDays(mondayOf(T),12))||
    take(new RegExp(S+W+'(?:i\\s+)?weekend(?:en)?'+E,'i'),()=>r.date=nextWd(6,true))||
    take(new RegExp(S+W+'(?:næste\\s+)?('+wdRe+')'+E,'i'),m=>r.date=nextWd(WD.indexOf(m[1].toLowerCase()),false));
  }
  if(r.date)r.found.push(r.date);
  let t=text.replace(/\s+/g,' ').trim().replace(/^[\s,;:.-]+/,'').replace(/^(?:husk(?:\s+at)?|jeg\s+skal|jeg\s+vil(?:\s+gerne)?|at)\s+/i,'').replace(/[\s,;:.-]+$/,'').replace(/\s+(?:på|til|den|kl|om|hver)$/i,'');
  r.title=t?t[0].toUpperCase()+t.slice(1):String(raw||'').trim();
  return r;
}

/* Det, man skriver i et dato- eller tidsfelt: "fredag", "5/1", "5-1-2027", "28", "om 14 dage" og "14", "1430", "halv tre" */
function parseDay(s){
  let v=String(s||'').trim().toLowerCase();if(!v)return '';
  v=v.replace(/^(\d{4})-(\d\d)-(\d\d)$/,'$3/$2/$1').replace(/^(\d{1,2})[\s.\-/]+(\d{1,2})(?:[\s.\-/]+(\d{4}|\d\d))?\.?$/,(a,d,m,y)=>d+'/'+m+(y?'/'+y:'')).replace(/^(?:den\s+)?(\d{1,2})\.?$/,'den $1.');
  const i=['søn','man','tir','ons','tor','fre','lør'].indexOf(v.replace('.',''));if(i>=0)v=WD[i];
  if(/^(ugen|weekend|juleaften|nytårsaften)$/.test(v)||MO.includes(v))v='til '+v;
  const p=parseText('x '+v);return p.title==='X'&&!p.chore?p.date:''; // er der noget tilbage, blev det ikke forstået
}
function parseClock(s){
  const v=String(s||'').trim().toLowerCase().replace(/^(?:kl\.?|klokken)\s*/,'').replace(/^(\d{1,2})(\d\d)$/,'$1:$2');if(!v)return '';
  const p=parseText('x kl '+v);return p.title==='X'?p.time:'';
}

/* Købeliste: "Køb mælk", "Skal købe løbesko 900 kr", "Jeg ønsker mig AirPods" */
const WISH_RE=/^\s*(?:(?:jeg\s+)?(?:skal\s+købe|ønsker\s+mig|vil\s+gerne\s+have(?!\s+(?:en\s+)?(?:ny\s+)?tid\s)|mangler)|husk\s+(?:at\s+)?(?:købe|køb)|køb\s*:|købe\s*:|køb|ønske\s*:)\s+/i;
const isWishText=s=>WISH_RE.test(s||'');
/* Kun en vare uden "køb" foran: "mælk og brød", "nye løbesko", "løbesko 900 kr" */
const GOODS=new RegExp('^(?:(?:en|et|ny|nyt|nye|bedre|flere|mere|lidt|\\d+(?:\\s*(?:x|stk\\.?|liter|l|kg|g|pk\\.?|pakker|poser|flasker|dåser))?|en\\s+pakke|en\\s+pose)\\s+)*(?:(?:rug|fransk|hav(?:re)?|sød|skummet|let|mini|toilet|køkken|hud|sol|ansigts|hånd|tand|løbe|fodbold|vinter|sommer|gaming|computer|telefon|mobil|protein|opvaske?|vaske?|hånd)-?)?(?:mælk|brød|smør|ost|æg|kaffe|te|sukker|mel|ris|pasta|kød|kylling|fisk|skinke|bacon|yoghurt|skyr|gryn|havregryn|frugt|æbler?|bananer?|tomater?|agurk|løg|kartofler|gulerødder|salat|juice|sodavand|cola|øl|vin|slik|chips|papir|sæbe|shampoo|balsam|creme|tandpasta|børster?|deodorant|tabs|pulver|batterier|pærer|sko|støvler|sneakers|bukser|jeans|jakke|trøje|t-shirts?|skjorte|sokker|strømper|undertøj|hue|handsker|taske|rygsæk|høretelefoner|hovedtelefoner|headset|oplader|kabel|skærm|tastatur|mus|computer|telefon|covere?|stol|lampe|pude|dyne|håndklæder?|vitaminer|kreatin)$','i');
/* Resten kendes på det sidste led: "eltandbørste", "sorte jeans", "ny cykelhjelm", "gave til mor". Ordene foran skal være kendte, så "vask cykelhjelm" stadig er en opgave. */
const GOODS_HEAD=new RegExp('^(?:|\\S*[a-zæøå-])(?:børster?|tandstikkere?|tandtråd|mundskyl|mundskyllevand|mundvand|plastre?|piller|panodil|ipren|tilskud|hjelme?|airpods|earpods|headsets?|covers?|opladere?|kabler|kabel|stik|adapter|powerbank|batteri|håndvægte?|kettlebells?|måtter?|elastikker|tights|leggings|flasker?|dunke?|creme[rn]?|serum|parfumer?|barberblade|barbermaskiner?|skrabere?|voks|gele|hårspray|tørrer|skriveborde?|sofaborde?|natborde?|stole?|sofa|seng|madras|reoler?|lamper?|mus|skærme?|tastaturer?|webcam|ure?|controllere?|konsol|playstation|xbox|nintendo|ipad|iphone|macbook|laptop|bærbar|printer|højttalere?|kamera|jakker?|jeans|t-shirts?|bukser|sokker|frakker?|trøjer|hoodies?|skjorter|boxershorts|shorts|underbukser|kasketter?|bælter?|solbriller|smykker?|armbånd|halskæder?|ringe|klipklapper|sandaler|sneakers|sko|støvler|kyllingebryst|oksekød|pålæg|laks|rejer|tun|peberfrugter?|avocado(?:er)?|broccoli|blomkål|spidskål|hvidkål|squash|spinat|champignoner?|citroner?|lime|appelsiner?|bær|jordbær|vindruer|nødder|mandler|rosiner|müsli|cornflakes|nutella|honning|ketchup|mayonnaise|krydderier|olivenolie|fløde|creme\\s+fraiche|is|kiks|rugbrød|boller|tortillas?|nudler|bønner|linser|kikærter|køkkenruller?|opvaskemiddel|vaskemiddel|skyllemiddel|rengøringsmiddel|opvasketabs|affaldsposer|fryseposer|bagepapir|servietter|stearinlys|pærer|skruer|søm|maling|værktøj|boremaskine|skakbræt|skakur|armbåndsur|vækkeur|smartwatch|bog|bøger|lommeregnere?|kuglepenne?|blyanter|notesbog|notesbøger|kalender|mapper?|gavepapir|gaver?|blomster|buketter?|elkedel|kaffemaskine|airfryer|blender|stegepander?|gryder?|knive|tallerkener|glas|kopper|puder|dyner|sengetøj|gardiner|tæpper?|kufferter?|punge?|paraply|cykel|cykellygter?|cykellås|lås|bold|fodbold|ketsjere?|spil|legetøj|puslespil)$','i');
const GOODS_LEAD=/^(?:en|et|to|tre|fire|fem|\d+(?:x|stk\.?|kg|g|l|liter|pk\.?)?|x|stk\.?|liter|kg|ny|nyt|nye|flere|mere|lidt|nogle|bedre|god|godt|gode|billige?|billigt|stort?e?|små|lille|sorte?|sort|hvide?|hvidt|røde?|rødt|blåt?|grønne?|grønt|gråt?|grå|brune?|gule?|varme?|varmt|tykke?|tynde?|bløde?|lange?|korte?|trådløse?|el|elektriske?|økologiske?|frosne?|hakket|vegansk|veganske|brugte?|brugt|iphone|samsung|bluetooth|apple|nike|adidas|sony|logitech|ikea|usb-c|usb|hdmi|ps5|ps4|xbox|gaming|hunde|katte)$/i;
/* Ét ord for sig selv er næsten altid en vare ("kattegrus", "airfryer"), medmindre det er noget, man gør, går til eller laver */
const DOING=/(?:ing|inger|ning|tid|tider|møder?|prøver?|tests?|eksamen|eksamener|lektier?|vask|pakker?|læge[n]?|frisør|klip|klipning|psykolog|tandlæge|behandler|motion|yoga|pilates|meditation|skak|løb|tur|ture|fester?|besøg|ferier?|rejser?|skole|arbejde|jobs?|vagter?|skat|mails?|regnskab|budget|cv|rapport|opgaver?|stile?|projekt|fødselsdag|koncert|kamp|gudstjeneste|øvelser|bøjninger|squats?|planke|cardio|fitness|crossfit|fodbold|håndbold|svømmehal|biograf|biblioteket?|banken?|kommunen?|apoteket?|posthuset?|genbrugsplads(?:en)?|kørekort|pas|visum|forsikring|abonnement|husleje|dansk|engelsk|matematik|fysik|kemi|biologi|historie|samfundsfag|tysk|fransk|spansk|noter|referat|disposition|søvn|stress|vægttab|\S*hjælp|\S*program|\S*aftale[r]?|opkald|selvangivelse|årsopgørelse|\S*seddel|skattekort|dokument(?:er)?|garage[n]?|loftet|kælder(?:en)?|kondition|økonomi|mor|far|farmor|mormor|morfar|farfar)$/i;
const DO1=/^(?:støvsug|ryd|rengør|træn|læs|skriv|ring|øv|stræk|sov|spis|drik|gå|cykle?|svøm|handle?|betal|lav|hent|send|planlæg|slap|tænk|husk|start|stop|afslut|mal|bag|sy|syng|dans|pak|tøm|fodre?|lufte?|motionere?|meditere?|studere?|støvsuge|rydde|rengøre|træne|løbe|læse|skrive|ringe|øve|strække|sove|spise|gå|svømme|betale|lave|hente|sende|planlægge|male|bage|danse|pakke|tømme|slappe|test|spare?|opspare|undgå|ny|nyt|ting|noget|opgave|mål|hej|ja|nej)$/i;
const loneGood=x=>/^[a-zæøå][a-zæøå-]{4,}$/i.test(x)&&!DOING.test(x)&&!DO1.test(x)&&!/hygiejne$/i.test(x);
function isGood(x){
  if(GOODS.test(x)||loneGood(x))return true;
  const ws=x.replace(/\s+(?:til|på\s+dåse|med|i\s+størrelse)(?:\s.*)?$/i,'').split(/\s+/),last=ws.pop();
  return GOODS_HEAD.test(last)&&ws.every(w=>GOODS_LEAD.test(w));
}
const isGoods=s=>{const xs=parseWish(s).title.split(/\s*(?:,|\s+og\s+|\+)\s*/).filter(Boolean);return xs.length>0&&xs.every(isGood)};
const isBuyText=s=>isWishText(s)||isGoods(s);
function parseWish(raw,goals=[]){
  let text=' '+String(raw||'').replace(WISH_RE,'').replace(/\s+/g,' ').trim()+' ';
  const r={title:'',price:0,url:'',goals:[]};
  text=text.replace(/https?:\/\/\S+/i,m=>{r.url=m;return ' '});
  text=text.replace(/\s(?:til|for|ca\.?|omkring)?\s*(\d[\d.]*)\s*(?:kr\.?|kroner|,-)(?![a-zæøå])/i,(m,n)=>{r.price=+n.replace(/\./g,'');return ' '});
  text=text.replace(/#([0-9a-zæøå_-]+)/gi,(all,tag)=>{const k=tag.toLowerCase().replace(/[_-]/g,'');const g=goals.find(g=>g.name.toLowerCase().replace(/\s+/g,'').startsWith(k))||goals.find(g=>g.name.toLowerCase().replace(/\s+/g,'').includes(k));if(g){r.goals.push(g.id);return ' '}return all});
  const t=text.replace(/\s+/g,' ').trim().replace(/^[\s,;:.-]+|[\s,;:.-]+$/g,'');
  r.title=t?t[0].toUpperCase()+t.slice(1):'';
  return r;
}

/* Mål eller opgave? Et mål er noget, man vil opnå eller blive over tid ("Tabe 5 kg", "Blive bedre til skak").
   En opgave er en handling, man kan gøre færdig. Tvivl bliver til en opgave, for den er lettest at rette. */
const GOAL_SAID=/^\s*(?:(?:nyt\s+)?mål\s*:|(?:(?:mit|et|målet)\s+(?:nye?\s+|andet\s+|stort?e?\s+)?(?:mål\s+)?(?:er|bliver)|jeg\s+har\s+(?:et|som)\s+mål(?:\s+om)?)(?=\s)(?:\s+at(?=\s))?)\s*/i;
const GOAL_LEAD=/^\s*(?:(?:jeg\s+(?:vil|skal|ønsker|håber|drømmer\s+om)|jeg\s+kunne)(?:\s+(?:rigtig|virkelig|også|godt|gerne))*(?:\s+at)?|at)\s+/i;
const MORE='(?:mere|mindre|flere|færre|bedre|bedst|sundere|sjovere|stærkere|større|hurtigere|længere|tidligere|renere|pænere|flottere|gladere|roligere|tyndere|slankere|klogere|rigere)';
const GOAL_RES=[
  '(?:kom(?:me)?\\s+til\\s+at\\s+)?se\\s+(?:\\S+\\s+)?(?:godt|flot|flottere|pæn|pænere|bedre|bedst|lækker|smuk|attraktiv)\\s+(?:\\S+\\s+)?ud'+E,
  'bliv(?:e)?\\s+(?!(?:hjemme|klippet|færdig|hentet|vaccineret|undersøgt|tjekket|her|der|oppe|længe)'+E+')\\S',
  'vær(?:e)?\\s+(?:en\\s+|et\\s+)?(?:'+MORE+'|god|rig|sund|stærk|glad|gældfri|uafhængig|økonomisk)',
  '(?:god|godt|gode|sundt?|sunde|rent?|rene|flot|flotte|pæne?|stærk|stærkt|stærke|stabil|fast|høj|højere|hvide|hvidere|'+MORE+')\\s+(?:\\S+\\s+)?\\S*(?:hygiejne|hud|hår|økonomi|kost|kondition|søvn|søvnrytme|rytme|holdning|selvtillid|selvværd|skærmtid|helbred|form|vaner|karakterer|karakter|snit|gennemsnit|balance|humør|ryg|ben|arme|mave|stress|livsstil|fysik|figur|krop|tænder|ånde|koncentration|fokus|disciplin|struktur|overskud|energi|vægt|rating|stil)'+E,
  '\\S*hygiejne'+E,'\\d+\\s+i\\s+[a-zæøå]+\\s*$','tage?\\s+på(?:\\s+i)?\\s+(?:vægt|muskel)\\S*','komme?\\s+ind\\s+på\\s+\\S*(?:universitet|studie|uddannelse|skole|gymnasi|cbs|dtu|itu)\\S*','tjene?\\s+\\d',
  '(?:bedre|stærkere|sundere)\\s+\\S','mere\\s+(?:styr|energi|søvn|motion|muskelmasse|ro|overskud)','kunne\\s+\\S','(?:kom(?:me)?|være|holde\\s+mig)\\s+i\\s+(?:\\S+\\s+)?(?:form|balance)','kom(?:me)?\\s+ud\\s+af\\s+(?:min\\s+)?gæld',
  'lær(?:e)?\\s+(?!(?:gloser|kapitel|side|replikker|talen|lektie\\S*|pensum)'+E+')\\S',
  'tabe?\\s+(?:mig|\\d|et\\s+par\\s+kilo)','tage?\\s+\\d+\\s*(?:kg|kilo)\\s+på','(?:gå|komme?)\\s+(?:ned|op)\\s+(?:i\\s+vægt|på\\s+\\d|under\\s+\\d)','veje?\\s+\\d+',
  '(?:bænke?|bænkpresse?|dødløfte?|squatte?|løfte?)\\s+\\d+','(?:tage?|lave?)\\s+\\d+\\s+(?:pull|push|chin|armbøj|armstræk)\\S*',
  '(?:løbe?|gennemføre?|fuldføre?)\\s+(?:(?:et|en|mit|min)\\s+)?(?:første\\s+)?(?:halv|hel)?\\s*(?:mara\\S*|ironman|triatlon)','(?:løbe?|cykle?|svømme?)\\s+[\\d.,]+\\s*(?:km|kilometer|m|meter)\\s+(?:på\\s+)?under',
  'nå\\s+(?:op\\s+(?:på|over)|ned\\s+(?:på|under)|over|under|\\d)','spare?\\s+(?:op|\\d|penge)',
  '(?:stoppe?|holde?\\s+op|slutte?)\\s+med\\s+at','kvitte?\\s+(?:snus|smøg|cigaret|nikotin|sukker|vape)\\S*',
  '(?:få|have|opnå)\\s+(?:(?:en|et|mit|min|mine)\\s+)?(?:'+MORE+'|styr\\s+på|(?:ren|pæn|flot|glat|klar)\\s+hud|(?:hvide|pæne|lige)\\s+tænder|(?:pænt|flot|sundt|tykt)\\s+(?:hår|skæg)|sixpack|six-pack|muskler|mavemuskler|kørekort|kæreste|drømmejob|nyt\\s+job)',
  '(?:forbedre?|styrke?|opbygge?|øge?)\\s+(?:min|mit|mine|en|et|muskler|styrke|kondition)','udvikle?\\s+mig',
  '(?:spise?|sove?|træne?|leve?|drikke?|læse?|løbe?|bruge?|stå|komme?|gå|tjene?)\\s+(?:\\S+\\s+)?'+MORE,'læse?\\s+\\d+\\s+bøger',
  'bestå\\s+\\S','starte?\\s+(?:(?:min|mit|en|et)\\s+)?(?:egen|eget|egne)?\\s*(?:virksomhed|firma|forretning)',
  'holde?\\s+.+\\s(?:ren|rent|ryddelig|ryddeligt|i\\s+orden|ved\\s+lige)\\s*$',
].map(r=>new RegExp('^(?:'+r+')'+(/\\S\*?$|\\d$|under$|at$|på$|\\s\*\$$/.test(r)?'':'(?![a-zæøå])'),'i'));
/* "Tage i biografen alene i år": en ting, man vil nå i løbet af et år, og som bare skal krydses af */
const YEAR_RE=/(?:^|\s)(?:(i\s+år)|(næste\s+år)|i\s+(20[2-9]\d))(?![0-9a-zæøå])/i;
function parseGoal(raw){ // -> {goal: er det et mål?, name, deadline, felt?: årstal}. Navn og deadline er også med, når man selv vælger mål
  const s=String(raw||'').replace(/\s+/g,' ').trim(),said=GOAL_SAID.test(s),m=s.match(YEAR_RE);
  let year=m?m[1]?boardYear():m[2]?+today().slice(0,4)+1:+m[3]:0;if(year<+today().slice(0,4))year=0;
  const core=(year?s.replace(YEAR_RE,' ').trim():s).replace(GOAL_SAID,'').replace(GOAL_LEAD,'');
  const p=parseText(core,[],true),all=parseText(core);
  const soon=p.date&&diff(today(),p.date)<=7; // det, der skal være klaret inden for en uge, er en opgave
  const act=!all.chore&&!all.time&&!soon&&!isGoods(core),big=act&&GOAL_RES.some(r=>r.test(core));
  const felt=!!year&&!!core.trim()&&!big&&act&&!p.date&&!isBuyText(core)&&!/^købe?\s/i.test(core);
  return {goal:!!core.trim()&&(said||big||felt),name:p.title,deadline:p.date||(year&&!felt?year+'-12-31':''),...(felt?{felt:year}:{})};
}
const sameGoal=(goals,name)=>goals.find(g=>!g.archived&&!g.won&&g.name.toLowerCase()===String(name).trim().toLowerCase());
/* Rettelse af et forkert gæt. Begge giver det nye tilbage, eller null */
function taskToGoal(db,id){
  const t=db.tasks.find(t=>t.id===id);if(!t)return null;
  const g=normGoal({id:uid(),name:t.title,desc:t.note,deadline:t.picked&&t.picked===t.date?'':t.date,color:COLORS[db.goals.length%COLORS.length],created:t.created});
  db.tasks=db.tasks.filter(x=>x!==t);db.goals.push(g);return g;
}
function taskToWish(db,id,o={}){
  const t=db.tasks.find(t=>t.id===id),w=t&&normWish({id:uid(),title:t.title,note:t.note,goals:t.goals,created:t.created,...o});if(!w)return null;
  db.tasks=db.tasks.filter(x=>x!==t);db.wishes.push(w);return w;
}
function goalToTask(db,id,day=''){ // day: Jarvis' forslag, når målet ikke har en deadline
  const g=db.goals.find(g=>g.id===id);if(!g)return null;
  db.goals.forEach(x=>{if(x.parent===id)delete x.parent});
  const t=normTask({id:uid(),title:g.name,note:g.desc,date:g.deadline||day,...(!g.deadline&&day?{picked:day}:{}),created:g.created});
  db.goals=db.goals.filter(x=>x!==g);for(const k of ['tasks','wishes'])db[k].forEach(x=>x.goals=x.goals.filter(i=>i!==id));
  db.tasks.push(t);return t;
}
const kr=n=>n?Number(n).toLocaleString('da-DK')+' kr.':'';

/* ---------- Gammel Stund-data ---------- */
function migrateStund(){
  let old;try{old=JSON.parse(localStorage.getItem('tasks'))}catch(e){}
  if(!Array.isArray(old)||!old.length)return 0;
  let n=0;
  old.forEach(o=>{
    if(!o||typeof o.text!=='string')return;
    let t;
    if(o.rep>0||o.habit){
      const c=o.rep?{every:o.rep%30===0?o.rep/30:o.rep%7===0?o.rep/7:o.rep,unit:o.rep%30===0?'m':o.rep%7===0?'w':'d'}:{every:1,unit:o.habit.per==='d'?'d':o.habit.per==='m'?'m':'w'};
      if(o.done&&o.rep)return; // færdige kopier af gentagne opgaver springes over
      t={title:o.text,kind:'chore',...c,anchor:'done',start:isDay(o.date)?o.date:today(),time:o.time,note:o.note,log:(o.sessions||[]).filter(isDay)};
    }else t={title:o.text,kind:'once',date:o.date,time:o.time,note:o.note,done:o.done,doneAt:o.done&&isDay(o.at)?o.at:''};
    const x=normTask({...t,id:'stund-'+o.id});
    if(x&&!DB.tasks.some(y=>y.id===x.id)){DB.tasks.push(x);n++}
  });
  return n;
}

if(typeof module!=='undefined')module.exports={onBoard,GOAL_RULE,boardYear,normApp,kr,normWeek,often,weekHits,paceAt,nextTime,choreScore,isTimes,fmtDay,parentOf,subGoals,goalsAbove,goalTree,isLife,lifeWeek,holiday,diff,mins,pad,iso,doneToday,lastDone,parseDay,parseClock,isDay,isTime,dt,WD,COLORS,uid,mondayOf,parseText,parseGoal,sameGoal,taskToGoal,taskToWish,goalToTask,parseWish,isWishText,isBuyText,normWish,due,occurrences,learned,stepDate,addDays,addMonths,today,normTask,normGoal,DB,goalStats,goalById,everyText,weekNo,habitTime,normSettings,normMap,median,relDay,fmtShort,unitDays};
