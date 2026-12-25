'use strict';
const test=require('node:test'),assert=require('node:assert');
const {makeVad,toWav,cleanSpeech}=require('../js/lyt.js');
const run=(v,xs)=>{let t=0;for(const [rms,ms] of xs)for(let m=0;m<ms;m+=85){t+=85;const e=v(rms,85);if(e)return [e,t]}return ['',t]};
test('hører start og slut på tale, også med støj i rummet',()=>{
  for(const noise of [.0005,.006,.02]){
    const v=makeVad({pause:1500});run(v,[[noise,2500]]);
    assert.equal(run(v,[[noise*8+.03,300]])[0],'start','støj '+noise);
    assert.equal(run(v,[[noise*8+.03,2000],[noise,900],[noise*8+.03,800]])[0],'','en kort pause midt i en sætning');
    const [e,t]=run(v,[[noise,4000]]);assert.equal(e,'end');assert(t>=1500&&t<1700);
  }
});
test('stilhed og et enkelt klik er ikke tale',()=>{
  const v=makeVad({wait:5000});assert.deepEqual(run(v,[[.001,1000],[.2,85],[.001,9000]])[0],'none');
});
test('WAV: 16 kHz mono med samme længde og lydstyrke',()=>{
  const r=48000,x=Float32Array.from({length:r},(_,i)=>.5*Math.sin(2*Math.PI*440*i/r)),v=new DataView(toWav([x.slice(0,10000),x.slice(10000)],r));
  assert.equal(v.getUint32(24,true),16000);assert.equal(v.byteLength,44+32000);assert.equal(v.getUint32(40,true),32000);
  let top=0;for(let i=44;i<v.byteLength;i+=2)top=Math.max(top,v.getInt16(i,true));assert(Math.abs(top/32767-.5)<.01);
  assert.equal(new DataView(toWav([x],44100)).getUint32(24,true),16000);
});
test('opfundne undertekster smides væk',()=>{
  assert.equal(cleanSpeech('Undertekster af Nicolai Winther'),'');assert.equal(cleanSpeech(' ... '),'');assert.equal(cleanSpeech(' ryk  det '),'ryk det');
});
