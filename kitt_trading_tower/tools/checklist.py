"""Trace all source lines by hash. Manual verification decisions live in documentation/decisions.json."""
from backend.store import *
import re,hashlib
def build():
 spec=json.loads((ROOT/'spec/index.json').read_bytes())
 manual=ROOT/'documentation/decisions.json'
 decisions=json.loads(manual.read_bytes()) if manual.exists() else {}
 summary=['# KITT implementation checklist','','Every original section is indexed below. Expand its source lines for the exact acceptance text. A checked item only covers the test stated. Open sections contain unfinished details even if several parts work. Edit documentation/decisions.json by stable ID with the matching hash, evidence and reviewer, then regenerate. Source text stays immutable.','','## Verified local milestones','']
 done=[
 'Decoded 242 geographic tiles and checked 310,293 generated meshes plus six landmark replacements. The Burj model is separate. See DUBAI.md and evidence/dubai-geometry.json.',
 'Rendered a 42-second desktop camera tour at fixed 1080p and verified the frame count and credit.',
 'Measured separate map transfers and read-only dashboard access in a local two-CPU Linux replay. See reports/dubai-linux.json.',
 'Archived all public nodes and checked the five prompt hashes and the handoff against spec/index.json.',
 'Inspected 51 linked preview variants and recorded licensing and attribution in reference_images/README.md.',
 'Retained the clean contest repository and its Git bundle. Reviewed the four rule sets in research/REVELIO.md.',
 'Round-tripped the 828 m tower, tested the footprint and loaded its compressed GLB in Chromium.',
 'Opened 163 levels and B1-A through B1-Y in the low-power browser run. See reports/visual_performance/rooms.json.',
 'Checked 2,500 unique identities, stations and appearance records, their paths to Prime, 57 lift records and eight escalator records.',
 'Exercised all 100 controlled IDs with positive, malformed and denied cases. Each role ran one synthetic task.',
 'Ran chronological local studies, probability scoring, shadow updates, stress testing and a fixed challenger grid without promoting a strategy.',
 'Tested the synthetic journal, replay, pause, stop, reset, resume and progress after the browser closed.',
 'Tested local immutable sync including offline revisions, conflicts and corrupted objects, plus SQLite recovery and authenticated encryption.',
 'Benchmarked a local Linux engine and ten Windows load conditions. Performance acceptance remains open.'
 ]
 summary+=['- [x] '+x for x in done]+['','## Release gates','']
 gates=['Connect to an authorized Linux server and verify its account, revision, SSH host identity, backups, wall clock, swap, capacity and private routing.','Test resource budgets, process restarts and rollback over a sustained remote run. Resolve p95 regressions and repeat with realistic clients.','Validate the paper account and data entitlements with read-only checks, then explicitly enable paper operations. Exercise partial fills, halts, disconnections, uncertain submits, cancellation and broker reconciliation.','Verify the allowed model, pricing and external billing limits. Test approved data processing, retries, stop at budget and model comparison with real responses.','Collect licensed equity and crypto histories, point-in-time universes, news and intraday quotes. Validate through independent future windows and external replication.','Replace stylized staff and repeated layouts with production-quality art, rigging, collisions, detailed distinct room props and original performances. Review every room at all quality levels.','Verify physical routing of every elevator and escalator, social schedules, inter-floor movement, emergency paths, audio and accessible alternatives.','Complete persistent task delegation, confirmed attribution, executive assistant actions, meeting playback and multi-department visual trace routing.','Verify incremental transfers, encrypted off-device restore, conflict resolution and full recovery on a second machine.','Review all remaining verbatim requirements below against observable behavior and obtain final acceptance.']
 summary+=['- [ ] '+x for x in gates]+['','## Ten visual milestones from Add-on 002','']
 for x in ['Research registry and blockout · files and measured ratios available','Exterior, sky, stars and setting · refine architectural and city detail','Registry, lifts and streaming · all destinations tested, physical routing partial','Showcase trading hall · chart and interaction implemented, final art pending','Characters and motion · procedural animation, detailed rigs pending','Events and communications · audit and monitor integration, choreography partial','Floor expansion · every destination accessible, unique interiors partial','Executive and specialist floors · distinct template families, further props needed','Adaptive quality, background, mobile and latency · remote and device acceptance open','Recovery, deployment and visual review · remote installation pending']:
  summary.append('- [ ] '+x)
 categories=[
 [(2,'AGENTS.md and root scripts'),(4,'deployment/README.md and deployment/systemd'),(5,'market_data and trading_engine'),(7,'research/METHODS.md and reports/lab.json'),(9,'gemini_workers/advisor.py and tests/test_budget.py'),(11,'news/collector.py and backend/store.py'),(14,'frontend/src, backend/api.py and reports/visual.json'),(15,'risk_engine/limits.py and tests/test_gateway.py'),(19,'research/online.py, reports and PROGRESS.md')],
 [(2,'research/REVELIO.md and research/revelio.bundle'),(3,'strategies/contest.py and backtesting/lab.py'),(5,'backend/capabilities.py, reports/academy.json and tests/test_capabilities.py'),(6,'tools/evolve.py and reports/evolution.json'),(10,'gemini_workers/advisor.py and backend/store.py'),(12,'office_assets/blender, virtual_office and research/architecture'),(18,'frontend/src and evidence/browser'),(20,'KITT.ps1 and deployment/mirror.py'),(23,'research/worker.py, deployment/systemd and reports/benchmark.json')],
 [(3,'research/architecture, office_assets/blender and evidence/tower-roundtrip.json'),(6,'frontend/src/interior.js and virtual_office/registry.py'),(11,'frontend/src/people.js, tools/team.py and frontend/src/main.jsx'),(12,'frontend/src/Explore.jsx and virtual_office/registry.py'),(16,'frontend/src/sky.js and frontend/src/Explore.jsx'),(22,'frontend/src/World.jsx, Explore.jsx and interior.js'),(26,'reports/visual.json, reports/benchmark.json and tests/test_registry.py'),(30,'deployment/backup.py, tools/visual.py and tools/floors.py')],
 [(5,'virtual_office/registry.py and frontend/src/underground.js'),(8,'frontend/src/people.js, World.jsx and reports/workforce_evaluation'),(12,'frontend/src/underground.js and frontend/src/main.jsx'),(16,'tests/test_registry.py, reports/visual.json and deployment')],
 [(7,'virtual_office/registry.py, frontend/src/people.js and tools/team.py'),(16,'frontend/src/underground.js, frontend/src/interior.js and evidence/browser'),(20,'research/online.py, reports/workforce_evaluation and frontend/src/main.jsx'),(26,'frontend/src/Explore.jsx, World.jsx and main.jsx'),(30,'deployment, tools/bench.py, reports and PROGRESS.md')]]
 records=[];sections=0
 for i,(name,meta) in enumerate(spec.items()):
  f=ROOT/(name+'.md');raw=f.read_bytes()
  assert hashlib.sha256(raw).hexdigest()==meta['sha256']
  lines=raw.decode().splitlines();heading='##' if not i else '###'
  starts=[(j,int(m.group(1)),m.group(2)) for j,x in enumerate(lines) if (m:=re.match('^'+heading+r' (\d+)\. (.*)',x))]
  if i==5:starts=[(0,1,'Handoff and source continuity')]
  summary+=['',f'## [{name}]({name}.md)','']
  for pos,(j,n,title) in enumerate(starts):
   sections+=1;end=starts[pos+1][0] if pos+1<len(starts) else len(lines)
   loc=next((v for limit,v in categories[i] if n<=limit),'PROGRESS.md') if i<5 else 'spec and AGENTS.md'
   key=('M' if i==0 else 'H' if i==5 else f'A{i}')+f'-{n:02}'
   summary+=[f'### {key} · {title}','',f'- [ ] Verify the complete section against {loc}.',f'- Source lines {j+1}–{end} in {name}.md','','<details><summary>Exact requirements and verification items</summary>','']
   for row in range(j+(i!=5),end):
    line=lines[row]
    if not line.strip():continue
    identity=key+f'-L{row+1:04}';h=hashlib.sha256(line.encode()).hexdigest()
    d=decisions.get(identity,{})
    ok=d.get('sha256')==h and d.get('reviewer') and d.get('evidence') and d.get('state')=='verified'
    records.append(dict(id=identity,source=name+'.md',line=row+1,text=line,sha256=h,implementation=loc,decision=d if ok else None))
    safe=line.replace('<','&lt;').replace('>','&gt;')
    summary+=['- ['+('x' if ok else ' ')+'] '+'\u0060'+identity+'\u0060 '+safe.lstrip().removeprefix('- ')]
   summary+=['','</details>','']
 summary+=['## Dubai expansion · 15 December 2026','','- [x] Archive geographic attribution and deliver the derived database and its reconstruction tools.','- [x] Render a moving sun, layered sky, day clock, moving traffic, walkers and six custom landmarks.','- [ ] Replace inferred heights, generic facades and simplified terrain with surveyed data where authorized.','- [ ] Complete water and street collisions, connected traffic routing, accurate bridges, pedestrian crossings and vehicle interactions.','- [ ] Verify persistent artist-quality human rigs, district-specific shops, unique interiors and natural crowd behavior.','- [ ] Compare physical mobile and desktop GPUs. Verify the whole deployment and all tracking and recovery workloads on the target VPS.','']
 atomic(ROOT/'documentation/trace.json',records)
 (ROOT/'CHECKLIST.md').write_text('\n'.join(summary)+'\n',encoding='utf8',newline='\n')
 print('Sections',sections,'indexed nonblank body lines',len(records))
if __name__=='__main__':build()
