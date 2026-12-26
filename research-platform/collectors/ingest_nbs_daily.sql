-- Monthly NBS ingestion, run under an advisory transaction lock.
-- Substitute the payload marker below with one safely SQL-quoted JSON string.
-- Only official Table 1 evidence supplied by the trusted collector is accepted.
WITH input AS (
  SELECT __PAYLOAD_SQL_LITERAL__::jsonb AS j
), p AS (
  SELECT j->>'source_url' AS url, j->>'table_title' AS title,
         (j->>'published_at')::date AS published_at,
         (j->>'period_end')::date AS period_end,
         j->'records' AS records
  FROM input
), expected(code,unit,label,flow) AS (
  VALUES
    ('nbs_re_investment','亿元','房地产开发投资',true),
    ('nbs_re_construction','万平方米','房屋施工面积',false),
    ('nbs_re_starts','万平方米','房屋新开工面积',true),
    ('nbs_re_completions','万平方米','房屋竣工面积',true),
    ('nbs_re_sales_area','万平方米','新建商品房销售面积',true),
    ('nbs_re_sales_value','亿元','新建商品房销售额',true),
    ('nbs_re_inventory','万平方米','商品房待售面积',false),
    ('nbs_re_funding','亿元','房地产开发企业本年到位资金',true)
), rows AS (
  SELECT r.*,e.flow,i.id AS indicator_id
  FROM p CROSS JOIN LATERAL jsonb_to_recordset(p.records)
    AS r(code text,label text,unit text,val numeric,yoy numeric)
  LEFT JOIN expected e ON e.code=r.code AND e.unit=r.unit
    AND (e.label=r.label OR (e.code='nbs_re_sales_area' AND r.label='商品房销售面积')
      OR (e.code='nbs_re_sales_value' AND r.label='商品房销售额')
      OR (e.code='nbs_re_inventory' AND r.label='新建商品房待售面积')
      OR (e.code='nbs_re_funding' AND r.label='房地产开发企业到位资金')
      OR (e.code='nbs_re_investment' AND r.label='房地产开发投资额'))
  LEFT JOIN research.indicators i ON i.indicator_code=e.code AND i.default_unit=e.unit
), g AS (
  SELECT p.*,src.id AS source_id,reg.id AS region_id,
    CASE WHEN extract(month FROM p.period_end)=2
      THEN (date_trunc('year',p.period_end)::date-1)
      ELSE date_trunc('month',p.period_end)::date-1 END AS previous_period,
    COALESCE(
      p.url ~ '^https://www[.]stats[.]gov[.]cn/(sj/(zxfb|zxfbhjd)/|xxgk/sjfb/zxfb2020/|zwfwck/sjfb/)[0-9]{6}/t[0-9_]+[.]html$'
      AND p.period_end >= '2022-02-01'::date
      AND extract(month FROM p.period_end)<>1
      AND p.period_end=(date_trunc('month',p.period_end)+interval '1 month -1 day')::date
      AND p.published_at>p.period_end
      AND p.published_at<=(current_timestamp AT TIME ZONE 'Asia/Shanghai')::date
      AND (
        p.title=extract(year FROM p.period_end)::int||'年1—'||extract(month FROM p.period_end)::int||'月份全国房地产开发和销售情况'
        OR (extract(month FROM p.period_end)=12 AND p.title=extract(year FROM p.period_end)::int||'年全国房地产开发和销售情况')
        OR (extract(month FROM p.period_end)=6 AND p.title=extract(year FROM p.period_end)::int||'年上半年全国房地产开发和销售情况')
      )
      AND (SELECT count(*) FROM rows)=8
      AND (SELECT count(DISTINCT code) FROM rows)=8
      AND (SELECT count(*) FROM rows WHERE indicator_id IS NOT NULL AND val BETWEEN 0 AND 1000000000 AND yoy BETWEEN -100 AND 100000)=8,
      false) AS valid
  FROM p CROSS JOIN research.data_sources src CROSS JOIN research.regions reg
  WHERE src.source_code='nbs' AND src.is_official AND reg.adcode='100000'
), existing AS (
  SELECT o.id AS obs_id,o.indicator_id,o.period_end,v.id AS version_id,v.value_numeric,v.yoy_percent,v.original_unit
  FROM research.observations o
  JOIN g ON o.region_id=g.region_id AND o.period_end IN (g.period_end,g.previous_period)
  JOIN research.observation_versions v ON v.observation_id=o.id AND v.is_current AND v.review_status='approved' AND v.quality_status='passed'
  JOIN research.source_documents d ON d.id=v.source_document_id AND d.verification_status='verified'
  WHERE o.statistical_scope='total' AND o.dimension='{}'::jsonb
), target_obs AS (
  SELECT o.id,o.indicator_id FROM research.observations o JOIN g ON o.region_id=g.region_id AND o.period_end=g.period_end
  WHERE o.statistical_scope='total' AND o.dimension='{}'::jsonb
), plan AS (
  SELECT g.*,
    (SELECT count(*) FROM rows r JOIN existing x ON x.indicator_id=r.indicator_id AND x.period_end=g.period_end
     AND x.value_numeric IS NOT DISTINCT FROM r.val AND x.yoy_percent IS NOT DISTINCT FROM r.yoy AND x.original_unit=r.unit) AS already_matched,
    CASE
      WHEN EXISTS(SELECT 1 FROM target_obs t JOIN research.observation_versions v ON v.observation_id=t.id)
        THEN 'existing_period_or_pending_revision'
      WHEN (SELECT count(DISTINCT x.indicator_id) FROM existing x JOIN rows r ON r.indicator_id=x.indicator_id WHERE x.period_end=g.previous_period)<>8
        THEN 'previous_period_incomplete'
      WHEN extract(month FROM g.period_end)>2 AND EXISTS(SELECT 1 FROM rows r JOIN existing x ON x.indicator_id=r.indicator_id AND x.period_end=g.previous_period WHERE r.flow AND r.val<x.value_numeric)
        THEN 'cumulative_decrease_requires_review'
      WHEN EXISTS(SELECT 1 FROM research.source_documents d WHERE d.source_url=g.url AND (d.source_id<>g.source_id OR d.verification_status<>'verified'))
        THEN 'source_document_requires_review'
      ELSE NULL END AS reason
  FROM g
), candidates AS (
  SELECT r.* FROM rows r CROSS JOIN plan a
  WHERE a.valid AND NOT EXISTS (
    SELECT 1 FROM target_obs t JOIN research.observation_versions v ON v.observation_id=t.id
    WHERE t.indicator_id=r.indicator_id
      AND (v.is_current OR v.review_status='pending')
      AND v.value_numeric IS NOT DISTINCT FROM r.val AND v.yoy_percent IS NOT DISTINCT FROM r.yoy AND v.original_unit=r.unit
  )
), added_doc AS (
  INSERT INTO research.source_documents(source_id,title,source_url,published_at,retrieved_at,verification_status)
  SELECT source_id,title,url,published_at,now(),'verified' FROM plan
  WHERE valid AND EXISTS (SELECT 1 FROM candidates)
  ON CONFLICT(source_url) DO NOTHING RETURNING id,source_id,verification_status
), doc AS (
  SELECT id FROM added_doc WHERE verification_status='verified'
  UNION ALL
  SELECT d.id FROM research.source_documents d JOIN plan a ON d.source_url=a.url AND d.source_id=a.source_id
  WHERE d.verification_status='verified'
), added_obs AS (
  INSERT INTO research.observations(indicator_id,region_id,period_start,period_end,statistical_scope,dimension)
  SELECT c.indicator_id,a.region_id,CASE WHEN c.code='nbs_re_inventory' THEN NULL ELSE date_trunc('year',a.period_end)::date END,
       a.period_end,'total','{}'::jsonb
  FROM candidates c CROSS JOIN plan a
  WHERE EXISTS(SELECT 1 FROM doc)
  ON CONFLICT(indicator_id,region_id,period_end,statistical_scope,dimension) DO NOTHING RETURNING id,indicator_id
), obs AS (
  SELECT id,indicator_id FROM added_obs UNION ALL SELECT id,indicator_id FROM target_obs
), added AS (
  INSERT INTO research.observation_versions(observation_id,source_document_id,version_no,value_numeric,original_text,original_unit,yoy_percent,quality_status,review_status,is_current,revision_note)
  SELECT o.id,d.id,COALESCE((SELECT max(v.version_no) FROM research.observation_versions v WHERE v.observation_id=o.id),0)+1,
    c.val,c.val::text,c.unit,c.yoy,'passed',
    CASE WHEN a.reason IS NULL THEN 'approved' ELSE 'pending' END,
    a.reason IS NULL,
    CASE WHEN a.reason IS NULL THEN '统计局官方表1：自动校验通过，非人工审核' ELSE '待人工复核：'||a.reason END
  FROM candidates c JOIN obs o ON o.indicator_id=c.indicator_id CROSS JOIN doc d CROSS JOIN plan a
  RETURNING id,review_status
), audit AS (
  INSERT INTO research.review_events(entity_type,entity_id,action,actor,note)
  SELECT 'observation_version',id,CASE WHEN review_status='approved' THEN 'approved' ELSE 'pending' END,'nbs_daily_collector',
     CASE WHEN review_status='approved' THEN '官方原始月报与自动校验；非人工审核' ELSE '待人工复核，保留既有公开版本' END FROM added
  RETURNING id
), result AS (
  SELECT a.*,(SELECT count(*) FROM added) AS inserted,
    (SELECT count(*) FROM added WHERE review_status='approved') AS approved,
    (SELECT count(*) FROM added WHERE review_status='pending') AS pending
  FROM plan a
), run AS (
  INSERT INTO research.ingestion_runs(source_id,ended_at,status,records_seen,records_inserted,error_message)
  SELECT source_id,now(),
    CASE WHEN NOT valid THEN 'failed' WHEN already_matched=8 THEN 'success'
         WHEN approved=8 THEN 'success' ELSE 'partial' END,
    (SELECT count(*) FROM rows)::int,inserted::int,
    CASE WHEN NOT valid THEN 'invalid_table_period_source_or_values'
         WHEN already_matched=8 OR approved=8 THEN NULL ELSE COALESCE(reason,'incomplete_insert') END
  FROM result RETURNING id,status,records_seen,records_inserted,error_message
)
SELECT run.*,result.period_end,result.already_matched,result.approved,result.pending FROM run CROSS JOIN result

