const {test}=require('node:test'),assert=require('node:assert/strict'),M=require('../public/research-math.js');
const r=(period,value,monthly=null)=>({period,value,monthly});
test('January no observation; February combined, no stock difference',()=>{
 assert.equal(M.amount(r('2026-01',10),true),null);
 assert.equal(M.amount(r('2026-02',20),true),20);
 assert.equal(M.amount(r('2026-03',33,13),true),13);
 assert.equal(M.amount(r('2026-03',33,13),false),null);
});
test('quarters and year boundary do not split 1-2 months',()=>{
 const m=M.index([r('2026-02',20),r('2026-03',33,13),r('2026-04',50,17)]);
 assert.equal(M.windowTotal(m,'2026-03',3),33);
 assert.equal(M.windowTotal(m,'2026-04',3),null);
 assert.equal(M.windowTotal(m,'2026-03',12),null);
});
test('derived yoy and missing denominator',()=>{
 const m=M.index([r('2025-03',50,10),r('2026-03',60,12)]);
 assert.ok(Math.abs(M.marketPoint(m,'2026-03',true).monthlyYoy-20)<1e-8);
 assert.equal(M.growth(10,0),null);
 assert.equal(M.marketPoint(m,'2026-04',true).monthlyYoy,null);
});
test('quarterly negative net allowed and missing quarter null',()=>{
 const m=M.index([r('2025-12',100),r('2026-03',95),r('2026-09',90)]);
 assert.equal(M.quarterlyNet(m,'2026-03'),-5);
 assert.equal(M.quarterlyNet(m,'2026-09'),null);
});
test('price breadth and date comparison',()=>{assert.deepEqual(M.priceBreadth([[99],[100],[101],[null]],0),{up:1,flat:1,down:1,total:3});assert.equal(M.shift('2026-01',-1),'2025-12')});
