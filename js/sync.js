/* Jarvis: synkronisering mellem enheder via Supabase. Appen virker altid lokalt først.
   "base" er det, enheden og skyen sidst var enige om. Forskellen til base viser, hvad der er ændret hvor. */
'use strict';
const SYNC_KINDS={goals:x=>normGoal(x),tasks:x=>normTask(x),wishes:x=>normWish(x)};

/* ---------- Sammenligning og sammenfletning (rene funktioner) ---------- */
function stable(v){ // JSON med sorterede nøgler, for databasen ændrer rækkefølgen
  if(Array.isArray(v))return '['+v.map(stable).join(',')+']';
  if(v&&typeof v==='object')return '{'+Object.keys(v).filter(k=>v[k]!==undefined).sort().map(k=>JSON.stringify(k)+':'+stable(v[k])).join(',')+'}';
  return JSON.stringify(v===undefined?null:v);
}
const same=(a,b)=>stable(a)===stable(b);
function merge3(base,mine,theirs){ // felt for felt. Er det samme felt ændret begge steder, vinder denne enhed
  const out={};
  for(const k of new Set([...Object.keys(theirs),...Object.keys(mine)])){
    if(k==='log'){ // gange, et gøremål er gjort: behold fra begge, fjern det, der er fortrudt et af stederne
      const b=(base&&base.log)||[],m=mine.log||[],t=theirs.log||[];
      out.log=[...new Set([...m,...t])].filter(x=>!b.includes(x)||(m.includes(x)&&t.includes(x))).sort();
      continue;
    }
    const v=!base?(k in theirs?theirs[k]:mine[k]):same(mine[k],base[k])?theirs[k]:mine[k];
    if(v!==undefined)out[k]=v;
  }
  return out;
}
/* Det i settings, der er fælles for enhederne. Tomme felter er udeladt. */
const HAS=o=>!!o&&Object.keys(o).length>0;
const pubSettings=s=>({name:s.name||'',...(HAS(s.memory)?{memory:s.memory}:{}),...(HAS(s.quiet)?{quiet:s.quiet}:{}),...(HAS(s.may)?{may:s.may}:{}),...(s.map?{map:s.map}:{}),...(s.week?{week:s.week}:{}),...(HAS(s.apps)?{apps:s.apps}:{}),...(s.sky?{sky:s.sky}:{}),...(HAS(s.skyIn)?{skyIn:s.skyIn}:{})});
const EMPTY={name:''};
function mergeWeek(m,t){ // den nyeste uge vinder. Er det den samme, er den set, hvis den er set et af stederne
  if(!m||!t)return m||t;
  const w=m.at>t.at?m:t.at>m.at?t:t.text||!m.text?t:m,o=w===m?t:m,has=new Set(w.log.map(x=>x.at));
  return {...w,seen:w.seen||o.at===w.at&&o.seen,...(o.at===w.at&&o.text===w.text?{next:w.next.filter(x=>o.next.some(y=>y.title===x.title))}:{}),log:[...w.log,...o.log.filter(x=>!has.has(x.at))]};
}
function mergeSettings(base,mine,theirs){ // to enheder kan have lært hver sit, så det flettes ting for ting
  const b=base||{},bm=b.memory||[],m=mine.memory||[],t=theirs.memory||[],has=(xs,id)=>xs.some(x=>x.id===id);
  const memory=[...t,...m.filter(x=>!has(t,x.id))].filter(x=>!has(bm,x.id)||has(m,x.id)&&has(t,x.id)).sort((x,y)=>x.on+x.id<y.on+y.id?-1:1);
  const quiet={...mine.quiet,...theirs.quiet};for(const [k,d] of Object.entries(mine.quiet||{}))if(d>quiet[k])quiet[k]=d;
  const ba=b.apps||[],ma=mine.apps||[],ta=theirs.apps||[],apps=[...ta,...ma.filter(x=>!has(ta,x.id))].filter(x=>!has(ba,x.id)||has(ma,x.id)&&has(ta,x.id));
  const sky=!base?theirs.sky||mine.sky:mine.sky===b.sky?theirs.sky:mine.sky;
  const ib=b.skyIn||[],im=mine.skyIn||[],it=theirs.skyIn||[],skyIn=[...new Set([...it,...im])].filter(x=>!ib.includes(x)||im.includes(x)&&it.includes(x));
  return normSettings({apps,sky,skyIn,name:!base?theirs.name||mine.name:mine.name===(b.name||'')?theirs.name:mine.name,memory,quiet,week:mergeWeek(mine.week,theirs.week),map:!mine.map||theirs.map&&theirs.map.at>=mine.map.at?theirs.map:mine.map,may:merge3(b.may||{},mine.may||{},theirs.may||{})});
}
function flatten(db){
  const m=new Map();
  for(const k of Object.keys(SYNC_KINDS))db[k].forEach(x=>m.set(k+'/'+x.id,x));
  if(db.settings&&!same(pubSettings(db.settings),EMPTY))m.set('settings/me',db.settings);
  return m;
}
/* Lægger rækker fra skyen ind i db. Eksisterende objekter ændres på stedet, så åbne visninger ikke mister dem. */
function applyRows(db,base,rows){
  let changed=0;const local=flatten(db);
  const put=(obj,val)=>{Object.keys(obj).forEach(k=>delete obj[k]);Object.assign(obj,val)};
  for(const r of rows){
    const key=r.kind+'/'+r.id,cur=local.get(key),old=base[key];
    if(r.kind==='settings'){
      if(r.deleted||!r.data)continue;
      const theirs=pubSettings(normSettings(r.data)),next=mergeSettings(old,pubSettings(db.settings),theirs);
      if(!same(next,db.settings)){db.settings=next;changed++}
      base[key]=theirs;continue;
    }
    const norm=SYNC_KINDS[r.kind];if(!norm)continue;
    if(r.deleted){
      if(cur&&old&&same(cur,old)){db[r.kind]=db[r.kind].filter(x=>x!==cur);changed++}
      delete base[key];continue; // rettet her imens: så lever den videre og sendes op igen
    }
    const theirs=norm({...r.data,id:r.id});if(!theirs)continue;
    if(!cur){
      if(old&&same(theirs,old))continue; // slettet her, sendes op
      db[r.kind].push(theirs);changed++;
    }else{
      const next=norm(merge3(old,cur,theirs));
      if(next&&!same(next,cur)){put(cur,next);changed++}
    }
    base[key]=JSON.parse(JSON.stringify(theirs));
  }
  return changed;
}
function dirtyRows(db,base){
  const out=[],local=flatten(db);
  for(const [key,x] of local){
    const data=key==='settings/me'?pubSettings(x):x;
    if(!base[key]||!same(data,base[key]))out.push({key,data:JSON.parse(JSON.stringify(data)),deleted:false});
  }
  for(const key of Object.keys(base))if(!local.has(key)){
    if(key==='settings/me'){if(!same(base[key],EMPTY))out.push({key,data:{...EMPTY},deleted:false})}
    else out.push({key,data:{},deleted:true});
  }
  return out;
}

/* ---------- Forbindelse og login ---------- */
const SES='jarvis-session',BASE='jarvis-sync';
const readLS=k=>{try{return JSON.parse(localStorage.getItem(k))}catch(e){return null}};
const writeLS=(k,v)=>{if(v==null)localStorage.removeItem(k);else localStorage.setItem(k,JSON.stringify(v))};
const syncReady=()=>/^https:\/\/|^http:\/\/localhost/.test(SUPABASE.url)&&!!SUPABASE.key;
const session=()=>readLS(SES);
const Sync={state:'',error:'',last:'',choose:null,running:false,again:false,timer:0};
const emptyState=user=>({user,base:{},cursor:'',v:6});
const loadState=user=>{const s=readLS(BASE);if(!s||s.user!==user||!s.base)return emptyState(user);
  if(s.v!==6){s.v=6;s.cursor=''} // ældre udgaver af appen smed det væk, de ikke kendte, så alt hentes én gang igen
  return s};

function syncGuard(){ // kører lige efter loadDB: er de lokale data væk eller ødelagte, må det aldrig ligne, at alt er slettet
  const raw=readLS(KEY);if(!raw||typeof raw!=='object')try{localStorage.removeItem(BASE)}catch(e){}
}
async function api(path,{method='GET',body,token,headers={}}={}){
  const c=new AbortController(),t=setTimeout(()=>c.abort(),20000);
  try{
    const r=await fetch(SUPABASE.url.replace(/\/+$/,'')+path,{method,signal:c.signal,cache:'no-store',
      headers:{apikey:SUPABASE.key,...(token?{Authorization:'Bearer '+token}:{}),...(body?{'Content-Type':'application/json'}:{}),...headers},body:body?JSON.stringify(body):undefined});
    const txt=await r.text();let j=null;try{j=txt?JSON.parse(txt):null}catch(e){}
    if(!r.ok){const e=new Error((j&&(j.msg||j.message||j.error_description))||'Fejl '+r.status);e.status=r.status;throw e}
    return j;
  }finally{clearTimeout(t)}
}
function keepSession(j){
  const s={access:j.access_token,refresh:j.refresh_token,expires:Date.now()+(j.expires_in||3600)*1000,user:j.user.id,email:j.user.email};
  writeLS(SES,s);return s;
}
async function token(force){
  const s=session();if(!s)return null;
  if(!force&&s.expires-Date.now()>60000)return s.access;
  try{return keepSession(await api('/auth/v1/token?grant_type=refresh_token',{method:'POST',body:{refresh_token:s.refresh}})).access}
  catch(e){if(e.status>=400&&e.status<500&&e.status!==429){writeLS(SES,null);const x=new Error('Du er logget ud. Log ind igen.');x.auth=true;throw x}throw e}
}
async function login(email,password){
  let j;
  try{j=await api('/auth/v1/token?grant_type=password',{method:'POST',body:{email,password}})}
  catch(e){throw new Error(e.status===400?'Forkert e-mail eller kode.':e.status===429?'For mange forsøg. Vent lidt.':'Kunne ikke logge ind. Tjek nettet.')}
  keepSession(j);Sync.error='';await syncNow();aiShare();
}
async function logout(){
  const s=session();writeLS(SES,null);writeLS(BASE,null);Sync.choose=null;setSync('');
  if(s)api('/auth/v1/logout?scope=local',{method:'POST',token:s.access}).catch(()=>{});
}

/* ---------- Selve synkroniseringen ---------- */
function setSync(state,error=''){Sync.state=state;Sync.error=error;const el=document.querySelector('#syncstate');if(el)el.textContent=syncText()}
function syncText(){
  if(Sync.choose)return 'Vælg, hvad der skal ske med det, der ligger på enheden.';
  if(Sync.error)return Sync.error;
  return Sync.state==='run'?'Synkroniserer …':Sync.last?'Synkroniseret kl. '+Sync.last:'Klar';
}
async function pull(cursor){
  const since=cursor?'&updated_at=gte.'+encodeURIComponent(new Date(new Date(cursor).getTime()-120000).toISOString()):'';
  const rows=[];
  for(let o=0;;o+=1000){
    const part=await api('/rest/v1/jarvis_items?select=kind,id,data,deleted,updated_at&kind=neq.training'+since+'&order=updated_at.asc,kind.asc,id.asc&limit=1000&offset='+o,{token:await token()});
    rows.push(...part);if(part.length<1000)return rows;
  }
}
// skrivefeltet på forsiden overlever en ny tegning, så det må ikke holde andre enheders ændringer tilbage
const busyUI=()=>!!document.querySelector('dialog[open]')||(!composing()&&/INPUT|TEXTAREA|SELECT/.test((document.activeElement||{}).tagName||''))||!!document.querySelector('.drag,.dragging');
let renderDue=false;
function renderSoon(){if(busyUI()){renderDue=true;return}renderDue=false;render()}

async function syncRound(){
  const s=session();if(!s)return;
  let st=loadState(s.user);
  const rows=await pull(st.cursor);
  if(session()?.user!==s.user)return;
  if(!st.cursor&&!Object.keys(st.base).length){ // første gang på denne enhed
    const mine=[...flatten(DB).keys()].filter(k=>k!=='settings/me'),cloud=new Set(rows.filter(r=>!r.deleted&&r.kind!=='settings').map(r=>r.kind+'/'+r.id));
    if(cloud.size&&mine.some(k=>!cloud.has(k))&&Sync.choice==null){Sync.choose={mine:mine.length,cloud:cloud.size};setSync('');renderSoon();return}
    if(Sync.choice==='cloud'){localStorage.setItem('jarvis-foer-sync',JSON.stringify(DB));DB.goals=[];DB.tasks=[];DB.wishes=[];DB.settings=normSettings()}
  }
  Sync.choice=null;Sync.choose=null;
  const changed=applyRows(DB,st.base,rows);
  if(rows.length)st.cursor=rows[rows.length-1].updated_at;
  if(!saveDB())throw new Error('Lageret på enheden er fuldt.');
  writeLS(BASE,st);
  if(changed){if(undoSnap){undoSnap=null;$('#toast').hidden=true}renderSoon()} // en gammel "Fortryd" må ikke rulle andre enheders ændringer tilbage
  const dirty=dirtyRows(DB,st.base);
  for(let i=0;i<dirty.length;i+=200){
    const part=dirty.slice(i,i+200);
    await api('/rest/v1/jarvis_items?on_conflict=user_id,kind,id',{method:'POST',token:await token(),headers:{Prefer:'resolution=merge-duplicates,return=minimal'},
      body:part.map(d=>{const n=d.key.indexOf('/');return {user_id:s.user,kind:d.key.slice(0,n),id:d.key.slice(n+1),data:d.data,deleted:d.deleted}})});
    if(session()?.user!==s.user)return;
    part.forEach(d=>{if(d.deleted)delete st.base[d.key];else st.base[d.key]=d.data});
    writeLS(BASE,st);
  }
  if(!st.cursor&&!rows.length)st.cursor=new Date(0).toISOString(),writeLS(BASE,st);
  Sync.last=new Date().toLocaleTimeString('da-DK',{hour:'2-digit',minute:'2-digit'});
}
async function syncNow(){
  if(!syncReady()||!session())return;
  if(Sync.running){Sync.again=true;return}
  Sync.running=true;setSync('run');
  const run=async()=>{
    try{await syncRound()}
    catch(e){if(e.status!==401)throw e;await token(true);await syncRound()}
  };
  try{await (navigator.locks?navigator.locks.request('jarvis-sync',run):run());setSync('');if(!Sync.choose&&typeof rollOver==='function')rollOver();if(typeof skyLoad==='function')skyLoad()}
  catch(e){
    if(e.auth)renderSoon();
    setSync('',e.auth?e.message:!navigator.onLine||e.name==='TypeError'||e.name==='AbortError'?'Ingen forbindelse. Alt er gemt her og sendes senere.':'Kunne ikke synkronisere: '+e.message);
  }finally{Sync.running=false;if(Sync.again){Sync.again=false;syncSoon()}}
}
function syncSoon(ms=1200){if(!syncReady()||!session())return;clearTimeout(Sync.timer);Sync.timer=setTimeout(syncNow,ms)}
async function chooseSync(how){Sync.choice=how;Sync.choose=null;await syncNow();render()}
function startSync(){
  syncSoon(50);
  addEventListener('online',()=>syncSoon(200));
  document.addEventListener('visibilitychange',()=>{if(document.hidden){if(session()&&Sync.timer)syncNow()}else syncSoon(100)});
  document.addEventListener('close',()=>setTimeout(()=>{if(renderDue)renderSoon()},0),true);
  document.addEventListener('focusout',()=>setTimeout(()=>{if(renderDue)renderSoon()},150));
  setInterval(()=>{if(!document.hidden)syncSoon(0)},15000);
}

/* ---------- Under Mere ---------- */
function syncPanel(){
  if(!syncReady())return h('div',{class:'panel'},h('h2',null,'Synkronisering'),h('small',null,'Ikke sat op endnu. Indtil da ligger alt kun i denne browser.'));
  const s=session();
  if(!s){
    const mail=h('input',{type:'email',autocomplete:'username',required:true,placeholder:'E-mail','aria-label':'E-mail'});
    const pw=h('input',{type:'password',autocomplete:'current-password',required:true,placeholder:'Kode','aria-label':'Kode'});
    const out=h('small',{role:'status'},Sync.error),btn=h('button',{class:'btn main',type:'submit'},'Log ind');
    const form=h('form',{class:'syncform'},mail,pw,btn,out);
    form.addEventListener('submit',async e=>{e.preventDefault();btn.disabled=true;out.textContent='Logger ind …';
      try{await login(mail.value.trim(),pw.value);document.activeElement&&document.activeElement.blur();render()}catch(x){out.textContent=x.message;btn.disabled=false}});
    return h('div',{class:'panel'},h('h2',null,'Synkronisering'),h('small',null,'Log ind for at have det samme på alle dine enheder. Appen virker stadig uden net.'),form);
  }
  return h('div',{class:'panel'},h('h2',null,'Synkronisering'),h('small',null,'Logget ind som '+s.email),h('small',{id:'syncstate',role:'status'},syncText()),
    Sync.choose?h('div',{class:'syncform'},
      h('small',null,`Skyen har ${Sync.choose.cloud} ting, og her ligger ${Sync.choose.mine}. Slår du dem sammen, kan ting, du har skrevet på begge enheder, stå dobbelt.`),
      h('button',{class:'btn main',onclick:()=>chooseSync('merge')},'Slå sammen'),
      h('button',{class:'btn',onclick:()=>chooseSync('cloud')},'Brug kun det fra skyen')):null,
    h('div',{class:'row'},h('button',{class:'btn',onclick:syncNow},'Synkronisér nu'),h('button',{class:'btn ghost',onclick:async()=>{await pushStop().catch(()=>{});await logout();render()}},'Log ud')));
}
if(typeof module!=='undefined')module.exports={mergeSettings,pubSettings,stable,same,merge3,applyRows,dirtyRows,flatten};
