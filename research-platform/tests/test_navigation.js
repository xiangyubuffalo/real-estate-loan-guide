const assert=require('node:assert/strict');
const {route,breadcrumb,sections,primary,primaryFor}=require('../public/navigation.js');
const cases=[
 ['index.html','market-overview'],['index.html?view=demand','market-demand'],['index.html?view=development','market-development'],['index.html?view=inventory','market-inventory'],['index.html?view=funding','market-funding-new'],['index.html?view=finance','finance-workbench'],['index.html?view=report','research-report'],['index.html?view=price','market-price'],['index.html?view=city','market-city'],['market-detail.html#land','market-land'],['/','market-overview'],['index.html#property','market-property'],['index.html#funding','market-funding'],['index.html#land','market-land'],['index.html#secondhand','market-secondhand'],
 ['finance.html','finance-loan'],['finance.html#finance','finance-loan'],['finance.html#hh','finance-hh'],['finance.html#rate','finance-rate'],['finance.html#gjj','finance-gjj'],['finance.html#coverage','finance-coverage'],['finance.html?event=2025-05-08#policy','policy-analysis'],
 ['policy.html','policy-all'],['policy.html?category=gjj','policy-gjj'],['policy.html?category=tax','policy-tax'],['policy.html?category=finance','policy-finance'],['policy.html?category=land','policy-land'],['policy.html?category=housing','policy-housing'],
 ['planned.html?section=fiscal','planned-fiscal'],['planned.html?section=economy','planned-economy'],['planned.html?section=enterprise','planned-enterprise'],['planned.html?section=price','planned-price'],['planned.html?section=land','planned-land'],['planned.html?section=city','planned-city'],
 ['index.html#constructor','market-overview'],['policy.html?category=__proto__','policy-all'],['planned.html?section=constructor','planned-fiscal']
];
for(const [url,id] of cases)assert.equal(route(url),id,url);
assert.equal(breadcrumb('index.html#land'),'房地产数据 / 土地数据 / 土地购置历史');
assert.equal(breadcrumb('policy.html?category=tax'),'房地产政策 / 政策资料库 / 税收政策');
assert.equal(breadcrumb('finance.html#policy'),'房地产政策 / 政策效果分析');
assert.deepEqual(sections.map(s=>s.label),['房地产政策','房地产数据']);
const links=sections.flatMap(s=>s.groups.flatMap(g=>g.items||[g.single]));assert.equal(new Set(links.map(x=>x[0])).size,links.length);
for(const link of links)assert.equal(route(link[2]),link[0]); console.log('routes, deep links, planned modules and breadcrumbs passed',cases.length);

assert.equal(primaryFor(route('index.html?view=price')),'market-overview');
assert.equal(primaryFor(route('index.html?view=finance&topic=rate')),'finance-workbench');
assert.equal(route('index.html?view=finance&topic=constructor'),'finance-workbench');
assert.equal(primaryFor(route('policy.html?category=gjj')),'policy-all');
assert.equal(primary.flatMap(s=>s.items).length,9);
assert.ok(primary.every(s=>!s.groups));
