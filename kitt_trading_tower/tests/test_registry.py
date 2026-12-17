from backend.store import *
import hashlib,collections
from virtual_office.registry import CATEGORIES,EXEC
def test_prompts():
 index=json.loads((ROOT/'spec/index.json').read_bytes())
 for k,v in index.items():assert hashlib.sha256((ROOT/(k+'.md')).read_bytes()).hexdigest()==v['sha256']
 assert hashlib.sha256((ROOT/'spec/conversation.json').read_bytes()).hexdigest()=='61ea9e218ab08c0dfb65ec752c6a6b35e13fa8024ab882e38554fe812f078467'
def test_structure():
 folder=ROOT/'frontend/public/directory'
 roster=json.loads((ROOT/'office_assets/workforce/roster.json').read_bytes())
 idx=json.loads((folder/'index.json').read_bytes())
 assert len(idx['people'])==len(roster)==2500
 assert collections.Counter(p['category'] for p in roster)==dict(CATEGORIES,Gemini=200)
 assert [p['name'] for p in roster[:8]]==['Gemini '+p[0] for p in EXEC]
 for x in ('name','id','station','appearance'):assert len({encode(p[x]) for p in roster})==2500
 people={p['id']:p for p in roster}
 assert sum(not p['manager'] for p in roster)==1
 for p in roster:
  chain=set()
  while p['manager']:
   assert p['id'] not in chain;chain.add(p['id'])
   p=people[p['manager']];assert p['category']=='Gemini'
  assert p['name']=='Gemini Prime'
 assert len(idx['lifts'])==57 and len({l['id'] for l in idx['lifts']})==57
 assert sum(len(f.get('escalators',[])) for f in idx['rooms'])==8
 assert {f['id'] for f in idx['rooms']}=={str(n) for n in range(1,164)}|{'B1-'+chr(65+i) for i in range(25)}
 all_ids=[]
 for f in idx['rooms']:
  k=f['id'];d=json.loads((folder/(k+'.json')).read_bytes())
  assert len(d['people'])==f['count']>0
  for i,p in enumerate(d['people']):
   assert p==people[p['id']] and p['floor']==k and p['slot']==i
   all_ids.append(p['id'])
 assert sorted(all_ids)==sorted(people)
 assert {n for p in roster for n in p['capabilities']}==set(range(1,101))
 report=json.loads((ROOT/'reports/workforce_evaluation/team.json').read_bytes())
 assert report['coverage']==list(range(1,101)) and report['passed']==2500
 for pid,x in report['evaluations'].items():assert x['capability'] in people[pid]['capabilities'] and x['passed']
def test_isolation():
 import ast
 for folder in ('trading_engine','risk_engine','market_data'):
  for p in (ROOT/folder).glob('*.py'):
   for node in ast.walk(ast.parse(p.read_text(encoding='utf8'))):
    if isinstance(node,(ast.Import,ast.ImportFrom)):
     for name in [node.module] if isinstance(node,ast.ImportFrom) else [i.name for i in node.names]:
      assert name.split('.')[0] not in {'virtual_office','frontend','gemini_workers','research','fastapi','playwright','bpy'}
      assert name!='backend.api'
