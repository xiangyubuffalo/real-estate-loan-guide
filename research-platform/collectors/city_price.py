"""Official 70-city NBS price releases, read-only collection with immutable source snapshot.
No credentials. Validate complete city roster, publication date, index bases and source URL.
"""
import json, re, hashlib, argparse, calendar
from datetime import date
from pathlib import Path
from urllib.parse import urljoin,urlsplit
from urllib.request import urlopen,Request
from lxml import html
from concurrent.futures import ThreadPoolExecutor

INDEX='https://www.stats.gov.cn/sj/zxfb/'
ROSTER='北京 天津 石家庄 太原 呼和浩特 沈阳 大连 长春 哈尔滨 上海 南京 杭州 宁波 合肥 福州 厦门 南昌 济南 青岛 郑州 武汉 长沙 广州 深圳 南宁 海口 重庆 成都 贵阳 昆明 西安 兰州 西宁 银川 乌鲁木齐 唐山 秦皇岛 包头 丹东 锦州 吉林 牡丹江 无锡 徐州 扬州 温州 金华 蚌埠 安庆 泉州 九江 赣州 烟台 济宁 洛阳 平顶山 宜昌 襄阳 岳阳 常德 韶关 湛江 惠州 桂林 北海 三亚 泸州 南充 遵义 大理'.split()
def fetch(url):
    u=urlsplit(url)
    if u.scheme!='https' or u.hostname!='www.stats.gov.cn':raise ValueError('not official NBS URL')
    with urlopen(Request(url,headers={'User-Agent':'RealEstateResearch/1.0 (public statistics)'}),timeout=35) as f:
        if urlsplit(f.url).hostname!='www.stats.gov.cn':raise ValueError('redirect')
        return f.read()
def compact(s):return re.sub(r'\s+','',s)
def parse(raw, url, period):
    if urlsplit(url).hostname!='www.stats.gov.cn' or urlsplit(url).scheme!='https': raise ValueError('source')
    root=html.fromstring(raw,parser=html.HTMLParser(encoding='utf-8'))
    y,m=map(int,period.split('-')); title=compact(root.xpath('string(//title)'))
    # Information-disclosure mirror may have a generic HTML title; check visible main heading.
    if f'{y}年{m}月份70个大中城市商品住宅销售价格变动情况' not in title:
        if not any(f'{y}年{m}月份70个大中城市商品住宅销售价格变动情况' in compact(x.text_content()) for x in root.xpath('//h1|//h2|//h3')):
            raise ValueError('title')
    pubs=root.xpath('//meta[@name="PubDate"]/@content')
    if not pubs:
        txt=compact(root.text_content())
        match=re.search(r'(?:发布日期|发布时间)[:：]?(20\d\d)[-/年](\d{1,2})[-/月](\d{1,2})',txt)
    else:match=re.search(r'(20\d\d)[-/年](\d{1,2})[-/月](\d{1,2})',pubs[0])
    if not match:raise ValueError('publication date')
    pub=date(*map(int,match.groups()))
    if pub<=date(y,m,calendar.monthrange(y,m)[1]) or pub>date.today():raise ValueError('publication range')
    tables=[]
    for table in root.xpath('//table'):
        rows=table.xpath('.//tr')
        if len(rows)!=37:continue
        cells=lambda r:[compact(c.text_content()) for c in r.xpath('./td|./th')]
        header=cells(rows[0]); stride=len(header)//2
        if stride not in (3,4) or header[:3]!=['城市','环比','同比'] or header[stride:stride+3]!=['城市','环比','同比']:continue
        basis=cells(rows[1])
        if '上月=100' not in basis or '上年同月=100' not in basis:raise ValueError('index basis')
        values={}
        for row in rows[2:]:
            c=cells(row)
            if len(c)!=2*stride:raise ValueError('row size')
            for offset in (0,stride):
                city=c[offset]
                if city not in ROSTER or city in values:raise ValueError('city roster')
                vals=[float(v) for v in c[offset+1:offset+stride]]
                if not all(50<=v<=200 for v in vals):raise ValueError('index range')
                values[city]=vals[:2]+([vals[2]] if stride==4 else [None])
        if set(values)!=set(ROSTER):raise ValueError('incomplete roster')
        tables.append(values)
        if len(tables)==2:break
    if len(tables)!=2:raise ValueError('missing new/second-hand tables')
    # Captions independently validate ordering before using first two unique tables.
    txt=compact(root.text_content())
    caption1=f'表1：{y}年{m}月70个大中城市新建商品住宅销售价格指数'
    caption2=f'表2：{y}年{m}月70个大中城市二手住宅销售价格指数'
    if caption1 not in txt or caption2 not in txt or txt.find(caption1)>=txt.find(caption2):raise ValueError('captions')
    return {'period':period,'published':pub.isoformat(),'source':url,'sha256':hashlib.sha256(raw).hexdigest(),'values':[tables[0][c]+tables[1][c] for c in ROSTER]}
def discover(pages=5):
    links={}
    for i in range(pages):
        url=INDEX+(f'index_{i}.html' if i else 'index.html')
        root=html.fromstring(fetch(url),parser=html.HTMLParser(encoding='utf-8'))
        for a in root.xpath('//a[@href]'):
            m=re.fullmatch(r'(20\d\d)年(\d{1,2})月份70个大中城市商品住宅销售价格变动情况',compact(a.text_content()))
            if m:links[f'{m[1]}-{int(m[2]):02d}']=urljoin(url,a.get('href'))
    return links
def main():
    ap=argparse.ArgumentParser();ap.add_argument('--links');ap.add_argument('--raw-dir');ap.add_argument('--output',required=True);ap.add_argument('--pages',type=int,default=5);args=ap.parse_args()
    output=Path(args.output); old=json.loads(output.read_text()) if output.exists() else {'cities':ROSTER,'months':[],'revisions':[]}
    if old['cities']!=ROSTER:raise ValueError('roster changed')
    links=json.loads(Path(args.links).read_text()) if args.links else discover(args.pages)
    months={m['period']:m for m in old['months']}; revisions=old.get('revisions',[]); errors=[]
    for period,url in sorted(links.items()):
        try:
            raw=(Path(args.raw_dir)/f'price-{period}.html').read_bytes() if args.raw_dir else fetch(url)
            obj=parse(raw,url,period)
            if period in months:
                if months[period]['values']!=obj['values'] and not any(x['period']==period and x['values']==obj['values'] for x in revisions):
                    revisions.append({**obj,'review':'pending'})
            else:months[period]=obj
        except Exception as e:errors.append((period,str(e)))
    if not months:raise SystemExit('No verified periods: '+str(errors))
    updated={'cities':ROSTER,'months':sorted(months.values(),key=lambda x:x['period']),'revisions':revisions}
    if old!=updated or not output.exists():output.write_text(json.dumps(updated,ensure_ascii=False,separators=(',',':'))+'\n',encoding='utf-8')
    print('verified periods',len(months),'pending revisions',len(revisions),'failed',errors)
    if errors:raise SystemExit(2)
if __name__=='__main__':main()
