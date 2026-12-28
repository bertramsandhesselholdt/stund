'use strict';
const test=require('node:test'),assert=require('node:assert');
const {parseGoal,parseText,taskToGoal,goalToTask,normTask,normGoal,today,addDays}=require('../js/core.js');
const {localPlan}=require('../js/tale.js');

test('noget, man vil opnå over tid, er et mål',()=>{
  for(const s of ['Tabe 5 kg','Komme i form','kom i bedre form','Blive bedre til skak','Blive 1700 i skak','Jeg vil gerne have bedre hud','Få pænere hud','Få ren hud','Lære spansk','Lær at spille guitar','Løbe et maraton','Løb 5 km under 25 min','Bænke 100 kg','Spare 20.000 kr op','Spar op til en ny computer','Stoppe med at ryge','Sove bedre','Læse 12 bøger','Nå 1700 i skak','Kunne stå på hænder','Holde lejligheden ren','Få kørekort','Mål: gå tur med hunden','Mit mål er at løbe hver mandag','Tage 5 kg på','Blive stærkere'])assert.equal(parseGoal(s).goal,true,s);
});
test('en handling, noget der gentages, og noget der snart skal være klaret, er ikke et mål',()=>{
  for(const s of ['','Ring til tandlægen','Køb mælk','Løbe 5 km','Løb 30 min hver mandag','Træne mere hver dag','Blive klippet','Blive hjemme fredag','Lære gloser','Lære talen udenad i morgen','Få en tid hos lægen','Nå at ringe til mor','Støvsug','Tandlæge fredag kl 10','Aflevere rapport','Bestil tid til hudlægen','Tage billede af min hud','Tabe noget af ved mor','Læse kapitel 3','Holde møde med Anna','Stop abonnementet','Lave lektier','Komme af med sofaen','Skriv en opgave om mål','Målet er'])assert.equal(parseGoal(s).goal,false,s);
});
test('målets navn og deadline',()=>{
  assert.deepEqual(parseGoal('Jeg vil gerne tabe 5 kg inden sommer'),{goal:true,name:'Tabe 5 kg',deadline:parseText('x inden sommer').date});
  assert.equal(parseGoal('Løb 5 km under 25 min').name,'Løb 5 km under 25 min');
  assert.equal(parseGoal('Mit mål er at lære spansk').name,'Lære spansk');
  assert.equal(parseGoal('Nyt mål: komme i form').name,'Komme i form');
  assert.equal(parseText('Løb 30 min i morgen').dur,30);
});
test('samtalen uden AI bruger samme skel',()=>{
  const p=localPlan('Jeg vil gerne have bedre hud. Jeg skal ringe til hudlægen. Køb solcreme');
  assert.deepEqual(p.goals.map(g=>g.name),['Have bedre hud']);assert.deepEqual(p.items.map(x=>x.kind),['once','wish']);
});
test('et forkert gæt kan laves om begge veje, og Jarvis\' egen dag bliver ikke til en deadline',()=>{
  const d=addDays(today(),20),db={goals:[],wishes:[],tasks:[normTask({id:'a',title:'Spansk',date:d,picked:d,note:'n'}),normTask({id:'b',title:'Rapport',date:d})]};
  const g=taskToGoal(db,'a');assert.deepEqual([g.name,g.desc,g.deadline],['Spansk','n','']);
  assert.equal(taskToGoal(db,'b').deadline,d);assert.equal(db.tasks.length,0);
  db.tasks.push(normTask({id:'c',title:'x',goals:[g.id]}));
  const t=goalToTask(db,g.id,d);assert.deepEqual([t.title,t.date,t.picked],['Spansk',d,d]);
  assert.deepEqual(db.tasks[0].goals,[]);assert.equal(db.goals.length,1);assert.equal(goalToTask(db,'nej'),null);
});
