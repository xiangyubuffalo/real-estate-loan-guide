"""Public catalog metadata only. No report downloads or automated publication."""
import argparse
import datetime as dt
import json
import os
import re
import time
from html.parser import HTMLParser
from urllib.parse import urljoin, urlsplit
from urllib.robotparser import RobotFileParser

SINA = 'https://stock.finance.sina.com.cn/stock/go.php/vReport_List/kind/industry/index.phtml'
CIH = 'https://www.cih-index.com/report/list/p1/'
NBS = 'https://www.stats.gov.cn/sj/sjjd/'
AGENT = 'HousingResearchCatalog/1.0 (+https://github.com/xiangyubuffalo/real-estate-loan-guide)'
TOPIC = re.compile('房地产|房地[产産]|楼市|商品住宅|商品房|房贷|二手房|新房|住房市场|住宅市场|房价|住宅销售|住宅价格|地产行业|地产开发|地产及物管')
RID = re.compile(r'/stock/go\.php/vReport_Show/kind/[a-z]+/rptid/(\d+)/index\.phtml')
NID = re.compile(r'/sj/(?:sjjd|zxfb|zxfbhjd)/\d{6}/t(\d{8})_(\d+)\.html')
DATE = re.compile(r'20\d\d-\d\d-\d\d')

def clean(s):
    return ' '.join(s.split())

class Catalog(HTMLParser):
    def __init__(self):
        super().__init__()
        self.events = []
        self.rows, self.links, self.row, self.cell, self.a = [], [], None, None, None

    def handle_starttag(self, tag, attrs):
        if tag == 'tr':
            self.row = []
        if tag == 'td':
            self.cell = []
        if tag == 'a':
            self.a = [dict(attrs), []]

    def handle_data(self, data):
        if data.strip():
            self.events.append(data.strip())
        if self.cell is not None:
            self.cell.append(data)
        if self.a:
            self.a[1].append(data)

    def handle_endtag(self, tag):
        if tag == 'a' and self.a:
            attrs, words = self.a
            link = (attrs.get('href') or '', clean(attrs.get('title') or ''.join(words)))
            self.links.append(link)
            self.events.append(link)
            if self.row is not None:
                self.row.append(link)
            self.a = None
        if tag == 'td' and self.cell is not None:
            if self.row is not None:
                self.row.append(clean(''.join(self.cell)))
            self.cell = None
        if tag == 'tr' and self.row is not None:
            self.rows.append(self.row)
            self.row = None

SOURCES={
 'boc':'https://www.boc.cn/fimarkets/summarize/',
 'crea':'https://www.fangchan.com/data/',
 'fx':'https://www.fxbaogao.com/archives/industry/%E6%88%BF%E5%9C%B0%E4%BA%A7',
 'yx':'https://www.yanxiangreport.com/industry/services/real-estate',
 'hibor':'https://www.hibor.com.cn/elitelist.html'
}

def pilot(src,base,html):
    from bs4 import BeautifulSoup
    page=BeautifulSoup(html,'lxml')
    items=page.select('a[href]')
    print('pilot',src,'links',len(items))
    shown=0
    for a in items:
        title=clean(a.get_text(" ",strip=True))
        if not (TOPIC.search(title) or '经济金融展望' in title or (src=='hibor' and '证券-' in title)) or len(title)<9:
            continue
        print('pilot',src, str(a['href']).split('?')[0][:110],title[:62],[(p.name,p.get('class',[])[:2]) for p in [a,a.parent,a.parent.parent]],clean(a.parent.parent.get_text(' ',strip=True))[:120])
        shown+=1
        if shown>=3:break

def parse(src, base, html, today):
    page = Catalog()
    page.feed(html)
    page.close()
    found, valid, more = {}, 0, None
    for href, label in page.links:
        u = urlsplit(urljoin(base, href))
        if (src == 'sina' and label == '下一页' and u.netloc == urlsplit(base).netloc
                and u.path.startswith(urlsplit(SINA).path.split('/index.')[0]+'/')):
            more = 'https://' + u.netloc + u.path + ('?'+u.query if u.query else '')
    if src=='cih':
        active, words = None, []
        for event in page.events:
            if isinstance(event, tuple):
                href, title = event
                u = urlsplit(urljoin(base,href))
                hit = re.fullmatch(r'/report/detail/(\d+)(?:\.html)?',u.path)
                if hit and u.netloc==urlsplit(base).netloc:
                    words = []
                    active = (hit[1],title) if TOPIC.search(title) and 4<=len(title)<=500 else None
                    valid += 1
            elif active:
                words.append(event)
                d = re.search(r'时间\s*(20\d\d-\d\d-\d\d)', ' '.join(words[-2:]))
                if d:
                    num, title = active
                    if 0 <= (today-dt.date.fromisoformat(d[1])).days <= 60:
                        k = 'cih:'+num
                        found[k] = dict(key=k,title=title,date=d[1],org='中指研究院',
                                        url='https://www.cih-index.com/report/detail/'+num+'.html')
                    active = None
        if not valid:
            raise ValueError('unrecognized index')
        return found,None,valid
    for row in page.rows if src == 'sina' else [[a] for a in page.links]:
        cells = [s for s in row if isinstance(s, str) and s]
        for href, title in [x for x in row if isinstance(x, tuple)]:
            u = urlsplit(urljoin(base, href))
            if u.netloc != urlsplit(base).netloc:
                continue
            match = (RID if src == 'sina' else NID).fullmatch(u.path)
            if not match or not title:
                continue
            if src == 'sina':
                i = next((j for j,s in enumerate(cells) if DATE.fullmatch(s)), None)
                if i is None or i+1 >= len(cells):
                    continue
                day, org = cells[i:i+2]
            else:
                day = dt.datetime.strptime(match[1], '%Y%m%d').date().isoformat()
                org = '国家统计局'
            valid += 1
            if not TOPIC.search(title) or not 4 <= len(title) <= 500 or not 2 <= len(org) <= 150:
                continue
            if not 0 <= (today - dt.date.fromisoformat(day)).days <= 60:
                continue
            key = src + ':' + match[1 if src=='sina' else 2]
            if len(title)>len(found.get(key,{}).get('title','')):
                found[key] = dict(key=key, title=title, org=org, date=day,
                                  url='https://'+u.netloc+u.path)
    if not valid:
        raise ValueError('unrecognized catalog')
    return found, more, valid

def collect(src, base):
    import requests
    session = requests.Session()
    session.headers.update({'User-Agent':AGENT})
    def fetch(url):
        for attempt in range(3):
            try:
                r = session.get(url, timeout=(7,18), allow_redirects=False)
                if r.status_code < 500:
                    return r
            except (requests.Timeout,requests.ConnectionError):
                if attempt == 2:
                    raise
            time.sleep(2**attempt)
        raise RuntimeError('source unavailable')
    robots = fetch(urljoin(base,'/robots.txt'))
    for _ in range(3):
        if not robots.is_redirect:
            break
        target = urljoin(robots.url,robots.headers['Location'])
        dest = urlsplit(target)
        allowed = {urlsplit(base).netloc}
        if src=='sina':
            allowed.update({'finance.sina.com.cn','www.sina.com.cn'})
        if dest.scheme!='https' or dest.netloc not in allowed or dest.path not in ('/robots.txt','/robots.txt/') or dest.query:
            print('pilot',src,'robots redirect',dest.scheme,dest.hostname, dest.path[:40])
            raise PermissionError
        robots = fetch(target)
    rules = RobotFileParser()
    if robots.status_code == 200 and '<html' not in robots.text.lower():
        rules.parse(robots.content.decode('utf-8','replace').splitlines())
    elif robots.status_code in (404,410):
        rules.parse([])
    else:
        print(src, 'robots status', robots.status_code)
        raise PermissionError
    url, docs, seen = base, {}, set()
    today = dt.datetime.now(dt.timezone(dt.timedelta(hours=8))).date()
    for _ in range(4 if src=='sina' else 1):
        if not url or url in seen:
            break
        if not rules.can_fetch(AGENT,url):
            print(src,'robots disallow')
            raise PermissionError
        seen.add(url)
        time.sleep(max(2,rules.crawl_delay(AGENT) or 0))
        r = fetch(url)
        if r.status_code in (401,403,429):
            print(src,'catalog status',r.status_code)
            raise PermissionError
        if r.status_code!=200 or len(r.content)>4000000:
            print('pilot',src,r.status_code)
            raise RuntimeError('invalid response')
        try:
            html = r.content.decode('utf-8')
        except UnicodeDecodeError:
            html = r.content.decode('gb18030')
        if src in SOURCES:
            pilot(src,base,html)
            break
        rows, url, count = parse(src,url,html,today)
        docs.update(rows)
        print(src,'parsed',count,'catalog entries')
    return list(docs.values())

def crossref():
    """Public metadata API; only China housing titles with a complete publication day."""
    import requests
    today = dt.datetime.now(dt.timezone(dt.timedelta(hours=8))).date()
    start = today-dt.timedelta(days=60)
    records = {}
    for query in ('China housing market','Chinese real estate market'):
        time.sleep(2)
        response = requests.get('https://api.crossref.org/works',
            params={'query.title':query,'filter':f'from-pub-date:{start},until-pub-date:{today}',
                    'rows':80,'select':'DOI,title,publisher,published'},
            timeout=(7,35),headers={'User-Agent':AGENT},allow_redirects=False)
        if response.status_code in (403,429):
            raise PermissionError
        response.raise_for_status()
        items = response.json()['message']['items']
        print('crossref parsed',len(items),'catalog entries')
        for item in items:
            title = clean((item.get('title') or [''])[0])
            org = clean(item.get('publisher') or '')
            parts = item.get('published',{}).get('date-parts',[[]])[0]
            doi = item.get('DOI','').lower()
            if not re.fullmatch(r'10\.[0-9]{4,9}/[a-z0-9._()/:-]{1,200}',doi):
                continue
            if not (len(parts)==3 and 4<=len(title)<=500 and 2<=len(org)<=150):
                continue
            if not (re.search(r'\b(china|chinese)\b',title,re.I)
                    and re.search(r'\b(housing (market|price|demand|supply)|house price|property market|real estate|mortgage market)',title,re.I)):
                continue
            day=dt.date(*parts)
            if start<=day<=today:
                records[doi]=dict(key='doi:'+doi,org=org,title=title,date=str(day),url='https://doi.org/'+doi)
    return list(records.values())

def main():
    parser = argparse.ArgumentParser()
    parser.add_argument('--write', action='store_true')
    args = parser.parse_args()
    if not args.write:
        for src,base in SOURCES.items():
            try:
                collect(src,base)
            except Exception as e:
                print("pilot",src,type(e).__name__)
    bad = []
    for src, base in [('nbs',NBS),('nbs','https://www.stats.gov.cn/sj/zxfb/'),('sina',SINA),('crossref','API')]:
        try:
            data, outcome = crossref() if src=='crossref' else collect(src,base), 'ok'
        except Exception as e:
            data, outcome = [], 'restricted' if isinstance(e,PermissionError) else 'error'
            if outcome=="error" or src=="nbs":
                bad.append(src)
            else:
                print("::warning::"+src+" restricted; skipped without fetching reports")
            print(src,outcome,type(e).__name__)
        print(src,len(data),'candidates',base)
        if not args.write and src=='crossref':
            for item in data:
                print('Public DOI:',item['key'])
        if args.write:
            import psycopg
            try:
                with psycopg.connect(os.environ['NBS_DATABASE_URL'],connect_timeout=15) as db:
                    added = db.execute('SELECT research.append_report_batch(%s,%s::jsonb,%s,%s)',
                                       (src,json.dumps(data),os.environ['GITHUB_RUN_ID']+':'+base.rsplit('/',2)[-2] if src=='nbs' else os.environ['GITHUB_RUN_ID'],outcome)).fetchone()[0]
                print(src,added,'pending records added')
            except Exception as e:
                print(src,'database failure',type(e).__name__)
                bad.append(src)
    if bad:
        raise SystemExit('Incomplete run: '+','.join(bad))

if __name__=='__main__':
    main()
