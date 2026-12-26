const test=require('node:test'),assert=require('node:assert');
const {toneFor,TONER}=require('../js/tema.js');
const lum=c=>{const l=[1,3,5].map(i=>parseInt(c.slice(i,i+2),16)/255).map(v=>v<=.04045?v/12.92:((v+.055)/1.055)**2.4);return .2126*l[0]+.7152*l[1]+.0722*l[2]};
test('målfarver kan læses på hvid bund',()=>{
  for(const c of [...Object.keys(TONER),'#ffff00','#eeeeee','#123456'])assert.ok(1.05/(lum(toneFor(c,false))+.05)>=4.5,c);
});
test('mørkt tema beholder de gemte farver, og ugyldige røres ikke',()=>{
  assert.equal(toneFor('#ffb547',true),'#ffb547');assert.equal(toneFor('var(--x)',false),'var(--x)');
});
