"""Comparable city market series: parse only the public, same-scope monthly
new commercial-residential transaction table. Reports with figures in images
or inconsistent scope are curated, not estimated. No paywall or login."""
import datetime as dt
import gzip
import hashlib
import json
import re
from decimal import Decimal
from pathlib import Path
from urllib.request import Request, urlopen
from lxml import html

CITIES={"bj":"北京","sh":"上海","gz":"广州","sz":"深圳"}
URL="https://fdc.fang.com/data/house/house_{city}/d1-p3-s2/"
HEAD=["日期","成交套数(套)","成交面积(万㎡)","成交价格(元/㎡)","成交金额(亿元)"]

def parse_new(raw,city,checked_at):
    if raw[:2]==b"\x1f\x8b":raw=gzip.decompress(raw)
    root=html.fromstring(raw,parser=html.HTMLParser(encoding="utf-8"))
    candidates=[]
    for table in root.xpath("//table"):
        rows=[[" ".join(x.text_content().split()) for x in tr.xpath("./th|./td")] for tr in table.xpath(".//tr")]
        if rows and rows[0]==HEAD:candidates.append(rows[1:])
    if len(candidates)!=1:raise ValueError("unexpected or missing monthly table")
    sha=hashlib.sha256(raw).hexdigest()
    records=[]
    seen=set()
    for date,count,area,*_ in candidates[0]:
        if not re.fullmatch(r"\d{2}-(0[1-9]|1[0-2])",date):raise ValueError("invalid month")
        p="20"+date
        if p in seen:raise ValueError("duplicate month")
        seen.add(p)
        if not re.fullmatch(r"\d+",count) or not re.fullmatch(r"\d+(?:\.\d+)?",area):raise ValueError("missing or invalid numeric cells")
        if not 0<int(count)<100000 or not 0<Decimal(area)<2000:raise ValueError("out-of-range cell")
        for code,value in [("creis_new_count",int(count)),("creis_new_area",float(area))]:
            records.append(dict(city=CITIES[city],period=p,metric=code,value=value,precision="reported",source=URL.format(city=city),source_sha256=sha,checked_at=checked_at))
    if len(seen)<2:raise ValueError("insufficient history")
    return records

def key(r):return (r["metric"],r["city"],r["period"])

def merge(old,candidates):
    """Only accept same-coverage months across all four cities; revisions pending."""
    records={key(r):r for r in old["records"]}
    revisions=list(old.get("revisions",[]))
    complete={}
    for r in candidates:complete.setdefault((r["metric"],r["period"]),set()).add(r["city"])
    for r in candidates:
        if complete[(r["metric"],r["period"])]!=set(CITIES.values()):continue
        k=key(r)
        if k not in records:records[k]=r
        elif records[k]["value"]!=r["value"] and not any(key(x)==k and x["value"]==r["value"] for x in revisions):revisions.append({**r,"review":"pending"})
    return {**old,"records":sorted(records.values(),key=key),"revisions":revisions}

def read_public(url):
    with urlopen(Request(url,headers={"User-Agent":"RealEstateResearchCollector/1.0","Accept-Encoding":"identity"}),timeout=30) as res:
        if res.geturl()!=url:raise ValueError("unexpected redirect")
        return res.read()

def check_sources(snapshot, output):
    """Candidate-only check. Does not publish, respect provider robots policy."""
    import urllib.robotparser
    rp=urllib.robotparser.RobotFileParser("https://fdc.fang.com/robots.txt")
    rules=read_public("https://fdc.fang.com/robots.txt").decode("utf-8")
    if not re.search(r"(?im)^user-agent\s*:",rules):raise ValueError("provider robots policy unavailable; stop automated check")
    rp.parse(rules.splitlines())
    old=json.loads(snapshot.read_text())
    candidates=[]
    import time
    for c in CITIES:
        u=URL.format(city=c)
        if not rp.can_fetch("RealEstateResearchCollector",u):raise ValueError("provider does not permit automated access")
        candidates+=parse_new(read_public(u),c,dt.date.today().isoformat())
        time.sleep(3)
    new=merge(old,candidates)
    output.write_text(json.dumps(new,ensure_ascii=False,indent=2)+"\n",encoding="utf-8")
    return {"accepted_before":len(old["records"]),"proposed_total":len(new["records"]),"pending_revisions":len(new["revisions"])}

if __name__=="__main__":
    import argparse
    p=argparse.ArgumentParser();p.add_argument("--snapshot",type=Path,required=True);p.add_argument("--output",type=Path,required=True);a=p.parse_args()
    print(json.dumps(check_sources(a.snapshot,a.output),ensure_ascii=False))
