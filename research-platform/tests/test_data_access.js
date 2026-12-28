const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('fs'),vm=require('vm'),path=require('path');
const base=path.resolve(__dirname,'../public'),script=fs.readFileSync(base+'/data-access.js','utf8');
function mock(fetch) {
 let status={hidden:true,textContent:'',append(){}};
 const ctx={fetch,AbortSignal,document:{getElementById:()=>status,createElement:()=>({style:{}})},location:{reload(){}},setTimeout,clearTimeout,console};
 vm.createContext(ctx);vm.runInContext(script,ctx);return {api:ctx.ResearchData,status};
}
for(const [endpoint,name] of [['market/dashboard','market'],['finance/dashboard','finance'],['policies','policies']]){
 test(name+' snapshot reconstructs the public payload',()=>{
  const packed=JSON.parse(fs.readFileSync(base+'/data/snapshots/'+name+'.json'));
  const {api}=mock(()=>{});
  let out=api.unpack(packed,endpoint);
  assert.ok((out.observations??out.policies).length);
  if(out.observations)assert.ok(out.observations.every(r=>r.source&&r.code&&r.period));
 });
 test(name+' fetch failure degrades to snapshot',async()=>{
  const {api,status}=mock(async u=>{if(u.startsWith('https://'))throw Error('Failed to fetch');return {ok:true,json:async()=>JSON.parse(fs.readFileSync(base+'/'+u))}});
  const out=await api.get(endpoint);
  assert.ok((out.observations??out.policies).length);assert.equal(status.hidden,false);assert.match(status.textContent,/历史快照/);
 });
}
test('live response preferred over snapshot',async()=>{
 const result={indicators:[{code:'a'}],observations:[{code:'a'}]};
 const {api,status}=mock(async()=>({ok:true,json:async()=>result}));
 assert.deepEqual(await api.get('market/dashboard'),result);assert.equal(status.hidden,true);
});
