from research.online import *
from trading_engine.engine import candle
import copy,pytest
def test_forward():
 s=start()
 for i in range(1,26):advance(s,i,candle(i)[3])
 p=s['previous']['p']
 assert p==.5 and s['n']==0 and s['previous']['target']==26
 other=copy.deepcopy(s)
 advance(s,26,105);advance(other,26,95)
 assert s['n']==other['n']==1 and s['loss']==other['loss']==.25 and s['w']!=other['w']
 with pytest.raises(ValueError):advance(s,26,104)
 advance(s,29,100)
 assert s['missed']==2 and s['n']==1 and not s['previous']
 for i in range(30,530):advance(s,i,candle(i)[3])
 assert len(s['window'])==256 and sum(x['n'] for x in summary(s)['calibration'])==s['n']
def test_catchup(tmp_path,monkeypatch):
 monkeypatch.setenv('KITT_STATE',str(tmp_path))
 c=connect('research');init(c);d=connect();init(d)
 with tx(d):
  for seq in range(1,601):
   d.execute('INSERT INTO bars VALUES(?,?,?,?,?,?,?,?)',(seq,seq,'KITT-SIM',*candle(seq)))
 assert learn(c,d)['scored']==487
 assert learn(c,d)['scored']==575
 assert learn(c,d) is None
 assert not rows(d,'SELECT * FROM orders')
 c.close();d.close()
