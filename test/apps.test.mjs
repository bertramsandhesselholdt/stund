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
  assert.equal(A.skyToWish(wish('a',{price:0}),250).est,250);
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
