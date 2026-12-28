'use strict';
const test=require('node:test'),assert=require('node:assert');
// Fast dag: lørdag den 26. december 2026
const Real=Date;global.Date=class extends Real{constructor(...a){super(...(a.length?a:['2026-12-26T10:00']))}};
const {exifDay,pastDay,spanText,photoAsk,normFeedback,normSerie,normPhoto}=require('../js/billeder.js');

function jpeg(day,le){ // en minimal JPEG med datoen, som et kamera skriver den
  const b=Buffer.alloc(120),t=12,u16=(v,o)=>le?b.writeUInt16LE(v,t+o):b.writeUInt16BE(v,t+o),u32=(v,o)=>le?b.writeUInt32LE(v,t+o):b.writeUInt32BE(v,t+o);
  b.writeUInt16BE(0xFFD8,0);b.writeUInt16BE(0xFFE1,2);b.writeUInt16BE(116,4);b.write('Exif\0\0',6,'latin1');
  b.write(le?'II':'MM',t);u16(42,2);u32(8,4);
  u16(1,8);u16(0x8769,10);u16(4,12);u32(1,14);u32(26,18);
  u16(1,26);u16(0x9003,28);u16(2,30);u32(20,32);u32(50,36);b.write(day+' 08:30:00\0',t+50,'latin1');
  return b.buffer.slice(b.byteOffset,b.byteOffset+b.length);
}
test('datoen læses fra billedet',()=>{
  for(const le of [true,false])assert.equal(exifDay(jpeg('2026:11:03',le)),'2026-11-03');
  assert.equal(exifDay(jpeg('2027:11:03',true)),'','et kamera med forkert ur');
  assert.equal(exifDay(jpeg('0000:00:00',true)),'');
  assert.equal(exifDay(new ArrayBuffer(0)),'');assert.equal(exifDay(jpeg('2026:11:03',true).slice(0,40)),'');
});
test('datoer for billeder ligger altid i fortiden',()=>{
  const ok={'i dag':'2026-12-26','i går':'2026-12-25','for 2 uger siden':'2026-12-12','fredag':'2026-12-25','5/12':'2026-12-05','3. november':'2026-11-03','28':'2026-11-28','1/10-2025':'2025-10-01','2026-11-03':'2026-11-03'};
  for(const [s,d] of Object.entries(ok))assert.equal(pastDay(s),d,s);
  for(const s of ['','om 14 dage','1/10-2027','hest'])assert.equal(pastDay(s),'',s);
});
test('tid mellem to billeder',()=>{
  assert.equal(spanText('2026-12-01','2026-12-01'),'samme dag');assert.equal(spanText('2026-12-01','2026-12-02'),'1 dag');
  assert.equal(spanText('2026-11-01','2026-11-29'),'4 uger');assert.equal(spanText('2026-01-01','2026-07-01'),'6 måneder');
});
test('kaldet til Claude har netop de valgte billeder med det ældste først',()=>{
  const b=photoAsk({name:'Hud'},[{date:'2026-11-01',note:'morgen',data:'AAA'},{date:'2026-11-29',note:'',data:'BBB'}],'Er rødmen mindre?','Bedre hud'),c=b.messages[0].content;
  assert.deepEqual(c.filter(x=>x.type==='image').map(x=>x.source.data),['AAA','BBB']);
  assert.match(c[0].text,/Billede 1 \(før\), taget 2026-11-01. Note: morgen/);assert.match(c[4].text,/4 uger.*Er rødmen mindre\?/);
  const one=photoAsk({name:'Hud'},[{date:'2026-11-01',note:'',data:'AAA'}],'','').messages[0].content;
  assert.equal(one.length,3);assert.match(one[2].text,/kun ét billede/);
});
test('svar og gemte serier renses',()=>{
  assert.equal(normFeedback({resume:' '}),null);assert.equal(normFeedback(null),null);
  assert.deepEqual(normFeedback({resume:'Fint',raad:['a','','b','c','d'],aendret:'x'}).raad,['a','b','c']);
  assert.equal(normSerie({id:'1',name:' '}),null);
  const s=normSerie({id:'1',name:'Hud',svar:[{resume:'Fint',days:['2026-11-01','x']},{}]});
  assert.equal(s.svar.length,1);assert.deepEqual(s.svar[0].days,['2026-11-01']);
  assert.equal(normPhoto({id:'1',serie:'2',date:'x'}),null);
});
