from backend.store import *
import struct,hashlib,hmac
from backend import launch
def test_runtime_assets():
 names=[]
 for i in range(9):
  f=ROOT/f'frontend/dist/assets/entity{i}.glb'
  data=f.read_bytes();magic,version,size,chunk=struct.unpack_from('<4sIII',data)
  assert magic==b'glTF' and version==2 and size==len(data)<400000
  meta=json.loads(data[20:20+chunk])
  nodes=meta['nodes'];assert len(nodes)==4
  assert {x['extras']['piece'] for x in nodes}=={'Left','Right','Crown','Chassis'}
  room=json.loads((ROOT/('frontend/dist/directory/B1-'+chr(70+i)+'.json')).read_bytes())
  assert {x['extras']['provider'] for x in nodes}=={room['provider']}
  names.append(room['provider'])
  qa=json.loads((ROOT/f'evidence/entity{i}-runtime.json').read_bytes())
  assert qa['input']['numErrors']==qa['runtime']['numErrors']==0
 assert len(set(names))==9
def test_signed_readiness(monkeypatch,tmp_path):
 monkeypatch.setenv('KITT_STATE',str(tmp_path))
 secret=os.urandom(32)
 (tmp_path/'instance').write_bytes(secret)
 class Reply:
  status=200
  wrong=False
  def request(self,verb,path):
   assert verb=='GET';self.challenge=path.split('=')[1]
  def getresponse(self):return self
  def read(self,sz):return encode(dict(proof=hmac.digest(b'other' if self.wrong else secret,self.challenge.encode(),'sha256').hex())).encode()
  def close(self):pass
 answer=Reply()
 monkeypatch.setattr(launch.http.client,'HTTPConnection',lambda *a,**kw:answer)
 assert launch.ready()
 answer.wrong=True
 assert not launch.ready()
def test_all_room_packages_equal():
 assert len(list((ROOT/'frontend/dist/directory').glob('*.json')))==189
 for f in (ROOT/'frontend/public/directory').glob('*.json'):
  assert f.read_bytes()==(ROOT/'frontend/dist/directory'/f.name).read_bytes()
def test_safe_duplicate_gateway(tmp_path,monkeypatch):
 from trading_engine.alpaca_paper import reconcile
 from tests.test_gateway import Broker
 from types import SimpleNamespace
 monkeypatch.setenv('KITT_STATE',str(tmp_path))
 c=connect('paper');init(c)
 put(c,'account',dict(cash=10,qty=0,basis=0,peak=10,opening=10,realized=0))
 c.execute("INSERT INTO orders VALUES('partial',1,'SPY','buy',.02,101,0,'reserved','test',0)")
 broker=Broker()
 reply=SimpleNamespace(client_order_id='partial',symbol='SPY',side='buy',status='partially_filled',filled_qty=.01,filled_avg_price=100.)
 broker.get_order_by_client_id=lambda key:reply
 assert reconcile(c,broker)=='partially_filled'
 assert get(c,'partial')['filled']==.01 and get(c,'account')['qty']==0
 reply.status='canceled'
 assert reconcile(c,broker)=='canceled'
 assert get(c,'account')['cash']==9 and get(c,'account')['qty']==.01
 assert reconcile(c,broker) is None and get(c,'account')['qty']==.01
 c.close()
