"""Official national finance collection. Read-only unless --write; append-only via existing schema."""
import argparse, calendar, hashlib, json, os, re, subprocess, tempfile, time
from datetime import date, timedelta
from decimal import Decimal
from pathlib import Path
from urllib.parse import urljoin, urlsplit
from lxml import html

BASE="https://www.pbc.gov.cn"
STATS=BASE+"/diaochatongjisi/116219/116225/index.html"
NEWS=BASE+"/goutongjiaoliu/113456/113469/index.html"
LPR=BASE+"/zhengcehuobisi/125207/125213/125440/3876551/index.html"
MORTGAGE=BASE+"/zhengcehuobisi/125207/125213/125440/125838/5470606/index.html"
YEAR_INDEX=BASE+"/diaochatongjisi/116219/116319/index.html"
PREFIX="pbc_"
Q={"一":3,"二":6,"三":9,"四":12}
METRICS={}
def metric(code,name,unit,basis,description=""):
    METRICS[PREFIX+code]=(name,unit,basis,description)
for code,name in [('loan_total','人民币各项贷款余额'),('household','住户人民币贷款余额'),('household_short','住户人民币短期贷款余额'),('household_long','住户人民币中长期贷款余额'),('household_deposits','住户人民币存款余额')]:
    metric(code,name,'亿元','period_end','人民银行金融机构人民币信贷收支表；住户中长期贷款不等于个人住房贷款。')
for code,name in [('re_total','人民币房地产贷款'),('re_development','房地产开发贷款'),('re_mortgage','个人住房贷款'),('re_purchase_legacy','个人购房贷款（旧口径）'),('re_building_dev','房产开发贷款（旧口径）'),('re_land_dev','地产开发贷款（旧口径）')]:
    metric(code,name+'余额','亿元','period_end','人民银行贷款投向统计报告，季度末数值；未披露留空，不以旧口径填充。')
    metric(code+'_ytd',name+'年内净增量','亿元','ytd','官方直接公布的年内增量，负值代表净减少。')
for code,name in [('hh_flow','住户人民币贷款'),('hh_short_flow','住户人民币短期贷款'),('hh_long_flow','住户人民币中长期贷款')]:
    metric(code+'_month',name+'当月净增量','亿元','monthly','金融统计数据报告，官方直接披露的当月增量。')
    metric(code+'_ytd',name+'年内净增量','亿元','ytd','金融统计数据报告，官方直接披露的累计增量。')
for code,name in [('lpr_1y','1年期贷款市场报价利率（LPR）'),('lpr_5y','5年期以上贷款市场报价利率（LPR）')]:
    metric(code,name,'%','monthly','全国银行间同业拆借中心受权公布；月份对应报价发布月，不是个人住房贷款实际利率。')
metric('mortgage_rate','新发放商业性个人住房贷款加权平均利率','%','quarterly','全国季度内新发放商业性个人住房贷款加权平均利率，不等同季末单月利率。')
metric('mortgage_rate_monthend','季末月个人住房贷款加权平均利率','%','monthly','货币政策执行报告中的季末月利率，与季度加权平均利率分开。')

for code,name,unit,basis in [
 ('gjj_deposit','住房公积金全年缴存额','亿元','annual'),
 ('gjj_withdrawal','住房公积金全年提取额','亿元','annual'),
 ('gjj_loan_issuance','住房公积金个人住房贷款发放额','亿元','annual'),
 ('gjj_loan_count','住房公积金个人住房贷款发放笔数','万笔','annual'),
 ('gjj_deposit_balance','住房公积金缴存余额','亿元','period_end'),
 ('gjj_loan_balance','住房公积金个人住房贷款余额','亿元','period_end')]:
    metric(code,name,unit,basis,'全国住房公积金年度报告（住建部、财政部、人民银行联合发布）；年度数据。')

def compact(s):
    return re.sub(r'\s+','',s).translate(str.maketrans({"，":",","；":";","：":":","％":"%","（":"(","）":")","−":"-","－":"-","。":"。"}))
def period(title):
    t=compact(title);m=re.search(r'(20\d{2})年(?:(\d{1,2})月|(?:前|第)?([一二三四])季度|(上半年))?',t)
    if not m:raise ValueError("无法识别统计期")
    y=int(m[1]);mo=int(m[2]) if m[2] else Q[m[3]] if m[3] else 6 if m[4] else 12
    if not 2015<=y<=2100 or not 1<=mo<=12:raise ValueError("统计期异常")
    return end(y,mo)
def end(y,m):return date(y,m,calendar.monthrange(y,m)[1]).isoformat()
def val(n,u='亿元',negative=False):
    v=Decimal(n.replace(',',''))*(10000 if u=='万亿元' else 1)
    if negative:v=-v
    if not -1e8<=v<=1e8:raise ValueError("金额越界")
    return str(v)
def row(code,p,v,yoy=None,basis=None):
    code=PREFIX+code
    name,unit,default,_=METRICS[code]
    b=basis or default; y,m=map(int,p.split('-')[:2])
    start=None if b=='period_end' else f'{y}-01-01' if b in ('ytd','annual') else f'{y}-{m-2:02d}-01' if b=='quarterly' else f'{y}-{m:02d}-01'
    if unit=='%' and not 0<=Decimal(v)<=30:raise ValueError("利率越界")
    return dict(code=code,period_end=p,period_start=start,value=str(v),yoy=None if yoy is None else str(yoy),label=name,unit=unit)
def official(url):
    u=urlsplit(url)
    return u.scheme=='https' and not u.username and not u.password and (u.hostname=='www.pbc.gov.cn' or (u.hostname and u.hostname.endswith('.gov.cn')))
def fetch(url):
    if not official(url):raise ValueError("非政府域名")
    import requests
    r=requests.get(url,timeout=(10,45),headers={'User-Agent':'RealEstateResearch/1.0 (public official statistical releases)'})
    r.raise_for_status()
    if not official(r.url) or len(r.content)>30_000_000:raise ValueError("来源或文件大小异常")
    return r.content
def tree(raw):return html.fromstring(raw)
def metadata(t):
    title=t.xpath('//meta[@name="ArticleTitle"]/@content')
    pub=t.xpath('//meta[@name="PubDate"]/@content')
    return title[0] if title else None,pub[0][:10] if pub else None
def para(t):
    return [compact(a.text_content()) for a in t.xpath('//p') if a.text_content().strip()]
def doc(title,url,pub,raw,rows):
    if not official(url) or not rows:raise ValueError("数据源/记录无效")
    if pub:
        pub=pub[:10]
        date.fromisoformat(pub)
        if pub>date.today().isoformat():raise ValueError("未来发布日期")
    if len({(r['code'],r['period_end']) for r in rows})!=len(rows):raise ValueError("重复指标")
    return dict(title=title,url=url,published=pub,sha256=hashlib.sha256(raw).hexdigest(),records=rows)
NUM=r'([\d,]+(?:\.\d+)?)(万亿元|亿元)'
def signed(m):return val(m[2],m[3],m[1]=='减少')
def parse_month(raw,title,url,pub=None):
    t=tree(raw);actual,p=metadata(t)
    if not actual or compact(actual)!=compact(title):raise ValueError("月报标题不符")
    # Citation date = original metadata, not migration timestamp.
    d=period(title);mo=int(d[5:7]);out=[]
    lines=para(t)
    for ix,line in enumerate(lines):
        h=re.search(r'住户(?:部门)?贷款(增加|减少)'+NUM+r'[^;。]{0,50}?短期贷款(增加|减少)'+NUM+r'[^;。]{0,25}?中长期贷款(增加|减少)'+NUM,line)
        if not h:continue
        prev=''.join(lines[max(0,ix-2):ix])+line[:h.start()]
        # Look at nearest explicit RMB lending time phrase, not report title.
        contexts=list(re.finditer(r'(当月|\d{1,2}月份?|前[一二三四五六七八九十两]+(?:个)?月|上半年|前三季度|一季度|全年|前\d+个月),?人民币贷款(?:增加|减少)',prev))
        if not contexts:continue
        token=contexts[-1][1]
        basis='ytd' if token.startswith('前') or token in ('上半年','一季度','全年') else 'month'
        if basis=='month' and token!='当月' and int(re.match(r'\d+',token)[0])!=mo:continue
        groups=h.groups()
        for j,c in enumerate(('hh_flow','hh_short_flow','hh_long_flow')):
            sign,n,u=groups[j*3:j*3+3];out.append(row(c+'_'+basis,d,val(n,u,sign=='减少')))
        break
    if not out:
        # The April 2022 release publishes categories by use instead of term.
        if d=='2022-04-30':
            for line in lines:
                m=re.search(r'住户贷款(增加|减少)'+NUM,line)
                if m and '住房贷款' in line:
                    out=[row('hh_flow_month',d,signed(m))];break
    return doc(title,url,p or pub,raw,out)
def parse_credit(raw,title,url,y):
    t=tree(raw)
    txt=compact(t.text_content())
    if '金融机构人民币信贷收支表' not in txt or '单位:亿元' not in txt:raise ValueError("信贷表标题或单位不符")
    cells=[[compact(c.text_content()) for c in tr.xpath('./td|./th')] for tr in t.xpath('//tr')]
    head=next(a for a in cells if a and a[0].startswith('项目Item'))
    periods=[(i,int(x[-2:])) for i,x in enumerate(head) if re.fullmatch(str(y)+r'\.\d{2}',x)]
    if [m for i,m in periods]!=list(range(1,13)):raise ValueError("信贷表年月不完整")
    selected={}
    for i,a in enumerate(cells):
        if not a:continue
        label=a[0]
        if '住户存款Deposits' in label:selected['household_deposits']=a
        if '各项贷款TotalLoans' in label:selected['loan_total']=a
        if '住户贷款LoanstoHouseholds' in label:
            selected['household']=a
            sub=cells[i+1:i+8]
            short=next((b for b in sub if b and '短期贷款' in b[0]),None)
            long=next((b for b in sub if b and '中长期贷款' in b[0]),None)
            if short is None or long is None:raise ValueError('住户贷款分项不符')
            selected['household_short']=short;selected['household_long']=long
    if len(selected)!=5:raise ValueError("信贷表缺项")
    out=[]
    for i,m in periods:
        if all(not a[i] for a in selected.values()):continue
        vals={k:Decimal(a[i].replace(',','')) for k,a in selected.items()}
        if any(v<=0 for v in vals.values()) or abs(vals['household']-vals['household_short']-vals['household_long'])>Decimal('0.03') or vals['household']>vals['loan_total']:raise ValueError("信贷表分项校验失败")
        for k,v in vals.items():out.append(row(k,end(y,m),v))
    return doc(title,url,None,raw,out)
def parse_rate(raw,title,url,pub,kind):
    t=tree(raw);actual,p=metadata(t)
    if not actual or compact(actual)!=compact(title):raise ValueError("利率公告标题不符")
    d=period(title);lines=compact(t.xpath('//body')[0].text_content())
    if kind=='mortgage':
        m=re.search(r'全国新发放商业性个人住房贷款加权平均利率(?:为|是)(\d+(?:\.\d+)?)%',lines)
        if not m:raise ValueError("无季度利率")
        out=[row('mortgage_rate',d,m[1])]
    else:
        a=re.search(r'1年期LPR(?:为|是)(\d+(?:\.\d+)?)%',lines)
        b=re.search(r'5年期以上LPR(?:为|是)(\d+(?:\.\d+)?)%',lines)
        if not a or not b:raise ValueError("LPR期限缺失")
        out=[row('lpr_1y',d,a[1]),row('lpr_5y',d,b[1])]
    return doc(title,url,p or pub,raw,out)
def parse_loan_text(raw,title,url,pub,txt):
    d=period(title);txt=compact(txt);out=[]
    if '房地产贷款' not in txt:raise ValueError("贷款投向报告正文缺失")
    names={'re_total':'房地产贷款','re_development':'房地产开发贷款','re_mortgage':'个人住房贷款','re_purchase_legacy':'个人购房贷款','re_building_dev':'房产开发贷款','re_land_dev':'地产开发贷款'}
    for code,label in names.items():
        m=re.search((r'(?<!房)' if code=='re_land_dev' else '')+re.escape(label)+r'(?:[1-9])?余额'+NUM,txt)
        if not m:continue
        tail=txt[m.end():m.end()+170].split('。')[0]
        yoy=re.search(r'同比(增长|下降|减少)(\d+(?:\.\d+)?)%',tail)
        out.append(row(code,d,val(m[1],m[2]),None if not yoy else ('-' if yoy[1]!='增长' else '')+yoy[2]))
        inc=re.search(r'(?:1-\d+月份?|1至\d+月|前[一二三四]季度|[一二三四]季度|上半年|全年|年内|前\d+个月)(增加|减少)'+NUM,tail)
        if inc and not (inc[0].startswith(('二季度','三季度','四季度'))):out.append(row(code+'_ytd',d,signed(inc)))
    if not any(r['code']=='pbc_re_total' for r in out):raise ValueError("无房地产贷款总量")
    return doc(title,url,pub,raw,out)
def parse_loan(raw,title,url,pub=None,fetcher=fetch):
    t=tree(raw);actual,p=metadata(t)
    if actual and compact(actual)!=compact(title):raise ValueError("投向报告标题不符")
    txt='\n'.join(para(t))
    if not re.search(r'房地产贷款(?:[1-9])?余额',txt):
        a=t.xpath('//a[contains(@href,".pdf")]')
        if not a:raise ValueError("没有官方报告附件")
        u=urljoin(url,a[0].get('href'));r=fetcher(u)
        return parse_loan_text(r,title,u,p or pub,pdf_text(r))
    return parse_loan_text(raw,title,url,p or pub,txt)
def pdf_text(raw):
    # CLI pdftotext for historical layout; no network models.
    with tempfile.TemporaryDirectory() as d:
        p=Path(d)/'f.pdf';p.write_bytes(raw);t=p.with_suffix('.txt')
        subprocess.run(['pdftotext','-layout',str(p),str(t)],check=True,timeout=30)
        return t.read_text()
def parse_mp(raw,title,url,pub,text):
    # Explicit table label, quarter-end month only. Avoid rounded introduction prose.
    d=period(title);lines=text.splitlines()
    valid=[]
    for l in lines:
        if '个人住房贷款加权平均利率' in l:
            m=re.search(r'个人住房贷款加权平均利率\s+(\d+(?:\.\d+)?)\s+[-−+\d.]',l)
            if m:valid.append(m[1])
    if not valid:
        t=compact(text)
        # Earlier reports state the specific quarter-end month's weighted average in prose.
        m=int(d[5:7])
        valid=re.findall(r'个人住房贷款(?:的)?加权平均利率为(\d+(?:\.\d+)?)%',t)
        valid+=re.findall(r'个人住房贷款利率[^。]{0,45}?'+str(m)+r'月份?加权平均利率为(\d+(?:\.\d+)?)%',t)
    if len(set(valid))!=1:raise ValueError("没有可唯一识别的精确季末月利率")
    return doc(title,url,pub,raw,[row('mortgage_rate_monthend',d,valid[0])])
def parse_gjj(raw,title,url,pub,text):
    d=period(title);t=re.sub(r'—\d+—|\[\d+\]','',compact(text));out=[]
    if '住房公积金' not in t:raise ValueError("不是公积金报告")
    for code,pattern in [
        ('gjj_deposit',r'缴存额([\d.]+)亿元'),
        ('gjj_withdrawal',r'提取额([\d.]+)亿元'),
        ('gjj_deposit_balance',r'缴存余额(?:为)?([\d.]+)亿元'),
        ('gjj_loan_count',r'(?:全年|发放)(?:住房公积金)?个人住房贷款([\d.]+)万笔'),
        ('gjj_loan_balance',r'(?:个人住房贷款余额|存量个人住房贷款[\d.]+万笔,?贷款余额)([\d.]+)亿元')]:
        m=re.search(pattern,t)
        if m:out.append(row(code,d,m[1]))
    m=re.search(r'(?<!累计)发放(?:住房公积金)?个人住房贷款[\d.]+万笔[^。]{0,80}?发放金额([\d.]+)亿元',t) or re.search(r'(?<!累计)发放(?:住房公积金)?个人住房贷款(?:[\d.]+万笔[、,])?([\d.]+)亿元',t)
    if m:out.append(row('gjj_loan_issuance',d,m[1]))
    if len(out)<4:raise ValueError("公积金年度报告关键指标不足")
    result=doc(title,url,pub,raw,out);result['source_code']='gjj_national';return result

def extract_index(raw,url,pattern):
    out={}
    for a in tree(raw).xpath('//a[@href]'):
        title=a.get('title') or a.text_content().strip()
        if not re.search(pattern,title):continue
        u=urljoin(url,a.get('href'))
        if not official(u):raise ValueError("目录链接不是官方来源")
        p=a.xpath('ancestor::td[1]//span[@class="hui12"]/text()')
        out[u]=(title,p[0] if p else None)
    return [(u,t,p) for u,(t,p) in out.items()]
def latest_documents():
    out=[];errors=[]
    specs=[(STATS,r'^20\d{2}年.*金融统计数据报告$',parse_month,3),
           (NEWS,r'^20\d{2}年.*金融机构贷款投向统计报告$',parse_loan,1),
           (LPR,r'^20\d{2}年.*受权公布贷款市场报价利率',lambda b,t,u,p:parse_rate(b,t,u,p,'lpr'),2),
           (MORTGAGE,r'^20\d{2}年.*全国新发放商业性个人住房贷款加权平均利率$',lambda b,t,u,p:parse_rate(b,t,u,p,'mortgage'),2)]
    for index,pattern,parser,n in specs:
        try:
            links=extract_index(fetch(index),index,pattern)
            if index==NEWS:
                # News list can have no loan report on first page; check recent 15 pages.
                for i in range(2,16):
                    if links:break
                    u=index.replace('index.html',f'11040-{i}.html')
                    links+=extract_index(fetch(u),u,pattern)
            if not links:raise ValueError("目录没有目标公告")
            for u,t,p in sorted(links,key=lambda a:period(a[1]),reverse=True)[:n]:
                out.append(parser(fetch(u),t,u,p))
        except Exception as e:errors.append((index,type(e).__name__,str(e)[:120]))
    try:
        y=date.today().year
        roots=extract_index(fetch(YEAR_INDEX),YEAR_INDEX,rf'^{y}年统计数据$')
        u=roots[0][0]
        credit=next(urljoin(u,a.get('href')) for a in tree(fetch(u)).xpath('//a[@href]') if a.text_content().strip()=='金融机构信贷收支统计')
        table=next(urljoin(credit,a.get('href')) for a in tree(fetch(credit)).xpath('//a[@href]') if a.text_content().strip()=='htm' and '金融机构人民币信贷收支表' in compact(a.xpath('ancestor::tr[1]')[0].text_content()) and not any(k in a.xpath('ancestor::tr[1]')[0].text_content() for k in ('存款类','全国性')))
        out.append(parse_credit(fetch(table),f'{y}年金融机构人民币信贷收支表',table,y))
    except Exception as e:errors.append((YEAR_INDEX,type(e).__name__,str(e)[:120]))
    try:
        index=BASE+"/zhengcehuobisi/125207/125227/125957/index.html"
        links=extract_index(fetch(index),index,r'^(?:201[5-9]|20[2-9]\d)年第[一二三四]季度中国货币政策执行报告$')
        for u,t,p in sorted(links,key=lambda a:period(a[1]),reverse=True)[:2]:
            article=tree(fetch(u));actual,pub=metadata(article)
            if actual and compact(actual)!=compact(t):raise ValueError("货币政策报告标题不符")
            a=article.xpath('//a[contains(@href,".pdf")]')
            pdf_url=urljoin(u,a[0].get('href'));raw=fetch(pdf_url)
            out.append(parse_mp(raw,t,pdf_url,pub or p,pdf_text(raw)))
    except Exception as e:errors.append(("monetary_report",type(e).__name__,str(e)[:120]))
    return out,errors
def ingest(conn,docs):
    sql=(Path(__file__).parent/'ingest_finance.sql').read_text()
    count=0
    for d in docs:
        with conn.transaction():
            with conn.cursor() as cur:
                cur.execute('SELECT pg_advisory_xact_lock(20261227)')
                # Execute each statement with bound JSON parameter; no credentials logged.
                cur.execute(sql.replace('%','%%').replace('__PAYLOAD__','%s'),(json.dumps([d],ensure_ascii=False),))
                result=cur.fetchone()
                if not result or result[0]!='success' and result[0]!='partial':raise RuntimeError("数据库核验失败")
                print(d['url'],result,flush=True);count+=result[2]
    return count
def main():
    ap=argparse.ArgumentParser();ap.add_argument('--write',action='store_true');ap.add_argument('--input');args=ap.parse_args()
    docs,errors=(json.loads(Path(args.input).read_text()),[]) if args.input else latest_documents()
    print("verified documents",len(docs),"rows",sum(len(d['records']) for d in docs))
    if args.write:
        import psycopg
        with psycopg.connect(os.environ['NBS_DATABASE_URL'],autocommit=True) as conn:ingest(conn,docs)
    for err in errors:print("SOURCE CHECK FAILED",err[0],err[1],err[2])
    if errors or not docs:raise SystemExit(1)
if __name__=='__main__':main()
