/* Jarvis: det, der sker uden for appen. Vejret (Open-Meteo), strømprisen (Elprisen lige nu) og projektet på GitHub.
   Alt er åbne tjenester uden nøgle og uden betaling. Svarene gemmes på enheden, så det også virker uden net.
   Det, man har valgt, ligger i settings.ude og synkroniseres: {by:{name,lat,lon}, strom:'DK1'|'DK2', github:false (slået fra)} */
'use strict';
if(typeof module!=='undefined')Object.assign(globalThis,require('./core.js'),require('./tid.js'));

/* ---------- Vejret ---------- */
const WMO=[[0,'klart','☀️'],[1,'mest klart','🌤️'],[2,'let skyet','⛅'],[3,'overskyet','☁️'],[48,'tåge','🌫️'],[57,'støvregn','🌦️'],[67,'regn','🌧️'],[77,'sne','🌨️'],[82,'byger','🌦️'],[86,'snebyger','🌨️'],[99,'torden','⛈️']];
const skyOf=c=>{const x=WMO.find(x=>c<=x[0])||WMO[3];return {text:x[1],icon:x[2]}};
const numOr=v=>typeof v==='number'&&isFinite(v)?v:null;
/* Dagens kode er den værste time, så lidt støvregn om natten ville give regn hele dagen, og 10 mm støvregn ville lyde af ingenting */
const dayCode=(c,rain,chance)=>c<51||c>86?c:chance!=null&&chance<30||c<71&&rain<1?3:c<=57&&rain>=2?61:c;
function readWeather(j){ // svaret fra Open-Meteo -> {days:{dato:{...}}, hours:{'YYYY-MM-DDTHH':{temp,rain,code}}}
  const d=j&&j.daily,o={days:{},hours:{}};if(!d||!Array.isArray(d.time))throw new Error('Uventet svar om vejret.');
  const at=(k,i)=>numOr((d[k]||[])[i]),H=j.hourly||{};
  d.time.forEach((t,i)=>{if(isDay(t))o.days[t]={code:dayCode(at('weather_code',i)??3,at('precipitation_sum',i)??0,at('precipitation_probability_max',i)),max:at('temperature_2m_max',i),min:at('temperature_2m_min',i),rain:at('precipitation_sum',i)??0,chance:at('precipitation_probability_max',i),wind:at('wind_speed_10m_max',i)??0}});
  (H.time||[]).forEach((t,i)=>o.hours[String(t).slice(0,13)]={temp:numOr((H.temperature_2m||[])[i]),rain:numOr((H.precipitation||[])[i])??0,code:numOr((H.weather_code||[])[i])??3});
  return o;
}
/* Dårligt til noget udendørs: regn, der kan mærkes, eller hård vind (m/s) */
const wet=d=>!!d&&d.rain>=2&&(d.chance==null||d.chance>=50),windy=d=>!!d&&d.wind>=14;
const badDay=d=>wet(d)||windy(d);
const fineDay=d=>!!d&&d.rain<1&&d.wind<11;
const OUTSIDE=/(?:^|\s)(?:løbe?|løbetur|gåtur|cykl(?:e|er|etur)|cykeltur|vandre(?:tur)?|haven|hækken?|græs(?:set)?|slå\s+græs|bilvask|vask(?:e)?\s+bilen|tagrende[nr]?|terrassen?|altanen?|grille?|fodbold|udendørs|udenfor|skoven|stranden)(?=[\s,.!]|$)/i;
const INSIDE=/løbebånd|indendørs|løbesko|(?:^|\s)(?:købe?|bestil|læs)\s/i;
const outside=t=>OUTSIDE.test(t.title)&&!INSIDE.test(t.title);
/* Hvornår på dagen begynder det at regne? '' når det ikke gør, eller det allerede regner */
function rainFrom(w,date,hour){
  const wetAt=h=>{const x=w.hours[date+'T'+pad(h)];return !!x&&x.rain>=.3};
  if(wetAt(hour))return '';
  for(let h=hour+1;h<24;h++)if(wetAt(h))return pad(h)+':00';
  return '';
}

/* ---------- Strømmen ---------- */
function readPower(lists){ // én eller flere dage -> [{t:'YYYY-MM-DDTHH',kr}] med moms. Kvarter lægges sammen til timer
  const by=new Map();
  for(const x of lists.flat()){
    const t=String(x&&x.time_start||'').slice(0,13),p=numOr(x&&x.DKK_per_kWh);if(!/^\d{4}-\d\d-\d\dT\d\d$/.test(t)||p==null)continue;
    const a=by.get(t)||[];a.push(p*1.25);by.set(t,a);
  }
  return [...by].map(([t,a])=>({t,kr:a.reduce((x,y)=>x+y,0)/a.length})).sort((a,b)=>a.t<b.t?-1:1);
}
/* Den billigste (eller dyreste) stribe timer i dagtimerne. from er 'YYYY-MM-DDTHH' */
function powerWindow(hours,{from,date='',len=3,high=false}){
  const xs=hours.filter(x=>x.t>=from&&(!date||x.t.startsWith(date))&&+x.t.slice(11)>=6&&+x.t.slice(11)<23);let best=null;
  for(let i=0;i+len<=xs.length;i++){
    const w=xs.slice(i,i+len),a=w[0].t,z=w[len-1].t;
    if(a.slice(0,10)!==z.slice(0,10)||+z.slice(11)-+a.slice(11)!==len-1)continue;
    const avg=w.reduce((s,x)=>s+x.kr,0)/len;
    if(!best||(high?avg>best.kr:avg<best.kr))best={date:a.slice(0,10),start:+a.slice(11),end:+z.slice(11)+1,kr:avg};
  }
  return best;
}
const worthIt=(lo,hi)=>!!lo&&!!hi&&hi.kr-lo.kr>=.25&&lo.kr<=hi.kr*.75; // er der ikke rigtig forskel, er det ligegyldigt hvornår
const HUNGRY=/(?:^|\s)(?:vaske?\s+(?:tøj|sengetøj|håndklæder)|vasketøj(?:et)?|tøjvask|sengetøj|opvask(?:emaskinen?)?|vaskemaskinen?|tørretumbler(?:en)?|(?:op)?lade?\s+(?:el)?bilen?)(?=[\s,.!]|$)/i;
const krPr=n=>n.toLocaleString('da-DK',{minimumFractionDigits:2,maximumFractionDigits:2})+' kr.';

/* ---------- Forslag ud fra vejr og strøm ----------
   Samme form som ideas() i viden.js. do er det, der sker ved et tryk */
function outIdeas(db,out,now=new Date()){
  const T=today(),quiet=db.settings.quiet||{},w=out.weather,p=out.power,res=[],add=o=>{if(!(quiet[o.key]>=T))res.push(o)};
  const open=db.tasks.filter(t=>!(t.kind==='once'&&t.done)&&!doneToday(t)&&!(t.kind==='chore'&&t.unit==='d'&&t.every===1));
  if(w)for(const t of open.filter(t=>outside(t)&&!staysPut(t))){
    const d=due(t),day=w.days[d];if(!d||d<T||diff(T,d)>3||!badDay(day))continue;
    const ends=t.kind==='once'?goalEnd(t.goals,db.goals):'';
    let to='';for(let i=1;i<=5&&!to;i++){const x=addDays(d,i);if(fineDay(w.days[x])&&(!ends||x<=ends))to=x}
    if(to)add({key:'vejr:'+t.id+':'+d,kind:'weather',task:t.id,to,text:`Der er udsigt til ${wet(day)?'regn':'hård vind'} ${relDay(d)}, og “${t.title}” er udenfor. ${cap1(relDay(to))} ser bedre ud.`});
  }
  if(p&&p.length){
    const from=iso(now)+'T'+pad(now.getHours()+1);
    for(const t of open.filter(t=>HUNGRY.test(t.title)&&!t.time)){
      const d=due(t),day=t.kind==='chore'&&d<T?T:d;if(!day||day<T)continue;
      const lo=powerWindow(p,{from,date:day}),hi=powerWindow(p,{from,date:day,high:true});
      if(worthIt(lo,hi))add({key:'strom:'+t.id+':'+day,kind:'power',task:t.id,date:day,time:pad(lo.start)+':00',text:`Strømmen er billigst ${relDay(day)} kl. ${lo.start}-${lo.end}. Skal “${t.title}” ligge der?`});
    }
  }
  return res;
}
const cap1=s=>s[0].toUpperCase()+s.slice(1);
function takeOutIdea(db,x){
  const t=db.tasks.find(t=>t.id===x.task);if(!t)return;
  if(x.kind==='weather'){if(t.kind==='chore')t.next=x.to;else{t.date=x.to;t.picked=x.to}return}
  t.time=x.time;if(t.kind==='chore'){if(due(t)!==x.date)t.next=x.date}else t.fixed=false; // et klokkeslæt gør den ellers til en aftale
}
/* Det, Jarvis får at vide i samtalen. Kun tal og faste ord, ingen tekst udefra. */
function outFacts(out,now=new Date()){
  const T=today(),L=[];
  if(out.weather)for(let i=0;i<7;i++){const d=addDays(T,i),x=out.weather.days[d];if(x)L.push(`Vejret ${WD[dt(d).getDay()]} ${d}: ${skyOf(x.code).text}, ${x.min==null?'?':Math.round(x.min)} til ${x.max==null?'?':Math.round(x.max)} grader, ${Math.round(x.rain)} mm regn, vind ${Math.round(x.wind)} m/s`)}
  if(out.power){const lo=powerWindow(out.power,{from:iso(now)+'T'+pad(now.getHours()+1)});if(lo)L.push(`Strømmen er billigst ${WD[dt(lo.date).getDay()]} ${lo.date} kl. ${lo.start}-${lo.end}`)}
  for(let i=0;i<21;i++){const d=addDays(T,i),n=holiday(d);if(n)L.push(`${d} er ${n}`)}
  return L.join('\n');
}
/* ---------- Find vej ---------- */
const placeIn=note=>{const m=String(note||'').match(/^\s*(?:sted|adresse)\s*:\s*(.+)$/im);return m?m[1].trim().slice(0,200):''};
const mapLink=p=>'https://www.google.com/maps/dir/?api=1&destination='+encodeURIComponent(p);

if(typeof module!=='undefined')module.exports={readWeather,skyOf,badDay,fineDay,outside,rainFrom,readPower,powerWindow,outIdeas,takeOutIdea,outFacts,placeIn,mapLink,HUNGRY};

/* ---------- Hentning ---------- */
const OUT_KEY='jarvis-ude';
const Out={weather:null,power:null,git:null,busy:false,error:{}};
const HOLD={weather:45*6e4,power:60*6e4,git:15*6e4}; // hvor længe et svar er friskt nok
const udeSet=()=>DB.settings.ude||{};
const setUde=(patch,msg)=>commit(()=>{const u={...udeSet(),...patch};for(const k of Object.keys(u))if(u[k]==null)delete u[k];DB.settings=normSettings({...DB.settings,ude:u})},msg);
const gitRepo=()=>{const m=location.hostname.match(/^([a-z0-9-]+)\.github\.io$/i),r=location.pathname.split('/')[1];return m&&/^[\w.-]+$/.test(r||'')?m[1]+'/'+r:''}; // appens egen adresse siger, hvilket projekt det er
async function getJSON(url){
  const c=new AbortController(),t=setTimeout(()=>c.abort(),12000);
  try{const r=await fetch(url,{signal:c.signal,credentials:'omit',referrerPolicy:'no-referrer'});if(!r.ok){const e=new Error('Fejl '+r.status);e.status=r.status;throw e}return await r.json()}finally{clearTimeout(t)}
}
const LOAD={
  weather:{key:()=>udeSet().by?udeSet().by.lat+','+udeSet().by.lon:'',get:async()=>{
    const {lat,lon}=udeSet().by;
    return readWeather(await getJSON('https://api.open-meteo.com/v1/forecast?'+new URLSearchParams({latitude:lat,longitude:lon,timezone:'Europe/Copenhagen',wind_speed_unit:'ms',forecast_days:8,
      daily:'weather_code,temperature_2m_max,temperature_2m_min,precipitation_sum,precipitation_probability_max,wind_speed_10m_max',hourly:'temperature_2m,precipitation,weather_code'})));
  }},
  power:{key:()=>udeSet().strom?udeSet().strom+today()+(new Date().getHours()>=13?'b':'a'):'',get:async()=>{ // morgendagens priser kommer tidligst kl. 13
    const one=d=>getJSON(`https://www.elprisenligenu.dk/api/v1/prices/${d.slice(0,4)}/${d.slice(5)}_${udeSet().strom}.json`);
    const a=await one(today()),b=new Date().getHours()>=13?await one(addDays(today(),1)).catch(()=>[]):[];
    const xs=readPower([a,b]);if(!xs.length)throw new Error('Uventet svar om strømmen.');return xs;
  }},
  git:{key:()=>udeSet().github===false?'':gitRepo(),get:async()=>{
    const r='https://api.github.com/repos/'+gitRepo(),owner=gitRepo().split('/')[0].toLowerCase();
    const [prs,log]=await Promise.all([getJSON(r+'/pulls?state=open&per_page=30'),getJSON(r+'/commits?per_page=5')]);
    // alle kan foreslå noget i et åbent projekt, så kun ejerens egne vises
    return {prs:prs.filter(p=>p.user&&p.user.login.toLowerCase()===owner&&!p.draft).map(p=>({n:p.number,title:String(p.title).slice(0,160),on:String(p.created_at).slice(0,10)})),
      log:log.map(c=>({title:String(c.commit.message).split('\n')[0].slice(0,160),on:String(c.commit.committer.date).slice(0,10)}))};
  }},
};
function readOut(){
  let s={};try{s=JSON.parse(localStorage.getItem(OUT_KEY))||{}}catch(e){}
  for(const k of Object.keys(LOAD)){const x=s[k],key=LOAD[k].key();Out[k]=x&&key&&(x.key===key||k==='power'&&x.key.slice(0,13)===key.slice(0,13))?x.data:null}
  return s;
}
async function loadOut(force){
  const s=readOut();if(Out.busy||!navigator.onLine)return;Out.busy=true;
  try{
    await Promise.all(Object.keys(LOAD).map(async k=>{
      const key=LOAD[k].key(),x=s[k];if(!key){delete s[k];Out.error[k]='';return}
      if(!force&&x&&x.key===key&&Date.now()-x.at<HOLD[k])return;
      try{const data=await LOAD[k].get();if(LOAD[k].key()===key)s[k]={key,at:Date.now(),data};Out.error[k]=''}
      catch(e){Out.error[k]=e.status===403||e.status===429?'Der er spurgt for mange gange. Prøver igen senere.':'Kunne ikke hentes lige nu.'}
    }));
    try{localStorage.setItem(OUT_KEY,JSON.stringify(s))}catch(e){}
  }finally{Out.busy=false}
  readOut();const r=(location.hash.slice(1)||'idag').split('/')[0];
  if(r==='idag')renderSoon();
}

/* ---------- Linjen på I dag ---------- */
function outBits(){
  const n=new Date(),T=today(),h0=n.getHours(),out=[];
  const w=Out.weather,d=w&&w.days[T];
  if(d){const x=w.hours[T+'T'+pad(h0)],s=skyOf(x?x.code:d.code),from=rainFrom(w,T,h0),t=x&&x.temp!=null?x.temp:d.max;
    out.push(['weather',s.icon,(t==null?'':Math.round(t)+'° · ')+s.text+(from?' · regn fra '+from.slice(0,2):windy(d)?' · hård vind':'')])}
  if(Out.power){const lo=powerWindow(Out.power,{from:T+'T'+pad(h0+1)});if(lo)out.push(['power','⚡','billigst '+(lo.date===T?'':relDay(lo.date)+' ')+'kl. '+lo.start+'-'+lo.end])}
  if(Out.git&&Out.git.prs.length)out.push(['git','🛠️',Out.git.prs.length===1?'1 åben ændring':Out.git.prs.length+' åbne ændringer']);
  return out;
}
function outStrip(){
  const chip=(...kids)=>h('button',{type:'button',class:'chip',onclick:()=>openOut()},kids);
  return h('div',{class:'ude'},outBits().map(([,i,l])=>chip(h('span',{'aria-hidden':'true'},i),l)),
    !udeSet().by&&!(DB.settings.quiet||{}).ude?[chip('Vis vejret og strømprisen her'),h('button',{type:'button',class:'chip','aria-label':'Skjul forslaget om vejret',onclick:()=>commit(()=>hush('ude',3650),'Du finder det under Mere → Forbindelser')},'✕')]:null);
}
function openOut(){ // arket med det hele
  const dlg=$('#sheet'),T=today(),kids=[],w=Out.weather,p=Out.power,g=Out.git,u=udeSet();
  if(w)kids.push(h('div',{class:'field'},h('span',{class:'label'},'Vejret i '+u.by.name),h('div',{class:'wdays'},Object.entries(w.days).filter(([d])=>d>=T).slice(0,7).map(([d,x])=>h('div',null,
    h('b',null,d===T?'I dag':cap1(WD[dt(d).getDay()].slice(0,3))),h('span',{title:skyOf(x.code).text,role:'img','aria-label':skyOf(x.code).text},skyOf(x.code).icon),h('span',null,x.max==null?'–':Math.round(x.max)+'°'),h('small',null,x.min==null?'':Math.round(x.min)+'°'),h('small',null,x.rain>=.5?Math.round(x.rain)+' mm':'tørt'))))));
  if(p){const from=T+'T'+pad(new Date().getHours()+1),lo=powerWindow(p,{from}),hi=powerWindow(p,{from,high:true}),line=(l,x)=>x?h('li',null,h('span',null,l+' '+relDay(x.date)+' kl. '+x.start+'-'+x.end),h('span',{class:'mono',style:{flex:'none'}},krPr(x.kr))):null;
    kids.push(h('div',{class:'field'},h('span',{class:'label'},'Strøm'),h('ul',{class:'facts'},line('Billigst',lo),line('Dyrest',hi)),h('small',null,'Pris pr. kWh med moms, men uden afgifter og transport.')))}
  if(g)kids.push(h('div',{class:'field'},h('span',{class:'label'},'Jarvis på GitHub'),
    g.prs.length?h('small',null,'Ændringer, der ikke er taget i brug endnu. Læs beskrivelsen først, for den siger, om ændringen er klar. Er den det, tager du den i brug med “Merge pull request”.'):h('small',null,'Ingen åbne ændringer.'),
    h('ul',{class:'facts'},g.prs.map(x=>h('li',null,h('span',null,h('a',{href:'https://github.com/'+gitRepo()+'/pull/'+x.n,target:'_blank',rel:'noopener noreferrer'},x.title),h('small',{style:{display:'block'}},'nr. '+x.n+' · '+relDay(x.on)))))),
    h('details',null,h('summary',{class:'label',style:{cursor:'pointer'}},'Senest taget i brug'),h('ul',{class:'facts'},g.log.map(x=>h('li',null,h('span',null,x.title),h('small',null,relDay(x.on))))))));
  dlg.replaceChildren(h('form',{method:'dialog',onsubmit:e=>e.preventDefault()},h('header',null,h('h3',null,'Udenfor'),h('button',{type:'button',class:'icon','aria-label':'Luk',onclick:()=>dlg.close()},svg(I.x))),
    kids,u.by&&u.strom?null:outForm(()=>openOut()),kids.length?h('small',null,'Kilder: ',w?h('a',{href:'https://open-meteo.com/',target:'_blank',rel:'noopener noreferrer'},'Open-Meteo.com'):null,w&&p?' og ':'',p?h('a',{href:'https://www.elprisenligenu.dk/',target:'_blank',rel:'noopener noreferrer'},'Elprisen lige nu.dk'):null,g&&!w&&!p?'GitHub':''):null));
  if(!dlg.open)dlg.showModal();
}
function outForm(done=()=>{}){ // vælg by og landsdel
  const u=udeSet(),q=h('input',{placeholder:'Din by eller dit postnummer','aria-label':'By eller postnummer',enterkeyhint:'search'}),res=h('div',{class:'chips',role:'status'});
  const find=async()=>{
    const s=q.value.trim();if(s.length<2)return;res.replaceChildren(h('small',null,'Søger …'));
    try{
      const j=await getJSON('https://geocoding-api.open-meteo.com/v1/search?'+new URLSearchParams({name:s,count:5,language:'da',countryCode:'DK'}));
      const xs=(j.results||[]).filter(x=>numOr(x.latitude)!=null&&numOr(x.longitude)!=null);
      res.replaceChildren(...(xs.length?xs.map(x=>h('button',{type:'button',class:'chip',onclick:async()=>{
        const lon=x.longitude,lat=x.latitude;
        setUde({by:{name:String(x.name),lat:+lat.toFixed(2),lon:+lon.toFixed(2)},strom:lon>10.95?'DK2':'DK1'},'Gemt'); // delingen går ved Storebælt
        await loadOut(true);done();
      }},x.name+(x.admin1?', '+String(x.admin1).replace(/^Region\s+/,''):''))):[h('small',null,'Ingen by fundet.')]));
    }catch(e){res.replaceChildren(h('small',null,'Kunne ikke søge lige nu. Prøv igen om lidt.'))}
  };
  q.addEventListener('keydown',e=>{if(e.key==='Enter'){e.preventDefault();find()}});
  return h('div',{class:'field'},h('span',{class:'label'},u.by?'Skift by':'Hvor bor du?'),h('div',{class:'quick'},q,h('button',{type:'button',class:'btn',onclick:find},'Find')),res);
}

/* ---------- Under Mere ---------- */
function outPanel(){
  const u=udeSet(),sw=(l,sub,on,fn)=>h('button',{type:'button',class:'mayrow',role:'switch','aria-checked':String(on),onclick:fn},h('span',null,l,h('small',null,sub)),h('i',{'aria-hidden':'true'}));
  const err=Object.values(Out.error).find(Boolean),repo=gitRepo();
  return h('div',{class:'panel'},h('h2',null,'Forbindelser'),h('small',null,'Vejr og strømpriser vises øverst på I dag, og Jarvis bruger dem i samtalen og i sine forslag. Det er gratis og kræver ingen nøgle. Byen gælder alle dine enheder, og kun dens omtrentlige placering sendes til vejrtjenesten.'),
    u.by?h('div',{class:'facts'},h('li',null,h('span',null,'Vejret i '+u.by.name),h('button',{type:'button',class:'icon','aria-label':'Fjern vejret',onclick:()=>{setUde({by:null},'Vejret er slået fra');readOut()}},svg(I.x)))):null,
    outForm(render),
    u.by||u.strom?h('div',null,sw('Strømprisen',u.strom==='DK2'?'Øst for Storebælt':'Vest for Storebælt',!!u.strom,()=>{setUde({strom:u.strom?null:u.by&&u.by.lon>10.95?'DK2':'DK1'},'Gemt');loadOut()})):null,
    repo?h('div',null,sw('Jarvis på GitHub','Viser åbne ændringer til appen.',u.github!==false,()=>{setUde({github:u.github===false?null:false},'Gemt');loadOut()})):null,
    err?h('small',{role:'status'},err):null);
}
function placeRow(t){const p=placeIn(t.note);return p?h('div',{class:'field'},h('span',{class:'label'},'Sted'),h('a',{class:'btn sm',href:mapLink(p),target:'_blank',rel:'noopener noreferrer'},'Find vej til '+p)):null}
function startOut(){
  readOut();loadOut();
  addEventListener('online',()=>loadOut());
  document.addEventListener('visibilitychange',()=>{if(!document.hidden)loadOut()});
  setInterval(()=>{if(!document.hidden)loadOut()},5*6e4);
}
