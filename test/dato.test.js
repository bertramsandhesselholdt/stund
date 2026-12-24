'use strict';
const test=require('node:test'),assert=require('node:assert');
// Fast dag, så testen ikke afhænger af, hvornår den køres: torsdag den 24. december 2026
const Real=Date;global.Date=class extends Real{constructor(...a){super(...(a.length?a:['2026-12-24T14:00']))}};
const {parseText,parseDay,parseClock}=require('../js/core.js');
const {localPlan,suggestDays,normPlan}=require('../js/tale.js');
test('datoer sagt med almindelige ord',()=>{
  for(const [s,title,date,time=''] of [
    ['ringe til mor i morgen aften','Ringe til mor','2026-12-25'],['aflevere opgave den femte januar','Aflevere opgave','2027-01-05'],
    ['aflevere opgave den femte i første','Aflevere opgave','2027-01-05'],['betale regning den 28.','Betale regning','2026-12-28'],
    ['møde mandag i næste uge','Møde','2026-12-28'],['møde fredag i næste uge kl 9','Møde','2027-01-01','09:00'],
    ['frisør om en uges tid','Frisør','2026-12-31'],['frisør om halvanden uge','Frisør','2027-01-03'],['frisør om fjorten dage','Frisør','2027-01-07'],
    ['rapport inden udgangen af januar','Rapport','2027-01-31'],['rapport i midten af februar','Rapport','2027-02-15'],['rapport i uge 3','Rapport','2027-01-18'],
    ['rapport senest på fredag','Rapport','2026-12-25'],['rydde op mellem jul og nytår','Rydde op','2026-12-27'],['rydde op næste weekend','Rydde op','2027-01-02'],
    ['hente pakke i dag klokken halv fire','Hente pakke','2026-12-24','15:30'],['møde i morgen kvart over to','Møde','2026-12-25','14:15'],
    ['møde klokken otte i aften','Møde','2026-12-24','20:00'],['løbe i morgen kl. 05:30','Løbe','2026-12-25','05:30'],
    // ikke datoer
    ['spise den anden','Spise den anden',''],['planlægge juleaften','Planlægge juleaften',''],['planlægge ugen','Planlægge ugen',''],['se marts måned igennem','Se marts måned igennem',''],['købe 3 store poser','Købe 3 store poser',''],
  ]){const p=parseText(s);assert.deepEqual([p.title,p.date,p.time],[title,date,time],s)}
});
test('datofelt og tidsfelt forstår kort skrift',()=>{
  for(const [s,d] of [['fredag','2026-12-25'],['fre','2026-12-25'],['5/1','2027-01-05'],['5-1-2027','2027-01-05'],['5 1','2027-01-05'],['28','2026-12-28'],['5. januar','2027-01-05'],['i morgen','2026-12-25'],['2027-03-04','2027-03-04'],['om 14 dage','2027-01-07'],['31/2',''],['hest',''],['','']])assert.equal(parseDay(s),d,s);
  for(const [s,t] of [['14','14:00'],['1430','14:30'],['14.30','14:30'],['9:15','09:15'],['halv tre','14:30'],['kl 8','08:00'],['25',''],['x','']])assert.equal(parseClock(s),t,s);
});
test('uden dag foreslås den dag med mindst på, men ikke når det er sagt, at det er lige meget',()=>{
  const p=localPlan('jeg skal træne mandag og onsdag og jeg skal ringe til banken og jeg skal rydde op i kælderen en dag');
  suggestDays(p,d=>d==='2026-12-25'?3:0);
  assert.deepEqual(p.items.map(x=>[x.title,x.date,!!x.guess]),[['Træne','2026-12-28',false],['Træne','2026-12-30',false],['Ringe til banken','2026-12-29',true],['Rydde op i kælderen','',false]]);
  const q=suggestDays(normPlan({goals:[{name:'A',deadline:'2026-12-25'}],items:[{type:'task',title:'x',goals:['A'],day:'suggested'},{type:'task',title:'y',day:'none'}]}),d=>d==='2026-12-25'?9:0);
  assert.deepEqual(q.items.map(x=>x.date),['2026-12-25','']);
});
