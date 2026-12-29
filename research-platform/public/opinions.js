'use strict';
(async function(){
 // Fixed vintage. Never join later observations to earlier forecasts.
 const topics={
 '需求':['成交总量稳住了吗？','二手房抵消了部分新房降幅，11月合计成交仍在走弱','平安和招商对前11个月的测算一致。判断的差别在于看年内累计还是最近一个月。14城同比增长也说明，重点城市与全国可能不同步。','新建商品房销售面积|−14.6%|二手房网签面积|+11.7%|合计面积 · 两家测算|−2.4%','全国前11个月同比。前两项来自统计局和住建部，合计为机构测算，不能把两个增速直接相加。','demand','下一期同时看二手房增幅和新房降幅，检验二手房能否继续抵消新房下滑。'],
 '新房':['新房销售好转了吗？','11月比10月卖得多，但仍明显低于去年同期','全国单月销售面积同比，开源测算下降25.3%，西部测算下降24.3%。两者相差1个百分点，公开摘要不足以确认原因。易居的50城只看住宅，不能用来裁决全国测算。','11月销售面积|5,019 万㎡|环比 · 推算|+3.0%|同比 · 推算|−25.3%','全国新建商品房。前11月减前10月为66,377−61,358，上年同期单月为6,720万㎡。公开值差分未调整可比基数，环比未季调。','demand','跟踪连续几个月的同比和累计增速，避免把年末推盘当作持续回升。'],
 '房价':['房价上涨扩散了吗？','一线同比转涨，70城中仍有63城二手住宅环比下跌','一线同比回答与一年前相比如何。环比下跌城市数反映近期调整的覆盖面。成交均价还会受城市和户型占比影响。','9月下跌|59 城|10月下跌|58 城|11月下跌|63 城','统计局70城二手住宅环比指数低于100的城市数，由平台逐城计数。与百城均价、中金同质指数的样本和权重不同。','price','若环比下跌城市持续减少，再看改善能否从一线扩展到二三线。'],
 '库存':['库存减少意味着什么？','待售面积和挂牌量都在下降，需求回暖仍需成交验证','华泰关注供给收缩对价格的支撑，招商关注剩余挂牌压力。新房待售仅含已竣工部分，二手房撤牌也会降低挂牌量。','9月末|74,825|10月末|74,412|11月末|74,042','全国商品房待售面积，单位为万平方米。月末存量，不可跨月求和。','inventory','将挂牌减少拆为成交与撤牌，再对照销售速度和议价空间。'],
 '开发':['开发投资企稳了吗？','新开工和竣工降幅都大于投资降幅','国内机构更多讨论供地、销售制度和项目资金，世界银行关注低线城市需求。仅凭总量数据无法识别各因素的影响大小。','新开工面积|−24.8%|开发投资额|−22.1%|竣工面积|−27.7%','全国前11个月累计同比，开工与竣工涉及不同批次项目。','development','先看新开工降幅能否收窄，再核对施工与投资是否跟进。'],
 '资金':['发债能缓解资金压力吗？','部分房企发债有进展，行业到位资金仍比销售额降得快','中指跟踪发债流程，太平洋跟踪单月回款，央行统计贷款余额。融资申请、到账现金和贷款存量之间没有一一对应关系。','新房销售额|−14.7%|房企到位资金|−22.5%|其中个人按揭贷款|−23.2%','全国前11个月累计同比。按揭项指开发企业收到的资金，与央行个人住房贷款余额口径不同。','funding','核对实际发行和净融资，再看改善能否覆盖更多类型的房企。'],
 '高频':['12月成交有起色吗？','两份周报方向相反，尚不能据此判断全国走势','申万与中泰的观察窗口只错开一天，但城市名单和数量不同。先在同一机构的固定样本内比较，等全国月报再验证。','申万 · 13城|+6.8%|中泰 · 14城|−19.6%|国泰海通 · 24城|−2.66%','二手房成交面积。前两项分别为12月12—18日、11—17日周环比，第三项为12月1—17日同比。不可取均值。','city','等同一组城市完整月度数据，再排除网签节奏和工作日差异。'],
 '政策':['制度变化怎样影响房企？','短期看回款与周转，中期看土地成本和项目利润','会议明确的是工作目标。研究者分别从资金管理、土地供给与盈利模式推演影响。下列数据仅为政策跟踪起点。','定金及预收款|−15.4%|新开工面积|−24.8%|开发投资|−22.1%','全国前11个月累计同比，不能据此认定政策因果效果。','funding','跟踪实施细则和项目资金到账进度，比较不同执行时间的城市。'],
 '展望':['2027年分歧在哪？','两家均预计新房销售收缩，中性预测相差4.4个百分点','中指强调存量货源仍能支持销售，平安更关注供应减少。部分城市价格企稳与全国成交规模下降可以同时发生。','中指 · 销售面积|−12.8%|平安 · 销售面积|−17.2%|预测差距|4.4 个百分点','2027年全国新房销售面积同比，中性情景。预测的假设与基数未统一，差距不代表置信区间。','demand','逐季对照实际销售与开工，分开检验全国规模和重点城市价格。']
 };
 head('机构观点对照','全国房地产市场  ·  2026年11月数据与12月研判','整理至 2026.12.29');
 $('crumb').textContent='市场数据 / 机构观点对照';
 const docs=await getJson('data/opinions.json');
 const style=document.createElement('style');
 style.textContent=`
 .opin{max-width:1100px;margin:auto;font-size:15px;line-height:1.75;overflow-wrap:anywhere}
 .opin nav,.opin .bar{display:flex;gap:7px;align-items:center;flex-wrap:wrap;margin:14px 0}
 .opin nav a,.opin select,.opin input{border:1px solid var(--line);border-radius:7px;padding:6px 14px;background:white;font-size:14px;max-width:100%;color:#345670}
 .opin nav a[aria-current]{background:#153e57;color:white}
 .opin nav a:last-child{margin-left:auto}
 .opin section{background:white;border:1px solid var(--line);border-radius:12px;padding:clamp(15px,3vw,30px);margin:14px 0}
 .opin h2{font-size:clamp(20px,2vw,26px);line-height:1.45;margin:5px 0 10px}
 .opin p{margin:4px 0 10px}.opin small,.opin summary{font-size:13px;color:#536979}
 .opin .proof{display:grid;grid-template-columns:repeat(3,1fr);gap:10px;padding:14px;background:#eef6f6;border-radius:8px;margin:17px 0 8px}
 .opin .proof strong{display:block;font-size:clamp(16px,2vw,24px);color:#10645e;font-variant-numeric:tabular-nums}
 .opin article{display:grid;grid-template-columns:160px 1fr;gap:12px;padding:16px 0;border-top:1px solid var(--line)}
 .opin article a{font-size:13px}.opin article small{display:block}
 .opin summary{cursor:pointer}.opin .next{border-left:3px solid var(--teal);padding-left:12px;margin-top:12px}
 @media(max-width:650px){.opin article{grid-template-columns:1fr;gap:4px}.opin article small{display:inline;margin-left:10px}.opin .proof{padding:9px;gap:5px}.opin .proof small{display:block;line-height:1.45;min-height:42px}.opin nav a{padding:5px 10px}}
 `;
 document.head.append(style);
 $('content').innerHTML='<div class="opin"><a href="index.html">← 形势简报</a><nav id="issues" aria-label="研究议题"></nav><div id="answer"></div><section><div class="bar"><b id="count"></b><select id="kind" aria-label="机构类型"></select><input id="term" type="search" aria-label="检索本页" placeholder="搜索机构、标题或观点"></div><div id="entries"></div></section><details><summary>收录方法与局限 · '+docs.length+' 份材料</summary>本期人工筛选有明确出处、时间及数据或分析逻辑的公开材料，覆盖月评、周报、年度策略、政策报道和宏观研究。剔除同稿转载、无出处评论和纯荐股内容。日期按报告或转载页标注，部分仅精确到月。观点为平台概括，券商摘要不代表完整报告，部分原站可能要求登录。同一数据的多篇点评不算独立证据，不按篇数投票。议题结论基于本期全部材料，筛选仅影响下方列表。数据固定在本期，未自动滚动更新。</details></div>';
 const keys=[...Object.keys(topics),'全部资料'];
 function render(){
 $("crumb").textContent="市场数据 / 机构观点对照";
 const key=keys.find(k=>encodeURIComponent(k)===location.hash.slice(1))||'需求';
 $('issues').innerHTML=keys.map(k=>'<a href="#'+encodeURIComponent(k)+'" '+(k===key?'aria-current="page"':'')+'>'+k+'</a>').join('');
 const all=key==='全部资料';
 const items=docs.filter(d=>all||d.views[key]);
 if(all){$('answer').innerHTML='<p>按发布期倒序排列。点击议题标签查看同题对照，点击标题查阅来源。</p>';items.sort((a,b)=>b.date.localeCompare(a.date))}
 else{
 const [q,title,body,metrics,note,path,next]=topics[key],m=metrics.split('|');
 const source=key==='房价'?'https://www.stats.gov.cn/sj/zxfb/202612/t20261215_1966077.html':docs.find(d=>d.org==='国家统计局'&&d.views['需求']).url;
 $('answer').innerHTML='<section><b style="color:var(--teal)">'+q+' · 平台研判</b><h2>'+title+'</h2><p>'+body+'</p><div class="proof">'+[0,2,4].map(i=>'<div><small>'+m[i]+'</small><strong>'+m[i+1]+'</strong></div>').join('')+'</div><small>'+note+' '+(['高频','展望'].includes(key)?'来源见下方机构材料。':'<a target="_blank" rel="noopener" href="'+E(source)+'">统计原表 ↗</a>')+'　<a href="index.html?view='+path+'&period=2026-11">查看相关数据 →</a></small><div class="next"><b>下一步看什么　</b>'+next+'</div></section>';
 }
 $('kind').innerHTML='<option value="">全部类型</option>'+[...new Set(items.map(d=>d.type))].map(t=>'<option>'+E(t)+'</option>').join('');
 $('term').value='';
 function list(){
 const term=$('term').value.trim().toLowerCase();
 const results=items.filter(d=>(!$('kind').value||d.type===$('kind').value)&&[d.org,d.title,...(all?Object.values(d.views):[d.views[key]])].join(' ').toLowerCase().includes(term));
 $('count').textContent=(all?'资料库':'同题观点')+' · '+results.length+' 份';
 $('entries').innerHTML=results.map(d=>'<article><div><b>'+E(d.org)+'</b><small>'+E(d.type)+' · '+E(d.date)+'</small></div><div>'+(all?Object.entries(d.views).map(([k,v])=>'<p><a href="#'+encodeURIComponent(k)+'">'+E(k)+' →</a>　'+E(v)+'</p>').join(''):'<p>'+E(d.views[key])+'</p>')+(/^https:\/\//.test(d.url)?'<a href="'+E(d.url)+'" target="_blank" rel="noopener noreferrer">'+E(d.access)+' · '+E(d.title)+' ↗</a>':'')+'</div></article>').join('')||'暂无匹配材料，请更换关键词或类型。';
 }
 $('kind').onchange=list;$('term').oninput=list;list();
 }
 window.addEventListener('hashchange',()=>{render();$('issues').scrollIntoView({block:'start'})});render();
})().catch(e=>{$('content').innerHTML=info('观点资料读取失败，请刷新重试。'+e.message)});
