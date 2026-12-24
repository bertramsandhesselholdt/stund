'use strict';
const test=require('node:test'),assert=require('node:assert');
const {normPlan,localPlan,applyPlan}=require('../js/tale.js');
const {today,addDays,due}=require('../js/core.js');
const goals=[{id:'g1',name:'Komme i form'}];

test('uden AI: én lang talestrøm bliver til mål, opgaver, gøremål og køb',()=>{
  const p=localPlan('Øh mit mål er at lære spansk og så skal jeg ringe til tandlægen i morgen kl. 10 og jeg skal løbe hver mandag. Køb mælk. Jeg skal aflevere rapport den 20. januar',goals);
  assert.deepEqual(p.goals.map(g=>g.name),['Lære spansk']);
  assert.deepEqual(p.items.map(x=>[x.kind,x.title]),[['once','Ringe til tandlægen'],['chore','Løbe'],['wish','Mælk'],['once','Aflevere rapport']]);
  assert.equal(p.items[0].date,addDays(today(),1));assert.equal(p.items[0].time,'10:00');
  assert.match(p.items[3].date,/-01-20$/);
});
test('svar fra AI: kobler til nye og nuværende mål og smider ugyldige værdier væk',()=>{
  const p=normPlan({goals:[{name:'komme i form',desc:'',deadline:null},{name:'Lære spansk',desc:'',deadline:'2020-01-01'}],items:[
    {type:'chore',title:'løbe',goals:['Komme i form','findes ikke'],date:null,time:'25',minutes:null,every:null,unit:null,fixed:false,price:null},
    {type:'task',title:'Book lærer',goals:['Lære spansk'],date:'i morgen',time:'09:30',minutes:30},{type:'task',title:' '}]},goals);
  assert.deepEqual(p.goals,[{key:'ny:0',name:'Lære spansk',desc:'',deadline:''}]);
  assert.equal(p.items.length,2);
  assert.deepEqual(p.items[0],{kind:'chore',title:'Løbe',goals:['g1'],date:'',time:'',dur:0,every:1,unit:'w',anchor:'done'});
  assert.deepEqual(p.items[1].goals,['ny:0']);assert.equal(p.items[1].date,'');
  for(const bad of [null,{},{goals:'x',items:[null,3]}])assert.deepEqual(normPlan(bad),{goals:[],items:[]});
});
test('planen lægges ind med rigtige id\'er, og et fjernet mål efterlader ingen løs kobling',()=>{
  const db={goals:[...goals],tasks:[],wishes:[]};
  const p=normPlan({goals:[{name:'A'},{name:'B'}],items:[{type:'task',title:'x',goals:['A','B']},{type:'chore',title:'y',goals:['A'],date:addDays(today(),3),every:2,unit:'w',fixed:true},{type:'buy',title:'z',goals:['B'],price:90}]});
  p.goals.splice(1,1);applyPlan(db,p);
  const a=db.goals.find(g=>g.name==='A').id;
  assert.equal(db.goals.length,2);assert.deepEqual(db.tasks.map(t=>t.goals),[[a],[a]]);
  assert.equal(due(db.tasks[1]),addDays(today(),3));assert.deepEqual(db.wishes[0].goals,[]);assert.equal(db.wishes[0].price,90);
});
