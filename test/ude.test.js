'use strict';
const test=require('node:test'),assert=require('node:assert');
// Fast dag: fredag den 25. december 2026 kl. 10
const Real=Date;global.Date=class extends Real{constructor(...a){super(...(a.length?a:['2026-12-25T10:00']))}};
const {holiday,normSettings}=require('../js/core.js');
const {mergeSettings,pubSettings}=require('../js/sync.js');
const {holiFacts,placeIn}=require('../js/ude.js');
const {fromICS,mergeICS}=require('../js/icsind.js');
const T='2026-12-25',db=(tasks=[],goals=[])=>({tasks,goals,wishes:[],settings:{name:''}});
test('helligdage følger påsken',()=>{
  assert.equal(holiday('2027-03-28'),'påskedag');assert.equal(holiday('2027-03-26'),'langfredag');assert.equal(holiday('2027-05-06'),'Kristi himmelfartsdag');assert.equal(holiday('2027-05-17'),'2. pinsedag');
  assert.equal(holiday('2026-04-05'),'påskedag');assert.equal(holiday('2026-12-24'),'juleaften');assert.equal(holiday('2027-04-23'),'','store bededag er afskaffet');
});
test('Jarvis kender de kommende helligdage',()=>{
  assert.deepEqual(holiFacts().split('\n'),['2026-12-25 er 1. juledag','2026-12-26 er 2. juledag','2026-12-31 er nytårsaften','2027-01-01 er nytårsdag']);
});
test('GitHub kan slås fra på alle enheder, og en gammel by ryddes væk',()=>{
  const a={name:'',ude:{github:false}};
  assert.deepEqual(mergeSettings({name:''},{name:''},a).ude,{github:false});assert.equal(mergeSettings(a,{name:''},a).ude,undefined);
  const old=normSettings({name:'',ude:{by:{name:'Aarhus',lat:56.16,lon:10.2},strom:'DK1'}});assert.equal(pubSettings(old).ude,undefined);
});
const ev=(...l)=>['BEGIN:VEVENT',...l,'END:VEVENT'].join('\r\n'),cal=(...e)=>['BEGIN:VCALENDAR',...e,'END:VCALENDAR'].join('\r\n');
test('kalenderfil ind: tid, tidszone, sted, linjer og gentagelser',()=>{
  const f=cal(ev('UID:1','SUMMARY:Møde\\, med','  Emil','DTSTART:20261228T090000Z','DTEND:20261228T103000Z','LOCATION:Banegården','BEGIN:VALARM','DESCRIPTION:nej','END:VALARM'),
    ev('UID:2','SUMMARY:Matematik','DTSTART;TZID=Europe/Copenhagen:20261130T080000','DTEND;TZID=Europe/Copenhagen:20261130T094500','RRULE:FREQ=WEEKLY;BYDAY=MO,WE;UNTIL=20270113T225959Z','EXDATE;TZID=Europe/Copenhagen:20261230T080000'),
    ev('UID:3','SUMMARY:Gammel','DTSTART;VALUE=DATE:20200101'),ev('UID:4','SUMMARY:Aflyst','STATUS:CANCELLED','DTSTART:20261228T090000Z'),
    ev('UID:5','SUMMARY:Fødselsdag','DTSTART;VALUE=DATE:20000214','RRULE:FREQ=YEARLY'));
  const r=fromICS(f,T),of=s=>r.tasks.filter(t=>t.title.startsWith(s));
  const [m]=of('Møde');assert.equal(m.title,'Møde, med Emil');assert.equal(new Real(m.date+'T'+m.time).getTime(),Real.UTC(2026,11,28,9));assert.equal(m.dur,90);assert.equal(placeIn(m.note),'Banegården');assert(m.fixed);
  assert.deepEqual(of('Matematik').map(t=>t.date),['2026-12-28','2027-01-04','2027-01-06','2027-01-11','2027-01-13']);
  assert.equal(of('Fødselsdag')[0].date,'2027-02-14');assert.equal(r.past,1);assert.equal(of('Aflyst').length,0);
});
test('samme fil to gange lægger ikke dobbelt ind og beholder det, man selv har gjort',()=>{
  const a=cal(ev('UID:1','SUMMARY:Tandlæge','DTSTART;VALUE=DATE:20261228')),b=a.replace('20261228','20261229'),d=db();
  assert.equal(mergeICS(d,fromICS(a,T).tasks),1);d.tasks[0].goals=['g'];d.tasks[0].prio=1;
  assert.equal(mergeICS(d,fromICS(b,T).tasks),0);assert.equal(d.tasks.length,1);assert.deepEqual([d.tasks[0].date,d.tasks[0].goals[0],d.tasks[0].prio],['2026-12-29','g',1]);
});
test('gentagelser: sidste i måneden, antal og regler, der ikke kan læses',()=>{
  const g=(rule,s='20261225')=>fromICS(cal(ev('UID:1','SUMMARY:X','DTSTART;VALUE=DATE:'+s,'RRULE:'+rule)),T);
  assert.deepEqual(g('FREQ=DAILY;COUNT=3').tasks.map(t=>t.date),['2026-12-25','2026-12-26','2026-12-27']);
  assert.deepEqual(g('FREQ=MONTHLY','20261231').tasks.map(t=>t.date),['2026-12-31','2027-01-31']);
  assert.equal(g('FREQ=MONTHLY;BYDAY=2TU').odd,1);
});
