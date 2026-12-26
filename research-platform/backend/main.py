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

app = FastAPI(title="中国房地产研究平台 API", version="0.3.0", lifespan=lifespan)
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
            if adcode != "100000":
                return []
            cur.execute("SELECT x.code AS indicator_code,i.name_zh,'100000' AS adcode,date_trunc('month',x.period)::date AS period_start,x.period AS period_end,x.monthly AS value,i.default_unit AS unit,NULL AS yoy_percent,x.source AS source_url,x.published AS published_at,x.version_no,x.previous_source AS previous_source_url,'derived_monthly' AS basis FROM (" + DASHBOARD_SQL.replace("%","%%") + ") x JOIN research.indicators i ON i.indicator_code=x.code WHERE x.code=%s AND x.monthly IS NOT NULL ORDER BY x.period DESC LIMIT 500",(indicator_code,))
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

# All approved national NBS Table 1 data in one compact read-only request.
# Derive a month only from adjacent same-year cumulative observations on additive flows.
DASHBOARD_SQL = """
WITH visible AS (
 SELECT i.indicator_code AS code,i.default_unit AS unit,i.time_basis,o.period_end AS period,
        v.value_numeric AS value,v.yoy_percent AS yoy,d.source_url AS source,d.published_at AS published,v.version_no,
        CASE WHEN i.time_basis='ytd' AND i.indicator_code NOT LIKE 'nbs_re_construction%' THEN true ELSE false END AS additive
 FROM research.observations o JOIN research.indicators i ON i.id=o.indicator_id
 JOIN research.regions r ON r.id=o.region_id AND r.adcode='100000'
 JOIN research.observation_versions v ON v.observation_id=o.id AND v.is_current
 JOIN research.source_documents d ON d.id=v.source_document_id AND d.verification_status='verified'
 WHERE i.indicator_code LIKE 'nbs_re_%' AND o.statistical_scope='total' AND o.dimension='{}'::jsonb
  AND v.review_status='approved' AND v.quality_status='passed'
), lagged AS (
 SELECT *,lag(value) OVER w AS prev_value,lag(period) OVER w AS prev_period,lag(source) OVER w AS prev_source
 FROM visible WINDOW w AS (PARTITION BY code ORDER BY period)
)
SELECT code,period,value,yoy,source,published,version_no,
 CASE WHEN additive AND extract(month FROM period)>2 AND prev_period=date_trunc('month',period)::date-1
      AND value>=prev_value THEN value-prev_value END AS monthly,
 CASE WHEN additive AND extract(month FROM period)>2 AND prev_period=date_trunc('month',period)::date-1
      AND value>=prev_value THEN prev_source END AS previous_source
FROM lagged ORDER BY period,code
"""

@app.get("/api/v1/market/dashboard")
def dashboard():
    with pool.connection() as conn:
        with conn.cursor() as cur:
            cur.execute("""SELECT indicator_code AS code,name_zh AS name,category,default_unit AS unit,time_basis,
               CASE WHEN time_basis='ytd' AND indicator_code NOT LIKE 'nbs_re_construction%' THEN true ELSE false END AS additive
               FROM research.indicators WHERE indicator_code LIKE 'nbs_re_%' ORDER BY indicator_code""")
            metrics=cur.fetchall()
            cur.execute(DASHBOARD_SQL)
            observations=cur.fetchall()
            return {"indicators":metrics,"observations":observations}

@app.get("/api/v1/finance/dashboard")
def finance_dashboard():
    """Only current, passed, approved official financial records; no public write API."""
    with pool.connection() as conn:
        with conn.cursor() as cur:
            cur.execute("""SELECT indicator_code AS code,name_zh AS name,description,
                  default_unit AS unit,time_basis
                  FROM research.indicators WHERE category='finance' AND indicator_code LIKE 'pbc_%'
                  ORDER BY indicator_code""")
            metrics=cur.fetchall()
            cur.execute("""SELECT i.indicator_code AS code,o.period_end AS period,o.period_start,
                       v.value_numeric AS value,v.yoy_percent AS yoy,
                       d.source_url AS source,d.published_at AS published,v.version_no,
                       s.organization_name AS organization
                FROM research.observations o
                JOIN research.indicators i ON i.id=o.indicator_id AND i.category='finance'
                JOIN research.regions r ON r.id=o.region_id AND r.adcode='100000'
                JOIN research.observation_versions v ON v.observation_id=o.id AND v.is_current
                JOIN research.source_documents d ON d.id=v.source_document_id AND d.verification_status='verified'
                JOIN research.data_sources s ON s.id=d.source_id AND s.is_official
                WHERE o.statistical_scope='total' AND o.dimension='{}'::jsonb
                AND v.review_status='approved' AND v.quality_status='passed'
                ORDER BY o.period_end,i.indicator_code""")
            records=cur.fetchall()
            cur.execute("""SELECT ir.ended_at,ir.status,ir.records_seen,ir.records_inserted
                FROM research.ingestion_runs ir JOIN research.data_sources s ON s.id=ir.source_id
                WHERE s.source_code='pbc_finance' ORDER BY ir.started_at DESC,ir.id DESC LIMIT 1""")
            status=cur.fetchone()
            return {"indicators":metrics,"observations":records,"last_run":status}

@app.get("/api/v1/finance/coverage")
def finance_coverage():
    with pool.connection() as conn:
        with conn.cursor() as cur:
            cur.execute("""SELECT i.indicator_code AS code,i.name_zh AS name,
              min(o.period_end) AS first_period,max(o.period_end) AS last_period,count(*) AS observations
              FROM research.indicators i JOIN research.observations o ON o.indicator_id=i.id
              JOIN research.observation_versions v ON v.observation_id=o.id
              JOIN research.source_documents d ON d.id=v.source_document_id
              JOIN research.regions r ON r.id=o.region_id
              WHERE i.category='finance' AND r.adcode='100000' AND o.statistical_scope='total'
               AND o.dimension='{}'::jsonb AND v.is_current AND v.review_status='approved'
               AND v.quality_status='passed' AND d.verification_status='verified'
              GROUP BY i.indicator_code,i.name_zh ORDER BY i.indicator_code""")
            return cur.fetchall()

# Public source-backed policy catalogue. Pending metadata is labelled, revisions
# are not silently promoted, and legal validity is not inferred from publication.
POLICY_COLUMNS = """
p.id,p.title,p.document_number,p.issuing_organization,p.category,
p.issued_at,p.published_at,p.effective_at,p.current_status,p.review_status,
p.document_type,v.id AS version_id,v.version_no,v.content_kind,
v.review_status AS version_review_status,v.recorded_at,
d.source_url,d.verification_status
"""
POLICY_JOINS = """
FROM research.policies p
JOIN research.policy_versions v ON v.policy_id=p.id AND v.is_current
JOIN research.source_documents d ON d.id=v.source_document_id AND d.verification_status='verified'
JOIN research.data_sources s ON s.id=d.source_id AND s.is_official
JOIN research.regions r ON r.id=p.region_id AND r.adcode='100000'
WHERE p.review_status IN ('approved','pending') AND v.review_status IN ('approved','pending')
"""

@app.get("/api/v1/policies")
def policy_catalogue():
    with pool.connection() as conn, conn.cursor() as cur:
        cur.execute("SELECT "+POLICY_COLUMNS+",left(v.content_text,160) AS excerpt "+POLICY_JOINS+
                    " ORDER BY coalesce(p.issued_at,p.published_at) DESC NULLS LAST,p.id DESC LIMIT 5000")
        records=cur.fetchall()
        cur.execute("""SELECT ir.ended_at,ir.status,ir.records_seen,ir.records_inserted
          FROM research.ingestion_runs ir JOIN research.data_sources s ON s.id=ir.source_id
          WHERE s.source_code='national_policy' ORDER BY ir.started_at DESC,ir.id DESC LIMIT 1""")
        return {"policies":records,"last_run":cur.fetchone()}

@app.get("/api/v1/policies/{policy_id}")
def policy_detail(policy_id: int):
    with pool.connection() as conn, conn.cursor() as cur:
        cur.execute("SELECT "+POLICY_COLUMNS+",v.content_text,v.content_sha256 "+POLICY_JOINS+" AND p.id=%s",(policy_id,))
        item=cur.fetchone()
        if not item: raise HTTPException(404,"Policy not found")
        cur.execute("""SELECT v.version_no,v.review_status,v.is_current,v.recorded_at,
          v.content_sha256,v.content_kind,d.source_url FROM research.policy_versions v
          JOIN research.source_documents d ON d.id=v.source_document_id AND d.verification_status='verified'
          WHERE v.policy_id=%s ORDER BY v.version_no DESC""",(policy_id,))
        return {**item,"versions":cur.fetchall()}
