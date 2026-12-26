"""Extended official NBS Table 1 property segments, funding and documented optional rows."""
import json
from decimal import Decimal
from datetime import date
from pathlib import Path
from collectors.nbs_daily import BASE_ROWS, LABELS, CollectionError, official_table, compact, numeric, parse_report

PROPERTY = (("residential", "住宅"), ("office", "办公楼"), ("commercial", "商业营业用房"))
FUNDING = (("domestic_loans", "国内贷款"), ("foreign_capital", "利用外资"), ("self_raised", "自筹资金"),
           ("deposits", "定金及预收款"), ("mortgages", "个人按揭贷款"))
STOCK = {"nbs_re_inventory"}
NON_ADDITIVE = {"nbs_re_inventory", "nbs_re_construction"}
OPTIONAL = {"二手房交易网签面积(万平方米)": ("nbs_re_secondhand_area", "二手房交易网签面积", "万平方米"),
            "土地购置面积(万平方米)": ("nbs_re_land_purchase_area", "土地购置面积", "万平方米"),
            "土地成交价款(亿元)": ("nbs_re_land_purchase_value", "土地成交价款", "亿元")}
CATALOG = {}
for base, unit, names in BASE_ROWS[:-1]:
    for suffix, name in PROPERTY:
        CATALOG[base+"_"+suffix] = (names[0]+"·"+name, unit, "period_end" if base in STOCK else "ytd", base not in NON_ADDITIVE)
for suffix, name in FUNDING:
    CATALOG["nbs_re_funding_"+suffix] = ("开发企业到位资金·"+name, "亿元", "ytd", True)
for code, name, unit in OPTIONAL.values():
    CATALOG[code] = (name, unit, "ytd", True)
REQUIRED = set(CATALOG) - {v[0] for v in OPTIONAL.values()}


def parse_detail(raw, url, end, published, today=None, core=None, historical=False):
    core = core or parse_report(raw, url, end, published, today, historical)
    url, end, published, title, table = official_table(raw, url, end, published, today, historical)
    totals = {r["code"]: Decimal(r["val"]) for r in core["records"]}
    records = {}
    parent = None

    def add(code, label, unit, cells, group=None):
        if code in records or len(cells) != 3:
            raise CollectionError("duplicate or malformed extended metric")
        val = numeric(cells[1], 0, 10**9)
        # A blank or dash is not a zero; the official absolute value can still be available.
        yoy = None if cells[2] in {"", "-", "—", "…", "..."} else numeric(cells[2], -100, 100000)
        if group and Decimal(val) > totals[group]:
            raise CollectionError("property/funding component exceeds official total")
        records[code] = dict(code=code, label=label, unit=unit, val=val, yoy=yoy)

    for tr in table.find_all("tr"):
        cells = [compact(c.get_text()) for c in tr.find_all(["td","th"], recursive=False)]
        if not cells:
            continue
        label = cells[0]
        if label in LABELS:
            parent = LABELS[label][0]
        elif label in OPTIONAL:
            code, name, unit = OPTIONAL[label]
            add(code, name, unit, cells)
            parent = None
        else:
            name = label.removeprefix("其中:")
            mapping = dict((name, suffix) for suffix, name in (FUNDING if parent == "nbs_re_funding" else PROPERTY))
            if parent and name in mapping:
                code = parent + "_" + mapping[name]
                if code in CATALOG:
                    add(code, name, CATALOG[code][1], cells, parent)
            else:
                parent = None
    if not REQUIRED.issubset(records):
        raise CollectionError("official Table 1 missing property or funding detail")
    # Land acquisition rows were discontinued after 2022; absence never becomes zero.
    if end.year == 2022 and not {"nbs_re_land_purchase_area","nbs_re_land_purchase_value"} <= records.keys():
        raise CollectionError("2022 Table 1 land rows missing")
    if end >= date(2026,8,1) and "nbs_re_secondhand_area" not in records:
        raise CollectionError("official second-hand contract area row missing")
    for base, *_ in BASE_ROWS:
        vals = [Decimal(r["val"]) for code,r in records.items() if code.startswith(base+"_")]
        # Independent rounding can add a few units; never infer missing categories.
        if sum(vals) > totals[base] + len(vals):
            raise CollectionError("components exceed group total")
    return dict(source_url=url, table_title=title, published_at=published.isoformat(), period_end=end.isoformat(),
                core=core["records"], records=list(records.values()))


def ingest_detail(conn, payload):
    sql = Path(__file__).with_name("ingest_nbs_detail.sql").read_text(encoding="utf-8")
    marker = "__PAYLOAD_SQL_LITERAL__"
    if sql.count(marker) != 1:
        raise CollectionError("invalid detail SQL marker")
    with conn.transaction(), conn.cursor() as cur:
        cur.execute("SELECT pg_advisory_xact_lock(20261226)")
        cur.execute(sql.replace(marker,"%s"), (json.dumps(payload,ensure_ascii=False),))
        res = cur.fetchone()
        if not res:
            raise CollectionError("detail ingestion returned no audit")
    return res
