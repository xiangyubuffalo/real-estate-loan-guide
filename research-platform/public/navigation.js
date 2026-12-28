/* Shared navigation; all static pages use the same information architecture.
   Existing deep links remain valid; planned sections never show fake data. */
(function(root){
 'use strict';
 const policies=[['policy-all','全部政策','policy.html'],['policy-finance','金融政策','policy.html?category=finance'],['policy-gjj','公积金政策','policy.html?category=gjj'],['policy-tax','税收政策','policy.html?category=tax'],['policy-land','土地与城市更新政策','policy.html?category=land'],['policy-housing','住房建设与租赁政策','policy.html?category=housing']];
 const market=[['market-overview','形势总览','index.html'],['market-demand','需求与销售','index.html?view=demand'],['market-development','开发与供给','index.html?view=development'],['market-inventory','库存与去化','index.html?view=inventory'],['market-funding-new','企业资金','index.html?view=funding'],['market-price','70城房价','index.html?view=price'],['market-city','重点城市（试点）','index.html?view=city'],['market-property','物业细分','market-detail.html#property'],['market-secondhand','二手房交易','market-detail.html#secondhand'],['market-funding','原始资金指标','market-detail.html#funding']];
 const financial=[['finance-workbench','金融形势总览','index.html?view=finance'],['finance-loan','房地产贷款','finance.html#loan'],['finance-hh','住户信贷','finance.html#hh'],['finance-rate','融资利率','finance.html#rate'],['finance-gjj','住房公积金','finance.html#gjj'],['finance-coverage','金融数据覆盖','finance.html#coverage']];
 const land=[['market-land','土地购置历史','market-detail.html#land'],['planned-land','土地供应与成交','planned.html?section=land',true]];
 const other=[['planned-fiscal','财政数据','planned.html?section=fiscal',true],['planned-economy','宏观经济数据','planned.html?section=economy',true],['planned-enterprise','企业数据','planned.html?section=enterprise',true]];
 const effect=['policy-analysis','政策效果分析','finance.html#policy'];
 const sections=[
  {label:'房地产政策',icon:'01',groups:[{label:'政策资料库',items:policies},{single:effect}]},
  {label:'房地产数据',icon:'02',groups:[{label:'市场数据',items:market},{label:'金融数据',items:financial},{single:['research-report','市场与金融联动','index.html?view=report']},{label:'土地数据',items:land},...other.map(single=>({single}))]}
 ];
 const flat=sections.flatMap(s=>s.groups.flatMap(g=>(g.items||[g.single]).map(item=>({item,section:s.label,group:g.label||''}))));
 function route(url){
  const u=new URL(url,'https://example.invalid/'),file=u.pathname.split('/').pop(),h=u.hash.slice(1),q=u.searchParams;
  if(file==='city-official.html')return 'market-city';
  if(file==='policy.html'){const cat=q.get('category');return ['finance','gjj','tax','land','housing'].includes(cat)?'policy-'+cat:'policy-all'}
  if(file==='finance.html'){return h==='policy'?'policy-analysis':'finance-'+(['loan','hh','rate','gjj','coverage'].includes(h)?h:'loan')}
  if(file==='planned.html'){const p=q.get('section');return ['price','city','land','fiscal','economy','enterprise'].includes(p)?'planned-'+p:'planned-fiscal'}
  if(file==='market-detail.html'||['overview','property','secondhand','funding','land'].includes(h))return 'market-'+(['overview','property','secondhand','funding','land'].includes(h)?h:'overview');
  const v=q.get('view');if(v==='report')return 'research-report';if(v==='finance'){const t=q.get('topic');return ['loan','household','rate','gjj'].includes(t)?({loan:'finance-loan',household:'finance-hh',rate:'finance-rate',gjj:'finance-gjj'})[t]:'finance-workbench';}if(v==='funding')return 'market-funding-new';if(['demand','development','inventory','price','city'].includes(v))return 'market-'+v;
  return 'market-overview';
 }
 // Sidebar only exposes primary destinations; child routes still resolve for breadcrumbs.
 const primary=[
  {label:'房地产政策',items:[['policy-all','政策资料库','policy.html'],effect]},
  {label:'房地产数据',items:[['market-overview','市场数据','index.html'],['finance-workbench','金融数据','index.html?view=finance'],['market-land','土地数据','market-detail.html#land'],...other]},
  {label:'研究分析',items:[['research-report','市场与金融联动','index.html?view=report']]}
 ];
 function primaryFor(id){
  if(id==='policy-analysis')return id;
  if(id.startsWith('policy-'))return 'policy-all';
  if(id.startsWith('finance-'))return 'finance-workbench';
  if(id==='market-land'||id==='planned-land')return 'market-land';
  if(id.startsWith('market-')||['planned-price','planned-city'].includes(id))return 'market-overview';
  return id;
 }
 function match(url){return flat.find(x=>x.item[0]===route(url))}
 function breadcrumb(url){const x=match(url);return x?[x.section,x.group,x.item[1]].filter(Boolean).join(' / '):''}
 if(typeof module!=='undefined'&&module.exports){module.exports={route,breadcrumb,sections,primary,primaryFor};return}
 const mount=document.getElementById('research-nav');if(!mount)return;
 const link=(a,sub=false)=>'<a class="rn-link'+(sub?' rn-sub':'')+'" data-route="'+a[0]+'" href="'+a[2]+'"><span>'+a[1]+'</span>'+(a[3]?'<span class="rn-planned">规划中</span>':'')+'</a>';
 mount.innerHTML='<div class="rn-brand"><a href="index.html" class="rn-brand-link"><span class="rn-logo" aria-hidden="true">研</span><span><strong>中国房地产研究</strong><small>政策与数据平台</small></span></a><button class="rn-toggle" type="button" aria-expanded="false" aria-controls="rn-menu">栏目 <span aria-hidden="true">☰</span></button></div><nav id="rn-menu" class="rn-menu" aria-label="平台栏目">'+primary.map(s=>'<section class="rn-section"><h2>'+s.label+'</h2>'+s.items.map(a=>link(a)).join('')+'</section>').join('')+'<footer class="rn-footer"><a href="https://github.com/xiangyubuffalo/real-estate-loan-guide" target="_blank" rel="noopener noreferrer">项目与数据来源 ↗</a></footer></nav>';
 function sync(){
  const id=route(location.href),parent=primaryFor(id);mount.querySelectorAll('[data-route]').forEach(a=>{const active=a.dataset.route===parent;a.classList.toggle('rn-active',active);if(active){a.setAttribute('aria-current','page');const details=a.closest('details');if(details)details.open=true}else a.removeAttribute('aria-current')});
  mount.querySelectorAll('details').forEach(d=>d.classList.toggle('rn-group-active',!!d.querySelector('.rn-active')));
  const current=document.getElementById('crumb');if(current)current.textContent=breadcrumb(location.href);
  // For all existing detail routes, put a return action in the content header.
  const prev=document.getElementById('rn-return');if(prev)prev.remove();
  const item=primary.flatMap(s=>s.items).find(a=>a[0]===parent);
  const params=new URLSearchParams(location.search);
  const isLegacyMarket=location.pathname.endsWith('market-detail.html')&&id!=='market-land';
  if(current&&item&&(id!==parent||isLegacyMarket||params.has('topic'))){
   const a=document.createElement('a');a.id='rn-return';a.className='rn-return';a.href=item[2];a.textContent='← 返回'+item[1]+'总览';current.insertAdjacentElement('afterend',a);
  }
 }
 const toggle=mount.querySelector('.rn-toggle');toggle.onclick=()=>{const open=toggle.getAttribute('aria-expanded')!=='true';toggle.setAttribute('aria-expanded',String(open));mount.classList.toggle('rn-mobile-open',open)};
 root.addEventListener('hashchange',sync);root.addEventListener('popstate',sync);
 mount.querySelectorAll("a[data-route]").forEach(a=>a.addEventListener("click",()=>{mount.classList.remove("rn-mobile-open");toggle.setAttribute("aria-expanded","false")}));
 root.ResearchNav={sync,route,breadcrumb};
 document.addEventListener("DOMContentLoaded",sync);
 sync();
})(typeof window!=='undefined'?window:globalThis);

