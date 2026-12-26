CREATE OR REPLACE VIEW research.monthly_coverage AS
WITH metric_ids AS (
  SELECT id,indicator_code FROM research.indicators
  WHERE indicator_code IN (
    'nbs_re_investment','nbs_re_construction','nbs_re_starts','nbs_re_completions',
    'nbs_re_sales_area','nbs_re_sales_value','nbs_re_inventory','nbs_re_funding')
), visible AS (
  SELECT DISTINCT o.period_end,o.indicator_id
  FROM research.observations o
  JOIN metric_ids i ON i.id=o.indicator_id
  JOIN research.regions r ON r.id=o.region_id AND r.adcode='100000'
  JOIN research.observation_versions v ON v.observation_id=o.id
  JOIN research.source_documents d ON d.id=v.source_document_id AND d.verification_status='verified'
  WHERE o.statistical_scope='total' AND o.dimension='{}'::jsonb
    AND v.is_current AND v.review_status='approved' AND v.quality_status='passed'
), months AS (
  SELECT (m+interval '1 month -1 day')::date AS period_end
  FROM generate_series('2022-02-01'::date,
    date_trunc('month',(SELECT max(period_end) FROM visible))::date,interval '1 month') m
  WHERE extract(month FROM m)<>1
)
SELECT m.period_end,i.indicator_code,
  EXISTS(SELECT 1 FROM visible v WHERE v.period_end=m.period_end AND v.indicator_id=i.id) AS available
FROM months m CROSS JOIN metric_ids i;
