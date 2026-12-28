"""Source-mapped pilot of public aggregate city statistics.
Source-specific parsing and explicit nulls. No individual records or assumptions.
"""
import re,json,hashlib,argparse
from urllib.parse import urlsplit
from pathlib import Path
from lxml import html
from datetime import date
ALLOWED={'tjj.beijing.gov.cn','tjj.sh.gov.cn','tjj.gz.gov.cn','tjj.sz.gov.cn','www.beijing.gov.cn'}
def parse(raw,doc):
    if urlsplit(doc['url']).hostname not in ALLOWED or urlsplit(doc['url']).scheme!='https':raise ValueError('official URL')
    root=html.fromstring(raw,parser=html.HTMLParser(encoding='utf-8'))
    title=root.xpath('string(//title)').strip();year,month=doc['period'].split('-')
    if year not in title:raise ValueError('wrong title year')
    if not doc['kind'].endswith('annual') and not (re.search(r'1[—–-]'+str(int(month))+r'月',title) or (doc['kind']=='bj' and {3:'一季度',6:'上半年',9:'前三季度'}.get(int(month),'__none__') in title)):raise ValueError('wrong title month')
    pubs=root.xpath('//meta[@name="PubDate"]/@content')
    if not pubs:raise ValueError('publication date')
    pub=pubs[0][:10];date.fromisoformat(pub)
    rows=[]; kind=doc['kind']
    def add(code,name,unit,val,yoy,basis='累计'):
        def n(x):return float(x) if x not in (None,'','—','-') else None
        val,yoy=n(val),n(yoy)
        if val is None and yoy is None:return
        if val is not None and val<0:raise ValueError('bad value')
        if yoy is not None and yoy<-100:raise ValueError('bad growth')
        rows.append(dict(code=code,name=name,unit=unit,value=val,yoy=yoy,basis=basis))
    t=' '.join(root.text_content().split()); num=r'([\d.]+)'
    def grab(pattern,code,name,unit='万平方米',basis='累计'):
        m=re.search(pattern,t)
        if m:
            sign=-1 if m[2]=='下降' else 1
            add(code,name,unit,m[1],sign*float(m[3]),basis)
    if kind=='bj':
        for code,label,pattern in [('starts','房屋新开工面积','房屋新开工面积'),('completions','房屋竣工面积','房屋竣工面积'),('sales','新建商品房销售面积','新建商品房销售面积'),('funding','开发企业到位资金','本年到位资金')]:
            unit='亿元' if code=='funding' else '万平方米'
            grab(pattern+num+unit+r'[，,](?:同比)?(增长|下降)'+num+'%',code,label,unit)
    elif kind=='bjannual':
        grab('二手房交易网签面积(?:\\[12\\])?'+num+'万平方米[，,](增长|下降)'+num+'%','secondhand','二手房交易网签面积',basis='年度')
    elif kind=='sh':
        parent=None
        for row in root.xpath('//table[1]//tr'):
            c=[''.join(x.itertext()).strip() for x in row.xpath('./td|./th')]
            if len(c)!=3:continue
            lookup={'房地产开发投资（亿元）':('investment','开发投资','亿元'),'施工面积':('construction','房屋施工面积','万平方米'),'新开工面积':('starts','房屋新开工面积','万平方米'),'竣工面积':('completions','房屋竣工面积','万平方米'),'销售面积':('sales','新建商品房销售面积','万平方米')}
            if c[0] in lookup:
                parent=lookup[c[0]];add(*parent,c[1],c[2],basis='累计覆盖' if parent[0]=='construction' else '累计')
            elif parent and re.sub(r'\s+','',c[0])=='#住宅':
                add(parent[0]+'_res',parent[1]+'·住宅',parent[2],c[1],c[2],basis='累计覆盖' if parent[0]=='construction' else '累计')
    elif kind=='gz':
        for row in root.xpath('//tr'):
            c=[''.join(x.itertext()).strip() for x in row.xpath('./td|./th')]
            if len(c)>=3 and '房地产开发' in c[:-2]:
                add('investment','开发投资','亿元',c[-2],c[-1])
    elif kind=='gzannual':
        grab('房地产开发业完成投资'+num+'亿元[，,]比上年(增长|下降)'+num+'%','investment','开发投资','亿元','年度')
    elif kind=='szannual':
        grab('全年新建商品房销售面积'+num+'万平方米[，,]比上年(增长|下降)'+num+'%','sales','新建商品房销售面积',basis='年度')
        m=re.search(r'全年房地产开发投资比上年(增长|下降)'+num+'%',t)
        if m:add('investment','开发投资','亿元',None,(-1 if m[1]=='下降' else 1)*float(m[2]),'年度')
    elif kind=='sz':
        m=re.search(r'房地产开发投资(增长|下降)'+num+'%',t)
        if m:add('investment','开发投资','亿元',None,(-1 if m[1]=='下降' else 1)*float(m[2]))
    if not rows or len(set(x['code'] for x in rows))!=len(rows):raise ValueError('missing or duplicate indicators')
    return {**doc,'title':title,'published':pub,'sha256':hashlib.sha256(raw).hexdigest(),'records':rows}
def main():
    p=argparse.ArgumentParser();p.add_argument('--sources',required=True);p.add_argument('--raw-dir',required=True);p.add_argument('--output',required=True);a=p.parse_args()
    docs=json.loads(Path(a.sources).read_text());results=[]
    for d in docs:
        results.append(parse((Path(a.raw_dir)/f"{d['kind']}-{d['period']}.html").read_bytes(),d))
    Path(a.output).write_text(json.dumps({'documents':results},ensure_ascii=False,separators=(',',':'))+'\n')
    print(len(results),'documents',sum(len(d['records']) for d in results),'observations')
if __name__=='__main__':main()
