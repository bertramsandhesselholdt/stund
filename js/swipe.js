/* Jarvis: stryg med fingeren. Til siden skifter man fane, og i kalenderen dag, uge, måned eller år.
   På menuen og kalenderens overskrift skifter et stryg altid fane, så man også kan komme videre fra kalender og graf. */
'use strict';
const SWIPE=['idag','kalender','maal','kob','graf']; // samme rækkefølge som menuen på telefonen
function swipeTab(r,dir){ // hvor et stryg fører hen; dir 1 er frem, -1 er tilbage
  const [base,arg]=r.split('/');
  if(arg)return dir<0?base:null; // et enkelt mål eller et skakparti: tilbage til oversigten
  const i=SWIPE.indexOf(base==='onsker'?'kob':base||'idag');
  return i<0?(dir<0?'idag':null):SWIPE[i+dir]||null;
}
function swipeAct(el,dir){ // giver det, strøget skal gøre, eller null for enden af rækken
  if(route.split('/')[0]==='kalender'&&!el.closest('#rail,.calbar')){
    const to=el.closest('.strip')?addDays(CAL.date,7*dir):CAL.move(dir);
    return ()=>{CAL.date=to;render()};
  }
  const to=swipeTab(route,dir);return to&&(()=>go(to));
}
{
  const main=$('#main');let s=null;
  const own=el=>{ // ting, der selv bruger et stryg til siden
    if(el.closest('input,textarea,select,canvas,.chart,.gchart,.board'))return true;
    for(let e=el;e&&e!==document.body;e=e.parentElement)if(e.scrollWidth>e.clientWidth+1&&/auto|scroll/.test(getComputedStyle(e).overflowX))return true;
    return false;
  };
  const writing=()=>{const a=document.activeElement;return /^(INPUT|TEXTAREA)$/.test(a&&a.tagName||'')&&!!a.value};
  const place=x=>{main.style.transform=x?`translateX(${x}px)`:'';main.style.opacity=x?String(1-Math.min(.5,Math.abs(x)/innerWidth)):''};
  const slide=(from,to,ms,done)=>{
    const f=x=>({transform:`translateX(${x}px)`,opacity:1-Math.min(1,Math.abs(x)/innerWidth*1.6)});
    if(calm()||!main.animate){done&&done();return}
    const a=main.animate([f(from),f(to)],{duration:ms,easing:'ease-out'});if(done)a.onfinish=done;
  };
  const stop=()=>{if(!s)return;const x=s.x||0;s=null;place(0);if(x)slide(x,0,160)};
  addEventListener('touchstart',e=>{
    if(e.touches.length>1){stop();return}
    const t=e.touches[0],el=e.target;s=null;
    // helt ude ved kanten har telefonen selv et stryg, der går tilbage
    if(t.clientX<24||t.clientX>innerWidth-24||!el.closest||!el.closest('#main,#rail')||document.querySelector('dialog[open]')||own(el)||writing())return;
    s={x0:t.clientX,y0:t.clientY,at:e.timeStamp,el,on:false,x:0};
  },{passive:true});
  addEventListener('touchmove',e=>{
    if(!s)return;
    const t=e.touches[0],dx=t.clientX-s.x0,dy=t.clientY-s.y0;
    if(!s.on){
      if(document.querySelector('.ev.drag')){s=null;return} // en opgave er ved at blive flyttet
      if(Math.hypot(dx,dy)<10)return;
      if(Math.abs(dx)<Math.abs(dy)*1.4||!e.cancelable){s=null;return} // siden rulles op eller ned
      s.on=true;
    }
    e.preventDefault();
    s.dx=dx;s.x=swipeAct(s.el,dx<0?1:-1)?dx*.6:dx*.15;place(s.x);
  },{passive:false});
  addEventListener('touchend',e=>{
    if(!s||!s.on){s=null;return}
    const {dx,x,el,at}=s,dir=dx<0?1:-1,fast=Math.abs(dx)/Math.max(1,e.timeStamp-at)>.4;
    const act=Math.abs(dx)>(fast?35:Math.min(110,innerWidth*.25))&&swipeAct(el,dir);
    if(!act){stop();return}
    s=null;place(0);buzz(6);
    const far=innerWidth*.35*dir;
    slide(x,-far,90,()=>{act();slide(far,0,180)});
  });
  addEventListener('touchcancel',stop);
}
