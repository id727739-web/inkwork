from gemini_workers.advisor import *
from backend.store import connect,init
import pytest
class Stub:
 model='gemini-3.1-flash-lite'
 def predict(self,prompt):return json.dumps(dict(asset='TEST',probability_up=.7,uncertainty=.4,evidence=['fixture'],invalidation='delay',warning='test',capabilities=[11],horizon_seconds=60)),2000,300,30
@pytest.fixture
def db(tmp_path,monkeypatch):
 monkeypatch.setenv('KITT_STATE',str(tmp_path))
 monkeypatch.setattr(time,'time',lambda:1797264000.)
 c=connect('research');init(c);yield c;c.close()
def test_cost(db):
 assert cost(Stub.model,2000,300)==950
 assert cost(Stub.model,2000,300,30)==995
 assert analyze(db,Stub(),'TEST',1,{}).asset=='TEST'
 assert spent(db)==995
 with pytest.raises(ValueError):analyze(db,Stub(),'TEST',1,{})
 evaluate(db,'TEST',2,time.time());assert comparison(db)=={}
 db.execute('UPDATE forecasts SET due=?',(time.time()-1,))
 evaluate(db,'TEST',2,time.time())
 assert comparison(db)[Stub.model]['accuracy']==1
def test_limits(db):
 now=1797264000
 for key in ['total','daily','monthly']:
  with pytest.raises(PermissionError):reserve(db,key,Stub.model,now,Policy(**{key:3000}))
 with pytest.raises(ValueError):reserve(db,'x','gemini-unknown',now)
 with pytest.raises(ValueError):Policy(total=10000000)
 reserve(db,'test',Stub.model,now)
 with pytest.raises(PermissionError):reserve(db,'again',Stub.model,now+1)
 assert spent(db)==3200
def test_timeout(db):
 s=Stub()
 def bad(p):raise TimeoutError()
 s.predict=bad
 with pytest.raises(TimeoutError):analyze(db,s,'TEST',1,{})
 assert spent(db)==3200
 assert db.execute('SELECT status FROM charges').fetchone()[0]=='uncertain'

