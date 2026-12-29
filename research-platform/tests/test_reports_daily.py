import unittest
from datetime import date
from collectors.reports_daily import parse, NBS, SINA

class Reports(unittest.TestCase):
    def test_catalog(self):
        html = '<tr><td>1</td><td><a href="/stock/go.php/vReport_Show/kind/industry/rptid/851866430861/index.phtml" title="房地产开发与服务26年第52周">房地产...</a></td><td>行业</td><td>2026-12-29</td><td><a>广发证券股份有限公司</a></td></tr>'
        rows,_,n=parse('sina',SINA,html*2+html.replace('房地产','计算机').replace('0861','0862'),date(2026,12,29))
        self.assertEqual(n,3)
        self.assertEqual(len(rows),1)
        self.assertEqual(rows['sina:851866430861']['org'],'广发证券股份有限公司')
        self.assertFalse(parse('sina',SINA,html,date(2026,12,28))[0])
    def test_nbs(self):
        a='<a href="./202612/t20261215_1966078.html">解读商品住宅销售价格变动情况</a>'
        data,_,_=parse('nbs',NBS,a+a.replace('./','https://example.org/'),date(2026,12,29))
        self.assertEqual(data['nbs:1966078']['date'],'2026-12-15')
    def test_closed(self):
        with self.assertRaises(ValueError):
            parse('nbs',NBS,'login',date.today())
    def test_index(self):
        html='<h2><a href="/report/detail/133652.html">南通房地产市场周报2026年第51周</a></h2><span>时间</span>2026-12-29'
        rows,_,_=parse('cih','https://www.cih-index.com/report/list/p1/',html,date(2026,12,29))
        self.assertEqual(rows['cih:133652']['date'],'2026-12-29')
    def test_crossref(self):
        from collectors.reports_daily import crossref
        import sys
        from unittest.mock import patch, Mock
        req = Mock()
        req.get.return_value.status_code=200
        entry={'DOI':'10.1234/EX','title':['Housing markets in China'],'publisher':'Publisher','published':{'date-parts':[[date.today().year,date.today().month,date.today().day]]}}
        req.get.return_value.json.return_value={'message':{'items':[entry,dict(entry,DOI='10.1234/other',title=['Housing market in Europe'])]}}
        with patch.dict(sys.modules,{'requests':req}),patch('time.sleep'):
            self.assertEqual([x['key'] for x in crossref()],['doi:10.1234/ex'])
