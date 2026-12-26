/* Jarvis: udseendet. Lyst eller mørkt, og tre farvekombinationer, der hver findes i begge.
   Indlæses før style.css, så siden ikke blinker i det forkerte tema. Valget gælder kun denne enhed. */
'use strict';
const TEMA='jarvis-tema',TEMAER=[['lys','Lyst'],['moerk','Mørkt'],['auto','Følg enheden']];
const FARVE='jarvis-farver',FARVER=[['lilla','Lavendel'],['hav','Hav'],['sol','Solopgang']]; // selve farverne står i style.css under [data-farve]
const gemt=(key,list)=>{try{const v=localStorage.getItem(key);return list.some(([k])=>k===v)?v:list[0][0]}catch(e){return list[0][0]}};
const temaPick=()=>gemt(TEMA,TEMAER),farvePick=()=>gemt(FARVE,FARVER);
const temaDark=()=>{const v=temaPick();return v==='auto'?matchMedia('(prefers-color-scheme:dark)').matches:v==='moerk'};
function temaApply(){
  const dark=temaDark();
  Object.assign(document.documentElement.dataset,{tema:dark?'moerk':'lys',farve:farvePick()});
  const m=document.querySelector('meta[name=theme-color]');if(m)m.content=dark?'#15131b':'#ffffff';
}
function temaSet(v){try{localStorage.setItem(TEMA,v)}catch(e){}temaApply()}
function farveSet(v){try{localStorage.setItem(FARVE,v)}catch(e){}temaApply()}

/* Et mål gemmer én farve. Den vises på to måder:
   fill: den lyse flade bag mørk tekst, forskellig fra farvekombination til farvekombination
   tone: tekst, streger og prikker, mørk på hvid bund og lys på mørk bund */
const NOGOAL='#8d8a99',INK='#191720'; // NOGOAL er ting uden mål
const FLADER={
  lilla:{'#3fd0ff':'#7fc0ff','#5b8cff':'#a3b1ff','#3cf2c4':'#7fe0c4','#ffb547':'#ffd139','#ff6b8b':'#ff9fc0','#b48cff':'#cdb0ff','#7ee081':'#a8de7a','#ff8f5a':'#ff9b7a'},
  hav:{'#3fd0ff':'#6fd0ec','#5b8cff':'#92b4ff','#3cf2c4':'#6fe0b8','#ffb547':'#f2d675','#ff6b8b':'#f7a8b8','#b48cff':'#bdb5f7','#7ee081':'#b5dc6e','#ff8f5a':'#ffb185'},
  sol:{'#3fd0ff':'#8cc8f0','#5b8cff':'#a9b2f0','#3cf2c4':'#8edbb5','#ffb547':'#ffc33d','#ff6b8b':'#ff8fa8','#b48cff':'#d8a8f0','#7ee081':'#c5d86a','#ff8f5a':'#ff8a5c'}};
const TONER={'#3fd0ff':'#0b57e3','#5b8cff':'#4338ca','#3cf2c4':'#0a7f72','#4cf0b8':'#0a7f72','#ffb547':'#a15300','#ff6b8b':'#c4265a','#b48cff':'#7a3fd1','#7ee081':'#2f7d32','#ff8f5a':'#c9400a',[NOGOAL]:'#686377'};
const lum=k=>{const [r,g,b]=[1,3,5].map(i=>parseInt(k.slice(i,i+2),16)/255).map(v=>v<=.04045?v/12.92:((v+.055)/1.055)**2.4);return .2126*r+.7152*g+.0722*b};
const shade=(k,f)=>'#'+[1,3,5].map(i=>Math.round(f(parseInt(k.slice(i,i+2),16))).toString(16).padStart(2,'0')).join('');
const isHex=k=>/^#[0-9a-f]{6}$/.test(k);
function fillFor(c,farve){
  let k=String(c||'').toLowerCase();if(!isHex(k))return c;
  if(FLADER[farve][k])return FLADER[farve][k];
  while((lum(k)+.05)/(lum(INK)+.05)<7)k=shade(k,v=>v+(255-v)*.1+.5);
  return k;
}
function toneFor(c,dark,farve='lilla'){
  let k=String(c||'').toLowerCase();if(!isHex(k))return c;
  if(dark)return k===NOGOAL?'#b3adc2':fillFor(k,farve);
  if(TONER[k])return TONER[k];
  while(1.05/(lum(k)+.05)<4.6)k=shade(k,v=>Math.floor(v*.94));
  return k;
}
const tone=c=>toneFor(c,temaDark(),farvePick());
// det, et element med en målfarve skal bruge: streg, flade og tekst oven på fladen
function toneVars(c){
  const none=String(c||'').toLowerCase()===NOGOAL,hex=isHex(String(c||'').toLowerCase());
  return {'--c':tone(c),...(hex?{'--f':none?'var(--bk)':fillFor(c,farvePick()),'--fk':none?'var(--ink)':INK,'--fm':none?'var(--mut)':'#3a3440'}:{})};
}

if(typeof document!=='undefined'){
  temaApply();
  matchMedia('(prefers-color-scheme:dark)').addEventListener('change',()=>{if(temaPick()==='auto'){temaApply();if(typeof render==='function')render()}});
}
if(typeof module!=='undefined')module.exports={toneFor,fillFor,TONER,FLADER,lum,NOGOAL,INK};
