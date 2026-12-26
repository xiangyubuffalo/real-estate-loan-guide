import unittest
from collectors.policy_daily import discover,parse,key,SPECS
class PolicyCollectorTest(unittest.TestCase):
 def test_discovery(self):
  raw=''.join('<a href="./202612/t20261201_%d.htm">%s</a>'%(i,t) for i,t in enumerate(['关于住房贷款贴息的通知','关于住房贷款的政策解读','关于出口退税的通知','其他通知','会议','住房租赁意见'])).encode()
  # Use UTF-8 marker so standalone lxml decoding is deterministic.
  raw=b'<meta charset="utf-8">'+raw
  self.assertEqual(len(discover(raw,SPECS[2][1],SPECS[2][2])),2)
 def test_policy(self):
  title='关于实施居民购房贷款贴息政策的通知'
  raw=('<meta charset="utf-8"><meta name="ArticleTitle" content="'+title+'"><meta name="PubDate" content="2026-09-29"><div class="my_doccontent">各有关单位：为支持居民合理住房需求，现就居民购房贷款贴息政策通知如下。政策执行遵循有关规定，并明确相应监督管理措施。本通知自2026年10月1日起实施。财政部\n2026年9月29日</div>').encode()
  p=parse(raw,'https://jrs.mof.gov.cn/zhengcefabu/phjr/202609/t20260929_3998312.htm',title,'财政部金融司')
  self.assertEqual(p['issued_at'],'2026-09-29')
  self.assertEqual(p['effective_at'],'2026-10-01')
  self.assertEqual(p['review_status'],'pending')
  self.assertEqual(p['policy_key'],key(title,'2026-09-29'))
 def test_bad_title(self):
  with self.assertRaises(ValueError):parse(b'<meta name="ArticleTitle" content="unrelated"><div id="zoom">x</div>','https://www.pbc.gov.cn/test','住房贷款通知','人民银行')
if __name__=='__main__':unittest.main()
