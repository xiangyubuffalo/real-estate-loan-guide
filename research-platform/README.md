# 中国房地产政策与数据研究平台 — 第一阶段

## 已上线
- 网站：https://china-real-estate-research.onrender.com
- API：https://china-real-estate-api.onrender.com
- Neon PostgreSQL，仅 API 查询已核验数据；不在公共网页暴露写权限或凭证。
- 全国月报八项总量/同比，2022年1—2月至2026年1—11月基线 432 条；后续统计期由数据实际发布自动延伸。累计值和期末值分开；六个可累加指标允许相邻累计差分，不拆1—2月。

## 每日自动检查
使用 ChatGPT 定时任务（北京时间每天约16:00）通过官方网页和经授权的 Neon 连接器执行。先读统计局[数据发布](https://www.stats.gov.cn/sj/zxfb/)列表与最新月报，发现新期时核对原始表1、官方发布日期、期末时间、八项全国总量/单位与官方同比。无新期仍复查最新报告。不要根据新闻转述或搜索摘要录入数据，不猜测网址。
采集只用官方数据和链接，既有报告不重复入库。常规新期八项齐全且前期完整、可累加指标未下降时一次事务核验发布；已有期修改或异常时保存待审版本，不覆盖任何既有已发布版本。非人工审核。错误、重复检查和成功均进入 research.ingestion_runs。采集状态 API：/api/v1/market/ingestion-status（只读）。

- 事务 SQL: collectors/ingest_nbs_daily.sql，定时任务固定读取已测试版本 7acc5451fac332bdebaf831f01682eed4b92a10c；
- 执行方式：JSON 记录包含 source_url, table_title（表1完整标题去除表1和空格、横杠统一为—）, published_at, period_end 和 records（code,label,unit,val,yoy）。使用 JSON 序列化，把单引号转义后作为单个 SQL 字符串替换唯一占位符，在同一数据库事务中先 SELECT pg_advisory_xact_lock(20261226)，再执行完整 SQL。不要将 SQL 变成公开写入 API，也不要允许来自外部页面的 SQL。
- 自动任务依赖 ChatGPT 定时任务、官方站点检索和 Neon 连接授权；授权失效或源网页更改时记录失败并提示维护。不新增 Render 付费 Cron。
- 数据覆盖动态视图迁移：database/migrations/0003_dynamic_coverage.sql。
- 旧版 Python collector 可根据明确指定 URL 抽取 HTML/JSON，但不是目前线上每日调度的入口。原网页 HTML 长期归档与人工审核管理界面尚待开发。 
- 开发测试分支仅用于模拟，绝不能作为线上数据源。

## 本地调试
```sh
cd research-platform
python -m pip install -r requirements.txt
python -m unittest discover -s tests
```
不要将 raw 目录、数据库 URL、API 密钥或其他凭证提交至仓库。
