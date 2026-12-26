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

app = FastAPI(title="中国房地产研究平台 API", version="0.1.0", lifespan=lifespan)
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
