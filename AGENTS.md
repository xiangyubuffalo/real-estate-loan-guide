# AI Agent 项目协作说明

本仓库是**中国房地产政策与数据研究平台**，不是仅用于展示房地产贷款产品的静态网页。仓库名称保留历史沿革。

## 开始任何任务前

1. 阅读 [项目知识文档](docs/PROJECT_KNOWLEDGE.md)：目标、范围、架构、数据规范、当前进展、路线图和交付流程。涉及第二阶段市场/金融/区域城市研究时，先读 [研究框架与开发规格](docs/PHASE2_RESEARCH_DESIGN.md)，这是2026-12-28的设计基线，非已上线功能。
2. 确认当前分支和最新提交。默认分支 `main` 承载 GitHub Actions 工作流与历史网页；应用生产分支为 `research-platform-phase1`，实际应用位于 `research-platform/`。
3. 以最新实际代码、生产库只读查询、Actions 与 Render 状态为准，不把历史 README、聊天记录或本知识文档中的快照当成实时事实。
4. 优先复用现有 GitHub 仓库、Render 服务、Neon PostgreSQL 和采集工作流；不要未经用户同意新建仓库、收费服务或更换架构。

## 不可违反的数据与安全规范

- 官方原始出处优先；确需采用官方政府转载时明确标识。每条记录保留来源、统计期、单位、口径、版本及审核状态；缺失值保持缺失，禁止编造、插值冒充官方值。
- 严格区分累计、当期、期末存量、同比及推算值；1—2 月合并发布不得拆分，施工面积、库存等不可直接当成新增流量差分；防止不同口径序列拼接。
- 新采集数据先校验；原始记录和审核历史不得被静默覆盖。修订追加待审版本，重要数据及政策复核后才晋升正式版本。
- 公共 API 只读。不得将数据库密码、连接串、API Key、Secret 值、原始私有文件写入代码、Markdown、日志或前端；生产采集使用既有加密 Secret 和最小权限角色。
- 严禁对生产库执行未经明确授权的破坏性操作；迁移以向后兼容、保留历史和可回滚为原则。测试数据只能留在测试环境。
- 政策发布日期、发文日期、施行日期、有效性分别管理；未核实的留空/未知。描述性前后比较不是因果识别，不将假设情景说成预测结论。

## 开发与交付

- 在相应分支定位现有模块，先读代码/测试，设计小步修改；在生产写入或部署前完成必要验证。
- 修改采集器后，在 `research-platform/` 运行 `python -m unittest discover -s tests -v`，政策分析运行 `node --test tests/test_policy_analysis.js`，再做无生产凭证的官方来源检查。
- GitHub Actions 定时任务定义在 `main:.github/workflows/`，固定 checkout 已验证的应用分支 commit。修改采集器需经过测试并同步更新对应 workflow 的 pin；仅改网页或文档不需要更新 pin。
- 前端全站导航统一由 `research-platform/public/navigation.js` 和 `navigation.css` 维护；添加栏目先定义可访问路由，未上线功能明确标记“规划中”，不要用模拟数据填充；保持旧链接兼容并运行 `node --test tests/test_navigation.js`。
- 前后端发布后核对 Render 实际部署提交及 API health、真实数据和网页关键流程；不能只依据 push 成功断言部署完成。
- 交付时说明变更范围、验证结果、当前限制及剩余工作；涉及未完成采集或未验证运行的内容不得声称完成。
- 重要架构、范围、数据规则、运行方式或路线图发生变化时，更新本文件和 `docs/PROJECT_KNOWLEDGE.md`。两分支的项目知识文档应保持同步；除非需要实际变更，不触发应用重新部署。

## 快速链接

- 应用代码：[research-platform-phase1](https://github.com/xiangyubuffalo/real-estate-loan-guide/tree/research-platform-phase1/research-platform)
- 定时任务：[main/.github/workflows](https://github.com/xiangyubuffalo/real-estate-loan-guide/tree/main/.github/workflows)
- [公开网站](https://china-real-estate-research.onrender.com/) · [公开 API 文档](https://china-real-estate-api.onrender.com/docs)

- 2026-12-28 用户调整：M3 不做四大区域，以70城房价和重点城市为主；M1–M5 分批并行落实。详见设计文档最新实施说明。

- 导航新规则：左栏仅一级入口；详情页位于右侧专题链接，保持 URL 和原功能，父项高亮及返回路径。70城每日快照任务使用代码固定 pin、只追加有效数据；数据库接入待下一轮。

## 机构研究

维护观点与自动化前阅读项目知识库第 9 节。区分发布日期、观察期与预测目标期，按来源保留版本。历史补录不要混入当期判断；未经核实的自动提取结果不得覆盖编辑结论。

研报一期已接入 Neon 与 main 的 reports-daily.yml。发布版与待审目录严格区分，采集日志见 research.report_runs。切勿自动公开未审核的候选题录。
