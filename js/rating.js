/* Jarvis: mål, der følger skakratingen på Chess.com i stedet for opgaver, fx "Blive 1600 i skak".
   Ratingen hentes fra Chess.coms åbne API uden nøgle. Svaret gemmes på enheden, så det også virker uden net.
   Dage, hvor appen ikke har været åben, udfyldes fra partierne, så der altid er et tal for hver dag. */
'use strict';
if(typeof module!=='undefined')Object.assign(globalThis,require('./core.js'));

/* ---------- Regler ---------- */
const Rate={now:null,at:0,days:{},error:'',busy:false}; // days: {dato: ratingen efter dagens sidste parti}
/* {from,to} når målet følger ratingen, ellers null. Står det i navnet, sker det af sig selv, og 0 % er 200 under målet.
   g.rating er det, man selv har valgt: {from,to}, eller false når målet ikke skal følge ratingen. */
function ratingGoal(g){
  if(!g||g.rating===false)return null;
  if(g.rating)return g.rating;
  const m=/skak|chess/i.test(g.name)&&g.name.match(/(?:^|\D)([1-9]\d{2,3})(?!\d)/),to=m?+m[1]:0;
  return to>=400&&to<=3500?{from:to-200,to}:null;
}
// rundes ned, så 100 % først står der, når målet er nået
const ratingPct=(r,now)=>now==null?0:Math.max(0,Math.min(100,Math.floor((now-r.from)/(r.to-r.from)*100)));
function ratingOn(days,d){ // ratingen, som den stod den dag. null før det første kendte parti
  const k=Object.keys(days).filter(x=>x<=d).sort().pop();return k?days[k]:null;
}
function ratingSince(days,now,n){ // ændringen i dag (0) eller fra for n dage siden
  const was=ratingOn(days,addDays(today(),-Math.max(1,n)));return was==null||now==null?null:now-was;
}
const dayOf=t=>iso(new Date(t*1000));
function readRating(j){ // svaret fra /stats
  const l=j&&j.chess_rapid&&j.chess_rapid.last;
  if(!l||typeof l.rating!=='number'||typeof l.date!=='number')throw new Error('Uventet svar fra Chess.com.');
  return {now:l.rating,day:dayOf(l.date)};
}
function readGames(j,user){ // månedens partier -> {dato: rating}
  const out={};
  (j&&Array.isArray(j.games)?j.games:[]).filter(g=>g.rated&&g.time_class==='rapid'&&g.rules==='chess').sort((a,b)=>a.end_time-b.end_time).forEach(g=>{
    const me=[g.white,g.black].find(p=>p&&String(p.username).toLowerCase()===user);
    if(me&&typeof me.rating==='number')out[dayOf(g.end_time)]=me.rating;
  });
  return out;
}
const weekNeed=(r,now,left)=>left>0&&now<r.to?Math.ceil((r.to-now)/Math.max(1,left/7)):0;
const signed=n=>n>0?'+'+n:n<0?'−'+-n:'±0';

if(typeof module!=='undefined')module.exports={Rate,ratingGoal,ratingPct,ratingOn,ratingSince,readRating,readGames,weekNeed,signed};

/* ---------- Hentning ---------- */
const RATE_KEY='jarvis-rating',RATE_HOLD=15*6e4,RATE_API='https://api.chess.com/pub/player/'+CHESS_USER;
function readRate(){
  let s=null;try{s=JSON.parse(localStorage.getItem(RATE_KEY))}catch(e){}
  if(!s||s.user!==CHESS_USER||typeof s.now!=='number'||!s.days)s={user:CHESS_USER,now:null,at:0,days:{},month:'',filled:''};
  Object.assign(Rate,{now:s.now,at:s.at,days:s.days});return s;
}
async function loadRating(force){
  const s=readRate();
  if(Rate.busy||!navigator.onLine||!DB.goals.some(ratingGoal)||!force&&Date.now()-s.at<RATE_HOLD)return;
  Rate.busy=true;
  try{
    const r=readRating(await getJSON(RATE_API+'/stats')),T=today();
    s.now=r.now;s.at=Date.now();Rate.error='';
    // Månedens partier fylder en halv megabyte, så de hentes højst én gang om dagen, og sidste måned kun én gang
    if(s.filled!==T)try{
      const games=async m=>{try{return readGames(await getJSON(RATE_API+'/games/'+m.replace('-','/')),CHESS_USER)}catch(e){if(e.status===404)return {};throw e}}; // 404: ingen partier den måned
      const m=T.slice(0,7),before=addMonths(m+'-01',-1).slice(0,7);
      if(s.month!==before){Object.assign(s.days,await games(before));s.month=before}
      Object.assign(s.days,await games(m));s.filled=T;
    }catch(e){} // historikken prøves igen næste gang. Tallet nu er det vigtigste
    s.days[r.day]=r.now;
    const old=addDays(T,-120);for(const d of Object.keys(s.days))if(d<old)delete s.days[d];
    try{localStorage.setItem(RATE_KEY,JSON.stringify(s))}catch(e){}
    Object.assign(Rate,{now:s.now,at:s.at,days:s.days});
  }catch(e){Rate.error='Kunne ikke hente ratingen fra Chess.com lige nu.'}
  finally{Rate.busy=false}
  if(['idag','maal','graf'].includes((location.hash.slice(1)||'idag').split('/')[0]))renderSoon();
}
function startRating(){
  readRate();loadRating();
  addEventListener('online',()=>loadRating());
  document.addEventListener('visibilitychange',()=>{if(!document.hidden)loadRating()});
  setInterval(()=>{if(!document.hidden)loadRating()},5*6e4);
}

/* ---------- Visning ---------- */
function ratingLine(g){ // "1453 · +5 i dag"
  if(!ratingGoal(g)||Rate.now==null)return '';
  const n=ratingSince(Rate.days,Rate.now,0);return Rate.now+(n?' · '+signed(n)+' i dag':'');
}
function ratingPanel(g){
  const r=ratingGoal(g);if(!r)return null;
  const again=h('button',{type:'button',class:'btn sm ghost',onclick:async()=>{again.disabled=true;await loadRating(true);again.disabled=false}},'Hent igen');
  const foot=h('div',{class:'ratefoot'},h('small',{role:'status'},Rate.error||(Rate.at?'Hentet '+relDay(iso(new Date(Rate.at)))+' kl. '+new Date(Rate.at).toLocaleTimeString('da-DK',{hour:'2-digit',minute:'2-digit'})+' fra Chess.com (rapid)':'Henter fra Chess.com …')),again);
  if(Rate.now==null)return h('div',{class:'panel'},h('h2',null,'Skakrating'),foot);
  const left=g.deadline?diff(today(),g.deadline):0,need=weekNeed(r,Rate.now,left);
  const fact=(l,n)=>h('div',null,h('span',{class:'label'},l),h('b',null,n==null?'–':signed(n)));
  return h('div',{class:'panel rate'},h('h2',null,'Skakrating',h('span',{class:'n'},'mål '+r.to)),
    h('div',{class:'ratenow'},h('strong',null,Rate.now),h('span',null,Rate.now>=r.to?'Målet er nået':(r.to-Rate.now)+' point til '+r.to)),
    h('div',{class:'ratefacts'},fact('I dag',ratingSince(Rate.days,Rate.now,0)),fact('7 dage',ratingSince(Rate.days,Rate.now,7)),fact('30 dage',ratingSince(Rate.days,Rate.now,30))),
    ratingChart(r),
    need?h('small',null,`Du skal stige ca. ${need} point om ugen for at nå det til ${fmtShort(g.deadline)}`):null,foot);
}
function ratingChart(r){ // en måned, ét punkt pr. dag. Højden er skalaen fra 0 til 100 %
  const T=today(),pts=Array.from({length:31},(_,i)=>[i,i===30?Rate.now:ratingOn(Rate.days,addDays(T,i-30))]).filter(p=>p[1]!=null);
  const vs=pts.map(p=>p[1]),lo=Math.min(r.from,...vs),hi=Math.max(r.to,...vs),y=v=>4+(hi-v)/(hi-lo)*92,x=i=>i/30*100;
  const line=(v,l)=>h('span',{class:'rateax',style:{top:y(v)+'%'}},l);
  return h('div',null,h('div',{class:'ratechart',role:'img','aria-label':`Din rating de seneste 30 dage: fra ${vs[0]} til ${Rate.now}`},
      line(r.to,r.to+' · 100 %'),line(r.from,r.from+' · 0 %'),
      h('div',{class:'rateln',html:`<svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true"><path d="M${pts.map(([i,v])=>x(i).toFixed(1)+' '+y(v).toFixed(1)).join('L')}"/></svg>`}),
      h('i',{style:{top:y(Rate.now)+'%'}})),
    h('div',{class:'axl mut'},h('span',null,fmtShort(addDays(T,-30))),h('span',null,'I dag')));
}
/* I arket til et mål: følg ratingen, og hvad der er 0 og 100 %. value() giver det, der skal gemmes på målet. */
function ratingField(g,name){
  const auto=()=>ratingGoal({name:name.value}),inp=l=>h('input',{type:'number',inputMode:'numeric',min:100,max:3500,step:1,'aria-label':l});
  const from=inp('Rating ved 0 %'),to=inp('Rating ved 100 %'),el=h('div',{class:'field'});
  let on=!!ratingGoal(g),own=!!(g&&g.rating!==undefined); // own: valgt selv, så navnet ikke længere bestemmer
  const put=r=>{from.value=r?r.from:'';to.value=r?r.to:''};put(ratingGoal(g));
  const sw=h('button',{type:'button',class:'mayrow',role:'switch',onclick:()=>{on=!on;own=true;if(on&&!to.value)put(auto()||{from:1400,to:1600});draw()}},h('span',null,'Følg min skakrating',h('small',null,'Fremdriften er din rapid-rating på Chess.com, ikke opgaver.')),h('i',{'aria-hidden':'true'}));
  const nums=h('div',{class:'dtrow'},h('label',{class:'field'},h('span',{class:'label'},'0 % er'),from),h('label',{class:'field'},h('span',{class:'label'},'100 % er'),to));
  const check=()=>to.setCustomValidity(on&&+from.value>=+to.value?'100 % skal være højere end 0 %.':'');
  function draw(){
    el.hidden=!on&&!own&&!/skak|chess/i.test(name.value);nums.hidden=!on;from.disabled=to.disabled=!on;from.required=to.required=on;
    sw.setAttribute('aria-checked',String(on));check();
  }
  name.addEventListener('input',()=>{if(own)return;const r=auto();on=!!r;put(r);draw()});
  for(const e of [from,to])e.addEventListener('input',()=>{own=true;check()});
  el.append(sw,nums);draw();
  return {el,value:()=>{const a=auto();if(!on)return own&&a?false:undefined;const r={from:+from.value,to:+to.value};return a&&a.from===r.from&&a.to===r.to?undefined:r}};
}
