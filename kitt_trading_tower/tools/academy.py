"""Replay each controlled task on a labeled synthetic case. Independent historical direction study."""
from backend.capabilities import *
from backend.store import connect,init,atomic
from tests.test_capabilities import scenario,keys
from tempfile import TemporaryDirectory
import sqlite3,csv
def academy():
 db=sqlite3.connect(':memory:',isolation_level=None)
 db.row_factory=sqlite3.Row;init(db)
 x=scenario();profiles=[]
 for n,name in REGISTRY.items():
  expected=keys[n-1] if n!=55 else '239 labels'
  record={'id':n,'name':name,'version':1,'scenario':'synthetic M5 session and labeled headline fixtures','expected':expected,'negative':'missing grant, unknown field'}
  try:
   result=invoke(db,n,x,frozenset({n})).result
   ok=expected in result if n!=55 else sum(v['n'] for v in result.values())==239
   denied=0
   for bad,grants in ((x,frozenset()),({**x,'unknown':1},frozenset({n}))):
    try:invoke(db,n,bad,grants)
    except (ValueError,PermissionError):denied+=1
   record.update(passed=bool(ok and denied==2),denials=denied,example=result)
  except Exception as e:record.update(passed=False,error=type(e).__name__)
  atomic(ROOT/f'knowledge/training_examples/{n:03}.json',record)
  profiles.append({k:v for k,v in record.items() if k!='example'})
 with (ROOT/'research/ecb.csv').open() as f:p=[float(row['EURUSD']) for row in csv.DictReader(f)]
 research={}
 for name in ('trend','cross','momentum','slices','regime','ensemble'):
  signals=series(p,name);labels=[int(b>a) for a,b in zip(p,p[1:])]
  research[name]=calibration(signals[199:-1],labels[199:])
 report=dict(ts=time.time(),version=1,fixtures='tests.test_capabilities.scenario',profiles=profiles,passed=sum(r['passed'] for r in profiles),research=research,description='ECB directional classification at the next observation. Signals are scores, not calibrated probabilities. No Gemini weight update.')
 atomic(ROOT/'reports/academy.json',report);atomic(ROOT/('training_results/academy-'+uid()+'.json'),report)
 print('capability controls',report['passed'],'/ 100. Direction scenarios',sum(r['n'] for r in research.values()))
 if report['passed']!=100:raise RuntimeError('academy failures')
if __name__=='__main__':academy()

