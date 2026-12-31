/* Jarvis: læg en opgave i telefonens eller computerens egen kalender, så den også giver besked. */
'use strict';
if(typeof module!=='undefined')Object.assign(globalThis,require('./core.js'));

const icsText=s=>String(s).replace(/\\/g,'\\\\').replace(/\r?\n/g,'\\n').replace(/([,;])/g,'\\$1');
function icsFold(line){ // højst 75 bytes pr. linje, uden at dele et bogstav
  const enc=new TextEncoder();let out='',n=0;
  for(const c of line){const b=enc.encode(c).length;if(n+b>74){out+='\r\n ';n=1}out+=c;n+=b}
  return out;
}
const calTimes=t=>{ // start og slut som lokal tid uden tidszone, så kl. 10 er kl. 10
  const d=due(t),c=s=>s.replace(/-/g,'');if(!t.time)return [c(d),c(addDays(d,1))];
  const e=mins(t.time)+(t.dur||30),over=Math.floor(e/1440),hm=m=>pad(Math.floor(m/60)%24)+pad(m%60)+'00';
  return [c(d)+'T'+hm(mins(t.time)),c(addDays(d,over))+'T'+hm(e)];
};
const DAYS=['MO','TU','WE','TH','FR','SA','SU'];
const calRule=t=>t.times?'FREQ=WEEKLY;BYDAY='+DAYS.filter((_,i)=>everyDay(t)||paceAt(t.times,i)>(i?paceAt(t.times,i-1):0)):t.kind==='chore'?'FREQ='+{d:'DAILY',w:'WEEKLY',m:'MONTHLY'}[t.unit]+';INTERVAL='+t.every:'';
function toICS(tasks,stamp=new Date()){
  const L=['BEGIN:VCALENDAR','VERSION:2.0','PRODID:-//Jarvis//DA','CALSCALE:GREGORIAN','METHOD:PUBLISH'];
  for(const t of tasks.filter(t=>due(t))){
    const [a,b]=calTimes(t),v=t.time?'':';VALUE=DATE',r=calRule(t);
    L.push('BEGIN:VEVENT','UID:'+t.id+'@jarvis','DTSTAMP:'+stamp.toISOString().replace(/[-:]|\.\d+/g,''),'DTSTART'+v+':'+a,'DTEND'+v+':'+b,'SUMMARY:'+icsText(t.title));
    if(r)L.push('RRULE:'+r);if(t.note)L.push('DESCRIPTION:'+icsText(t.note));
    if(t.time)L.push('BEGIN:VALARM','ACTION:DISPLAY','DESCRIPTION:'+icsText(t.title),'TRIGGER:-PT30M','END:VALARM');
    L.push('END:VEVENT');
  }
  return [...L,'END:VCALENDAR'].map(icsFold).join('\r\n')+'\r\n';
}
function googleCal(t){ // åbner en færdigudfyldt aftale, som man selv gemmer
  const r=calRule(t),q=new URLSearchParams({action:'TEMPLATE',text:t.title,dates:calTimes(t).join('/')});
  if(t.note)q.set('details',t.note.slice(0,800));if(r)q.set('recur','RRULE:'+r);if(t.time)q.set('ctz','Europe/Copenhagen');
  return 'https://calendar.google.com/calendar/render?'+q;
}
if(typeof module!=='undefined')module.exports={toICS,googleCal};

async function saveICS(tasks,name='jarvis'){
  const f=new File([toICS(tasks)],name+'.ics',{type:'text/calendar'});
  if(matchMedia('(pointer:coarse)').matches&&navigator.canShare&&navigator.canShare({files:[f]})){ // på telefonen kan en app på hjemmeskærmen ikke gemme filer, men gerne dele dem
    try{await navigator.share({files:[f]});return}catch(e){if(e.name==='AbortError')return}
  }
  const a=h('a',{href:URL.createObjectURL(f),download:f.name});document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(a.href),60000);
}
function calButtons(t){
  return h('div',{class:'field'},h('span',{class:'label'},'Læg i en anden kalender'),h('div',{class:'row'},
    h('a',{class:'btn sm',href:googleCal(t),target:'_blank',rel:'noopener noreferrer'},'Google Kalender'),
    h('button',{type:'button',class:'btn sm',onclick:()=>saveICS([t],'jarvis-'+due(t))},'Kalenderfil')),
    h('small',null,'Det er en kopi, så den følger ikke med, hvis du flytter opgaven her.'));
}
const upcoming=()=>DB.tasks.filter(t=>due(t)>=today()&&!(t.kind==='once'&&t.done));
