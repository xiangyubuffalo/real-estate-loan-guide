'use strict';
const API='https://china-real-estate-api.onrender.com/api/v1';
const $=id=>document.getElementById(id);
const esc=x=>String(x??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const cats={finance:'房地产金融',gjj:'住房公积金',tax:'房地产税收',land:'土地与城市更新',housing:'住房建设与租赁'};
const reviewed=x=>x==='approved'?'来源已核验':'待人工复核';
const source=u=>{try{const a=new URL(u);return a.protocol==='https:'&&/(^|\.)gov\.cn$/.test(a.hostname)?a.href:''}catch{return ''}};
const get=p=>ResearchData.get(p);
let records=[],chosen=null,request=0;
const y=r=>(r.issued_at||r.published_at||'').slice(0,4);
function opt(el,items){el.innerHTML='<option value="">全部</option>'+items.map(([k,v])=>'<option value="'+esc(k)+'">'+esc(v)+'</option>').join('')}
function render(){
 const q=$('keyword').value.trim().toLowerCase(),cat=$('category').value,yr=$('year').value,rev=$('review').value;
 const list=records.filter(r=>(!q||[r.title,r.document_number,r.issuing_organization,r.excerpt].some(x=>String(x??'').toLowerCase().includes(q)))&&(!cat||r.category===cat)&&(!yr||y(r)===yr)&&(!rev||r.review_status===rev));
 $('count').textContent='检索结果 '+list.length+' 份 · 按发文日期倒序';
 $('list').innerHTML=list.length?list.map(r=>'<button class="policy-item '+(r.id===chosen?'active':'')+'" data-id="'+esc(r.id)+'"><span class="policy-tag">'+esc(cats[r.category]||r.category)+'</span><span class="policy-tag '+(r.review_status==='pending'?'pending':'')+'">'+reviewed(r.review_status)+'</span><strong>'+esc(r.title)+'</strong><div class="meta">'+esc(r.issued_at||r.published_at||'日期未核实')+' · '+esc(r.issuing_organization||'发文机关待核实')+(r.document_number?' · '+esc(r.document_number):'')+'</div></button>').join(''):'<div class="empty">没有符合条件的政策。</div>';
 $('list').querySelectorAll('[data-id]').forEach(b=>b.onclick=()=>select(Number(b.dataset.id)));
}
async function select(id){
 chosen=id;render();const token=++request;$('detail').innerHTML='<div class="empty">正在读取政策原文…</div>';
 try{const r=await get('/policies/'+id);if(token!==request)return;
 const u=source(r.source_url),date=r.effective_at||r.issued_at||r.published_at,basis=r.effective_at?'施行日期':r.issued_at?'发文日期':'来源发布日期';
 const evt='finance.html?'+new URLSearchParams({event:date||'',title:r.title,source:u,basis})+'#policy';
 const fields=[['发文机关',r.issuing_organization],['文件文号',r.document_number],['发文日期',r.issued_at],['来源发布',r.published_at],['施行日期',r.effective_at],['法律效力','未独立核实'],['审核状态',reviewed(r.review_status)],['原文类型',r.content_kind==='notice_only'?'通知正文（附件请见原始链接）':'官方网页正文']];
 $('detail').innerHTML='<span class="policy-tag">'+esc(cats[r.category])+'</span><h2>'+esc(r.title)+'</h2><dl class="details">'+fields.map(([k,v])=>'<dt>'+esc(k)+'</dt><dd>'+esc(v||'未核实')+'</dd>').join('')+'</dl><div class="policy-actions">'+(u?'<a href="'+esc(u)+'" target="_blank" rel="noopener noreferrer">查看官方原文 ↗</a>':'')+(date?'<a class="primary" href="'+esc(evt)+'">分析政策效果</a>':'')+'</div><details><summary>历史版本（'+r.versions.length+'）</summary>'+r.versions.map(v=>'<p class="status-note">版本 '+esc(v.version_no)+' · '+(v.is_current?'当前展示':'待复核修订')+' · '+esc(reviewed(v.review_status))+' · '+esc(String(v.recorded_at).slice(0,10))+'<br>SHA-256：'+esc(v.content_sha256)+'</p>').join('')+'</details><div class="policy-text">'+esc(r.content_text)+'</div>';
 if(window.innerWidth<=1000)$('detail').scrollIntoView({behavior:'smooth',block:'start'});
 }catch(e){if(token===request){const item=records.find(x=>x.id===id),u=source(item?.source_url);$('detail').innerHTML='<div class="empty">数据库详情暂未响应。'+(u?'<a href="'+esc(u)+'" target="_blank" rel="noopener noreferrer">查看官方原文 ↗</a>':'请稍后重试。')+'</div>'}}
}
function syncCategory(){const c=$('category').value;const u=new URL(location.href);if(c)u.searchParams.set('category',c);else u.searchParams.delete('category');history.replaceState(null,'',u);$('policy-page-title').textContent=c&&cats[c]?({finance:'房地产金融政策',gjj:'住房公积金政策',tax:'房地产税收政策',land:'土地与城市更新政策',housing:'住房建设与租赁政策'})[c]:'房地产政策数据库';window.ResearchNav?.sync();}
for(const id of ['keyword','year','review'])$(id).addEventListener(id==='keyword'?'input':'change',render);
$('category').addEventListener('change',()=>{chosen=null;request++;$('detail').innerHTML='<div class="empty">选择左侧政策查看原文、文件信息及版本记录。</div>';syncCategory();render()});
(async()=>{try{const x=await get('/policies');records=x.policies.map(r=>({...r,id:Number(r.id)}));$('total').textContent=records.length+' 份官方来源政策';$('run').textContent=x.last_run?.ended_at?'最近入库检查：'+String(x.last_run.ended_at).slice(0,10):'';opt($('category'),Object.entries(cats));const c=new URLSearchParams(location.search).get('category');if(Object.hasOwn(cats,c))$('category').value=c;syncCategory();opt($('year'),[...new Set(records.map(y).filter(Boolean))].sort().reverse().map(x=>[x,x+'年']));render()}catch(e){$('total').textContent='暂未连接';$('error').textContent='读取失败，免费服务可能正在启动，请稍后刷新。'}})();

