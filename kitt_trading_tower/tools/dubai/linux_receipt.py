"""Receive an explicitly named local package on Linux and exercise its standalone simulation."""
from pathlib import Path
import tempfile,hashlib,tarfile,sys,json,subprocess,os,sqlite3
from contextlib import closing
def run(archive):
 info=json.loads(archive.with_suffix('.json').read_bytes())
 assert hashlib.sha256(archive.read_bytes()).hexdigest()==info['sha256']
 with tempfile.TemporaryDirectory() as t:
  stage=Path(t)/'app'
  with tarfile.open(archive) as f:
   assert all(m.isfile() for m in f.getmembers())
   f.extractall(stage,filter='data')
  env={'KITT_STATE':str(Path(t)/'state'),'PATH':os.environ['PATH'],'PYTHONDONTWRITEBYTECODE':'1'}
  def execute(*args):return subprocess.check_output([sys.executable,'-m',*args],cwd=stage,env=env,text=True,timeout=40).strip()
  msg=execute('deployment.verify')
  execute('trading_engine.engine','--steps','10','--period','.01')
  with closing(sqlite3.connect((Path(t)/'state/desk.sqlite').as_uri()+'?mode=ro',uri=True)) as c:
   assert (check:=c.execute('pragma integrity_check').fetchone()[0])=='ok'
   seq=c.execute('select max(seq) from bars').fetchone()[0];assert seq==130
  print(json.dumps(dict(host='Local Linux WSL2',sha256=info['sha256'],verify=msg,seq=seq,integrity=check)))
if __name__=='__main__':run(Path(sys.argv[1]))
