'use strict';
const test=require('node:test'),assert=require('node:assert');
const {cleanKey,keyIssue,keyRefused}=require('../js/shop.js');
const K='sk-ant-api03-'+'aB3_-'.repeat(19);
test('mellemrum og usynlige tegn fra kopiering fjernes',()=>{
  assert.equal(cleanKey('\u200b "'+K.slice(0,20)+'\n'+K.slice(20)+'"\u00a0'),K);assert.equal(cleanKey(null),'');
});
test('en almindelig nøgle går igennem',()=>assert.equal(keyIssue(K),''));
test('forkerte nøgler får en forklaring',()=>{
  assert.match(keyIssue(K+K),/to nøgler/);assert.match(keyIssue('sk-ant-api03-AMMsk-ant-api03-NYEL'),/to nøgler/);
  assert.match(keyIssue('sk-ant-api03-R2D...igAA'),/forkortede/);assert.match(keyIssue('sk-ant-api03-R2D…igAA'),/forkortede/);
  assert.match(keyIssue('sk-proj-abc'),/OpenAI/);assert.match(keyIssue('sk-ant-admin01-abc'),/admin/);assert.match(keyIssue('sk-ant-oat01-abc'),/Claude Code/);
  assert.match(keyIssue('hejsa'),/hel nøgle/);
});
test('en afvist nøgle kan kendes på slutningen uden at blive vist',()=>{const s=keyRefused(K);assert.match(s,/slutter på B3_-/);assert(!s.includes(K.slice(0,20)))});
