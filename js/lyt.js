/* Jarvis: lytter, hvor browseren ikke selv kan, især på iPhones hjemmeskærm.
   Appen optager selv, hører, hvornår man er færdig med at tale, og får OpenAI til at lave lyden om til tekst.
   Slås til ved at sætte sin egen OpenAI-nøgle ind under Mere. Lyden gemmes ikke her. */
'use strict';

/* ---------- Rene funktioner ---------- */
/* Hører, hvornår der tales, ud fra lydstyrken. Støjgulvet følger rummet, så en blæser ikke tæller som tale.
   Giver 'start', når talen begynder, 'end' efter en pause og 'none', hvis der slet ikke kom noget. */
function makeVad({pause=1500,wait=10000,max=120000}={}){
  const seen=[];let talking=false,loud=0,quiet=0,total=0;
  return (rms,ms)=>{
    total+=ms;seen.push([rms,total]);while(seen[0][1]<total-4000)seen.shift();
    const floor=Math.min(.03,...seen.map(x=>x[0])),on=rms>Math.max(.01,floor*2.5); // det stilleste i de seneste 4 sekunder er rummet
    loud=on?loud+ms:0;quiet=on?0:quiet+ms;
    if(!talking){if(loud>=150){talking=true;return 'start'}return total>=wait?'none':''}
    return quiet>=pause||total>=max?'end':'';
  };
}
const TO=16000;
function toWav(parts,rate){ // Float32-stykker -> 16 kHz mono WAV
  const len=parts.reduce((n,p)=>n+p.length,0),all=new Float32Array(len);let o=0;for(const p of parts){all.set(p,o);o+=p.length}
  const step=Math.max(1,rate/TO),out=rate/step,n=Math.floor(len/step),v=new DataView(new ArrayBuffer(44+n*2)),str=(at,s)=>[...s].forEach((c,i)=>v.setUint8(at+i,c.charCodeAt(0)));
  str(0,'RIFF');v.setUint32(4,36+n*2,true);str(8,'WAVEfmt ');v.setUint32(16,16,true);v.setUint16(20,1,true);v.setUint16(22,1,true);
  v.setUint32(24,Math.round(out),true);v.setUint32(28,Math.round(out)*2,true);v.setUint16(32,2,true);v.setUint16(34,16,true);str(36,'data');v.setUint32(40,n*2,true);
  for(let i=0;i<n;i++){ // gennemsnit af det, der falder sammen, så lyse lyde ikke bliver til støj
    const a=Math.floor(i*step),b=Math.max(a+1,Math.min(len,Math.floor((i+1)*step)));let s=0;for(let j=a;j<b;j++)s+=all[j];
    v.setInt16(44+i*2,Math.max(-1,Math.min(1,s/(b-a)))*32767,true);
  }
  return v.buffer;
}
/* Af stilhed kan modellen finde på undertekster, der aldrig er blevet sagt */
const cleanSpeech=s=>{const t=String(s||'').replace(/\s+/g,' ').trim();return /^(?:danske\s+)?(?:undertekster|tekster|tekstning)\s+(?:af|ved)\b|^\W*$/i.test(t)?'':t};
if(typeof module!=='undefined')module.exports={makeVad,toWav,cleanSpeech};

/* ---------- OpenAI ---------- */
const EARSTORE='jarvis-openai-key'; // gemmes kun på enheden og kommer ikke med i backup
const earKey=()=>{try{return localStorage.getItem(EARSTORE)||''}catch(e){return ''}};
const setEarKey=k=>{try{k.trim()?localStorage.setItem(EARSTORE,k.trim()):localStorage.removeItem(EARSTORE)}catch(e){}};
const canRecord=()=>!!(navigator.mediaDevices&&navigator.mediaDevices.getUserMedia&&(window.AudioContext||window.webkitAudioContext));
async function transcribe(wav,signal){
  const f=new FormData();f.append('file',new Blob([wav],{type:'audio/wav'}),'tale.wav');f.append('model','gpt-transcribe');f.append('languages[]','da');
  f.append('prompt','En person taler dansk til sin personlige assistent Jarvis om opgaver, mål, aftaler og indkøb.');
  let res;
  try{res=await fetch('https://api.openai.com/v1/audio/transcriptions',{method:'POST',signal,headers:{Authorization:'Bearer '+earKey()},body:f})}
  catch(e){if(e.name==='AbortError')throw e;throw new Error( // en afvist nøgle ligner et netværksproblem, for det svar må browseren ikke læse
    navigator.onLine?'OpenAI svarede ikke. Tjek nettet og OpenAI-nøglen under Mere.':'Du er offline, så jeg kan ikke høre, hvad du siger.')}
  const j=await res.json().catch(()=>null);
  if(!res.ok){
    const x=j&&j.error||{},m=(x.code||'')+' '+(x.type||'')+' '+(x.message||'');
    throw new Error(res.status===401?'OpenAI-nøglen blev afvist. Tjek den under Mere.':/insufficient_quota|billing/i.test(m)?'Der er ikke penge på din OpenAI-konto. Fyld op på platform.openai.com.':res.status===403?'OpenAI-nøglen må ikke lave tale om til tekst.':res.status===429||res.status>=500?'OpenAI har travlt. Prøv igen om lidt.':'Fejl fra OpenAI: '+(x.message||res.status));
  }
  return cleanSpeech(j&&j.text);
}

/* ---------- Mikrofonen ---------- */
/* Holdes åben, så længe samtalen varer, for iPhone kan spørge om lov, hver gang den åbnes. */
const Mic={
  stream:null,ctx:null,node:null,opening:null,lock:null,use:null, // use får hvert stykke lyd, når der lyttes
  get live(){return !!this.stream&&this.stream.getAudioTracks().some(t=>t.readyState==='live')},
  open(){ // skal kaldes direkte fra et tryk første gang
    if(this.live){this.ctx.resume().catch(()=>{});return Promise.resolve()}
    if(this.opening)return this.opening;
    this.close();
    if(navigator.audioSession)try{navigator.audioSession.type='play-and-record'}catch(e){} // "ambient" fra afkrydsningslyden slukker mikrofonen
    const ctx=this.ctx=new (window.AudioContext||window.webkitAudioContext)();ctx.resume().catch(()=>{});
    const job=navigator.mediaDevices.getUserMedia({audio:{echoCancellation:true,noiseSuppression:true,autoGainControl:true}}).then(s=>{
      if(this.ctx!==ctx){s.getTracks().forEach(t=>t.stop());const e=new Error('');e.name='AbortError';throw e} // lukket, mens der blev spurgt om lov
      this.stream=s;const src=ctx.createMediaStreamSource(s),node=this.node=ctx.createScriptProcessor(4096,1,1);
      node.onaudioprocess=e=>{if(this.use)this.use(new Float32Array(e.inputBuffer.getChannelData(0)),ctx.sampleRate)};
      src.connect(node);node.connect(ctx.destination); // uden en udgang kører den ikke. Udgangen er stille
      if(navigator.wakeLock)navigator.wakeLock.request('screen').then(l=>{if(this.ctx===ctx)this.lock=l;else l.release()}).catch(()=>{});
    });
    this.opening=job;const done=()=>{if(this.opening===job)this.opening=null};job.then(done,done);
    return job;
  },
  close(){
    this.use=null;this.opening=null;
    if(this.node){this.node.onaudioprocess=null;this.node.disconnect();this.node=null}
    if(this.stream){this.stream.getTracks().forEach(t=>t.stop());this.stream=null}
    if(this.ctx){this.ctx.close().catch(()=>{});this.ctx=null;if(navigator.audioSession)try{navigator.audioSession.type='auto'}catch(e){}}
    if(this.lock){this.lock.release().catch(()=>{});this.lock=null}
  },
};
/* Samme form som listen() i tale.js: giver en funktion, der stopper. stop(true) kasserer det optagne.
   onEnd(fejl, prøvIgen) kaldes til sidst. prøvIgen sender den samme optagelse igen, så man ikke skal sige det hele om. */
function record({base,onText,onEnd,onState,pause=1500}){
  const parts=[],ctl=new AbortController(),vad=makeVad({pause});let ms=0,rate=0,spoke=false,ended=false,sending=false,watch=0,last=Date.now(),peak=0;
  const end=(err='',again)=>{if(ended)return;ended=true;clearInterval(watch);Mic.use=null;onEnd(err,again)};
  const send=async wav=>{
    onState('Et øjeblik','busy');
    const slow=setTimeout(()=>ctl.abort(),45000);
    try{const t=await transcribe(wav,ctl.signal);if(ended)return;if(t)onText([base.trim(),t].filter(Boolean).join(' '));end()}
    catch(e){end(e.name==='AbortError'?'OpenAI svarer ikke lige nu.':e.message,{wav})}
    finally{clearTimeout(slow)}
  };
  const finish=()=>{
    if(sending||ended)return;sending=true;Mic.use=null;clearInterval(watch);
    if(!parts.length||!spoke&&peak<.006)return end();
    send(toWav(parts,rate));parts.length=0;
  };
  Mic.open().then(()=>{
    if(ended||sending)return;
    onState('Jarvis lytter','on');last=Date.now();
    Mic.use=(buf,r)=>{
      last=Date.now();rate=r;let s=0;for(let i=0;i<buf.length;i++)s+=buf[i]*buf[i];
      const rms=Math.sqrt(s/buf.length),len=buf.length/r*1000,e=vad(rms,len);
      peak=Math.max(peak,rms);parts.push(buf);ms+=len;onState('','level',Math.min(1,rms*9));
      if(e==='start')spoke=true;
      if(!spoke)while(ms>8000){ms-=parts[0].length/r*1000;parts.shift()} // stilheden før talen skal ikke med
      if(e==='end')finish();else if(e==='none')end();
    };
    watch=setInterval(()=>{ // et opkald eller en anden app kan tage mikrofonen
      if(!Mic.live||Date.now()-last>4000){Mic.close();if(spoke)finish();else end('Mikrofonen blev afbrudt. Tryk Tal igen.')}
    },1000);
  }).catch(e=>{
    Mic.close();
    if(e.name==='AbortError')return end();
    end(e.name==='NotAllowedError'?'Jarvis må ikke bruge mikrofonen. Tryk Tal, og sig ja, når telefonen spørger.':e.name==='NotFoundError'?'Der blev ikke fundet en mikrofon.':'Mikrofonen kunne ikke startes. Prøv igen.');
  });
  onState('Åbner mikrofonen','busy');
  return drop=>{if(drop){ctl.abort();end()}else finish()};
}
/* Send den samme optagelse igen */
function resend(clip,{base,onText,onEnd,onState}){
  const ctl=new AbortController();let ended=false;const end=(...a)=>{if(!ended){ended=true;onEnd(...a)}};
  onState('Et øjeblik','busy');
  transcribe(clip.wav,ctl.signal).then(t=>{if(ended)return;if(t)onText([base.trim(),t].filter(Boolean).join(' '));end()},e=>end(e.name==='AbortError'?'':e.message,clip));
  return ()=>{ctl.abort();end()};
}

function earPanel(){
  const k=h('input',{type:'text',class:'secret',placeholder:earKey()?'Nøgle sat ind. Sæt en ny ind for at skifte':'sk-…',autocomplete:'off',autocapitalize:'off',spellcheck:false,'aria-label':'OpenAI API-nøgle'});
  const drop=h('button',{type:'button',class:'btn ghost',hidden:!earKey()},'Fjern nøglen');
  const draw=()=>{drop.hidden=!earKey();k.value='';k.placeholder=earKey()?'Nøgle sat ind. Sæt en ny ind for at skifte':'sk-…'}; // tomt felt, så en ny nøgle ikke blandes med den gamle
  k.addEventListener('change',()=>{const v=cleanKey(k.value);if(!v)return;if(/^sk-ant-/.test(v)){toast('Det er en Anthropic-nøgle. Den hører til under AI.');return}setEarKey(v);draw();toast('Tryk på mikrofonen på I dag, og tal')});
  drop.addEventListener('click',()=>{setEarKey('');draw();toast('Nøglen er fjernet')});
  return h('div',{class:'panel'},h('h2',null,'Talt samtale'),
    h('small',null,(Speech?'Browseren her kan selv lytte, så du behøver ikke gøre noget. På iPhone skal appen have hjælp til at lave tale om til tekst.':'Her kan browseren ikke selv lave tale om til tekst, så Jarvis bruger OpenAI til det.')
      +' Det kræver din egen API-nøgle fra platform.openai.com og penge på kontoen der. Det koster cirka 3 øre for et minuts tale. Lyden sendes til OpenAI, når du taler. Nøglen gemmes kun på denne enhed.'),k,h('div',{class:'row'},drop));
}
