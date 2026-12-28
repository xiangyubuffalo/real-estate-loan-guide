import json,pathlib,sys,unittest
sys.path.insert(0,str(pathlib.Path(__file__).resolve().parents[1]/'collectors'))
from city_comparable import *
class TestCity(unittest.TestCase):
 def test_parser(self):
  header="".join("<th>"+x+"</th>" for x in HEAD)
  rows="<tr><td>26-10</td><td>100</td><td>1.20</td><td>3</td><td>4</td></tr><tr><td>26-11</td><td>200</td><td>2.30</td><td>3</td><td>4</td></tr>"
  raw=("<table><tr>"+header+"</tr>"+rows+"</table>").encode()
  r=parse_new(raw,'bj','2026-12-28');self.assertEqual(len(r),4);self.assertEqual(r[0]["value"],100)
  with self.assertRaises(ValueError):parse_new(raw.replace(b"26-10",b"26-11"),'bj','2026-12-28')
 def test_no_partial_or_overwrite(self):
  olds={"records":[],"revisions":[]}
  rows=[dict(city=c,metric="creis_new_count",period="2026-11",value=123) for c in CITIES.values()]
  self.assertEqual(merge(olds,rows[:3])['records'],[])
  current=merge(olds,rows);self.assertEqual(len(current['records']),4)
  changed=[{**r,"value":124} if r["city"]=="北京" else r for r in rows]
  new=merge(current,changed);self.assertEqual(new["records"],current["records"]);self.assertEqual(len(new["revisions"]),1)
 def test_published_data(self):
  d=json.loads((pathlib.Path(__file__).resolve().parents[1]/"public/data/city-comparable.json").read_text())
  self.assertEqual(len(set(key(r) for r in d["records"])),len(d["records"]))
  by={key(r):r for r in d["records"]}
  self.assertNotIn(('creis_old_count','上海','2026-09'),by)
  self.assertNotIn(('creis_old_count','广州','2026-09'),by)
  self.assertEqual(by['creis_old_count','北京','2026-11']['precision'],'rounded')
  self.assertEqual(by['creis_old_count','北京','2024-01']['precision'],'rounded')
  self.assertEqual(by['creis_old_count','广州','2026-07']['value'],8968)
  self.assertNotIn(('creis_old_count','广州','2024-01'),by)
  self.assertEqual(by['cric_old_area','上海','2026-10']['value'],186.35)
  for m in ("creis_new_count","creis_new_area"):
   for p in range(4,12):
    for c in CITIES.values():self.assertIn((m,c,f"2026-{p:02}"),by)
if __name__=='__main__':unittest.main()

