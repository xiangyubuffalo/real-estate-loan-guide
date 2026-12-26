'use strict';
const plans={
 price:{title:'城市房价指数',intro:'逐步建立城市住宅价格指数专题，用于观察不同地区价格趋势与分化。',items:[['新建商品住宅销售价格指数','环比、同比、定基及城市维度'],['二手住宅销售价格指数','城市月度价格变动'],['住宅面积分类价格指数','根据官方披露口径及历史可得性收录']],sources:['国家统计局'],links:['https://www.stats.gov.cn/']},
 city:{title:'城市交易数据',intro:'按城市建立网签与销售数据库；因城市来源差异与口径异质，当前暂缓全面建设。',items:[['新房网签','成交面积、套数及可得金额'],['二手房网签','成交面积、套数及可得金额'],['市场库存与供应','可售面积、批准预售面积等，取决于城市披露口径']],sources:['各地住房城乡建设部门','各地房管部门及统计部门'],links:[]},
 land:{title:'土地供应与成交',intro:'在现有历史土地购置数据基础上，逐步建立土地市场供给和交易专题。',items:[['土地供应','供应面积、用途、供应方式'],['土地成交','成交面积、价款及用途分布'],['住宅用地','住宅用地供应与成交、区域对照']],sources:['自然资源部','各地自然资源部门','公共资源交易平台'],links:['https://www.mnr.gov.cn/']},
 fiscal:{title:'财政数据',intro:'关注房地产相关财政收入、土地出让收入和住房保障支出。',items:[['土地出让收入','国有土地使用权出让收入及其变化'],['房地产相关税收','契税、土地增值税、房产税、城镇土地使用税等'],['住房相关财政支出','住房保障等官方预算和执行数据']],sources:['财政部','国家税务总局','地方财政部门'],links:['https://www.mof.gov.cn/','https://www.chinatax.gov.cn/']},
 economy:{title:'宏观经济数据',intro:'为房地产行业研究提供宏观经济背景，并为政策效果模型提供候选控制变量。',items:[['经济增长与投资','GDP、固定资产投资、居民消费'],['就业及收入','就业、居民收入及消费能力'],['价格与人口','CPI、人口和城镇化指标']],sources:['国家统计局','中国人民银行'],links:['https://www.stats.gov.cn/','https://www.pbc.gov.cn/']},
 enterprise:{title:'企业数据',intro:'建设房地产开发企业研究专题，优先采用可核验的公开披露数据。',items:[['企业经营','营业收入、利润、开发经营指标'],['企业财务','资产负债、现金流及融资结构'],['企业公开披露','上市公司定期报告、重大事项及债券信息']],sources:['上市公司公告','证券交易所','国家统计局'],links:[]}
};
const key=new URLSearchParams(location.search).get('section'),p=Object.hasOwn(plans,key)?plans[key]:plans.fiscal;
document.title=p.title+' · 中国房地产研究';document.getElementById('title').textContent=p.title;document.getElementById('intro').textContent=p.intro;
for(const [title,desc] of p.items){const d=document.createElement('div');d.className='item';const h=document.createElement('strong'),v=document.createElement('p');h.textContent=title;v.textContent=desc;d.append(h,v);document.getElementById('indicators').append(d)}
p.sources.forEach((s,i)=>{const li=document.createElement('li');if(p.links[i]){const a=document.createElement('a');a.href=p.links[i];a.textContent=s+' ↗';a.target='_blank';a.rel='noopener noreferrer';li.append(a)}else li.textContent=s;document.getElementById('sources').append(li)});
window.ResearchNav?.sync();
