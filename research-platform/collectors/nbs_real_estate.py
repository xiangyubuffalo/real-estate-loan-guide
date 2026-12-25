"""NBS national real estate release collector. Python 3.10+."""
import argparse, calendar, hashlib, json, re
from datetime import datetime, timezone
from pathlib import Path
from urllib.parse import urlparse
from decimal import Decimal
import requests
from bs4 import BeautifulSoup

INDICATORS = {
 "房地产开发投资": ("investment", "亿元", "ytd"),
 "房屋施工面积": ("construction", "万平方米", "ytd"),
 "房屋新开工面积": ("starts", "万平方米", "ytd"),
 "房屋竣工面积": ("completions", "万平方米", "ytd"),
 "新建商品房销售面积": ("sales_area", "万平方米", "ytd"),
 "新建商品房销售额": ("sales_value", "亿元", "ytd"),
 "商品房待售面积": ("inventory", "万平方米", "point_in_time"),
 "房地产开发企业本年到位资金": ("funding", "亿元", "ytd"),
}
def parse(html):
    soup = BeautifulSoup(html, "html.parser")
    title = soup.title.get_text(strip=True)
    m = re.search(r"(\d{4})年(?:1\s*[—–－-]\s*(\d{1,2})月份)?全国房地产市场基本情况", title)
    if not m:
        raise ValueError("Unsupported release title: " + title)
    year, month = int(m[1]), int(m[2] or 12)
    end = f"{year}-{month:02d}-{calendar.monthrange(year, month)[1]:02d}"
    rows = {}
    for table in soup.find_all("table"):
        candidate = {}
        for tr in table.find_all("tr"):
            cells = [re.sub(r"\s+", "", c.get_text()) for c in tr.find_all(["td","th"], recursive=False)]
            if len(cells) != 3: continue
            label = cells[0].replace("（","(").replace("）",")")
            for name, (code, unit, basis) in INDICATORS.items():
                if label != f"{name}({unit})": continue
                value, yoy = (Decimal(x.replace(",","").replace("−","-")) for x in cells[1:])
                if not value.is_finite() or not yoy.is_finite() or value < 0: raise ValueError(label)
                if code in candidate: raise ValueError("Duplicate indicator: " + code)
                candidate[code] = dict(indicator=code, original_label=cells[0], unit=unit, value=str(value), yoy_pct=str(yoy), region="CN", period_start=None if basis=="point_in_time" else f"{year}-01-01", period_end=end, basis=basis)
        if len(candidate)==len(INDICATORS):
            if rows: raise ValueError("Multiple matching tables")
            rows = candidate
    if not rows: raise ValueError("Required indicators missing; review source layout")
    return list(rows.values())

def collect(url, output):
    parsed = urlparse(url)
    if parsed.scheme != "https" or parsed.hostname != "www.stats.gov.cn" or parsed.username or parsed.password:
        raise ValueError("Only official HTTPS source allowed")
    response = requests.get(url, timeout=30, allow_redirects=False, headers={"User-Agent":"RealEstateResearchCollector/0.1"})
    if response.status_code != 200: raise ValueError(f"HTTP {response.status_code}")
    raw = response.content
    digest = hashlib.sha256(raw).hexdigest()
    output.mkdir(parents=True, exist_ok=True)
    (output / (digest+".html")).write_bytes(raw)
    rows = parse(raw)
    record = dict(source="NBS", source_url=url, sha256=digest, collected_at=datetime.now(timezone.utc).isoformat(), review_status="pending", records=rows)
    path = output / (digest+".json")
    if not path.exists(): path.write_text(json.dumps(record,ensure_ascii=False,indent=2),encoding="utf-8")
    return path

if __name__ == "__main__":
    p=argparse.ArgumentParser()
    p.add_argument("url")
    p.add_argument("--output",type=Path,default=Path("raw"))
    a=p.parse_args()
    print(collect(a.url,a.output))
