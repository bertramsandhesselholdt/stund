'use strict';
const test=require('node:test'),assert=require('node:assert');
const {normGoal,normTask,normMap,today,addDays,DB,goalStats,isLife,lifeWeek}=require('../js/core.js');
const {readMap,mapInput}=require('../js/grene.js');
const G=(name,o={})=>normGoal({id:'a',name,...o});

test('en livsstil kendes på navnet',()=>{
  for(const s of ['Lære at kede mig','At lære at kede mig','God mundhygiejne','Leve sundere','Se så godt ud som muligt','Mindre skærmtid','Sove bedre','Holde lejligheden ren','Bedre vaner'])assert.equal(isLife(G(s.replace(/^At l/,'L'))),true,s);
  for(const s of ['Tabe 5 kg','Få kørekort','Blive 1600 i skak','Lære at svømme','Lære at spille klaver','Få ren hud','Læse 12 bøger','Bestå matematik','Løbe et maraton'])assert.equal(isLife(G(s)),false,s);
});
test('ens eget valg gælder, og en deadline, et årstal eller nået gør det til et mål, der kan nås',()=>{
  assert.equal(isLife(G('Lære at kede mig',{life:false})),false);assert.equal(isLife(G('Få ren hud',{life:true})),true);
  assert.equal(isLife(G('Lære at kede mig',{deadline:'2027-06-01'})),false);assert.equal(isLife(G('Lære at kede mig',{felt:2027})),false);assert.equal(isLife(G('Lære at kede mig',{won:today()})),false);
  assert.equal(normGoal(G('x',{life:false})).life,false);assert.ok(!('life' in G('x',{life:'ja'})));
});
test('en livsstil har dage i stedet for procent og trækker ikke det store mål ned',()=>{
  const was=[DB.goals,DB.tasks];
  DB.goals=[normGoal({id:'p',name:'Blive klar til sommer'}),normGoal({id:'l',name:'Lære at kede mig',parent:'p'}),normGoal({id:'m',name:'Få ren hud',parent:'p'})];
  DB.tasks=[normTask({id:'1',title:'Sid stille',kind:'chore',every:1,unit:'d',goals:['l'],log:[today()+'T08:00',addDays(today(),-6),addDays(today(),-7)]}),normTask({id:'2',title:'x',goals:['m'],done:true,doneAt:today()})];
  const s=goalStats(DB.goals[1]);assert.deepEqual([s.life,s.pct],[true,0]);assert.equal(goalStats(DB.goals[0]).pct,100);
  assert.deepEqual(lifeWeek(DB.goals[1]).days,[true,false,false,false,false,false,true]);assert.equal(lifeWeek(DB.goals[0]).days[6],true);
  [DB.goals,DB.tasks]=was;
});
test('Claude kender også forskel, når et mål skrives ind',()=>{
  const {readJudge}=require('../js/vurder.js'),q=(kind,lasting)=>readJudge({items:[{id:'N1',kind,weight:2,goals:[],lasting}]},['N1'],[]).get('N1').lasting;
  assert.equal(q('goal',true),true);assert.equal(q('goal',false),undefined);assert.equal(q('task',true),undefined);
});
test('Claude kan pege på flere, og det overlever en indlæsning',()=>{
  const d={goals:[normGoal({id:'z',name:'Være en god ven'})],tasks:[normTask({id:'t',title:'x'})],wishes:[],settings:{}};
  const {map}=readMap({topics:[],ties:[],life:['G1','T1','G9']},mapInput(d));assert.deepEqual(normMap(map).life,['g:z']);
  const was=DB.settings;DB.settings={...was,map};assert.equal(isLife(d.goals[0]),true);DB.settings=was;assert.equal(isLife(d.goals[0]),false);
});
