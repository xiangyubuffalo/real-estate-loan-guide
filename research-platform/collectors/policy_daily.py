"""Daily official policy discovery. New records pending; revisions append only.
No credentials in source/logs. A source failure is not a successful no-update check.
"""
import argparse, hashlib, json, os, re, unicodedata, time
from datetime import date
from pathlib import Path
from urllib.parse import urljoin,urlsplit
from lxml import html
from .finance import fetch as fetch_once

SPECS=[
 ('人民银行','https://www.pbc.gov.cn/goutongjiaoliu/113456/113469/index.html',r'/goutongjiaoliu/113456/113469/[^/]+/index\.html$'),
 ('人民银行','https://www.pbc.gov.cn/goutongjiaoliu/113456/113469/11040-2.html',r'/goutongjiaoliu/113456/113469/[^/]+/index\.html$'),
 ('财政部税政司','https://szs.mof.gov.cn/zhengcefabu/',r'/zhengcefabu/\d{6}/t\d+_\d+\.htm$'),
 ('财政部税政司','https://szs.mof.gov.cn/zhengcefabu/index_1.htm',r'/zhengcefabu/\d{6}/t\d+_\d+\.htm$'),
 ('财政部金融司','https://jrs.mof.gov.cn/zhengcefabu/',r'/zhengcefabu/[^/]+/\d{6}/t\d+_\d+\.htm$'),
]
TOPIC=re.compile(r'房地产|住房|购房|房贷|商品房|住宅|土地增值税|土地供应|住宅用地|城市更新|保交楼|房屋|契税|公积金')
FORM=re.compile(r'通知|公告|意见|办法|条例|规定|决定|指引|工作方案|管理制度')
EXCLUDE=re.compile(r'解读|答记者问|会议|征求意见|发布会|新闻|图解|问答|报道|联合发布|正式发布')
GENERIC=re.compile(r'^中国人民银行公告\s*[〔﹝\[（]\s*20\d{2}\s*[〕﹞\]）]\s*第\d+号$')
def norm(s):return re.sub(r'\s+',' ',s or '').strip()
def compact(s):return re.sub(r'[\W_]+','',unicodedata.normalize('NFKC',s))
def key(title,d):return hashlib.sha256((compact(title)+str(d)).encode()).hexdigest()
def classify(t,agency):
 if '公积金' in t:return 'gjj'
 if '税' in t or '契税' in t:return 'tax'
 if any(s in t for s in ('信贷','贷款','金融','利率','融资','证券化','REITs')) or agency=='人民银行':return 'finance'
 if any(s in t for s in ('土','城市更新','用地')):return 'land'
 return 'housing'
def discover(raw,url,pat):
 dom=html.fromstring(raw); links={}
 for a in dom.xpath('//a[@href]'):
  u=urljoin(url,a.get('href'));p=urlsplit(u)
  if p.scheme!='https' or p.hostname!=urlsplit(url).hostname or not re.search(pat,p.path):continue
  t=norm(a.get('title') or a.text_content())
  if t:links[u]=t
 if len(links)<5:raise ValueError('目录结构异常或非官方内容页')
 return [(u,t) for u,t in links.items() if (TOPIC.search(t) and FORM.search(t) and not EXCLUDE.search(t)) or GENERIC.fullmatch(t)]
def metadata(d,names):
 for n in names:
  v=d.xpath('//meta[translate(@name,"ABCDEFGHIJKLMNOPQRSTUVWXYZ","abcdefghijklmnopqrstuvwxyz")=$n]/@content',n=n.lower())
  if v:return norm(v[0])
 return ''
def parse(raw,url,title,agency):
 d=html.fromstring(raw);actual=metadata(d,['ArticleTitle','title']) or norm(d.xpath('string(//h1[1])'))
 if not actual:raise ValueError('缺少文章标题')
 if compact(actual)!=compact(title):
  # official index may use truncated title; only accept prefix equality.
  if not compact(actual).startswith(compact(title.rstrip('… .'))):raise ValueError('标题与官方目录不符')
 title=actual
 nodes=d.xpath('//*[@id="zoom" or @id="ivs_content" or @id="mainText"]|//*[contains(concat(" ",normalize-space(@class)," ")," my_doccontent ") or contains(concat(" ",normalize-space(@class)," ")," TRS_Editor ") or contains(concat(" ",normalize-space(@class)," ")," trs_editor_view ")]')
 if not nodes:raise ValueError('未定位正文')
 node=nodes[0]
 for x in node.xpath('.//script|.//style|.//noscript'):x.drop_tree()
 body='\n\n'.join(norm(x) for x in node.text_content().splitlines() if norm(x))
 body=re.split(r'【打印】|【关闭】|责任编辑[:：]|扫一扫在手机打开当前页|点击查看[:：]',body)[0].strip()
 if not TOPIC.search(title):
  if not GENERIC.fullmatch(title) or not TOPIC.search(body[:400]):return None
 if len(body)<60 or len(body)>100000:raise ValueError('正文长度异常')
 pub=metadata(d,['PubDate','publishdate','publish_time','publishdateTime','pubtime','date'])
 if not re.match(r'^\d{4}-\d{2}-\d{2}',pub):
  # MOF timestamp printed above article, not an inferred signature.
  v=d.xpath('//*[contains(@class,"time") or contains(@id,"time")]/text()')
  pub=next((m.group() for x in v if (m:=re.search(r'20\d\d-\d\d-\d\d',x))), '')
 pub=pub[:10] if re.match(r'^\d{4}-\d{2}-\d{2}',pub) else None
 if pub and date.fromisoformat(pub)>date.today():raise ValueError('未来发布日期')
 def cn_date(m):
  try:return date(*map(int,m.groups())).isoformat()
  except ValueError:return None
 matches=list(re.finditer(r'(20\d{2})年\s*(\d{1,2})月\s*(\d{1,2})日',body[-100:]))
 issued=cn_date(matches[-1]) if matches and len(body[-100:].split('日')[-1].strip())<20 else None
 a=re.search(r'(?:自|从)(20\d{2})年\s*(\d{1,2})月\s*(\d{1,2})日起(?:施行|执行|实施|生效)',body)
 eff=cn_date(a) if a else None
 if not issued and not pub:raise ValueError('缺少可核实日期')
 if issued and issued>date.today().isoformat():raise ValueError('未来发文日期')
 number=next((n for n in re.findall(r'(?:中国人民银行公告|财金|财税|银发|建房|建金|国办发|自然资办发|税务总局公告)\s*[〔﹝\[]20\d{2}[〕﹞\]]\s*(?:第)?\d+号',title+' '+body[:80])),None)
 orgs=[x for x in ['中国人民银行','国家金融监督管理总局','财政部','税务总局','住房城乡建设部','自然资源部'] if x in title]
 if not orgs:
  orgs=[x for x in ['中国人民银行','财政部','税务总局','金融监管总局','住房城乡建设部','自然资源部'] if x in body[-150:]]
 org='、'.join(orgs) if orgs else ('中国人民银行' if agency=='人民银行' else '财政部（来源机构，发文机关待复核）')
 return dict(policy_key=key(title,issued or pub),title=title,organization=org,issued_at=issued,published_at=pub,effective_at=eff,document_number=number,category=classify(title+' '+body[:300],agency),document_type='document',content_kind='notice_only' if re.search(r'附件[:：]',body[-300:]) else 'full',content=body,sha256=hashlib.sha256(body.encode()).hexdigest(),source_url=url,review_status='pending')
def fetch(url):
 # Transient government site timeouts should not terminate a daily check.
 # A persistent error remains visible and causes a failed workflow.
 for attempt in range(3):
  try:return fetch_once(url)
  except Exception as exc:
   if attempt==2:raise
   print('SOURCE RETRY',url,type(exc).__name__,attempt+1,flush=True)
   time.sleep(2**(attempt+1))

def collect():
 docs=[];errors=[];seen=set();keys=set()
 for agency,url,pat in SPECS:
  try:
   links=discover(fetch(url),url,pat)
   print('INDEX OK',url,'candidates',len(links),flush=True)
  except Exception as e:
   errors.append((url,type(e).__name__));continue
  for u,t in links:
   if u in seen:continue
   seen.add(u)
   try:
    r=parse(fetch(u),u,t,agency)
    if r and r['policy_key'] not in keys:docs.append(r);keys.add(r['policy_key'])
   except Exception as e:errors.append((u,type(e).__name__,str(e)[:100]))
   time.sleep(.3)
 return docs,errors
def ingest(conn,docs):
 sql=(Path(__file__).parent/'ingest_policy.sql').read_text()
 inserted=0
 for d in docs:
  with conn.transaction(),conn.cursor() as cur:
   cur.execute('SELECT pg_advisory_xact_lock(20261228)')
   cur.execute(sql.replace('%','%%').replace('__PAYLOAD__','%s'),(json.dumps([d],ensure_ascii=False),))
   r=cur.fetchone()
   if not r or r[0] not in ('success','partial'):raise ValueError('Policy validation failed')
   inserted+=r[2];print('INGESTED',d['source_url'],r,flush=True)
 return inserted
def main():
 ap=argparse.ArgumentParser();ap.add_argument('--write',action='store_true');a=ap.parse_args()
 docs,errors=collect()
 print('verified new candidates',len(docs),flush=True)
 if a.write:
  import psycopg
  with psycopg.connect(os.environ['NBS_DATABASE_URL'],autocommit=True) as c:
   n=ingest(c,docs)
   with c.cursor() as cur:
    cur.execute("""INSERT INTO research.ingestion_runs(source_id,ended_at,status,records_seen,records_inserted,error_message)
     SELECT id,now(),%s,%s,%s,%s FROM research.data_sources WHERE source_code='national_policy'""",
     ('partial' if errors else 'success',len(docs),n,'official_source_check_failed' if errors else None))
 for e in errors:print('SOURCE CHECK FAILED',*e,flush=True)
 if errors:raise SystemExit(1)
if __name__=='__main__':main()
