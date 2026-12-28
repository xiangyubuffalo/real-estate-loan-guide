const {test}=require('node:test'),fs=require('fs'),path=require('path'),vm=require('vm'),assert=require('node:assert/strict');
const pub=path.resolve(__dirname,'../public');
test('city view renders comparable month & preserves official detail route',async()=>{
 for(const q of ['?view=city','?view=city&mode=official','/city-official.html']){
  const els={};const get=id=>els[id]??={innerHTML:'',textContent:'',classList:{add(){},remove(){}},querySelectorAll(){return[]},append(){}};
  const ctx={URL,URLSearchParams,AbortSignal,location:{search:q.startsWith('?')?q:'',pathname:q.startsWith('/')?q:'/index.html'},document:{getElementById:get,createElement:()=>({})},fetch:async u=>({ok:true,json:async()=>JSON.parse(fs.readFileSync(pub+'/'+u))}),console};
  vm.createContext(ctx);for(const f of ['research-math.js','research.js'])vm.runInContext(fs.readFileSync(pub+'/'+f,'utf8'),ctx);
  await new Promise(r=>setTimeout(r,20));assert.equal(get('error').textContent,'');
  if(q.includes('official')){assert.match(get('content').innerHTML,/返回四城同源成交监测/);assert.match(get('content').innerHTML,/年度商品房销售面积/);assert.match(get('content').innerHTML,/1,159.25/);assert.match(get('content').innerHTML,/2022/);}
  else {assert.match(get('content').innerHTML,/成交与价格/);assert.match(get('content').innerHTML,/city-official.html/);assert.match(get('content').innerHTML,/历史覆盖 · 二手住宅成交套数/);assert.match(get('content').innerHTML,/2024-01/);assert.match(get('content').innerHTML,/约 15,000/);assert.match(get('content').innerHTML,/来源/);vm.runInContext("state.cp='2026-09';state.cm='creis_old_count';cityRender()",ctx);assert.match(get('content').innerHTML,/15,756/);}
 }
});

