import unittest
from datetime import date
from unittest.mock import patch
from collectors import nbs_daily as nbs

URL = nbs.INDEX + '202612/t20261215_1966081.html'
END, PUB = date(2026,11,30), date(2026,12,15)
TODAY = date(2026,12,26)
TITLE = "2026年1—11月份全国房地产市场基本情况"
CAPTION = "表1 2026年1—11月份全国房地产开发和销售情况"

def report(omit=None, changed=None, duplicate=False, conflicting=False):
    rows = '<tr><td>指标</td><td>绝对量</td><td>同比增长（%）</td></tr>'
    for code, unit, labels in nbs.BASE_ROWS:
        if omit == code: continue
        val = changed if code == "nbs_re_investment" and changed is not None else "100"
        rows += f'<tr><td>{labels[0]}（{unit}）</td><td>{val}</td><td>-2.5</td></tr>'
    table = f'<p>{CAPTION}</p><p> </p><table>{rows}</table>'
    if duplicate: table += table.replace('100', '101',1) if conflicting else table
    return f'<meta name="ArticleTitle" content="{TITLE}"><meta name="PubDate" content="2026/12/15 10:00">{table}'

def index(title=TITLE, href=URL, published='2026-12-15'):
    return f'<li><a href="{href}" title="{title}">{title}</a><a href="{href}" title="{title}">duplicate mobile link</a><span>{published}</span></li>'

class TestDaily(unittest.TestCase):
    def test_release(self):
        p = nbs.parse_report(report(), URL, END, PUB, TODAY)
        self.assertEqual(p['period_end'],'2026-11-30')
        self.assertEqual(p['table_title'], CAPTION[3:])
        self.assertEqual(len(p['records']),8)
        self.assertEqual(p['records'][0]['val'],'100')
    def test_duplicate_desktop_mobile(self):
        self.assertEqual(len(nbs.parse_report(report(duplicate=True), URL, END, PUB, TODAY)['records']),8)
    def test_malformed(self):
        for html in [report(omit='nbs_re_investment'),report(changed='—'),report(changed='-100'),report(duplicate=True,conflicting=True),report().replace('表1','表2'),report().replace('绝对量','同比增速'),report().replace('2026/12/15','2026/12/16')]:
            with self.subTest(html=html[:80]):
                with self.assertRaises(nbs.CollectionError):
                    nbs.parse_report(html, URL, END, PUB, TODAY)
    def test_index(self):
        self.assertEqual(nbs.parse_index(index(), nbs.INDEX),[(URL, END, PUB)])
        with self.assertRaises(nbs.CollectionError):
            nbs.parse_index(index(href='https://example.com/file.html'),nbs.INDEX)
    def test_dates(self):
        self.assertEqual(nbs.period_from_title('2027年1—2月份全国房地产市场基本情况'),date(2027,2,28))
        self.assertEqual(nbs.period_from_title('2026年全国房地产市场基本情况'),date(2026,12,31))
        self.assertEqual(nbs.next_period(date(2026,12,31)),date(2027,2,28))
        self.assertIsNone(nbs.period_from_title('2026年11月份70个大中城市商品住宅销售价格变动情况'))
    @patch.object(nbs,"fetch")
    def test_discovery_idempotent(self,fetch):
        fetch.return_value = index()
        self.assertEqual(nbs.discover(None,END),[(URL, END, PUB)])
        self.assertEqual(fetch.call_count,1)
    @patch.object(nbs,"fetch")
    def test_discovery_catchup(self,fetch):
        dec_url=nbs.INDEX+'202701/t20270118_123456.html'
        fetch.return_value = index("2026年全国房地产市场基本情况",dec_url,'2027-01-18')+index()
        self.assertEqual([x[1] for x in nbs.discover(None,END)],[END,date(2026,12,31)])
    @patch.object(nbs,"fetch")
    def test_discovery_gap(self,fetch):
        fetch.return_value = index("2027年1—2月份全国房地产市场基本情况",nbs.INDEX+'202703/t20270315_123456.html','2027-03-15')+index()
        with self.assertRaisesRegex(nbs.CollectionError,'missing official period'):
            nbs.discover(None,END)
    @patch.object(nbs,"fetch")
    def test_discovery_ambiguous(self,fetch):
        fetch.return_value = index()+index(href=nbs.INDEX+'202612/t20261216_123456.html')
        with self.assertRaisesRegex(nbs.CollectionError,'multiple official reports'):
            nbs.discover(None,END)

if __name__ == '__main__':
    unittest.main()
