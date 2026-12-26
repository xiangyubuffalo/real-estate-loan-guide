ALTER TABLE research.policies ADD COLUMN IF NOT EXISTS policy_key text;
ALTER TABLE research.policies ADD COLUMN IF NOT EXISTS issued_at date;
ALTER TABLE research.policies ADD COLUMN IF NOT EXISTS document_type text NOT NULL DEFAULT 'document';
CREATE UNIQUE INDEX IF NOT EXISTS policies_policy_key_unique ON research.policies(policy_key);
ALTER TABLE research.policy_versions ADD COLUMN IF NOT EXISTS review_status text NOT NULL DEFAULT 'pending';
ALTER TABLE research.policy_versions ADD COLUMN IF NOT EXISTS is_current boolean NOT NULL DEFAULT false;
ALTER TABLE research.policy_versions ADD COLUMN IF NOT EXISTS content_kind text NOT NULL DEFAULT 'full';
CREATE UNIQUE INDEX IF NOT EXISTS policy_version_content_unique ON research.policy_versions(policy_id,content_sha256);
CREATE UNIQUE INDEX IF NOT EXISTS policy_version_current_unique ON research.policy_versions(policy_id) WHERE is_current;
INSERT INTO research.data_sources(source_code,organization_name,source_name,base_url,is_official,verification_status,update_frequency)
VALUES ('national_policy','中央政府、国务院部门及地方政府','房地产政策官方文件与政府转载','https://www.gov.cn/',true,'verified','daily')
ON CONFLICT(source_code) DO NOTHING;
GRANT INSERT ON research.policies,research.policy_versions TO nbs_actions_collector;
GRANT USAGE ON SEQUENCE research.policies_id_seq,research.policy_versions_id_seq TO nbs_actions_collector;
CREATE OR REPLACE VIEW research.monthly_coverage AS
WITH metric_ids AS (SELECT id,indicator_code FROM research.indicators WHERE indicator_code IN ('nbs_re_investment','nbs_re_construction','nbs_re_starts','nbs_re_completions','nbs_re_sales_area','nbs_re_sales_value','nbs_re_inventory','nbs_re_funding')),
visible AS (SELECT DISTINCT o.period_end,o.indicator_id FROM research.observations o JOIN metric_ids i ON i.id=o.indicator_id JOIN research.regions r ON r.id=o.region_id AND r.adcode='100000' JOIN research.observation_versions v ON v.observation_id=o.id JOIN research.source_documents d ON d.id=v.source_document_id AND d.verification_status='verified' WHERE o.statistical_scope='total' AND o.dimension='{}'::jsonb AND v.is_current AND v.review_status='approved' AND v.quality_status='passed'),
months AS (SELECT (m+interval '1 month -1 day')::date period_end FROM generate_series('2015-02-01'::date::timestamptz,date_trunc('month',(SELECT max(period_end) FROM visible)::timestamptz),'1 month'::interval) m WHERE extract(month FROM m)<>1)
SELECT m.period_end,i.indicator_code,EXISTS(SELECT 1 FROM visible v WHERE v.period_end=m.period_end AND v.indicator_id=i.id) available FROM months m CROSS JOIN metric_ids i;
