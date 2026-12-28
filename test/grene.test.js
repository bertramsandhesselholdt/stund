'use strict';
const test=require('node:test'),assert=require('node:assert');
const {normSettings,normTask,normGoal}=require('../js/core.js');
const {tellIn,forget}=require('../js/viden.js');
const {guessKind,readJudge}=require('../js/vurder.js');
const {branches,tiesOf,mapInput,mapSig,readMap,mapText,guessTopic,adopt,applyUnder,goalsFor}=require('../js/grene.js');
const {mergeSettings}=require('../js/sync.js');
const db=()=>({goals:[normGoal({id:'g',name:'Tabe 5 kg'})],tasks:[normTask({id:'a',title:'Løbetur',goals:['g']}),normTask({id:'b',title:'Ring til mor'}),normTask({id:'c',title:'Gammel ting',done:true})],wishes:[],
  settings:normSettings({memory:[{id:'m',text:'Jeg træner helst om morgenen',on:'2026-01-01'},{id:'n',text:'Noget helt andet',on:'2026-01-01'}]})});
test('noget, man bare fortæller, er hverken opgave, mål eller køb',()=>{
  for(const s of ['Jeg hader at løbe','Min bror hedder Emil','Allergisk over for nødder','jeg er 19 år','Jeg kan godt lide kaffe','Jeg træner helst kl 7','Jeg må ikke spise gluten','Bor i Aarhus','Mine forældre bor i Odense','Kan ikke lide koriander','Jeg går i gymnasiet','Husk, at jeg helst træner om morgenen','Jeg træner 3 gange om ugen','Emil er min bedste ven','Mor hedder Lise','Mig og Emil spiller skak','Kan lide thaimad','Jeg tager kreatin hver dag','Jeg fylder 19 til maj','Mit navn er Bo'])assert.equal(guessKind(s),'about',s);
  for(const s of ['Jeg skal ringe til mor','Min cykel skal repareres','Jeg har tandlæge fredag kl 10','Ring til mor','Jeg mangler mælk','Er der mælk?','Mine nøgler','Jeg må ikke glemme at ringe til mor','Jeg vil gerne tabe 5 kg','Gå til frisør','Spil skak','Løb hver mandag','mælk','Bedre hud','Jeg har brug for nye sko','Mor har fødselsdag 3. maj','Emil kommer på fredag','Jeg skal læse hver dag','Jeg har møde kl 14'])assert.notEqual(guessKind(s),'about',s);
  assert.notEqual(guessKind('Jeg hader at løbe',{learn:false}),'about');assert.notEqual(guessKind('Jeg hader at løbe',{goals:['g']}),'about');
  assert.equal(tellIn(''),'');
  assert.equal(readJudge({items:[{id:'N1',kind:'about',weight:1,goals:[]}]},['N1'],[]).get('N1').kind,'about');
});
test('uden Claude: faste ord giver grene, og det, der sidder på et mål, bliver der',()=>{
  const b=branches(db()),of=n=>b.topics.find(t=>t.name===n);
  assert.deepEqual(of('Krop og helbred').keys.sort(),['f:m','g:g']);assert.deepEqual(of('Mennesker').keys,['t:b']);assert.equal(b.ties.length,0);assert.equal(guessTopic('Noget helt andet'),'');
});
test('svar fra Claude: ukendte ting, dubletter og løkker smides væk',()=>{
  const d=db(),xs=mapInput(d),m=xs.find(x=>x.key==='f:m').short,n=xs.find(x=>x.key==='f:n').short;assert.ok(!xs.some(x=>x.key==='t:c'));assert.match(mapText(xs),/T1: "Løbetur" \(hører til G1\)/);
  const {map}=readMap({topics:[{name:'Krop',items:['G1',m,'X9']},{name:'Andet',items:[m,n]},{name:'Tom',items:['X']}],ties:[{a:m,b:'G1',why:'du er friskest der.'},{a:'G1',b:m,why:'igen'},{a:m,b:m,why:''},{a:m,b:'Z',why:''},{a:'T1',b:'G1',why:'hører til'}]},xs);
  assert.deepEqual(map.topics,[{name:'Krop',keys:['g:g','f:m']},{name:'Andet',keys:['f:n']}]);assert.equal(map.ties.length,2);assert.equal(map.sig,mapSig(xs));
  d.settings=normSettings({...d.settings,map});
  assert.equal(branches(d).ties.length,1); // opgaven sidder allerede på målet
  assert.deepEqual(tiesOf(d,'g:g').map(t=>[t.thing.key,t.why]),[['f:m','du er friskest der']]);
  forget(d,['m']);assert.equal(d.settings.map.ties.some(t=>t.a==='f:m'||t.b==='f:m'),false);assert.equal(tiesOf(d,'g:g').length,0);
  d.goals=[];assert.equal(branches(d).ties.length,0);
  for(const bad of [null,{},{topics:3,ties:[null]}])assert.equal(readMap(bad,xs).map.topics.length,0);
});
test('kortet følger med mellem enheder, og det nyeste gælder',()=>{
  const k=(at,name)=>({at,sig:'x',topics:[{name,keys:['g:g']}],ties:[]}),s=map=>normSettings({name:'B',map});
  assert.equal(mergeSettings({name:'B'},s(k('2026-01-01','Ny')),s(k('2026-01-02','Nyest'))).map.topics[0].name,'Nyest');
  assert.equal(mergeSettings({name:'B'},s(k('2026-01-03','Ny')),s(k('2026-01-02','Gammel'))).map.topics[0].name,'Ny');
  assert.equal(mergeSettings({name:'B'},s(k('2026-01-03','Ny')),s()).map.topics[0].name,'Ny');assert.ok(!('map' in mergeSettings({name:'B'},s(),s())));
});
test('nye mål samler det op, der ligger der i forvejen',()=>{
  const {normWish}=require('../js/core.js'),w=(id,title,o={})=>normWish({id,title,...o});
  const d={goals:[normGoal({id:'m',name:'God mundhygiejne'}),normGoal({id:'k',name:'1600 i skak'})],tasks:[normTask({id:'a',title:'Børst tænder hver aften'}),normTask({id:'b',title:'Ring til mor'})],
    wishes:[w('c','Eltandbørste'),w('d','Tandstikker'),w('e','Skakbræt'),w('f','Tandtråd',{loose:true}),w('g','Tandpasta',{got:true})],settings:{name:''}};
  assert.equal(adopt(d,['m']),3);assert.deepEqual(d.wishes.map(x=>x.goals.join()),['m','m','','','']);assert.deepEqual(d.tasks.map(x=>x.goals.join()),['m','']);
  assert.deepEqual(goalsFor(d,'Mundskyl'),['m']);assert.deepEqual(goalsFor(d,'Mælk'),[]);
  const xs=mapInput(d),s=k=>xs.find(x=>x.key===k).short,{under}=readMap({topics:[],ties:[],under:[{item:s('w:e'),goal:s('g:k')},{item:s('w:f'),goal:s('g:m')},{item:s('t:a'),goal:s('g:k')},{item:'Z',goal:s('g:k')},{item:s('g:k'),goal:s('g:m')}]},xs);
  assert.equal(under.length,4);assert.deepEqual(applyUnder(d,under.slice(0,3)),['w:e']); // ikke det, man selv har taget af, og ikke det, der har et mål
  assert.deepEqual(applyUnder(d,[{key:'t:a',goal:'k'}],['k']),['t:a']);assert.ok(!('loose' in normWish({title:'x',loose:true,goals:['m']})));
});
test('mål ligger under større mål, og ting følger med ned på delmålet',()=>{
  const {normWish,parentOf,goalTree}=require('../js/core.js'),{nest}=require('../js/grene.js');
  const G=(...ns)=>ns.map((name,i)=>normGoal({id:'g'+i,name})),up=(d,n)=>{const p=parentOf(d.goals.find(g=>g.name===n),d.goals);return p&&p.name};
  const look='Se så godt ud som muligt',d={goals:G('Få ren hud','Tabe 5 kg','1600 i skak',look,'God mundhygiejne'),tasks:[normTask({id:'t',title:'Klippes hos frisør'})],wishes:[normWish({id:'w',title:'Ansigtscreme'})],settings:{name:''}};
  adopt(d,d.goals.map(g=>g.id));
  for(const n of ['Få ren hud','Tabe 5 kg','God mundhygiejne'])assert.equal(up(d,n),look,n);
  assert.equal(up(d,'1600 i skak'),null);assert.equal(up(d,look),null);assert.deepEqual(d.wishes[0].goals,['g0']);assert.deepEqual(d.tasks[0].goals,['g3']);
  d.goals.push(normGoal({id:'f',name:'Komme i form'}));nest(d,['f']);assert.equal(up(d,'Komme i form'),look);assert.equal(up(d,'Tabe 5 kg'),'Komme i form'); // et nyt mål midt imellem
  assert.deepEqual(goalTree(d.goals).map(g=>g.name).slice(0,2),['1600 i skak',look]);
  const e={goals:[normGoal({id:'a',name:'Få ren hud',top:true}),normGoal({id:'b',name:look})],tasks:[],wishes:[]};assert.equal(nest(e,['a','b']),0); // man har selv taget det ud
  assert.deepEqual(applyUnder(e,[{key:'g:a',goal:'b'}]),[]);delete e.goals[0].top;assert.deepEqual(applyUnder(e,[{key:'g:a',goal:'b'}]),['g:a']);assert.deepEqual(applyUnder(e,[{key:'g:b',goal:'a'}]),[]);
  const ring=[normGoal({id:'a',name:'A',parent:'b'}),normGoal({id:'b',name:'B',parent:'a'})];assert.deepEqual(ring.map(g=>(parentOf(g,ring)||{}).name),[undefined,'A']);assert.equal(goalTree(ring).length,2);
});
test('alle opgaver og køb har en plads, og småting er bitte små',()=>{
  const {isTiny}=require('../js/grene.js'),{normWish}=require('../js/core.js');
  const d={goals:[],tasks:[normTask({id:'a',title:'Julegave bytning'}),normTask({id:'b',title:'Xyzzy'}),normTask({id:'c',title:'Afleveringsfrist'})],wishes:[normWish({id:'w',title:'Dims'})],settings:normSettings({map:{at:'2026-01-01',topics:[],tiny:['t:b','t:c']}})};
  assert.equal(branches(d).topics.flatMap(t=>t.keys).length,4);assert.ok(branches(d).topics.find(t=>t.name==='Andet').keys.includes('t:b'));
  assert.ok(isTiny(d,'t:a',d.tasks[0]));assert.ok(isTiny(d,'t:b',d.tasks[1]));assert.ok(!isTiny(d,'t:c',{...d.tasks[2],weight:3}));
});
test('et mål tæller sine delmål med',()=>{
  const {DB,goalStats}=require('../js/core.js'),was=[DB.goals,DB.tasks];
  DB.goals=[normGoal({id:'p',name:'P'}),normGoal({id:'c',name:'C',parent:'p'}),normGoal({id:'e',name:'E',parent:'p'})];DB.tasks=[normTask({title:'x',goals:['c'],done:true})];
  assert.equal(goalStats(DB.goals[0]).pct,100);[DB.goals,DB.tasks]=was;
});
