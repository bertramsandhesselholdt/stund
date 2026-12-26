'use strict';
const test=require('node:test'),assert=require('node:assert');
// Fast dag: fredag den 25. december 2026 kl. 10
const Real=Date;global.Date=class extends Real{constructor(...a){super(...(a.length?a:['2026-12-25T10:00']))}};
const {holiday,normTask,normGoal,normSettings,due}=require('../js/core.js');
const {mergeSettings,pubSettings}=require('../js/sync.js');
const {readWeather,outside,rainFrom,readPower,powerWindow,outIdeas,takeOutIdea,outFacts,placeIn,HUNGRY}=require('../js/ude.js');
const {fromICS,mergeICS}=require('../js/icsind.js');
const T='2026-12-25',mk=(id,title,date,o={})=>normTask({id,title,date,created:'2026-12-01',...o}),db=(tasks=[],goals=[])=>({tasks,goals,wishes:[],settings:{name:''}});
const days=['2026-12-25','2026-12-26','2026-12-27','2026-12-28'];
const weather=(rain,wind=[3,3,3,3])=>readWeather({daily:{time:days,weather_code:[3,61,1,0],temperature_2m_max:[4,5,6,7],temperature_2m_min:[0,1,2,3],precipitation_sum:rain,precipitation_probability_max:[10,90,10,0],wind_speed_10m_max:wind},
  hourly:{time:[10,11,14].map(h=>T+'T'+h+':00'),temperature_2m:[3,3,4],precipitation:[0,0,1.2],weather_code:[3,3,61]}});
const price=(day,f)=>Array.from({length:24},(_,i)=>({DKK_per_kWh:f(i),time_start:`${day}T${String(i).padStart(2,'0')}:00:00+01:00`}));

test('helligdage følger påsken',()=>{
  assert.equal(holiday('2027-03-28'),'påskedag');assert.equal(holiday('2027-03-26'),'langfredag');assert.equal(holiday('2027-05-06'),'Kristi himmelfartsdag');assert.equal(holiday('2027-05-17'),'2. pinsedag');
  assert.equal(holiday('2026-04-05'),'påskedag');assert.equal(holiday('2026-12-24'),'juleaften');assert.equal(holiday('2027-04-23'),'','store bededag er afskaffet');
});
test('vejr: udendørs ting får en bedre dag, resten bliver liggende',()=>{
  const w=weather([0,8,0,0]),goal=normGoal({id:'g',name:'Form',deadline:'2026-12-26'});
  const d=db([mk('a','Løb en tur','2026-12-26'),mk('b','Læs bog','2026-12-26'),mk('c','Løbetur','2026-12-26',{time:'10:00'}),mk('d','Gåtur','2026-12-26',{goals:['g']})],[goal]);
  const xs=outIdeas(d,{weather:w});assert.deepEqual(xs.map(x=>[x.task,x.to]),[['a','2026-12-27']]);
  takeOutIdea(d,xs[0]);assert.equal(due(d.tasks[0]),'2026-12-27');assert.equal(outIdeas(d,{weather:w}).length,0);
  assert.equal(rainFrom(w,T,10),'14:00');assert.equal(rainFrom(w,T,14),'');
  for(const s of ['Køb løbesko','Løb på løbebånd','Bestil haveslange'])assert(!outside({title:s}),s);
  for(const s of ['Slå græsset','Cykeltur','Løb 5 km'])assert(outside({title:s}),s);
});
test('dagens vejr passer til, hvor meget det regner',()=>{
  const code=(c,rain,chance=80)=>readWeather({daily:{time:[T],weather_code:[c],precipitation_sum:[rain],precipitation_probability_max:[chance]}}).days[T].code;
  assert.deepEqual([code(51,.7,16),code(51,.4),code(51,1.9),code(53,9.8),code(73,.6),code(61,5,10),code(95,0),code(0,0)],[3,3,51,61,73,3,95,0]);
});
test('strøm: billigste timer i dagtimerne, også når priserne kommer i kvarter',()=>{
  const p=readPower([price(T,i=>i===3?.01:i>=12&&i<15?.2:i>=17&&i<20?2:1)]);
  const lo=powerWindow(p,{from:T+'T11'}),hi=powerWindow(p,{from:T+'T11',high:true});
  assert.deepEqual([lo.start,lo.end,hi.start],[12,15,17]);assert.equal(lo.kr.toFixed(2),'0.25','med moms');
  const q=readPower([price(T,()=>1).flatMap(x=>[0,1,2,3].map(k=>({...x,DKK_per_kWh:k,time_start:x.time_start.replace(':00:00',':'+['00','15','30','45'][k]+':00')})))]);
  assert.equal(q.length,24);assert.equal(q[0].kr,1.875);
  const d=db([mk('a','Vask tøj',T),mk('b','Vask bilen',T)]),xs=outIdeas(d,{power:p});assert.equal(xs.length,1);takeOutIdea(d,xs[0]);
  assert.equal(d.tasks[0].time,'12:00');assert.equal(d.tasks[0].fixed,false,'må stadig rykkes');
  assert.equal(outIdeas(db([mk('a','Vask tøj',T)]),{power:readPower([price(T,()=>1)])}).length,0,'ens priser giver intet forslag');
  assert(!HUNGRY.test('Køb vaskepulver'));
});
test('dårlige svar udefra vælter ikke noget',()=>{
  assert.throws(()=>readWeather({error:true}));assert.deepEqual(readPower([[{x:1},null,{time_start:'nej',DKK_per_kWh:1}]]),[]);
  assert.equal(outFacts({}).split('\n')[0],'2026-12-25 er 1. juledag');assert(outFacts({weather:weather([0,8,0,0])}).includes('8 mm regn'));
});
test('valgene synkroniseres og kan slås fra',()=>{
  const by={name:'Aarhus',lat:56.16,lon:10.2},a={name:'',ude:{by,strom:'DK1'}};
  assert.deepEqual(mergeSettings({name:''},{name:''},a).ude,{by,strom:'DK1'});
  assert.deepEqual(mergeSettings(a,{name:'',ude:{strom:'DK1'}},a).ude,{strom:'DK1'});
  assert.equal(pubSettings(normSettings({name:'',ude:{by:{name:'x',lat:'nej'}}})).ude,undefined);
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
