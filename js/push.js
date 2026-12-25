/* Jarvis: beskeder, også når appen er lukket. Serverdelen ligger i supabase/functions/jarvis-push.
   Gælder pr. enhed, for man vil sjældent have den samme besked på både telefon og computer. */
'use strict';
const PUSH='jarvis-push',PREFS0={morning:'08:00',evening:'20:00',before:30};
const pushLocal=()=>readLS(PUSH); // {user,endpoint,prefs}, når enheden har sagt ja
const pushCan=()=>'serviceWorker' in navigator&&'PushManager' in window&&'Notification' in window;
const pushOn=()=>{const p=pushLocal(),s=session();return !!(p&&s&&p.user===s.user&&pushCan()&&Notification.permission==='granted')};
const pushCall=async body=>api('/functions/v1/jarvis-push',{method:'POST',token:await token(),body});
let pushKey=null;
const getPushKey=()=>pushKey=pushKey||pushCall({do:'key'}).then(r=>Uint8Array.from(atob(r.key.replace(/-/g,'+').replace(/_/g,'/')),c=>c.charCodeAt(0))).catch(e=>{pushKey=null;throw e});

async function pushSave(sub,prefs){
  const s=session(),j=sub.toJSON(),tz=Intl.DateTimeFormat().resolvedOptions().timeZone||'Europe/Copenhagen';
  await api('/rest/v1/jarvis_push?on_conflict=endpoint',{method:'POST',token:await token(),headers:{Prefer:'resolution=merge-duplicates,return=minimal'},body:{endpoint:j.endpoint,p256dh:j.keys.p256dh,auth:j.keys.auth,tz,prefs}});
  writeLS(PUSH,{user:s.user,endpoint:j.endpoint,prefs,tz});
}
const pushDrop=async endpoint=>api('/rest/v1/jarvis_push?endpoint=eq.'+encodeURIComponent(endpoint),{method:'DELETE',token:await token(),headers:{Prefer:'return=minimal'}});
async function pushStart(prefs){ // tilladelsen skal spørges lige efter trykket, ellers siger iPhone nej
  if(await Notification.requestPermission()!=='granted')throw new Error('Der er ikke givet lov til beskeder. Det kan ændres i enhedens indstillinger.');
  const reg=await navigator.serviceWorker.ready,key=await getPushKey();
  let sub=await reg.pushManager.getSubscription();
  if(!sub)sub=await reg.pushManager.subscribe({userVisibleOnly:true,applicationServerKey:key});
  await pushSave(sub,prefs);
}
async function pushStop(){
  const p=pushLocal();if(!p)return;
  try{await pushDrop(p.endpoint)}finally{
    writeLS(PUSH,null);if(navigator.clearAppBadge)navigator.clearAppBadge().catch(()=>{});
    const sub=await (await navigator.serviceWorker.ready).pushManager.getSubscription();if(sub)await sub.unsubscribe();
  }
}
async function pushCheck(){ // browseren kan skifte adressen ud, og man kan rejse til en anden tidszone
  if(!pushOn()||!navigator.onLine)return;
  try{
    const p=pushLocal(),reg=await navigator.serviceWorker.ready;let sub=await reg.pushManager.getSubscription();
    if(sub&&sub.endpoint===p.endpoint&&p.tz===Intl.DateTimeFormat().resolvedOptions().timeZone)return;
    if(!sub)sub=await reg.pushManager.subscribe({userVisibleOnly:true,applicationServerKey:await getPushKey()});
    const old=p.endpoint;await pushSave(sub,p.prefs);if(old!==sub.endpoint)await pushDrop(old);
  }catch(e){}
}
function appBadge(){ // tallet på ikonet følger med, når der krydses af
  if(!navigator.setAppBadge||!pushOn())return;
  const {open,late}=todayData(),n=open.length+late.length;(n?navigator.setAppBadge(n):navigator.clearAppBadge()).catch(()=>{});
}

function pushPanel(){
  const box=h('div',{class:'panel'}),text=(...t)=>h('small',null,...t);
  const draw=(msg='')=>{
    const kids=[h('h2',null,'Beskeder')],out=h('small',{role:'status'},msg),work=(btn,fn,done)=>async()=>{btn.disabled=true;out.textContent='Et øjeblik …';try{await fn();draw(done)}catch(e){btn.disabled=false;out.textContent=e.name==='TypeError'||e.name==='AbortError'?'Ingen forbindelse. Prøv igen.':e.status===404||e.status>=500?'Det gik ikke. Prøv igen, eller slå beskeder fra og til.':e.message}};
    const button=(l,cls,fn,done)=>{const b=h('button',{type:'button',class:'btn '+cls},l);b.addEventListener('click',work(b,fn,done));return b};
    const p=pushLocal(),prefs={...PREFS0,...(p&&p.prefs)};
    if(!pushCan())kids.push(text(IOS?'På iPhone kan Jarvis sende beskeder, når den ligger på hjemmeskærmen: tryk på Del, vælg “Føj til hjemmeskærm”, og åbn den derfra.':'Browseren her kan ikke vise beskeder.'));
    else if(!session())kids.push(text('Log ind under Synkronisering, så kan Jarvis sende beskeder, også når den er lukket.'));
    else if(Notification.permission==='denied')kids.push(text('Beskeder er slået fra for Jarvis på denne enhed. Slå dem til i enhedens eller browserens indstillinger.'));
    else if(!pushOn()){
      getPushKey().catch(()=>{});
      kids.push(text('Jarvis kan skrive til dig, også når den er lukket: om morgenen med dagens ting, lige før en aftale og om aftenen, hvis noget mangler. Gælder kun denne enhed.'),button('Slå beskeder til','main',()=>pushStart(prefs),'Slået til. Prøv at sende en prøve.'));
    }else{
      const sel=(label,k,opts)=>{
        const s=h('select',{'aria-label':label},opts.map(([v,l])=>h('option',{value:String(v),selected:String(prefs[k])===String(v)},l)));
        s.addEventListener('change',async()=>{out.textContent='Gemmer …';const next={...prefs,[k]:k==='before'?+s.value:s.value};
          try{const sub=await (await navigator.serviceWorker.ready).pushManager.getSubscription();if(!sub)throw new Error('Slå beskeder fra og til igen.');await pushSave(sub,next);prefs[k]=next[k];out.textContent='Gemt'}
          catch(e){s.value=String(prefs[k]);out.textContent=e.name==='TypeError'||e.name==='AbortError'?'Ingen forbindelse. Det er ikke gemt.':e.message}});
        return h('label',{class:'field'},h('span',{class:'label'},label),s);
      };
      const hours=(a,b)=>[['','Nej tak'],...Array.from({length:(b-a)*2+1},(_,i)=>hhmm(a*60+i*30)).map(t=>[t,'Kl. '+t])];
      kids.push(sel('Dagens ting','morning',hours(5,11)),sel('Før en aftale','before',[[0,'Nej tak'],[10,'10 min før'],[30,'30 min før'],[60,'1 time før'],[120,'2 timer før']]),sel('Det, der mangler','evening',hours(16,23)),
        h('div',{class:'row'},button('Send en prøve','',()=>pushCall({do:'test',endpoint:p.endpoint}),'Sendt. Den kommer om et øjeblik.'),button('Slå fra','ghost',pushStop,'Slået fra på denne enhed.')));
    }
    box.replaceChildren(...kids,out);
  };
  draw();return box;
}
