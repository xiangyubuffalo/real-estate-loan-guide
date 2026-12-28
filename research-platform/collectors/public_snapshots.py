"""Refresh public read-only API snapshots. No database credentials or new source scraping."""
import argparse
import datetime as dt
import json
import pathlib
import time
import urllib.request

BASE="https://china-real-estate-api.onrender.com/api/v1/"
PATHS={"market/dashboard":"market", "finance/dashboard":"finance", "policies":"policies"}
FIELDS=("code","period","period_start","source","previous_source","published","organization")

def pack(data, captured):
    result=dict(data)
    if "observations" in result:
        source=result["observations"]
        cols=list(dict.fromkeys(k for row in source for k in row))
        dicts={}
        for c in FIELDS:
            if c in cols:
                vs=list(dict.fromkeys(row.get(c) for row in source))
                dicts[c]=vs
        lookups={c:{v:i for i,v in enumerate(vs)} for c,vs in dicts.items()}
        result["observations"]={"columns":cols,"dictionaries":dicts,"rows":[
            [lookups[c][row.get(c)] if c in lookups else row.get(c) for c in cols] for row in source]}
    return {"schema":1,"captured_at":captured,"data":result}

def validate(path,data):
    if path=="policies":
        rows=data.get("policies")
        if not isinstance(rows,list) or not rows or any(not r.get("id") or not r.get("source_url") for r in rows):
            raise ValueError("invalid policy catalogue")
        if len({r["id"] for r in rows})!=len(rows):raise ValueError("duplicate policy")
        return
    rows=data.get("observations")
    if not isinstance(rows,list) or not rows or not data.get("indicators"):
        raise ValueError("empty dashboard")
    codes={r["code"] for r in data["indicators"]}
    if any(r.get("code") not in codes or not r.get("period") or not r.get("source") for r in rows):
        raise ValueError("invalid dashboard observation")
    if len({(r["code"],r["period"]) for r in rows})!=len(rows):raise ValueError("duplicate observation")

def fetch(path):
    for attempt in range(3):
        try:
            with urllib.request.urlopen(urllib.request.Request(BASE+path,headers={"Accept":"application/json","User-Agent":"RealEstateResearchSnapshot/1.0"}),timeout=100) as res:
                return json.load(res)
        except Exception:
            if attempt==2:raise
            time.sleep(10*(attempt+1))

def count(envelope):
    d=envelope["data"]
    return len(d["policies"]) if "policies" in d else len(d["observations"]["rows"])

def run(target, input_dir=None):
    target.mkdir(parents=True,exist_ok=True)
    now=dt.datetime.now(dt.timezone.utc).isoformat(timespec="seconds")
    # All responses must validate before publishing any file.
    pending=[]
    for path,name in PATHS.items():
        data=json.loads((input_dir/(path.replace("/","-")+".json")).read_text()) if input_dir else fetch(path)
        validate(path,data)
        obj=pack(data,now)
        out=target/(name+".json")
        old=json.loads(out.read_text()) if out.exists() else None
        if old and count(obj)<count(old):
            raise ValueError(name+": source count decreased; review before replacing snapshot")
        if not old or old["data"]!=obj["data"]:
            pending.append((out,obj))
        print(name, count(obj))
    for out,obj in pending:
        tmp=out.with_suffix(".tmp")
        tmp.write_text(json.dumps(obj,ensure_ascii=False,separators=(",",":"))+"\n",encoding="utf-8")
        tmp.replace(out)
    return len(pending)

if __name__=="__main__":
    p=argparse.ArgumentParser()
    p.add_argument("--target",type=pathlib.Path,default=pathlib.Path("public/data/snapshots"))
    p.add_argument("--input-dir",type=pathlib.Path)
    args=p.parse_args()
    print("updated:",run(args.target,args.input_dir))
