/* Jarvis: lyst og mørkt tema. Indlæses før style.css, så siden ikke blinker i det forkerte tema.
   Valget gælder kun denne enhed. */
'use strict';
const TEMA='jarvis-tema',TEMAER=[['lys','Lyst'],['moerk','Mørkt'],['auto','Følg enheden']];
const temaPick=()=>{try{const v=localStorage.getItem(TEMA);return TEMAER.some(([k])=>k===v)?v:'lys'}catch(e){return 'lys'}};
const temaDark=()=>{const v=temaPick();return v==='auto'?matchMedia('(prefers-color-scheme:dark)').matches:v==='moerk'};
function temaApply(){
  const dark=temaDark();
  document.documentElement.dataset.tema=dark?'moerk':'lys';
  const m=document.querySelector('meta[name=theme-color]');if(m)m.content=dark?'#0a1019':'#ffffff';
}
function temaSet(v){try{localStorage.setItem(TEMA,v)}catch(e){}temaApply()}

/* Målenes farver er gemt som lyse neonfarver. På hvid bund får hver sin mørkere udgave, så tekst og kryds kan ses. */
const TONER={'#3fd0ff':'#0b57e3','#5b8cff':'#4338ca','#3cf2c4':'#0a7f72','#4cf0b8':'#0a7f72','#ffb547':'#a15300','#ff6b8b':'#c4265a','#b48cff':'#7a3fd1','#7ee081':'#2f7d32','#ff8f5a':'#c9400a'};
function toneFor(c,dark){
  const k=String(c||'').toLowerCase();if(!/^#[0-9a-f]{6}$/.test(k))return c;
  if(dark)return k==='#3fd0ff'?'#5cc4ff':k;
  if(TONER[k])return TONER[k];
  const lin=v=>(v/=255)<=.04045?v/12.92:((v+.055)/1.055)**2.4;
  let p=[1,3,5].map(i=>parseInt(k.slice(i,i+2),16));
  while(1.05/(.2126*lin(p[0])+.7152*lin(p[1])+.0722*lin(p[2])+.05)<4.6)p=p.map(v=>Math.floor(v*.94));
  return '#'+p.map(v=>v.toString(16).padStart(2,'0')).join('');
}
const tone=c=>toneFor(c,temaDark());

if(typeof document!=='undefined'){
  temaApply();
  matchMedia('(prefers-color-scheme:dark)').addEventListener('change',()=>{if(temaPick()==='auto'){temaApply();if(typeof render==='function')render()}});
}
if(typeof module!=='undefined')module.exports={toneFor,TONER};
