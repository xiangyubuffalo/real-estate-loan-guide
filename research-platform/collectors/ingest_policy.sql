-- Append-only. Execute under advisory transaction lock 20261228.
WITH input AS (
 SELECT j->>'policy_key' k,j->>'title' title,j->>'organization' org,j->>'document_number' number,
 j->>'category' cat,(j->>'issued_at')::date issued,(j->>'published_at')::date pub,(j->>'effective_at')::date eff,
 j->>'document_type' typ,j->>'content_kind' kind,j->>'source_url' url,j->>'content' body,j->>'sha256' hash,j->>'review_status' review
 FROM jsonb_array_elements(__PAYLOAD__::jsonb) j
), gate AS (
 SELECT count(*)>0 AND count(*)=count(DISTINCT k) AND count(*)=count(DISTINCT url) AND
 bool_and(k ~ '^[0-9a-f]{64}$' AND hash ~ '^[0-9a-f]{64}$' AND url ~ '^https://[A-Za-z0-9.-]+[.]gov[.]cn/[^?#[:space:]]+'
 AND length(title) BETWEEN 8 AND 300 AND length(body) BETWEEN 60 AND 100000
 AND cat IN ('finance','gjj','tax','land','housing') AND review IN ('approved','pending')
 AND kind IN ('full','notice_only') AND typ IN ('document','official_notice') AND coalesce(issued,pub) IS NOT NULL) valid
 FROM input
), eligible AS (
 SELECT i.*,p.id old_id,CASE WHEN EXISTS(SELECT 1 FROM research.source_documents d WHERE d.source_url=i.url AND d.sha256::text IS DISTINCT FROM i.hash)
 THEN url||'#sha256='||hash ELSE url END doc_url
 FROM input i CROSS JOIN gate g LEFT JOIN research.policies p ON p.policy_key=i.k
 WHERE g.valid AND NOT EXISTS(SELECT 1 FROM research.policy_versions v WHERE v.policy_id=p.id AND v.content_sha256::text=i.hash)
), docs AS (
 INSERT INTO research.source_documents(source_id,title,source_url,published_at,retrieved_at,sha256,verification_status)
 SELECT s.id,e.title,e.doc_url,e.pub,now(),e.hash,'verified' FROM eligible e CROSS JOIN research.data_sources s WHERE s.source_code='national_policy'
 ON CONFLICT(source_url) DO NOTHING RETURNING id,source_url
), doc_ids AS (
 SELECT id,source_url FROM docs UNION ALL
 SELECT d.id,d.source_url FROM research.source_documents d JOIN eligible e ON e.doc_url=d.source_url AND d.sha256::text=e.hash
), new_policy AS (
 INSERT INTO research.policies(policy_key,title,document_number,issuing_organization,region_id,category,published_at,issued_at,effective_at,document_type,current_status,review_status)
 SELECT k,title,number,org,r.id,cat,pub,issued,eff,typ,'unknown',review FROM eligible CROSS JOIN research.regions r WHERE r.adcode='100000' AND old_id IS NULL
 ON CONFLICT(policy_key) DO NOTHING RETURNING id,policy_key
), policy_ids AS (
 SELECT id,policy_key FROM new_policy UNION ALL SELECT old_id,k FROM eligible WHERE old_id IS NOT NULL
), versions AS (
 INSERT INTO research.policy_versions(policy_id,source_document_id,version_no,content_text,content_sha256,review_status,is_current,content_kind)
 SELECT p.id,d.id,COALESCE((SELECT max(v.version_no) FROM research.policy_versions v WHERE v.policy_id=p.id),0)+1,e.body,e.hash,
 CASE WHEN e.old_id IS NOT NULL THEN 'pending' ELSE e.review END,e.old_id IS NULL,e.kind
 FROM eligible e JOIN policy_ids p ON p.policy_key=e.k JOIN doc_ids d ON d.source_url=e.doc_url
 ON CONFLICT(policy_id,content_sha256) DO NOTHING RETURNING id,review_status
), audit AS (
 INSERT INTO research.review_events(entity_type,entity_id,action,actor,note)
 SELECT 'policy_version',id,review_status,'policy_collector','官方来源；原文按哈希保留。新修订不覆盖历史版本。' FROM versions RETURNING id
), result AS (
 SELECT CASE WHEN NOT valid THEN 'failed' WHEN EXISTS(SELECT 1 FROM versions WHERE review_status='pending') THEN 'partial' ELSE 'success' END status,
 (SELECT count(*) FROM input)::int seen,(SELECT count(*) FROM versions)::int inserted,(SELECT count(*) FROM versions WHERE review_status='pending')::int pending FROM gate
), logged AS (
 INSERT INTO research.ingestion_runs(source_id,ended_at,status,records_seen,records_inserted,error_message)
 SELECT s.id,now(),r.status,r.seen,r.inserted,CASE WHEN r.status='failed' THEN 'policy_validation_failed' WHEN r.status='partial' THEN 'policy_review_required' END
 FROM research.data_sources s CROSS JOIN result r WHERE s.source_code='national_policy' RETURNING id
)
SELECT status,seen,inserted,pending FROM result
