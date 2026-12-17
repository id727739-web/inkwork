"""Back up, restore beside the active project, then inspect the restored revision and databases."""
from backend.store import ROOT,atomic
from deployment.backup import backup,key,verify
import subprocess,sqlite3,zipfile,tempfile,hashlib
from pathlib import Path
from contextlib import closing
def run():
 snapshot=backup()
 directory=Path(verify(snapshot,key(),True))
 ref=subprocess.check_output(['git','rev-parse','HEAD'],cwd=ROOT,text=True).strip()
 report=dict(snapshot=snapshot.name,bytes=snapshot.stat().st_size,sha256=hashlib.sha256(snapshot.read_bytes()).hexdigest(),source_revision=ref,ledger={},verified=[])
 for f in directory.glob('*.sqlite'):
  with closing(sqlite3.connect(f.as_uri()+'?mode=ro',uri=True)) as c:
   check=c.execute('pragma integrity_check').fetchone()[0]
   assert check=='ok'
   report['ledger'][f.stem]=dict(integrity=check)
 assert 'desk' in report['ledger']
 for f in directory.glob('*.zip'):
  with zipfile.ZipFile(f) as z:
   assert z.testzip() is None
   report['verified'].append(f.name)
   if f.stem=='queue':report['queue_entries']=len(z.namelist())
 with tempfile.TemporaryDirectory(dir=directory) as tmp:
  subprocess.run(['git','clone','--quiet','--no-checkout',str(directory/'source.bundle'),tmp],check=True)
  subprocess.run(['git','fsck','--full','--no-progress'],cwd=tmp,check=True)
  for n in ('spec/conversation.json','office_assets/blender/BURJ_KHALIFA_MASTER.blend','office_assets/blender/CORE_LIBRARY.blend','office_assets/workforce/workforce.sqlite','frontend/dist/assets/tower.glb','frontend/dist/dubai/index.json','frontend/dist/dubai/atlas.png','frontend/dist/dubai/t0_0.bin','research/ecb.csv'):
   blob=subprocess.check_output(['git','show',ref+':'+n],cwd=tmp)
   assert blob==(ROOT/n).read_bytes(),n
   report['verified'].append(n)
   if n.endswith('sqlite'):
    with closing(sqlite3.connect(':memory:')) as c:
     c.deserialize(blob);report['employees']=c.execute('select count(*) from workers').fetchone()[0]
     assert report['employees']==2500
 atomic(ROOT/'evidence/recovery.json',report)
 print('Verified',ref,len(report['verified']),'sources and archives,',len(report['ledger']),'databases')
if __name__=='__main__':run()
