/* Live public API first. If the free instance is slow/unreachable, use the last
   successfully validated public snapshot. Never imply a snapshot is live. */
(function(root){
 'use strict';
 const api='https://china-real-estate-api.onrender.com/api/v1/';
 const files={'market/dashboard':'market','finance/dashboard':'finance','policies':'policies'};
 const states=new Map();
 function unpack(s,path){
   if(s?.schema!==1||!s.captured_at||!s.data)throw Error('无效快照');
   const d={...s.data};
   if(path==='policies'){if(!Array.isArray(d.policies)||!d.policies.length)throw Error('空政策快照');}
   else{
     const a=d.observations;
     if(!Array.isArray(d.indicators)||!d.indicators.length||!a?.columns||!a?.rows?.length)throw Error('无效指标快照');
     d.observations=a.rows.map(row=>Object.fromEntries(a.columns.map((k,i)=>[k,Object.hasOwn(a.dictionaries,k)?a.dictionaries[k][row[i]]:row[i]])));
   }
   return d;
 }
 async function json(url,timeout){
   const r=await fetch(url,{signal:AbortSignal.timeout(timeout)});
   if(!r.ok)throw Error('HTTP '+r.status);
   return r.json();
 }
 function notice(){
   const el=document.getElementById('data-status');
   if(!el)return;
   const snapshots=[...states.values()].filter(s=>s.mode==='snapshot');
   if(!snapshots.length){el.hidden=true;return}
   const labels=snapshots.map(s=>s.name+' '+new Date(s.at).toLocaleString('zh-CN',{timeZone:'Asia/Shanghai',hour12:false}));
   el.hidden=false;el.textContent='正在显示已核验的历史快照（北京时间：'+labels.join('；')+'）。'+(snapshots.every(s=>s.ready)?'数据库连接已恢复，可刷新获取最新数据。':'实时接口暂未响应，数据可能不是最新；可稍后刷新。');
   const b=document.createElement('button');b.type='button';b.textContent='重新连接';b.style.marginLeft='12px';b.onclick=()=>location.reload();el.append(b);
 }
 const names={'market/dashboard':'市场','finance/dashboard':'金融','policies':'政策目录'};
 async function get(path){
   path=path.replace(/^\//,'');const file=files[path];
   if(!file)return json(api+path,20000);
   let loaded;
   const live=json(api+path,95000).then(d=>{
     if(path==='policies'?(!d.policies?.length):(!d.indicators?.length||!d.observations?.length))throw Error('实时数据为空');
     loaded=d;const s=states.get(path);if(s?.mode==='snapshot'){s.ready=true;notice()}return d;
   });
   let timer;
   try{
     const first=await Promise.race([live,new Promise((_,reject)=>{timer=setTimeout(()=>reject(Error('API 启动中')),8000)})]);
     return first;
   }catch(err){
     try{
       let local=await json('data/snapshots/'+file+'.json',20000);
       let data=unpack(local,path);
       // The daily Actions commit can precede a Render static deployment.
       if(Date.now()-Date.parse(local.captured_at)>36*3600*1000){
         try{const remote=await json('https://raw.githubusercontent.com/xiangyubuffalo/real-estate-loan-guide/research-platform-phase1/research-platform/public/data/snapshots/'+file+'.json',3500);
           if(Date.parse(remote.captured_at)>Date.parse(local.captured_at)){const decoded=unpack(remote,path);local=remote;data=decoded}
         }catch{}
       }
       if(loaded)return loaded;
       states.set(path,{mode:'snapshot',name:names[path],at:local.captured_at,ready:false});
       notice();return data;
     }catch{ return await live; }
   }finally{clearTimeout(timer)}
 }
 root.ResearchData={get,notice,unpack};
})(globalThis);
