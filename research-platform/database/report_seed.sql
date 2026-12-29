-- Bind one JSON array from public/data/opinions.json as a psycopg parameter. Editorial role only.
WITH docs AS (
 SELECT d, CASE WHEN d->>'url' LIKE 'https://stock.finance.sina.com.cn/%%' THEN 'sina:'||substring(d->>'url' from 'rptid/([0-9]+)')
 WHEN d->>'url' LIKE 'https://www.stats.gov.cn/%%' THEN 'nbs:'||substring(d->>'url' from '_(\d+)\.html$')
 ELSE split_part(d->>'url','#',1) END AS key
 FROM jsonb_array_elements(%s::jsonb) d
), reports AS (
 INSERT INTO research.report_versions(source_key,source_url,title,organization,published_period,origin,status,metadata)
 SELECT key,d->>'url',d->>'title',d->>'org',d->>'date','editorial','published',d FROM docs
 ON CONFLICT DO NOTHING RETURNING id,metadata
), claims AS (
 INSERT INTO research.report_claims(report_id,topic,summary,label,series,observation_period)
 SELECT id,k,v,metadata->'labels'->k->>'label',metadata->'labels'->k->>'series',metadata->>'period'
 FROM reports CROSS JOIN LATERAL jsonb_each_text(metadata->'views') AS e(k,v)
 RETURNING report_id
)
SELECT (SELECT count(*) FROM reports) reports,(SELECT count(*) FROM claims) claims