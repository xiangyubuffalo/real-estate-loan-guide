"""Deterministic official NBS real-estate release collector, independent of any LLM.

Default mode writes through the existing reviewed SQL; --check-only is read-only.
"""
import argparse
import calendar
import hashlib
import json
import os
import re
import sys
import time
import unicodedata
from datetime import date, datetime, timedelta
from decimal import Decimal
from pathlib import Path
from urllib.parse import urljoin, urlsplit
from zoneinfo import ZoneInfo

import requests
from bs4 import BeautifulSoup
from requests.adapters import HTTPAdapter
from urllib3.util.retry import Retry

INDEX = "https://www.stats.gov.cn/sj/zxfb/"
BASELINE = date(2022, 2, 28)
TZ = ZoneInfo("Asia/Shanghai")
OFFICIAL_PATH = re.compile(r"/(?:sj/(?:zxfb|zxfbhjd)/|xxgk/sjfb/zxfb2020/|zwfwck/sjfb/)\d{6}/t\d[\d_]*\.html")
PERIOD_TITLE = re.compile(r"(\d{4})年(?:(?:1—(\d{1,2})月份)|上半年)?全国房地产(?:市场基本情况|开发和销售情况|开发投资和销售情况)")
BASE_ROWS = (
    ("nbs_re_investment", "亿元", ("房地产开发投资", "房地产开发投资额")),
    ("nbs_re_construction", "万平方米", ("房屋施工面积",)),
    ("nbs_re_starts", "万平方米", ("房屋新开工面积",)),
    ("nbs_re_completions", "万平方米", ("房屋竣工面积",)),
    ("nbs_re_sales_area", "万平方米", ("新建商品房销售面积", "商品房销售面积")),
    ("nbs_re_sales_value", "亿元", ("新建商品房销售额", "商品房销售额")),
    ("nbs_re_inventory", "万平方米", ("商品房待售面积", "新建商品房待售面积")),
    ("nbs_re_funding", "亿元", ("房地产开发企业本年到位资金", "房地产开发企业到位资金")),
)
LABELS = {f"{label}({unit})": (code, label, unit) for code, unit, names in BASE_ROWS for label in names}
MAX_PAGES = 12


class CollectionError(Exception):
    """Controlled error containing no credentials, SQL, or remote HTML."""


def compact(s):
    return re.sub(r"\s+", "", unicodedata.normalize("NFKC", s)).translate(str.maketrans({"–": "—", "−": "-", "－": "-"}))


def canonical_url(base, href):
    u = urlsplit(urljoin(base, href))
    if u.scheme != "https" or u.netloc != "www.stats.gov.cn" or not OFFICIAL_PATH.fullmatch(u.path):
        raise CollectionError("non-official article URL")
    return "https://www.stats.gov.cn" + u.path


def period_from_title(value):
    s = compact(value).replace("-", "—")
    s = re.sub(r"(?:-?国家统计局|—国家统计局)$", "", s)
    m = PERIOD_TITLE.fullmatch(s)
    if not m:
        return None
    year = int(m[1])
    month = int(m[2]) if m[2] else (6 if "上半年" in s else 12)
    if not 2 <= month <= 12 or not 2022 <= year <= 2100:
        raise CollectionError("invalid release title period")
    return date(year, month, calendar.monthrange(year, month)[1])


def next_period(d):
    y, m = (d.year + 1, 2) if d.month == 12 else (d.year, d.month + 1)
    return date(y, m, calendar.monthrange(y, m)[1])


def parse_date(s):
    m = re.search(r"(\d{4})[-/年](\d{1,2})[-/月](\d{1,2})", s)
    if not m:
        raise CollectionError("missing official publication date")
    return date(*map(int, m.groups()))


def parse_index(raw, page_url):
    soup = BeautifulSoup(raw, "html.parser")
    found = {}
    for a in soup.find_all("a", href=True):
        title = a.get("title") or a.get_text(strip=True)
        end = period_from_title(title)
        if end is None:
            continue
        url = canonical_url(page_url, a["href"])
        li = a.find_parent("li")
        if not li:
            raise CollectionError("missing release list metadata")
        published = parse_date(li.get_text(" ", strip=True))
        value = (end, published)
        if url in found and found[url] != value:
            raise CollectionError("conflicting release list entry")
        found[url] = value
    return [(url, end, published) for url, (end, published) in found.items()]


def numeric(value, lower, upper):
    s = compact(value).replace(",", "")
    if not re.fullmatch(r"[+-]?\d+(?:\.\d+)?", s):
        raise CollectionError("non-numeric official metric")
    d = Decimal(s)
    if not lower <= d <= upper:
        raise CollectionError("official metric out of range")
    return str(d)


def official_table(raw, url, expected_end, expected_date, today=None, historical=False):
    url = canonical_url(INDEX, url)
    today = today or datetime.now(TZ).date()
    soup = BeautifulSoup(raw, "html.parser")
    meta_title = soup.find("meta", attrs={"name": re.compile("^ArticleTitle$", re.I)})
    meta_date = soup.find("meta", attrs={"name": re.compile("^PubDate$", re.I)})
    if meta_title and meta_date:
        end = period_from_title(meta_title.get("content", ""))
        published = parse_date(meta_date.get("content", ""))
    elif historical:
        # Only the one-time backfill of already verified database source URLs uses
        # older official templates. Verify the rendered title, explicit date, and exact caption.
        titles = [x.get_text(strip=True) for x in soup.find_all(["title","h1","h2","h3"])]
        old = re.compile(r"(\d{4})年(?:(?:1—(\d{1,2})月份)|上半年)?全国房地产开发投资(?:增长|下降|同比增长|同比下降)[\d.]+%")
        periods = set()
        for t in titles:
            d = period_from_title(t)
            if not d:
                m = old.match(compact(t).replace("-", "—"))
                if m:
                    y, mo = int(m[1]), int(m[2]) if m[2] else (6 if "上半年" in t else 12)
                    d = date(y, mo, calendar.monthrange(y,mo)[1])
            if d:
                periods.add(d)
        visible_dates = set()
        for node in soup.find_all(string=re.compile(r"20\d\d[-年/]\d{1,2}[-月/]\d{1,2}")):
            txt = node.strip()
            if re.fullmatch(r"(?:发布时间[:：]\s*)?20\d\d[-年/]\d{1,2}[-月/]\d{1,2}(?:日)?(?:\s+\d{1,2}:\d{2})?", txt):
                visible_dates.add(parse_date(txt))
        if periods != {expected_end} or expected_date not in visible_dates:
            raise CollectionError("legacy publication title/date mismatch")
        end, published = expected_end, expected_date
    else:
        raise CollectionError("article lacks official title/date metadata")
    if end != expected_end or published != expected_date or not end < published <= today:
        raise CollectionError("article date/period does not match release index")
    # Match the actual caption immediately preceding its table, not any similar rows elsewhere.
    targets = {f"表1{end.year}年1—{end.month}月份全国房地产开发和销售情况"}
    if end.month == 6:
        targets.add(f"表1{end.year}年上半年全国房地产开发和销售情况")
    if end.month == 12:
        targets.add(f"表1{end.year}年全国房地产开发和销售情况")
    tables = []
    for table in soup.find_all("table"):
        caption = table.find("caption")
        if caption:
            title = compact(caption.get_text()).replace("-", "—")
        else:
            title = ""
            last_table = table.find_previous("table")
            for p in table.find_all_previous(["p", "h2", "h3", "table"], limit=12):
                if p == last_table or p.name == "table":
                    break
                content = compact(p.get_text()).replace("-", "—")
                if content:
                    title = content
                    break
        if title in targets:
            tables.append((table, title[2:]))
    if not tables:
        raise CollectionError("missing official Table 1")
    # NBS pages can contain identical desktop and mobile copies.
    # Require the exact same caption and normalized row cells in all copies.
    def fingerprint(t):
        return [tuple(compact(c.get_text()) for c in tr.find_all(["td", "th"], recursive=False))
                for tr in t.find_all("tr")]
    table, title = tables[0]
    if any(other_title != title or fingerprint(other) != fingerprint(table) for other, other_title in tables[1:]):
        raise CollectionError("conflicting copies of official Table 1")
    return url, end, published, title, table


def parse_report(raw, url, expected_end, expected_date, today=None, historical=False):
    url, end, published, title, table = official_table(raw, url, expected_end, expected_date, today, historical)
    records = {}
    header_seen = False
    for tr in table.find_all("tr"):
        cells = [compact(c.get_text()) for c in tr.find_all(["td", "th"], recursive=False)]
        if cells == ["指标", "绝对量", "同比增长(%)"] or (end.month == 12 and cells == ["指标", "绝对量", "比上年增长(%)"]):
            header_seen = True
        if not cells or cells[0] not in LABELS:
            continue
        if not header_seen or len(cells) != 3:
            raise CollectionError("unexpected Table 1 column order")
        code, label, unit = LABELS[cells[0]]
        if code in records:
            raise CollectionError("duplicate national metric")
        records[code] = dict(code=code, label=label, unit=unit,
                             val=numeric(cells[1], 0, 10**9),
                             yoy=numeric(cells[2], -100, 100000))
    if set(records) != {r[0] for r in BASE_ROWS}:
        raise CollectionError("Table 1 missing required national metrics")
    return dict(source_url=url, table_title=title, published_at=published.isoformat(),
                period_end=end.isoformat(), records=list(records.values()))


def session():
    s = requests.Session()
    s.headers.update({"User-Agent": "RealEstateResearchCollector/1.0 (research; daily official data check)",
                      "Accept": "text/html,application/xhtml+xml"})
    s.mount("https://", HTTPAdapter(max_retries=Retry(total=2, backoff_factor=2,
               status_forcelist=(429, 500, 502, 503, 504), allowed_methods=("GET",), respect_retry_after_header=False)))
    return s


def fetch(s, url):
    u = urlsplit(url)
    if u.scheme != "https" or u.netloc != "www.stats.gov.cn":
        raise CollectionError("non-official fetch origin")
    try:
        with s.get(url, timeout=(10, 25), allow_redirects=False, stream=True) as r:
            if r.status_code != 200:
                raise CollectionError(f"official source HTTP {r.status_code}")
            raw = bytearray()
            for chunk in r.iter_content(65536):
                raw.extend(chunk)
                if len(raw) > 4_000_000:
                    raise CollectionError("official HTML exceeded size bound")
            if not raw:
                raise CollectionError("empty official response")
            return bytes(raw)
    except requests.RequestException as exc:
        raise CollectionError(f"official source network error ({type(exc).__name__})") from None


def discover(s, latest):
    """Scan the official pages until the last fully verified period is located.
    Fail closed if a gap, ambiguous report, missing anchor or stale index is found.
    """
    by_period = {}
    for page in range(MAX_PAGES):
        url = INDEX if page == 0 else urljoin(INDEX, f"index_{page}.html")
        for article, end, published in parse_index(fetch(s, url), url):
            if end < latest:
                continue
            old = by_period.get(end)
            if old and old != (article, published):
                raise CollectionError(f"multiple official reports for period {end}")
            by_period[end] = (article, published)
        if latest in by_period:
            break
        time.sleep(1)
    if latest not in by_period:
        raise CollectionError("last verified period not found in official release list; manual check required")
    wanted = sorted(by_period)
    # If a release was missed, don't leap over it.
    for x, y in zip(wanted, wanted[1:]):
        if next_period(x) != y:
            raise CollectionError(f"missing official period after {x}")
    return [(by_period[p][0], p, by_period[p][1]) for p in wanted]


def connect():
    import psycopg
    from psycopg.rows import dict_row
    dsn = os.environ.get("NBS_DATABASE_URL")
    if not dsn:
        raise CollectionError("NBS_DATABASE_URL secret is not configured")
    return psycopg.connect(dsn, connect_timeout=15, row_factory=dict_row)


LATEST_SQL = """
SELECT max(period_end) AS latest FROM (
 SELECT o.period_end
 FROM research.observations o
 JOIN research.regions r ON r.id=o.region_id AND r.adcode='100000'
 JOIN research.indicators i ON i.id=o.indicator_id AND i.indicator_code=ANY(%s)
 JOIN research.observation_versions v ON v.observation_id=o.id
 JOIN research.source_documents d ON d.id=v.source_document_id
 WHERE o.statistical_scope='total' AND o.dimension='{}'::jsonb
 AND v.is_current AND v.review_status='approved' AND v.quality_status='passed'
 AND d.verification_status='verified'
 GROUP BY o.period_end HAVING count(DISTINCT i.id)=8
) AS verified
"""


def latest_in_db(conn):
    with conn.cursor() as cur:
        cur.execute(LATEST_SQL, ([x[0] for x in BASE_ROWS],))
        row = cur.fetchone()
    if not row or not row["latest"] or row["latest"] < BASELINE:
        raise CollectionError("verified history baseline absent")
    return row["latest"]


def ingest(conn, payload):
    sql = Path(__file__).with_name("ingest_nbs_daily.sql").read_text(encoding="utf-8")
    marker = "__PAYLOAD_SQL_LITERAL__"
    if sql.count(marker) != 1:
        raise CollectionError("invalid ingestion SQL marker")
    with conn.transaction(), conn.cursor() as cur:
        cur.execute("SELECT pg_advisory_xact_lock(20261226)")
        # Bound parameter, not SQL constructed from the remote website.
        cur.execute(sql.replace(marker, "%s"), (json.dumps(payload, ensure_ascii=False),))
        result = cur.fetchone()
        if not result:
            raise CollectionError("ingestion returned no audit record")
    return result


def failure_log(reason):
    # Do not include raw exceptions, DSNs, SQL or remote markup in visible logs.
    try:
        with connect() as conn, conn.cursor() as cur:
            cur.execute("""INSERT INTO research.ingestion_runs(source_id,ended_at,status,records_seen,records_inserted,error_message)
               SELECT id,now(),'failed',0,0,%s FROM research.data_sources WHERE source_code='nbs'""", (reason[:250],))
    except Exception as exc:
        print(f"Could not write failure audit ({type(exc).__name__})", file=sys.stderr)


def probe(s):
    for page in range(MAX_PAGES):
        url = INDEX if page == 0 else urljoin(INDEX, f"index_{page}.html")
        entries = parse_index(fetch(s, url), url)
        if entries:
            newest = max(e[1] for e in entries)
            matches = [e for e in entries if e[1] == newest]
            if len(matches) != 1:
                raise CollectionError("ambiguous newest report")
            return matches
        time.sleep(1)
    raise CollectionError("no monthly release found in official index")


def run(check_only, known_period=None, probe_latest=False):
    if probe_latest:
        latest = None
    elif check_only and known_period:
        latest = known_period
    else:
        with connect() as conn:
            latest = latest_in_db(conn)
    today = datetime.now(TZ).date()
    with session() as s:
        entries = probe(s) if probe_latest else discover(s, latest)
        payloads = []
        for url, end, published in entries:
            raw = fetch(s, url)
            payload = parse_report(raw, url, end, published, today)
            from collectors.nbs_detail import parse_detail
            detail = parse_detail(raw, url, end, published, today, payload)
            payloads.append((payload, detail))
            # Raw data are public; never print credentials or private DB data.
            print(json.dumps({"period": str(end), "official_source": url,
                              "html_sha256": hashlib.sha256(raw).hexdigest(),
                              "records": len(payload["records"]), "detail_records": len(detail["records"])}, ensure_ascii=False))
            time.sleep(1)
    if check_only:
        print(f"CHECK ONLY: parsed {len(payloads)} official report(s); no database writes")
        return 0
    # Read and validate the entire batch before touching production.
    with connect() as conn:
        from collectors.nbs_detail import ingest_detail
        for payload, detail in payloads:
            result = ingest(conn, payload)
            print(json.dumps(result, default=str, ensure_ascii=False))
            if result["status"] != "success":
                print("Review required; remaining periods were not published.", file=sys.stderr)
                return 1
            result = ingest_detail(conn, detail)
            print(json.dumps(result, default=str, ensure_ascii=False))
            if result["status"] != "success":
                print("Detail indicators require review; existing public values preserved.", file=sys.stderr)
                return 1
    return 0


def main():
    p = argparse.ArgumentParser()
    p.add_argument("--check-only", action="store_true")
    p.add_argument("--known-period", type=date.fromisoformat,
                   help="for offline/read-only testing; never used to determine production period")
    p.add_argument("--probe-latest", action="store_true", help="validate newest public report without any database access")
    args = p.parse_args()
    if (args.known_period or args.probe_latest) and not args.check_only:
        p.error("--known-period and --probe-latest are only valid with --check-only")
    if args.known_period and args.probe_latest:
        p.error("choose one read-only check mode")
    try:
        return run(args.check_only, args.known_period, args.probe_latest)
    except Exception as exc:
        reason = str(exc) if isinstance(exc, CollectionError) else f"collector error ({type(exc).__name__})"
        print(reason, file=sys.stderr)
        if not args.check_only:
            failure_log(reason)
        return 1


if __name__ == "__main__":
    raise SystemExit(main())
