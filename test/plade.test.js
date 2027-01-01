'use strict';
const test=require('node:test'),assert=require('node:assert');
const {parseGoal,normGoal,normTask,today,boardYear,DB,goalStats,sameGoal,onBoard,isLife}=require('../js/core.js');
const {guessKind}=require('../js/vurder.js'),{nest}=require('../js/grene.js'),{ideas}=require('../js/viden.js');
const {localPlan,normPlan,applyChanges}=require('../js/tale.js');
const Y=boardYear();

test('noget, man vil i år, bliver et felt på pladen',()=>{
  assert.deepEqual(parseGoal('Jeg vil tage i biografen alene i år'),{goal:true,name:'Tage i biografen alene',deadline:'',felt:Y});
  assert.equal(parseGoal('Prøve at surfe i '+(Y+1)).felt,Y+1);assert.equal(guessKind('Tage i biografen alene i år'),'goal');
  assert.deepEqual(parseGoal('Blive 1700 i skak i '+Y),{goal:true,name:'Blive 1700 i skak',deadline:Y+'-12-31'}); // et større mål får en deadline
});
test('år gør ikke alt til et felt',()=>{
  assert.equal(parseGoal('Tage i biografen alene').goal,false);assert.equal(guessKind('Køb en cykel i år'),'wish');assert.notEqual(guessKind('Købe en cykel i år'),'goal');
  for(const s of ['Jeg fylder 20 i år','Min bror fylder 20 i år'])assert.notEqual(guessKind(s),'goal',s);
  assert.equal(parseGoal('Læse om krigen i 2020').felt,undefined);
});
test('felt og nået overlever en indlæsning, og ugyldige værdier gør ikke',()=>{
  const g=normGoal(normGoal({id:'a',name:'x',felt:Y,won:today()+'T10:00'}));assert.deepEqual([g.felt,g.won],[Y,today()+'T10:00']);
  const b=normGoal({id:'b',name:'x',felt:'ja',won:'nej'});assert.ok(!('felt' in b)&&!('won' in b));
});
test('et nået mål er 100 %, og det store mål tæller resten med',()=>{
  const was=DB.goals;DB.goals=['p','a','b'].map(id=>normGoal({id,name:id,...(id==='p'?{}:{parent:'p'})}));
  assert.equal(goalStats(DB.goals[0]).counts,false);DB.goals[1].won=today();
  assert.equal(goalStats(DB.goals[1]).pct,100);assert.equal(goalStats(DB.goals[0]).pct,50);assert.equal(sameGoal(DB.goals,'a'),undefined);DB.goals=was;
});
test('det, der er skrevet på pladen, bliver på den, også som undermål',()=>{
  const big=normGoal({id:'k',name:'Have en trænet krop'}),d={goals:[big,normGoal({id:'h',name:'Løbe et halvmarathon',board:true}),normGoal({id:'f',name:'Bænke en masse',felt:Y}),normGoal({id:'x',name:'Tabe 5 kg'})],tasks:[],wishes:[],settings:{}};
  nest(d,['h','f','x']);assert.deepEqual(d.goals.slice(1).map(g=>[g.parent,onBoard(g,d.goals)]),[['k',true],['k',true],['k',false]]);
  const old=o=>normGoal({id:'o',name:'o',parent:'k',...o}).board;assert.deepEqual([old({created:'2027-01-01'}),old({created:'2027-01-01',board:false}),old({created:'2026-12-27'}),old({created:'2027-01-02'})],[true,false,undefined,undefined]);
  const was=[DB.goals,DB.settings];DB.goals=d.goals;DB.settings={map:{life:['g:h','g:x']}};assert.deepEqual([isLife(d.goals[1]),isLife({id:'x',name:'Xyz'})],[false,true]);[DB.goals,DB.settings]=was;
});
test('felter giver ikke forslag om næste skridt',()=>{
  const d={goals:[normGoal({id:'f',name:'Få ren hud',felt:Y,created:'2026-01-01'}),normGoal({id:'s',name:'Se så godt ud som muligt',created:'2026-01-01'})],tasks:[],wishes:[],settings:{}};
  assert.deepEqual(ideas(d,()=>0).map(x=>x.goal),['s']);assert.equal(nest(d,['f','s']),1);assert.ok(onBoard(d.goals[0],d.goals));assert.equal(ideas(d,()=>0).length,0);
});
test('samtalen kan lave felter og krydse dem af',()=>{
  assert.equal(localPlan('Tage i biografen alene i år').goals[0].felt,Y);assert.equal(normPlan({goals:[{name:'Surfe',year:null}]}).goals[0].felt,undefined);
  const d={goals:[normGoal({id:'f',name:'Surfe',felt:Y})],tasks:[normTask({id:'t',title:'x'})],wishes:[]};
  applyChanges(d,[{k:'goals',id:'f',do:'done'}],()=>0);assert.ok(d.goals[0].won);applyChanges(d,[{k:'goals',id:'f',do:'reopen'}],()=>0);assert.ok(!d.goals[0].won);
});
