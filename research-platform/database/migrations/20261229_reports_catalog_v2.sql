ALTER TABLE research.report_versions DROP CONSTRAINT report_versions_origin_check, ADD CONSTRAINT report_versions_origin_check CHECK(origin IN ('editorial','sina','nbs','crossref'));
ALTER TABLE research.report_runs DROP CONSTRAINT report_runs_source_check, ADD CONSTRAINT report_runs_source_check CHECK(source IN ('sina','nbs','crossref'));
CREATE OR REPLACE FUNCTION research.append_report_batch(src text,batch jsonb,ref text,outcome text)
RETURNS int LANGUAGE SQL SECURITY DEFINER SET search_path=pg_catalog AS $body$
 WITH permitted AS (
 SELECT DISTINCT ON (item->>'key') item FROM jsonb_array_elements(batch) AS item
 WHERE outcome='ok' AND jsonb_array_length(batch)<=250
 AND item->>'date' ~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$'
 AND ((src='sina' AND item->>'url' ~ '^https://stock\.finance\.sina\.com\.cn/stock/go\.php/vReport_Show/kind/[a-z]+/rptid/[0-9]+/index\.phtml$'
 AND item->>'key'='sina:'||substring(item->>'url' from 'rptid/([0-9]+)'))
 OR (src='crossref' AND item->>'url' ~ '^https://doi\.org/10\.[0-9]{4,9}/[a-z0-9._()/:-]{1,200}$'
 AND item->>'key'='doi:'||substring(item->>'url' from 17))
 OR (src='nbs' AND item->>'url' ~ '^https://www\.stats\.gov\.cn/sj/(sjjd|zxfb|zxfbhjd)/[0-9]{6}/t[0-9]{8}_[0-9]+\.html$'
 AND item->>'key'='nbs:'||substring(item->>'url' from '_(\d+)\.html$')))
 ), fresh AS (
 INSERT INTO research.report_versions(source_key,source_url,title,organization,published_period,origin,metadata)
 SELECT item->>'key',item->>'url',item->>'title',item->>'org',item->>'date',src,
 jsonb_build_object('title',item->>'title','org',item->>'org','date',item->>'date')
 FROM permitted WHERE NOT EXISTS (SELECT 1 FROM research.report_versions r WHERE r.source_key=item->>'key'
 AND (r.title=item->>'title' OR (r.origin='editorial' AND (split_part(split_part(r.title,' - 国家统计局',1),' | ',1)=item->>'title' OR item->>'title' LIKE '%...' OR item->>'title' LIKE '%…')))
 AND r.published_period=item->>'date')
 ON CONFLICT DO NOTHING RETURNING id
 )
 INSERT INTO research.report_runs(source,run_ref,result,seen,added)
 VALUES(src,ref,outcome,jsonb_array_length(batch),(SELECT count(*) FROM fresh)) RETURNING added
$body$;
INSERT INTO research.schema_migrations(version) VALUES ('20261229_reports_catalog_v2');