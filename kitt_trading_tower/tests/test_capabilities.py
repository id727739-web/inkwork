from backend.capabilities import *
from backend.store import connect,init,get
import pytest
def scenario():
 bars=[]
 for i in range(260):
  x=100+math.sin(i/9)+.01*i
  bars.append(dict(ts=i*300,o=x,h=x+.3,l=x-.3,c=x+.2,volume=200+i))
 return dict(asset='KITT-SIM',now=259*300+1,bars=bars,benchmark=[100+i**.5 for i in range(260)],bid=102.,ask=102.05,articles=[dict(title=s,url='https://www.ecb.europa.eu/example',source='fixture',published=1.,retrieved=2.) for s in ['QQQ gains earnings','QQQ drops interest rate CPI','QQQ gains earnings']],cash=8.,quantity=.01,basis=99.,size=2.,limit=99.,weights=[.2,.3],equity=[10.,11.,9.,10.],trades=[1.,-.5,.2],probabilities=[.8,.4],outcomes=[1,0],memo='analysis',order_id='fixture')
keys="""close bars volume bps per_bar_sigma low high gap mean_dollar_volume regime
sma20 ema20 simple_rsi14 macd lower atr14 vwap momentum10 relative10 divergence
cross slices uptrend momentum5 confirmed pullback rank normalized exhaustion reversal
z recovery overbought breakout range_bound rebound breakout false_break compression expansion
items unique candidates lexical source_class matches matches matches conflicting_tone uncertain
net folds net p95_drawdown rising correlation 1d brier net logistic
weight max_drawdown session_loss per_bar_sigma hhi concentrated estimated_usd estimated_usd stale mode
executable executable executable executable executable executable executable simulation orders executable
realized unrealized total sharpe excess cash_weight cash_only mean worst worst
verified record record record anomalies fills accuracy record records record""".split()
@pytest.fixture
def db(tmp_path,monkeypatch):
 monkeypatch.setenv('KITT_STATE',str(tmp_path))
 c=connect();init(c);yield c;c.close()
@pytest.mark.parametrize('n',range(1,101))
def test_each(n,db):
 payload=scenario();auth=frozenset({n})
 data=invoke(db,n,payload,auth)
 assert data.id==n and data.result
 if n==55:assert sum(r['n'] for r in data.result.values())==239
 else:assert keys[n-1] in data.result
 if 'executable' in data.result:assert data.result['executable'] is False
 if n==70:assert get(db,'mode')=='stopped'
 with pytest.raises(PermissionError):invoke(db,n,payload,frozenset())
 with pytest.raises(ValueError):invoke(db,n,{**payload,'api_key':'deny'},auth)
 assert [r[0] for r in db.execute('SELECT kind FROM audit ORDER BY id')]==['completed','denied','denied']
def test_registry(db):
 assert len(REGISTRY)==100 and len(set(REGISTRY.values()))==100
 for n in (False,True,'1',101,0,-1,1.0,{}):
  with pytest.raises(PermissionError):invoke(db,n,{},frozenset(REGISTRY))
def test_controls(db):
 x=scenario();f=lambda n:invoke(db,n,x,frozenset(REGISTRY)).result
 assert f(58)['brier']==pytest.approx(.1)
 assert f(62)['max_drawdown']==pytest.approx(2/11)
 assert f(81)['realized']==pytest.approx(.7)
 assert f(4)['spread']==pytest.approx(.05)
 assert len(f(42)['unique'])==2
 assert f(49)['conflicting_tone']
 assert f(91)=={'verified':[]}
 remember(db,'manual','1','analysis example',{},'verified')
 assert len(f(91)['verified'])==1
 x['bars'][-1]['ts']+=10
 with pytest.raises(ValueError):f(1)

