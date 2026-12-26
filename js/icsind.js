/* Jarvis: læs en kalenderfil (.ics), fx et skema, en billet eller en eksport fra en anden kalender. Alt sker på enheden. */
'use strict';
if(typeof module!=='undefined')Object.assign(globalThis,require('./core.js'));

const ICS_AHEAD=90,ICS_MAX=300; // så langt frem lægges gentagne ting ind, og så mange på én gang
const icsPlain=s=>s.replace(/\\([\\;,nN])/g,(a,c)=>/n/i.test(c)?'\n':c).trim();
function icsProps(text){ // filen -> én liste af felter pr. begivenhed
  const out=[];let cur=null,skip=0;
  for(const line of String(text).replace(/\r?\n[ \t]/g,'').split(/\r?\n/)){
    const m=line.match(/^([A-Za-z-]+)((?:;[^:;="]+=(?:"[^"]*"|[^:;"]*))*):(.*)$/);if(!m)continue;
    const name=m[1].toUpperCase(),val=m[3];
    if(name==='BEGIN'){if(cur)skip++;else if(val.trim().toUpperCase()==='VEVENT')cur=[];continue}
    if(name==='END'){if(skip)skip--;else if(cur){out.push(cur);cur=null}continue}
    if(cur&&!skip)cur.push({name,val,par:Object.fromEntries([...m[2].matchAll(/;([^=]+)=("[^"]*"|[^;]*)/g)].map(x=>[x[1].toUpperCase(),x[2].replace(/"/g,'')]))});
  }
  return out;
}
function zoneMs(y,mo,d,H,M,zone){ // klokken i en anden tidszone -> det rigtige øjeblik
  const guess=Date.UTC(y,mo-1,d,H,M),f=new Intl.DateTimeFormat('en-US',{timeZone:zone,hourCycle:'h23',year:'numeric',month:'numeric',day:'numeric',hour:'numeric',minute:'numeric'});
  const off=ms=>{const p=Object.fromEntries(f.formatToParts(ms).map(x=>[x.type,+x.value]));return Date.UTC(p.year,p.month-1,p.day,p.hour,p.minute)-ms};
  return guess-off(guess-off(guess));
}
function icsWhen(p){ // -> {date,time,ms}. Ukendte tidszoner læses som lokal tid
  const m=p&&p.val.trim().match(/^(\d{4})(\d\d)(\d\d)(?:T(\d\d)(\d\d)(?:\d\d)?(Z)?)?$/);if(!m)return null;
  const date=m[1]+'-'+m[2]+'-'+m[3];if(!isDay(date))return null;
  if(!m[4])return {date,time:'',ms:dt(date).getTime()};
  let ms=new Date(+m[1],m[2]-1,+m[3],+m[4],+m[5]).getTime();
  if(m[6])ms=Date.UTC(+m[1],m[2]-1,+m[3],+m[4],+m[5]);
  else if(p.par.TZID)try{ms=zoneMs(+m[1],+m[2],+m[3],+m[4],+m[5],p.par.TZID)}catch(e){}
  const d=new Date(ms);return {date:iso(d),time:pad(d.getHours())+':'+pad(d.getMinutes()),ms};
}
const icsHash=s=>{let a=5381,b=52711;for(let i=0;i<s.length;i++){const c=s.charCodeAt(i);a=(a*33^c)>>>0;b=(b*31^c)>>>0}return a.toString(36)+b.toString(36)};
const ICS_WD=['SU','MO','TU','WE','TH','FR','SA'];
function icsRepeat(rule,start,to){ // datoerne i en gentagelse fra start til og med to. null = en regel, vi ikke kan
  const r=Object.fromEntries(rule.split(';').map(x=>x.toUpperCase().split('='))),n=Math.max(1,+r.INTERVAL||1),left=+r.COUNT||Infinity;
  const until=r.UNTIL?(icsWhen({val:r.UNTIL,par:{}})||{}).date||to:to,end=until<to?until:to,out=[];
  if(r.BYSETPOS||r.BYWEEKNO||r.BYYEARDAY||r.BYMONTHDAY&&+r.BYMONTHDAY!==+start.slice(8)||r.BYMONTH&&(r.FREQ!=='YEARLY'||+r.BYMONTH!==+start.slice(5,7)))return null;
  const days=r.BYDAY?r.BYDAY.split(',').map(x=>ICS_WD.indexOf(x)):null;if(days&&(days.includes(-1)||r.FREQ!=='WEEKLY'&&r.FREQ!=='DAILY'))return null;
  if(r.FREQ==='WEEKLY'){
    const ds=days||[dt(start).getDay()];let used=0;
    for(let w=mondayOf(start);w<=end&&used<left;w=addDays(w,7*n))for(let i=0;i<7&&used<left;i++){const d=addDays(w,i);if(d<start||!ds.includes(dt(d).getDay()))continue;used++;if(d<=end)out.push(d)}
    return out;
  }
  const at={DAILY:i=>addDays(start,i*n),MONTHLY:i=>addMonths(start,i*n),YEARLY:i=>addMonths(start,12*i*n)}[r.FREQ];if(!at)return null;
  for(let i=0,used=0;used<left&&i<20000;i++){
    const d=at(i);if(d>end)break;
    if(r.FREQ!=='DAILY'&&d.slice(8)!==start.slice(8))continue; // den 31. findes ikke i alle måneder
    if(days&&!days.includes(dt(d).getDay()))continue;used++;out.push(d);
  }
  return out;
}
/* Kun det, der ikke er sket endnu. Det samme får altid det samme id, så en ny udgave af filen retter i stedet for at lægge dobbelt ind. */
function fromICS(text,now=today()){
  const evs=icsProps(text),out=[],limit=addDays(now,ICS_AHEAD);let past=0,odd=0,cut=0;
  const one=(e,n)=>e.find(p=>p.name===n),moved=new Map();
  for(const e of evs){const r=icsWhen(one(e,'RECURRENCE-ID')),u=one(e,'UID');if(r&&u)moved.set(u.val,[...(moved.get(u.val)||[]),r.date])}
  for(const e of evs){
    const s=icsWhen(one(e,'DTSTART')),title=icsPlain((one(e,'SUMMARY')||{val:''}).val).replace(/\s+/g,' ');
    if(!s||!title||/^CANCELLED$/i.test((one(e,'STATUS')||{val:''}).val.trim()))continue;
    const z=icsWhen(one(e,'DTEND')),uidv=(one(e,'UID')||{val:title}).val,rec=icsWhen(one(e,'RECURRENCE-ID')),rr=one(e,'RRULE');
    const dur=s.time&&z&&z.time?Math.max(0,Math.min(720,Math.round((z.ms-s.ms)/6e4))):0;
    const place=icsPlain((one(e,'LOCATION')||{val:''}).val).replace(/\s+/g,' '),desc=icsPlain((one(e,'DESCRIPTION')||{val:''}).val);
    let days=[s.date];
    if(rr&&!rec){
      const ex=new Set([...e.filter(p=>p.name==='EXDATE').flatMap(p=>p.val.split(',').map(v=>(icsWhen({val:v,par:p.par})||{}).date)),...(moved.get(uidv)||[])]);
      const got=icsRepeat(rr.val,s.date,limit);if(!got)odd++;else days=got.filter(d=>!ex.has(d));
    }
    const next=days.filter(d=>d>=now);if(!next.length){past++;continue}
    for(const d of next)out.push(normTask({id:'ics-'+icsHash(uidv+'|'+(rec?rec.date:rr?d:'')),title,kind:'once',date:d,time:s.time,dur,fixed:true,note:[place?'Sted: '+place:'',desc].filter(Boolean).join('\n'),created:now}));
  }
  out.sort((a,b)=>a.date+a.time<b.date+b.time?-1:1);if(out.length>ICS_MAX){cut=out.length-ICS_MAX;out.length=ICS_MAX}
  return {tasks:out,events:evs.length,past,odd,cut};
}
function mergeICS(db,tasks){ // det, man selv har sat på en ting (mål, klaret, vigtig), bliver stående
  let fresh=0;
  for(const t of tasks){const i=db.tasks.findIndex(x=>x.id===t.id);if(i<0){db.tasks.push(t);fresh++}
    else{const o=db.tasks[i];db.tasks[i]=normTask({...o,title:t.title,date:t.date,time:t.time,dur:t.dur,note:o.note||t.note})}}
  return fresh;
}
if(typeof module!=='undefined')module.exports={fromICS,mergeICS};

/* ---------- I appen ---------- */
function icsPick(){
  const f=h('input',{type:'file',accept:'.ics,text/calendar',hidden:true});
  f.addEventListener('change',async()=>{const x=f.files[0];f.value='';if(!x)return;
    try{if(x.size>5e6)throw 0;const r=fromICS(await x.text());if(!r.events)throw 0;icsSheet(r)}catch(e){toast('Filen kunne ikke læses som en kalenderfil.')}});
  return [h('button',{type:'button',class:'btn',onclick:()=>f.click()},'Hent kalenderfil ind'),f];
}
function icsSheet(r){
  const dlg=$('#sheet'),n=r.tasks.length,had=new Set(DB.tasks.map(t=>t.id)),known=r.tasks.filter(t=>had.has(t.id)).length;let goals=[];
  const box=h('div',{class:'chips'}),draw=()=>box.replaceChildren(...DB.goals.filter(g=>!g.archived).map(g=>h('button',{type:'button',class:'chip',style:{'--c':g.color},'aria-pressed':goals.includes(g.id),onclick:()=>{goals=goals.includes(g.id)?goals.filter(x=>x!==g.id):[...goals,g.id];draw()}},h('i'),g.name)));draw();
  const notes=[known?known+' ligger her allerede og bliver opdateret.':'',r.past?r.past+' er overstået og springes over.':'',r.odd?r.odd+' gentages på en måde, jeg ikke kan læse, så kun den første dag er med.':'',r.cut?r.cut+' ligger længst fremme og er ikke med.':''].filter(Boolean).join(' ');
  dlg.replaceChildren(h('form',{method:'dialog',onsubmit:e=>{e.preventDefault();dlg.close();if(!n)return;
      commit(()=>mergeICS(DB,r.tasks.map(t=>({...t,goals:goals.slice()}))),n===1?'1 ting lagt i kalenderen':n+' ting lagt i kalenderen')}},
    h('header',null,h('h3',null,'Fra kalenderfilen'),h('button',{type:'button',class:'icon','aria-label':'Luk',onclick:()=>dlg.close()},svg(I.x))),
    h('p',{style:{margin:0}},n?(n===1?'1 ting':n+' ting')+' bliver lagt i kalenderen. Gentagne ting er med '+ICS_AHEAD+' dage frem.':'Der er ikke noget kommende i filen.'),
    notes?h('small',null,notes):null,
    n?h('ul',{class:'facts'},r.tasks.slice(0,8).map(t=>h('li',null,h('span',null,t.title),h('small',null,fmtShort(t.date)+(t.time?' kl. '+t.time:''))))):null,n>8?h('small',null,'og '+(n-8)+' mere'):null,
    n&&DB.goals.length?h('div',{class:'field'},h('span',{class:'label'},'Kobl til et mål (valgfrit)'),box):null,
    h('div',{class:'acts'},h('button',{class:'btn main'},n?'Læg ind':'Luk'))));
  if(!dlg.open)dlg.showModal();
}
