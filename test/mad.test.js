'use strict';
const test=require('node:test'),assert=require('node:assert');
const {snapAsk,normSnap,normMeal,proteinOn,serieFor}=require('../js/mad.js');
const mad={slags:'mad',titel:'Kylling og ris',svar:'Kyllingen giver mest.',dele:[{navn:'Kylling',gram:150,protein:41.6},{navn:'Ris',gram:200,protein:5}],lav:60,hoej:40,raad:[],laege:''};
test('proteinen er summen af delene, og spændet går altid uden om den',()=>{
  const r=normSnap(mad);assert.equal(r.protein,47);assert.equal(r.lav,47);assert.equal(r.hoej,47);
  const ok=normSnap({...mad,lav:35,hoej:58});assert.deepEqual([ok.lav,ok.hoej],[35,58]);
});
test('ugyldige svar afvises, og mad uden dele er ikke et måltid',()=>{
  assert.equal(normSnap(null),null);assert.equal(normSnap({slags:'andet',svar:' '}),null);
  assert.equal(normSnap({...mad,dele:[]}).slags,'andet');assert.equal(normSnap({...mad,slags:'x'}).slags,'andet');
  assert.equal(normSnap({...mad,dele:[{navn:'A',gram:-5,protein:'x'}]}).protein,0);
  assert.equal(normMeal({id:'1',date:'x'}),null);
});
test('dagens protein',()=>{
  const f=[['1','2026-12-28',30],['2','2026-12-28',20],['3','2026-12-27',99]].map(([id,date,protein])=>normMeal({id,date,protein,lav:10,hoej:40}));
  assert.deepEqual(proteinOn(f,'2026-12-28'),{n:2,protein:50,lav:20,hoej:80});assert.equal(proteinOn(f,'2026-12-01').n,0);
});
test('hud og krop lægges i den serie, der sidst blev brugt',()=>{
  const s=[{id:'a',name:'Hud'},{id:'b',name:'Ansigt'},{id:'c',name:'Fremgang',slags:'krop'}],p=[{serie:'a',at:'2026-01'},{serie:'b',at:'2026-02'}];
  assert.equal(serieFor('hud',s,p).id,'b');assert.equal(serieFor('krop',s,p).id,'c');assert.equal(serieFor('krop',s.slice(0,2),p),null);
});
test('kun billedet og teksten sendes',()=>{
  const c=snapAsk('AAA','200 g kylling').messages[0].content;assert.equal(c.length,2);assert.equal(c[0].source.data,'AAA');assert.equal(c[1].text,'200 g kylling');
});
