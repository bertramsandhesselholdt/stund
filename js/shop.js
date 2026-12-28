/* Jarvis: find ting på købelisten. Søgelinks virker altid; AI-søgning kræver egen API-nøgle. */
'use strict';

const SHOPS=[
  ['PriceRunner',q=>'https://www.pricerunner.dk/results?q='+encodeURIComponent(q)],
  ['Vinted',q=>'https://www.vinted.dk/catalog?search_text='+encodeURIComponent(q)],
  ['DBA',q=>'https://www.dba.dk/soeg/?soeg='+encodeURIComponent(q)],
  ['Google Shopping',q=>'https://www.google.com/search?tbm=shop&q='+encodeURIComponent(q)],
];
const KEYSTORE='jarvis-anthropic-key'; // kun på enheden, når man ikke er logget ind. Ellers ligger nøglen på serveren, se js/skyen.js
const localKey=()=>{try{return localStorage.getItem(KEYSTORE)||''}catch(e){return ''}};
const getKey=()=>aiShared()?'delt':localKey(); // '' når der ikke er nogen AI
const setKey=k=>{try{k?localStorage.setItem(KEYSTORE,k.trim()):localStorage.removeItem(KEYSTORE)}catch(e){}};
/* Mellemrum, linjeskift og usynlige tegn kan følge med, når man kopierer */
const cleanKey=k=>String(k||'').replace(/[\s\u00ad\u200b-\u200f\u2028-\u202f\u2060-\u2064\ufeff"'“”‘’]/g,'');
const keyEnd=k=>'slutter på '+k.slice(-4)+' og er '+k.length+' tegn lang';
function keyIssue(k){ // det, man kan se på nøglen uden at spørge Anthropic. '' når den ligner en rigtig
  if((k.match(/sk-ant-/g)||[]).length>1)return 'Der ligger to nøgler oven i hinanden. Sæt nøglen ind igen.';
  if(/…|\.\.|•|\*/.test(k))return 'Det er den forkortede nøgle fra listen. Hele nøglen vises kun, når du laver den.';
  if(/^sk-ant-admin/.test(k))return 'Det er en admin-nøgle. Jarvis skal bruge en almindelig API-nøgle.';
  if(/^sk-ant-oat/.test(k))return 'Det er en login-kode til Claude Code. Jarvis skal bruge en API-nøgle.';
  if(/^sk-(?!ant-)/.test(k))return 'Det ligner en OpenAI-nøgle. Den hører til under Talt samtale.';
  if(!/^sk-ant-[\w-]+$/.test(k))return 'Det ligner ikke en hel nøgle. Den skal starte med sk-ant-.';
  return '';
}
const keyRefused=k=>keyIssue(k)||'Anthropic kender ikke nøglen, der '+keyEnd(k)+'.';
if(typeof module!=='undefined')module.exports={cleanKey,keyIssue,keyRefused};
const CLAUDE_HEAD=key=>({'x-api-key':key,'anthropic-version':'2026-10-21','anthropic-dangerous-direct-browser-access':'true'});
async function tryKey(k){ // spørger efter listen over modeller, som er gratis. {ok:true|false|null,say}, null når det ikke kunne afgøres
  const bad=keyIssue(k);if(bad)return {ok:false,say:bad};
  const ctl=new AbortController(),slow=setTimeout(()=>ctl.abort(),15000);
  try{
    const res=await fetch('https://api.anthropic.com/v1/models?limit=1',{headers:CLAUDE_HEAD(k),signal:ctl.signal});
    return res.ok?{ok:true,say:'Nøglen virker.'}:res.status===401?{ok:false,say:keyRefused(k)}:{ok:null,say:'Anthropic kunne ikke tjekke nøglen lige nu (fejl '+res.status+').'};
  }catch(e){return {ok:null,say:'Kunne ikke få fat i Anthropic, så nøglen er ikke tjekket.'}}
  finally{clearTimeout(slow)}
}
async function shareKey(k){ // læg nøglen på serveren, så den virker på alle enheder. Kan den ikke det, bliver den på enheden som før
  const bad=keyIssue(k);if(bad)return {ok:false,say:bad};
  try{
    const r=await aiCall({do:'key',key:k});
    if(r.ok){aiNote(r.data);return {ok:true,shared:true,say:'Nøglen virker.'}}
    if(r.status===422)return {ok:false,say:keyRefused(k)};
  }catch(e){}
  return tryKey(k);
}
/* Feltet er altid tomt: lå den gamle nøgle i det, blev en ny blandet sammen med den, og prikkerne skjulte det.
   Det er ikke et password-felt, for så kan telefonen selv finde på at udfylde det. */
function keyPanel(){
  const k=h('input',{type:'text',class:'secret',placeholder:'sk-ant-…',autocomplete:'off',autocapitalize:'off',spellcheck:false,'aria-label':'Anthropic API-nøgle'});
  const out=h('small',{role:'status'}),save=h('button',{type:'button',class:'btn main'},'Gem og tjek'),test=h('button',{type:'button',class:'btn'},'Tjek nøglen'),drop=h('button',{type:'button',class:'btn ghost'},'Fjern');
  const draw=()=>{const key=localKey(),s=aiShared();out.textContent=s?'Nøglen, der slutter på '+s.tail+', virker på alle enheder, hvor du er logget ind.':key?'Nøglen på denne enhed '+keyEnd(key)+'.':'Der er ingen nøgle på denne enhed.';test.hidden=!key||!!s;drop.hidden=!key&&!s};
  let busy=false;
  const run=async(key,fresh)=>{
    if(busy)return;busy=true;save.disabled=test.disabled=drop.disabled=true;out.textContent='Tjekker nøglen …';
    const r=fresh&&session()?await shareKey(key):await tryKey(key);busy=false;save.disabled=test.disabled=drop.disabled=false;
    if(fresh&&r.ok!==false){setKey(r.shared?'':key);k.value=''}
    draw();out.textContent=r.say+(fresh?r.ok===false?' Den er ikke gemt.':r.shared?' Den gælder nu alle enheder, hvor du er logget ind.':' Den er gemt på denne enhed.':'');
  };
  const add=()=>{const key=cleanKey(k.value);if(key)run(key,true);else out.textContent='Sæt nøglen ind i feltet først.'};
  save.addEventListener('click',add);
  k.addEventListener('paste',()=>setTimeout(add,0));
  k.addEventListener('keydown',e=>{if(e.key==='Enter'){e.preventDefault();add()}});
  test.addEventListener('click',()=>run(localKey(),false));
  drop.addEventListener('click',async()=>{
    if(aiShared()){
      if(!confirm('Fjern nøglen fra alle dine enheder?'))return;
      const r=await aiCall({do:'drop'}).catch(()=>null);if(!r||!r.ok){out.textContent='Den kunne ikke fjernes. Prøv igen.';return}
      aiNote(r.data);
    }
    setKey('');draw();toast('Nøglen er fjernet')});
  draw();return [k,out,h('div',{class:'row'},save,test,drop)];
}

function normAI(a){
  if(!a||typeof a!=='object')return null;
  const https=u=>typeof u==='string'&&/^https:\/\/[^\s]+$/i.test(u)?u.slice(0,2000):'';
  const offers=(Array.isArray(a.offers)?a.offers:[]).map(o=>({label:String(o.label||'').slice(0,40),why:String(o.why||'').slice(0,300),title:String(o.title||'').slice(0,200),shop:String(o.shop||'').slice(0,80),
    price:Number.isFinite(+o.price)&&+o.price>0?Math.round(+o.price):0,url:https(o.url),used:!!o.used})).filter(o=>o.url&&(o.title||o.shop)).slice(0,6);
  return {at:typeof a.at==='string'?a.at.slice(0,20):'',summary:String(a.summary||'').slice(0,1200),tip:String(a.tip||'').slice(0,400),offers};
}

/* Ét kald til Claude med brugerens egen nøgle, gennem serveren når nøglen ligger dér. Fejl bliver til tekst, man kan forstå. */
async function askClaude(body,signal){
  const key=getKey();if(!key)throw new Error('Ingen API-nøgle. Sæt den ind under Mere.');
  const shared=aiShared();let res,data;
  if(shared){
    res=await aiCall({do:'ask',body},signal||AbortSignal.timeout(150000));data=res.data;
    if(res.status===409){aiNote({on:false});renderSoon();throw new Error('AI-nøglen er fjernet. Sæt den ind igen under Mere.')}
  }else{
    res=await fetch('https://api.anthropic.com/v1/messages',{method:'POST',signal,
      headers:{'content-type':'application/json',...CLAUDE_HEAD(key)},body:JSON.stringify(body)});
    data=await res.json().catch(()=>null);
  }
  if(!res.ok){
    const m=data&&data.error&&data.error.message||res.status;
    throw new Error(res.status===424&&shared?'Anthropic afviser nøglen, der slutter på '+shared.tail+'. Sæt en ny ind under Mere.':res.status===401?shared?'Log ind igen under Mere, så virker AI igen.':'API-nøglen blev afvist. '+keyRefused(key)+' Ret den under Mere.':/credit balance/i.test(m)?'Der er ikke flere penge på din Anthropic-konto. Fyld op på console.anthropic.com.':res.status===429||res.status>=500?'Claude har travlt. Prøv igen om lidt.':'Fejl fra Claude: '+m);
  }
  if(!data)throw new Error('Kunne ikke læse svaret fra Claude.');
  if(data.stop_reason==='refusal')throw new Error('Claude ville ikke svare på det.');
  return data;
}

/* Spørger Claude (Haiku) med websøgning. Kun links, der faktisk kom fra søgningen, bliver vist. */
async function aiFind(w){
  const ask=`Jeg bor i Danmark og vil købe: "${w.title}".`+(w.price?` Mit budget er omkring ${w.price} kr.`:'')+(w.note?` Noter: ${w.note}`:'')+`
Søg på nettet efter, hvor den er billigst og bedst at købe i Danmark, både nyt (fx via PriceRunner og danske butikker) og brugt på Vinted.dk eller DBA.dk.
Hvis det er en bestemt vare, så find de bedste steder at købe netop den. Hvis det er en type ting (fx "gaming-skærm"), så foreslå forskellige konkrete modeller med hver sin rolle: "Bedste", "Bedst for pengene", "Billigste" og evt. "Brugt", og forklar kort forskellen.
Svar til sidst KUN med ét JSON-objekt, uden anden tekst, i dette format:
{"summary":"2-3 korte sætninger på dansk om hvad det er, og hvad man skal kigge efter","offers":[{"label":"Bedst for pengene","title":"produktnavn","why":"kort begrundelse på dansk","shop":"butik","price":1234,"url":"https://...","used":false}],"tip":"én kort anbefaling på dansk"}
Højst 5 tilbud, det bedste køb først. price er i danske kroner som tal, eller null hvis ukendt. Brug kun URL'er, du har fundet i søgeresultaterne.`;
  const messages=[{role:'user',content:ask}];
  const seen=new Set();let text='';
  for(let round=0;round<4;round++){
    const data=await askClaude({model:'claude-haiku-5-5',max_tokens:8000,output_config:{effort:'low'},messages,
      tools:[{type:'web_search_20260318',name:'web_search',max_uses:5,user_location:{type:'approximate',country:'DK',timezone:'Europe/Copenhagen'}}]});
    for(const b of data.content||[]){
      if(b.type==='web_search_tool_result'&&Array.isArray(b.content))b.content.forEach(r=>r.url&&seen.add(r.url));
      if(b.type==='text'){text+=b.text;(b.citations||[]).forEach(c=>c.url&&seen.add(c.url))}
    }
    if(data.stop_reason!=='pause_turn')break;
    messages.push({role:'assistant',content:data.content}); // lang søgning: fortsæt hvor den slap
  }
  const m=text.match(/\{[\s\S]*\}/);if(!m)throw new Error('Kunne ikke læse svaret.');
  let raw;try{raw=JSON.parse(m[0])}catch(e){throw new Error('Kunne ikke læse svaret.')}
  const host=u=>{try{return new URL(u).hostname}catch(e){return ''}};
  const seenHosts=new Set([...seen].map(host));
  raw.offers=(raw.offers||[]).filter(o=>o&&(seen.has(o.url)||seenHosts.has(host(o.url))));
  return normAI({...raw,at:nowStamp()});
}

function shopBox(w,onSaved){ // del af arket for en ting på købelisten
  const q=w.title,box=h('div',{class:'field'});
  const links=h('div',{class:'chips'},SHOPS.map(([n,f])=>h('a',{class:'chip shop',href:f(q),target:'_blank',rel:'noopener noreferrer'},n,' ↗')));
  const out=h('div',{class:'ai'});
  const draw=a=>{
    out.replaceChildren();
    if(!a)return;
    if(a.summary)out.append(h('p',{class:'aisum'},a.summary));
    if(a.offers.length)out.append(h('div',{class:'offers'},a.offers.map(o=>h('a',{class:'offer',href:o.url,target:'_blank',rel:'noopener noreferrer'},
      o.label?h('span',{class:'ol'},o.label):null,
      h('span',null,h('span',{class:'ot'},o.title||o.shop,o.used?h('span',{class:'chip',style:{'--c':'#3cf2c4',marginLeft:'.4rem'}},'brugt'):null),
        h('span',{class:'os'},[o.shop,new URL(o.url).hostname.replace(/^www\./,'')].filter(Boolean)[0])),
      h('span',{class:'op mono'},o.price?kr(o.price):''),
      o.why?h('span',{class:'ow'},o.why):null))));
    else out.append(h('small',null,'Ingen links fundet. Prøv søgelinkene ovenfor.'));
    if(a.tip)out.append(h('div',{class:'hint'},h('span',null,a.tip)));
    if(a.at)out.append(h('small',null,'Fundet '+relDay(a.at.slice(0,10))+'. Priser kan have ændret sig.'));
  };
  draw(w.ai);
  const btn=h('button',{type:'button',class:'btn sm'},svg(I.wish),w.ai?'Søg igen':'Find bedste køb');
  btn.addEventListener('click',async()=>{
    if(!getKey()){out.replaceChildren(h('div',{class:'hint'},h('span',null,'AI-søgning kræver din egen Anthropic API-nøgle. Den sættes ind under Mere. Ellers kan du bruge søgelinkene ovenfor.'),h('button',{type:'button',class:'btn sm',onclick:()=>{$('#sheet').close();go('indstillinger')}},'Åbn Mere')));return}
    if(!navigator.onLine){out.replaceChildren(h('small',null,'Du er offline. Prøv igen, når der er net.'));return}
    btn.disabled=true;btn.textContent='Søger …';out.replaceChildren(h('small',{class:'pulsetxt'},'Jarvis søger efter de bedste tilbud …'));
    try{const a=await aiFind(w);onSaved(a);draw(a)}
    catch(e){out.replaceChildren(h('small',{style:{color:'var(--warm)'}},String(e.message||e)))}
    finally{btn.disabled=false;btn.textContent='Søg igen'}
  });
  box.append(h('span',{class:'label'},'Find det'),links,h('div',{class:'row'},btn),out);
  return box;
}
