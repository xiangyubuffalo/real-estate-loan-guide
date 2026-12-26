# 中国房地产政策与数据研究平台 — 第一阶段

## 已上线
- 网站：https://china-real-estate-research.onrender.com
- API：https://china-real-estate-api.onrender.com
- Neon PostgreSQL，仅 API 查询已核验数据；不在公共网页暴露写权限或凭证。
- 全国月报八项总量/同比，2022年1—2月至2026年1—11月基线 432 条；后续统计期由数据实际发布自动延伸。累计值和期末值分开；六个可累加指标允许相邻累计差分，不拆1—2月。

## GitHub Actions 独立采集（迁移）
- 在默认分支 main 的 [.github/workflows/nbs-daily.yml](https://github.com/xiangyubuffalo/real-estate-loan-guide/blob/main/.github/workflows/nbs-daily.yml) 每日 UTC 08:15（北京时间16:15）触发；也可在 [Actions](https://github.com/xiangyubuffalo/real-estate-loan-guide/actions/workflows/nbs-daily.yml) 手动触发。
- 工作流 checkout 已审核的 research-platform-phase1 采集代码 commit；升级 Python/SQL 后应更新工作流 ref 并通过公开来源 dry-run 测试。工作流 push 测试只访问公开统计局，不读取数据库凭证。手动运行勾选 write_to_database 才会入库。
- Python 入口：`python -m collectors.nbs_daily`；自动验证统计局列表链接、ArticleTitle/PubDate、原始表1、8项指标、单位、数值、连续统计期、重复移动端表格一致性，拒绝跨期缺项、异常和非统计局域名。无需大模型。
- 仅通过 GitHub Actions 加密 Repository Secret `NBS_DATABASE_URL` 注入 Neon 生产分支的独立 role `nbs_actions_collector`（非所有者；SELECT research，INSERT 仅 source_documents、observations、observation_versions、review_events、ingestion_runs，相关序列 USAGE；无 UPDATE / DELETE / 角色或数据库管理权限）。禁止提交连接串、在公开日志输出密码、或从 fork/PR 运行生产采集。
- 每次运行采用现有 SQL 的参数绑定和事务锁，正常新期通过自动核验后入库，重复不写数据，异常/修订待人工复核。失败状态写 ingestion_runs（如果数据库本身不可用，查 Actions 错误日志）。每次公开日志包含官方 URL、原始页面 SHA-256、计数，不长期保存网页原文。
- GitHub 标准托管 runner 用于公开仓库无需额外计算费，但可能延迟，且公开仓库连续60天无活动时 schedule 可能被禁用；需检查 Actions 和平台最近检查时间。若停用可重新启用。GitHub 生产联调通过后已暂停旧 ChatGPT 定时任务。
- 公开来源独立试运行和生产联调均通过：2026-12-26 最新 2026-11 月报，8条核心指标，与已有记录完全一致，新增0条，运行日志成功；12 项测试通过。
- 手动只读调试：`python -m collectors.nbs_daily --check-only --probe-latest`，无需任何数据库凭证。历史数据不可凭空重建。

## 原每日自动检查（已暂停，仅作回退说明）
原使用 ChatGPT 定时任务（北京时间每天约16:00，现已暂停）通过官方网页和经授权的 Neon 连接器执行。先读统计局[数据发布](https://www.stats.gov.cn/sj/zxfb/)列表与最新月报，发现新期时核对原始表1、官方发布日期、期末时间、八项全国总量/单位与官方同比。无新期仍复查最新报告。不要根据新闻转述或搜索摘要录入数据，不猜测网址。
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
