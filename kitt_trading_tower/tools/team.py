"""Exercise an assigned capability per identity and roll up evidence to actual manager IDs."""
from backend.store import *
from backend.capabilities import invoke,REGISTRY
from tests.test_capabilities import scenario,keys
import collections,hashlib
def run():
 people=json.loads((ROOT/'office_assets/workforce/roster.json').read_bytes())
 by={p['id']:p for p in people}
 rolls=collections.defaultdict(lambda:dict(tested=0,passed=0,failed=0))
 c=sqlite3.connect(':memory:',isolation_level=None);c.row_factory=sqlite3.Row;init(c)
 records={};coverage=set();dataset=scenario()
 for p in people:
  key=p['id'];ids=p['capabilities']
  cap=next((x for x in ids if x not in coverage),ids[p['seed']%len(ids)])
  coverage.add(cap)
  x={**dataset,'memo':'Role test '+key,'cash':8.+p['seed']%101*.001}
  ok=False;item=dict(capability=cap,scenario='labelled synthetic M5 fixture',scope='isolated dispatch',role=p['role'],manager=p['manager'],version=1)
  try:
   response=invoke(c,cap,x,frozenset(ids))
   result=response.result
   ok=keys[cap-1] in result if cap!=55 else sum(v['n'] for v in result.values())==239
   item.update(trace=response.trace,result_hash=hashlib.sha256(encode(result).encode()).hexdigest())
  except Exception as exc:item['error']=type(exc).__name__
  item['passed']=ok;records[key]=item
  supervisor=p['manager'];chain=set()
  while supervisor:
   if supervisor in chain:raise RuntimeError('management cycle')
   chain.add(supervisor);a=rolls[supervisor];a['tested']+=1;a['passed']+=int(ok);a['failed']+=int(not ok)
   supervisor=by[supervisor]['manager']
  item['review_path']=list(sorted(chain,key=lambda x:-by[x]['rank']))
 c.close()
 for k,r in rolls.items():records[k]['reports']=r
 report=dict(ts=time.time(),coverage=sorted(coverage),passed=sum(x['passed'] for x in records.values()),evaluations=records,limitations='One deterministic dispatch per profile. No real trades, employee alpha claims or model calls.')
 atomic(ROOT/'reports/workforce_evaluation/team.json',report)
 atomic(ROOT/'training_results'/('roles-'+uid()+'.json'),report)
 print('Assigned drills',report['passed'],'of',len(records),'capability IDs',len(coverage),'supervisors with reports',len(rolls))
 if report['passed']!=2500 or len(coverage)!=100:raise ValueError('review team report')
if __name__=='__main__':run()
