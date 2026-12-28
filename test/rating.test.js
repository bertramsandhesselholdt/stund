'use strict';
const test=require('node:test'),assert=require('node:assert');
// Fast dag: lørdag den 26. december 2026
const Real=Date;global.Date=class extends Real{constructor(...a){super(...(a.length?a:['2026-12-26T10:00']))}};
global.CHESS_USER='mig';
const {Rate,ratingGoal,ratingPct,ratingOn,ratingSince,readRating,readGames,weekNeed,signed}=require('../js/rating.js');
const {normGoal,normTask,goalStats,DB}=require('../js/core.js');Object.assign(globalThis,{Rate,ratingGoal,ratingPct});
const at=s=>Math.floor(+new Real(s)/1000);

test('et skakmål kendes på navnet, og 0 % er 200 under målet',()=>{
  assert.deepEqual(ratingGoal({name:'Blive 1600 i skak'}),{from:1400,to:1600});
  assert.equal(ratingGoal({name:'Blive bedre til skak'}),null);assert.equal(ratingGoal({name:'Spare 1600 kr'}),null);assert.equal(ratingGoal({name:'Skak hver dag i 30 dage'}),null);
  assert.equal(ratingGoal({name:'Blive 1600 i skak',rating:false}),null);
  assert.deepEqual(ratingGoal({name:'Skak',rating:{from:1300,to:1500}}),{from:1300,to:1500})});
test('1400 er 0 %, 1600 er 100 %, og 100 % kommer først, når målet er nået',()=>{
  const r={from:1400,to:1600};
  assert.deepEqual([1350,1400,1453,1500,1599,1600,1700,null].map(n=>ratingPct(r,n)),[0,0,26,50,99,100,100,0])});
test('valget på målet overlever en indlæsning, og sludder smides væk',()=>{
  assert.deepEqual(normGoal({name:'a',rating:{from:1400,to:1600,x:1}}).rating,{from:1400,to:1600});assert.equal(normGoal({name:'a',rating:false}).rating,false);
  for(const rating of [{from:1600,to:1400},{from:'1',to:2},7,null,undefined])assert(!('rating' in normGoal({name:'a',rating})))});
test('opgaver på et skakmål flytter ikke fremdriften',()=>{
  const g=normGoal({id:'g',name:'Blive 1600 i skak'});DB.tasks=[normTask({title:'x',goals:['g'],done:true})];Rate.now=1500;
  assert.equal(goalStats(g).pct,50)});
test('en dag uden partier har ratingen fra dagen før',()=>{
  const d={'2026-12-19':1386,'2026-12-23':1429,'2026-12-26':1453};
  assert.equal(ratingOn(d,'2026-12-25'),1429);assert.equal(ratingOn(d,'2026-12-01'),null);
  assert.equal(ratingSince(d,1453,0),24);assert.equal(ratingSince(d,1453,7),67);assert.equal(ratingSince(d,1453,30),null)});
test('kun dagens sidste ratede rapidparti tæller',()=>{
  const g=(end,rating,o={})=>({rated:true,rules:'chess',time_class:'rapid',end_time:at(end),white:{username:'Mig',rating},black:{username:'x',rating:9},...o});
  assert.deepEqual(readGames({games:[g('2026-12-02T20:00',1404),g('2026-12-02T10:00',1390),g('2026-12-03T10:00',900,{time_class:'blitz'}),g('2026-12-04T10:00',1,{rated:false})]},'mig'),{'2026-12-02':1404});
  assert.deepEqual(readRating({chess_rapid:{last:{rating:1453,date:at('2026-12-26T09:00')}}}),{now:1453,day:'2026-12-26'});assert.throws(()=>readRating({}))});
test('hvor meget der skal til om ugen',()=>{
  const r={from:1400,to:1600};assert.equal(weekNeed(r,1453,96),11);assert.equal(weekNeed(r,1600,96),0);assert.equal(weekNeed(r,1453,-1),0);assert.equal(weekNeed(r,1590,2),10);
  assert.deepEqual([5,-3,0].map(signed),['+5','−3','±0'])});
