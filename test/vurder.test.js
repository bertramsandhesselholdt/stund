'use strict';
const test=require('node:test'),assert=require('node:assert');
const {guessWeight,weightOf,guessKind,readJudge}=require('../js/vurder.js');
const {today,addDays,normTask}=require('../js/core.js');
test('køb, mål eller opgave uden at vælge',()=>{
  for(const [s,k] of [['mælk','wish'],['Mælk, brød og æg','wish'],['nye løbesko','wish'],['Løbesko 900 kr','wish'],['2 liter mælk','wish'],['Køb gave til mor','wish'],['bedre høretelefoner','wish'],['toiletpapir','wish'],
    ['Køb mælk i morgen','task'],['Vask sko','task'],['Ring til mor','task'],['Mus i kælderen','task'],['Hent mælk','task'],['Tandlæge fredag kl 10','task'],['Løb hver mandag','task'],['','task'],
    ['Tabe 5 kg','goal'],['Bedre hud','goal'],['mere styr på økonomien','goal']])assert.equal(guessKind(s),k,s);
  assert.equal(guessKind('mælk',{when:today()}),'task');assert.equal(guessKind('Lære spansk',{goals:['g']}),'task');
});
test('betydning: følgerne tæller, og det valgte vinder',()=>{
  const goals=[{id:'g',deadline:addDays(today(),5)},{id:'h',deadline:''}],w=(title,o={})=>guessWeight({title,goals:[],...o},goals);
  assert.deepEqual([w('Betal regning'),w('Aflever rapport'),w('Ring til mor'),w('Støvsug'),w('Tøm skrald')],[3,3,2,1,1]);
  assert.equal(w('Støvsug',{goals:['h']}),2);assert.equal(w('Øv åbninger',{goals:['g']}),3);
  assert.equal(weightOf({title:'Betal regning',weight:1}),1);assert.equal(weightOf({title:'Støvsug',weight:1,prio:1}),3);
  assert.equal(normTask({title:'x',weight:3}).weight,3);assert.ok(!('weight' in normTask({title:'x',weight:7})));
});
test('svar fra Claude: ukendte ting og ugyldige værdier smides væk',()=>{
  const goals=[{id:'g',name:'Komme i form'}],m=readJudge({items:[{id:'N1',kind:'buy',weight:1,goals:['komme i form','andet']},{id:'N2',kind:'x',weight:2,goals:[]},{id:'N3',kind:'task',weight:9,goals:[]},{id:'N9',kind:'task',weight:2,goals:[]}]},['N1','N2','N3'],goals);
  assert.deepEqual([...m],[['N1',{kind:'wish',weight:1,goals:['g']}]]);
  for(const bad of [null,{},{items:3},{items:[null]}])assert.equal(readJudge(bad,['N1'],goals).size,0);
});
test('varer, resultater og gøremål uden et eneste hjælpeord',()=>{
  const all={wish:'eltandbørste;tandstikker;tandtråd;ny cykelhjelm;airfryer;sorte jeans;kontorstol;kattegrus;eltandbørste og tandstikker;fødselsdagsgave til mor;tun på dåse;hvide sneakers',
    goal:'god mundhygiejne;bedre mundhygiejne;1600 i skak;sund hud;god kondition;mindre skærmtid;spare 5000 kr;tage på i muskelmasse',
    task:'tandlæge;lektier;rengøring;opvask;støvsug;armbøjninger;Emil;vask cykelhjelm;aflever bog;lap cykel;opkald;tandlægetid;book frisør;styrketræning'};
  for(const [k,s] of Object.entries(all))for(const x of s.split(';'))assert.equal(guessKind(x),k,x);
});
