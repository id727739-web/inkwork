import pytest,time
from backend.store import *
from trading_engine.engine import *
@pytest.fixture
def db(tmp_path,monkeypatch):
 monkeypatch.setenv('KITT_STATE',str(tmp_path))
 c=connect();init(c);yield c;c.close()
def test_roundtrip(db):
 e=Engine(db)
 for n in range(1,501):e.tick(n)
 orders=rows(db,'SELECT * FROM orders')
 assert len(orders)>4
 a=Account(**get(db,'account'));assert a.qty>=0 and a.cash>=0
 assert sum(o['pnl'] for o in orders)==pytest.approx(a.realized)
 assert get(db,'initial')==15
 assert a.cash+a.qty*a.basis==pytest.approx(15+a.realized)
 assert all(len(events(db,o['client']))>=5 for o in orders)
 control(db,'stop')
 with pytest.raises(ValueError):control(db,'resume')
 c=connect();e=Engine(c)
 for n in range(501,640):e.tick(n)
 assert len(orders)==len(rows(c,'SELECT * FROM orders')) and get(c,'mode')=='stopped'
 control(c,'reset-stop');assert get(c,'mode')=='paused';control(c,'resume');c.close()
def test_guard():
 def run(a=Account(),q=Quote(1,1,1),side='buy',qty=2,now=1,mode='running',recent=0):
  return check(a,q,side,qty,now,mode,recent).allowed
 assert run()
 for opts in [dict(qty=5),dict(qty=20),dict(qty=-2),dict(qty=float('nan')),dict(q=Quote(1,2,1)),dict(now=8),dict(now=0),dict(side='sell'),dict(mode='stopped'),dict(recent=6),dict(a=Account(10.,peak=12,opening=10)),dict(a=Account(10.,peak=10,opening=11))]:
  assert not run(**opts),opts
def test_rollback_and_duplicate(db):
 e=Engine(db)
 def order():
  with tx(db):settle(db,'only',Account(),Quote(1,1,1),'buy',2,1)
 order()
 with pytest.raises(ValueError):order()
 assert len(rows(db,'SELECT * FROM orders'))==1
 with pytest.raises(Exception):
  with tx(db):
   put(db,'mode','stopped')
   raise IOError('power loss')
 assert get(db,'mode')=='running'
def test_upgrade_15_and_start(tmp_path,monkeypatch):
 monkeypatch.setenv('KITT_STATE',str(tmp_path))
 c=connect();init(c)
 with tx(c):
  put(c,'account',asdict(Account(10.,peak=10.,opening=10.)));put(c,'initial',10.);put(c,'mode','paused');put(c,'seq',1)
 Engine(c)
 a=Account(**get(c,'account'))
 assert get(c,'initial')==15 and a.cash==pytest.approx(15) and a.peak==pytest.approx(15) and a.opening==pytest.approx(15)
 assert get(c,'capital_allocation_v2') is True
 Engine(c);assert Account(**get(c,'account')).cash==pytest.approx(15)
 control(c,'start');assert get(c,'mode')=='running'
 control(c,'stop')
 with pytest.raises(ValueError):control(c,'start')

