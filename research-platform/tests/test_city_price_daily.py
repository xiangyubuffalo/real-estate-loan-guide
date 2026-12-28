import unittest,sys
from pathlib import Path
sys.path.insert(0,str(Path(__file__).resolve().parents[1]/'collectors'))
from city_price_daily import links_from_index,merge
from city_price import ROSTER
def release(period,v):
    return dict(period=period,published='2026-12-15',source='https://www.stats.gov.cn/sj/zxfb/a.html',sha256='a'*64,values=[[v,v,None,v,v,None] for _ in ROSTER])
class Checks(unittest.TestCase):
    def test_source_titles(self):
        body='<a href="https://evil.example/report">2026年11月份70个大中城市商品住宅销售价格变动情况</a><a href="202612/t1.html">2026年11月份70个大中城市商品住宅销售价格变动情况</a>'.encode()
        # Official documents are validated again by the raw parser before acceptance.
        from lxml import html
        self.assertEqual(links_from_index(b'<html><h1>Please enable JavaScript</h1></html>','https://www.stats.gov.cn/sj/zxfb/'),{})
        body=b'<meta charset="UTF-8">'+body
        self.assertEqual(links_from_index(body,'https://www.stats.gov.cn/sj/zxfb/'),{'2026-11':'https://www.stats.gov.cn/sj/zxfb/202612/t1.html'})
    def test_append_and_review(self):
        old={'cities':ROSTER,'months':[release('2026-10',100)],'revisions':[]}
        next=merge(old,[release('2026-10',99),release('2026-11',101)])
        self.assertEqual(next['months'][0]['values'][0][0],100)
        self.assertEqual(next['revisions'][0]['review'],'pending')
        self.assertEqual(merge(next,[release('2026-10',99),release('2026-11',101)]),next)
if __name__=='__main__':unittest.main()
