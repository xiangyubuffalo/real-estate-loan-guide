# 中国房地产政策与数据研究平台：项目知识库

> 文档用途：供新接手的 AI Agent、开发者、研究人员快速建立共同上下文。  
> 状态快照：2026-12-27（北京时间）。文档中的数据数量及运行状态为核验时点，不代表实时状态。  
> 仓库：[xiangyubuffalo/real-estate-loan-guide](https://github.com/xiangyubuffalo/real-estate-loan-guide)；Agent 协作约定见 [AGENTS.md](../AGENTS.md)。

## 1. 项目定位与目标

### 背景

项目最初是依据政策文件整理房地产贷款产品分类的公开静态网页，随后演进为以专业研究、行业数据分析为核心的房地产政策及数据平台。现有仓库名称沿用最初项目，实际目标远超贷款产品介绍。用户希望长期构建一个可持续更新、可复核、能够开展政策研究和量化分析的平台，而不是一次性报告或依赖 ChatGPT 手工操作的临时网页。

### 长期目标

1. **政策资料库**：汇聚房地产金融、土地、税收、住房建设与租赁、公积金等相关官方政策，支持结构化检索、原文追溯和历史版本管理。
2. **行业数据库**：汇聚全国及最终覆盖全国地级及以上城市的房地产市场、金融、土地等官方数据，统一指标定义、统计期、单位、发布来源和版本。
3. **自动更新**：由项目本身的调度机制每日检查官方信息更新，自动采集、核验、追加新记录；重要数据和修订人工审核。
4. **专业研究能力**：多维筛选比较、图表、时间序列、数据导出、政策事件分析；逐步发展为有可解释假设、可复现方法和历史验证的政策情景模拟及影响评估工具。
5. **可维护、可分享**：公开互联网访问、模块化后端、结构化数据库和自动化测试；控制运行成本，保留现有免费基础设施，在证明确有必要时再讨论升级。

### 已明确的范围与优先级

| 参数 | 用户确认的方向 |
| --- | --- |
| 地理目标 | 全国；长期覆盖所有地级及以上城市 |
| 第一阶段来源 | national，优先中央官方部门及统计数据 |
| 研究方向 | policy、land、finance、market |
| 审核方式 | 自动采集、重要数据人工审核 |
| 核心原则 | 官方来源优先、数据准确、历史可追溯 |
| 当前策略 | 全国优先；各地住建、房管部门城市数据因口径和可得性复杂暂缓，未取消长期覆盖目标 |
| 成本策略 | 沿用 GitHub、Render、Neon；默认不新增付费服务 |

本项目不应声称已覆盖全部城市、全部房地产统计专题或全部历史政策。当前不是商业交易系统、贷款审批系统，也不是自动投资决策工具。

## 2. 系统总览

```mermaid
flowchart LR
  A[国家统计局] --> C[Python 官方数据采集器]
  B[人民银行、财政部及其他官方政策源] --> C
  G[GitHub Actions 每日调度] --> C
  C --> V[来源、日期、口径、数值、重复与修订校验]
  V --> D[(Neon PostgreSQL)]
  D --> R[FastAPI 只读后端 / Render]
  R --> F[HTML、CSS、JavaScript 前端 / Render]
  F --> U[政策查询、市场与金融数据、效果分析]
  V --> E[待复核队列及采集审计]
  E --> D
```

- **源代码**：GitHub；`main` 是默认分支，承载调度定义及历史静态网页；`research-platform-phase1` 为应用代码/生产部署分支。不要假设默认分支包含最新应用模块。
- **数据存储**：Neon PostgreSQL，`research` schema；已授权项目为 `green-water-29918307`，生产 branch 为 `br-calm-star-bo8felf9`。这些是定位标识，非凭证。访问前仍须核对当前连接授权及目标环境。
- **后端**：FastAPI + psycopg 连接池，提供只读 JSON API。数据库连接由 Render 环境变量 `DATABASE_URL` 注入。
- **前端**：Render 静态网站，原生 HTML/CSS/JS，无需 Node 构建；通过 HTTPS 调用独立 API。图表、筛选与事件分析在页面执行。
- **采集**：独立 Python 程序（requests、BeautifulSoup、lxml，部分金融 PDF 使用 pdftotext），由 GitHub Actions schedule 运行；不在用户访问网页时实时爬取，亦不依赖 ChatGPT 常驻或每次人工批准。
- **运维**：原 ChatGPT 调度已暂停；GitHub Actions 为正式调度。允许授权的一次性历史回填和维护，但必须与日常采集机制区分。

### 线上入口与部署配置

| 资源 | 位置 / 配置 |
| --- | --- |
| 公开网站 | https://china-real-estate-research.onrender.com/ |
| 市场数据 | /（index.html） |
| 金融数据 | [finance.html](https://china-real-estate-research.onrender.com/finance.html) |
| 政策目录 | [policy.html](https://china-real-estate-research.onrender.com/policy.html) |
| 政策效果分析 | [finance.html#policy](https://china-real-estate-research.onrender.com/finance.html#policy) |
| API 根地址 | https://china-real-estate-api.onrender.com |
| OpenAPI | https://china-real-estate-api.onrender.com/docs |
| API 服务 | Render china-real-estate-api，rootDir=research-platform/backend；build: pip install -r requirements.txt；start: uvicorn main:app --host 0.0.0.0 --port $PORT；健康检查 /healthz |
| 静态服务 | Render china-real-estate-research，rootDir=research-platform；publishPath=public；build: echo 'Static research portal' |
| 部署分支 | 两个服务均连接 research-platform-phase1，配置为自动部署；实际 webhook 有时未触发，需核对部署记录，确认未自动部署才进行必要补救 |
| 定时任务 | [GitHub Actions](https://github.com/xiangyubuffalo/real-estate-loan-guide/actions)，工作流位于 main |

免费后端休眠可能使首次访问变慢，数据库与所有任务均采用真实连接；不要因冷启动超时即判断数据丢失。

### 全站栏目与信息架构（2026-12-27）

用户要求按 **房地产政策**、**房地产数据** 两大板块统一左侧导航，按业务主题细分，而不是按技术页面或历史开发阶段组织。

| 一级 | 二级 | 子栏目及实现状态 |
| --- | --- | --- |
| 房地产政策 | 政策资料库 | 全部政策、金融、公积金、税收、土地与城市更新、住房建设与租赁（已上线，分类直达） |
| 房地产政策 | 政策效果分析 | 已上线，保留政策详情的事件日期跳转 |
| 房地产数据 | 市场数据 | 市场总览、物业细分、二手房交易、开发资金（已上线）；城市房价指数、城市交易数据（规划中，城市交易仍暂缓） |
| 房地产数据 | 金融数据 | 房地产贷款、住户信贷、融资利率、公积金、金融数据覆盖（已上线） |
| 房地产数据 | 土地数据 | 土地购置历史（已上线），土地供应与成交（规划中） |
| 房地产数据 | 财政数据 | 土地出让收入、房地产相关税收、住房相关财政支出（规划中） |
| 房地产数据 | 宏观经济数据 | GDP、投资消费、就业收入、物价人口等（规划中） |
| 房地产数据 | 企业数据 | 企业经营、财务和公开披露（规划中） |

导航在 `public/navigation.js` 集中定义、`public/navigation.css` 统一样式，支持展开/折叠、高亮当前栏目、面包屑和移动端菜单。市场用 `index.html#overview|property|secondhand|funding|land`，金融用 `finance.html#loan|hh|rate|gjj|coverage`，政策按 `policy.html?category=finance|gjj|tax|land|housing`；兼容已有入口 `finance.html#policy` 及政策事件参数。尚未上线的功能统一使用 `planned.html?section=...`，由 `planned.js` 展示拟建设内容及候选来源，**不提供虚假数据**。新增业务先维护统一导航、真实路由和栏目实现状态，不复制独立导航代码。此轮仅改前端信息架构、测试和文档，未变更后端 API、数据库或采集任务。

## 3. 代码导航

应用文件位于 [research-platform-phase1/research-platform](https://github.com/xiangyubuffalo/real-estate-loan-guide/tree/research-platform-phase1/research-platform)；以下路径以该目录为基准：

| 路径 | 职责 |
| --- | --- |
| backend/main.py | FastAPI、数据库查询、CORS、health check、全部公共 API |
| backend/requirements.txt | 后端依赖 |
| public/index.html | 市场总览、物业细分、二手房、开发资金、土地历史、时间筛选及导出 |
| public/finance.html、finance.js | 房地产金融、利率、公积金、政策事件分析及覆盖 |
| public/policy.html、policy.js | 政策库筛选、原文、版本记录及跳转政策分析 |
| public/navigation.js、navigation.css | 全站共享栏目配置、路由、面包屑、响应式导航 |
| public/planned.html、planned.js | 尚未建设栏目的实际规划页，不显示模拟数据 |
| public/policy-analysis.js | 纯计算函数：时间序列与事件前后比较、情景测算 |
| collectors/nbs_daily.py | 统计局月报自动更新入口 |
| collectors/nbs_detail.py、backfill_nbs_detail.py | 表1细分指标解析及历史回填辅助 |
| collectors/nbs_history.py | 2015—2021历史月报解析与复现 |
| collectors/finance.py | 人民银行相关金融统计、贷款投向、LPR、利率等采集 |
| collectors/policy_daily.py | 官方政策目录识别、解析、重试和新增待审核入库 |
| collectors/ingest_*.sql | 参数化、事务化、版本追加的数据库写入语句 |
| collectors/requirements.txt | 采集器和测试的依赖 |
| database/migrations/ | PostgreSQL 增量迁移；按实际数据库结构核对，不盲目重复执行旧迁移 |
| data/nbs_history_sources.json | 历史报告来源 URL、日期、哈希与记录数 |
| data/nbs_history_mirror_partial.json | 2018 年官方转载图件及 2015 年7月部分数据复现 |
| data/policy_seed.json | 首批经来源核验的政策结构化正文 |
| tests/ | Python 解析/校验与 JS 分析测试 |
| README.md | 历史阶段说明；其中旧快照可能过时 |

默认分支 `main` 的 `.github/workflows/nbs-daily.yml`、`finance-daily.yml`、`policy-daily.yml` 管理线上定时任务，固定 checkout 经过验证的应用代码提交。不是在 main 复制开发应用。

## 4. 模块能力及现状

### 4.1 全国市场与土地数据（已上线）

统计局《全国房地产开发和销售情况》月报 Table 1，以全国口径为主。37 项指标覆盖开发投资、房屋施工/新开工/竣工、商品房销售面积和销售额、待售面积、到位资金及资金来源、住宅/办公楼/商业营业用房细分、历史土地购置面积与成交价款、官方网签面积。

截至核验时点：2015-02-28 至 2026-11-30，共 131 个发布统计期间、4,605 条已核验市场与土地观测（市场4,431、土地174），新补录 2015—2021 年 2,743 条。八项核心全国总量 130 期完整；2015 年7月原始表尚未取得，仅收录官方解读明确披露的7项数值。2018 年三期使用中国政府网转载统计局表1图件，保留出处与核对说明。土地历史序列覆盖2015—2022年，之后未同口径披露；网签面积是2026年开始收录的官方新增披露项，早期缺失不补零。

已支持趋势起始年份、统计期、不同物业、官方值/同比/推算月度切换、表格与 CSV 导出。尚未接入70城住房价格指数、完整城市网签序列、各城市官方市场专题统计。

### 4.2 全国金融与公积金（已上线）

人民银行金融统计、信贷收支、季度贷款投向、LPR、新发放商业性个人住房贷款加权平均利率、全国住房公积金年度报告等。核验时点有 1,653 条、32 项金融观测；不同指标起始与更新频率不同，不将最新统计期当作每项都完整。月末/季末/年度期末不是网页发布日期；个别按12月末标记的月度指标可在月末之前发布。

特别保留房地产贷款、开发贷款、个人住房贷款、旧口径个人购房贷款、房产/地产开发贷款的区别。住户中长期贷款不可直接替代个人住房贷款。公积金以年度数据为主，早期报告与最新年度报告的可得性由金融覆盖 API 判断，年度自动发现仍待完善。历史 2016Q2 贷款投向报告曾暂缺，后续核验再补。

### 4.3 政策库（基础功能已上线）

首批 29 份经官方来源核验的中央层面政策：金融12、公积金4、税收6、土地与城市更新2、住房建设与租赁5。记录标题、文号、发文机关、地区、类别、发文/来源发布日期/施行日期、正文、内容哈希、来源及审核状态、历史版本。附件未取得时标明通知正文而非完整附件；不推断政策现行法律效力。

目前支持政策搜索、类别/年份/审核状态筛选、原文查看与版本记录，从政策详情跳转事件分析。自动采集覆盖人民银行新闻目录、财政部税政司和金融司相关官方目录；住建、自然资源、税务总局等原始来源及地方政府政策尚未全面稳定自动对接。第一批是精选资料库，并非全国政策全集；新政策可作为待复核展示，旧版本变更须复核才可晋升，尚无完善的人工审核后台。

### 4.4 政策效果分析（基础功能已上线）

选择政策事件或自定义日期，按月/季度使用房地产销售、投资、融资、信贷、利率等指标；排除事件当期、比较前后完整窗口、季节性同比对照；支持输入基准销量、利率变化、有效覆盖率及弹性等参数进行机械情景测算。政策详情可自动传入施行日期（无施行日期时回退至发文或来源发布日期，并提示口径）。

当前仅为**描述性事件比较及用户设定假设下的情景测算**，不能证明因果关系，也不代表预测。用户对公积金降息影响（销售面积、投资、消费、1/3/5/10年）有深入研究兴趣，属于后续计量研究方向。相关弹性、覆盖率、滞后与乘数必须有明确证据或显式假设，提供敏感性分析及不确定性区间；不得凭空设置“经验系数”为已验证参数。

## 5. 数据模型与数据治理

### 5.1 PostgreSQL 关系

| 表 / 视图 | 作用 |
| --- | --- |
| research.regions | 地理层级与行政区划代码；全国 adcode=100000 |
| research.data_sources | 机构、源网址、官方标记、核验与更新频率 |
| research.source_documents | 单份原始来源的 URL、标题、发布/采集时间、SHA-256、核验状态 |
| research.indicators | 指标编码、名称、单位、分类、频率/时间口径、地理层次 |
| research.observations | 逻辑观测：指标、地区、期间、统计范围、维度 |
| research.observation_versions | 观测值、单位、同比、来源、版本号、审核/质量状态和当前版本标志 |
| research.policies | 政策身份、分类、文号、机关、地区、三类日期、审核和法律效力 |
| research.policy_versions | 政策正文、SHA-256、来源、内容类型、当前版本、审核状态 |
| research.ingestion_runs | 采集开始/结束时间、成功/部分/失败、发现/新增计数、错误类别 |
| research.review_events | 审核事件及决策追溯 |
| research.land_transactions | 土地交易预留表；不代表已拥有各城市逐宗土地数据 |
| research.schema_migrations | 数据结构迁移记录 |
| research.monthly_coverage | 核心市场指标期间覆盖视图 |
| research.monthly_derived | 历史月度派生视图；当前公共月度值以实际后端查询规则为准 |

新增表、字段或指标前定位现有约束、主键、唯一索引、外键、粒度和时间口径，尽量复用现有模型；不要用新表绕过版本审计。

### 5.2 时间与统计口径

- 统一记录 period_start / period_end；发布日期独立。官方累计值 `ytd` 不当成单月值。仅对可累加、同一年相邻期间且不缺项的累计量做差分；非合理下降或口径变更暂停推算并待复核。
- 每年1—2月是合并期间，不能反推单独1月或2月；年度间累计重置不跨年作差。施工面积和库存等非新增流量不能简单差分。
- 官方公布同比保持原可比口径，禁止从未经调整的绝对数自行替代官方同比。推算值、月度/季度差分标识其来源和计算方法。
- 单位和住宅/办公楼/商业营业用房等物业维度不可混淆；官方分项未穷尽所有物业，合计不必等于三项之和。
- 关键字段未取得则留空；缺失、零、未公开、暂不可得、统计口径停止发布或变更不是同一概念。

### 5.3 采集质量及版本

优先官方原始网页、统计表、PDF及可核验正式政府转载；搜索摘要只用于定位，不直接作为入库依据。验证来源域、页面真实标题、日期、报告期、指标单位及结构，记录原文、哈希和质量表现。重要源更新需检查采集失败或异常，而不以“无新数据”掩盖网络故障。

数据新增使用参数化 SQL、事务锁和唯一约束；重复幂等，修订 append-only（新的待审版本不替换原当前版本，复核后再发布）。公共市场/金融 API 仅展示已审核通过、质量通过且来源已核验的当前版本。政策可显示官方来源已核验但审核待定的新文件，并明确标示；未知法律效力不可标为有效。所有权限和审计操作须遵循最小权限原则。

## 6. 自动化与运维

### 调度配置（北京时间）

| 工作流（main） | 定时 | 执行入口 |
| --- | --- | --- |
| nbs-daily.yml | 每日16:15（UTC 08:15） | python -m collectors.nbs_daily |
| finance-daily.yml | 每日17:15（UTC 09:15） | python -m collectors.finance --write |
| policy-daily.yml | 每日18:15（UTC 10:15） | python -m collectors.policy_daily --write |

- schedule 自动执行生产采集，无需用户每次确认；push 仅做只读校验，workflow_dispatch 默认只读，勾选 write_to_database 才执行写入。定时触发可能延迟，长期不活跃的公开仓库应检查计划任务是否仍启用。
- 生产 Secret 为仓库加密的 `NBS_DATABASE_URL`，使用独立数据库角色 `nbs_actions_collector`，授权只读和指定表追加、必要序列使用权限，无 UPDATE/DELETE/数据库管理权限。不能从 fork/PR 暴露或使用生产凭证。
- 每次都检查最新文件（不只找新标题），在有新变化时入库并记录结果；失败检查 source、超时、页面模板、官方发布变化和 DB 连接。政策采集已有请求重试。
- 2026-12-27 核验：政策 Actions 第二次只读验证成功（首次财政部金融司超时后追加重试）；生产库已通过追加角色的幂等重放测试。首次政策 schedule 自动写入仍需实际运行后核验，不把 dry-run 成功视为正式定时写入完成。
- 重要运维检查点：Actions 日志、`research.ingestion_runs`、`/healthz`、市场覆盖 API、政策/金融 API 和 Render 部署 commit。异常详细日志留在受控环境，不公开连接内容。
- 不默认增建 Render Cron 或另一个 ChatGPT 任务。历史回填按照人工授权、正式源、事务与复现要求单独执行。

### 开发者工作流（在应用分支）

```bash
cd research-platform
python -m pip install -r collectors/requirements.txt
python -m unittest discover -s tests -v
node --test tests/test_policy_analysis.js
node --test tests/test_navigation.js
# 公开来源只读，不需生产数据库
python -m collectors.nbs_daily --check-only --probe-latest
python -m collectors.finance
python -m collectors.policy_daily
# 历史来源复现，输出是待审数据文件，不自动入库
python -m collectors.nbs_history --output history_payload.json
```

金融采集涉及 PDF 时需准备 `pdftotext`。本地 API：在 backend 目录安装 requirements，设置**测试库** DATABASE_URL 后运行 uvicorn main:app --reload。前端通过 HTTP 静态服务器访问，并核实 API 基址、CORS；现有前端指向生产 API，不等于独立测试环境。不可使用生产库填充测试值。

修改采集器时分别执行单元测试、真实公开源只读测试、测试/受控环境写入及重复运行核对，然后更新 main 中对应 workflow checkout pin，验证 Actions；不要盲目更新全部 pin。产品代码变更后部署现有服务，实际验证 API 与网页。文档提交本身不要求重新发布应用。

### 只读 API 速查

| 端点（API 根地址以下） | 功能 |
| --- | --- |
| /healthz | 应用及数据库连接 |
| /api/v1/indicators | 指标字典 |
| /api/v1/market/dashboard | 全国市场目录、观测、同比、当月推算、出处 |
| /api/v1/market/series?indicator_code=... | 指定指标官方序列 |
| /api/v1/market/monthly?indicator_code=... | 合法的当月推算 |
| /api/v1/market/coverage | 核心统计期间实际覆盖 |
| /api/v1/market/ingestion-status | 最近采集状态、安全元数据 |
| /api/v1/finance/dashboard | 全国金融指标与观测 |
| /api/v1/finance/coverage | 金融系列实际覆盖 |
| /api/v1/policies | 政策目录及采集状态 |
| /api/v1/policies/{policy_id} | 正文及来源、版本记录 |

真实字段、分页及过滤参数以当前 OpenAPI/代码为准。公共站点没有数据写入 API；审核后台若开发，必须先做好身份认证、最小权限、操作审计与版本晋升机制。

## 7. 路线图及未完成事项

以下是根据用户此前确认方向整理的建议性迭代顺序，未注明已上线的事项均**不是已实现功能**；实际开发按用户最新优先级及可得性调整。

| 优先级 / 阶段 | 工作包 | 验收条件 |
| --- | --- | --- |
| P0 - 持续保障 | 维护统计局、金融及政策日采集 | 官方发布后能够自动检查、校验、幂等入库、记录状态；验证真实 schedule；处理源结构变化 |
| P0 - 政策扩充 | 建立中央部门来源清单，分机构回补历史 | 人民银行、金融监管总局、财政部、税务总局、住建部、自然资源部、国务院等官方文件，按年/主题核对可得性；不能以政策数量代替完整性 |
| P0 - 数据补缺 | 2015年7月完整月报、金融历史缺期、年度公积金，梳理统计专题 | 原始来源核验，明确缺口，不伪造；按指标实际覆盖披露 |
| P1 - 数据治理 | 管理员/审核界面、政策附件归档、版本对比、失效/替代关系、质量告警 | 经认证的操作、历史保留、明确审核记录、错误预警；保留官方原文长期可追溯 |
| P1 - 市场与土地研究 | 统计局70城价格、其他官方专题、历史土地统计扩充 | 明确口径、维度、发布时间与单位；可筛选、对照及导出；不冒充城市交易数据 |
| P1 - 城市级资料建设（暂缓） | 城市住建、房管、统计、公共交易部门的数据来源目录与样板 | 先验证少量代表性城市官方来源、统计定义和历史连续性，再扩大到地级及以上城市；尊重用户暂缓决定 |
| P2 - 政策量化效果 | 事件研究扩展、控制变量、面板/时间序列模型、异质性分析 | 研究问题、样本、反事实与识别假设清晰，方法可复现；区别相关和因果 |
| P2 - 情景模拟 | 利率、首付、税费等政策变化对销售、投资、消费与金融的影响 | 参数出自可核验研究或用户明确假设；多情景、不确定性、敏感性、期限及历史检验 |

长期扩展可包括研究报告、主题数据集、政策时间轴、区域对比与模型报告，但不应先于数据质量和来源体系。用户有兴趣研究金融世界模型及政策冲击，现阶段宜从透明、可核验的基础数据、统计分析和参数化模型出发，而非承诺未经验证的复杂模型。

## 8. Agent 接手检查表与知识维护

1. 阅读本文件与 AGENTS.md；获取两个分支最新 head、相关模块和现有测试，检查是否有未提交工作。
2. 用只读 API/数据库和服务状态核对任务相关事实，区分状态快照与实际现状。
3. 明确最小交付范围及用户优先级，说明关键假设和缺口；复用原系统，不另起项目。
4. 涉及来源检索时记录官方 URL、标题、日期、指标定义及异常；涉及库结构先查约束、校验、权限、迁移方案。
5. 小步修改、运行单测与回归、读源 dry-run；授权范围内执行追加迁移、入库、部署，核对线上结果；提交时不携带密码或私有数据。
6. 输出本轮实际完成、验证证据、未完成事项及下一步，而非仅写实施计划；更新文档以便下一 Agent 继续。

知识维护规则：本文件是应用分支的项目总览，默认分支同步副本方便发现。AGENTS.md 是简明协作规则，详细历史可见仓库 history、模块 README、迁移、Actions 与数据来源清单。每次涉及架构、采集口径、部署、核心功能或路线图的变更应检查是否更新两个分支的文档。增补状态快照时注明北京时间和核验依据；动态统计不必在每次自动采集后改文档。冲突时以用户明确要求、实际代码、生产库和当前运行状态为准。不要在此维护凭证值、私人账号信息或未经授权的内部资料。

### 关键设计决策记录（简化 ADR）

| 决策 | 理由 | 状态 |
| --- | --- | --- |
| 保留原 GitHub 仓库 | 持续迭代、历史可追溯，不另起仓库 | 已采用 |
| Render + Neon 分离前端、API、数据库 | 免费起步、支持动态查询和长期结构化存储 | 已采用 |
| GitHub Actions 独立每日调度 | 不依赖对话或人工逐次确认、降低额外运行成本 | 已采用 |
| 官方源优先、append-only 与版本审核 | 研究用途必须准确和可复现，防止静默覆盖 | 已采用 |
| 全国数据先行、城市扩展暂缓 | 城市来源分散及口径异质，先保证可用数据质量 | 已采用 |
| 先描述性分析再发展计量模型 | 不以事件前后相关性或主观弹性冒充因果预测 | 已采用 |
| 未来技术栈或付费升级 | 需要明确瓶颈、预期收益及用户同意 | 待决策 |
