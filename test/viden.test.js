'use strict';
const test=require('node:test'),assert=require('node:assert');
// Fast dag: fredag den 25. december 2026 kl. 10
const Real=Date;global.Date=class extends Real{constructor(...a){super(...(a.length?a:['2026-12-25T10:00']))}};
const {normTask,normGoal,normWish,addDays,due,dt}=require('../js/core.js');
const {levelTasks,suggestDay}=require('../js/tid.js');
const {remember,forget,factIn,capacity,patterns,ideas,makeRoutine,dayBias}=require('../js/viden.js');
const {normChanges,applyChanges,applyPlan,undoTurn,localTurn,context,planPrompt,normPlan}=require('../js/tale.js');
const {toICS,googleCal}=require('../js/ics.js');
const T='2026-12-25',mk=(id,title,date,o={})=>normTask({id,title,date,created:'2026-12-01',...o});
const db=(tasks=[],goals=[],wishes=[])=>({tasks,goals,wishes,settings:{name:''}});
const none=()=>0,did=(title,day,o={})=>mk(title+day,title,day,{done:true,doneAt:day+'T19:00',...o});

test('hukommelse: det samme huskes én gang og kan glemmes',()=>{
  const d=db();assert(remember(d,'jeg træner helst om morgenen.'));assert.equal(remember(d,'Jeg træner helst om morgenen'),'');
  assert.equal(d.settings.memory.length,1);assert.equal(forget(d,[d.settings.memory[0].id]).length,1);assert.equal(d.settings.memory,undefined);
});
test('uden AI: forskel på at huske noget om en og at huske en opgave',()=>{
  assert.equal(factIn('Husk, at jeg helst træner om morgenen'),'jeg helst træner om morgenen');assert.equal(factIn('husk at min bror hedder Emil'),'min bror hedder Emil');
  for(const s of ['husk at købe mælk','husk at jeg skal ringe til mor','husk at jeg har møde på fredag','husk min jakke i morgen'])assert.equal(factIn(s),'',s);
  const r=localTurn('Husk at jeg er vegetar. Jeg skal købe løg',db());assert.deepEqual(r.facts,['jeg er vegetar']);assert.equal(r.plan.items.length,1);
});
test('fyldte dage: kun det, Jarvis selv har valgt dagen til, flyttes',()=>{
  const d=addDays(T,1),ts=[mk('mine1','Mit eget valg',d),mk('mine2','Også mit',d),mk('p1','Sortere tøj',d,{picked:d}),mk('p2','Rydde skuffe',d,{picked:d}),mk('p3','Vigtig',d,{picked:d,prio:1}),mk('p4','Fødselsdag',d,{picked:d}),mk('p5','Ny i dag',d,{picked:d,created:T}),mk('x','Flyttet af mig',d,{picked:T})];
  const load=x=>ts.filter(t=>t.date===x).length;
  assert.equal(levelTasks(ts,load,4),2);assert.deepEqual(ts.filter(t=>t.date!==d).map(t=>t.id),['p1','p2']);
  assert.equal(ts[2].moved.why,'fuld');assert.equal(ts[2].picked,ts[2].date);assert.equal(levelTasks(ts,load,4),0);
  assert.deepEqual(normTask(JSON.parse(JSON.stringify(ts[2]))),ts[2]);
  const g=[normGoal({id:'g',name:'G',deadline:d})],u=[1,2,3].map(i=>mk('u'+i,'Ting '+i,d,{picked:d,goals:['g']}));
  assert.equal(levelTasks(u,x=>u.filter(t=>t.date===x).length,1,g),0); // aldrig efter målets deadline
});
test('lærer, hvor meget man når, hvilke dage der går, og hvor længe ting tager',()=>{
  assert.deepEqual(capacity([]),{cap:6,learned:false});assert.deepEqual(patterns([]),[]);assert.deepEqual(dayBias([]),[]);
  const ts=[];for(let i=1;i<=42;i++){const d=addDays(T,-i);if([1,2,3].includes(dt(d).getDay()))ts.push(did('A'+i,d,{created:addDays(d,-9)}),did('B'+i,d,{created:addDays(d,-9)}))}
  assert.deepEqual(capacity(ts),{cap:3,learned:true});const b=dayBias(ts);assert(b[0]>1&&b[1]===0);
  const p=patterns(ts).join(' ');assert.match(p,/mandag, tirsdag og onsdag/);assert.match(p,/om aftenen/);assert.match(p,/9 dage/);
  const hist=Array(6).fill(['Skrive brev',9]);assert.equal(suggestDay('Sortere billeder',d=>d<'2027-01-04'?9:0,'','',hist),'2027-01-04');assert(suggestDay('Sortere billeder',d=>d<'2027-01-04'?9:0)<='2026-12-31');
});
test('forslag: mål uden skridt, udskudte ting, rytme og vaner, og "ikke nu" virker',()=>{
  const g=normGoal({id:'g',name:'Lære spansk',created:'2026-12-01'}),v=['2026-11-20','2026-12-04','2026-12-18'].map(d=>did('Vaske bil',d));
  const ch=normTask({id:'c',title:'Støvsuge',kind:'chore',every:1,unit:'w',start:'2026-11-01',log:['2026-11-10','2026-11-21','2026-12-02','2026-12-13','2026-12-24']});
  const d=db([...v,mk('v','vaske bil','2026-12-30'),mk('s','Skrive ansøgning','2026-12-28',{moved:{from:T,to:'2026-12-28',on:T,n:3,seen:true}}),mk('u','Male væg',''),ch],[g]);
  const xs=ideas(d,none);assert.deepEqual(xs.map(x=>x.kind),['goal','stuck','pace','routine','idle']);
  assert.deepEqual([xs[2].every,xs[2].unit,xs[3].every,xs[3].unit],[11,'d',2,'w']);
  d.settings.quiet={[xs[0].key]:T,[xs[1].key]:addDays(T,-1)};assert.deepEqual(ideas(d,none).map(x=>x.kind).slice(0,2),['stuck','pace']);
  const c=makeRoutine(d,xs[3].routine);assert.equal(due(c),'2026-12-30');assert(!d.tasks.some(t=>t.id==='v'));assert(!ideas(d,none).some(x=>x.kind==='routine'));
  const full=db([1,2,3,4,5,6,7,8].map(i=>mk('t'+i,'Ting '+i,T)));assert.equal(ideas(full,x=>x===T?8:0)[0].tasks.length,2);
});
test('samtalen må rette mål, gentagelser, købeliste og hukommelse, og det hele kan fortrydes',()=>{
  const d=db([mk('a','Løbe',T),normTask({id:'b',title:'Støvsuge',kind:'chore',every:1,unit:'w',start:T}),did('Vasket',T)],[normGoal({id:'g',name:'Komme i form',created:T})],[normWish({id:'w',title:'Mælk',created:T})]);
  remember(d,'Er vegetar');const before=JSON.stringify(d),names=new Map(),c=context(d,names,none),k=id=>[...names].find(e=>e[1]===id)[0];
  assert.match(planPrompt(none,c),/G\d+: "Komme i form"/);assert.match(c.memory,/^M\d+: "Er vegetar"/);assert.match(c.tasks,/"Vasket".*KLARET I DAG/);
  const cs=normChanges([{task:k('a'),do:'repeat',every:2,unit:'d'},{task:k('a'),do:'goals',goals:['komme i form']},{task:k('a'),do:'length',minutes:30},{task:k('b'),do:'repeat',every:0,unit:'none'},{task:k('b'),do:'repeat',every:0,unit:'d'},{task:k('Vasket'+T),do:'reopen'},
    {task:k('g'),do:'move',day:'said',date:'2027-06-01'},{task:k('g'),do:'important'},{task:k('w'),do:'done'},{task:k(d.settings.memory[0].id),do:'delete'}],names);
  assert.equal(cs.length,7);
  const made=applyPlan(d,normPlan({items:[]})),r=applyChanges(d,cs,none),t=id=>d.tasks.find(t=>t.id===id);
  assert.deepEqual([t('a').kind,t('a').every,t('a').dur,t('a').goals],['chore',2,30,['g']]);assert.equal(t('b').kind,'once');assert.equal(t('Vasket'+T).done,false);
  assert.equal(d.goals[0].deadline,'2027-06-01');assert.equal(d.wishes[0].got,true);
  const learned=[remember(d,'Bor i Aarhus')],forgot=forget(d,[JSON.parse(before).settings.memory[0].id]);
  undoTurn(d,{...r,made,learned,forgot});assert.equal(JSON.stringify(d),before);
});
test('dagen huskes som Jarvis\' eget valg, til man selv vælger',()=>{
  const d=db([mk('a','Vaske bil','2026-12-23')]);applyChanges(d,localTurn('ryk vaske bil',d).changes,none);assert.equal(d.tasks[0].picked,d.tasks[0].date);
  applyChanges(d,localTurn('ryk vaske bil til mandag',d).changes,none);assert.equal(d.tasks[0].picked,undefined);
});
test('kalenderfil: tid, heldag, gentagelse, tegn og lange linjer',()=>{
  const s=toICS([mk('a','Møde, vigtigt; æøå '+'x'.repeat(90),T,{time:'23:45',dur:30}),normTask({id:'b',title:'Løb',kind:'chore',every:2,unit:'w',start:T}),mk('c','Ingen dag','')],new Date('2026-12-25T10:00:00Z'));
  assert.match(s,/DTSTART:20261225T234500\r\nDTEND:20261226T001500/);assert.match(s,/DTSTART;VALUE=DATE:20261225\r\nDTEND;VALUE=DATE:20261226/);assert.match(s,/RRULE:FREQ=WEEKLY;INTERVAL=2/);
  assert.match(s,/SUMMARY:Møde\\, vigtigt\\; æøå/);assert.equal(s.split('BEGIN:VEVENT').length,3);assert(s.split('\r\n').every(l=>Buffer.byteLength(l)<=75));
  const q=new URL(googleCal(mk('a','Møde',T,{time:'10:00'}))).searchParams;assert.equal(q.get('dates'),'20261225T100000/20261225T103000');assert.equal(q.get('ctz'),'Europe/Copenhagen');
});
