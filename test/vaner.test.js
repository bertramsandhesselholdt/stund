'use strict';
const test=require('node:test'),assert=require('node:assert');
const c=require('../js/core.js'),{parseText,normTask,due,nextTime,choreScore,goalStats,normGoal,DB,everyText,addDays}=c;
const real=Date;let now='2026-12-28T12:00:00'; // en mandag
const at=(s,fn)=>{now=s;global.Date=class extends real{constructor(...a){a.length?super(...a):super(now)}static now(){return new real(now).getTime()}};try{return fn()}finally{global.Date=real}};
const v=(o={})=>normTask({id:'v',title:'Epiduo',kind:'chore',times:5,start:'2026-12-01',created:'2026-12-01',...o});
test('"5 ud af 7 dage" og lignende bliver til gange om ugen',()=>{
  for(const [s,t,n] of [['Bruge epiduo 5 ud af 7 dage om ugen','Bruge epiduo',5],['Bruge epiduo 5/7 dage om ugen','Bruge epiduo',5],['Træne 3 gange om ugen','Træne',3],['Tage creme på fem dage om ugen','Tage creme',5],['Løbe 2x om ugen','Løbe',2],['Svømme to gange i ugen','Svømme',2]]){
    const p=parseText(s);assert.deepEqual([p.title,p.chore],[t,{every:1,unit:'w',anchor:'done',times:n}],s)}
  assert.deepEqual(parseText('Læse 7 dage om ugen').chore,{every:1,unit:'d',anchor:'done'});
  assert.deepEqual(parseText('Støvsuge en gang om ugen').chore,{every:1,unit:'w',anchor:'done'});
  assert.equal(everyText(v()),'5 gange om ugen');
});
test('noget om dagen er hver dag, men en dag er ikke en vane',()=>{
  assert.equal(parseText('Drikke 2 liter vand om dagen').chore.unit,'d');assert.equal(parseText('Smøre ansigt morgen og aften').chore.unit,'d');
  for(const s of ['Sove om dagen','Ringe til mor i morgen og aftale mad','Købe 5 æbler','Læse side 5 af 7'])assert.equal(parseText(s).chore,null,s);
});
test('frie dage fordeles over ugen og bliver aldrig bagud',()=>{
  at('2026-12-28T12:00:00',()=>{assert.equal(due(v()),'2026-12-28');assert.equal(due(v({log:['2026-12-28T08:00']})),'2026-12-29');assert.equal(due(v({start:'2026-12-30'})),'2026-12-30')});
  at('2026-12-31T12:00:00',()=>{
    assert.equal(due(v({log:['2026-12-28','2026-12-29','2026-12-30']})),'2026-12-31'); // foran, men 5 om ugen står der alligevel hver dag
    assert.equal(due(v({times:3,log:['2026-12-28','2026-12-30']})),'2027-01-01'); // færre gange fordeles
    assert.equal(due(v({log:['2026-12-31T08:00']})),'2027-01-01');
    assert.equal(due(v({log:['2026-12-28']})),'2026-12-31');
    assert.equal(due(v({log:['2026-12-26','2026-12-27']})),'2026-12-31');
  });
  at('2027-01-02T12:00:00',()=>assert.equal(due(v({log:[28,29,30,31].map(d=>'2026-12-'+d).concat('2027-01-01')})),'2027-01-04'));
  let d='2026-12-28',xs=[d];for(let i=0;i<5;i++)xs.push(d=nextTime(v({times:3}),d));assert.deepEqual(xs,['2026-12-28','2026-12-30','2027-01-01','2027-01-04','2027-01-06','2027-01-08']);
});
test('gemt som én gang om ugen, selv om titlen siger 5 ud af 7 dage',()=>{
  const x=normTask({id:'e',title:'Bruge epiduo 5 ud af 7 dage om ugen',kind:'chore',every:1,unit:'w',anchor:'done',start:'2026-12-29',log:[]});
  assert.deepEqual([x.title,x.times],['Bruge epiduo',5]);assert.deepEqual(normTask(x),x);
  const y=normTask({id:'s',title:'Støvsuge',kind:'chore',every:1,unit:'w',start:'2026-12-29'});assert.deepEqual([y.title,y.times],['Støvsuge',undefined]);
});
test('når ugens mål er nået, kan den stadig krydses af de sidste dage',()=>at('2027-01-02T12:00:00',()=>{
  const {aheadTasks}=require('../js/tid.js'),log=['2026-12-28','2026-12-29','2026-12-30','2026-12-31','2027-01-01'];
  assert.equal(aheadTasks([v({log})]).length,1);assert.equal(aheadTasks([v({times:3,log})]).length,0);
}));
test('serveren regner samme dag ud',async()=>{
  const plan=await import('../supabase/functions/jarvis-push/plan.mjs');
  at('2026-12-31T12:00:00',()=>{for(const times of [2,3,4,5,6])for(const log of [[],['2026-12-28'],['2026-12-28','2026-12-31'],['2026-12-28','2026-12-29','2026-12-30']]){const x=v({times,log});assert.equal(plan.due(x,'2026-12-31'),due(x),times+' '+log)}});
});
test('procenten kommer af det, der er gjort, og starter på 0',()=>at('2026-12-28T12:00:00',()=>{
  const g=normGoal({id:'g',name:'Ren hud'}),ch=(id,o)=>normTask({id,title:id,kind:'chore',every:1,unit:'w',start:'2026-12-28',goals:['g'],...o});
  DB.goals=[g];DB.tasks=[ch('a',{}),ch('b',{})];assert.equal(goalStats(g).pct,0);
  DB.tasks[0].log=['2026-12-28T10:00'];assert.equal(goalStats(g).pct,13);assert.deepEqual([goalStats(g).did,goalStats(g).want],[1,8]);
  assert.deepEqual(choreScore(v({log:Array.from({length:30},(_,i)=>addDays('2026-12-28',-i))})),{did:20,want:20});
  assert.deepEqual(choreScore(v({log:['2026-11-01']})),{did:0,want:20});
  DB.goals=[];DB.tasks=[];
}));
test('noget gammelt, der er skrevet som en vane, kan blive til en',()=>{
  const {ideas,makeHabit}=require('../js/viden.js'),db={goals:[],wishes:[],settings:{},tasks:[normTask({id:'e',title:'Bruge epiduo 5 ud af 7 dage om ugen',date:c.today()})]};
  assert.equal(ideas(db,()=>0)[0].kind,'habit');const t=makeHabit(db,'e');assert.deepEqual([t.kind,t.times,t.title,db.tasks.length],['chore',5,'Bruge epiduo',1]);
});
test('Claude må gerne se, at noget kommer igen',()=>{
  const {readJudge}=require('../js/vurder.js'),say=repeat=>readJudge({items:[{id:'N1',kind:'task',weight:1,goals:[],repeat}]},['N1'],[]).get('N1').repeat;
  assert.deepEqual(say({unit:'w',every:1,times:5}),{unit:'w',every:1,times:5});assert.deepEqual(say({unit:'d',every:2,times:0}),{unit:'d',every:2});assert.equal(say({unit:'none',every:1,times:0}),undefined);
});
