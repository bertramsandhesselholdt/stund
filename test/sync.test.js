const {test}=require('node:test'),assert=require('node:assert');
const core=require('../js/core.js');Object.assign(globalThis,{normGoal:core.normGoal,normTask:core.normTask,normWish:core.normWish});
const {merge3,applyRows,dirtyRows}=require('../js/sync.js');
const clone=x=>JSON.parse(JSON.stringify(x));
const T=(id,o={})=>core.normTask({id,title:id,created:'2026-01-01',...o});
const db=(...t)=>({goals:[],tasks:t,wishes:[],settings:{name:''}});
const row=(t,deleted=false)=>({kind:'tasks',id:t.id,data:t,deleted});
const baseOf=(...t)=>Object.fromEntries(t.map(x=>['tasks/'+x.id,clone(x)]));

test('forskellige felter rettet to steder beholdes begge',()=>{
  const b=T('a'),m={...b,title:'Ny'},t={...b,time:'10:00'};
  const r=merge3(b,m,t);assert.equal(r.title,'Ny');assert.equal(r.time,'10:00')});
test('log samles, og fortrudte gange forsvinder',()=>{
  const r=merge3({log:['2026-01-01','2026-01-02']},{log:['2026-01-01','2026-01-03']},{log:['2026-01-01','2026-01-02','2026-01-04']});
  assert.deepEqual(r.log,['2026-01-01','2026-01-03','2026-01-04'])});
test('slettet i skyen fjernes her, men ikke hvis den er rettet her',()=>{
  const a=T('a'),b=T('b'),d=db(clone(a),{...clone(b),title:'Rettet'}),base=baseOf(a,b);
  applyRows(d,base,[row(a,true),row(b,true)]);
  assert.deepEqual(d.tasks.map(t=>t.title),['Rettet']);assert.deepEqual(dirtyRows(d,base).map(x=>x.key),['tasks/b'])});
test('slettet her sendes op og kommer ikke tilbage',()=>{
  const a=T('a'),d=db(),base=baseOf(a);applyRows(d,base,[row(a)]);
  assert.equal(d.tasks.length,0);assert.equal(dirtyRows(d,base)[0].deleted,true)});
test('slettet her, men rettet andetsteds, kommer tilbage',()=>{
  const a=T('a'),d=db(),base=baseOf(a);applyRows(d,base,[row({...a,title:'Rettet'})]);
  assert.equal(d.tasks[0].title,'Rettet');assert.equal(dirtyRows(d,base).length,0)});
test('anden rækkefølge af nøgler er ikke en ændring, og objektet er det samme',()=>{
  const a=T('a'),d=db(clone(a)),ref=d.tasks[0],base=baseOf(a);
  assert.equal(applyRows(d,base,[row(Object.fromEntries(Object.entries(a).reverse()))]),0);
  applyRows(d,base,[row({...a,title:'X'})]);assert.equal(ref.title,'X');assert.equal(d.tasks[0],ref)});
