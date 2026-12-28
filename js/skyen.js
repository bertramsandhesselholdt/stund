/* Jarvis: det, der ligger på serveren ud over selve tingene: AI-nøglen, som alle enheder deler, og den automatiske backup.
   Serverdelen er supabase/functions/jarvis-ai, supabase/ai.sql og supabase/backup.sql. */
'use strict';
if(typeof module!=='undefined')Object.assign(globalThis,require('./core.js'));

function fromBackup(rows){ // rækkerne fra en kopi -> det, der skal ligge i DB
  const of=(k,norm)=>(Array.isArray(rows)?rows:[]).filter(r=>r&&r.kind===k&&r.data).map(r=>norm({...r.data,id:r.id})).filter(Boolean);
  return {goals:of('goals',normGoal),tasks:of('tasks',normTask),wishes:of('wishes',normWish),settings:((Array.isArray(rows)?rows:[]).find(r=>r&&r.kind==='settings')||{}).data||null};
}
if(typeof module!=='undefined')module.exports={fromBackup};

/* ---------- Én AI-nøgle ---------- */
const AISTATE='jarvis-ai';
const aiShared=()=>{const a=readLS(AISTATE),s=session();return a&&s&&a.user===s.user&&a.on?a:null}; // {tail}, når nøglen ligger på serveren
const aiNote=r=>{const s=session();writeLS(AISTATE,s?{user:s.user,on:!!r.on,tail:r.tail||''}:null);return r};
async function aiCall(body,signal=AbortSignal.timeout(30000)){
  const go=async force=>fetch(SUPABASE.url+'/functions/v1/jarvis-ai',{method:'POST',signal,cache:'no-store',headers:{apikey:SUPABASE.key,Authorization:'Bearer '+await token(force),'Content-Type':'application/json'},body:JSON.stringify(body)});
  let r=await go(false);if(r.status===401)r=await go(true);
  return {status:r.status,ok:r.ok,data:await r.json().catch(()=>null)};
}
let aiBusy=null;
const aiShare=()=>aiBusy=aiBusy||aiRound().catch(()=>{}).finally(()=>aiBusy=null);
async function aiRound(){ // en nøgle, der virker, flytter selv op på serveren, og så skal den ikke ligge på enheden mere
  if(!session()||!navigator.onLine)return;
  const had=!!getKey(),r=await aiCall({do:'status'});if(!r.ok)return;
  aiNote(r.data);
  const mine=localKey();
  if(!r.data.on&&mine&&!keyIssue(mine)){const k=await aiCall({do:'key',key:mine,first:true});if(k.ok){const n=await aiCall({do:'status'});aiNote(n.ok?n.data:k.data)}}
  if(aiShared()&&localKey()===mine)setKey('');
  if(had!==!!getKey()){renderSoon();if(getKey())relateSoon()}
}
function startCloud(){setTimeout(aiShare,1500);document.addEventListener('visibilitychange',()=>{if(!document.hidden&&!aiShared())aiShare()})}

/* ---------- Automatisk backup ---------- */
function cloudBackup(){
  const out=h('small',{role:'status'}),list=h('div',{class:'row'}),box=h('div',{class:'field'},h('span',{class:'label'},'Automatisk backup'),out,list);
  if(!session()){out.textContent='Log ind under Synkronisering, så bliver der gemt en kopi hver nat.';return box}
  const get=async q=>api('/rest/v1/jarvis_backup?'+q,{token:await token()});
  const bring=async(b,btn)=>{
    if(!confirm('Hent alt, som det var '+fmtDay(b.day)+'? Det erstatter det, der ligger i Jarvis nu, på alle dine enheder.'))return;
    btn.disabled=true;out.textContent='Henter …';
    try{
      const [row]=await get('select=data&day=eq.'+b.day),x=fromBackup(row&&row.data);
      commit(()=>{DB.goals=x.goals;DB.tasks=x.tasks;DB.wishes=x.wishes;if(x.settings)DB.settings=normSettings(x.settings)},'Hentet fra '+fmtShort(b.day));
    }catch(e){btn.disabled=false;out.textContent='Den kunne ikke hentes. Prøv igen.'}
  };
  out.textContent='Et øjeblik …';
  get('select=day,n&order=day.desc&limit=30').then(xs=>{
    out.textContent=xs.length?'Der gemmes en kopi hver nat, og den ligger i 30 dage. Billeder er ikke med. Tryk på en dag for at hente den tilbage.':'Der gemmes en kopi hver nat. Den første er her i morgen.';
    const show=(ys,more)=>list.replaceChildren(...ys.map(b=>{const e=h('button',{type:'button',class:'btn sm',onclick:()=>bring(b,e)},fmtShort(b.day)+' · '+b.n+' ting');return e}),more?h('button',{type:'button',class:'btn sm ghost',onclick:()=>show(xs,false)},'Vis alle '+xs.length):'');
    show(xs.slice(0,5),xs.length>5);
  }).catch(()=>out.textContent='Kunne ikke se de gemte kopier lige nu.');
  return box;
}
