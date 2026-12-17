"""Check the exact Linux tarball, including cold-start import and a real isolated synthetic tick."""
from pathlib import Path
import tempfile,sys,subprocess,os,tarfile,json,hashlib
from backend.store import ROOT,atomic
def verify_release(path):
 record=json.loads(path.with_suffix('.json').read_bytes())
 assert hashlib.sha256(path.read_bytes()).hexdigest()==record['sha256']
 with tempfile.TemporaryDirectory(dir=ROOT/'runtime') as t:
  stage=Path(t)/'app'
  with tarfile.open(path,'r:gz') as f:
   members=f.getmembers()
   assert len({m.name for m in members})==len(members)==record['count']
   for m in members:
    assert m.isfile() and not m.name.startswith(('runtime/','spec/','office_assets/','node_modules/','frontend/public/','research/external/','tests/'))
    assert not m.name.endswith(('.sqlite','.env','.pem','.blend','.key','.dpapi'))
   f.extractall(stage,filter='data')
  env={k:v for k,v in os.environ.items() if not k.startswith(('KITT_','APCA_','GEMINI_','GOOGLE_'))}
  env.update(KITT_STATE=str(Path(t)/'state'),PYTHONUTF8='1')
  def run(*args,check=True):
   r=subprocess.run([sys.executable,'-B',*args],cwd=stage,env=env,check=check,capture_output=True,timeout=45)
   return r
  run('-m','deployment.verify')
  run('-m','trading_engine.engine','--steps','2','--period','.01')
  run('-c',"import backend.api,research.worker,market_data.alpaca_feed,trading_engine.alpaca_paper; s=backend.api.state(); assert s['seq']==122 and s['initial']==10 and s['simulation'] and len(s['bars'])==90")
  (stage/'frontend/dist/index.html').write_bytes(b'changed test copy')
  assert run('-m','deployment.verify',check=False).returncode!=0
  record.update(cold_start='122 synthetic ticks',tamper_rejected=True,os='Windows staging of Linux content',runtime_glbs=len(list((stage/'frontend/dist/assets').glob('*.glb'))))
  assert record['runtime_glbs']==10
  print(record)
  atomic(ROOT/'evidence/release-check.json',record)
if __name__=='__main__':verify_release(max((ROOT/'deployment_history').glob('*.tar.gz'),key=lambda p:p.stat().st_mtime))
