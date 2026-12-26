"""Historical NBS national Table 1 parser. Original archive title, publication date,
caption, row headers, exact units and component totals must agree; no imputation."""
import calendar,hashlib,json,re,unicodedata
from datetime import date
from pathlib import Path
from lxml import html
from urllib.parse import urlsplit
CORE={
 '房地产开发投资(亿元)':('investment','亿元'),'房地产开发投资额(亿元)':('investment','亿元'),
 '房屋施工面积(万平方米)':('construction','万平方米'),'房屋新开工面积(万平方米)':('starts','万平方米'),
 '房屋竣工面积(万平方米)':('completions','万平方米'),'商品房销售面积(万平方米)':('sales_area','万平方米'),
 '新建商品房销售面积(万平方米)':('sales_area','万平方米'),'商品房销售额(亿元)':('sales_value','亿元'),
 '新建商品房销售额(亿元)':('sales_value','亿元'),'商品房待售面积(万平方米)':('inventory','万平方米'),
 '房地产开发企业到位资金(亿元)':('funding','亿元'),'房地产开发企业本年到位资金(亿元)':('funding','亿元'),
 '土地购置面积(万平方米)':('land_purchase_area','万平方米'),'土地成交价款(亿元)':('land_purchase_value','亿元')}
PROP={'住宅':'residential','办公楼':'office','商业营业用房':'commercial'}
FUND={'国内贷款':'domestic_loans','利用外资':'foreign_capital','自筹资金':'self_raised','定金及预收款':'deposits','个人按揭贷款':'mortgages'}
REQUIRED={'investment','construction','starts','completions','sales_area','sales_value','inventory','funding','land_purchase_area','land_purchase_value'}
def norm(s):return re.sub(r'\s+','',unicodedata.normalize('NFKC',s)).replace('—','-').replace('–','-').replace('−','-')
def number(s,positive=False):
 s=norm(s).replace(',','')
 if s in ('','-','…','...'):return None
 if not re.fullmatch(r'[+-]?\d+(?:\.\d+)?',s):raise ValueError('bad number '+s)
 n=float(s)
 if positive and not 0<=n<=1e9 or not positive and not -100<=n<=100000:raise ValueError('out of range')
 return s
def parse_rows(rows):
 out={};parent=None;unit=None;header=False
 for cells in rows:
  if cells in (['指标','绝对量','同比增长(%)'],['指标','绝对量','比上年增长(%)']):header=True;continue
  if not header or len(cells)!=3:continue
  label=norm(cells[0]);branch=label.removeprefix('其中:')
  if label in CORE:
   parent,unit=CORE[label];code=parent
  elif parent=='funding' and branch in FUND:code=parent+'_'+FUND[branch]
  elif parent=='funding' and branch=='其他资金':continue
  elif parent in REQUIRED-{'funding','land_purchase_area','land_purchase_value'} and branch in PROP:code=parent+'_'+PROP[branch]
  else:continue
  if code in out:raise ValueError('duplicate '+code)
  v=number(cells[1],True);y=number(cells[2])
  if v is None:raise ValueError('missing absolute '+code)
  out[code]={'code':'nbs_re_'+code,'label':label,'unit':unit,'val':v,'yoy':y}
 if not header or not REQUIRED<=set(out):raise ValueError('missing core '+str(REQUIRED-set(out)))
 expected=REQUIRED|{base+'_'+p for base in REQUIRED-{'funding','land_purchase_area','land_purchase_value'} for p in PROP.values()}|{'funding_'+f for f in FUND.values()}
 if set(out)!=expected:raise ValueError('missing detail '+str(expected-set(out)))
 for base in REQUIRED:
  vals=[float(v['val']) for k,v in out.items() if k.startswith(base+'_')]
  if sum(vals)>float(out[base]['val'])+len(vals):raise ValueError('components exceed total '+base)
 return list(out.values())
def parse_html(raw,url,k):
 y,m=map(int,k.split('-'));end=date(y,m,calendar.monthrange(y,m)[1]);u=urlsplit(url)
 if u.scheme!='https' or u.hostname!='www.stats.gov.cn':raise ValueError('not NBS original')
 t=html.fromstring(raw);titles=[norm(x.text_content()) for x in t.xpath('//title|//h1|//h2|//h3')]
 titlepat=rf'{y}年(?:1-{m}月份?|'+('上半年|' if m==6 else '')+('全年|' if m==12 else '')+r')?全国房地产开发(?:投资)?(?:和销售情况|增长[\d.]+%|下降[\d.]+%)'
 # For annual only, title without explicit month is allowed.
 if not any(re.search(titlepat,x) and (m==12 or f'1-{m}月' in x or (m==6 and '上半年'in x)) for x in titles):raise ValueError('title period mismatch '+str(titles[:3]))
 vals=[]
 for v in t.xpath('//text()'):
  a=re.fullmatch(r'\s*(?:发布时间[:：]?\s*)?(20\d\d)[-/年](\d{1,2})[-/月](\d{1,2})(?:日)?(?:\s+\d{1,2}:\d{2})?\s*',v)
  if a:
   d=date(*map(int,a.groups()))
   if end<d<=date(y+1 if m==12 else y,1 if m==12 else m+1,28):vals.append(d)
 if len(set(vals))!=1:raise ValueError('date ambiguity '+str(vals))
 pub=vals[0];caps={f'表1{y}年1-{m}月份全国房地产开发和销售情况',f'表1{y}年1-{m}月全国房地产开发和销售情况'}
 if m==6:caps.add(f'表1{y}年上半年全国房地产开发和销售情况')
 if m==12:caps.add(f'表1{y}年全国房地产开发和销售情况')
 candidates=[]
 for tab in t.xpath('//table'):
  cells=[[norm(c.text_content()) for c in tr.xpath('./td|./th')] for tr in tab.xpath('.//tr')]
  if not any(c==['指标','绝对量','同比增长(%)'] or c==['指标','绝对量','比上年增长(%)'] for c in cells):continue
  prev=[norm(x.text_content()) for x in tab.xpath('preceding::p')[-6:]]
  if not any(x in caps for x in prev+[c[0] for c in cells if c]):continue
  candidates.append(parse_rows(cells))
 if not candidates or any(x!=candidates[0] for x in candidates):raise ValueError('missing/conflicting Table 1')
 return {'source_url':url,'table_title':next(x for x in titles if re.search(titlepat,x)) .replace('-国家统计局',''),'published_at':str(pub),'period_end':str(end),'sha256':hashlib.sha256(raw).hexdigest(),'records':candidates[0]}
def main():
 import argparse,subprocess
 ap=argparse.ArgumentParser()
 ap.add_argument('--raw-dir',type=Path)
 ap.add_argument('--output',type=Path,required=True)
 a=ap.parse_args()
 base=Path(__file__).resolve().parent.parent/'data'
 sources=json.loads((base/'nbs_history_sources.json').read_text())
 manual=json.loads((base/'nbs_history_mirror_partial.json').read_text())
 out=list(manual);err=[]
 for r in sources:
  k=r['period_end'][:7]
  if not r['source_url'].startswith('https://www.stats.gov.cn/') or r.get('partial'):continue
  try:
   raw=(a.raw_dir/(k+'.html')).read_bytes() if a.raw_dir else subprocess.check_output(['curl','-fsSL','--max-time','45',r['source_url']])
   result=parse_html(raw,r['source_url'],k)
   if result['sha256']!=r['sha256']:raise ValueError('source content changed; review required')
   out.append(result)
  except Exception as e:err.append([k,str(e)])
 a.output.write_text(json.dumps(sorted(out,key=lambda x:x['period_end']),ensure_ascii=False))
 print('parsed',len(out),sum(len(x['records']) for x in out));print('\n'.join(str(x) for x in err))
 if err:raise SystemExit(1)
if __name__=='__main__':main()
