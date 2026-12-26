-- Historical import only; every document/record validated before append, never overwrites current data.
-- Execute in a transaction under pg_advisory_xact_lock(20261226).
WITH input AS (
 SELECT j->>'source_url' url,j->>'table_title' title,(j->>'published_at')::date pub,
 (j->>'period_end')::date period_end,j->>'sha256' hash,j->'records' records,COALESCE((j->>'partial')::boolean,false) partial
 FROM jsonb_array_elements(__PAYLOAD__::jsonb) j
), docs AS (
 SELECT p.*,s.id source_id,r.id region_id
 FROM input p JOIN research.data_sources s ON s.source_code='nbs' AND s.is_official AND s.verification_status='verified'
 CROSS JOIN research.regions r WHERE r.adcode='100000'
), rows AS (
 SELECT d.*,z.code,z.val,z.yoy,z.label,z.unit,i.id indicator_id,i.time_basis
 FROM docs d CROSS JOIN LATERAL jsonb_to_recordset(d.records)
 z(code text,val numeric,yoy numeric,label text,unit text)
 LEFT JOIN research.indicators i ON i.indicator_code=z.code AND i.default_unit=z.unit AND i.category IN ('market','land')
), gate AS (
 SELECT (SELECT count(*) FROM input)=(SELECT count(*) FROM docs)
 AND (SELECT count(*) FROM docs)>0
 AND NOT EXISTS(SELECT 1 FROM docs WHERE url !~ '^https://(www[.]stats[.]gov[.]cn/(sj/(zxfb|sjjd)/|xxgk/sjfb/zxfb2020/)[0-9]{6}/t[0-9_]+[.]html|app[.]www[.]gov[.]cn/govdata/gov/[0-9]{6}/[0-9]{2}/[0-9]+/picture_[0-9]+@2x[.]jpg)$'
 OR hash !~ '^[0-9a-f]{64}$' OR period_end<'2015-02-28' OR period_end>'2021-12-31'
 OR extract(month FROM period_end)=1 OR period_end<>(date_trunc('month',period_end)+interval '1 month -1 day')::date
 OR pub<=period_end OR pub>period_end+interval '1 month' OR (NOT partial AND jsonb_array_length(records)<>36)
 OR (partial AND (period_end<>'2015-07-31' OR url<>'https://www.stats.gov.cn/sj/sjjd/202302/t20230202_1896939.html' OR jsonb_array_length(records)<>7)))
 AND NOT EXISTS(SELECT 1 FROM rows WHERE indicator_id IS NULL OR val IS NULL OR val NOT BETWEEN 0 AND 1000000000 OR (yoy IS NOT NULL AND yoy NOT BETWEEN -100 AND 100000))
 AND (SELECT count(*) FROM rows)=(SELECT count(DISTINCT (indicator_id,region_id,period_end)) FROM rows)
 AND NOT EXISTS(SELECT 1 FROM docs p JOIN research.source_documents d ON d.source_url=p.url WHERE d.sha256::text IS DISTINCT FROM p.hash)
 AS valid
), new_docs AS (
 INSERT INTO research.source_documents(source_id,title,source_url,published_at,sha256,verification_status)
 SELECT source_id,title,url,pub,hash,'verified' FROM docs CROSS JOIN gate WHERE valid
 ON CONFLICT(source_url) DO NOTHING RETURNING id,source_url
), doc_ids AS (
 SELECT id,source_url FROM new_docs UNION ALL
 SELECT d.id,d.source_url FROM research.source_documents d JOIN docs p ON p.url=d.source_url
), targets AS (
 SELECT v.indicator_id,v.region_id,v.period_end,o.id old_obs
 FROM rows v LEFT JOIN research.observations o ON o.indicator_id=v.indicator_id AND o.region_id=v.region_id
 AND o.period_end=v.period_end AND o.statistical_scope='total' AND o.dimension='{}'::jsonb
), candidates AS (
 SELECT r.*,t.old_obs,EXISTS(SELECT 1 FROM research.observation_versions v WHERE v.observation_id=t.old_obs) revision
 FROM rows r JOIN targets t USING(indicator_id,region_id,period_end) CROSS JOIN gate
 WHERE gate.valid AND NOT EXISTS(SELECT 1 FROM research.observation_versions v
 WHERE v.observation_id=t.old_obs AND (v.is_current OR v.review_status='pending')
 AND v.value_numeric IS NOT DISTINCT FROM r.val AND v.yoy_percent IS NOT DISTINCT FROM r.yoy AND v.original_unit=r.unit)
), new_obs AS (
 INSERT INTO research.observations(indicator_id,region_id,period_start,period_end,statistical_scope,dimension)
 SELECT indicator_id,region_id,CASE WHEN time_basis='period_end' THEN NULL ELSE date_trunc('year',period_end)::date END,period_end,'total','{}'::jsonb FROM candidates WHERE old_obs IS NULL
 ON CONFLICT(indicator_id,region_id,period_end,statistical_scope,dimension) DO NOTHING
 RETURNING id,indicator_id,region_id,period_end
), obs AS (
 SELECT id,indicator_id,region_id,period_end FROM new_obs UNION ALL
 SELECT old_obs,indicator_id,region_id,period_end FROM targets WHERE old_obs IS NOT NULL
), versions AS (
 INSERT INTO research.observation_versions(observation_id,source_document_id,version_no,value_numeric,original_text,original_unit,yoy_percent,quality_status,review_status,is_current,revision_note)
 SELECT o.id,di.id,COALESCE((SELECT max(v.version_no) FROM research.observation_versions v WHERE v.observation_id=o.id),0)+1,
 c.val,c.val::text,c.unit,c.yoy,'passed',CASE WHEN c.revision THEN 'pending' ELSE 'approved' END,NOT c.revision,
 CASE WHEN c.revision THEN '官方记录变化，待人工复核' WHEN c.partial THEN '国家统计局官方解读直接披露；原始表1缺失，仅收录明确数值' WHEN c.url LIKE 'https://app.www.gov.cn/%' THEN '中国政府网转载国家统计局表1图件，逐行核对' ELSE '国家统计局历史月报表1，期间、单位、总量及分项校验通过' END
 FROM candidates c JOIN obs o USING(indicator_id,region_id,period_end) JOIN doc_ids di ON di.source_url=c.url
 RETURNING id,review_status
), audit AS (
 INSERT INTO research.review_events(entity_type,entity_id,action,actor,note)
 SELECT 'observation_version',id,review_status,'nbs_history','历史官方来源核验；新指标追加，修订保留旧版本' FROM versions
 RETURNING id
), result AS (
 SELECT CASE WHEN NOT valid THEN 'failed' WHEN EXISTS(SELECT 1 FROM versions WHERE review_status='pending') THEN 'partial' ELSE 'success' END status,
 (SELECT count(*) FROM rows)::int seen,(SELECT count(*) FROM versions)::int inserted,
 (SELECT count(*) FROM versions WHERE review_status='pending')::int pending FROM gate
), logged AS (
 INSERT INTO research.ingestion_runs(source_id,ended_at,status,records_seen,records_inserted,error_message)
 SELECT s.id,now(),r.status,r.seen,r.inserted,CASE WHEN r.status='failed' THEN 'historical_validation_failed' WHEN r.status='partial' THEN 'historical_revision_review_required' END
 FROM research.data_sources s CROSS JOIN result r WHERE s.source_code='nbs' RETURNING id
)
SELECT status,seen,inserted,pending FROM result
