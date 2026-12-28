'use strict';
const test=require('node:test'),assert=require('node:assert');
const {snapAsk,normSnap,normMeal,normNote,photoThings,proteinOn,serieFor}=require('../js/mad.js');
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
test('mål og grene sendes kun, når de er der, og svaret bliver til rigtige mål',()=>{
  const c=snapAsk('AAA','',['Bedre hud'],['Helbred']).messages[0].content;assert.equal(c.length,3);assert.match(c[2].text,/1\. "Bedre hud".*"Helbred"/);
  assert.deepEqual(normSnap({...mad,maal:[2,2,9,0,'x']},['a','b']).goals,['b']);assert.deepEqual(normSnap(mad).goals,[]);
});
const {today,addDays,normGoal,normSettings}=require('../js/core.js');
const base=(goals=[])=>({goals:goals.map(([id,name])=>normGoal({id,name})),tasks:[],wishes:[],settings:normSettings({})});
const pics=()=>({series:[{id:'s1',name:'Hud',goal:'',slags:'hud'},{id:'s2',name:'Tom',goal:''}],shots:[{id:'p1',serie:'s1',date:today()}],
  food:[normMeal({id:'m1',date:today(),protein:40,titel:'Kylling'}),normMeal({id:'m2',date:addDays(today(),-20),protein:30,titel:'Æg'})],
  notes:[normNote({id:'n1',date:today(),titel:'Monstera',gren:'Hjem',svar:[{resume:'Mangler lys'}]})]});
const by=(ph,db)=>Object.fromEntries(photoThings(ph,db).map(t=>[t.key,t]));
test('uden mål sidder billederne på grene, og kun ugens måltider er med',()=>{
  const t=by(pics(),base());assert.deepEqual(Object.keys(t),['p:s1','p:mad','p:m1','p:n1']);
  assert.equal(t['p:s1'].topic,'Krop og helbred');assert.equal(t['p:mad'].topic,'Krop og helbred');assert.equal(t['p:m1'].parent,'p:mad');assert.equal(t['p:n1'].topic,'Hjem');
});
test('et nyt mål samler de billeder op, der hører til det',()=>{
  const t=by(pics(),base([['h','Bedre hud'],['f','Komme i form']]));
  assert.deepEqual(t['p:s1'].goals,['h']);assert.deepEqual(t['p:mad'].goals,['f']);assert.deepEqual(t['p:n1'].goals,[]);
});
test('et valgt mål går forud for navnet, og et slettet mål tæller ikke',()=>{
  const ph=pics();ph.series[0].goal='f';ph.notes[0].goals=['væk'];const t=by(ph,base([['h','Bedre hud'],['f','Komme i form']]));
  assert.deepEqual(t['p:s1'].goals,['f']);assert.deepEqual(t['p:n1'].goals,[]);
});
