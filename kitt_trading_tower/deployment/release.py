"""Build the runtime-only Linux package from the committed revision. No credentials or local assets."""
from backend.store import ROOT,atomic
from deployment.mirror import digest,head,allowed,clean
import subprocess,sys,tarfile,io,json
from pathlib import Path
def make():
 rev=head(ROOT)
 if len(rev)!=40:raise RuntimeError('commit first')
 targets=['backend/','backtesting/','deployment/','gemini_workers/','market_data/','news/','research/','risk_engine/','strategies/','trading_engine/','frontend/dist/','knowledge/capabilities/']
 named=['reports/lab.json','reports/academy.json','reports/workforce_evaluation/team.json','requirements-linux.txt']
 def git(*args):return subprocess.check_output(['git',*args],cwd=ROOT)
 files=git('ls-tree','-r','--name-only',rev).decode().splitlines()
 selection=[n for n in files if n in named or (any(n.startswith(t) for t in targets) and (n.startswith(('deployment/','frontend/dist/','knowledge/capabilities/')) or n.endswith('.py')) and allowed(n))]
 if any(n.startswith('frontend/dist/') and n not in selection for n in files):raise ValueError('site asset omitted')
 if not set(named+['frontend/dist/index.html','frontend/dist/assets/tower.glb'])<=set(selection):raise ValueError('incomplete revision')
 dest=ROOT/'deployment_history'/('kitt-'+rev[:12]+'.tar.gz')
 dest.parent.mkdir(exist_ok=True)
 sums={}
 with tarfile.open(dest,'w:gz') as package:
  def add(name,b):
   t=tarfile.TarInfo(name);t.size=len(b);t.mode=0o644;package.addfile(t,io.BytesIO(b));sums[name]=digest(b)
  with tarfile.open(fileobj=io.BytesIO(git('archive','--format=tar',rev,*targets,*named))) as raw:
   for item in raw:
    if item.isfile():
     if item.name not in selection:continue
     data=raw.extractfile(item).read();clean(item.name,data);add(item.name,data)
  if set(sums)!=set(selection):raise ValueError('incomplete archive')
  add('VERSION',(rev+'\n').encode())
  add('release.json',json.dumps(dict(revision=rev,files=sums),sort_keys=True).encode())
 atomic(dest.with_suffix('.json'),dict(name=dest.name,revision=rev,sha256=digest(dest.read_bytes()),bytes=dest.stat().st_size,count=len(sums)))
 print(dest,rev,dest.stat().st_size)
if __name__=='__main__':make()
