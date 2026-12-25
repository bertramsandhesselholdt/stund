'use strict';
const test=require('node:test'),assert=require('node:assert');
// Fast dag: fredag den 25. december 2026 kl. 10
const Real=Date;global.Date=class extends Real{constructor(...a){super(...(a.length?a:['2026-12-25T10:00']))}};
const {normTask,due}=require('../js/core.js');
const {rollTasks,movedNews,staysPut,suggestDay}=require('../js/tid.js');
const {localTurn,applyChanges,undoTurn,applyPlan,normChanges,taskNames,suggestDays}=require('../js/tale.js');
const mk=(id,title,date,o={})=>normTask({id,title,date,created:'2026-12-01',...o});
const none=()=>0;

test('det, der ikke blev nået, rykkes nogle dage, men aftaler bliver stående',()=>{
  const ts=[mk('a','Vaske bil','2026-12-24'),mk('b','Sofies fødselsdag','2026-12-24'),mk('c','Møde med banken','2026-12-24',{time:'10:00'}),mk('d','Ringe til banken','2026-12-23'),
    mk('e','Klaret ting','2026-12-23',{done:true}),mk('f','I dag','2026-12-25'),mk('g','Meget gammel','2026-10-01'),mk('h','Gammel koncert','2026-12-10'),mk('i','Valgt fast','2026-12-24',{fixed:true})];
  assert.equal(rollTasks(ts,none),5);
  const d=Object.fromEntries(ts.map(t=>[t.id,t.date]));
  assert.deepEqual(d,{a:'2026-12-26',b:'2026-12-24',c:'2026-12-24',d:'2026-12-28',e:'2026-12-23',f:'2026-12-25',g:'2026-10-01',h:'2026-12-10',i:'2026-12-24'});
  assert.deepEqual(ts[0].moved,{from:'2026-12-24',to:'2026-12-26',on:'2026-12-25',n:1,seen:false});
  assert.deepEqual(movedNews(ts).map(t=>t.id),['a','b','c','d','i']);
  assert.equal(rollTasks(ts,none),0); // ikke to gange
  assert.deepEqual(normTask(JSON.parse(JSON.stringify(ts[0]))),ts[0]); // overlever gem og synkronisering
});
test('to enheder med samme data vælger den samme dag, og den får mere luft for hver gang',()=>{
  const a=()=>[mk('a','Skrive brev','2026-12-24'),mk('b','Sortere tøj','2026-12-24')],x=a(),y=a().reverse();
  const load=ts=>d=>ts.filter(t=>t.date===d).length;rollTasks(x,load(x));rollTasks(y,load(y));
  assert.deepEqual(x.map(t=>t.date),y.reverse().map(t=>t.date));
  const t=mk('a','Skrive brev','2026-12-24',{moved:{from:'2026-12-20',to:'2026-12-24',on:'2026-12-21',n:2,seen:true}});rollTasks([t],none);
  assert.equal(t.date,'2026-12-29');assert.equal(t.moved.n,3);
});
test('hører til dagen',()=>{
  for(const s of ['Sofies fødselsdag','Julefrokost','Frisør','Brunch hos mormor','Eksamen i dansk'])assert(staysPut({title:s}),s);
  for(const s of ['Ringe til tandlægen','Læse til eksamen','Fødselsdagsgave til Sofie','Vaske op','Forberede møde'])assert(!staysPut({title:s}),s);
  assert(!staysPut({title:'Frisør',time:'10:00',fixed:false}));
});
test('tidshorisont efter, hvad det er',()=>{
  const d=(s,l=none,...r)=>suggestDay(s,l,...r);
  assert.equal(d('Hente pakke'),'2026-12-25');assert.equal(d('Skrive rapport'),'2026-12-28');assert.equal(d('Rydde op i kælderen'),'2026-12-26');
  assert.equal(d('Ringe til lægen'),'2026-12-28');assert.equal(d('Skrive rapport',none,'2026-12-27'),'2026-12-27');
  assert.equal(d('Løbetur',none,'','17:00'),'2026-12-25');assert.equal(d('Løbetur',none,'','09:00'),'2026-12-26');
});
const db=()=>({goals:[],wishes:[],tasks:[mk('a','Vaske bil','2026-12-23'),mk('b','Ringe til tandlægen','2026-12-24'),mk('c','Julefrokost','2026-12-21'),mk('d','Købe ind','2026-12-25'),
  normTask({id:'e',title:'Støvsuge',kind:'chore',every:1,unit:'w',start:'2026-12-20'})]});
test('uden AI: ryk, klar, slet og nye ting i samme sætning',()=>{
  const cs=s=>localTurn(s,db()).changes.map(c=>c.do+' '+c.id+(c.date?' '+c.date:''));
  for(const s of ['ryk de her opgaver længere frem, for dem har jeg ikke nået','Ryk de her opgaver længere frem til et mere passende tidspunkt','kan du rykke det jeg ikke nåede','udskyd alt det jeg ikke har nået'])assert.deepEqual(cs(s),['move a','move b','move e'],s);
  assert.deepEqual(cs('ryk vask af bilen til mandag'),['move a 2026-12-28']);
  assert.deepEqual(cs('flyt tandlægen til den 5. januar'),['move b 2027-01-05']);
  assert.deepEqual(cs('ryk julefrokosten til på søndag'),['move c 2026-12-27']);
  assert.deepEqual(cs('ryk opgaverne fra i dag til i morgen'),['move d 2026-12-26']);
  assert.deepEqual(cs('jeg har ringet til tandlægen er klaret'),['done b']);
  assert.deepEqual(cs('slet vaske bil'),['delete a']);
  const t=localTurn('Ryk vaske bil til mandag. Dem har jeg ikke nået. Jeg skal flytte sofaen',db());
  assert.deepEqual([t.changes.length,t.plan.items.map(x=>x.title)],[1,['Flytte sofaen']]);
  assert.match(localTurn('ryk hesten til mandag',db()).reply,/kunne ikke finde/);
});
test('ændringer kan fortrydes, uden at andet, der er kommet til, forsvinder',()=>{
  const x=db(),before=JSON.stringify(x),r=applyChanges(x,localTurn('ryk de her opgaver længere frem',x).changes,none);
  assert(x.tasks[0].date>'2026-12-25'&&x.tasks[1].date>'2026-12-25'&&due(x.tasks[4])>'2026-12-25');assert.equal(x.tasks[2].date,'2026-12-21');
  const made=applyPlan(x,suggestDays(localTurn('mit mål er at lære spansk og jeg skal vaske tøj',x).plan,none));
  x.tasks.push(mk('ny','Fra telefonen',''));
  undoTurn(x,{...r,made});x.tasks.pop();assert.equal(JSON.stringify(x),before);
  const y=db(),z=applyChanges(y,[{id:'a',do:'delete'}],none);assert.deepEqual(z.ask,['a']);assert.equal(y.tasks.length,5);
});
test('svar fra AI: ukendte opgaver og ugyldige værdier smides væk',()=>{
  const x=db(),names=new Map(),list=taskNames(x.tasks,names);
  assert.match(list,/"Vaske bil" · onsdag 2026-12-23 · IKKE NÅET/);assert.match(list,/"Julefrokost".*HØRER TIL DAGEN/);
  const k=id=>[...names].find(e=>e[1]===id)[0];
  const cs=normChanges([{task:k('a'),do:'move',day:'suggested',date:'2020-01-01',time:null},{task:'T99',do:'done'},{task:k('b'),do:'eksplodér'},{task:k('d'),do:'move',day:'same',date:null,time:'16:00'},{task:k('d'),do:'rename',title:' '}],names);
  assert.deepEqual(cs.map(c=>[c.id,c.date]),[['a',''],['d','']]);
  applyChanges(x,cs,none);assert.equal(x.tasks[0].date,'2026-12-26');assert.deepEqual([x.tasks[3].date,x.tasks[3].time],['2026-12-25','16:00']);
  taskNames(x.tasks,names);assert.equal(k('a'),[...names].find(e=>e[1]==='a')[0]); // navnene holder hele samtalen
  assert.deepEqual(normChanges(null,names),[]);
});
test('det, der kan gøres på forskud i dag',()=>{
  const {aheadTasks}=require('../js/tid.js'),c=(id,o)=>normTask({id,title:id,kind:'chore',every:1,unit:'w',created:'2026-12-01',start:'2026-12-01',...o});
  const xs=[mk('sen','Printe billeder','2027-01-01'),mk('a','Vaske bil','2026-12-28'),mk('b','Sortere tøj','2026-12-26'),mk('idag','Støve af','2026-12-25'),mk('langt','Male hegn','2027-01-02'),
    mk('møde','Møde med banken','2026-12-28'),mk('tid','Vaske bil','2026-12-28',{time:'10:00'}),mk('klar','Vaske bil','2026-12-28',{done:true}),mk('løs','Vaske bil',''),
    c('gør',{log:['2026-12-20T10:00']}),c('fast',{anchor:'fixed',log:['2026-12-22T10:00']}),c('gjort',{log:['2026-12-25T08:00']})];
  assert.deepEqual(aheadTasks(xs).map(t=>t.id),['b','gør','a','sen']);
});
