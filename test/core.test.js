'use strict';
const test=require('node:test'),assert=require('node:assert');
const {weekNo}=require('../js/core.js');
test('ugenumre følger den danske kalender, også omkring nytår',()=>{
  for(const [d,n] of [['2026-12-23',52],['2026-12-31',53],['2027-01-04',1],['2025-12-29',1],['2024-06-10',24],['2021-01-03',53]])assert.equal(weekNo(d),n,d);
});
