const assert=require('assert');const p=require('../public/policy-analysis.js');
const series=[];for(let y=2022;y<=2025;y++)for(let m=1;m<=12;m++)series.push({period:y+'-'+String(m).padStart(2,'0')+'-28',value:(y-2022)*10+m});
let a=p.analyze(series,'2024-05-17',3,1);assert.equal(a.beforeCount,3);assert.equal(a.afterCount,3);assert.equal(a.sameSeasonDifference,10);assert.equal(a.seasonalShift,0);assert.equal(a.timeline.filter(x=>x.group==='event').length,1);
a=p.analyze(series.filter(x=>x.period!=='2024-06-28'),'2024-05-17',3,1);assert(!a.complete);assert.equal(a.afterCount,2);
a=p.analyze(series.filter(x=>[3,6,9,12].includes(Number(x.period.slice(5,7)))),'2024-05-17',6,3);assert.equal(a.timeline.find(x=>x.group==='event').period,'2024-06');
const f=p.householdMonth([{code:'pbc_hh_long_flow_month',period:'2025-01-31',value:5},{code:'pbc_hh_long_flow_month',period:'2025-02-28',value:-2},{code:'pbc_hh_long_flow_ytd',period:'2025-03-31',value:7}], 'pbc_hh_long_flow');assert.equal(f[2].value,4);
console.log('policy analysis 4 tests passed');
