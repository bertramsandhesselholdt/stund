'use strict';
const test=require('node:test'),assert=require('node:assert');
const {normSettings,normTask,normGoal,normWish}=require('../js/core.js'),{judgePrompt}=require('../js/vurder.js'),{goalsFor,applyUnder,adopt,branches,mapPrompt,mapText,mapInput,mapSig,guessTopic}=require('../js/grene.js');
const w=(id,title,o={})=>normWish({id,title,...o}),names=['Se så godt ud jeg kan fysisk','Have en trænet krop','Få ren hud','God mundhygiejne','Have en krop som ikke sætter grænser for noget'];
const make=(titles,extra=[])=>{const goals=[...names,...extra].map((name,i)=>normGoal({id:'g'+i,name}));goals.slice(1,5).forEach(g=>g.parent='g0');return {goals,tasks:[],wishes:titles.map((t,i)=>w('w'+i,t)),settings:normSettings({})}};
const CLOTHES=['Uldhue på vinted','Landsholdstrøje','Købe t shirts','Custom t shirt','Ny parfume','Pandebånd','Crew Neck Button Down Jacket Dark Navy','Skjorte til fest','Sorte jeans','Hvide sneakers','Returnér ternet zip up til Vinted','Tag billeder af alt mit tøj'];
test('tøj og parfume ryger ikke ind under mål om krop og udseende',()=>{
  const db=make(CLOTHES);for(const t of CLOTHES)assert.deepEqual(goalsFor(db,t),[],t);
  assert.equal(adopt(db,db.goals.map(g=>g.id)),0);
  assert.deepEqual(applyUnder(db,db.wishes.flatMap(x=>db.goals.map(g=>({key:'w:'+x.id,goal:g.id})))),[]); // heller ikke når Claude siger det
  assert.deepEqual(db.wishes.map(x=>x.goals.length),CLOTHES.map(()=>0));
});
test('det, der hører til kroppen, bliver stadig koblet',()=>{
  const db=make([]),to=t=>goalsFor(db,t).map(id=>names[+id.slice(1)]);
  assert.deepEqual(to('Eltandbørste'),['God mundhygiejne']);assert.deepEqual(to('Ansigtscreme'),['Få ren hud']);
  for(const t of ['Barbere mig','Bestille frisør','Ny shampoo'])assert.deepEqual(to(t),['Se så godt ud jeg kan fysisk'],t);
  assert.deepEqual(applyUnder(make(['Løbesko','Træningstøj']),[{key:'w:w0',goal:'g1'},{key:'w:w1',goal:'g1'}]),['w:w0','w:w1']);
});
test('tøj hører til et mål om tøj eller stil',()=>{
  const db=make(['Sorte jeans'],['Få en bedre stil']);assert.deepEqual(goalsFor(db,'Sorte jeans'),['g5']);assert.deepEqual(applyUnder(db,[{key:'w:w0',goal:'g5'}]),['w:w0']);
});
test('småord som "ikke" i et måls navn kobler ikke noget',()=>{const db=make([]);for(const t of ['Glem ikke at ringe','Sætte lampe op'])assert.deepEqual(goalsFor(db,t),[],t)});
test('tøj får sin egen gren, og Claude får at vide, hvad der er taget af et mål',()=>{
  const db=make(['Landsholdstrøje']);db.wishes[0].loose=true;
  assert.equal(guessTopic('Landsholdstrøje'),'Tøj');assert.deepEqual(branches(db).topics.find(t=>t.name==='Tøj').keys,['w:w0']);
  assert.match(mapText(mapInput(db)),/Landsholdstrøje" \(taget af et mål\)/);
  for(const p of [mapPrompt([]),judgePrompt([],[])]){assert.match(p,/kommet tættere på\?/);assert.doesNotMatch(p,/undefined|\$\{/)}
});
