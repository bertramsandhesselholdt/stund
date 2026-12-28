import test from 'node:test';import assert from 'node:assert';import {createRequire} from 'node:module';
import {handle} from '../supabase/functions/jarvis-onsker/onsker.mjs';
const require=createRequire(import.meta.url),core=require('../js/core.js'),A=require('../js/apps.js');Object.assign(globalThis,core);
const {mergeSettings,pubSettings}=require('../js/sync.js');
const env={url:'https://db.test',key:'sb_secret_x'},LIST='AbCdEf1234567890',reply=(x,status=200)=>new Response(JSON.stringify(x),{status});
const wish=(id,o={})=>({id,title:id,price:50,currency:'DKK',url:'https://butik.dk/'+id,photos:['https://img.gowish.com/a.webp'],deletedAt:null,quantity:1,reservations:[],...o});
function world(wishes,answer){
  const w={asks:[]};
  globalThis.fetch=async(url,o={})=>{
    if(String(url).endsWith('/auth/v1/user'))return o.headers.Authorization==='Bearer mig'?reply({id:'u1'}):reply({},401);
    assert.equal(url,'https://api.gowish.com/graphql');const b=JSON.parse(o.body);w.asks.push({...b,headers:o.headers});
    return answer?reply(answer):reply({data:{wishlist:{title:'jul',wishes:{data:wishes.slice(b.variables.cursor,b.variables.cursor+100),totalCount:wishes.length}}}});
  };return w;
}
const post=(body,who='mig')=>handle(new Request('https://f.test/',{method:'POST',headers:{authorization:'Bearer '+who},body:JSON.stringify(body)}),env);

test('uden login eller med et forkert id spørges Ønskeskyen ikke',async()=>{const w=world([]);assert.equal((await post({list:LIST},'en anden')).status,401);for(const list of ['','../x',{},'a"b c d e f'])assert.equal((await post({list})).status,400);assert.equal(w.asks.length,0)});
test('reserverede ønsker når aldrig ud af serveren, og login sendes ikke videre',async()=>{
  const w=world([wish('fri'),wish('taget',{reservations:[{quantity:1}]}),wish('delvist',{quantity:2,reservations:[{quantity:1}]}),wish('ukendt',{reservations:null})]),t=await (await post({list:LIST})).text();
  assert.deepEqual(JSON.parse(t).wishes.map(x=>x.id),['fri','delvist']);assert(!/reserv/i.test(t));assert(!/reservedBy/.test(w.asks[0].query));assert(!JSON.stringify(w.asks[0].headers).includes('mig'))});
test('skøn over priser: kun gyldige tal, og en rigtig pris vinder',()=>{
  const m=A.readPrices({items:[{id:'N1',price:300},{id:'N1',price:9},{id:'N2',price:-5},{id:'N3',price:0},{id:'X',price:5}]},['N1','N2','N3']);assert.deepEqual([...m],[['N1',300],['N3',0]]);
  assert.equal(core.normWish({title:'a',est:300}).est,300);assert.equal(core.normWish({title:'a',est:0}).est,0);assert.equal(core.normWish({title:'a',est:300,price:200}).est,undefined);assert.equal(core.normWish({title:'a',est:'x'}).est,undefined);
});
test('lange lister hentes i flere omgange, og ønsker renses',async()=>{
  const w=world([...Array.from({length:120},(_,i)=>wish('w'+i)),wish('væk',{deletedAt:'2026-01-01'}),wish('x',{url:'javascript:alert(1)',photos:['https://andet.dk/spor.gif'],price:null})]);
  const r=await (await post({list:LIST})).json();assert.equal(w.asks.length,2);assert.equal(r.wishes.length,121);assert.deepEqual(r.wishes.at(-1),{id:'x',title:'x',price:0,currency:'DKK',url:'',img:''});
});
test('en slettet liste og et ukendt svar er to forskellige fejl',async()=>{world([],{errors:[{extensions:{code:404}}],data:null});assert.equal((await post({list:LIST})).status,404);world([],{data:{}});assert.equal((await post({list:LIST})).status,502)});
test('linket til listen genkendes',()=>{
  for(const u of ['https://onskeskyen.dk/da/wishlists/'+LIST,'onskeskyen.dk/wishlists/'+LIST+'?x=1','https://www.gowish.com/en/wishlists/'+LIST+'/'])assert.equal(A.wishlistId(u),LIST);
  for(const u of ['','https://ond.dk/onskeskyen.dk/wishlists/'+LIST,'https://onskeskyen.dk.ond.com/wishlists/'+LIST,'https://onskeskyen.dk/da'])assert.equal(A.wishlistId(u),'');
});
test('et ønske på købelisten får kun pris i kroner',()=>{assert.equal(A.skyToWish(wish('a')).price,50);assert.equal(A.skyToWish(wish('a',{currency:'EUR'})).price,0);assert.equal(A.skyToWish(wish('a')).id,'sky-a')});
test('ét link lægger apps og liste ind, og kun https',()=>{
  const c=A.readConnect('#tilslut?app='+encodeURIComponent('Garderobe|https://claude.ai/artifact/x')+'&app='+encodeURIComponent('Ond|javascript:alert(1)')+'&onsker='+encodeURIComponent('https://onskeskyen.dk/da/wishlists/'+LIST));
  assert.deepEqual(c.apps.map(a=>[a.name,a.url]),[['Garderobe','https://claude.ai/artifact/x']]);assert.equal(c.sky,LIST);assert.equal(A.readConnect('#kob'),null);
});
test('apps og liste synkroniseres, også når de fjernes',()=>{
  const app=(id)=>({id,name:id,url:'https://x.dk/'+id}),S=o=>pubSettings(core.normSettings(o));
  const base=S({apps:[app('a')],sky:LIST});
  const both=mergeSettings(base,S({apps:[app('a'),app('b')],sky:LIST}),S({apps:[app('a'),app('c')],sky:LIST}));assert.deepEqual(both.apps.map(a=>a.id).sort(),['a','b','c']);
  const gone=mergeSettings(base,S({}),base);assert.equal(gone.apps,undefined);assert.equal(gone.sky,undefined);
  assert.equal(mergeSettings(undefined,S({}),base).sky,LIST);
});
const box=(settings={sky:LIST})=>({goals:[],tasks:[],wishes:[],settings}),ids=d=>d.wishes.map(w=>w.id).join();
test('ønsker lægges ind én gang, og det slettede kommer ikke igen',()=>{
  const d=box(),xs=[wish('a'),wish('b')];assert.equal(A.mergeSky(d,xs).added.length,2);assert.equal(A.mergeSky(d,xs).changed,false);
  d.wishes=d.wishes.filter(w=>w.id!=='sky-a');assert.equal(A.mergeSky(d,xs).added.length,0);assert.equal(ids(d),'sky-b');
});
test('reserverede ønsker ryger af listen og kan komme igen, men købte bliver',()=>{
  const d=box(),xs=[wish('a'),wish('b'),wish('c')];A.mergeSky(d,xs);d.wishes[1].got=true;
  A.mergeSky(d,[wish('c')]);assert.equal(ids(d),'sky-b,sky-c');assert.equal(A.mergeSky(d,xs).added.map(w=>w.id).join(),'sky-a');
  A.mergeSky(d,[]);assert.equal(d.wishes.length,3);
});
test('det, der allerede står på købelisten, bliver ikke dobbelt',()=>{
  const d=box();d.wishes=[core.normWish({id:'egen',title:'Pandebånd',est:100})];const r=A.mergeSky(d,[wish('p',{title:'pandebånd '}),wish('j1',{title:'Jeans'}),wish('j2',{title:'Jeans'})]);
  assert.equal(r.added.length,2);assert.equal(d.wishes[0].price,50);assert.equal(d.wishes[0].est,undefined);assert(d.wishes[0].url);
});
test('hvad der har været lagt ind, følger med til de andre enheder',()=>{
  const S=o=>pubSettings(core.normSettings({sky:LIST,...o})),base=S({skyIn:['sky-a','sky-b']});
  assert.deepEqual(mergeSettings(base,S({skyIn:['sky-a','sky-b','sky-c']}),S({skyIn:['sky-b','sky-d']})).skyIn.sort(),['sky-b','sky-c','sky-d']);
  assert.equal(core.normSettings({skyIn:['sky-a']}).skyIn,undefined);
});
test('de to apps, der er flyttet fra claude.ai, åbner på deres nye adresse',()=>{
  const S=core.normSettings({apps:[{id:'t',name:'Training Log',url:'https://claude.ai/artifact/R3kQUvmwY8xdNt7obu7uSa'},{id:'g',name:'Garderobe',url:'https://claude.ai/artifact/Xp1vkUMf14EDNXtdTebR7P?x=1'},{id:'x',name:'Andet',url:'https://claude.ai/artifact/x'}]});
  assert.deepEqual(S.apps.map(a=>[a.id,a.url]),[['t','https://bertramsandhesselholdt.github.io/stund/traening/'],['g','https://bertramsandhesselholdt.github.io/garderobe-/'],['x','https://claude.ai/artifact/x']]);
});
