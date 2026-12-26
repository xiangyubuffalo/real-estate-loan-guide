# Neon database integration

Target project: `green-water-29918307`; branch: `br-calm-star-bo8felf9` (production); database: `neondb`; PostgreSQL schema: `research`.

## Current state
- Migration `database/migrations/0001_initial.sql` applied successfully to the existing branch.
- 12 tables, eight indicator definitions, one official source, one country region seed.
- No statistical values have yet been imported. Source records must not be displayed as verified before review.
- API under `backend/main.py` is read-only and will only expose rows with approved review state, passed quality checks, current-version flag, and verified source documents.

## Running the API

```bash
cd research-platform/backend
pip install -r requirements.txt
export DATABASE_URL='postgresql://...'
uvicorn main:app --reload
```

Do not commit `DATABASE_URL`. Configure it in Render's private service environment settings. For high-concurrency API traffic prefer Neon's pooled connection URI; migrations use direct URI.

Available endpoints: `/healthz`, `/api/v1/indicators`, and `/api/v1/market/series?indicator_code=nbs_re_investment&adcode=100000`. Published numeric series will be empty until data are independently validated and approved.

## Loading a verified official NBS release

```bash
cd research-platform
pip install -r collectors/requirements.txt
python collectors/nbs_real_estate.py 'https://www.stats.gov.cn/sj/zxfb/202612/t20261215_1966081.html'
python -m collectors.load_to_neon raw/<actual-sha256>.json
```

Always test parsing against actual report table structure and compare extracted values with official source before using import. The import writes to `pending` review status only, and is idempotent on identical source and value. Original HTML and JSON must be retained securely, preferably in object storage, not committed to GitHub. No automated publication or approval process exists yet.

## Next implementation steps
1. Verify scraper against the official HTML layout; adjust parser and record test fixtures.
2. Add review API/role-based access and publication transaction; never grant public write access.
3. Add scheduled discovery, ingestion quality controls, raw artifact uploads, backup and monitoring.
4. Deploy backend to a no-charge eligible Render service after configuring database connection privately; connect frontend to the public read-only API.
