-- Append only: verified official releases, duplicate exact values skipped; changes queued for review.
-- Parameter: JSON array of source documents. Execute in a transaction with pg_advisory_xact_lock(20261227).
WITH input AS (
 SELECT j->>'url' url,j->>'title' title,(j->>'published')::date pub,j->>'sha256' hash,j->'records' records,
        COALESCE(j->>'source_code','pbc_finance') source_code
 FROM jsonb_array_elements(__PAYLOAD__::jsonb) j
), docs AS (
 SELECT p.*,s.id source_id,r.id region_id,
  CASE WHEN EXISTS(SELECT 1 FROM research.source_documents d WHERE d.source_url=p.url AND d.sha256::text IS DISTINCT FROM p.hash)
       THEN p.url||'#sha256='||p.hash ELSE p.url END stored_url
 FROM input p JOIN research.data_sources s ON s.source_code=p.source_code AND s.is_official AND s.verification_status='verified'
 CROSS JOIN research.regions r WHERE r.adcode='100000'
), rows AS (
 SELECT d.*,z.code,z.period_end,z.period_start,z.value,z.yoy,z.label,z.unit,i.id indicator_id,i.time_basis
 FROM docs d CROSS JOIN LATERAL jsonb_to_recordset(d.records)
 z(code text,period_end date,period_start date,value numeric,yoy numeric,label text,unit text)
 LEFT JOIN research.indicators i ON i.indicator_code=z.code AND i.default_unit=z.unit AND i.category='finance'
), gate AS (
 SELECT (SELECT count(*) FROM input)=(SELECT count(*) FROM docs)
  AND (SELECT count(*) FROM docs)>0
  AND NOT EXISTS(SELECT 1 FROM docs WHERE url !~ '^https://[a-zA-Z0-9.-]+[.]gov[.]cn/' OR hash !~ '^[0-9a-f]{64}$' OR pub>(now() AT TIME ZONE 'Asia/Shanghai')::date OR jsonb_array_length(records)=0)
  AND NOT EXISTS(SELECT 1 FROM rows WHERE indicator_id IS NULL OR value IS NULL OR abs(value)>100000000 OR period_end<'2015-01-01' OR period_end>(date_trunc('month',now() AT TIME ZONE 'Asia/Shanghai')+interval '1 month -1 day')::date
    OR period_end<>(date_trunc('month',period_end)+interval '1 month -1 day')::date OR (unit='%' AND NOT value BETWEEN 0 AND 30)
    OR (pub IS NOT NULL AND pub<period_end AND code NOT IN ('pbc_lpr_1y','pbc_lpr_5y'))
    OR (yoy IS NOT NULL AND NOT yoy BETWEEN -100 AND 100000))
  AND (SELECT count(*) FROM rows)=(SELECT count(DISTINCT (indicator_id,region_id,period_end)) FROM rows) AS valid
), new_doc AS (
 INSERT INTO research.source_documents(source_id,title,source_url,published_at,sha256,verification_status)
 SELECT source_id,title,stored_url,pub,hash,'verified' FROM docs CROSS JOIN gate WHERE valid
 ON CONFLICT(source_url) DO NOTHING RETURNING id,source_url
), doc_ids AS (
 SELECT id,source_url FROM new_doc UNION ALL
 SELECT d.id,d.source_url FROM research.source_documents d JOIN docs p ON p.stored_url=d.source_url
), targets AS (
 SELECT v.indicator_id,v.region_id,v.period_end,o.id old_obs
 FROM rows v LEFT JOIN research.observations o ON o.indicator_id=v.indicator_id AND o.region_id=v.region_id
 AND o.period_end=v.period_end AND o.statistical_scope='total' AND o.dimension='{}'::jsonb
), candidates AS (
 SELECT r.*,t.old_obs,EXISTS(SELECT 1 FROM research.observation_versions v WHERE v.observation_id=t.old_obs) revision
 FROM rows r JOIN targets t USING(indicator_id,region_id,period_end) CROSS JOIN gate
 WHERE gate.valid AND NOT EXISTS(SELECT 1 FROM research.observation_versions v
   WHERE v.observation_id=t.old_obs AND (v.is_current OR v.review_status='pending')
    AND v.value_numeric IS NOT DISTINCT FROM r.value AND v.yoy_percent IS NOT DISTINCT FROM r.yoy AND v.original_unit=r.unit)
), new_obs AS (
 INSERT INTO research.observations(indicator_id,region_id,period_start,period_end,statistical_scope,dimension)
 SELECT indicator_id,region_id,period_start,period_end,'total','{}'::jsonb FROM candidates WHERE old_obs IS NULL
 ON CONFLICT(indicator_id,region_id,period_end,statistical_scope,dimension) DO NOTHING
 RETURNING id,indicator_id,region_id,period_end
), obs AS (
 SELECT id,indicator_id,region_id,period_end FROM new_obs UNION ALL
 SELECT old_obs,indicator_id,region_id,period_end FROM targets WHERE old_obs IS NOT NULL
), versions AS (
 INSERT INTO research.observation_versions(observation_id,source_document_id,version_no,value_numeric,original_text,original_unit,yoy_percent,quality_status,review_status,is_current,revision_note)
 SELECT o.id,di.id,COALESCE((SELECT max(v.version_no) FROM research.observation_versions v WHERE v.observation_id=o.id),0)+1,
   c.value,c.value::text,c.unit,c.yoy,'passed',CASE WHEN c.revision THEN 'pending' ELSE 'approved' END,NOT c.revision,
   CASE WHEN c.revision THEN '官方记录变化，待人工复核' ELSE '官方原始报告、标题、期间、单位及数值检查通过；自动核验，非人工审核' END
 FROM candidates c JOIN obs o USING(indicator_id,region_id,period_end)
 JOIN doc_ids di ON di.source_url=c.stored_url
 RETURNING id,review_status
), audit AS (
 INSERT INTO research.review_events(entity_type,entity_id,action,actor,note)
 SELECT 'observation_version',id,review_status,'finance_collector','官方金融数据入库；保留历史版本' FROM versions
 RETURNING id
), result AS (
 SELECT CASE WHEN NOT valid THEN 'failed' WHEN EXISTS(SELECT 1 FROM versions WHERE review_status='pending') THEN 'partial' ELSE 'success' END status,
   (SELECT count(*) FROM rows)::int seen,(SELECT count(*) FROM versions)::int inserted,
   (SELECT count(*) FROM versions WHERE review_status='pending')::int pending FROM gate
), logged AS (
 INSERT INTO research.ingestion_runs(source_id,ended_at,status,records_seen,records_inserted,error_message)
 SELECT s.id,now(),r.status,r.seen,r.inserted,CASE WHEN r.status='failed' THEN 'finance_validation_failed' WHEN r.status='partial' THEN 'finance_revision_review_required' END
 FROM research.data_sources s CROSS JOIN result r WHERE s.source_code='pbc_finance'
 RETURNING id
)
SELECT status,seen,inserted,pending FROM result
