'use strict';
const test=require('node:test'),assert=require('node:assert');
const {normTask,normGoal,normSettings}=require('../js/core.js'),{reviewWeek,weekFacts,easier,weekPrompt,readWeek}=require('../js/uge.js'),{mergeSettings}=require('../js/sync.js'),{fromBackup}=require('../js/skyen.js');
const M='2026-12-21',t=(id,o)=>normTask({id,title:id,created:'2026-12-01',start:'2026-12-01',...o});
const db={goals:[normGoal({id:'g',name:'Ren hud'})],wishes:[],settings:{},tasks:[t('Bank',{done:true,doneAt:'2026-12-22T10:00'}),t('Gammel',{done:true,doneAt:'2026-12-19T10:00'}),
  t('Ansøgning',{date:'2026-12-30',moved:{from:'2026-12-23',to:'2026-12-30',on:'2026-12-24',n:1}}),t('Træne',{kind:'chore',times:4,log:['2026-12-21T10:00']}),t('Ny vane',{kind:'chore',every:1,unit:'d',start:'2026-12-26',log:['2026-12-26T10:00']}),t('Vinduer',{kind:'chore',every:1,unit:'m'})]};
test('vises fra søndag eftermiddag til og med tirsdag',()=>{
  assert.deepEqual(['2026-12-27T15:59','2026-12-27T16:00','2026-12-28T08:00','2026-12-29T23:00','2026-12-30T08:00'].map(s=>reviewWeek(new Date(s))),['',M,M,M,'']);
});
test('tæller ugen, og en ny vane måles kun på resten af ugen',()=>{
  const f=weekFacts(db,M);assert.deepEqual(f.done.map(x=>x.id),['Bank']);assert.deepEqual(f.moved.map(x=>x.id),['Ansøgning']);assert.equal(f.n,3);
  assert.deepEqual(f.habits.map(x=>[x.task.id,x.did,x.want]),[['Træne',1,4],['Ny vane',1,2]]);
  assert.deepEqual(easier(f),[{task:'Træne',times:2}]);assert.match(weekPrompt(db,M,f),/"Træne" 1\/4/);
});
test('planen fra Claude: kun dage i næste uge og ikke det, der er der',()=>{
  const w=readWeek({text:'Fint.',lesson:'Mandage virker.',next:[{title:'Skift pudebetræk',day:'2026-12-29',goal:'Ren hud'},{title:'træne',day:'2026-12-29',goal:''},{title:'For sent',day:'2027-01-09',goal:''}]},db,M);
  assert.deepEqual(w.next,[{title:'Skift pudebetræk',day:'2026-12-29',goal:'g'}]);assert.deepEqual(w.log,[{at:M,text:'Mandage virker.'}]);
});
test('set på én enhed er set på alle, og den nyeste uge vinder',()=>{
  const s=week=>normSettings({name:'B',week}),a={at:M,text:'x',next:[{title:'A',day:'2026-12-29'},{title:'B',day:'2026-12-29'}],log:[{at:M,text:'l'}]};
  const m=mergeSettings(s(a),s({...a,next:[a.next[0]]}),s({...a,seen:true}));assert.equal(m.week.seen,true);assert.deepEqual(m.week.next.map(x=>x.title),['A']);
  const n=mergeSettings(s(a),s(a),s({at:'2026-12-28',text:'ny'}));assert.equal(n.week.text,'ny');assert.equal(n.week.log.length,1);assert.equal(mergeSettings(null,s(),s()).week,undefined);
});
test('en backup bliver til de samme ting igen',()=>{
  const x=fromBackup([{kind:'tasks',id:'Træne',data:db.tasks[3]},{kind:'goals',id:'g',data:db.goals[0]},{kind:'settings',id:'me',data:{name:'B'}},{kind:'tasks',id:'q',data:{}},null]);
  assert.deepEqual(x.tasks,[db.tasks[3]]);assert.deepEqual(x.goals,[db.goals[0]]);assert.equal(x.settings.name,'B');assert.deepEqual(fromBackup(null).tasks,[]);
});
