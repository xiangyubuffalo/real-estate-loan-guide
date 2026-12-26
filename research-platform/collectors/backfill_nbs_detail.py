"""Read-only historical extraction. Input is the verified period/source list exported from Neon.
Writes candidate JSON locally; production import must run the same transactional SQL with core matches.
"""
import argparse
import json
from datetime import date
from pathlib import Path
from collectors.nbs_daily import fetch, session, canonical_url, INDEX
from collectors.nbs_detail import parse_detail

def main():
    p=argparse.ArgumentParser()
    p.add_argument("sources",type=Path)
    p.add_argument("output",type=Path)
    p.add_argument("--raw-dir",type=Path)
    args=p.parse_args()
    result=[]
    with session() as s:
        for row in json.loads(args.sources.read_text()):
            end=date.fromisoformat(row["period_end"]); published=date.fromisoformat(row["published_at"])
            url=canonical_url(INDEX,row["source_url"])
            raw=(args.raw_dir/(str(end)+".html")).read_bytes() if args.raw_dir else fetch(s,url)
            result.append(parse_detail(raw,url,end,published,historical=True))
    args.output.write_text(json.dumps(result,ensure_ascii=False))
    print(f"Parsed {len(result)} reports; {sum(len(p['records']) for p in result)} extended observations")
if __name__=="__main__": main()
