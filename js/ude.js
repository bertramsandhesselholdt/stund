/* Jarvis: det, der sker uden for appen. Projektet på GitHub, helligdage til samtalen og vejen til et sted.
   Svaret fra GitHub gemmes på enheden, så det også virker uden net. Kræver ingen nøgle.
   Er GitHub slået fra, ligger det i settings.ude og synkroniseres: {github:false} */
'use strict';
if(typeof module!=='undefined')Object.assign(globalThis,require('./core.js'));

/* Helligdagene de næste tre uger, som Jarvis får at vide i samtalen */
function holiFacts(){
  const T=today(),L=[];
  for(let i=0;i<21;i++){const d=addDays(T,i),n=holiday(d);if(n)L.push(`${d} er ${n}`)}
  return L.join('\n');
}
/* ---------- Find vej ---------- */
const placeIn=note=>{const m=String(note||'').match(/^\s*(?:sted|adresse)\s*:\s*(.+)$/im);return m?m[1].trim().slice(0,200):''};
const mapLink=p=>'https://www.google.com/maps/dir/?api=1&destination='+encodeURIComponent(p);

if(typeof module!=='undefined')module.exports={holiFacts,placeIn,mapLink};

/* ---------- Hentning ---------- */
const OUT_KEY='jarvis-ude';
const Out={git:null,busy:false,error:''},HOLD=15*6e4; // hvor længe et svar er friskt nok
const udeSet=()=>DB.settings.ude||{};
const setUde=(patch,msg)=>commit(()=>{const u={...udeSet(),...patch};for(const k of Object.keys(u))if(u[k]==null)delete u[k];DB.settings=normSettings({...DB.settings,ude:u})},msg);
const gitRepo=()=>{const m=location.hostname.match(/^([a-z0-9-]+)\.github\.io$/i),r=location.pathname.split('/')[1];return m&&/^[\w.-]+$/.test(r||'')?m[1]+'/'+r:''}; // appens egen adresse siger, hvilket projekt det er
async function getJSON(url){
  const c=new AbortController(),t=setTimeout(()=>c.abort(),12000);
  try{const r=await fetch(url,{signal:c.signal,credentials:'omit',referrerPolicy:'no-referrer'});if(!r.ok){const e=new Error('Fejl '+r.status);e.status=r.status;throw e}return await r.json()}finally{clearTimeout(t)}
}
const gitKey=()=>udeSet().github===false?'':gitRepo();
async function getGit(){
  const r='https://api.github.com/repos/'+gitRepo(),owner=gitRepo().split('/')[0].toLowerCase();
  const [prs,log]=await Promise.all([getJSON(r+'/pulls?state=open&per_page=30'),getJSON(r+'/commits?per_page=5')]);
  // alle kan foreslå noget i et åbent projekt, så kun ejerens egne vises
  return {prs:prs.filter(p=>p.user&&p.user.login.toLowerCase()===owner&&!p.draft).map(p=>({n:p.number,title:String(p.title).slice(0,160),on:String(p.created_at).slice(0,10)})),
    log:log.map(c=>({title:String(c.commit.message).split('\n')[0].slice(0,160),on:String(c.commit.committer.date).slice(0,10)}))};
}
function readOut(){
  let s={};try{s=JSON.parse(localStorage.getItem(OUT_KEY))||{}}catch(e){}
  const x=s.git,key=gitKey();Out.git=x&&key&&x.key===key?x.data:null;return x;
}
async function loadOut(){
  const x=readOut(),key=gitKey();if(Out.busy||!navigator.onLine)return;Out.busy=true;
  let git=key?x:undefined;Out.error=key?Out.error:'';
  try{
    if(key&&!(x&&x.key===key&&Date.now()-x.at<HOLD))try{const data=await getGit();git={key,at:Date.now(),data};Out.error=''}
      catch(e){Out.error=e.status===403||e.status===429?'Der er spurgt for mange gange. Prøver igen senere.':'Kunne ikke hentes lige nu.'}
    try{localStorage.setItem(OUT_KEY,JSON.stringify({git}))}catch(e){} // kun GitHub, så gamle svar om vejr og strøm ryddes væk
  }finally{Out.busy=false}
  readOut();const r=(location.hash.slice(1)||'idag').split('/')[0];
  if(r==='idag')renderSoon();
}

/* ---------- Linjen på I dag ---------- */
function outStrip(){
  const n=Out.git?Out.git.prs.length:0;
  return h('div',{class:'ude'},n?h('button',{type:'button',class:'chip',onclick:()=>openOut()},h('span',{'aria-hidden':'true'},'🛠️'),n===1?'1 åben ændring':n+' åbne ændringer'):null);
}
function openOut(){
  const dlg=$('#sheet'),g=Out.git;if(!g)return;
  dlg.replaceChildren(h('form',{method:'dialog',onsubmit:e=>e.preventDefault()},h('header',null,h('h3',null,'Jarvis på GitHub'),h('button',{type:'button',class:'icon','aria-label':'Luk',onclick:()=>dlg.close()},svg(I.x))),
    h('small',null,g.prs.length?'Ændringer, der ikke er taget i brug endnu. Læs beskrivelsen først, for den siger, om ændringen er klar. Er den det, tager du den i brug med “Merge pull request”.':'Ingen åbne ændringer.'),
    h('ul',{class:'facts'},g.prs.map(x=>h('li',null,h('span',null,h('a',{href:'https://github.com/'+gitRepo()+'/pull/'+x.n,target:'_blank',rel:'noopener noreferrer'},x.title),h('small',{style:{display:'block'}},'nr. '+x.n+' · '+relDay(x.on)))))),
    h('details',null,h('summary',{class:'label',style:{cursor:'pointer'}},'Senest taget i brug'),h('ul',{class:'facts'},g.log.map(x=>h('li',null,h('span',null,x.title),h('small',null,relDay(x.on))))))));
  if(!dlg.open)dlg.showModal();
}

/* ---------- Under Mere ---------- */
function outPanel(){
  if(!gitRepo())return null;
  const on=udeSet().github!==false;
  return h('div',{class:'panel'},h('h2',null,'Forbindelser'),
    h('button',{type:'button',class:'mayrow',role:'switch','aria-checked':String(on),onclick:()=>{setUde({github:on?false:null},'Gemt');loadOut()}},h('span',null,'Jarvis på GitHub',h('small',null,'Viser åbne ændringer til appen på I dag.')),h('i',{'aria-hidden':'true'})),
    Out.error?h('small',{role:'status'},Out.error):null);
}
function placeRow(t){const p=placeIn(t.note);return p?h('div',{class:'field'},h('span',{class:'label'},'Sted'),h('a',{class:'btn sm',href:mapLink(p),target:'_blank',rel:'noopener noreferrer'},'Find vej til '+p)):null}
function startOut(){
  readOut();loadOut();
  addEventListener('online',()=>loadOut());
  document.addEventListener('visibilitychange',()=>{if(!document.hidden)loadOut()});
  setInterval(()=>{if(!document.hidden)loadOut()},5*6e4);
}
