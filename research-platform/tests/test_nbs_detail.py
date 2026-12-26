import unittest
from datetime import date
from collectors.nbs_daily import BASE_ROWS,CollectionError
from collectors.nbs_detail import parse_detail,PROPERTY,FUNDING
from test_nbs_daily import URL, END, PUB, TODAY, CAPTION, TITLE

def report(second=True, missing=False, wrong=False):
    rows=['<tr><td>指标</td><td>绝对量</td><td>同比增长（%）</td></tr>']
    def add(label,val,yoy='2.5'):
        rows.append(f'<tr><td>{label}</td><td>{val}</td><td>{yoy}</td></tr>')
    for base,unit,names in BASE_ROWS:
        add(f'{names[0]}（{unit}）',100)
        types=FUNDING if base=='nbs_re_funding' else PROPERTY
        for i,(code,name) in enumerate(types):
            if missing and base=='nbs_re_starts' and code=='office':continue
            add(('其中：' if i==0 else '')+name,101 if wrong and base=='nbs_re_sales_area' else 10, '-' if name=='利用外资' else '-2.5')
        if base=='nbs_re_sales_area' and second:add('二手房交易网签面积（万平方米）',115,'11.7')
    return f'<meta name="ArticleTitle" content="{TITLE}"><meta name="PubDate" content="2026/12/15 10:00"><p>{CAPTION}</p><table>{"".join(rows)}</table>'

class TestDetail(unittest.TestCase):
    def test_correct_grouping(self):
        p=parse_detail(report(),URL,END,PUB,TODAY)
        r={x['code']:x for x in p['records']}
        self.assertEqual(len(r),27)
        self.assertEqual(r['nbs_re_sales_area_residential']['val'],'10')
        self.assertEqual(r['nbs_re_secondhand_area']['val'],'115')
        self.assertIsNone(r['nbs_re_funding_foreign_capital']['yoy'])
    def test_missing_groups(self):
        for src in [report(missing=True),report(second=False),report(wrong=True)]:
            with self.assertRaises(CollectionError):
                parse_detail(src,URL,END,PUB,TODAY)
    def test_annual_header(self):
        end,pub=date(2026,12,31),date(2027,1,18)
        src=report().replace(TITLE,'2026年全国房地产市场基本情况').replace(CAPTION,'表1 2026年全国房地产开发和销售情况').replace('2026/12/15','2027/1/18').replace('同比增长（%）','比上年增长（%）')
        self.assertEqual(len(parse_detail(src,URL,end,pub,pub)['records']),27)
    def test_pre_disclosure(self):
        end,pub=date(2026,7,31),date(2026,8,15)
        src=report(second=False).replace(TITLE,'2026年1—7月份全国房地产市场基本情况').replace(CAPTION,'表1 2026年1—7月份全国房地产开发和销售情况').replace('2026/12/15','2026/8/15')
        self.assertEqual(len(parse_detail(src,URL,end,pub,TODAY)['records']),26)
