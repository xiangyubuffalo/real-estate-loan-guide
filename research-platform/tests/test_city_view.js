const {test}=require('node:test'),fs=require('fs'),path=require('path'),vm=require('vm'),assert=require('node:assert/strict');
const pub=path.resolve(__dirname,'../public');
test('city view renders comparable month & preserves official detail route',async()=>{
 for(const q of ['?view=city','?view=city&mode=official']){
  const els={};const get=id=>els[id]??={innerHTML:'',textContent:'',classList:{add(){},remove(){}},querySelectorAll(){return[]},append(){}};
  const ctx={URL,URLSearchParams,AbortSignal,location:{search:q},document:{getElementById:get,createElement:()=>({})},fetch:async u=>({ok:true,json:async()=>JSON.parse(fs.readFileSync(pub+'/'+u))}),console};
  vm.createContext(ctx);for(const f of ['research-math.js','research.js'])vm.runInContext(fs.readFileSync(pub+'/'+f,'utf8'),ctx);
  await new Promise(r=>setTimeout(r,20));assert.equal(get('error').textContent,'');
  if(q.includes('official'))assert.match(get('content').innerHTML,/返回四城同源成交监测/);
  else {assert.match(get('content').innerHTML,/成交与价格/);assert.match(get('content').innerHTML,/约 15,000/);assert.match(get('content').innerHTML,/来源/);vm.runInContext("state.cp='2026-09';state.cm='creis_old_count';cityRender()",ctx);assert.match(get('content').innerHTML,/15,756/);}
 }
});
