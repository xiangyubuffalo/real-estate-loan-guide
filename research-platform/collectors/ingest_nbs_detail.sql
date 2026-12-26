-- Append official detail observations, only after all eight core observations match.
-- Run under pg_advisory_xact_lock(20261226); input is one bound JSON parameter.
WITH p AS (
 SELECT j->>'source_url' AS url,j->>'table_title' AS title,(j->>'published_at')::date AS published_at,
        (j->>'period_end')::date AS period_end,j->'records' AS records,j->'core' AS core
 FROM (SELECT __PAYLOAD_SQL_LITERAL__::jsonb j) a
), expected AS (
 SELECT i.id,i.indicator_code,i.default_unit,i.time_basis
 FROM research.indicators i
 WHERE i.indicator_code ~ '^nbs_re_(investment|construction|starts|completions|sales_area|sales_value|inventory)_(residential|office|commercial)$'
    OR i.indicator_code IN ('nbs_re_funding_domestic_loans','nbs_re_funding_foreign_capital','nbs_re_funding_self_raised',
      'nbs_re_funding_deposits','nbs_re_funding_mortgages','nbs_re_secondhand_area','nbs_re_land_purchase_area','nbs_re_land_purchase_value')
), rows AS (
 SELECT r.*,e.id indicator_id,e.time_basis
 FROM p CROSS JOIN LATERAL jsonb_to_recordset(p.records) r(code text,label text,unit text,val numeric,yoy numeric)
 LEFT JOIN expected e ON e.indicator_code=r.code AND e.default_unit=r.unit
), core AS (
 SELECT c.*,i.id indicator_id FROM p CROSS JOIN LATERAL jsonb_to_recordset(p.core)
  c(code text,unit text,val numeric,yoy numeric)
 JOIN research.indicators i ON i.indicator_code=c.code AND i.default_unit=c.unit
 WHERE i.indicator_code IN ('nbs_re_investment','nbs_re_construction','nbs_re_starts','nbs_re_completions',
 'nbs_re_sales_area','nbs_re_sales_value','nbs_re_inventory','nbs_re_funding')
), g AS (
 SELECT p.*,s.id source_id,r.id region_id,d.id doc_id
 FROM p JOIN research.data_sources s ON s.source_code='nbs' AND s.is_official
 JOIN research.regions r ON r.adcode='100000'
 LEFT JOIN LATERAL (
   SELECT d.id FROM research.source_documents d
   WHERE d.source_id=s.id AND split_part(d.source_url,'?',1)=p.url
   AND d.published_at=p.published_at AND d.verification_status='verified' ORDER BY d.id LIMIT 1
 ) d ON true
), verified AS (
 SELECT g.*,
   (g.doc_id IS NOT NULL AND g.url ~ '^https://www[.]stats[.]gov[.]cn/(sj/(zxfb|zxfbhjd)/|xxgk/sjfb/zxfb2020/|zwfwck/sjfb/)[0-9]{6}/t[0-9_]+[.]html$'
    AND extract(month FROM g.period_end)<>1 AND g.period_end>='2022-02-28'
    AND g.period_end=(date_trunc('month',g.period_end)+interval '1 month -1 day')::date
    AND g.published_at>g.period_end AND g.published_at<=(now() AT TIME ZONE 'Asia/Shanghai')::date
    AND (SELECT count(*) FROM core)=8 AND (SELECT count(DISTINCT code) FROM core)=8
    AND (SELECT count(DISTINCT c.code) FROM core c JOIN research.observations o ON o.indicator_id=c.indicator_id
       AND o.region_id=g.region_id AND o.period_end=g.period_end AND o.statistical_scope='total' AND o.dimension='{}'::jsonb
       JOIN research.observation_versions v ON v.observation_id=o.id AND v.is_current AND v.review_status='approved' AND v.quality_status='passed'
       JOIN research.source_documents d ON d.id=v.source_document_id AND d.verification_status='verified' AND d.source_id=g.source_id
       AND d.published_at=g.published_at
       WHERE v.value_numeric=c.val AND v.yoy_percent IS NOT DISTINCT FROM c.yoy AND v.original_unit=c.unit)=8
    AND (SELECT count(*) FROM rows)=(SELECT count(DISTINCT code) FROM rows)
    AND NOT EXISTS (SELECT 1 FROM rows WHERE indicator_id IS NULL OR val IS NULL OR NOT val BETWEEN 0 AND 1000000000 OR (yoy IS NOT NULL AND NOT yoy BETWEEN -100 AND 100000))
    AND (SELECT count(*) FROM rows WHERE code NOT IN ('nbs_re_secondhand_area','nbs_re_land_purchase_area','nbs_re_land_purchase_value'))=26
    AND (extract(year FROM g.period_end)<>2022 OR (SELECT count(*) FROM rows WHERE code IN ('nbs_re_land_purchase_area','nbs_re_land_purchase_value'))=2)
    AND (g.period_end<'2026-08-01' OR EXISTS(SELECT 1 FROM rows WHERE code='nbs_re_secondhand_area'))
   ) AS valid FROM g
), targets AS (
 SELECT o.id,o.indicator_id FROM research.observations o JOIN g ON o.region_id=g.region_id AND o.period_end=g.period_end
 WHERE o.statistical_scope='total' AND o.dimension='{}'::jsonb
), candidates AS (
 SELECT r.*,t.id old_obs,
   (EXISTS(SELECT 1 FROM research.observation_versions v WHERE v.observation_id=t.id)) AS revision
 FROM rows r CROSS JOIN verified g LEFT JOIN targets t ON t.indicator_id=r.indicator_id
 WHERE g.valid AND NOT EXISTS (
   SELECT 1 FROM research.observation_versions v WHERE v.observation_id=t.id AND (v.is_current OR v.review_status='pending')
   AND v.value_numeric IS NOT DISTINCT FROM r.val AND v.yoy_percent IS NOT DISTINCT FROM r.yoy AND v.original_unit=r.unit
 )
), new_obs AS (
 INSERT INTO research.observations(indicator_id,region_id,period_start,period_end,statistical_scope,dimension)
 SELECT c.indicator_id,g.region_id,CASE WHEN c.time_basis='period_end' THEN NULL ELSE date_trunc('year',g.period_end)::date END,g.period_end,'total','{}'::jsonb
 FROM candidates c CROSS JOIN verified g WHERE c.old_obs IS NULL
 ON CONFLICT(indicator_id,region_id,period_end,statistical_scope,dimension) DO NOTHING
 RETURNING id,indicator_id
), obs AS (
 SELECT id,indicator_id FROM new_obs UNION ALL SELECT id,indicator_id FROM targets
), added AS (
 INSERT INTO research.observation_versions(observation_id,source_document_id,version_no,value_numeric,original_text,original_unit,yoy_percent,quality_status,review_status,is_current,revision_note)
 SELECT o.id,g.doc_id,COALESCE((SELECT max(v.version_no) FROM research.observation_versions v WHERE v.observation_id=o.id),0)+1,
 c.val,c.val::text,c.unit,c.yoy,'passed',CASE WHEN c.revision THEN 'pending' ELSE 'approved' END,NOT c.revision,
 CASE WHEN c.revision THEN '细分指标官方数据变动，待人工复核' ELSE '统计局官方表1细分项，与八项总量核验通过；非人工审核' END
 FROM candidates c JOIN obs o ON o.indicator_id=c.indicator_id CROSS JOIN verified g
 RETURNING id,review_status
), audit AS (
 INSERT INTO research.review_events(entity_type,entity_id,action,actor,note)
 SELECT 'observation_version',id,review_status,'nbs_detail_collector','官方表1与核心数据交叉校验；变动保留既有公开版本' FROM added
 RETURNING id
), summary AS (
 SELECT g.*, (SELECT count(*) FROM rows) seen,(SELECT count(*) FROM added) inserted,
 (SELECT count(*) FROM added WHERE review_status='approved') approved,
 (SELECT count(*) FROM added WHERE review_status='pending') pending,
 (SELECT count(*) FROM rows r JOIN targets t ON t.indicator_id=r.indicator_id JOIN research.observation_versions v ON v.observation_id=t.id
  WHERE v.is_current AND v.review_status='approved' AND v.quality_status='passed'
    AND v.value_numeric IS NOT DISTINCT FROM r.val AND v.yoy_percent IS NOT DISTINCT FROM r.yoy AND v.original_unit=r.unit) matched
 FROM verified g
), run AS (
 INSERT INTO research.ingestion_runs(source_id,ended_at,status,records_seen,records_inserted,error_message)
 SELECT source_id,now(),CASE WHEN NOT valid THEN 'failed' WHEN approved+matched=seen THEN 'success' ELSE 'partial' END,seen::int,inserted::int,
 CASE WHEN NOT valid THEN 'detail_core_or_source_validation_failed' WHEN approved+matched<>seen THEN 'detail_revision_review_required' ELSE NULL END FROM summary
 RETURNING id,status,records_seen,records_inserted,error_message
)
SELECT run.*,summary.period_end,summary.approved,summary.pending,summary.matched FROM run CROSS JOIN summary
