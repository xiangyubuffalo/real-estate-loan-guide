'use strict';
const $=id=>document.getElementById(id), P=PolicyAnalysis;
const API='https://china-real-estate-api.onrender.com/api/v1';
const esc=x=>String(x??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const fmt=x=>P.num(x)===null?'—':Number(x).toLocaleString('zh-CN',{maximumFractionDigits:2});
const link=(u,label='原文')=>{try{let a=new URL(u);return ['https:','http:'].includes(a.protocol)&&/(^|\.)gov\.cn$/.test(a.hostname)?'<a href="'+esc(a.href)+'" target="_blank" rel="noopener noreferrer">'+esc(label)+'</a>':'—'}catch{return '—'}};
const basisNames={period_end:'期末余额',monthly:'月度',quarterly:'季度',annual:'年度',ytd:'年内累计'};
const palette=['#146b87','#c67a32'];let all=[],meta=new Map(),groups={},market=null,group='loan',shown=[],policyShown=null,policyExport=null,charts=new Map();
const options=(el,a)=>el.innerHTML=a.map(([k,v])=>'<option value="'+esc(k)+'">'+esc(v)+'</option>').join('');
const get=async path=>{const r=await fetch(API+path,{signal:AbortSignal.timeout(100000)});if(!r.ok)throw Error('API '+r.status);return r.json()};
const metric=(code)=>meta.get(code);
const rows=(code)=>all.filter(r=>r.code===code).sort((a,b)=>a.period.localeCompare(b.period));
function frequency(code){return code.startsWith('pbc_gjj_')?12:code.startsWith('pbc_re_')||['pbc_mortgage_rate','pbc_mortgage_rate_monthend'].includes(code)?3:1}
const fmtPeriod=(p,f)=>f===12?p.slice(0,4):f===3?p.slice(0,4)+' Q'+Math.ceil(Number(p.slice(5,7))/3):p.slice(0,7);
function card(title,value,note,unit=''){return '<div class="card"><div class="label">'+esc(title)+'</div><div class="value">'+esc(value)+' <span class="unit">'+esc(unit)+'</span></div><small>'+esc(note)+'</small></div>'}
function navigate(){
 const target=location.hash==='#policy'?'policy':location.hash==='#coverage'?'coverage':'fin';
 for(const id of ['fin','policy','coverage'])$(id).classList.toggle('hidden',id!==target);
 for(const [id,v] of [['nav-fin','fin'],['nav-pol','policy'],['nav-cov','coverage']])$(id).classList.toggle('active',target===v);
 const names={fin:['房地产金融','全国信贷与利率 · 官方历史数据'],policy:['政策效果分析','事件前后对照 · 可复现的描述性分析'],coverage:['数据覆盖','指标覆盖明细 · 官方出处和缺失']};
 $('crumb').textContent=names[target][0];$('page-title').textContent=names[target][0];$('page-subtitle').textContent=names[target][1];
 if(target==='fin')renderFinance();if(target==='policy')renderPolicy();if(target==='coverage')renderCoverage();
}
function assignGroup(g){
 group=g;for(const b of $('tabs').querySelectorAll('button'))b.classList.toggle('active',b.dataset.group===g);
 options($('indicator'),groups[g].map(c=>[c,metric(c).name]));
 const preferred={loan:'pbc_re_total',hh:'pbc_household_long',rate:'pbc_lpr_5y',gjj:'pbc_gjj_loan_issuance'}[g];
 if(groups[g].includes(preferred))$('indicator').value=preferred;
 updateCompare();renderFinance();
}
function updateCompare(){
 const c=$('indicator').value,m=metric(c);if(!m)return;
 const prior=$('compare').value;
 options($('compare'),[['','不对比'],...groups[group].filter(k=>k!==c&&metric(k).unit===m.unit&&frequency(k)===frequency(c)&&metric(k).time_basis===m.time_basis).map(k=>[k,metric(k).name])]);
 if([...$('compare').options].some(o=>o.value===prior))$('compare').value=prior;
}
function renderFinance(){
 if(!all.length||$('fin').classList.contains('hidden'))return;
 const c=$('indicator').value,m=metric(c);if(!m)return;
 const compare=$('compare').value,year=Number($('start').value),mode=$('mode').value,unit=mode==='yoy'?'%':m.unit;
 const selected=[c,...(compare?[compare]:[])];
 const cards={loan:['pbc_re_total','pbc_re_development','pbc_re_mortgage'],hh:['pbc_household','pbc_household_long','pbc_household_deposits'],rate:['pbc_lpr_5y','pbc_lpr_1y','pbc_mortgage_rate_monthend'],gjj:['pbc_gjj_loan_issuance','pbc_gjj_deposit','pbc_gjj_loan_balance']}[group];
 $('summary').innerHTML=cards.map(k=>{const mt=metric(k),r=rows(k).at(-1);return card(mt?.name??k,fmt(r?.value),r?'最新 '+fmtPeriod(r.period,frequency(k)):'无官方数据',mt?.unit)}).join('');
 const series=selected.map(k=>({name:metric(k).name,frequency:frequency(k),data:rows(k).filter(r=>Number(r.period.slice(0,4))>=year).map(r=>({x:P.monthKey(r.period),y:P.num(r[mode]),label:fmtPeriod(r.period,frequency(k)),source:r.source}))}));
 $('chart-desc').textContent=m.name+' · '+unit+' · '+(basisNames[m.time_basis]??m.time_basis);
 $('fin-note').textContent=(m.description||'')+' 缺失字段不补零；同单位、同频率、同统计口径指标才提供对比。'+(mode==='yoy'?'仅展示原文披露的同比，不从跨口径数值推算。':'');
 legend('legend',series);plot('chart','chart-tip',series,unit);
 shown=all.filter(r=>selected.includes(r.code)&&Number(r.period.slice(0,4))>=year).sort((a,b)=>b.period.localeCompare(a.period)||a.code.localeCompare(b.code));
 $('row-count').textContent=shown.length+' 条';$('history').innerHTML=shown.map(r=>'<tr><td>'+esc(fmtPeriod(r.period,frequency(r.code)))+'</td><td class="text">'+esc(metric(r.code).name)+'</td><td>'+fmt(r.value)+' '+esc(metric(r.code).unit)+'</td><td>'+fmt(r.yoy)+(P.num(r.yoy)===null?'':'%')+'</td><td class="text">'+esc(r.basis??basisNames[metric(r.code).time_basis])+'</td><td class="text">'+link(r.source,'官方原文')+(r.previous_sources||[]).map((s,i)=>' · '+link(s,'差分依据'+(i+1))).join('')+'<div class="muted">'+esc(r.published??'')+' · v'+esc(r.version_no??'1')+'</div></td></tr>').join('')||'<tr><td colspan="6">该时间范围无数据</td></tr>';
}
function legend(id,series){$(id).innerHTML=series.map((s,i)=>'<span><i style="background:'+palette[i]+'"></i>'+esc(s.name)+'</span>').join('')}
function plot(id,tipId,series,unit,event=null){
 const canvas=$(id),tip=$(tipId);if(!canvas.clientWidth)return;
 const data=series.flatMap(s=>s.data.filter(p=>p.y!==null));
 const w=canvas.clientWidth,h=canvas.clientHeight||300,dpr=window.devicePixelRatio||1;
 canvas.width=Math.round(w*dpr);canvas.height=Math.round(h*dpr);const ctx=canvas.getContext('2d');ctx.scale(dpr,dpr);
 ctx.clearRect(0,0,w,h);ctx.font='11px system-ui';ctx.fillStyle='#64748b';
 if(!data.length){ctx.textAlign='center';ctx.fillText('所选口径暂无有效数据',w/2,h/2);charts.delete(id);return}
 const xs=series.flatMap(s=>s.data.map(p=>p.x));let minX=Math.min(...xs),maxX=Math.max(...xs);if(minX===maxX){minX-=1;maxX+=1}
 let lo=Math.min(...data.map(p=>p.y)),hi=Math.max(...data.map(p=>p.y));if(lo===hi){lo-=Math.max(Math.abs(lo)*.1,1);hi+=Math.max(Math.abs(hi)*.1,1)}
 const pad=(hi-lo)*.08;lo-=pad;hi+=pad;
 const l=82,r=w-22,t=22,b=h-36,X=x=>l+(x-minX)/(maxX-minX)*(r-l),Y=y=>b-(y-lo)/(hi-lo)*(b-t);
 ctx.textAlign='right';ctx.strokeStyle='#e1e8ef';ctx.lineWidth=1;
 for(let k=0;k<=4;k++){const y=lo+(hi-lo)*k/4,cy=Y(y);ctx.beginPath();ctx.moveTo(l,cy);ctx.lineTo(r,cy);ctx.stroke();ctx.fillText(fmt(y),l-8,cy+4)}
 ctx.textAlign='center';const step=Math.max(1,Math.ceil((maxX-minX)/Math.max(2,Math.floor((r-l)/85))));
 for(let x=Math.ceil(minX);x<=maxX;x+=step)ctx.fillText(P.keyLabel(x),X(x),h-13);
 if(event!==null&&event>=minX&&event<=maxX){ctx.strokeStyle='#929ba8';ctx.setLineDash([5,4]);ctx.beginPath();ctx.moveTo(X(event),t);ctx.lineTo(X(event),b);ctx.stroke();ctx.setLineDash([]);ctx.fillText('政策事件',X(event),12)}
 series.forEach((s,i)=>{ctx.strokeStyle=palette[i];ctx.fillStyle=palette[i];ctx.lineWidth=2.3;ctx.setLineDash(s.dashed?[5,4]:[]);let prev=null;for(const p of s.data){if(p.y===null){prev=null;continue}if(prev&&p.x-prev.x<=(s.frequency||1)){ctx.beginPath();ctx.moveTo(X(prev.x),Y(prev.y));ctx.lineTo(X(p.x),Y(p.y));ctx.stroke()}ctx.beginPath();ctx.arc(X(p.x),Y(p.y),s.data.length>70?1.8:3,0,2*Math.PI);ctx.fill();prev=p}ctx.setLineDash([])});
 charts.set(id,{series,unit,X,Y,minX,maxX,l,r});canvas.onmousemove=e=>{const m=charts.get(id);if(!m)return;const x=e.offsetX;let hit=m.series.flatMap(s=>s.data.filter(p=>p.y!==null).map(p=>({...p,name:s.name}))).sort((a,b)=>Math.abs(X(a.x)-x)-Math.abs(X(b.x)-x))[0];if(!hit)return;tip.style.display='block';tip.style.left=Math.max(4,Math.min(w-190,x+8))+'px';tip.style.top='12px';tip.innerHTML='<b>'+esc(hit.label)+'</b><br>'+esc(hit.name)+'<br>'+fmt(hit.y)+' '+esc(unit)};canvas.onmouseleave=()=>tip.style.display='none';
}
const events=[
 ['2023-08-31','2023年8月住房信贷政策调整','https://www.nfra.gov.cn/cn/view/pages/governmentDetail.html?docId=1125220&generaltype=1','调整差别化住房信贷政策，日期为公开发布日。'],
 ['2024-05-17','2024年5月住房信贷政策调整','https://www.nfra.gov.cn/cn/view/pages/rulesDetail.html?docId=1162431','调整首付款比例等住房信贷政策。'],
 ['2024-09-30','2024年9月住房信贷政策调整','https://www.nfra.gov.cn/cn/view/pages/ItemDetail.html?docId=1180751','公开发布日作为事件日期；文件日期与实施日期可能不同。'],
 ['2025-05-08','2025年5月住房公积金贷款利率下调','https://app.www.gov.cn/govdata/gov/202505/07/528461/article.html','5月7日宣布，5月8日起执行。'],
 ['custom','自定义政策事件','','自行填写事件日期；请结合政策原文解释。']
];
const outcomes=new Map();
function buildOutcomes(){
 for(const r of [
 ['pbc_re_total','房地产贷款余额',3],['pbc_re_mortgage','个人住房贷款余额',3],['pbc_re_development','房地产开发贷款余额',3],['pbc_hh_long_flow_derived','住户中长期贷款当月净增量',1],['pbc_mortgage_rate_monthend','季末月个人住房贷款加权平均利率',3],['pbc_lpr_5y','5年期以上LPR',1]
 ]){const m=metric(r[0]);if(m)outcomes.set(r[0],{name:r[1],frequency:r[2],unit:m.unit,data:rows(r[0])})}
 if(market){
 for(const code of ['nbs_re_sales_area_residential','nbs_re_sales_area','nbs_re_sales_value_residential','nbs_re_investment','nbs_re_funding_mortgages','nbs_re_starts_residential']){
 const m=market.indicators.find(x=>x.code===code);if(!m||!m.additive)continue;
 const rr=market.observations.filter(x=>x.code===code);const q=new Map(rr.map(x=>[P.monthKey(x.period),x]));
 const quarterly=rr.filter(x=>Number(x.period.slice(5,7))%3===0).flatMap(x=>{const k=P.monthKey(x.period),prev=q.get(k-3),v=P.num(x.value);if(v===null)return [];if(k%12===2)return [{...x,value:v}];if(!prev||P.num(prev.value)===null||v<Number(prev.value))return [];return [{...x,value:v-Number(prev.value),previous_sources:[prev.source]}]});
 outcomes.set(code+'_q',{name:m.name+'（当季差分）',unit:m.unit,frequency:3,data:quarterly});
 outcomes.set(code+'_m',{name:m.name+'（当月差分）',unit:m.unit,frequency:1,data:rr.filter(x=>P.num(x.monthly)!==null).map(x=>({...x,value:x.monthly,previous_sources:[x.previous_source]}))});
 }
 }
 options($('outcome'),[...outcomes].map(([k,v])=>[k,v.name]));if(outcomes.has('nbs_re_sales_area_residential_q'))$('outcome').value='nbs_re_sales_area_residential_q';
}
function renderPolicy(){
 if($('policy').classList.contains('hidden'))return;
 let o=outcomes.get($('outcome').value),date=$('event-date').value;if(!o||!date||!/^[0-9]{4}-[0-9]{2}-[0-9]{2}$/.test(date)){return}
 const event=events.find(e=>e[0]===$('event').value);
 $('policy-meta').innerHTML=esc(event?.[3]??'')+(event?.[2]?' · '+link(event[2],'查看政策原文'):'');
 const a=P.analyze(o.data,date,Number($('window').value),o.frequency);policyShown=a;policyExport={a,o,date};
 const n=a.expected,u=o.unit,periodName=o.frequency===3?'季度':'月份';
 const val=(x,ok)=>ok?fmt(x):'样本不全';
 $('policy-cards').innerHTML=[card('政策前均值',fmt(a.before),'有效 '+a.beforeCount+'/'+n+' '+periodName,u),card('政策后均值',fmt(a.after),'有效 '+a.afterCount+'/'+n+' '+periodName,u),card('前后均值差',val(a.difference,a.complete),'完整窗口差值',a.complete?u:''),card('相对上年同期的变化',val(a.seasonalShift,a.seasonalComplete),'前后同期差值之差',a.seasonalComplete?u:'')].join('');
 $('policy-note').textContent='事件期间仅用于趋势标记，不纳入均值。上年同期配对覆盖：前 '+a.beforeMatched+'/'+n+'，后 '+a.afterMatched+'/'+n+'。'+(a.complete&&a.seasonalComplete?'窗口数据完整；仍不能据此识别政策因果效果。':'部分月份或季度缺失，不发布完整窗口差值。');
 const series=[{name:'实际值',frequency:o.frequency,data:a.timeline.map(x=>({x:P.monthKey(x.period),y:x.actual,label:x.period}))},{name:'上年同期值',frequency:o.frequency,dashed:true,data:a.timeline.map(x=>({x:P.monthKey(x.period),y:x.baseline,label:x.period}))}];
 legend('policy-legend',series);plot('policy-chart','policy-chart-tip',series,u,P.monthKey(a.timeline.find(r=>r.relative===0).period));
 $('policy-table').innerHTML=a.timeline.map(x=>'<tr><td>'+esc(x.group==='event'?'事件期（排除）':(x.relative>0?'+':'')+x.relative)+'</td><td>'+esc(fmtPeriod(x.period,o.frequency))+'</td><td>'+fmt(x.actual)+'</td><td>'+fmt(x.baseline)+'</td><td>'+fmt(x.delta)+'</td><td class="text">'+link(x.source,'实际')+' · '+link(x.baselineSource,'同期')+'</td></tr>').join('');
}
function renderCoverage(){
 if(!all.length)return;
 $('cov-note').textContent='全国公开官方数据；统计期和频率因原始披露而异。贷款投向2016年二季度未找到可靠原文；历史购房及房产/地产开发贷款旧口径分别保存。2025年住房公积金年度报告尚未核验入库。派生指标不计入原始入库条数。';
 $('cov-table').innerHTML=[...meta.values()].filter(m=>!m.code.endsWith('_derived')).map(m=>{let r=rows(m.code);return '<tr><td class="text">'+esc(m.name)+'</td><td>'+esc(r[0]?fmtPeriod(r[0].period,frequency(m.code)):'—')+'</td><td>'+esc(r.length?fmtPeriod(r.at(-1).period,frequency(m.code)):'—')+'</td><td>'+r.length+'</td><td class="text">'+link(r.at(-1)?.source,'最近原文')+'</td></tr>'}).join('');
}
function csv(name,headers,records){
 const cell=x=>{let s=String(x??'');if(/^[=+@]/.test(s)||/^-[^\d]/.test(s))s="'"+s;return '"'+s.replaceAll('"','""')+'"'};
 const data='\ufeff'+[headers,...records].map(r=>r.map(cell).join(',')).join('\r\n');
 const a=document.createElement('a'),url=URL.createObjectURL(new Blob([data],{type:'text/csv;charset=utf-8'}));a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
}
$('export').onclick=()=>csv('房地产金融数据.csv',['统计期','指标','数值','单位','官方同比%','口径','官方来源','补充依据','发布日期','版本'],shown.map(r=>[r.period,metric(r.code).name,r.value,metric(r.code).unit,r.yoy,r.basis||basisNames[metric(r.code).time_basis],r.source,(r.previous_sources||[]).join(' | '),r.published,r.version_no]));
$('export-policy').onclick=()=>{if(!policyExport)return;let {a,o,date}=policyExport;csv('政策事件分析.csv',['事件日期','观察指标','统计期','相对期间','实际值','上年同期','差值','单位','实际原文','同期原文'],a.timeline.map(x=>[date,o.name,x.period,x.relative,x.actual,x.baseline,x.delta,o.unit,x.source,x.baselineSource]))};
$('scenario').onclick=()=>{const es=['sc-base','sc-cut','sc-cover','sc-elast'].map($);if(es.some(e=>e.value===''||!e.validity.valid)){ $('sc-result').textContent='请完整填写四项合理的非负数假设。';return}const [b,c,k,e]=es.map(x=>Number(x.value)),v=b*c*k/100*e/100;$('sc-result').textContent=Number.isFinite(v)?'情景新增销售面积：'+fmt(v)+' 万㎡；相对基准 '+fmt(b?v/b*100:0)+'%。这不是预测值。':'假设数值超出计算范围。'};
$('tabs').onclick=e=>{const b=e.target.closest('button[data-group]');if(b)assignGroup(b.dataset.group)};
$('indicator').onchange=()=>{updateCompare();renderFinance()};for(const id of ['compare','start','mode'])$(id).onchange=renderFinance;
$('nav-fin').onclick=()=>{location.hash='finance'};$('nav-pol').onclick=()=>{location.hash='policy'};$('nav-cov').onclick=()=>{location.hash='coverage'};window.addEventListener('hashchange',navigate);window.addEventListener('resize',()=>{if(!$('fin').classList.contains('hidden'))renderFinance();if(!$('policy').classList.contains('hidden'))renderPolicy()});
options($('event'),events.map(e=>[e[0],e[1]]));$('event').value='2025-05-08';$('event-date').value=$('event').value;
const params=new URLSearchParams(location.search),selectedEvent=params.get('event');
if(selectedEvent&&/^\d{4}-\d{2}-\d{2}$/.test(selectedEvent)&&!Number.isNaN(Date.parse(selectedEvent))){
 const title=(params.get('title')||'政策库选定事件').slice(0,300),src=params.get('source')||'',basis=params.get('basis')||'';
 events.push(['catalogue',title,src,'政策库事件：'+basis+' '+selectedEvent+'；日期可调整，描述性对照不等于因果识别。']);
 options($('event'),events.map(e=>[e[0],e[1]]));$('event').value='catalogue';$('event-date').value=selectedEvent;
}
$('event').onchange=()=>{if($('event').value==='catalogue')$('event-date').value=selectedEvent;else if($('event').value!=='custom')$('event-date').value=$('event').value;renderPolicy()};$('event-date').onchange=()=>{$('event').value='custom';renderPolicy()};$('outcome').onchange=renderPolicy;$('window').onchange=renderPolicy;
async function init(){
 try{
 const [fin,mkt]=await Promise.allSettled([get('/finance/dashboard'),get('/market/dashboard')]);
 if(fin.status!=='fulfilled')throw fin.reason;
 const f=fin.value;all=f.observations;f.indicators.forEach(m=>meta.set(m.code,m));const count=all.length;
 for(const base of ['pbc_hh_flow','pbc_hh_short_flow','pbc_hh_long_flow']){
 const m=metric(base+'_month');if(!m)continue;const code=base+'_derived';meta.set(code,{...m,code,name:m.name.replace('当月净增量','当月净增量（官方优先/差分）'),description:'优先直接披露当月，只有具备完整累计差分依据时才推算；不以住户中长期贷款替代个人住房贷款。'});all.push(...P.householdMonth(all,base).map(r=>({...r,code})));
 }
 const keys=[...meta.keys()].filter(k=>rows(k).length);
 groups={loan:keys.filter(k=>k.startsWith('pbc_re_')||k==='pbc_loan_total'),hh:keys.filter(k=>k.startsWith('pbc_household')||k.startsWith('pbc_hh_')),rate:keys.filter(k=>k.startsWith('pbc_lpr_')||k.startsWith('pbc_mortgage_rate')),gjj:keys.filter(k=>k.startsWith('pbc_gjj_'))};
 $('loaded-state').textContent=count.toLocaleString('zh-CN')+' 条已核验金融记录';$('last-check').textContent=f.last_run?.ended_at?'最近采集：'+String(f.last_run.ended_at).slice(0,10):'';
 options($('start'),Array.from({length:new Date().getFullYear()-2015+1},(_,i)=>[2015+i,2015+i+'年']));
 market=mkt.status==='fulfilled'?mkt.value:null;
 if(!market){$('policy-error').classList.remove('hidden');$('policy-error').textContent='统计局市场数据暂时无法读取，仅显示金融指标；刷新可重试。'}
 buildOutcomes();const base=market?.observations.filter(r=>r.code==='nbs_re_sales_area_residential'&&r.period.endsWith('12-31')).sort((a,b)=>b.period.localeCompare(a.period))[0];if(base){$('sc-base').value=base.value;$('sc-source').innerHTML='基准预填自 '+esc(base.period.slice(0,4))+' 年全国住宅销售面积 · '+link(base.source,'统计局原文')+'，可修改。'}
 $('loading').classList.add('hidden');assignGroup('loan');navigate();
 }catch(e){$('loading').classList.add('hidden');$('error').classList.remove('hidden');$('error').textContent='读取数据库失败（可能是免费服务休眠）。请稍后刷新重试。';$('loaded-state').textContent='暂未连接';console.error(e)}
}
init();
