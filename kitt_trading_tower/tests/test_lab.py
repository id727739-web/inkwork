from backtesting.lab import *
from strategies.contest import *
import pytest
def test_delay():
 assert simulate([1,100,100],[1,1,1],Friction(0,0,0))['net']==0
 assert simulate([1,1,2],[1,1,1],Friction(0,0,0))['net']==10
 assert simulate([1,1,2],[1,1,1],Friction(0,0,0,1,1,.5))['net']==5
 with pytest.raises(ValueError):Friction(lag=0)
def test_temporal():
 p=[1+math.sin(i/15)/8 for i in range(300)]
 assert series(p,'regime')[:199]==series(p[:199],'regime')
 assert walk(p)[0]==walk(p[:210]+[7]*90)[0]
 assert local_model(p)['weights']==local_model(p[:275]+[8]*25)['weights']
 assert stress(pct(p),50)==stress(pct(p),50)
def test_contest():
 assert grok(range(1,201)).target==1
 assert grok([2]*199).target is None
 t=dt.datetime(2025,2,5,0,30,tzinfo=dt.timezone.utc)
 bars=[Bar(t-dt.timedelta(minutes=5*i),100,101,99,99.1) for i in range(600,0,-1)]
 assert claude(t,bars,[]).target==.25
 assert claude(t,bars,[-1]*140).target is None
 assert gemini(bars).stop==pytest.approx(94.1)
 assert gemini(bars,held=2).target==0
 assert gemini(bars,gold=True).target is None
 opening=t.replace(hour=14)
 session=[Bar(opening+dt.timedelta(minutes=5*i),99,101,99,100.8) for i in range(6)]
 session.append(Bar(opening+dt.timedelta(minutes=30),101,103,101,102))
 assert chatgpt(opening+dt.timedelta(minutes=35),session,[.01]*20).stop==99
 assert chatgpt(opening+dt.timedelta(minutes=35),session[1:],[.01]*20).target is None

