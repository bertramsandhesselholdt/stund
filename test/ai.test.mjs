import test from 'node:test';import assert from 'node:assert';
import {handle,lock,unlock} from '../supabase/functions/jarvis-ai/ai.mjs';
const env={url:'https://db.test',key:'sb_secret_x'},K='sk-ant-api03-'+'a'.repeat(40),reply=(x,status=200)=>new Response(JSON.stringify(x),{status});
function world({row=null,good=K}={}){
  const w={row,asks:[]};
  globalThis.fetch=async(url,o={})=>{
    url=String(url);
    if(url.endsWith('/auth/v1/user'))return o.headers.Authorization==='Bearer mig'?reply({id:'u1'}):reply({},401);
    if(url.includes('/rest/v1/jarvis_ai')){if(o.method==='POST'){if(!w.row||!/ignore/.test(o.headers.Prefer))w.row=JSON.parse(o.body)}else if(o.method==='DELETE')w.row=null;else return reply(w.row?[w.row]:[]);return new Response(null,{status:204})}
    if(o.headers['x-api-key']!==good)return reply({error:{message:'nej'}},401);
    if(url.endsWith('/models?limit=1'))return reply({data:[]});
    if(url.endsWith('/messages')){w.asks.push(JSON.parse(o.body));return reply({stop_reason:'end_turn',content:[]})}
    throw new Error('ukendt '+url);
  };
  return w;
}
const post=(body,who='mig')=>handle(new Request('https://f.test/',{method:'POST',headers:{authorization:'Bearer '+who},body:JSON.stringify(body)}),env);
const ask={do:'ask',body:{model:'claude-haiku-5-5',max_tokens:100,messages:[]}};
test('uden login sker der intet',async()=>{const w=world();for(const b of [{do:'key',key:K},{do:'status'},ask])assert.equal((await post(b,'en anden')).status,401);assert.equal(w.row,null);assert.equal(w.asks.length,0)});
test('nøglen gemmes krypteret, bruges og kommer aldrig tilbage',async()=>{
  const w=world(),r=await post({do:'key',key:K});assert.deepEqual(await r.json(),{on:true,tail:'aaaa'});assert(!JSON.stringify(w.row).includes(K));assert.equal(await unlock(w.row.token,env.key,'u1'),K);
  assert(!(await (await post({do:'status'})).text()).includes(K));assert.equal((await post(ask)).status,200);assert.equal(w.asks.length,1);
  await post({do:'drop'});assert.equal(w.row,null);assert.equal((await post(ask)).status,409);
});
test('en forkert nøgle gemmes ikke og fjerner ikke den gode',async()=>{
  const w=world({row:{user_id:'u1',tail:'aaaa',token:await lock(K,env.key,'u1')}});
  for(const key of ['hej','sk-ant-admin01-'+'a'.repeat(40),K+'b'])assert.equal((await post({do:'key',key})).status,422);assert.equal(w.row.tail,'aaaa');
});
test('den første enhed vinder, når nøglen flytter selv',async()=>{const w=world({row:{user_id:'u1',tail:'zzzz',token:'x'}});await post({do:'key',key:K,first:true});assert.equal(w.row.tail,'zzzz')});
test('afviser Anthropic nøglen senere, ligner det ikke et manglende login',async()=>{world({good:'en anden',row:{user_id:'u1',tail:'aaaa',token:await lock(K,env.key,'u1')}});assert.equal((await post(ask)).status,424)});
test('kun Haiku og kun små svar',async()=>{const w=world({row:{user_id:'u1',tail:'aaaa',token:await lock(K,env.key,'u1')}});for(const o of [{model:'claude-opus-5-6'},{max_tokens:1e6},{max_tokens:undefined},{stream:true}])assert.equal((await post({do:'ask',body:{...ask.body,...o}})).status,400);assert.equal(w.asks.length,0)});
