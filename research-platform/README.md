## 第二阶段：市场细分数据库与研究界面（2026-12-26）

- 保留全国八项总量；新增21项物业细分（住宅、办公楼、商业营业用房 × 7指标）、5项开发企业资金来源、1项二手房网签面积，以及2022年旧版月报中的土地购置面积、土地成交价款。共37项，新增1,430条，总1,862条已核验观测值（54期：2022年1—2月至2026年1—11月）。
- 二手房网签面积在所采月报中自2026年1—8月起有值，四期累计数据；未披露月份为空，2026年8月首次披露值不可差分。土地购置两项仅有2022年11期。其他26个新增指标均覆盖54期。官方同比原样保留，施工和库存不差分；其余可累加指标仅在相邻同年累计值都存在且非下降时计算当月，1—2月不拆分。
- 一次性历史补录从生产库经核验源文档名单下载全部原始网页，校验报告标题、发布日期、表1、分项及单位，与已有432条核心值及同比交叉核验；事务中按已验证官方源追加观测与版本、审计。历史模板允许核验可见标题日期，自动更新仍要求官方元数据。新增细分指标的重复运行不重复写入、变化只写待审版本。不得用历史测试分支模拟数据填生产库。
- 迁移：`database/migrations/0004_nbs_detail.sql`（仅追加指标定义）；原数据库结构不变。日采集入口仍为 `collectors.nbs_daily`，内部追加 `collectors.nbs_detail`，使用既有加密 Secret 与最小权限角色，定时任务无需人工确认。
- 新 API：`GET /api/v1/market/dashboard` 仅返回全国、已通过核验且当前版本数据；一请求提供目录与观测、同比、当月值、原文链接。旧 series/monthly API 仍可用，monthly 支持新增可加总指标。
- 界面：市场总览、物业细分、二手房交易、开发资金、土地购置历史，按统计期和趋势起始年筛选，比对物业类别，交互图、历史表、原文与当前趋势 CSV。
- 城市级网签笔数、70城住房价格指数尚未纳入本阶段；统计局月报的全国网签面积不可替代这些指标。未提供公开数据写接口。
- 历史回填只读重现命令：`python -m collectors.backfill_nbs_detail sources.json payloads.json`，输入经验证的官方时期-URL-发布日期列表，不提交数据库凭证。回填须通过 SQL 事务和核心核验。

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

## Phase 3：全国房地产金融与政策研究
- 数据库迁移 `database/migrations/0005_finance.sql`：增加全国人民银行及住房公积金的官方源和金融指标。不改动原市场记录。复用版本表；新数据经过自动校验、变更数据进入 pending，既有当前版本不覆盖。
- 金融 API：`GET /api/v1/finance/dashboard`（已审核通过的当前版本），`GET /api/v1/finance/coverage`（实际覆盖）。
- 页面：`public/finance.html`、`#policy` 和 `#coverage`。数据来自 Neon，不在浏览器实时爬取。支持按系列、单位、时间口径筛选并导出。
- 采集器：`python -m collectors.finance` 为只读官方目录检查；`--write` 使用 GitHub Actions 加密环境变量 NBS_DATABASE_URL 追加入库。只读模式无数据库连接。贷款和存款余额、净增量、季度贷款投向、LPR、季度及季末月按揭利率独立存储；新修订不覆盖当前已审核记录。
- 住房公积金为年度数据（历史人工回填，2025 年报告待取得可靠原文，后续年度自动发现尚未接通）。
- 2016Q2 贷款投向报告暂缺。个人购房贷款与个人住房贷款、房产开发和地产开发贷款与现行房地产开发贷款保留独立口径。住户中长期贷款不是住房贷款。
- 事件研究排除事件当期，按月/季度比较前后完整窗口均值与上年同期差值；季节性对照不是反事实，不能据此前后对照推断因果。情景测算所有政策弹性和覆盖比例由研究者提供；未引入默认估计。
- 测试：`python -m unittest discover -s tests -v`，`node --test tests/test_policy_analysis.js`。
