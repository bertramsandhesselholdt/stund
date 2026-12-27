import test from 'node:test';import assert from 'node:assert';import {createRequire} from 'node:module';
import {handle,lock,unlock,sign,unsign,readMail,plain,SCOPE} from '../supabase/functions/jarvis-gmail/gmail.mjs';
const need=createRequire(import.meta.url),{readGmail,mailFrom,mailLink,mailOpen,mailTask}=need('../js/gmail.js'),{today,addDays}=need('../js/core.js');
const env={url:'https://db.test',key:'sb_secret_x',id:'klient',secret:'hemmelig',app:'https://app.test/'},b=s=>Buffer.from(s).toString('base64url');
const reply=(x,status=200)=>new Response(JSON.stringify(x),{status});
function world({row=null,scope=SCOPE,refresh=()=>reply({access_token:'A'}),mail=()=>null}={}){ // efterligner Supabase og Google
  const w={row,calls:[]};
  globalThis.fetch=async(url,o={})=>{
    url=String(url);w.calls.push([o.method||'GET',url]);
    if(url.endsWith('/auth/v1/user'))return o.headers.Authorization==='Bearer mig'?reply({id:'u1'}):reply({},401);
    if(url.includes('/rest/v1/jarvis_gmail')){if(o.method==='POST')w.row=JSON.parse(o.body);else if(o.method==='DELETE')w.row=null;else return reply(w.row?[w.row]:[]);return new Response(null,{status:204})}
    if(url==='https://oauth2.googleapis.com/token')return o.body.get('grant_type')==='refresh_token'?refresh(o.body):reply({access_token:'A',refresh_token:'R',scope:'openid '+scope});
    if(url==='https://oauth2.googleapis.com/revoke'){w.revoked=o.body.get('token');return reply({})}
    if(url.endsWith('/profile'))return reply({emailAddress:'mig@test.dk'});
    if(url.includes('/messages?'))return reply({messages:[{id:'a1'},{id:'a2'},{id:'a3'}]});
    if(url.includes('/messages/'))return mail(url)||reply({id:url.match(/messages\/(\w+)/)[1],threadId:'f0',internalDate:'1798300000000',payload:{mimeType:'text/plain',headers:[{name:'Subject',value:'Hej'}],body:{data:b('Tekst')}}});
    throw new Error('ukendt '+url);
  };
  return w;
}
const post=(body,who='mig')=>handle(new Request('https://f.test/',{method:'POST',headers:{authorization:'Bearer '+who},body:JSON.stringify(body)}),env);
const get=q=>handle(new Request('https://f.test/?'+new URLSearchParams(q)),env).then(r=>r.headers.get('location'));

test('kryptering og underskrift: bundet til bruger, nøgle og tid',async()=>{
  const x=await lock('R','s','u1');assert.ok(!x.includes('R.'));assert.equal(await unlock(x,'s','u1'),'R');await assert.rejects(unlock(x,'s','u2'));await assert.rejects(unlock(x,'t','u1'));
  const s=await sign('u1','s',1000);assert.equal(await unsign(s,'s',2000),'u1');assert.equal(await unsign(s,'s',1000+11*60000),'');assert.equal(await unsign(s,'t',2000),'');
  const forged=b(JSON.stringify({user:'u2',until:9e15}))+'.'+s.split('.')[1];assert.equal(await unsign(forged,'s',2000),'');assert.equal(await unsign(null,'s'),'');
});
test('forbind: beder kun om at læse, og adgangen gemmes krypteret',async()=>{
  const w=world(),{url}=await (await post({do:'start'})).json(),q=new URL(url).searchParams;
  assert.equal(q.get('scope'),'https://www.googleapis.com/auth/gmail.readonly');assert.equal(q.get('redirect_uri'),'https://db.test/functions/v1/jarvis-gmail');
  assert.equal(await get({state:q.get('state'),code:'k'}),'https://app.test/?gmail=ok');
  assert.equal(w.row.user_id,'u1');assert.equal(w.row.email,'mig@test.dk');assert.notEqual(w.row.token,'R');assert.equal(await unlock(w.row.token,env.secret,'u1'),'R');
  assert.deepEqual(await (await post({do:'status'})).json(),{ready:true,email:'mig@test.dk',on:true});
  assert.deepEqual(await (await post({do:'stop'})).json(),{on:false,revoked:true});assert.equal(w.revoked,'R');assert.equal(w.row,null);
});
test('forbind: nej, forkert state og manglende flueben gemmer intet',async()=>{
  let w=world();const state=await sign('u1',env.secret);
  assert.equal(await get({state:'x.y',code:'k'}),'https://app.test/?gmail=fejl');assert.equal(await get({state,error:'access_denied'}),'https://app.test/?gmail=nej');assert.equal(w.row,null);
  w=world({scope:'email'});assert.equal(await get({state,code:'k'}),'https://app.test/?gmail=nej');assert.equal(w.row,null);
});
test('mails: kræver login, springer kendte over og tåler én, der driller',async()=>{
  const row={token:await lock('R',env.secret,'u1'),email:'mig@test.dk'};let w=world({row,mail:u=>u.includes('a3')?reply({},500):null});
  assert.equal((await post({do:'mails'},'en anden')).status,401);assert.ok(!w.calls.some(c=>c[1].includes('google')));
  const {mails}=await (await post({do:'mails',skip:['a1']})).json();assert.deepEqual(mails.map(m=>[m.id,m.subject,m.text]),[['a2','Hej','Tekst']]);
});
test('mails: kun en lukket adgang fjerner forbindelsen',async()=>{
  const row={token:await lock('R',env.secret,'u1')};
  let w=world({row,refresh:()=>reply({error:'invalid_grant'},400)}),r=await post({do:'mails'});assert.equal(r.status,409);assert.equal((await r.json()).message,'off');assert.equal(w.row,null);
  w=world({row,refresh:()=>reply({error:'server_error'},500)});r=await post({do:'mails'});assert.equal(r.status,500);assert.ok(w.row);
});
test('en mail bliver til tekst',()=>{
  const m=readMail({id:'1',threadId:'2',internalDate:'0',payload:{mimeType:'multipart/alternative',headers:[{name:'From',value:'A <a@b.dk>'}],parts:[{mimeType:'text/html',headers:[{name:'Content-Type',value:'text/html; charset=iso-8859-1'}],body:{data:Buffer.from('<style>x{}</style><p>Hej p\xe5 dig</p>&aelig;&#39;','latin1').toString('base64url')}}]}});
  assert.equal(m.text,"Hej på dig\næ'");assert.equal(plain('<script>ond()</script>ok').trim(),'ok');
  assert.equal(readMail({id:'1',snippet:'kort &amp; godt'}).text,'kort & godt');
});
test('svar fra Claude: kun kendte mails, gyldige dage og ét forslag pr. mail',()=>{
  const T=today(),mails=['a','b','c','d','e'].map(id=>({id,thread:'1f',from:'"Smil" <x@smil.dk>',subject:'Tid',at:T+'T08:00:00Z'})),it=(id,o={})=>({id,kind:'task',title:'Betal',date:'',time:'',...o});
  const xs=readGmail({items:[it('a',{date:addDays(T,2),time:'10:00',kind:'event'}),it('a'),it('b',{date:'snart',time:'10:00'}),it('c',{date:addDays(T,-1)}),it('d',{kind:'event'}),it('e',{title:' '}),it('z')]},mails);
  assert.deepEqual(xs.map(x=>[x.id,x.kind,x.date,x.time]),[['a','event',addDays(T,2),'10:00'],['b','task','','']]);
  const t=mailTask(xs[0]);assert.equal(t.id,'mail-a');assert.equal(t.fixed,true);assert.equal(t.note,'Fra mail: Smil · Tid\nhttps://mail.google.com/mail/#all/1f');
  const db={tasks:[],settings:{}};assert.equal(mailOpen(xs,db).length,2);
  assert.deepEqual(mailOpen(xs,{tasks:[t],settings:{quiet:{'mail:b':T}}}),[]);
  assert.equal(mailFrom('a@b.dk'),'a@b.dk');assert.equal(mailLink('"><x'),'');
});
