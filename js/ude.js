/* Jarvis: det, der sker uden for appen. Projektet på GitHub, helligdage til samtalen og vejen til et sted.
   GitHub hentes kun, når man folder “Jarvis på GitHub” ud under Mere. Kræver ingen nøgle. */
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

function placeRow(t){const p=placeIn(t.note);return p?h('div',{class:'field'},h('span',{class:'label'},'Sted'),h('a',{class:'btn sm',href:mapLink(p),target:'_blank',rel:'noopener noreferrer'},'Find vej til '+p)):null}

/* ---------- GitHub, foldet sammen under Mere ---------- */
const gitRepo=()=>{const m=location.hostname.match(/^([a-z0-9-]+)\.github\.io$/i),r=location.pathname.split('/')[1];return m&&/^[\w.-]+$/.test(r||'')?m[1]+'/'+r:''}; // appens egen adresse siger, hvilket projekt det er
async function getJSON(url){
  const c=new AbortController(),t=setTimeout(()=>c.abort(),12000);
  try{const r=await fetch(url,{signal:c.signal,credentials:'omit',referrerPolicy:'no-referrer'});if(!r.ok){const e=new Error('Fejl '+r.status);e.status=r.status;throw e}return await r.json()}finally{clearTimeout(t)}
}
async function getGit(){
  const r='https://api.github.com/repos/'+gitRepo(),owner=gitRepo().split('/')[0].toLowerCase();
  const [prs,log]=await Promise.all([getJSON(r+'/pulls?state=open&per_page=30'),getJSON(r+'/commits?per_page=5')]);
  // alle kan foreslå noget i et åbent projekt, så kun ejerens egne vises
  return {prs:prs.filter(p=>p.user&&p.user.login.toLowerCase()===owner&&!p.draft).map(p=>({n:p.number,title:String(p.title).slice(0,160),on:String(p.created_at).slice(0,10)})),
    log:log.map(c=>({title:String(c.commit.message).split('\n')[0].slice(0,160),on:String(c.commit.committer.date).slice(0,10)}))};
}
function outPanel(){
  const repo=gitRepo();if(!repo)return null;
  const body=h('div',{role:'status'});let busy=false,done=false;
  const row=(title,on,href)=>h('li',null,h('span',null,href?h('a',{href,target:'_blank',rel:'noopener noreferrer'},title):title,h('small',{style:{display:'block'}},relDay(on))));
  const load=async()=>{
    if(busy||done)return;busy=true;body.replaceChildren(h('small',null,'Henter…'));
    try{
      const g=await getGit();done=true;
      body.replaceChildren(h('small',null,g.prs.length?'Ændringer, der ikke er taget i brug endnu:':'Ingen åbne ændringer.'),
        g.prs.length?h('ul',{class:'facts'},g.prs.map(x=>row(x.title,x.on,'https://github.com/'+repo+'/pull/'+x.n))):'',
        h('small',null,'Senest taget i brug:'),h('ul',{class:'facts'},g.log.map(x=>row(x.title,x.on))));
    }catch(e){body.replaceChildren(h('small',null,e.status===403||e.status===429?'Der er spurgt for mange gange. Prøv igen om en time.':'Kunne ikke hentes lige nu. Fold ud igen for at prøve igen.'))}
    busy=false;
  };
  return h('details',{class:'panel',ontoggle:e=>{if(e.currentTarget.open)load()}},h('summary',{class:'label',style:{cursor:'pointer'}},'Jarvis på GitHub'),body);
}
try{localStorage.removeItem('jarvis-ude')}catch(e){} // gemte svar fra dengang, det blev vist på I dag
