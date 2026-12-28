"""Daily 70-city release check. No credentials; never replace accepted observations.
Writes atomic versioned snapshot only after every candidate validates. Official source
failure is a failing run, not a successful no-update. Revisions remain pending.
"""
import argparse,json,re,hashlib,os,tempfile
from pathlib import Path
from datetime import date
from urllib.parse import urljoin,urlsplit
from lxml import html
from city_price import INDEX,ROSTER,fetch,parse,compact

def links_from_index(raw,url):
    page=html.fromstring(raw,parser=html.HTMLParser(encoding='utf-8'))
    links={}
    for a in page.xpath('//a[@href]'):
        m=re.fullmatch(r'(20\d\d)年(\d{1,2})月份70个大中城市商品住宅销售价格变动情况',compact(a.text_content()))
        if not m:continue
        href=urljoin(url,a.get('href'));u=urlsplit(href)
        if u.scheme=='https' and u.hostname=='www.stats.gov.cn':
            p=f'{m[1]}-{int(m[2]):02d}'
            if 1<=int(m[2])<=12:links.setdefault(p,href)
    return links

def merge(old, candidates):
    if old.get('cities')!=ROSTER:raise ValueError('existing city roster mismatch')
    months={m['period']:m for m in old['months']}
    if len(months)!=len(old['months']):raise ValueError('duplicate accepted periods')
    revisions=list(old.get('revisions',[]))
    for obj in candidates:
        p=obj['period']
        if p not in months:months[p]=obj
        elif months[p]['values']!=obj['values'] and not any(x['period']==p and x['values']==obj['values'] for x in revisions):
            revisions.append({**obj,'review':'pending'})
    return {'cities':ROSTER,'months':sorted(months.values(),key=lambda m:m['period']),'revisions':revisions}

def run(path,loader=fetch):
    old=json.loads(path.read_text());expected=old['months'][-1]['period']
    links={}
    for i in range(2):
        u=INDEX+(f'index_{i}.html' if i else 'index.html')
        links.update(links_from_index(loader(u),u))
    if not links or max(links)<expected:raise ValueError('release listing incomplete or inaccessible')
    # Check currently published and all newer listed periods; prior accepted rows remain immutable.
    selected={k:v for k,v in links.items() if k>=expected}
    candidates=[parse(loader(u),u,p) for p,u in sorted(selected.items())]
    updated=merge(old,candidates)
    if old!=updated:
        fd,tmp=tempfile.mkstemp(dir=path.parent,prefix='.city-price-')
        try:
            with os.fdopen(fd,'w',encoding='utf-8') as f:f.write(json.dumps(updated,ensure_ascii=False,separators=(',',':'))+'\n')
            os.replace(tmp,path)
        finally:
            if os.path.exists(tmp):os.unlink(tmp)
    return {'latest':updated['months'][-1]['period'],'checked':len(candidates),'added':len(updated['months'])-len(old['months']),'pending':len(updated['revisions'])}

if __name__=='__main__':
    a=argparse.ArgumentParser();a.add_argument('--snapshot',required=True);args=a.parse_args()
    print(json.dumps(run(Path(args.snapshot)),ensure_ascii=False))
