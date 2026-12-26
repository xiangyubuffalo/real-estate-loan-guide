"""Public read-only API. Only approved, current values can be returned."""
import os
from contextlib import asynccontextmanager
from fastapi import FastAPI, HTTPException, Query
from fastapi.middleware.cors import CORSMiddleware
from psycopg_pool import ConnectionPool
from psycopg.rows import dict_row

pool = None

@asynccontextmanager
async def lifespan(app):
    global pool
    dsn = os.environ.get("DATABASE_URL")
    if not dsn:
        raise RuntimeError("DATABASE_URL is required; do not commit secrets")
    pool = ConnectionPool(conninfo=dsn, min_size=0, max_size=4, kwargs={"row_factory":dict_row}, open=True)
    yield
    pool.close()

app = FastAPI(title="中国房地产研究平台 API", version="0.2.0", lifespan=lifespan)
allowed = os.environ.get("CORS_ORIGINS","https://china-real-estate-research.onrender.com")
app.add_middleware(CORSMiddleware, allow_origins=[x.strip() for x in allowed.split(",")], allow_methods=["GET"], allow_headers=["Accept","Content-Type"])

@app.get("/healthz")
def healthz():
    with pool.connection() as conn:
        with conn.cursor() as cur:
            cur.execute("SELECT 1 AS ok")
            return {"status":"ok","database":bool(cur.fetchone()["ok"])}

@app.get("/api/v1/indicators")
def indicators():
    with pool.connection() as conn:
        with conn.cursor() as cur:
            cur.execute("SELECT indicator_code, name_zh, category, default_unit, time_basis, geography_level FROM research.indicators ORDER BY indicator_code")
            return cur.fetchall()

@app.get("/api/v1/market/series")
def series(indicator_code: str = Query(min_length=3,max_length=80),adcode: str = Query(default="100000",pattern=r"^[0-9]{6,12}$"), limit: int = Query(default=120,ge=1,le=500)):
    sql = """
    SELECT i.indicator_code, i.name_zh, r.adcode, o.period_start, o.period_end,
           v.value_numeric AS value, i.default_unit AS unit, v.yoy_percent,
           d.source_url, d.published_at, v.version_no
    FROM research.observation_versions v
    JOIN research.observations o ON o.id=v.observation_id
    JOIN research.indicators i ON i.id=o.indicator_id
    JOIN research.regions r ON r.id=o.region_id
    JOIN research.source_documents d ON d.id=v.source_document_id
    WHERE v.is_current AND v.review_status='approved' AND v.quality_status='passed'
      AND d.verification_status='verified' AND i.indicator_code=%s AND r.adcode=%s
    ORDER BY o.period_end DESC LIMIT %s
    """
    with pool.connection() as conn:
        with conn.cursor() as cur:
            cur.execute(sql,(indicator_code,adcode,limit))
            return cur.fetchall()

@app.get("/api/v1/market/monthly")
def monthly(indicator_code: str = Query(min_length=3,max_length=80), adcode: str = Query(default="100000",pattern=r"^[0-9]{6,12}$")):
    with pool.connection() as conn:
        with conn.cursor() as cur:
            cur.execute("""SELECT i.indicator_code,i.name_zh,r.adcode,m.period_start,m.period_end,
              m.value_numeric AS value,i.default_unit AS unit,NULL AS yoy_percent,
              d.source_url,d.published_at,v.version_no,p.source_url AS previous_source_url,
              'derived_monthly' AS basis
              FROM research.monthly_derived m JOIN research.indicators i ON i.id=m.indicator_id
              JOIN research.regions r ON r.id=m.region_id
              JOIN research.observation_versions v ON v.id=m.current_version_id
              JOIN research.observation_versions pv ON pv.id=m.previous_version_id
              JOIN research.source_documents d ON d.id=v.source_document_id
              JOIN research.source_documents p ON p.id=pv.source_document_id
              WHERE i.indicator_code=%s AND r.adcode=%s ORDER BY m.period_end DESC LIMIT 500""",(indicator_code,adcode))
            return cur.fetchall()

@app.get("/api/v1/market/coverage")
def coverage():
    with pool.connection() as conn:
        with conn.cursor() as cur:
            cur.execute("""SELECT period_end,count(*) AS expected,count(*) FILTER(WHERE available) AS available
                FROM research.monthly_coverage GROUP BY period_end ORDER BY period_end""")
            return cur.fetchall()


@app.get("/api/v1/market/ingestion-status")
def ingestion_status():
    # Read-only public metadata; never expose exception text, connection details or credentials.
    with pool.connection() as conn:
        with conn.cursor() as cur:
            cur.execute("""
                WITH last_run AS (
                  SELECT ir.ended_at,ir.status,ir.records_seen,ir.records_inserted
                  FROM research.ingestion_runs ir JOIN research.data_sources ds ON ds.id=ir.source_id
                  WHERE ds.source_code='nbs' ORDER BY ir.started_at DESC,ir.id DESC LIMIT 1
                )
                SELECT (SELECT max(period_end) FROM research.monthly_coverage WHERE available) AS latest_period,
                       (SELECT ended_at FROM last_run) AS last_checked_at,
                       (SELECT status FROM last_run) AS status,
                       (SELECT records_seen FROM last_run) AS records_seen,
                       (SELECT records_inserted FROM last_run) AS records_inserted,
                       (SELECT count(*) FROM research.observation_versions v
                        JOIN research.source_documents d ON d.id=v.source_document_id
                        JOIN research.data_sources s ON s.id=d.source_id
                        WHERE s.source_code='nbs' AND v.review_status='pending' AND NOT v.is_current) AS pending_review
            """)
            return cur.fetchone()
