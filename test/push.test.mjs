import test from 'node:test';import assert from 'node:assert';import {createRequire} from 'node:module';
import {messages,localNow,due,prune} from '../supabase/functions/jarvis-push/plan.mjs';
const core=createRequire(import.meta.url)('../js/core.js'),T='2026-12-25',at=(h,m=0)=>({day:T,min:h*60+m});
const t=(id,o)=>core.normTask({id,title:id,created:'2026-12-01',...o});
const items={goals:[{name:'Spansk',deadline:'2027-01-01'}],tasks:[t('Bank',{date:T}),t('Møde',{date:T,time:'14:00'}),t('Klaret',{date:T,done:true,doneAt:T+'T07:00'}),t('Glemt',{date:'2026-12-24'}),t('Støvsug',{kind:'chore',every:1,unit:'w',start:'2026-12-20'}),t('Løb',{kind:'chore',every:1,unit:'d',start:T,log:[T+'T06:00']})]};
test('morgen: dagens ting, det bagud, det ikke nåede og deadline, én gang',()=>{
  const [m,...r]=messages(items,{},at(8,3));assert.equal(r.length,0);
  assert.equal(m.title,'Godmorgen. 3 ting i dag');assert.equal(m.body,'Møde kl. 14:00, Bank, Støvsug. I går nåede du ikke Glemt. Om en uge er der deadline på “Spansk”.');assert.equal(m.badge,3);
  assert.deepEqual(messages(items,{},at(8,8),{[m.key]:T}),[]);assert.deepEqual(messages(items,{},at(7,59)),[]);assert.deepEqual(messages(items,{},at(10,1)),[]);
  assert.deepEqual(messages(items,{morning:''},at(8,3)),[]);assert.deepEqual(messages({},{},at(8,3)),[]);
});
test('lige før en aftale',()=>{
  assert.deepEqual(messages(items,{},at(13,29)),[]);assert.equal(messages(items,{},at(13,35))[0].body,'Kl. 14:00, om 25 min.');assert.deepEqual(messages(items,{},at(14,0)),[]);assert.deepEqual(messages(items,{before:0},at(13,35)),[]);
});
test('aften: det, der mangler, og ugens tal om søndagen',()=>{
  assert.match(messages(items,{},at(20))[0].body,/^Du mangler Bank\./);assert.deepEqual(messages({tasks:[items.tasks[2]]},{},at(20)),[]);
  const s=messages({tasks:[items.tasks[2],items.tasks[5]]},{},{day:'2026-12-27',min:1200});assert.match(s[0].body,/klaret 2 ting/);
});
test('samme datoer som appen, også med gentagelser',()=>{
  for(const o of [{every:2,unit:'w',log:['2026-12-10T10:00']},{every:1,unit:'m',log:['2027-01-31T10:00']},{every:3,unit:'d',anchor:'fixed',log:['2026-12-11T10:00']},{every:1,unit:'w',next:'2026-12-30',log:['2026-12-11T10:00']}]){const x=t('x',{kind:'chore',start:'2026-12-01',...o});assert.equal(due(x),core.due(x))}
});
test('lokal tid, sommertid og oprydning',()=>{
  assert.deepEqual(localNow('Europe/Copenhagen',new Date('2026-12-25T23:30:00Z')),{day:'2026-12-26',min:30});assert.equal(localNow('Europe/Copenhagen',new Date('2026-07-01T06:00:00Z')).min,480);assert.equal(localNow('vrøvl',new Date('2026-12-25T07:00:00Z')).min,480);
  assert.deepEqual(prune({a:'2026-12-20',b:T},T),{b:T});
});
test('service worker: viser beskeden, sætter tallet og åbner appen ved tryk',async()=>{
  const vm=await import('node:vm'),fs=await import('node:fs'),on={},log=[];let cs=[];
  const self={addEventListener:(k,f)=>on[k]=f,navigator:{setAppBadge:async n=>log.push('tal '+n),clearAppBadge:async()=>log.push('tal væk')},registration:{scope:'https://x/stund/',showNotification:async(t,o)=>log.push(t+'|'+o.body+'|'+o.tag)},clients:{matchAll:async()=>cs,openWindow:async u=>log.push('åbn '+u)}};
  vm.runInNewContext(fs.readFileSync(new URL('../sw.js',import.meta.url),'utf8'),{self,Promise,Number,URL});
  const fire=async(k,e)=>{let p;on[k]({...e,waitUntil:x=>p=x});await p};
  await fire('push',{data:{json:()=>({key:'k',title:'Møde',body:'Kl. 14:00',badge:2})}});await fire('push',{data:null});
  await fire('notificationclick',{notification:{close(){}}});cs=[{url:'https://x/stund/#kob',focus:async()=>log.push('fokus')}];await fire('notificationclick',{notification:{close(){}}});
  assert.deepEqual(log,['Møde|Kl. 14:00|k','tal 2','Jarvis||jarvis','åbn ./','fokus']);
});
