import unittest
from collectors.nbs_real_estate import parse, INDICATORS

def fixture(title="2026年1—11月份全国房地产市场基本情况", omit=None):
    rows = "".join(f"<tr><td>{name}（{unit}）</td><td>100</td><td>-2.5</td></tr>" for name,(code,unit,basis) in INDICATORS.items() if code != omit)
    return f"<html><head><title>{title}</title></head><body><table>{rows}</table></body></html>"

class TestNBS(unittest.TestCase):
    def test_period(self):
        rows = {r["indicator"]:r for r in parse(fixture())}
        self.assertEqual(len(rows),8)
        self.assertEqual(rows["investment"]["period_start"],"2026-01-01")
        self.assertEqual(rows["investment"]["period_end"],"2026-11-30")
        self.assertIsNone(rows["inventory"]["period_start"])
        self.assertEqual(rows["inventory"]["basis"],"point_in_time")
        self.assertEqual(rows["investment"]["yoy_pct"],"-2.5")
    def test_missing(self):
        with self.assertRaises(ValueError): parse(fixture(omit="investment"))
    def test_annual(self):
        self.assertEqual(parse(fixture("2025年全国房地产市场基本情况"))[0]["period_end"],"2025-12-31")
