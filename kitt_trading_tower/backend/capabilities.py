"""Closed capability dispatcher. The caller supplies authority outside the untrusted payload."""
from __future__ import annotations
import json,math,random,re,time
from typing import Literal
from pydantic import BaseModel,ConfigDict,Field,model_validator,PositiveFloat
from backend.store import ROOT,tx,log,uid,remember,retrieve,encode,put,rows
from backtesting.lab import mean,sd,pct,corr,regime,drawdown,sharpe,simulate,series,walk,stress,calibration,local_model
REGISTRY={int(k):v for k,v in json.loads((ROOT/'knowledge/capabilities/registry.json').read_text()).items()}
if set(REGISTRY)!=set(range(1,101)):raise RuntimeError('invalid capability registry')
class Strict(BaseModel):
 model_config=ConfigDict(extra='forbid',strict=True,allow_inf_nan=False)
class Bar(Strict):
 ts:float=Field(ge=0)
 o:PositiveFloat
 h:PositiveFloat
 l:PositiveFloat
 c:PositiveFloat
 volume:float=Field(ge=0)
 @model_validator(mode='after')
 def good(self):
  if not self.l<=min(self.o,self.c)<=max(self.o,self.c)<=self.h:raise ValueError('invalid OHLC')
  return self
class Article(Strict):
 title:str=Field(min_length=1,max_length=300)
 source:str=Field(min_length=1,max_length=80)
 url:str=Field(pattern=r'^https://',max_length=512)
 published:float=Field(ge=0)
 retrieved:float=Field(ge=0)
 @model_validator(mode='after')
 def chronology(self):
  if self.retrieved<self.published:raise ValueError('future news')
  return self
class Request(Strict):
 asset:str=Field(pattern=r'^[A-Z0-9./-]{1,16}$')
 bars:list[Bar]=Field(default_factory=list,max_length=4096)
 benchmark:list[PositiveFloat]=Field(default_factory=list,max_length=4096)
 bid:PositiveFloat|None=None
 ask:PositiveFloat|None=None
 now:float=Field(ge=0)
 articles:list[Article]=Field(default_factory=list,max_length=32)
 probabilities:list[float]=Field(default_factory=list,max_length=4096)
 outcomes:list[int]=Field(default_factory=list,max_length=4096)
 equity:list[PositiveFloat]=Field(default_factory=list,max_length=4096)
 cash:float=Field(default=0,ge=0)
 quantity:float=Field(default=0,ge=0)
 basis:float=Field(default=0,ge=0)
 size:PositiveFloat|None=None
 limit:PositiveFloat|None=None
 trades:list[float]=Field(default_factory=list,max_length=4096)
 weights:list[float]=Field(default_factory=list,max_length=128)
 memo:str=Field(default='',max_length=800)
 order_id:str=Field(default='',max_length=64)
 @model_validator(mode='after')
 def check(self):
  if any(a.ts>=b.ts for a,b in zip(self.bars,self.bars[1:])) or any(b.ts>self.now for b in self.bars):raise ValueError('bar sequence')
  if any(a.retrieved>self.now for a in self.articles):raise ValueError('release unavailable')
  if (self.bid is None)!=(self.ask is None) or self.bid and self.ask<self.bid:raise ValueError('crossed quote')
  if any(not 0<=w<=1 for w in self.weights+self.probabilities) or sum(self.weights)>1.000001:raise ValueError('invalid proportions')
  if len(self.probabilities)!=len(self.outcomes) or any(y not in [0,1] for y in self.outcomes):raise ValueError('outcomes')
  return self
class Result(Strict):
 id:int=Field(ge=1,le=100)
 trace:str
 name:str
 result:dict
def ema(x,n):
 e=x[0];out=[]
 for y in x:e+=(y-e)*2/(n+1);out.append(e)
 return out
def rsi(x):
 delta=[b-a for a,b in zip(x[-15:],x[-14:])]
 up=sum(max(0,d) for d in delta);down=sum(max(0,-d) for d in delta)
 return 100*up/(up+down) if up+down else 50.
def require(condition,reason='missing observations'):
 if not condition:raise ValueError(reason)
def market(n,r):
 bars=r.bars;require(bars)
 x=[b.c for b in bars];p=x[-1];v=[b.volume for b in bars];vol=sum(v)
 if n==1:return dict(asset=r.asset,close=p,asof=bars[-1].ts)
 if n==2:return dict(bars=[b.model_dump() for b in bars])
 if n==3:return dict(volume=v[-1],mean20=mean(v[-20:]),relative=v[-1]/mean(v[-20:]) if sum(v[-20:]) else None)
 if n==4:
  require(r.bid);return dict(spread=r.ask-r.bid,bps=20000*(r.ask-r.bid)/(r.ask+r.bid))
 if n==69:return dict(age=r.now-bars[-1].ts,stale=r.now-bars[-1].ts>5)
 require(len(x)>=21)
 a=mean(x[-20:]);s=sd(x[-20:]);lo=min(b.l for b in bars[-21:-1]);hi=max(b.h for b in bars[-21:-1])
 sigma=sd(pct(x[-21:]));m=p/x[-11]-1
 if n in [5,64]:return dict(per_bar_sigma=sigma,shock=sigma>.012)
 if n==6:return dict(low=lo,top=lo+s*.25)
 if n==7:return dict(high=hi,bottom=hi-s*.25)
 if n==8:return dict(gap=bars[-1].o/x[-2]-1)
 if n==9:return dict(mean_dollar_volume=mean([b.volume*b.c for b in bars[-20:]]),zero_volume=sum(q==0 for q in v[-20:]))
 if n==10:return dict(regime=regime(x))
 if n==11:return dict(sma20=a)
 if n==12:return dict(ema20=ema(x,20)[-1])
 if n==13:return dict(simple_rsi14=rsi(x))
 if n==14:
  require(len(x)>=35)
  dif=[i-j for i,j in zip(ema(x,12),ema(x,26))]
  return dict(macd=dif[-1],signal=ema(dif,9)[-1])
 if n==15:return dict(lower=a-2*s,middle=a,upper=a+2*s)
 if n==16:return dict(atr14=mean([max(b.h,o)-min(b.l,o) for b,o in zip(bars[-14:],x[-15:-1])]))
 if n==17:
  require(vol>0,'no volume');return dict(vwap=sum((b.c+b.h+b.l)*b.volume for b in bars)/(3*vol))
 if n==18:return dict(momentum10=m)
 if n in (19,27,56,66,85):
  y=r.benchmark;require(len(y)==len(x),'unaligned comparison')
  if n==19:return dict(relative10=(p/x[-11])/(y[-1]/y[-11])-1)
  if n==27:return dict(rank=1+int(y[-1]/y[-11]-1>m),momentum=m)
  if n==85:return dict(excess=(p/x[0]-y[-1]/y[0]))
  rho=corr(pct(x),pct(y))
  if n==66:return dict(return_correlation=rho,joint_weight=sum(r.weights[:2]),concentrated=rho is not None and rho>.7 and sum(r.weights[:2])>.5)
  return dict(correlation=corr(r.trades,pct(y)) if len(r.trades)==len(y)-1 else rho)
 if n==20:return dict(divergence=(p-x[-6])*(rsi(x)-rsi(x[:-5]))<0)
 if n==21:return dict(cross=int(mean(x[-5:])>a)-int(mean(x[-6:-1])>mean(x[-21:-1])))
 if n==22:
  require(len(x)>=200);return dict(slices=sum(p>mean(x[-i:]) for i in [50,150,200]))
 if n==23:
  require(len(x)>=200);return dict(uptrend=p>mean(x[-200:]))
 if n==24:return dict(momentum5=p/x[-6]-1)
 if n==25:return dict(confirmed=p>x[-6] and p>x[-21])
 if n==26:return dict(pullback=a>mean(x[-21:-1]) and p<mean(x[-5:]) and p>a)
 if n==28:return dict(normalized=m/sigma if sigma>0 else None)
 if n==29:return dict(exhaustion=m>0 and p<x[-2] and rsi(x[:-1])>70)
 if n==30:return dict(reversal=p>a and x[-2]<=mean(x[-21:-1]) and rsi(x)>50)
 if n==31:return dict(z=(p-a)/s if s else 0.,below=p<a-s)
 if n==32:return dict(recovery=rsi(x[:-1])<30<=rsi(x))
 if n==33:return dict(overbought=rsi(x)>70)
 if n==34:
  # Caller passes a session from its first completed 5-minute bar.
  require(all(b.ts-a.ts==300 for a,b in zip(bars,bars[1:])),'M5 session required')
  return dict(breakout=p>max(b.h for b in bars[:6]),range_low=min(b.l for b in bars[:6]))
 if n==35:return dict(range_bound=(hi-lo)/a<.04)
 if n==36:return dict(rebound=bars[-1].l<=lo and p>lo)
 if n==37:return dict(breakout=p>hi)
 if n==38:return dict(false_break=bars[-1].h>hi>=p)
 if n==39:return dict(compression=sd(pct(x[-6:]))<.6*sigma)
 if n==40:return dict(expansion=sd(pct(x[-6:]))>1.5*sigma)
 raise ValueError(n)
def news(n,r):
 items=r.articles
 def score(t):
  words=set(re.findall(r'[a-z]+',t.lower()))
  return len(words&{'beat','gains','growth','rises','record','surge'})-len(words&{'falls','cut','miss','drops','loss','crash'})
 scores=[score(a.title) for a in items]
 if n==41:return dict(items=[x.model_dump() for x in items])
 if n==42:return dict(unique=list({re.sub(r'\W','',a.title.lower()):a.model_dump() for a in items}.values()))
 if n==43:return dict(candidates=sorted(set(re.findall(r'\b[A-Z]{2,5}\b',' '.join(a.title for a in items)))))
 if n==44:return dict(lexical=scores)
 if n==45:
  from urllib.parse import urlparse
  return dict(source_class=['official domain' if urlparse(a.url).hostname in ('www.ecb.europa.eu','www.federalreserve.gov','www.sec.gov') else 'unverified' for a in items])
 if n in (46,47,48):
  pattern={46:r'calendar|inflation|jobs|payroll|gdp|cpi|fomc',47:r'earnings|quarter|eps',48:r'interest rate|rate cut|basis points|rate hike'}[n]
  return dict(matches=[a.url for a in items if re.search(pattern,a.title,re.I)])
 if n==49:return dict(conflicting_tone=bool(scores and min(scores)<0<max(scores)))
 return dict(relevant=sum(r.asset in a.title.upper() for a in items),uncertain=sum(s==0 for s in scores),method='headline heuristic')
def quantitative(n,r):
 p=[b.c for b in r.bars]
 if n in (58,97):return calibration(r.probabilities,r.outcomes)
 require(len(p)>=60)
 if n==51:return simulate(p,series(p))
 if n==52:return dict(folds=walk(p))
 if n==53:return dict(net={str(k):simulate(p,series(p,'trend',k))['net'] for k in (10,20,40)})
 if n==54:return stress(pct(p),100)
 if n==55:
  groups={}
  for i in range(21,len(p)):groups.setdefault(regime(p[i-21:i]),[]).append(p[i]/p[i-1]-1)
  return {k:{'mean':mean(v),'n':len(v)} for k,v in groups.items()}
 if n==57:return local_model(p)['permutation_brier_delta']
 if n==59:return simulate(p,series(p,'ensemble'))
 model=local_model(p);return dict(logistic=model['evaluation'],baseline=model['naive'])
def operation(n,r,c,key):
 if n<=40 or n in (56,64,66,69,85):return market(n,r)
 if n<=50:return news(n,r)
 if n<=60 or n==97:return quantitative(n,r)
 x=r.equity;t=r.trades
 if n==61:
  require(r.bars);v=r.quantity*r.bars[-1].c
  return dict(position_usd=v,weight=v/(v+r.cash) if v+r.cash else 0.)
 if n==62:require(x);return dict(max_drawdown=drawdown(x))
 if n==63:require(x);return dict(session_loss=max(0.,1-x[-1]/x[0]))
 if n==65:require(r.weights);return dict(hhi=sum(w*w for w in r.weights),largest=max(r.weights))
 if n in (67,68):
  require(r.size and r.bid)
  return dict(estimated_usd=r.size*(.0003 if n==67 else .0005+(r.ask-r.bid)/(r.ask+r.bid)))
 if n==70:
  put(c,'mode','stopped');return dict(mode='stopped')
 if n in (71,72,73,74,75,76,77,80):
  if n in [71,72,74,75,76]:require(r.size,'size required')
  if n in [75,76]:require(r.limit,'trigger required')
  if n==77:require(r.order_id,'client id required')
  obj=dict(action=REGISTRY[n],asset=r.asset,usd=r.size,trigger=r.limit,client=r.order_id,stage='abstain' if n==80 else 'research proposal',executable=False)
  c.execute('INSERT INTO runs VALUES(?,?,?,?)',(key,time.time(),'proposal',encode(obj)))
  return obj
 if n==78:
  from backend.store import get
  return dict(simulation=get(c,'account'))
 if n==79:
  require(r.order_id);return dict(orders=rows(c,'SELECT * FROM orders WHERE client=?',(r.order_id,)))
 if n==81:return dict(realized=sum(t))
 if n==82:require(r.bars);return dict(unrealized=(r.bars[-1].c-r.basis)*r.quantity)
 if n==83:require(x);return dict(total=x[-1]/x[0]-1)
 if n==84:require(len(x)>2);return dict(sharpe=sharpe(pct(x)))
 if n==86:return dict(weights=r.weights,cash_weight=max(0.,1-sum(r.weights)))
 if n==87:return dict(cash_only=r.cash)
 if n in (88,89,90):
  sub=t if n==88 else [v for v in t if (v<0 if n==89 else v>0)]
  return dict(n=len(sub),mean=mean(sub) if sub else None,worst=min(sub) if sub else None,sd=sd(sub))
 if n==91:return dict(verified=retrieve(c,r.memo))
 if n in (92,93,94,98,100):
  require(r.memo.strip())
  return dict(record=remember(c,'capability-'+str(n),'1',r.memo,dict(asset=r.asset,capabilities=[n],trace=key,kind=REGISTRY[n],verification='pending')),stage='pending')
 if n==95:return dict(anomalies=rows(c,"SELECT * FROM audit WHERE kind IN ('error','expired','rejected') ORDER BY id DESC LIMIT 20"))
 if n==96:return dict(fills=rows(c,"SELECT status,COUNT(*) n,SUM(pnl) pnl,SUM(cost) fees FROM orders GROUP BY status"))
 if n==99:return dict(records=rows(c,"SELECT * FROM knowledge WHERE status='verified' ORDER BY ts DESC LIMIT 100"))
 raise ValueError('unregistered')
def invoke(c,n,payload,grants:frozenset[int]):
 """Trusted worker boundary. No HTTP access and no grants supplied by model text."""
 key=uid()
 try:
  if type(n)!=int or n not in REGISTRY or n not in grants:raise PermissionError('denied')
  r=Request.model_validate(payload)
  with tx(c):
   result=Result(id=n,name=REGISTRY[n],trace=key,result=operation(n,r,c,key))
   encode(result.model_dump())
   log(c,key,'Capability','completed',capability=n,asset=r.asset)
  return result
 except Exception as e:
  log(c,key,'Capability','denied',capability=n if type(n)==int and -1000<n<1000 else None,reason=type(e).__name__)
  raise

