/* Jarvis: skakkort og skakrapport. Tallene kommer færdige fra data/skak.json, som skak/analyse.py laver hver søndag. */
'use strict';

const SK={data:null,rep:null,tried:false};
const SK_KEY='jarvis-skak';
const SK_RAW='https://raw.githubusercontent.com/bertramsandhesselholdt/stund/main/data/skak.json';
const okSkak=d=>d&&typeof d==='object'&&d.version===1&&typeof d.opdateret==='number'&&(d.antal===0||(Array.isArray(d.svagheder)&&d.uge&&d.stillinger));
async function loadSkak(){
  try{const c=JSON.parse(localStorage.getItem(SK_KEY));if(okSkak(c))SK.data=c}catch(e){}
  const get=u=>fetch(u).then(r=>r.ok?r.json():null).catch(()=>null);
  // GitHub Pages kan være bagud lige efter en kørsel, så den nyeste af de to kopier bruges
  const [a,b,rep]=await Promise.all([get('data/skak.json'),location.hostname.endsWith('.github.io')?get(SK_RAW):null,get('data/foersterapport.json')]);
  for(const d of [a,b])if(okSkak(d)&&(!SK.data||d.opdateret>=SK.data.opdateret))SK.data=d;
  if(SK.data)try{localStorage.setItem(SK_KEY,JSON.stringify(SK.data))}catch(e){}
  SK.rep=rep;SK.tried=true;
  document.querySelectorAll('[data-skak]').forEach(e=>e.fill());
}
function skakBox(tag,cls,make){ // et felt, der tegner sig selv igen, når tallene er hentet
  const e=h(tag,{class:cls,'data-skak':'1'});
  e.fill=()=>e.replaceChildren(...[make()].flat(3).filter(Boolean));e.fill();return e;
}

/* ---------- Småting ---------- */
// Førsterapporten har sine egne kopier, så eksemplerne bliver, når ugens tal skiftes ud
const posById=id=>SK.data.stillinger[id]||(SK.rep&&SK.rep.stillinger||{})[id];
const skDay=t=>new Date(t*1000).toLocaleDateString('da-DK',{day:'numeric',month:'short'});
const num=(x,d=1)=>Number(x).toLocaleString('da-DK',{maximumFractionDigits:d});
const partier=n=>n===1?'1 parti':n+' partier';
const sure=s=>s==='sikker'?null:h('span',{class:'sure',title:s==='usikker'?'Under 5 partier':'5-9 partier'},s==='usikker'?'Usikker':'Foreløbig');
const RES={1:'vundet','0.5':'remis',0:'tabt'};
const HOW={timeout:'på tid',resigned:'opgivet',checkmated:'mat',abandoned:'forladt'};
const gameUrl=(u,ply)=>/^https:\/\/www\.chess\.com\//.test(u||'')?u+(ply!=null?'?move='+ply:''):null;
const gameLink=(u,ply,txt='Åbn partiet')=>{const x=gameUrl(u,ply);return x?h('a',{href:x,target:'_blank',rel:'noopener noreferrer',class:'rep'},svg(I.link),txt):null};
const TREND={bedre:['bedre end normalt','ok'],'værre':['værre end normalt','bad'],'som normalt':['som normalt','']};
const moveNo=s=>s.nr+(s.ply%2?'... ':'. ');
function lineText(l,ply){ // ['e4','e5'] -> "12. e4 e5 13. ..."
  return l.map((m,i)=>{const p=ply+i,n=Math.floor(p/2)+1;return (p%2===0?n+'. ':i===0?n+'... ':'')+m}).join(' ');
}

/* ---------- Kortet på I dag ---------- */
function skakCard(){
  const box=skakBox('button','panel skcard',()=>{
    const d=SK.data,head=n=>h('h2',null,'Skak',n?h('span',{class:'n'},n):null);
    if(!d)return [head(),h('div',{class:'empty'},SK.tried?'Skakrapporten er ikke klar endnu. Den kommer efter første kørsel.':'Henter skakrapporten …')];
    if(!d.antal)return [head(),h('div',{class:'empty'},'Ingen 10-minutters partier endnu. Spil et parti, så kigger Jarvis på det søndag aften.')];
    const w=d.uge,s=w.svaghed,top=d.svagheder.find(x=>x.grund)||d.svagheder[0];
    if(!w.n||!s)return [head(),h('div',{class:'title'},w.n?'Ingen dyre fejl i ugens '+partier(w.n)+'. Flot.':'Ingen nye partier i denne uge'),
      h('p',{class:'mut'},w.n?'':'Der er ingen 10-minutters partier fra de seneste 7 dage, så rapporten bygger på dine seneste '+d.antal+'.'),
      top?h('div',{class:'focus'},h('span',{class:'label'},'Fokus'),h('span',null,top.fokus.tekst)):null,more()];
    return [head(partier(w.n)),h('div',{class:'label'},'Ugens største svaghed'),
      h('div',{class:'title'},s.navn,' ',sure(s.sikkerhed)),
      trendLine(w),
      h('div',{class:'focus'},h('span',{class:'label'},'Fokus'),h('span',null,s.fokus.tekst)),more()];
  });
  box.addEventListener('click',()=>go('skak'));return box;
  function more(){return h('div',{class:'go'},'Se hele rapporten',svg(I.right))}
}
function trendLine(w){
  const s=w.svaghed;
  if(s.foer==null)return h('div',{class:'mut'},`Koster ${num(s.kost)} procentpoint vinderchance pr. parti.`);
  const [t,c]=TREND[s.retning]||['for få partier til at sammenligne',''];
  return h('div',{class:'mut'},`Koster ${num(s.kost)} procentpoint vinderchance pr. parti mod ${num(s.foer)} i de ${s.nFoer} partier før: `,h('b',{class:c},t),'.');
}

/* ---------- Brættet ---------- */
function board(fen,white,o={}){
  const rows=fen.split(' ')[0].split('/'),cells={};
  rows.forEach((r,i)=>{let f=0;for(const ch of r){if(/\d/.test(ch))f+=+ch;else cells['abcdefgh'[f++]+(8-i)]=ch}});
  const el=h('div',{class:'board'+(o.tap?' tap':''),role:o.tap?'group':'img','aria-label':'Skakbræt set fra '+(white?'hvid':'sort')});
  const files=white?'abcdefgh':'hgfedcba',ranks=white?'87654321':'12345678';
  for(const r of ranks)for(const f of files){
    const sq=f+r,p=cells[sq],dark=('abcdefgh'.indexOf(f)+ +r)%2===1;
    const cls='sq'+(dark?' dk':'')+((o.marks||{})[sq]?' '+o.marks[sq]:'');
    const c=h(o.tap?'button':'div',{class:cls,'data-sq':sq,...(o.tap?{type:'button','aria-label':sq,onclick:()=>o.tap(sq,p)}:{})});
    if(p)c.append(h('span',{class:'pc',html:'<svg viewBox="0 0 45 45">'+(BRIKKER[p]||'')+'</svg>'}));
    if(f===files[0])c.append(h('i',{class:'rk'},r));if(r===ranks[7])c.append(h('i',{class:'fl'},f));
    el.append(c);
  }
  return el;
}
const mark=(uci,cls)=>({[uci.slice(0,2)]:cls,[uci.slice(2,4)]:cls});

const SLAGS={trussel:'Overset trussel',aabnede:'Trækket åbnede for en taktik',chance:'Misset chance',stille:'Roligt terræntab'};
function moveFacts(s){
  const row=(cls,l,m,sub)=>h('div',{class:'mv '+cls},h('span',{class:'label'},l),h('b',{class:'mono'},m),h('span',{class:'mut'},sub));
  const fokusLine=(t,l)=>l.length?h('p',{class:'ln'},h('span',{class:'mut'},t+' '),h('span',{class:'mono'},l)):null;
  return [h('div',{class:'mvs'},row('bad','Dit træk',moveNo(s)+s.spillet,'vinderchance '+num(s.efter,0)+' %'),row('ok','Bedste træk',moveNo(s)+s.bedst,'vinderchance '+num(s.foer,0)+' %')),
    fokusLine('Bedste fortsættelse:',lineText(s.linje,s.ply)),fokusLine('Efter dit træk:',lineText(s.straf,s.ply+1)),
    h('div',{class:'meta2'},h('span',{class:'chip'},SLAGS[s.slags]||''),s.motiv!=='stille træk'?h('span',{class:'chip'},s.motiv):null,
      s.tid!=null?h('span',{class:'mut'},`${num(s.tid,0)} sek. tænketid, ${Math.floor(s.ur/60)}:${pad(Math.round(s.ur%60))} på uret`):null),
    h('div',{class:'meta2'},h('span',{class:'mut'},`${skDay(s.dato)} mod ${s.modElo}, ${RES[s.res]}`),gameLink(s.url,s.ply))];
}
function sheetWith(title,...kids){
  const dlg=$('#sheet');
  dlg.replaceChildren(h('form',{method:'dialog',onsubmit:e=>e.preventDefault()},h('header',null,h('h3',null,title),h('button',{type:'button',class:'icon','aria-label':'Luk',onclick:()=>dlg.close()},svg(I.x))),...kids));
  if(!dlg.open)dlg.showModal();dlg.scrollTop=0;
}
function openPos(id){
  const s=posById(id);if(!s)return;
  sheetWith('Stilling fra dit parti',board(s.fen,s.hvid,{marks:{...mark(s.uci[0],'mbad'),...mark(s.uci[1],'mok')}}),
    h('div',{class:'legend2'},h('span',null,h('i',{class:'mbad'}),'dit træk'),h('span',null,h('i',{class:'mok'}),'bedste træk')),...moveFacts(s));
}
function openTrain(i){
  const ids=SK.data.traening,s=SK.data.stillinger[ids[i]];if(!s)return;
  let from=null;
  const wrap=h('div'),msg=h('p',{class:'tmsg',role:'status'},'Tryk på din brik og derefter på feltet.'),out=h('div',{class:'stack',style:{gap:'.7rem'}});
  const own=p=>p&&(s.hvid?p===p.toUpperCase():p===p.toLowerCase());
  const draw=marks=>wrap.replaceChildren(board(s.fen,s.hvid,{marks,tap}));
  const next=()=>i+1<ids.length?h('button',{type:'button',class:'btn main',onclick:()=>openTrain(i+1)},'Næste stilling'):null;
  const solve=()=>{wrap.replaceChildren(board(s.fen,s.hvid,{marks:{...mark(s.uci[0],'mbad'),...mark(s.uci[1],'mok')}}));out.replaceChildren(...moveFacts(s).filter(Boolean),h('div',{class:'acts'},next()))};
  function tap(sq,p){
    if(own(p)){from=sq;draw({[sq]:'msel'});return}
    if(!from)return;
    const m=from+sq,hit=s.godt.find(g=>g.slice(0,4)===m);from=null;
    if(hit){msg.textContent=hit===s.uci[1]?'Rigtigt. Det er det bedste træk.':'Godt fundet. Trækket er lige så godt som det bedste.';msg.className='tmsg ok';solve()}
    else{msg.textContent=m===s.uci[0].slice(0,4)?'Det spillede du også i partiet. Prøv igen.':'Ikke det bedste træk. Prøv igen.';msg.className='tmsg bad';draw({[m.slice(0,2)]:'mbad',[sq]:'mbad'})}
  }
  draw({});
  out.append(h('div',{class:'acts'},h('button',{type:'button',class:'btn',onclick:()=>{msg.textContent='Løsningen:';msg.className='tmsg';solve()}},'Vis løsningen')));
  sheetWith(`Træning ${i+1} af ${ids.length}`,h('div',{class:'mut'},`${s.hvid?'Hvid':'Sort'} er i trækket. Find det bedste træk.`),wrap,msg,out);
}

/* ---------- Den fulde rapport ---------- */
function posRow(id){
  const s=posById(id);if(!s)return null;
  return h('button',{class:'exrow',onclick:()=>openPos(id)},h('span',null,h('b',{class:'mono bad'},moveNo(s)+s.spillet),' i stedet for ',h('b',{class:'mono ok'},s.bedst)),
    h('span',{class:'mut'},`${skDay(s.dato)} · ${s.motiv} · −${num(s.tab,0)}`),svg(I.right));
}
function table(head,rows){
  return h('div',{class:'tw'},h('table',{class:'sktab'},h('thead',null,h('tr',null,head.map(x=>h('th',null,x)))),h('tbody',null,rows.map(r=>h('tr',null,r.map(c=>h('td',null,c)))))));
}
const panel=(title,...k)=>h('div',{class:'panel'},h('h2',null,title),...k);
const note=t=>h('p',{class:'mut sm'},t);

function trendChart(d){
  const g=d.udvikling,N=10;if(g.length<N+5)return note('Kurven kommer, når der er mindst 15 partier.');
  const roll=g.map((_,i)=>i<N-1?null:g.slice(i-N+1,i+1).reduce((a,x)=>a+x[1],0)/N);
  const W=600,H=170,max=Math.max(...g.map(x=>x[1]),10),x=i=>6+i/(g.length-1)*(W-12),y=v=>H-6-v/max*(H-16);
  const path=roll.map((v,i)=>v==null?'':(i===N-1?'M':'L')+x(i).toFixed(1)+' '+y(v).toFixed(1)).join('');
  const last=roll.at(-1),first=roll[N-1];
  const idle=`Gennemsnit af 10 partier: fra ${num(first,0)} til ${num(last,0)} point pr. parti. Lavere er bedre.`;
  const cap=h('p',{class:'mut sm',role:'status'},idle);
  const el=h('div',{class:'chart',html:`<svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" role="img" aria-label="Tabt vinderchance pr. parti over tid"><path d="M0 ${H-6}H${W}" class="ax"/>${g.map((v,i)=>`<path d="M${x(i).toFixed(1)} ${H-6}V${y(v[1]).toFixed(1)}" class="st"/>`).join('')}<path d="${path}" class="ln1"/><path class="cur" d=""/></svg>`});
  const cur=el.querySelector('.cur');
  const move=e=>{const r=el.getBoundingClientRect(),i=Math.max(0,Math.min(g.length-1,Math.round((e.clientX-r.left)/r.width*(g.length-1)))),v=g[i];
    cur.setAttribute('d',`M${x(i)} 0V${H}`);cap.textContent=`${skDay(v[0])}: ${num(v[1],0)} point tabt, ${RES[v[2]]}`+(roll[i]!=null?`. Gennemsnit af 10: ${num(roll[i],0)}`:'')};
  el.addEventListener('pointermove',move);el.addEventListener('pointerdown',move);el.addEventListener('pointerleave',()=>{cur.setAttribute('d','');cap.textContent=idle});
  return [el,h('div',{class:'axl mut'},h('span',null,skDay(g[0][0])),h('span',null,skDay(g.at(-1)[0]))),cap];
}
function weakRow(s,max,i){
  return h('details',{class:'weak'},h('summary',null,h('span',{class:'rank mono'},i+1),h('span',{class:'wn'},h('b',null,s.navn),' ',sure(s.sikkerhed),h('span',{class:'bar'},h('i',{style:{width:s.kost/max*100+'%'}})),
      h('small',null,`${partier(s.partier)}, ${s.gange} fejl`)),h('span',{class:'mono cost'},num(s.kost))),
    h('div',{class:'wbody'},h('p',null,s.hvad),h('p',{class:'mut sm'},`Koster ${num(s.kost)} point pr. parti (sandsynligvis mellem ${num(s.interval[0])} og ${num(s.interval[1])}). `+s.fokus.grund),
      h('div',{class:'focus'},h('span',{class:'label'},'Gør sådan'),h('span',null,s.fokus.tekst)),
      s.motiver.length?h('div',{class:'meta2'},s.motiver.filter(m=>m[0]!=='stille træk').map(m=>h('span',{class:'chip'},m[0]+' '+m[1]))):null,
      s.eksempler.map(posRow)));
}
function reportPanel(rep){
  if(!rep||!Array.isArray(rep.afsnit))return null;
  return h('details',{class:'panel firstrep',id:'foersterapport'},h('summary',null,h('h2',null,'Førsterapport'),h('span',{class:'mut'},rep.undertitel||''),h('span',{class:'more1'},'Læs rapporten',svg(I.right))),
    rep.afsnit.map(a=>h('section',null,h('h3',null,a.titel),a.tekst.map(t=>h('p',null,t)),(a.stillinger||[]).map(posRow))));
}
function planPanel(rep){
  if(!rep||!Array.isArray(rep.plan))return null;
  const start=isDay(rep.start)?rep.start:today(),now=Math.floor(diff(start,today())/7);
  return h('div',{class:'panel'},h('h2',null,'Træningsplan · 4 uger'),rep.plan.map((u,i)=>h('details',{class:'weak',open:i===Math.max(0,Math.min(3,now))},
    h('summary',null,h('span',{class:'rank mono'},i+1),h('span',{class:'wn'},h('b',null,u.titel),h('small',null,fmtShort(addDays(start,i*7))+' – '+fmtShort(addDays(start,i*7+6))+(i===now?' · denne uge':'')))),
    h('div',{class:'wbody'},h('ul',null,u.punkter.map(p=>h('li',null,p))),h('div',{class:'focus'},h('span',{class:'label'},'Mål for ugen'),h('span',null,u.maal))))));
}
function viewSkak(){
  return skakBox('div','wrap fade-in skak',()=>{
    const d=SK.data;
    const back=h('button',{class:'back',onclick:()=>go('idag')},svg(I.left),'I dag');
    if(!d||!d.antal)return [back,h('div',{class:'panel'},h('h2',null,'Skak'),h('div',{class:'empty'},!d?(SK.tried?'Skakrapporten er ikke klar endnu.':'Henter skakrapporten …'):'Ingen 10-minutters partier endnu.'))];
    const w=d.uge,s=w.svaghed,t=d.total,old=(Date.now()/1000-d.opdateret)/86400>9,max=Math.max(1,...d.svagheder.map(x=>x.kost));
    const hud=h('div',{class:'hud'},h('div',{class:'t'},h('div',{class:'label'},'Skak · 10 minutter'),h('h1',null,'Din skakrapport'),
      h('div',{class:'sub'},`${partier(d.antal)} fra ${skDay(d.fra)} til ${skDay(d.til)} · rating ${d.elo} · opdateret ${skDay(d.opdateret)}`),
      old?h('div',{class:'sub',style:{color:'var(--warm)'}},'Den ugentlige kørsel er forsinket. Du ser de seneste gemte resultater.'):null),
      ring(t.score,'#3fd0ff',t.score+'%',80,4,true));
    hud.querySelector('.ring .v div').append(h('small',{class:'label'},'score'));
    const week=h('div',{class:'panel corner'},h('h2',null,'Ugen ',h('span',{class:'n'},skDay(w.fra)+' – '+skDay(w.til))),
      w.n&&s?[h('div',{class:'label'},'Største svaghed'),h('div',{class:'title'},s.navn,' ',sure(s.sikkerhed)),trendLine(w),
        h('div',{class:'focus'},h('span',{class:'label'},'Fokus'),h('span',null,s.fokus.tekst)),
        h('p',{class:'mut sm'},`${partier(w.n)}: ${w.v} vundet, ${w.r} remis, ${w.t} tabt. `+(s.fokus.grund||''))]
      :[h('div',{class:'title'},w.n?'Ingen dyre fejl i ugens '+partier(w.n)+'. Flot.':'Ingen nye partier i denne uge'),h('p',{class:'mut'},w.n?'':'Spil et par 10-minutters partier, så ser Jarvis på dem søndag aften. Indtil da kan du bruge stillingerne nedenfor.')]);
    const train=panel('Træn på dine egne stillinger',d.traening.length?h('div',{class:'trains'},d.traening.map((id,i)=>{const p=d.stillinger[id];return p&&h('button',{class:'train',onclick:()=>openTrain(i),'aria-label':'Træningsstilling '+(i+1)},board(p.fen,p.hvid),h('small',null,`${i+1} · ${p.hvid?'hvid':'sort'} trækker`))})):h('div',{class:'empty'},'Ingen egnede stillinger endnu.'));
    const own=d.svagheder.filter(x=>x.grund),cross=d.svagheder.filter(x=>!x.grund);
    const weak=panel('Svagheder, dyreste først',note('Tallet er tabt vinderchance i procentpoint pr. parti. Hver fejl tæller med i præcis én af disse.'),own.map((x,i)=>weakRow(x,max,i)),
      h('div',{class:'label',style:{marginTop:'.6rem'}},'Hvornår det koster'),note('De samme fejl, delt op efter fase, tid og stilling. De kan overlappe hinanden, så tallene skal ikke lægges sammen.'),cross.map((x,i)=>weakRow(x,max,i)));
    const lost=panel('Vendepunkter i tabte partier',d.vende.length?[note('Det sidste træk, hvor din vinderchance faldt under 40 %.'),limited(d.vende,4,v=>h('div',{class:'turn'},
      h('div',null,h('b',null,skDay(v.dato)),h('span',{class:'mut'},` · ${v.aabning}`)),
      h('div',{class:'mut sm'},v.type==='tid'?`Tabt på tid med ${num(v.foer,0)} % vinderchance`:`${v.type==='gradvis'?'Gled langsomt, dyreste fejl i ':''}træk ${v.nr}: ${num(v.foer,0)} % → ${num(v.efter,0)} %`,v.top>=80?` · stod på ${v.top} % undervejs`:''),
      v.stilling?posRow(v.stilling):gameLink(v.url,v.ply)))]:h('div',{class:'empty'},'Ingen tabte partier.'));
    const won=d.vundet,lostWon=panel('Vundne stillinger, der glippede',h('p',null,`Du nåede mindst 80 % vinderchance i ${partier(won.n)} og vandt ikke ${won.smidt} af dem${won.paaTid?`, heraf ${won.paaTid} på tid`:''}.`),
      limited(won.liste,4,v=>h('div',{class:'turn'},h('div',null,h('b',null,skDay(v.dato)),h('span',{class:'mut'},` · ${v.top} % ved træk ${v.nr}, ${RES[v.res]}${HOW[v.hvordan]?' '+HOW[v.hvordan]:''}`)),v.stilling?posRow(v.stilling):gameLink(v.url))));
    const op=panel('Åbninger efter træk 12',note('Din vinderchance efter træk 12 og din score i procent. 50 er lige.'),
      [true,false].map(c=>{const r=d.aabninger.filter(a=>a.hvid===c);return r.length?h('div',{class:'sec'},h('div',{class:'label'},c?'Som hvid':'Som sort'),(f=>f?note(`I alt ${partier(f.n)}: ${f.v12} % efter træk 12, score ${f.score} %.`):null)(d.farver.find(x=>x.hvid===c)),limitedTable(['Åbning','Partier','Træk 12','Score'],r,6,a=>[[a.navn,' ',sure(a.sikkerhed)],a.n,a.v12+' %',a.score+' %'])):null}));
    const e=d.slutspil,end=panel('Slutspil',e.n?[h('p',null,`${partier(e.n)} nåede slutspillet. Du gik ind i dem med ${e.samlet.forventet} % vinderchance og scorede ${e.samlet.score} %.`),
      note('Slutspillet, der stod på brættet, da fejlene skete:'),table(['Type','Fejl','Partier','Koster'],e.fejltyper.map(x=>[[x.type[0].toUpperCase()+x.type.slice(1),' ',sure(x.sikkerhed)],x.gange,x.partier,num(x.kost)]))]:h('div',{class:'empty'},'Ingen partier nåede slutspillet.'));
    const T=d.tid,time=panel('Tid i kritiske stillinger',T.kritiske?[h('p',null,`I ${T.kritiske} stillinger var ét træk klart bedst. Du fandt det i ${T.fundet} % og brugte typisk ${T.medianKritisk} sekunder mod ${T.medianAlle} på et almindeligt træk.`),
      table(['Tænketid','Antal','Fundet','Tab'],T.taenk.filter(x=>x.n).map(x=>[[x.navn,' ',sure(x.sikkerhed)],x.n,x.fundet+' %',num(x.tab)])),
      table(['På uret','Antal','Fundet','Tab'],T.ur.filter(x=>x.n).map(x=>[[x.navn,' ',sure(x.sikkerhed)],x.n,x.fundet+' %',num(x.tab)])),
      note(`Tabt på tid: ${T.tabtPaaTid}, heraf ${T.tabtPaaTidSpilbar} i spilbare stillinger. Typisk tid tilbage ved partiets slutning: ${Math.floor(T.slutUr/60)}:${pad(T.slutUr%60)}.`)]:h('div',{class:'empty'},'Ingen kritiske stillinger endnu.'));
    const mo=panel('Taktiske motiver',limitedTable(['Motiv','Imod dig','Misset','Koster'],d.motiver,8,m=>[[m.navn[0].toUpperCase()+m.navn.slice(1),' ',sure(m.sikkerhed)],m.imod,m.misset,num(m.kost)]));
    return [back,hud,h('div',{class:'grid2'},h('div',{class:'stack'},week,train,reportPanel(SK.rep),planPanel(SK.rep),weak),h('div',{class:'stack'},panel('Udvikling',trendChart(d)),time,lost,lostWon,op,end,mo,
      h('p',{class:'mut sm'},'Usikker betyder under 5 partier, foreløbig betyder 5-9. Vinderchancen er beregnet med Stockfish. Jarvis henter nye 10-minutters partier hver søndag aften.')))];
  });
}
function limited(xs,n,fn){
  return [xs.slice(0,n).map(fn),xs.length>n?h('details',{class:'rest'},h('summary',{class:'label'},`Vis ${xs.length-n} mere`),xs.slice(n).map(fn)):null];
}
function limitedTable(head,xs,n,fn){return [table(head,xs.slice(0,n).map(fn)),xs.length>n?h('details',{class:'rest'},h('summary',{class:'label'},`Vis ${xs.length-n} mere`),table(head,xs.slice(n).map(fn))):null]}
