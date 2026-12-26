"""Import one verified-format NBS collector JSON into the review queue.
Usage: python -m collectors.load_to_neon raw/<sha256>.json
Never auto-approves source values.
"""
import json, os, sys
from pathlib import Path
import psycopg
from psycopg.rows import dict_row

CODES = {
    "investment": "nbs_re_investment",
    "construction": "nbs_re_construction",
    "starts": "nbs_re_starts",
    "completions": "nbs_re_completions",
    "sales_area": "nbs_re_sales_area",
    "sales_value": "nbs_re_sales_value",
    "inventory": "nbs_re_inventory",
    "funding": "nbs_re_funding",
}

def import_file(filename):
    payload = json.loads(Path(filename).read_text(encoding="utf-8"))
    if payload["source"] != "NBS" or len(payload["records"]) != len(CODES):
        raise ValueError("Unexpected source or incomplete observation batch")
    if len({r["indicator"] for r in payload["records"]}) != len(CODES):
        raise ValueError("Duplicate or unknown indicators")
    if set(r["indicator"] for r in payload["records"]) != set(CODES):
        raise ValueError("Missing or unknown indicators")
    conn_str = os.environ.get("DATABASE_URL_UNPOOLED") or os.environ.get("DATABASE_URL")
    if not conn_str:
        raise RuntimeError("DATABASE_URL must be set in the runtime environment")
    with psycopg.connect(conn_str, row_factory=dict_row) as conn:
        with conn.cursor() as cur:
            cur.execute("SELECT id FROM research.data_sources WHERE source_code='nbs'")
            source = cur.fetchone()
            cur.execute("SELECT id FROM research.regions WHERE adcode='100000'")
            region = cur.fetchone()
            if not source or not region:
                raise RuntimeError("Run database migration first")
            cur.execute("""
                INSERT INTO research.source_documents(source_id,title,source_url,sha256,retrieved_at,verification_status)
                VALUES (%s,%s,%s,%s,%s,'pending')
                ON CONFLICT(source_url) DO UPDATE SET retrieved_at=EXCLUDED.retrieved_at
                RETURNING id
            """, (source["id"], "全国房地产市场基本情况", payload["source_url"], payload["sha256"], payload["collected_at"]))
            doc_id = cur.fetchone()["id"]
            queued = 0
            for item in payload["records"]:
                cur.execute("SELECT id FROM research.indicators WHERE indicator_code=%s", (CODES[item["indicator"]],))
                indicator = cur.fetchone()
                if indicator is None:
                    raise RuntimeError("Unknown metric " + item["indicator"])
                cur.execute("""
                    INSERT INTO research.observations(indicator_id,region_id,period_start,period_end)
                    VALUES (%s,%s,%s,%s)
                    ON CONFLICT(indicator_id,region_id,period_end,statistical_scope,dimension)
                    DO UPDATE SET period_start=EXCLUDED.period_start
                    RETURNING id
                """, (indicator["id"],region["id"],item["period_start"],item["period_end"]))
                obs = cur.fetchone()["id"]
                cur.execute("SELECT id FROM research.observation_versions WHERE observation_id=%s AND source_document_id=%s AND original_text=%s AND yoy_percent=%s", (obs,doc_id,item["value"],item["yoy_pct"]))
                if cur.fetchone():
                    continue
                cur.execute("SELECT COALESCE(MAX(version_no),0)+1 AS next_version FROM research.observation_versions WHERE observation_id=%s",(obs,))
                version = cur.fetchone()["next_version"]
                cur.execute("""
                    INSERT INTO research.observation_versions(observation_id,source_document_id,version_no,value_numeric,original_text,original_unit,yoy_percent,quality_status,review_status,is_current)
                    VALUES (%s,%s,%s,%s,%s,%s,%s,'pending','pending',FALSE)
                """,(obs,doc_id,version,item["value"],item["value"],item["unit"],item["yoy_pct"]))
                queued += 1
    return queued

if __name__ == "__main__":
    if len(sys.argv)!=2:
        raise SystemExit("Usage: python -m collectors.load_to_neon PATH_TO_JSON")
    print("Queued for review:", import_file(sys.argv[1]))
