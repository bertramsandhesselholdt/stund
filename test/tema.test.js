const test=require('node:test'),assert=require('node:assert');
const {toneFor,fillFor,TONER,FLADER,lum,NOGOAL,INK}=require('../js/tema.js');
const {COLORS}=require('../js/core.js');
const kon=(a,b)=>{const [x,y]=[lum(a),lum(b)].sort((p,q)=>q-p);return (x+.05)/(y+.05)};
const egne=['#ffff00','#eeeeee','#123456','#000000'];
test('målfarver kan læses på hvid bund',()=>{
  for(const c of [...Object.keys(TONER),...egne])assert.ok(kon(toneFor(c,false),'#ffffff')>=4.5,c);
});
test('mørk tekst kan læses på alle farveflader, og målfarver kan ses på mørk bund',()=>{
  for(const f in FLADER)for(const c of [...COLORS,...egne]){
    assert.ok(kon(fillFor(c,f),INK)>=7,f+' '+c);assert.ok(kon(toneFor(c,true,f),'#15131b')>=4.5,f+' '+c);
  }
  assert.ok(kon(toneFor(NOGOAL,true),'#15131b')>=4.5);
});
test('hver farvekombination har otte forskellige målfarver',()=>{
  for(const f in FLADER)assert.equal(new Set(COLORS.map(c=>fillFor(c,f))).size,COLORS.length,f);
});
test('farver, der ikke er hex, røres ikke',()=>assert.equal(toneFor('var(--x)',false),'var(--x)'));
