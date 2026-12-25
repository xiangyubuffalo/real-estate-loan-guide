# 房地产政策与数据研究平台 — Phase 1

独立开发目录，保留原网站。首批模块采集国家统计局全国房地产市场基本情况表1的八项总量及同比指标。

```sh
cd research-platform
python -m pip install -r requirements.txt
python -m unittest discover -s tests
python collectors/nbs_real_estate.py https://www.stats.gov.cn/sj/zxfb/202612/t20261215_1966081.html --output raw
```

原始 HTML 和待审核 JSON 按 SHA-256 保存。累计指标与期末库存分别标记，不推算单月值。当前仅支持明确传入官方报告 URL；尚未实现自动发现、数据库写入、审核发布、城市数据、生产部署。真实网页联调尚待完成。不要提交 raw 目录或凭证。
