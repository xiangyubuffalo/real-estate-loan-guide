import unittest
from collectors.finance import row,period,val,official,parse_mp,parse_month
class FinanceTests(unittest.TestCase):
    def test_periods_and_units(self):
        self.assertEqual(period('2026年第三季度中国货币政策执行报告'),'2026-09-30')
        self.assertEqual(period('2024年2月金融统计数据报告'),'2024-02-29')
        self.assertEqual(val('0.25','万亿元'),'2500.00')
        self.assertEqual(val('100','亿元',True),'-100')
        self.assertEqual(row('mortgage_rate','2026-09-30','3.1')['period_start'],'2026-07-01')
        self.assertEqual(row('mortgage_rate_monthend','2026-09-30','3.1')['period_start'],'2026-09-01')
    def test_source_gate(self):
        self.assertTrue(official('https://www.pbc.gov.cn/foo'))
        self.assertFalse(official('https://www.pbc.gov.cn.evil.example/foo'))
        self.assertFalse(official('http://www.pbc.gov.cn/foo'))
    def test_mortgage_quarter_end(self):
        d=parse_mp(b'official','2017年第四季度中国货币政策执行报告','https://www.pbc.gov.cn/example.pdf','2018-02-15','个人住房贷款加权平均利率 5.26 0.14')
        self.assertEqual(d['records'][0]['value'],'5.26')
        with self.assertRaises(ValueError):
            parse_mp(b'official','2017年第四季度中国货币政策执行报告','https://www.pbc.gov.cn/example.pdf','2018-02-15','没有数据')
