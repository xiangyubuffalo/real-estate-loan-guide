'use strict';
const M=ResearchMath,$=id=>document.getElementById(id),api='https://china-real-estate-api.onrender.com/api/v1/';
const P='nbs_re_', palette=['#276a9e','#0d897d','#c87c42','#845aaa','#547a41'];
const officialCityPage=location.pathname?.endsWith('/city-official.html');
const view=officialCityPage?'city':new URLSearchParams(location.search).get('view')||'market';
const E=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const fmt=(v,d=1)=>M.n(v)===null?'—':Number(v).toLocaleString('zh-CN',{maximumFractionDigits:d});
const pct=v=>M.n(v)===null?'—':(v>0?'+':'')+fmt(v,1)+'%';
const delta=v=>M.n(v)===null?'—':(v>0?'+':'')+fmt(v,1)+' 个百分点';
const color=v=>M.n(v)===null?'':v>0?'pos':v<0?'neg':'';
const span=v=>'<span class="'+color(v)+'">'+pct(v)+'</span>';
const info=(msg)=>'<div class="statusbar">'+E(msg)+'</div>';
const url=s=>{try{const u=new URL(s);return u.protocol==='https:'&&u.hostname.endsWith('.gov.cn')?u.href:null}catch{return null}};
const link=(s,label='官方原文')=>url(s)?'<a href="'+E(url(s))+'" target="_blank" rel="noopener noreferrer">'+E(label)+' ↗</a>':'—';
function getJson(path){return fetch(path,{signal:AbortSignal.timeout(120000)}).then(r=>{if(!r.ok)throw Error('HTTP '+r.status);return r.json()})}
function panel(title,sub,body,note=''){return '<section class="panel"><div class="panelhead"><div><h2>'+E(title)+'</h2><p>'+E(sub)+'</p></div></div>'+body+(note?'<div class="note">'+E(note)+'</div>':'')+'</section>'}
function table(headers,rows){return '<div class="table-scroll"><table><thead><tr>'+headers.map(h=>'<th>'+E(h)+'</th>').join('')+'</tr></thead><tbody>'+rows.map(r=>'<tr>'+r.map(c=>'<td>'+c+'</td>').join('')+'</tr>').join('')+'</tbody></table></div>'}
function card(label,value,unit,detail){return '<article class="card"><div class="metric">'+E(label)+'</div><div class="number">'+E(value)+' <small>'+E(unit)+'</small></div><div class="detail">'+detail+'</div></article>'}
function chart(title,sub,series,unit,bar=false,zero=false){
 const points=Array.from(new Set(series.flatMap(s=>s.data.map(x=>x.p)))).sort();
 const vals=series.flatMap(s=>s.data.map(x=>M.n(x.v))).filter(x=>x!==null);
 if(!vals.length)return panel(title,sub,'<div class="note">该区间没有可比观测。</div>');
 let min=Math.min(...vals),max=Math.max(...vals);if(zero||bar){min=Math.min(0,min);max=Math.max(0,max)}
 if(min===max){min-=1;max+=1}const lo=min-(max-min)*.09,hi=max+(max-min)*.09;
 const W=620,H=230,L=76,R=14,T=14,B=34,x=i=>L+(W-L-R)*(i+.5)/points.length,y=v=>T+(H-T-B)*(hi-v)/(hi-lo);
 const labels=Array.from({length:5},(_,i)=>lo+(hi-lo)*i/4);
 let svg='<svg viewBox="0 0 '+W+' '+H+'" role="img" aria-label="'+E(title)+'">';
 for(const v of labels)svg+='<line x1="'+L+'" x2="'+(W-R)+'" y1="'+y(v)+'" y2="'+y(v)+'" stroke="#e3eaef"/><text x="'+(L-7)+'" y="'+(y(v)+4)+'" text-anchor="end">'+E(fmt(v))+'</text>';
 if(lo<0&&hi>0)svg+='<line x1="'+L+'" x2="'+(W-R)+'" y1="'+y(0)+'" y2="'+y(0)+'" stroke="#a4b6c0"/>';
 points.forEach((p,i)=>{if(i===0||i===points.length-1||i%Math.ceil(points.length/6)===0)svg+='<text x="'+x(i)+'" y="'+(H-9)+'" text-anchor="middle">'+E(p)+'</text>'});
 series.forEach((s,si)=>{const map=new Map(s.data.map(v=>[v.p,v.v])),c=palette[si%palette.length];let path='',prev=false;
 points.forEach((p,i)=>{const v=M.n(map.get(p));if(v===null){prev=false;return}const xx=x(i),yy=y(v);if(bar){const w=Math.max(2,Math.min(26,(W-L-R)/points.length*.72/series.length));svg+='<rect x="'+(xx+(si-(series.length-1)/2)*w-w/2)+'" y="'+Math.min(yy,y(0))+'" width="'+w+'" height="'+Math.max(1,Math.abs(yy-y(0)))+'" fill="'+c+'"><title>'+E(p+' '+s.name+' '+fmt(v)+' '+unit)+'</title></rect>'}else{path+=(prev?' L':' M')+xx+' '+yy;prev=true;svg+='<circle cx="'+xx+'" cy="'+yy+'" r="2.6" fill="'+c+'"><title>'+E(p+' '+s.name+' '+fmt(v)+' '+unit)+'</title></circle>'}});
 if(!bar)svg+='<path d="'+path+'" stroke="'+c+'" stroke-width="2.2" fill="none" stroke-linejoin="round"/>';});
 // One shared readout for every line at the hovered date.
 const labelsAt=points.map((p,i)=>[p,...series.map(s=>s.name+' '+fmt(s.data.find(t=>t.p===p)?.v,2)+' '+unit)].join('　'));
 svg+='<line class="tracker" y1="'+T+'" y2="'+(H-B)+'" stroke="#547597" stroke-dasharray="4 3" visibility="hidden"/></svg>';

 return panel(title,sub,'<div class="plot" data-values="'+E(JSON.stringify(labelsAt))+'">'+svg+'<output hidden></output></div><div class="legend">'+series.map((s,i)=>'<span><i class="sw" style="background:'+palette[i%palette.length]+'"></i>'+E(s.name)+' · '+E(unit)+'</span>').join('')+'</div>');
}
function select(id,label,options,value){return '<label>'+E(label)+'<select id="'+id+'">'+options.map(([v,t])=>'<option value="'+E(v)+'" '+(String(v)===String(value)?'selected':'')+'>'+E(t)+'</option>').join('')+'</select></label>'}
function controls(html,handler){$('controls').innerHTML=html;$('controls').classList.remove('hidden');$('controls').querySelectorAll('select').forEach(s=>s.onchange=()=>handler(s.id,s.value));}
function head(title,sub,stamp){document.title=title+' · 中国房地产研究';$('title').textContent=title;$('subtitle').textContent=sub;$('stamp').innerHTML=E(stamp)}
const groups={
 overview:['全国市场形势','销售、开发、库存、资金',['sales_area','sales_value','investment','starts','inventory','funding']],
 demand:['需求与销售','新建商品房按用途细分，二手房网签单列',['sales_area','sales_value','sales_area_residential','sales_value_residential','secondhand_area']],
 development:['开发与供给','投资、开工、施工、竣工',['investment','investment_residential','starts','construction','completions']],
 inventory:['库存与去化','已竣工待售面积及销售速度代理',['inventory','inventory_residential','inventory_office','inventory_commercial']],
 funding:['开发企业资金','到位资金、国内贷款、预收款和按揭',['funding','funding_domestic_loans','funding_self_raised','funding_deposits','funding_mortgages','funding_foreign_capital']]
};
let market,finance,prices,cities,comparable;
const readMarket=async()=>market??=await ResearchData.get('market/dashboard');
const readFinance=async()=>finance??=await ResearchData.get('finance/dashboard');
// The versioned repository snapshot can advance between Render deployments.
const readPrices=async()=>{
 if(prices)return prices;
 const baseline=await getJson('data/city-price.json');
 const remote='https://raw.githubusercontent.com/xiangyubuffalo/real-estate-loan-guide/research-platform-phase1/research-platform/public/data/city-price.json';
 try{
  const r=await fetch(remote,{signal:AbortSignal.timeout(4500),cache:'no-store'});if(!r.ok)throw Error('snapshot unavailable');
  const next=await r.json(),dates=next.months?.map(x=>x.period);
  const valid=JSON.stringify(next.cities)===JSON.stringify(baseline.cities)&&Array.isArray(dates)&&new Set(dates).size===dates.length&&dates.every((x,i)=>/^\d{4}-\d{2}$/.test(x)&&(i===0||x>dates[i-1]))&&next.months.every(m=>m.values?.length===70&&m.values.every(v=>v.length===6&&[0,1,3,4].every(i=>Number.isFinite(v[i])&&v[i]>=50&&v[i]<=200)))&&baseline.months.every(m=>next.months.some(n=>n.period===m.period&&JSON.stringify(n.values)===JSON.stringify(m.values)));
  prices=valid?next:baseline;
 }catch{prices=baseline}
 return prices;
};
const readCities=async()=>cities??=await getJson('data/city-market.json');
const meta=(data,code)=>data.indicators.find(x=>x.code===code);
const rows=(data,code)=>data.observations.filter(x=>x.code===code).sort((a,b)=>a.period.localeCompare(b.period));
const map=(data,code)=>M.index(rows(data,code));
function periods(data){return [...new Set(data.observations.map(r=>M.key(r.period)))].sort()}
const range=(p,count)=>Array.from({length:count},(_,i)=>M.shift(p,i-count+1));
function exportCSV(name,headers,data){const q=v=>'"'+String(v??'').replaceAll('"','""')+'"';const a=document.createElement('a');a.href=URL.createObjectURL(new Blob(['\ufeff'+[headers,...data].map(r=>r.map(q).join(',')).join('\r\n')],{type:'text/csv;charset=utf-8'}));a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000)}
function download(handler){const b=document.createElement('button');b.textContent='导出 CSV';b.onclick=handler;$('controls').append(b)}
let state={p:null,months:36,topic:groups[view]?view:'overview',metric:null,city:'北京',kind:'new',basis:'yoy',sample:'focus',financeTopic:'loan',other:'上海'};
// Each group is a published total followed by selected components, never a reconstructed sum.
function marketFamilies(topic,data){
 const roots={demand:['sales_area','sales_value','secondhand_area'],development:['investment','starts','construction','completions'],inventory:['inventory'],funding:['funding']};
 return (roots[topic]||groups[topic][2]).map(k=>{
  let children=topic==='overview'||k==='secondhand_area'?[]:k==='funding'?groups.funding[2].slice(1):['residential','office','commercial'].map(s=>k+'_'+s);
  return [k,...children.filter(c=>meta(data,P+c))];
 }).filter(([k])=>meta(data,P+k));
}
const expanded=new Map();
function structure(data,sets,p,code,financial=false){
 const prefix=financial?'':P;
 const stock=!financial&&state.topic==='inventory';
 const combined=!financial&&M.mm(p)===2;
 const showFlow=!financial&&!stock&&!combined;
 const names=k=>meta(data,prefix+k).name;
 const label=k=>names(k).split('·').at(-1);
 const records=new Map(sets.flat().map(k=>{
  const a=meta(data,prefix+k);
  if(financial)return [k,{a,r:M.latestAt(rows(data,k),p)}];
  const pt=M.marketPoint(map(data,P+k),p,a.additive);
  return [k,{a,r:pt.row,pt}];
 }));
 const basis={period_end:'期末',ytd:'年内累计',annual:'全年',monthly:'月度',quarterly:'季度'};
 const headings=financial?['指标','统计期','口径','官方值','官方同比']:['指标',...(showFlow?['当月推算','推算同比']:[]),stock?'期末面积':combined?'1—2月合计':'年内累计','官方同比',stock?'期末占比':'累计占比'];
 const body=sets.map(([root,...children])=>{
  const parent=records.get(root);
  const open=expanded.get(root)??(state.topic!=='development'||root==='investment'||financial);
  const toggle=children.length?'<button class="fold" data-fold="'+root+'" aria-expanded="'+open+'" aria-label="'+E(names(root))+'分项">'+(open?'−':'+')+'</button>':'';
  return '<tbody>'+[root,...(open?children:[])].map((k,i)=>{
   const {a,r,pt}=records.get(k);
   let share=i&&a.unit===parent.a.unit&&a.time_basis===parent.a.time_basis?M.ratio(r?.value,parent.r?.value,100):null;
   if(share<0||share>100)share=null;
   const ratio=share===null?'—':'<span class="share"><i style="width:'+share+'%"></i></span>'+fmt(share)+'%';
   const active=k===code;
   const title=i?label(k):names(k);
   const item='<th scope="row">'+(i?'<span class="branch">└</span>':toggle)+'<button data-series="'+k+'" aria-label="查看'+E(names(k))+'趋势" aria-pressed="'+active+'">'+E(title)+'</button>'+(!i?'<small>'+E(a.unit)+'</small>':'')+'</th>';
   const flow=showFlow?'<td>'+(a.additive?fmt(pt.amount):'不适用')+'</td><td>'+(a.additive?span(pt.monthlyYoy):'—')+'</td>':'';
   const period=financial?'<td>'+E(M.key(r?.period??'—'))+'</td><td>'+E(basis[a.time_basis]||a.time_basis)+'</td>':'';
   return '<tr class="'+(i?'part':'total')+(active?' chosen':'')+'">'+item+period+flow+'<td>'+fmt(r?.value,financial?2:1)+'</td><td>'+span(r?.yoy)+'</td>'+(financial?'':'<td>'+ratio+'</td>')+'<td>'+link(r?.source,'原文')+'</td></tr>';
  }).join('')+'</tbody>';
 }).join('');
 const note=financial?'各行标明实际统计期。住户中长期贷款包含非住房用途。':(stock?'待售面积为期末存量。':combined?'1—2月合并发布，不拆月。':'当月值由相邻累计值相减，推算同比与官方可比同比口径不同。')+(state.topic==='development'?'施工面积不差分。':'')+'占比按同列官方分项与所属总量计算，分项未列全。';
 return '<section class="panel ledger"><div class="panelhead"><h2>'+ (financial?'信贷结构':stock?'待售面积结构':state.topic==='funding'?'到位资金结构':state.topic==='development'?'开发投资与建设进度':'新房销售与二手房网签')+'</h2><span>点击指标查看趋势</span></div><div class="table-scroll"><table><thead><tr>'+[...headings,'来源'].map(h=>'<th>'+h+'</th>').join('')+'</tr></thead>'+body+'</table></div><p class="note">'+note+'</p></section>';
}
function bindStructure(render){
 const ledger=$('content').querySelector('.ledger');
 if(!ledger)return;
 ledger.onclick=e=>{
  const b=e.target.closest('button');
  if(!b)return;
  const {fold,series}=b.dataset;
  if(fold){
   expanded.set(fold,b.getAttribute('aria-expanded')!=='true');
  }else state.metric=series;
  const scroll=ledger.querySelector('.table-scroll').scrollLeft;
  render();
  const next=$('content').querySelector('.ledger');
  next.querySelector('.table-scroll').scrollLeft=scroll;
  next.querySelector(fold?'[data-fold="'+fold+'"]':'[data-series="'+series+'"]').focus({preventScroll:true});
  if(series)$('content').querySelector('.charts').scrollIntoView({block:'start'});
 };
}
function marketRender(){
 const data=market,topic=state.topic,g=groups[topic],ps=periods(data);
 const p=state.p??ps.at(-1);state.p=p;const sets=marketFamilies(topic,data),keys=sets.flat();let code=state.metric&&keys.includes(state.metric)?state.metric:keys[0];state.metric=code;
 head(g[0],g[1]+' · 全国官方月度历史',p+(M.mm(p)===2?'（1—2月）':' 统计期'));
 controls(select('p','统计期',ps.slice().reverse().map(x=>[x,x]),p)+select('metric','重点指标',sets.flatMap(set=>set.map((k,i)=>[k,(i?'　└ ':'')+meta(data,P+k).name])),code)+select('months','历史窗口',[[12,'近12月'],[36,'近36月'],[60,'近60月'],[144,'全部历史']],state.months),(id,v)=>{state[id]=v;if(id==='metric')expanded.set(sets.find(set=>set.includes(v))[0],true);marketRender()});
 let mp=map(data,P+code),m=meta(data,P+code),periodsIn=range(p,+state.months).filter(p=>M.mm(p)!==1);
 let cards=topic!=='overview'?null:keys.map(k=>{const a=meta(data,P+k),pt=M.marketPoint(map(data,P+k),p,a.additive),r=pt.row;const v=a.additive?pt.amount:M.n(r?.value);return card(a.name,fmt(v),a.unit,E(a.additive?pt.basis:a.time_basis==='period_end'?'期末值':'累计覆盖面积')+' · '+(a.additive?'推算同比 '+span(pt.monthlyYoy):'官方同比 '+span(r?.yoy))+'<br>官方'+(a.time_basis==='period_end'?'期末值':'累计值')+' '+fmt(r?.value)+' '+E(a.unit)+' · 官方同比 '+span(r?.yoy)+'<br>'+link(r?.source))}).join('');
 let chartData=periodsIn.map(x=>({p:x,v:m.additive?M.amount(mp.get(x),true):M.n(mp.get(x)?.value)}));
 let out=cards===null?structure(data,sets,p,code):info('流量默认展示单月差分；1—2月合并，不拆月。官方累计同比与公布值推算同比分列；库存和施工面积不差分。')+'<div class="cards">'+cards+'</div>';
 out+=drivers(topic,p,code);
 out+='<div class="charts">'+chart(m.name,m.additive?'当期差分（1—2月合计）':'官方发布值',[{name:m.name,data:chartData}],m.unit,m.additive)+chart(m.name+' · 同比',m.additive?'官方累计同比与公布值推算当期同比':'官方可比同比',[{name:'官方同比',data:periodsIn.map(x=>({p:x,v:mp.get(x)?.yoy}))},...(m.additive?[{name:'推算当期同比',data:periodsIn.map(x=>({p:x,v:M.marketPoint(mp,x,true).monthlyYoy}))}]:[])],'%',false,true)+'</div>';
 if(m.additive){
 const years=[...new Set(periodsIn.filter(x=>mp.has(x)).map(M.yr))].slice(-4);const months=Array.from({length:11},(_,i)=>String(i+2).padStart(2,'0'));
 out+=chart('历年同期比较 · '+m.name,'1—2月合并；同月份横向对比',years.map(y=>({name:String(y),data:months.map(m=>({p:m,v:y+'-'+m<=p?M.amount(mp.get(y+'-'+m),true):null}))})),m.unit);
 }
 if((topic==='demand'&&code!=='secondhand_area')||topic==='overview'){
 const suffix=code.replace(/^sales_(area|value)/,'');
 let a=map(data,P+'sales_area'+suffix),v=map(data,P+'sales_value'+suffix);out+=chart((suffix?m.name.split('·').at(-1):'新建商品房')+'成交均价（推算）','同统计期销售额 / 销售面积，受成交结构影响，不等于房价指数',[{name:'成交均价',data:periodsIn.map(x=>({p:x,v:M.ratio(M.amount(v.get(x),true),M.amount(a.get(x),true),10000)}))}],'元/平方米');
 }
 if(topic==='inventory'||topic==='overview'){
 const inv=map(data,P+'inventory'),sales=map(data,P+'sales_area');out+=chart('待售面积 / 销售速度代理','已竣工待售面积 ÷ 过去12个完整月新建商品房销售月均面积（非实际现房去化周期）',[{name:'库存销售速度代理',data:periodsIn.map(x=>({p:x,v:M.ratio(inv.get(x)?.value,M.windowTotal(sales,x,12),12)}))}],'月');
 }
 if(topic==='funding'){
 const total=map(data,P+'funding'),parts=keys.filter(k=>k!=='funding');out+=chart('资金来源占比','同统计期官方累计分项 / 到位资金总额，分项并非穷尽',parts.map(k=>({name:meta(data,P+k).name.replace('开发企业到位资金·',''),data:periodsIn.map(x=>({p:x,v:M.ratio(map(data,P+k).get(x)?.value,total.get(x)?.value,100)}))})),'%',false,true)
 }
 let detail=periodsIn.slice().reverse().map(x=>{let pt=M.marketPoint(mp,x,m.additive),r=pt.row;return [E(x),E(fmt(r?.value)),span(r?.yoy),E(fmt(pt.amount)),span(pt.monthlyYoy),E(r?.published??'—'),link(r?.source),link(r?.previous_source,'上期原文')]});
 out+=panel('指标数据与来源',m.name+' · '+m.unit,m.additive?table(['统计期','官方累计','官方同比','当期值/差分','推算当期同比','发布日期','原文','差分依据'],detail):table(['统计期',m.time_basis==='period_end'?'期末值':'累计覆盖面积','官方同比','发布日期','原文'],detail.map(r=>[r[0],r[1],r[2],r[5],r[6]])),'推算同比使用公布绝对量，不等同统计局可比口径。没有相邻累计期、非累加量及无可比基数显示缺失。');
 $('content').innerHTML=out;bindStructure(marketRender);download(()=>exportCSV('市场_'+code+'.csv',['统计期','指标','单位','官方值','官方同比%','当期值','推算同比%','统计口径','官方原文','上期原文','版本'],periodsIn.map(x=>{const pt=M.marketPoint(mp,x,m.additive),r=pt.row;return [x,m.name,m.unit,r?.value,r?.yoy,pt.amount,pt.monthlyYoy,m.additive?pt.basis:m.time_basis,r?.source,r?.previous_source,r?.version_no]})));
}
const finGroups={loan:['房地产信贷',['pbc_re_total','pbc_re_mortgage','pbc_re_development']],household:['居民信贷',['pbc_household_long','pbc_household','pbc_household_deposits','pbc_hh_long_flow_month','pbc_hh_long_flow_ytd']],rate:['住房融资成本',['pbc_lpr_5y','pbc_lpr_1y','pbc_mortgage_rate','pbc_mortgage_rate_monthend']],gjj:['住房公积金',['pbc_gjj_loan_balance','pbc_gjj_loan_issuance','pbc_gjj_deposit','pbc_gjj_withdrawal']]};
function financeRender(){
 let d=finance,ps=periods(d),p=state.p??ps.at(-1);state.p=p;
 let group=finGroups[state.financeTopic],codes=group[1].filter(k=>meta(d,k));let code=codes.includes(state.metric)?state.metric:codes[0];state.metric=code;
 head('房地产金融 · '+group[0],'分别展示余额、增量、利率和年度数据；按各指标实际发布期',p+' 截止统计期');
 controls(select('financeTopic','专题',Object.entries(finGroups).map(([k,g])=>[k,g[0]]),state.financeTopic)+select('p','截止期',ps.slice().reverse().map(x=>[x,x]),p)+select('metric','重点指标',codes.map(k=>[k,meta(d,k).name]),code)+select('months','历史窗口',[[12,'近12月'],[36,'近36月'],[60,'近60月'],[144,'全部历史']],state.months),(id,v)=>{state[id]=v;if(id==='metric'){expanded.set('pbc_household',true);expanded.set('pbc_re_total',true)}financeRender()});
 const families=state.financeTopic==='loan'&&codes[0]==='pbc_re_total'?[codes]:
  state.financeTopic==='household'&&codes.includes('pbc_household')&&codes.includes('pbc_household_long')?
  [['pbc_household','pbc_household_long'],...codes.slice(2).map(k=>[k])]:null;
 let cards=families?'':codes.map(k=>{let a=meta(d,k),r=M.latestAt(rows(d,k),p);return card(a.name,fmt(r?.value,2),a.unit,E(M.key(r?.period??'—'))+' · '+E(({period_end:'期末余额',annual:'全年',monthly:'月度',quarterly:'季度',ytd:'年内累计'})[a.time_basis]||a.time_basis)+'<br>官方同比 '+span(r?.yoy)+'<br>'+link(r?.source))}).join('');
 let a=meta(d,code),mp=map(d,code),records=rows(d,code).filter(r=>M.key(r.period)<=p&&M.key(r.period)>=M.shift(p,1-Number(state.months)));
 let out=(families?structure(d,families,p,code,true):info('各金融指标发布频率不同，卡片显示实际统计期。住户中长期贷款仅作居民信贷代理，不能替代个人住房贷款。')+'<div class="cards">'+cards+'</div>')+'<div class="charts">'+chart(a.name,'官方值 · '+a.time_basis,[{name:a.name,data:records.map(r=>({p:M.key(r.period),v:r.value}))}],a.unit)+chart(a.name+' · 官方同比','未公布的同比保持缺失',[{name:'官方同比',data:records.map(r=>({p:M.key(r.period),v:r.yoy}))}],'%',false,true)+'</div>';
 if(['pbc_re_total','pbc_re_mortgage','pbc_re_development'].includes(code))out+=chart('季度余额净变动','相邻季度余额差；含还款、核销、转让等，并非新增发放',[{name:'季度净变动',data:records.map(r=>({p:M.key(r.period),v:M.quarterlyNet(mp,r.period)}))}],'亿元',true);
 out+=panel('金融原始观测',a.description||a.name,table(['统计期','官方值','单位','官方同比','发布日','来源','版本'],records.slice().reverse().map(r=>[E(r.period),E(fmt(r.value,2)),E(a.unit),span(r.yoy),E(r.published),link(r.source),E(r.version_no)])));
 out+='<div class="statusbar"><a href="finance.html#loan">原金融详细查询</a> · <a href="finance.html#coverage">金融指标历史覆盖</a> · <a href="finance.html#policy">政策效果分析</a></div>';$('content').innerHTML=out;
 bindStructure(financeRender);download(()=>exportCSV('金融_'+code+'.csv',['统计期','指标','数值','单位','官方同比','口径','发布日期','官方原文','版本'],records.map(r=>[r.period,a.name,r.value,a.unit,r.yoy,a.time_basis,r.published,r.source,r.version_no])));
}
const focus=['北京','上海','广州','深圳','杭州','成都','武汉','郑州','重庆','沈阳'];
function priceRender(){
 let d=prices,p=state.p??d.months.at(-1).period;state.p=p;let mon=d.months.find(x=>x.period===p);let j=(state.kind==='new'?0:3)+(state.basis==='yoy'?1:0);let label=state.kind==='new'?'新建商品住宅':'二手住宅',basis=state.basis==='yoy'?'同比':'环比';head('70城住宅价格监测','重点城市价格走势、涨跌扩散、城市对比；指数变动并非成交均价',p+' · '+mon.published+'发布');
 controls(select('p','统计期',d.months.slice().reverse().map(x=>[x.period,x.period]),p)+select('kind','市场',[['new','新房'],['old','二手住宅']],state.kind)+select('basis','价格变化',[['yoy','同比'],['mom','环比']],state.basis)+select('sample','排名范围',[['focus','重点10城'],['all','全部70城']],state.sample)+select('city','趋势对比城市',d.cities.map(c=>[c,c]),state.city)+select('other','另一城市',d.cities.map(c=>[c,c]),state.other),(id,v)=>{state[id]=v;priceRender()});
 const b=M.priceBreadth(mon.values,j),rows0=d.cities.map((c,i)=>({c,v:mon.values[i][j],m:mon.values[i]}));
 let out=info('价格指数以100为持平基准；城市涨跌数为全部70城统计，不代表全国加权价格指数。来源为经过结构校验的官方历史快照。')+'<div class="cards">'+card(label+basis+'上涨',b.up,'城','70城样本')+card('持平',b.flat,'城','70城样本')+card('下降',b.down,'城','70城样本')+'</div>';
 const selected=[...new Set([state.city,state.other,'广州','深圳'])];out+=chart('重点城市价格变化 · '+label,'官方指数减100 · '+basis,selected.map(c=>({name:c,data:d.months.filter(m=>m.period<=p).map(m=>({p:m.period,v:m.period<=p?Number((m.values[d.cities.indexOf(c)][j]-100).toFixed(1)):null}))})),'%',false,true);
 out+='<div class="charts">'+chart('70城上涨、持平、下降城市数','完整样本扩散趋势',['up','flat','down'].map((k,i)=>({name:['上涨','持平','下降'][i],data:d.months.filter(x=>x.period<=p).map(m=>({p:m.period,v:M.priceBreadth(m.values,j)[k]}))})),'城')+chart('重点城市当期对比',p+' · '+label+basis,[{name:'指数变化',data:rows0.filter(r=>focus.includes(r.c)).map(r=>({p:r.c,v:r.v-100}))}],'%',true,true)+'</div>';
 const visible=rows0.filter(r=>state.sample==='all'||focus.includes(r.c)).sort((a,b)=>b.v-a.v);
 out+=priceGrid(d,p,j,label,basis,visible);
 out+=panel('城市价格指数明细',p+' · '+d.months.length+'期历史 / 70城市',table(['城市','新房环比','新房同比','二手环比','二手同比'],visible.map(r=>[E(r.c),span(r.m[0]-100),span(r.m[1]-100),span(r.m[3]-100),span(r.m[4]-100)]))+'<div class="note">'+link(mon.source)+' · 表1及表2，原始指数（100为基准）用于计算涨跌率。</div>');
 $('content').innerHTML=out;download(()=>exportCSV('70城房价_'+p+'.csv',['城市','统计期','新房环比指数','新房同比指数','新房年内平均指数','二手环比指数','二手同比指数','二手年内平均指数','发布日期','来源','SHA256'],rows0.map(r=>[r.c,p,...r.m,mon.published,mon.source,mon.sha256])));
}
function citySource(s,label='来源'){
 try{const u=new URL(s);if(u.protocol==='https:'&&['fdc.fang.com','www.cih-index.com','www.haofangdp.com','www.stats.gov.cn','m.cih-index.com','finance.sina.com.cn','www.cnfin.com','www.sohu.com','pdf.dfcfw.com','hk.investing.com'].includes(u.hostname))return '<a href="'+E(u.href)+'" target="_blank" rel="noopener noreferrer">'+E(label)+' ↗</a>'}catch{}
 return '—';
}
function cityRender(){
 const d=comparable,cs=d.cities,ms=[...d.metrics];
 const records=[...d.records];
 if(prices){
  for(const [code,name,j] of [['nbs_new_yoy','新房价格同比',1],['nbs_old_yoy','二手住宅价格同比',4]]){
   ms.push({code,name,provider:'国家统计局',unit:'%',scope:'70城住宅销售价格指数同比（指数减100）'});
   for(const m of prices.months)for(const city of cs){
    const val=m.values[prices.cities.indexOf(city)]?.[j];
    if(Number.isFinite(val))records.push({city,period:m.period,metric:code,value:Number((val-100).toFixed(1)),precision:'reported',source:m.source,checked_at:m.published});
   }
  }
 }
 const lookup=new Map(records.map(r=>[[r.metric,r.period,r.city].join('|'),r]));
 const find=(k,p,c)=>lookup.get([k,p,c].join('|'));
 const allPeriods=[...new Set(records.map(r=>r.period))].sort(),primary=ms.slice(0,5);
 const latest=allPeriods.slice().reverse().find(p=>primary.slice(0,4).every(m=>cs.every(c=>find(m.code,p,c))))||allPeriods.at(-1);
 const p=state.cp||(allPeriods.includes(query.get('period'))?query.get('period'):latest),metric=ms.find(m=>m.code===state.cm)||ms.find(m=>m.code==='creis_old_count')||ms[0];
 state.cp=p;state.cm=metric.code;
 head('重点城市房地产市场','北京、上海、广州、深圳 · 同源指标、同月比较',p+' 统计期');
 controls(select('segment','量价分析',[['new','新房'],['old','二手房']],state.segment||'new')+select('cp','比较月份',allPeriods.slice().reverse().map(p=>[p,p]),p)+select('cityMode','成交与价格表',[['strict','四城均有数据'],['latest','各城最新观测'],['all','指定月全部样本']],state.cityMode||'strict')+select('cm','趋势指标',ms.map(m=>[m.code,m.name]),metric.code)+select('cityWindow','历史窗口',[[6,'近6月'],[12,'近12月'],[24,'近24月'],[36,'近36月'],[60,'全部可得']],state.cityWindow||36),(id,v)=>{state[id]=v;cityRender()});
 const fval=(r,m)=>r?(r.precision==='rounded'?'约 ':'')+fmt(r.value,m.unit==='套'?0:2)+(m.unit==='%'?'%':''):'—';
 const cell=(r,m)=>r?'<strong>'+E(fval(r,m))+'</strong>'+(r.yoy!=null?'<br>'+span(r.yoy)+' 同比':'')+'<br>'+citySource(r.source):'—';
 let out='<p class="coverage-note">成交来自公开机构监测，不视为四地统一官方网签；同一列严格使用同一来源。约数、缺失与统计口径均保留。</p>';
 if(query.get('period')&&!allPeriods.includes(query.get('period')))out+=info('所选月份不在样本内，已切换至可用统计期。');out+=sectionLabel('当月横向比较','city-official.html','地方官方统计');
 out+=cityPhase(p,cs,find);
 const mode=state.cityMode||'strict';
 const cols=ms.filter(m=>mode!=='strict'||cs.every(c=>find(m.code,p,c)));
 const selectedCell=(m,c)=>{
  const q=mode==='latest'?allPeriods.slice().reverse().find(x=>x<=p&&find(m.code,x,c)):p;
  return q?cell(find(m.code,q,c),m)+(mode==='latest'?'<br>'+E(q):''):'—';
 };
 out+=panel('成交与价格',mode==='latest'?'截至 '+p+' 的各城最近观测，统计期可能不同，不宜直接比较':p+(mode==='strict'?' · 仅列当月四城均有观测的指标':' · 各项缺失保持空白'),
  cols.length?table(['城市',...cols.map(m=>m.name+' / '+m.unit)],cs.map(c=>[E(c),...cols.map(m=>selectedCell(m,c))])):info('本月没有四城均有观测的指标，可切换至指定月全部样本。'));
 let history=range(p,+(state.cityWindow||36)).filter(q=>q>=allPeriods[0]);
 out+=panel('历史覆盖 · '+metric.name,'全部已核验月份；空白不等于零',table(['城市','有数据月份','最早月','最新月'],cs.map(c=>{const pp=allPeriods.filter(q=>find(metric.code,q,c));return [E(c),E(pp.length),E(pp[0]||'—'),E(pp.at(-1)||'—')]})));
 out+='<div class="charts">'+chart(metric.name+' · 四城趋势',metric.provider+' · '+metric.scope,cs.map(c=>({name:c,data:history.map(q=>({p:q,v:find(metric.code,q,c)?.value}))})),metric.unit,false,metric.unit==='%')+chart(metric.name+' · '+p,'横向对比，不填补缺失',[{name:metric.name,data:cs.map(c=>({p:c,v:find(metric.code,p,c)?.value}))}],metric.unit,true,metric.unit==='%')+'</div>';
 const coverage=ms.map(m=>{const pp=allPeriods.filter(q=>cs.every(c=>find(m.code,q,c)));return [E(m.name),E(m.provider),E(m.scope),E(pp.length),E(pp[0]||'—'),E(pp.at(-1)||'—')]});
 out+=panel('数据覆盖与统计口径','仅四城均有观测的月份计入完整期数',table(['指标','来源','口径','完整月数','起始月','最新完整月'],coverage),d.notes.join(' '));
 const historyRows=history.slice().reverse().map(q=>[E(q),...cs.map(c=>cell(find(metric.code,q,c),metric))]);
 out+=panel('逐月明细',metric.name+' · '+metric.provider,table(['月份',...cs],historyRows),'当前为公开披露数据研究样本，克而瑞指标由克而瑞研究中心提供；不视为完整商业数据库或官方网签。');
 out+=sectionLabel('相关研究')+topicGrid([['70城住宅房价','官方价格指数及涨跌扩散','index.html?view=price'],['地方官方统计','销售、开发、资金等原始样本（累计值）','city-official.html']]);
 $('content').innerHTML=out;
 download(()=>exportCSV('四城同源监测_'+p+'.csv',['城市','统计期','指标','单位','值','精度','原报环比%','原报同比%','来源机构','统计口径','来源链接','核验或发布日期'],records.filter(r=>r.period<=p&&r.period>=history[0]).map(r=>{const m=ms.find(x=>x.code===r.metric);return [r.city,r.period,m.name,m.unit,r.value,r.precision,r.mom,r.yoy,m.provider,m.scope,r.source,r.checked_at]})));
}

function cityLocalRender(){
 const d=cities.documents,cs=['北京','上海','广州','深圳'];let city=cs.includes(state.city)?state.city:'北京';state.city=city;
 const records=d.filter(x=>x.city===city).sort((a,b)=>b.period.localeCompare(a.period));const periods=[...new Set(d.map(x=>x.period))].sort().reverse();state.cityPeriod=state.cityPeriod||periods[0];head('重点城市 · 地方官方统计','北上广深 · 地方统计部门官方公开样本；网签与开发统计分开',records[0]?.period+' 最新样本');
 controls(select('cityPeriod','横向对比统计期',periods.map(p=>[p,p]),state.cityPeriod)+select('city','历史详情城市',cs.map(c=>[c,c]),city),(id,v)=>{state[id]=v;cityLocalRender()});
 const types=['sales','secondhand','investment','starts','completions','funding'];let coverage=cs.map(c=>{const docs=d.filter(x=>x.city===c);return [E(c),E(docs.length),E(docs.map(x=>x.period).sort().at(-1)),...types.map(k=>E(docs.filter(x=>x.records.some(r=>r.code===k)).length))]});
 let out='<p><a href="index.html?view=city">返回四城同源成交监测</a></p>'+info('当前为来源核验试点，并非完整城市月度数据库。地方统计和住建网签分开，部分投资只披露增速，绝对值保持缺失；不同城市最新年份/月份可能不同。')+panel('四城覆盖情况','样本报告数与指标报告期数',table(['城市','报告','最新统计期','销售','二手网签','投资','新开工','竣工','资金'],coverage));
 const compareRows=cs.map(c=>{let dd=d.filter(x=>x.city===c&&x.period===state.cityPeriod);return [E(c),...types.map(k=>{let v=dd.flatMap(x=>x.records).find(x=>x.code===k);return v?E(fmt(v.value,2))+' '+E(v.unit)+' · '+E(v.basis)+'<br>'+span(v.yoy):'—'})]});
 const annualYears=[...new Set(d.filter(x=>x.period.endsWith('-12')&&x.records.some(r=>r.code==='sales'&&['年度','累计'].includes(r.basis))).map(x=>x.period.slice(0,4)))].sort().reverse();
 out+=panel('年度商品房销售面积','万平方米 · 年报或12月全年累计；不同城市统计范围以原文为准，不是12月单月成交',table(['年份',...cs],annualYears.map(y=>[E(y),...cs.map(c=>{const doc=d.find(x=>x.city===c&&x.period===y+'-12'&&x.records.some(r=>r.code==='sales'&&['年度','累计'].includes(r.basis)));const r=doc?.records.find(r=>r.code==='sales');return r?E(fmt(r.value,2))+'<br>'+span(r.yoy)+'<br>'+link(doc.url):'—'})])),'广州年报按法人单位所在地统计；各地首发与后续修订可能不同，保留原报。');
 out+=panel('重点城市同统计期比较',state.cityPeriod+' · 官方披露值与同比；无数据保留缺失',table(['城市','销售面积','二手网签','开发投资','新开工','竣工','资金'],compareRows));
 out+='<div class="cards">'+types.map(k=>{const doc=records.find(x=>x.records.some(r=>r.code===k));const r=doc?.records.find(x=>x.code===k);return card(r?.name||({sales:'新建商品房销售',secondhand:'二手房网签面积',investment:'开发投资',starts:'新开工',completions:'竣工',funding:'到位资金'}[k]),fmt(r?.value),r?.unit||'',E(doc?.period||'暂缺')+' · '+E(r?.basis||'')+'<br>官方同比 '+span(r?.yoy)+'<br>'+link(doc?.url))}).join('')+'</div>';
 let all=records.flatMap(doc=>doc.records.map(r=>({doc,r})));
 const sales=all.filter(x=>x.r.code==='sales'&&x.r.basis==='累计').sort((a,b)=>a.doc.period.localeCompare(b.doc.period));
 if(sales.length>1)out+=chart(city+' · 新建商品房销售面积','仅展示地方月报累计值，不将网签或年度数据混为单月值',[{name:'累计销售面积',data:sales.map(x=>({p:x.doc.period,v:x.r.value}))}],'万平方米');
 out+=panel(city+' · 原始指标样本','年度与月报累计值分别标注',table(['统计期','指标','口径','官方值','单位','官方同比','发布日期','官方来源'],all.map(({doc,r})=>[E(doc.period),E(r.name),E(r.basis),E(fmt(r.value,2)),E(r.unit),span(r.yoy),E(doc.published),link(doc.url)+(doc.source_note?'<br>'+E(doc.source_note):'')])));
 out+=panel('地方统计局与统计公报入口','官方原文在每条数据旁；以下为部门入口（不保证站内所有历史数据仍可下载）','<div class="note">'+[['北京统计局','https://tjj.beijing.gov.cn/'],['上海统计局','https://tjj.sh.gov.cn/'],['广州统计公报','https://tjj.gz.gov.cn/stats_newtjyw/tjsj/tjgb/qstjgb/index.html'],['深圳统计局','https://tjj.sz.gov.cn/']].map(([name,u])=>link(u,name)).join(' · ')+'</div>');
 $('content').innerHTML=out;download(()=>exportCSV('重点城市_'+city+'.csv',['城市','统计期','指标','口径','值','单位','同比','发布日期','来源','SHA256','来源说明'],all.map(({doc,r})=>[doc.city,doc.period,r.name,r.basis,r.value,r.unit,r.yoy,doc.published,doc.url,doc.sha256||'',doc.source_note||''])));
}
function reportRender(){
 let data=market,fin=finance,ps=periods(data),p=state.p??ps.at(-1);state.p=p;
 head('市场与金融联动观察','基于实际官方指标生成结构化观察，不推断因果、不自动预测',p+' 市场统计期');
 controls(select('p','市场统计期',ps.slice().reverse().map(x=>[x,x]),p),(id,v)=>{state[id]=v;reportRender()});
 let specs=[['sales_area','需求与销售'],['investment','投资与开发'],['starts','新开工'],['inventory','库存'],['funding','企业资金']];let out=info('同频率观察：季度住房贷款余额与完整季度销售数据对照；月度LPR与市场流量各自展示；指标只反映相伴变化。')+'<section class="panel"><div class="panelhead"><h2>月度观测摘要</h2></div>';
 for(const [k,name] of specs){let m=meta(data,P+k),mp=map(data,P+k),pt=M.marketPoint(mp,p,m.additive),r=pt.row,prev=mp.get(M.shift(p,-1));out+='<div class="reportitem"><strong>'+E(name)+'</strong><p>官方'+(m.time_basis==='period_end'?'期末值':'累计值')+' '+fmt(r?.value)+' '+E(m.unit)+'；官方同比 '+span(r?.yoy)+'，较前一发布期变化 '+E(M.n(r?.yoy)!==null&&M.n(prev?.yoy)!==null?delta(r.yoy-prev.yoy):'—')+'。'+(m.additive?'当期推算值 '+fmt(pt.amount)+' '+E(m.unit)+'，推算同比 '+span(pt.monthlyYoy)+'。':'')+' '+link(r?.source)+'</p></div>'}
 let price=prices?.months.find(x=>x.period===p);if(price){let b=M.priceBreadth(price.values,1),c=M.priceBreadth(price.values,4);out+='<div class="reportitem"><strong>城市价格扩散</strong><p>新房同比上涨 '+b.up+' 城、持平 '+b.flat+' 城、下降 '+b.down+' 城；二手住宅上涨 '+c.up+' 城、持平 '+c.flat+' 城、下降 '+c.down+' 城。'+link(price.source)+'</p></div>'}
 out+='</section>';const sales=map(data,P+'sales_area'),mort=map(fin,'pbc_re_mortgage'),lpr=map(fin,'pbc_lpr_5y'),dev=map(fin,'pbc_re_development'),invest=map(data,P+'investment');
 const months=range(p,36),qs=range(p,60).filter(x=>[3,6,9,12].includes(M.mm(x)));
 out+='<div class="charts">'+chart('新房销售 · 共同季度','完整季度销售面积（Q1含1—2月合期）',[{name:'季度销售面积',data:qs.map(x=>({p:x,v:M.windowTotal(sales,x,3)}))}],'万平方米',true)+chart('住房贷款 · 共同季度','相邻季度余额净变动（非新发放）',[{name:'个人住房贷款余额净变动',data:qs.map(x=>({p:x,v:M.quarterlyNet(mort,x)}))}],'亿元',true)+'</div><div class="charts">'+chart('开发投资 · 共同季度','完整季度开发投资',[{name:'开发投资',data:qs.map(x=>({p:x,v:M.windowTotal(invest,x,3)}))}],'亿元',true)+chart('开发贷款 · 共同季度','余额净变动（非发放额）',[{name:'开发贷款季度净变动',data:qs.map(x=>({p:x,v:M.quarterlyNet(dev,x)}))}],'亿元',true)+'</div><div class="charts">'+chart('销售当期同比（推算）','公布绝对值差分推算，不等同官方可比同比',[{name:'销售当期同比',data:months.filter(x=>M.mm(x)!==1).map(x=>({p:x,v:M.marketPoint(sales,x,true).monthlyYoy}))}],'%',false,true)+chart('住房融资环境','5年以上LPR实际发布月份',[{name:'5年以上LPR',data:months.map(x=>({p:x,v:lpr.get(x)?.value}))}],'%',false)+'</div>';
 out+=panel('政策和研究衔接','保留既有政策事件及情景测算工具','<div class="note"><a href="finance.html#policy">前往政策效果分析</a> · <a href="policy.html">查看政策数据库</a>。历史共变及滞后不能单独识别政策效果。</div>');$('content').innerHTML=out;
}
const query=new URLSearchParams(location.search);
const activeTopic=['loan','household','rate','gjj'].includes(query.get('topic'))?query.get('topic'):null;
const marketTopics=[
 ['需求与销售','销售面积、销售额、成交均价及二手房交易','index.html?view=demand'],
 ['开发与供给','开发投资、开工、施工、竣工','index.html?view=development'],
 ['库存与去化','待售面积、销售速度与库存变化','index.html?view=inventory'],
 ['开发企业资金','资金到位、贷款、预收款与按揭','index.html?view=funding'],
 ['70城住宅房价','新房与二手住宅价格、城市比对','index.html?view=price'],
 ['重点城市市场','北上广深月度成交量、房价及地方统计','index.html?view=city']
];
function topicGrid(topics){return '<div class="topicgrid">'+topics.map(([title,desc,href,pilot])=>'<a class="topic" href="'+E(href)+'"><div class="topic-top"><strong>'+E(title)+'</strong>'+(pilot?'<span class="pilot">试点</span>':'')+'</div><p>'+E(desc)+'</p><span class="go">查看专题 →</span></a>').join('')+'</div>'}
function sectionLabel(label,href='',name=''){return '<div class="overview-label"><h2>'+E(label)+'</h2>'+(href?'<a href="'+E(href)+'">'+E(name)+' →</a>':'')+'</div>'}
// All market statistics use only observations at or before the selected period.
const indices=new Map();
function seriesMap(k){
 if(!indices.has(k))indices.set(k,map(market,P+k));
 return indices.get(k);
}
const monValue=(k,p)=>M.amount(seriesMap(k).get(p),true);
const moving=(k,p,n)=>M.growth(M.windowTotal(seriesMap(k),p,n),M.windowTotal(seriesMap(k),M.shift(p,-12),n));
const diff=(v,u)=>M.n(v)===null||M.n(u)===null?null:v-u;
const currentYoY=(k,p)=>meta(market,P+k)?.additive?M.marketPoint(seriesMap(k),p,true).monthlyYoy:M.n(seriesMap(k).get(p)?.yoy);
const change=(k,p)=>M.mm(p)<=3?null:diff(currentYoY(k,p),currentYoY(k,M.shift(p,-1)));
const periodName=p=>M.mm(p)===2?p.slice(0,4)+'年1—2月':p;
const pp=v=>v==null?'—':(v>0?'+':'')+fmt(v);
const monitor=[
 ['sales_area','新房销售面积','demand'],['sales_area_residential','住宅销售面积','demand'],
 ['sales_value','新房销售额','demand'],['secondhand_area','二手房网签面积','demand'],
 ['starts','新开工面积','development'],['investment','开发投资','development'],['completions','竣工面积','development'],
 ['inventory','期末待售面积','inventory'],['funding','到位资金','funding'],['funding_deposits','定金及预收款','funding'],['funding_mortgages','个人按揭贷款','funding']
];
function heat(v,scale=10){
 if(M.n(v)===null)return '<span class="tile">—</span>';
 const base=v>0?'15,137,124':'197,93,54';
 return '<span class="tile" style="background:rgba('+base+','+(Math.min(1,Math.abs(v)/scale)*.32)+')">'+pp(v)+'</span>';
}
function rankAt(k,p){
 const value=currentYoY(k,p),sample=[];
 for(let n=1;n<=10;n++){
  let x=currentYoY(k,M.shift(p,-12*n));if(x!==null)sample.push(x);
 }
 if(value===null||sample.length<5)return null;
 return 100*sample.reduce((s,x)=>s+(x<value?1:x===value ? .5 : 0),0)/sample.length;
}
function dashboard(p){
 const specs=monitor.filter(([k])=>meta(market,P+k));
 const urlFor=(k,t)=>'index.html?view='+t+'&period='+p+'&metric='+k;
 const findings=['sales_area','investment','funding'].map(k=>{
  const [,label,t]=specs.find(r=>r[0]===k);
  const v=currentYoY(k,p),d=change(k,p);
  const note=d===null?'无可比上月':Math.abs(d)<.05?'与上月同比基本持平':(v<0&&v-d<0?'降幅'+(d>0?'收窄':'扩大'):'同比增速'+(d>0?'上升':'下降'))+fmt(Math.abs(d))+' 个百分点';
  return '<a href="'+urlFor(k,t)+'"><small>'+label+' · 当期同比</small><strong>'+span(v)+'</strong><small>'+note+'</small></a>';
 });
 const changes=specs.filter(([k])=>k!=='inventory'&&change(k,p)!=null).sort(([a],[b])=>Math.abs(change(b,p))-Math.abs(change(a,p)));
 const flag=changes.length?'<div class="watch">流量指标同比变动最大　'+changes.slice(0,2).map(([k,l,t])=>'<a href="'+urlFor(k,t)+'">'+l+' '+delta(change(k,p))+'</a>').join('　')+'</div>':'';
 const history=range(p,7).filter(q=>M.mm(q)!==1).slice(-6);
 const cells=specs.map(([k,l,t])=>{
  const row=seriesMap(k).get(p),stock=k==='inventory',v=stock?row?.value:monValue(k,p),rank=rankAt(k,p);
  const title='<a href="'+urlFor(k,t)+'">'+(k.includes('_residential')||k.startsWith('funding_')?'└ ':'')+l+'</a>';
  if(state.heat)return [title,...history.map(q=>heat(state.heat==='delta'?change(k,q):currentYoY(k,q),state.heat==='delta'?10:30))];
  return [title,fmt(v)+' '+E(meta(market,P+k).unit),span(currentYoY(k,p)),heat(change(k,p)),stock?'—':pct(moving(k,p,3)),stock?'—':pct(row?.yoy),rank==null?'—':fmt(rank,0)+'%'];
 });
 const headings=state.heat?['指标',...history.map(periodName)]:['指标','当期值','当期同比','较上月变化 (百分点)','近3月同比','官方累计同比','同期分位'];
 return '<div class="pulse">'+findings.join('')+'</div>'+flag+
 '<div class="matrix">'+panel(state.heat?'近六期变化':'全国市场监测',state.heat?(state.heat==='delta'?'同比较上月变化 · 百分点':'当期同比 · %')+'　青色为正，橙色为负，颜色深浅表示幅度':'点击指标查看趋势与原文 · 期末待售面积采用官方期末值及同比',
 table(headings,cells),'当期及近3月同比按公布量推算，近3月为合计值同比。1—2月合并，跨合期无法拆分时留空。同期分位按当期同比在此前最多10年同月中的位置计算，少于5年不列。')+'</div>';
}
function comparePanel(p){
 const choices=market.indicators.filter(a=>a.additive&&a.code.startsWith(P)).map(a=>[a.code.slice(P.length),a.name]);
 const chosen=[...new Set([state.line1||'sales_area',state.line2??'sales_value',state.line3,state.line4].filter(Boolean))];
 const list=range(p,Number(state.window||36)).filter(q=>M.mm(q)!==1&&q>=periods(market)[0]);
 const mode=state.transform||'current';
 const transform=(k,q)=>mode==='official'?M.n(seriesMap(k).get(q)?.yoy):mode==='rolling'?moving(k,q,3):mode==='index'?monValue(k,q):currentYoY(k,q);
 const base=list.find(q=>chosen.every(k=>monValue(k,q)>0));
 const lines=chosen.map(k=>({name:meta(market,P+k).name,data:list.map(q=>({p:q,v:mode==='index'?(!base||q<base?null:M.ratio(monValue(k,q),monValue(k,base),100)):transform(k,q)}))}));
 const options=[['current','当期同比（推算）'],['rolling','近3月合计同比'],['official','官方累计同比'],['index','共同首期 = 100']];
 const fields=[1,2,3,4].map((i)=>select('line'+i,'指标 '+i,i===1?choices:[['','不添加'],...choices],state['line'+i]??['','sales_area','sales_value','',''][i])).join('');
 const labels=['月份',...lines.map(l=>l.name)];
 const values=list.map((q,i)=>[periodName(q),...lines.map(l=>l.data[i].v)]);
 const html='<div class="filters compare">'+fields+select('transform','口径',options,mode)+select('window','窗口',[[12,'近1年'],[36,'近3年'],[60,'近5年'],[144,'全部历史']],state.window||36)+'<button id="compareCsv">导出对比 CSV</button></div>'+
 chart('指标对比 · '+options.find(a=>a[0]===mode)[1],(mode==='index'?(base?'基期 '+periodName(base):'无共同正值基期'):'截至 '+periodName(p))+' · 1—2月为合计值，未季调；缺失处断线',lines,mode==='index'?'指数':'%',false,true)+
 '<details class="foldout"><summary>对比数据明细</summary>'+table(labels,values.slice().reverse().map(([q,...vs])=>[q,...vs.map(v=>fmt(v,2))]))+'</details>';
 return {html,bind(){
 const root=$('compareBox');
 root.querySelectorAll('select').forEach(el=>el.onchange=()=>{state[el.id]=el.value;updateCompare(p);$(el.id).focus({preventScroll:true})});
 const btn=$('compareCsv');btn.onclick=()=>exportCSV('全国对比_'+mode+'_'+p+'.csv',labels,values);
 }};
}
function updateCompare(p){
 const block=comparePanel(p);$('compareBox').innerHTML=block.html;block.bind();
}
// A short reading of published observations. No causal or predictive inference.
const reportDate=q=>M.yr(q)+'年'+(M.mm(q)===2?'1—2':M.mm(q))+'月';
function reading(k,p){
 const rate=currentYoY(k,p),move=change(k,p);
 const direction=x=>x==null?null:Math.abs(x)<.05?0:Math.sign(x);
 const sign=direction(rate),step=direction(move);
 const last=M.mm(p)>3?currentYoY(k,M.shift(p,-1)):null;
 let phrase=sign===null?'缺少同期基数':sign===0?'同比基本持平':sign>0?'同比增长':'同比下降';
 if(sign&&step!==null){
  if(!step)phrase='同比增速基本不变';
  else if(direction(last)===sign)phrase=(sign>0?'增幅':'降幅')+(step===sign?'扩大':'收窄');
  else if(direction(last)===-sign)phrase=sign>0?'同比由降转增':'同比由增转降';
 }
 return {rate,move,step,sign,last,phrase};
}
function briefHeadline(p){
 const a=reading('sales_area',p),v=reading('sales_value',p),i=reading('investment',p),s=reading('starts',p),f=reading('funding',p);
 const down=r=>r.sign===-1,up=r=>r.sign===1;
 const opposite=(x,y)=>x.step&&y.step&&x.step!==y.step;
 if(a.sign===null)return ['新房销售缺少上年同期数据，暂不判断同比走势',''];
 let lead='新房销售面积'+a.phrase;
 if(down(a)&&down(v)&&opposite(a,v)&&a.last<0&&v.last<0)
  lead+= '，销售额'+v.phrase;
 else if(a.sign*v.sign<0)lead='新房销售面积'+(up(a)?'同比增长':'同比下降')+'，销售额'+(up(v)?'同比增长':'同比下降');
 else if([a,i,f].every(down))lead='新房销售面积、开发投资和到位资金均同比下降';
 else if([a,i,f].every(up))lead='新房销售面积、开发投资和到位资金均同比增长';
 else if(a.sign*i.sign<0)lead+='，开发投资'+(up(i)?'同比增长':'同比下降');
 let context='';
 if(down(a)&&down(i)&&down(s)&&down(f)){
  if(a.last<0&&i.last<0&&s.last<0&&i.step>0&&s.step<0)
   lead='新房销售仍弱，投资降幅收窄但新开工降幅扩大';
  else if(a.last<0&&a.step>0&&i.step<0)lead='销售面积降幅收窄，开发投资同比增速回落';
  else if(a.last<0&&a.step<0&&s.last<0&&s.step<0)lead='新房销售与新开工面积降幅双双扩大';
 }
 if(f.sign!==null)context='房企到位资金同比 '+pct(f.rate)+'。';
 return [lead,context];
}
function briefEvidence(p,keys){
 const prev=M.shift(p,-1);
 const data=keys.map(k=>{
  const a=meta(market,P+k),row=seriesMap(k).get(p),r=reading(k,p);
  return [E(a.name),fmt(monValue(k,p))+' '+E(a.unit),span(r.rate),span(r.last),span(row?.yoy),link(row?.source,'原文')];
 });
 return table(['指标','当期推算值','当期同比','上月同比','官方累计同比','出处'],data)+
 '<p class="proof-note">'+(keys[0]==='sales_area'&&moving('sales_area',p,3)!==null?'近三个月同比按当期合计值与上年同期合计值计算。':'')+(M.mm(p)<=3?'1—2月合并发布，无法比较相邻单月。':'上月为 '+reportDate(prev)+'。')+' 推算同比按公布绝对量计算，与官方可比口径可能不同。</p>';
}
function briefRow(tag,title,line,proof,href){
 return '<details class="brief-row"><summary><b>'+E(tag)+'</b><span><strong>'+E(title)+'</strong><small>'+E(line)+'</small></span><span class="proof-action">依据</span></summary><div class="proof">'+proof+'<a href="'+E(href)+'">查看专题与历史趋势 →</a></div></details>';
}
function priceReading(p){
 const m=prices?.months.find(r=>r.period===p);
 if(!m)return '';
 const previous=prices.months.find(r=>r.period===M.shift(p,-1));
 const counts=q=>[0,3].map(j=>M.priceBreadth(q.values,j));
 const [n,o]=counts(m);
 if(n.total!==70||o.total!==70)return '';
 const old=previous?counts(previous):[];
 const d=old.map((r,i)=>[n,o][i].up-r.up);
 let title='新房和二手住宅价格表现分化';
 if(d.length)title=d.every(x=>x<0)?'新房和二手住宅价格上涨的城市均减少':d.every(x=>x>0)?'新房和二手住宅价格上涨的城市均增加':d.every(x=>x===0)?'两类住宅价格上涨城市数均与上月相同':'两类住宅价格上涨城市数变化不同步';
 else title=n.up===o.up?'两类住宅价格上涨城市数相同':(n.up>o.up?'新房':'二手住宅')+'价格上涨的城市更多';
 const proof=table(['70城环比','上涨','持平','下降','上月上涨'],[n,o].map((r,i)=>[i?'二手住宅':'新建商品住宅',r.up,r.flat,r.down,old[i]?.up??'—']))+
  '<p class="proof-note">按城市计数，不代表全国加权房价。'+link(m.source)+'</p>';
 return briefRow('房价',title,'70城中，新房价格环比上涨 '+n.up+' 城，二手住宅上涨 '+o.up+' 城。',proof,'index.html?view=price&period='+p);
}
function marketBrief(p){
 const [title,context]=briefHeadline(p);
 function row(tag,topic,items){
  const rs=items.map(([k,name])=>({...reading(k,p),name,k}));
  const available=rs.filter(r=>r.sign!==null);
  let phrase=available.length?available.map(r=>r.name+r.phrase).join('，'):'缺少上年同期数据';
  const [a,b]=rs;
  if(a.sign&&b.sign&&a.sign===b.sign&&a.step&&b.step&&a.step!==b.step&&a.last*a.rate>0&&b.last*b.rate>0){
   if(tag==='需求'&&a.sign<0&&a.step<0)phrase='销售面积降幅扩大，销售额降幅收窄';
   if(tag==='供给'&&a.sign<0&&a.step>0)phrase='投资降幅收窄，新开工尚未同步改善';
   if(tag==='资金'&&a.sign<0&&a.step>0)phrase='定金及预收款降幅收窄，按揭回款降幅扩大';
  }
  const line=available.length?available.map(r=>r.name+'同比 '+pct(r.rate)).join('，')+'。':'仅列已发布的当期值和官方累计同比。';
  return briefRow(tag,phrase,line,briefEvidence(p,tag==='资金'?['funding',...rs.map(r=>r.k)]:rs.map(r=>r.k)),'index.html?view='+topic+'&period='+p+'&metric='+items[0][0]);
 }
 const rolling=moving('sales_area',p,3);
 const sales=reading('sales_area',p);
 const note=rolling==null?'新建商品房销售面积同比 '+pct(sales.rate)+'。': '近三个月新建商品房销售面积合计同比 '+pct(rolling)+'。';
 const line=sales.rate==null?'本期可从官方累计数据观察销售表现。': note;
 const fund=reading('funding',p);
 const focusText=sales.sign===null?'上年同期基数不足，先核对官方累计同比。':sales.step<0&&sales.sign===-1?'下期关注销售面积降幅能否收窄，以及房企销售回款是否同步改善。':fund.sign===-1?'下期关注定金及预收款、个人按揭贷款能否带动到位资金降幅收窄。':'下期对照销售、回款与新开工变化，观察三者是否同步。';
 return '<article class="brief"><header><h2>'+E(title)+'</h2><p>'+E(line+context)+'</p></header>'+
 row('需求','demand',[['sales_area','销售面积'],['sales_value','销售额']])+
 '<div id="priceReading">'+priceReading(p)+'</div>'+
 row('供给','development',[['investment','开发投资'],['starts','新开工面积']])+
 row('资金','funding',[['funding_deposits','定金及预收款'],['funding_mortgages','个人按揭贷款']])+
 '<footer>'+focusText+'</footer></article>'+
 '<p class="brief-source">国家统计局 · 全国当期同比按公布值推算，1—2 月合并。点击各行查阅依据。'+link(seriesMap('sales_area').get(p)?.source,'市场原文')+'</p>';
}
function marketOverview(){
 const ps=periods(market),p=state.p??ps.at(-1);state.p=p;
 const tools=state.screen==='tools';
 $('title').closest?.('.wrap')?.classList.toggle('reading',!tools);
 head(tools?'市场数据分析':'房地产形势简报','',reportDate(p));
 const dates=select('p','统计期',ps.slice().reverse().map(x=>[x,reportDate(x)]),p);
 controls(dates+'<a href="index.html?view=views" style="font-size:14px;font-weight:600">机构观点对照 →</a><button id="switchView">'+(tools?'← 返回形势简报':'数据分析与图表 →')+'</button>'+
  (tools?select('heat','监测视图',[['','核心指标'],['level','同比热力图'],['delta','边际变化热力图']],state.heat||''):''),
  (id,v)=>{state[id]=v;marketOverview()});
 $('switchView').onclick=()=>{state.screen=tools?'brief':'tools';marketOverview()};
 const nav='<nav class="shortcut">'+marketTopics.map(([name,,href])=>'<a href="'+href+'&period='+p+'">'+name+' →</a>').join('')+'</nav>';
 if(!tools){
  $('content').innerHTML=marketBrief(p)+nav;
  return;
 }
 let out=nav+dashboard(p);
 out+=sectionLabel('多指标比较')+'<div id="compareBox"></div>';
 out+=sectionLabel('关键趋势')+'<div class="charts">'+relation(['sales_area','secondhand_area'],p,'新房销售与二手房网签')+relation(['sales_area','starts','investment'],p,'需求与开发')+'</div>';
 out+=sectionLabel('进一步研究')+topicGrid([['市场与金融联动','成交、投资与按揭贷款、开发贷关系','index.html?view=report'],['原始指标查询','所有细分物业、历史数据及 CSV 导出','market-detail.html#overview'],['二手房交易','已采集的全国二手房数据','market-detail.html#secondhand']]);
 $('content').innerHTML=out;updateCompare(p);
}
function relation(keys,p,title){
 return chart(title,'近36个月 · 当期同比推算，1—2月合并，口径各自独立',keys.map(k=>({name:meta(market,P+k).name,data:range(p,36).filter(q=>M.mm(q)!==1).map(q=>({p:q,v:currentYoY(k,q)}))})),'%',false,true);
}
function amountEffects(a,v,oldA,oldV){
 if(![a,v,oldA,oldV].every(x=>M.n(x)>0))return null;
 const volume=M.growth(a,oldA),price=M.growth(v/a,oldV/oldA);
 return [volume,price,volume*price/100,M.growth(v,oldV)];
}
function drivers(topic,p,code){
 const prev=M.shift(p,-12);
 if(topic==='demand'){
  if(code==='secondhand_area')return relation(['sales_area','secondhand_area'],p,'新房销售与二手房网签');
  const byType=['','_residential','_office','_commercial'].map((suffix,i)=>{
   const a='sales_area'+suffix,v='sales_value'+suffix;
   const x=monValue(a,p),y=monValue(v,p),price=M.ratio(y,x,10000);
   return [['商品房','└ 住宅','└ 办公楼','└ 商业营业用房'][i],fmt(x),span(currentYoY(a,p)),fmt(y),span(currentYoY(v,p)),fmt(price,0),span(M.growth(price,M.ratio(monValue(v,prev),monValue(a,prev),10000)))];
  });
  const suffix=code.replace(/^sales_(area|value)/,''),a='sales_area'+suffix,v='sales_value'+suffix;
  const effects=amountEffects(monValue(a,p),monValue(v,p),monValue(a,prev),monValue(v,prev));
  return panel('新房量价对照',periodName(p)+' · 当期推算，面积为万平方米，金额为亿元，均价为元/平方米',table(['用途','面积','面积同比','销售额','金额同比','均价','均价同比'],byType))+
   panel((suffix?meta(market,P+a).name.split('·').at(-1):'新建商品房')+'销售额同比拆解','以去年同期为基准 · 面积贡献 + 均价贡献 + 交互项 = 销售额同比',effects?table(['面积贡献（百分点）','均价贡献（百分点）','交互项（百分点）','销售额同比'],[effects.map((v,i)=>i===3?span(v):pp(v))]):info('缺少可比量价数据，暂不拆解。'),'成交均价按销售额除以销售面积推算，受成交结构影响，不能替代同质房价指数。');
 }
 if(topic==='development'){
  const ratios=['','_residential'].map(s=>{
   const starts=seriesMap('starts'+s),sales=seriesMap('sales_area'+s);
   const value=q=>M.ratio(M.windowTotal(starts,q,12),M.windowTotal(sales,q,12));
   return [s?'住宅':'全部房屋',fmt(M.windowTotal(starts,p,12)),fmt(M.windowTotal(sales,p,12)),fmt(value(p),2),fmt(value(prev),2)];
  });
  return panel('新开工与销售规模','滚动12个月 · 万平方米',table(['范围','新开工','新房销售','开工 / 销售','上年同期比值'],ratios),'开工与销售的项目范围及时间不同，该比值不等于库存变化。')+relation(['sales_area','starts','completions','investment'],p,'销售与开发进度');
 }
 if(topic==='funding'){
  const base=monValue('funding',prev);
  const rows=groups.funding[2].slice(1).map(k=>{
   const x=monValue(k,p),y=monValue(k,prev);
   return [E(meta(market,P+k).name.split('·').at(-1)),fmt(x),fmt(y),fmt(diff(x,y)),pp(M.ratio(diff(x,y),base,100))];
  });
  return panel('哪些来源影响到位资金增速？','当期金额 · 亿元，贡献按分项同比增减额除以上年同期到位资金总额计算',table(['来源','本期','上年同期','增减额','贡献（百分点）'],rows),'仅列已披露分项，贡献之和可能与总增速不同。')+relation(['funding','funding_deposits','funding_mortgages'],p,'房企资金与销售回款');
 }
 return '';
}
function priceGrid(d,p,j,label,basis,visible){
 const months=range(p,12).filter(q=>q>=d.months[0].period);
 const monthly=new Map(d.months.map(m=>[m.period,m]));
 const grid=visible.map(({c})=>{
  const i=d.cities.indexOf(c),value=q=>diff(monthly.get(q)?.values[i]?.[j],100);
  const x=value(p),y=value(M.shift(p,-1));
  let count=0;
  for(let q=p;q>=d.months[0].period&&x&&Math.sign(value(q))===Math.sign(x);q=M.shift(q,-1))count++;
  const flip=y===null||x===null?'—':x*y<0?(x>0?'负转正':'正转负'):x===0?'持平':(x>0?'正':'负')+count+'期';
  return [E(c),flip,...months.map(q=>heat(value(q),basis==='环比'?1:8))];
 });
 return '<div class="matrix price-grid">'+panel(label+'价格变化 · '+visible.length+'城',basis+'（%） · 青色上涨，橙色下降，按本期从高到低排序。连续期数仅统计已覆盖月份。',table(['城市','方向',...months.map(q=>q.slice(2))],grid))+'</div>';
}
function cityPhase(p,cs,find){
 const old=state.segment==='old',kind=old?'二手房':'新房',k=old?'cric_old_area':'cric_new_area';
 const points=cs.map(c=>({c,x:M.n(find(k,p,c)?.yoy),y:M.n(find(old?'nbs_old_yoy':'nbs_new_yoy',p,c)?.value)}));
 const valid=points.filter(r=>r.x!==null&&r.y!==null);
 const max=a=>Math.max(1,...valid.map(r=>Math.abs(r[a])))*1.3;
 const X=max('x'),Y=max('y');
 let plot='<svg viewBox="0 0 480 254" role="img" aria-label="成交面积同比与房价同比四象限"><rect x="32" y="18" width="416" height="208" fill="#f4f7fb"/><rect x="240" y="18" width="208" height="104" fill="#e3f4f0"/><rect x="32" y="122" width="208" height="104" fill="#fff1e8"/><path d="M32 122H448 M240 18V226" stroke="#95aabd"/><g font-size="11" fill="#496174"><text x="245" y="13">房价同比 +'+fmt(Y)+'%</text><text x="245" y="240">−'+fmt(Y)+'%</text><text x="32" y="240">−'+fmt(X)+'%</text><text text-anchor="end" x="448" y="240">成交同比 +'+fmt(X)+'%</text></g>';
 const used=[];
 valid.forEach(({c,x,y},i)=>{
  const a=240+208*x/X,b=122-104*y/Y;
  let t=b-10;
  for(const offset of [-10,18,-27,35,-44,52]){
   if(b+offset>=15&&b+offset<=224&&!used.some(([xx,yy])=>Math.abs(xx-a)<36&&Math.abs(yy-b-offset)<15)){t=b+offset;break}
  }
  used.push([a,t]);
  plot+='<circle cx="'+a+'" cy="'+b+'" r="5" fill="'+palette[i]+'"><title>'+E(c)+' 量 '+pct(x)+' 价 '+pct(y)+'</title></circle><text x="'+a+'" y="'+t+'" text-anchor="middle" font-size="12" fill="#16354d">'+E(c)+'</text>';
 });
 const row=points.map(({c,x,y})=>[E(c),span(x),span(y),x===null||y===null?'缺数据':'量'+(x>0?'升':x<0?'降':'平')+'价'+(y>0?'升':y<0?'降':'平')]);
 return panel(kind+'量价关系 · '+p,'克而瑞成交面积同比 × 国家统计局住宅价格同比 · '+valid.length+'/4 城可比',
 '<div class="phase-plane">'+(valid.length?plot+'</svg>':info('本月无成对观测。'))+table(['城市','成交同比','房价同比','表现'],row)+'</div>','成交与价格来自不同样本，仅观察方向。缺少任一同比时不绘点，不用其他来源替补。');
}
function financeOverview(){
 const d=finance,ps=periods(d),p=state.p??ps.at(-1);state.p=p;
 head('房地产金融总览','观察房地产信贷、居民融资和住房融资成本；各指标按真实统计期展示',p+' 截止统计期');
 controls(select('p','截止期',ps.slice().reverse().map(x=>[x,x]),p),(id,v)=>{state[id]=v;financeOverview()});
 const specs=['pbc_re_total','pbc_household_long','pbc_lpr_5y','pbc_gjj_loan_balance'];
 const breakdown=['pbc_re_mortgage','pbc_re_development'].map(k=>{
  const r=M.latestAt(rows(d,k),p);
  return '<br>└ '+E(meta(d,k).name)+' '+fmt(r?.value,2)+' 亿元 · '+E(M.key(r?.period??'—'));
 }).join('');
 let out=sectionLabel('核心指标')+'<div class="cards overview-metrics finance-summary">' +specs.map(k=>{let a=meta(d,k),r=M.latestAt(rows(d,k),p);return card(a.name,fmt(r?.value,2),a.unit,E(M.key(r?.period??'—'))+' · '+E(({period_end:'期末余额',annual:'全年',monthly:'月度',quarterly:'季度',ytd:'年内累计'})[a.time_basis]||a.time_basis)+'<br>官方同比 '+span(r?.yoy)+(k==='pbc_re_total'?breakdown:''))}).join('')+'</div><p class="coverage-note">季度、月度和年度数据按各自发布频率展示，余额净变化不是新增发放。</p>';
 out+=sectionLabel('金融研究专题')+topicGrid([['房地产信贷','房地产贷款、开发贷款、个人住房贷款','index.html?view=finance&topic=loan&period='+p],['居民信贷','居民贷款、存款和中长期信贷','index.html?view=finance&topic=household&period='+p],['住房融资成本','LPR及个人住房贷款利率','index.html?view=finance&topic=rate&period='+p],['住房公积金','贷款余额、缴存、提取及发放','index.html?view=finance&topic=gjj&period='+p]]);
 const s=(k,title)=>{const a=meta(d,k);return chart(title,'截至选定统计期近60个月',[{name:a.name,data:rows(d,k).filter(r=>M.key(r.period)<=p&&M.key(r.period)>=M.shift(p,-59)).map(r=>({p:M.key(r.period),v:r.value}))}],a.unit)};
 out+=sectionLabel('关键趋势')+'<div class="charts">'+s('pbc_re_mortgage','个人住房贷款余额')+s('pbc_lpr_5y','5年以上LPR')+'</div>';
 out+=sectionLabel('进一步研究')+topicGrid([['政策效果分析','研究政策前后变化与情景测算','finance.html#policy'],['市场与金融联动','共同季度指标的联动趋势','index.html?view=report'],['金融原始数据','指标对比与历史覆盖','finance.html#coverage']]);
 $('content').innerHTML=out;
}

if(document.addEventListener){
 document.addEventListener('pointermove',e=>{
  const plot=e.target.closest('.plot[data-values]');
  if(!plot)return;
  const svg=plot.querySelector('svg'),screen=svg.getScreenCTM();
  if(!screen)return;
  const values=JSON.parse(plot.dataset.values),x=(e.clientX-screen.e)/screen.a;
  const i=Math.max(0,Math.min(values.length-1,Math.floor((x-76)*values.length/530)));
  const line=plot.querySelector('.tracker'),xx=76+(i+.5)*530/values.length;
  line.setAttribute('x1',xx);line.setAttribute('x2',xx);line.setAttribute('visibility','visible');
  const readout=plot.querySelector('output');readout.hidden=false;readout.textContent=values[i];
 });
 document.addEventListener('pointerout',e=>{
  const plot=e.target.closest('.plot[data-values]');
  if(!plot||(e.relatedTarget instanceof Node&&plot.contains(e.relatedTarget)))return;
  plot.querySelector('output').hidden=true;plot.querySelector('.tracker').setAttribute('visibility','hidden');
 });
}
async function init(){
 try{
  if(view==='price'){await readPrices();const q=query.get('period');if(prices.months.some(m=>m.period===q))state.p=q;priceRender();if(q&&!state.p?.startsWith(q))$('content').insertAdjacentHTML('afterbegin',info('所选月份不在价格样本内，已展示最近可得期。'))}
  else if(view==='city'){if(officialCityPage||query.get('mode')==='official'){await readCities();cityLocalRender()}else{comparable=await getJson('data/city-comparable.json');try{prices=await getJson('data/city-price.json')}catch{}cityRender()}}
  else if(view==='finance'){await readFinance();const p=query.get('period');if(periods(finance).includes(p))state.p=p;if(activeTopic){state.financeTopic=activeTopic;financeRender()}else financeOverview()}
  else if(view==='report'){await Promise.all([readMarket(),readFinance()]);try{await readPrices()}catch{}reportRender()}
  else{await readMarket();const p=query.get('period');if(periods(market).includes(p))state.p=p;if(view==='market'){
   marketOverview();
   readPrices().then(()=>{const slot=$('priceReading');if(slot&&!slot.querySelector('details[open]'))slot.innerHTML=priceReading(state.p)}).catch(()=>{});
  }else{state.metric=query.get('metric');marketRender()}}
 }catch(e){$('error').classList.remove('hidden');$('error').textContent='数据读取失败：'+e.message+'。请稍后刷新重试。';$('content').innerHTML=sectionLabel('可独立访问的数据专题')+topicGrid(marketTopics.filter(x=>x[2].includes('view=price')||x[2].includes('view=city')));$('stamp').textContent='暂不可用'}
}
if(view==='views'){
 const script=document.createElement('script');
 script.src='opinions.js';
 script.onerror=()=>{$('content').innerHTML=info('观点模块加载失败，请刷新重试。')};
 document.head.append(script);
}else init();


