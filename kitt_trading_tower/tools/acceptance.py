"""Check artifacts together and keep untested release gates explicit."""
from backend.store import ROOT,atomic
from deployment.mirror import digest
import json,re,sqlite3
from contextlib import closing
def load(name):return json.loads((ROOT/name).read_bytes())
def review():
 result={}
 def check(label,ok):
  if not ok:raise ValueError(label)
  result[label]=True
 spec=load('spec/index.json')
 check('canonical_sources',len(spec)==6 and all(digest((ROOT/(n+'.md')).read_bytes())==r['sha256'] for n,r in spec.items()))
 check('raw_public_archive',digest((ROOT/'spec/conversation.json').read_bytes())=='61ea9e218ab08c0dfb65ec752c6a6b35e13fa8024ab882e38554fe812f078467')
 check('inspection_index',sum(len(r['variants']) for r in load('reference_images/inspection.json'))==51)
 check('historical_dataset',load('research/ecb.json')['csv_sha256']==digest((ROOT/'research/ecb.csv').read_bytes())==load('reports/lab.json')['sha256'])
 directory=load('frontend/dist/directory/index.json')
 check('registry',len(directory['rooms'])==188 and len(directory['people'])==2500 and len(directory['lifts'])==57)
 with closing(sqlite3.connect((ROOT/'office_assets/workforce/workforce.sqlite').as_uri()+'?mode=ro',uri=True)) as c:
  check('workforce_sql',c.execute('PRAGMA integrity_check').fetchone()[0]=='ok' and not c.execute('PRAGMA foreign_key_check').fetchall() and c.execute('SELECT COUNT(*) FROM workers').fetchone()[0]==2500)
 check('tower_geometry',load('evidence/tower-qa.json')['pass'] and not load('evidence/tower-roundtrip.json')['issues'])
 check('browser_assets',all(load('evidence/'+model+'-runtime.json')['runtime']['numErrors']==0 for model in ['tower']+['entity'+str(i) for i in range(9)]))
 check('chambers',len(load('reports/visual_performance/chambers.json')['tested'])==9 and not load('reports/visual_performance/chambers.json')['errors'])
 rooms=load('reports/visual_performance/rooms.json')
 check('all_destinations',rooms['result']=='passed' and set(rooms['rooms'])=={r['id'] for r in directory['rooms']} and all(v['canvases']==1 for v in rooms['rooms'].values()))
 ui=load('reports/visual.json')
 check('ui_control_test',not ui['errors'] and ui['measurements']['result']=='passed' and ui['measurements']['controls']=='verified against SQLite')
 team=load('reports/workforce_evaluation/team.json')
 check('assigned_drills',team['coverage']==list(range(1,101)) and team['passed']==2500 and load('reports/academy.json')['passed']==100)
 suite=(ROOT/'evidence/pytest.txt').read_text(encoding='utf8')
 check('offline_suite',bool(re.search(r'\b131 passed\b',suite)) and ' failed' not in suite)
 geo=load('evidence/dubai-geometry.json')
 check('dubai_geometry',geo['tiles']==242 and geo['buildings']==310293 and geo['routes']==126077 and geo['views']==18)
 check('benchmark_coverage',len(load('reports/benchmark.json')['cases'])==10 and load('reports/benchmark.json')['integrity']=='ok')
 check('linux_isolated',load('reports/linux-load.json')['passed'])
 release=load('evidence/release-check.json')
 check('release_receivers',release['tamper_rejected'] and release['runtime_glbs']==10 and release['sha256']==load('evidence/linux-release.json')['sha256'] and load('evidence/linux-release.json')['integrity']=='ok')
 check('recovery',load('evidence/recovery.json')['source_revision']==release['revision'] and load('evidence/recovery.json')['employees']==2500)
 report=dict(verified=result,scope='local only',release=release['revision'],pending=['VPS deployment, sustained memory and security review','Authenticated external data, Gemini and Alpaca paper tests','Independent new historical periods and replication','Connected synchronization and off-device recovery','Consistent 5% p95 bound','Detailed human animation and production visual acceptance'])
 atomic(ROOT/'reports/acceptance.json',report)
 print('Verified',len(result),'local evidence checks. Open groups',len(report['pending']))
if __name__=='__main__':review()
