CREATE TABLE research.report_versions (
 id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
 source_key text NOT NULL CHECK (length(source_key) BETWEEN 3 AND 1500),
 source_url text NOT NULL CHECK (source_url LIKE 'https://%' AND length(source_url)<=1800),
 title text NOT NULL CHECK (length(trim(title)) BETWEEN 4 AND 500),
 organization text NOT NULL CHECK (length(trim(organization)) BETWEEN 2 AND 150),
 published_period text NOT NULL CHECK (published_period ~ '^[0-9]{4}-(0[1-9]|1[012])(-[0-9]{2})?$'),
 published_on date GENERATED ALWAYS AS (CASE WHEN length(published_period)=10 THEN make_date(left(published_period,4)::int,substring(published_period,6,2)::int,right(published_period,2)::int) END) STORED,
 origin text NOT NULL CHECK(origin IN ('editorial','sina','nbs')),
 status text NOT NULL DEFAULT 'pending' CHECK(status IN ('published','pending','rejected')),
 metadata jsonb NOT NULL CHECK (jsonb_typeof(metadata)='object'),
 captured_at timestamptz NOT NULL DEFAULT clock_timestamp()
);
CREATE UNIQUE INDEX reports_content ON research.report_versions(source_key,origin,(md5(metadata::text)));
CREATE INDEX reports_queue ON research.report_versions(status,captured_at DESC);
CREATE TABLE research.report_claims (
 report_id bigint NOT NULL REFERENCES research.report_versions(id),
 topic text NOT NULL,
 summary text NOT NULL,
 label text NOT NULL,
 series text,
 observation_period text,
 PRIMARY KEY(report_id,topic)
);
CREATE TABLE research.report_runs (
 id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
 source text NOT NULL CHECK(source IN ('sina','nbs')),
 run_ref text NOT NULL CHECK(length(run_ref)<=120),
 checked_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 result text NOT NULL CHECK(result IN ('ok','error','restricted')),
 seen int NOT NULL,
 added int NOT NULL
);
CREATE FUNCTION research.append_report_batch(src text,batch jsonb,ref text,outcome text)
RETURNS int LANGUAGE SQL SECURITY DEFINER SET search_path=pg_catalog AS $body$
 WITH permitted AS (
 SELECT DISTINCT ON (item->>'key') item FROM jsonb_array_elements(batch) AS item
 WHERE outcome='ok' AND jsonb_array_length(batch)<=250
 AND item->>'date' ~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$'
 AND ((src='sina' AND item->>'url' ~ '^https://stock\.finance\.sina\.com\.cn/stock/go\.php/vReport_Show/kind/[a-z]+/rptid/[0-9]+/index\.phtml$'
 AND item->>'key'='sina:'||substring(item->>'url' from 'rptid/([0-9]+)'))
 OR (src='nbs' AND item->>'url' ~ '^https://www\.stats\.gov\.cn/sj/(sjjd|zxfb|zxfbhjd)/[0-9]{6}/t[0-9]{8}_[0-9]+\.html$'
 AND item->>'key'='nbs:'||substring(item->>'url' from '_(\d+)\.html$')))
 ), fresh AS (
 INSERT INTO research.report_versions(source_key,source_url,title,organization,published_period,origin,metadata)
 SELECT item->>'key',item->>'url',item->>'title',item->>'org',item->>'date',src,
 jsonb_build_object('title',item->>'title','org',item->>'org','date',item->>'date')
 FROM permitted WHERE NOT EXISTS (SELECT 1 FROM research.report_versions r WHERE r.source_key=item->>'key' AND r.title=item->>'title' AND r.published_period=item->>'date')
 ON CONFLICT DO NOTHING RETURNING id
 )
 INSERT INTO research.report_runs(source,run_ref,result,seen,added)
 VALUES(src,ref,outcome,jsonb_array_length(batch),(SELECT count(*) FROM fresh)) RETURNING added
$body$;
REVOKE ALL ON FUNCTION research.append_report_batch(text,jsonb,text,text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION research.append_report_batch(text,jsonb,text,text) TO nbs_actions_collector;
INSERT INTO research.schema_migrations(version) VALUES ('20261229_report_library');