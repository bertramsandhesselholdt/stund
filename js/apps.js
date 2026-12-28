/* Jarvis: ens egne apps og ønskelisten fra Ønskeskyen.
   Apps er links, som ligger i settings.apps og følger med til alle enheder. Det, der er inde i dem, kan Jarvis ikke se.
   Ønskelisten er settings.sky (listens id). Ønskerne hentes gennem supabase/functions/jarvis-onsker og gemmes kun som en kopi på enheden. */
'use strict';
if(typeof module!=='undefined')Object.assign(globalThis,require('./core.js'));

const wishlistId=s=>{const m=String(s||'').trim().match(/^(?:https?:\/\/)?(?:[\w-]+\.)*(?:onskeskyen|gowish)\.[a-z]{2,3}\/(?:[a-z-]{2,5}\/)?wishlists?\/([\w-]{6,40})(?:[/?#].*)?$/i);return m?m[1]:''};
const wishlistLink=id=>'https://onskeskyen.dk/da/wishlists/'+id;
const skyWishId=w=>'sky-'+w.id;
const skyToWish=w=>normWish({id:skyWishId(w),title:w.title,price:!w.currency||w.currency==='DKK'?w.price:0,url:w.url,created:today()});
const skyPrice=w=>!w.price?'':!w.currency||w.currency==='DKK'?kr(w.price):w.price.toLocaleString('da-DK')+' '+w.currency;
/* #tilslut?app=Navn|https://…&onsker=https://… lægger det hele ind med ét tryk. Efter # sendes det ikke til nogen server. */
function readConnect(hash){
  const m=String(hash||'').match(/^#tilslut\?(.*)$/);if(!m)return null;
  const q=new URLSearchParams(m[1]);
  return {apps:q.getAll('app').map(a=>{const i=a.indexOf('|');return normApp({name:a.slice(0,Math.max(0,i)),url:a.slice(i+1)})}).filter(Boolean),sky:wishlistId(q.get('onsker'))};
}
if(typeof module!=='undefined')module.exports={wishlistId,wishlistLink,skyToWish,skyPrice,readConnect};

/* ---------- Mine apps ---------- */
const myApps=()=>DB.settings.apps||[];
const putApp=a=>DB.settings.apps=[...myApps().filter(x=>x.url!==a.url),a];
function appsGroup(){
  const name=h('input',{placeholder:'Navn','aria-label':'Appens navn',maxLength:60,required:true}),url=h('input',{type:'url',placeholder:'https://','aria-label':'Link til appen',required:true}),out=h('small',{role:'status'});
  const form=h('form',{class:'syncform'},name,url,h('button',{class:'btn main',type:'submit'},'Tilføj'),out);
  form.addEventListener('submit',e=>{e.preventDefault();const a=normApp({name:name.value,url:url.value});
    if(!a){out.textContent='Linket skal starte med https://';return}
    document.activeElement&&document.activeElement.blur();commit(()=>putApp(a),a.name+' er lagt ind')});
  const xs=myApps();
  return setGroup('Mine apps',
    xs.map(a=>h('a',{class:'applink',href:a.url,target:'_blank',rel:'noopener noreferrer'},h('span',null,a.name),svg(I.right,'chev'))),
    setFold('apps',xs.length?'Tilføj eller fjern':'Tilføj en app',null,h('div',{class:'panel'},
      h('small',null,'Læg links ind til dine egne apps, fx fra Claude eller GitHub, så du kan åbne dem herfra. Jarvis kan ikke se, hvad der ligger i dem.'),form,
      xs.length?h('div',{class:'row'},xs.map(a=>h('button',{type:'button',class:'btn sm danger',onclick:()=>commit(()=>{const left=myApps().filter(x=>x.id!==a.id);if(left.length)DB.settings.apps=left;else delete DB.settings.apps},a.name+' er fjernet')},'Fjern '+a.name))):null)));
}

/* ---------- Ønskeskyen ---------- */
const SKYSTORE='jarvis-onsker',SKY_WAIT=30*60000; // højst hver halve time af sig selv
const skyCache=()=>{const c=readLS(SKYSTORE);return c&&c.list===DB.settings.sky&&Array.isArray(c.wishes)?c:null};
const Sky={busy:null,tried:0,list:'',error:'',all:false};
const skySay=e=>e.auth?e.message:e.message==='gone'?'Listen findes ikke længere, eller den er gjort privat.':e.name==='TypeError'||e.name==='AbortError'?'Ingen forbindelse. Prøv igen.':e.status===404?'Serverdelen er ikke lagt op endnu.':'Ønskeskyen svarede ikke som ventet. Prøv igen senere.';
async function skyRound(){
  const list=DB.settings.sky;Sky.tried=Date.now();Sky.list=list;
  try{
    const r=await api('/functions/v1/jarvis-onsker',{method:'POST',token:await token(),body:{list}});
    if(DB.settings.sky!==list)return; // skiftet eller fjernet imens
    try{writeLS(SKYSTORE,{list,at:Date.now(),title:r.title,wishes:r.wishes})}catch(e){}
    Sky.error='';
  }catch(e){Sky.error=skySay(e)}
}
function skyLoad(force){
  if(!DB.settings.sky||!session()||!navigator.onLine)return Sky.busy;
  const c=skyCache(),fresh=Math.max(c?c.at:0,Sky.list===DB.settings.sky?Sky.tried:0);
  if(!force&&Date.now()-fresh<SKY_WAIT)return Sky.busy;
  return Sky.busy=Sky.busy||skyRound().finally(()=>{Sky.busy=null;if(/^(kob|onsker|indstillinger)/.test(route))renderSoon()});
}
function skyRow(w){
  const on=DB.wishes.some(x=>x.id===skyWishId(w)),price=skyPrice(w);
  const name=[h('b',null,w.title),price?h('small',null,price):null];
  return h('div',{class:'skywish'},w.img?h('img',{src:w.img,alt:'',loading:'lazy',referrerPolicy:'no-referrer'}):h('span',{class:'noimg'},svg(I.wish)),
    w.url?h('a',{href:w.url,target:'_blank',rel:'noopener noreferrer'},name):h('div',null,name),
    h('button',{type:'button',class:'btn sm',disabled:on,'aria-label':on?null:'Sæt '+w.title+' på købelisten',onclick:()=>commit(()=>DB.wishes.push(skyToWish(w)),'Sat på købelisten')},on?'På listen':'Køb selv'));
}
function skyCard(){ // på siden Køb, når en liste er forbundet
  if(!DB.settings.sky)return null;
  skyLoad();
  const c=skyCache(),xs=c?c.wishes:[],few=5;
  return h('div',{class:'panel'},h('h2',null,'Ønskeskyen'+(c&&c.title?' · '+c.title:''),c?h('span',{class:'n'},xs.length):null),
    !session()?h('small',null,'Log ind under Mere for at hente ønskerne.'):Sky.error?h('small',null,Sky.error):!c?h('small',null,Sky.busy?'Henter ønskerne …':'Ingen forbindelse.'):!xs.length?h('small',null,'Der er ingen ønsker på listen.'):null,
    h('div',{class:'skylist'},(Sky.all?xs:xs.slice(0,few)).map(skyRow)),
    h('div',{class:'row'},xs.length>few?h('button',{type:'button',class:'btn sm ghost',onclick:()=>{Sky.all=!Sky.all;render()}},Sky.all?'Vis færre':'Se alle '+xs.length):null,
      h('a',{class:'btn sm ghost',href:wishlistLink(DB.settings.sky),target:'_blank',rel:'noopener noreferrer'},'Åbn Ønskeskyen')));
}
function skyPanel(){
  const out=h('small',{role:'status'},Sky.error),id=DB.settings.sky,c=skyCache();
  if(id)return h('div',{class:'panel'},h('h2',null,'Ønskeskyen'),
    h('small',null,(c?`“${c.title}” med ${c.wishes.length} ønsker`:'Listen')+' vises på siden Køb og hentes igen højst hver halve time. Jarvis viser aldrig, hvad der er reserveret, så gaverne ikke bliver afsløret.'),
    h('div',{class:'row'},h('button',{type:'button',class:'btn',onclick:async()=>{out.textContent='Henter …';const p=skyLoad(true);if(p)await p;else out.textContent=session()?'Ingen forbindelse.':'Log ind under Synkronisering først.'}},'Hent nu'),
      h('button',{type:'button',class:'btn ghost',onclick:()=>commit(()=>{delete DB.settings.sky;Sky.error='';writeLS(SKYSTORE,null)},'Ønskeskyen er fjernet')},'Fjern')),out);
  const link=h('input',{type:'url',placeholder:'https://onskeskyen.dk/da/wishlists/…','aria-label':'Link til ønskelisten',required:true});
  const form=h('form',{class:'syncform'},link,h('button',{class:'btn main',type:'submit'},'Forbind'),out);
  form.addEventListener('submit',e=>{e.preventDefault();const x=wishlistId(link.value);
    if(!x){out.textContent='Det ligner ikke et link til en ønskeliste. Tryk på Del på listen i Ønskeskyen, og kopiér linket.';return}
    document.activeElement&&document.activeElement.blur();commit(()=>DB.settings.sky=x,'Ønskelisten er forbundet');skyLoad(true)});
  return h('div',{class:'panel'},h('h2',null,'Ønskeskyen'),h('small',null,'Sæt linket til en delt ønskeliste ind, så kan du se ønskerne på siden Køb.'+(session()?'':' Det kræver, at du er logget ind under Synkronisering.')),form);
}

/* ---------- Ét link, der lægger det hele ind ---------- */
function takeConnect(){
  const c=readConnect(location.hash);if(!c)return false;
  history.replaceState(null,'',location.pathname+'#indstillinger');
  const names=[...c.apps.map(a=>a.name),...(c.sky?['Ønskeskyen']:[])];
  if(!names.length){render();toast('Der var ikke noget at lægge ind i linket.');return true}
  commit(()=>{c.apps.forEach(putApp);if(c.sky)DB.settings.sky=c.sky},names.join(', ').replace(/, ([^,]*)$/,' og $1')+' er lagt ind'+(session()?'':' på denne enhed'));
  skyLoad();return true;
}
