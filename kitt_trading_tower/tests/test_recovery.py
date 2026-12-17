from deployment.mirror import *
from deployment.backup import snapshot,encrypt,decrypt
from cryptography.exceptions import InvalidTag
from io import BytesIO
import pytest,sqlite3
def test_offline_chain(tmp_path):
 remote=tmp_path/'remote';local=tmp_path/'local';state=tmp_path/'state'
 for x in [remote,local]:(x/'backend').mkdir(parents=True)
 p=remote/'backend/first.py';p.write_text('v1')
 (remote/'.env').write_text('NO')
 (remote/'backend/credentials.json').write_text('NO')
 (local/'backend/first.py').write_text('local')
 a=queue(remote,state)
 assert a==queue(remote,state)
 p.write_text('v2');b=queue(remote,state);assert a!=b
 read=lambda kind,d:(state/'queue'/kind/d).read_bytes()
 with pytest.raises(ValueError):pull(b,lambda kind,d:read(kind,d) if kind=='manifests' else b'corrupt',local)
 out=pull(b,read,local)
 assert out['received_bytes']==4 and len(out['review'])==1
 assert (local/'backend/first.py').read_text()=='local'
 assert pull(b,read,local)['received_bytes']==0
 assert (local/'server_mirror/objects'/digest(b'v1')).read_bytes()==b'v1'
 for unsafe in ['../backend/a.py','backend/../../file.json','/file','backend/cOn.py','backend/.env','backend/a.sqlite','backend/a.json:ads','backend/a\\notes.md']:assert not allowed(unsafe)
 with pytest.raises(ValueError):clean('backend/test.py',b'KITT_GEMINI_KEY=testing')
 for name in ['root','-V','a;id']:
  with pytest.raises(ValueError):ssh_args(dict(ssh_user=name,ssh_alias='alias'))
def test_recovery(tmp_path):
 f=tmp_path/'desk.sqlite';c=sqlite3.connect(f)
 c.execute('PRAGMA journal_mode=WAL');c.execute('CREATE TABLE t(x)');c.execute('INSERT INTO t VALUES (14)');c.commit()
 folder=tmp_path/'out';folder.mkdir()
 cp=snapshot(tmp_path,folder)[0]
 with closing(sqlite3.connect(cp)) as check:assert check.execute('SELECT x FROM t').fetchone()[0]==14
 c.close();key=os.urandom(32);data=os.urandom(1200000);dst=BytesIO();encrypt(BytesIO(data),dst,key)
 blob=dst.getvalue();out=BytesIO();decrypt(BytesIO(blob),out,key)
 assert out.getvalue()==data
 for bad in [blob[:-20],blob+b'x',blob[:45]+bytes([blob[45]^1])+blob[46:]]:
  with pytest.raises((ValueError,InvalidTag)):decrypt(BytesIO(bad),BytesIO(),key)
