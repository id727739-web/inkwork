"""Causal, long-only signal laboratory. Reference-observation scenarios only."""
from dataclasses import dataclass,asdict
import math,random,statistics as st
def pct(x):return [b/a-1 for a,b in zip(x,x[1:])]
def sd(x):return st.pstdev(x) if len(x)>1 else 0.
def mean(x):return st.fmean(x) if len(x) else 0.
def drawdown(values):
 peak=values[0];worst=0.
 for v in values:
  peak=max(peak,v)
  if peak>0:worst=max(worst,1-v/peak)
 return worst
def sharpe(r,days=252):return math.sqrt(days)*mean(r)/sd(r) if sd(r)>1e-12 else 0.
def corr(a,b):
 if len(a)!=len(b) or len(a)<2:raise ValueError('aligned observations required')
 if sd(a)*sd(b)<1e-14:return None
 return st.correlation(a,b)
def calibration(probs,labels):
 if not probs or len(probs)!=len(labels) or not all(0<=p<=1 for p in probs) or not all(y in (0,1) for y in labels):raise ValueError('aligned probabilities required')
 bins=[]
 for i in range(10):
  pairs=[(p,y) for p,y in zip(probs,labels) if min(int(p*10),9)==i]
  if pairs:bins.append({'n':len(pairs),'mean':mean([p for p,y in pairs]),'observed':mean([y for p,y in pairs])})
 return dict(n=len(probs),accuracy=mean([float((p>=.5)==y) for p,y in zip(probs,labels)]),brier=mean([(p-y)**2 for p,y in zip(probs,labels)]),bins=bins)
def stress(returns,trials=250,seed=773):
 if not 1<=trials<=1000 or not returns:raise ValueError('invalid bootstrap')
 # Circular blocks retain some serial dependence.
 rng=random.Random(seed);d=[];terminal=[]
 for _ in range(trials):
  v=[1.]
  while len(v)<=len(returns):
   j=rng.randrange(len(returns))
   for k in range(min(5,len(returns)+1-len(v))):v.append(v[-1]*(1+returns[(j+k)%len(returns)]))
  d.append(drawdown(v));terminal.append(v[-1]-1)
 return {'trials':trials,'p95_drawdown':sorted(d)[int(.95*(trials-1))],'p05_return':sorted(terminal)[int(.05*(trials-1))]}
@dataclass(frozen=True)
class Friction:
 half_spread_bp:float=2
 fee_bp:float=2
 slip_bp:float=3
 lag:int=1
 min_usd:float=1.
 fill_fraction:float=1.
 def __post_init__(self):
  if not (1<=self.lag<=20 and 0<self.fill_fraction<=1 and self.min_usd>=0 and all(0<=v<=500 for v in (self.half_spread_bp,self.fee_bp,self.slip_bp))):raise ValueError('friction')
def simulate(prices,signals,friction=Friction(),capital=10.):
 if len(prices)!=len(signals) or len(prices)<2 or not all(math.isfinite(p) and p>0 for p in prices) or not all(0<=s<=1 for s in signals) or capital<=0:raise ValueError('invalid history')
 cash=capital;qty=cost=turnover=basis=0.;curve=[cash];closed=[];fills=0
 rate=(friction.half_spread_bp+friction.slip_bp+friction.fee_bp)/10000
 for i,p in enumerate(prices):
  if i>=friction.lag:
   target=signals[i-friction.lag]*(cash+qty*p)
   change=(target-qty*p)*friction.fill_fraction
   change=min(cash/(1+rate),max(-qty*p,change))
   if abs(change)>=friction.min_usd and abs(change)>1e-9:
    charge=abs(change)*rate
    if change>0:basis=(basis*qty+change+charge)/(qty+change/p)
    else:closed.append((p*(1-rate)/basis)-1.)
    qty=max(0.,qty+change/p);cash-=change+charge;cost+=charge;turnover+=abs(change);fills+=1
    if cash< -1e-8:raise ArithmeticError('borrowed cash')
  curve.append(cash+qty*p)
 r=pct(curve)
 gain=sum(x for x in closed if x>0);loss=-sum(x for x in closed if x<0)
 return dict(net=curve[-1]-capital,total_return=curve[-1]/capital-1,drawdown=drawdown(curve),sharpe=sharpe(r),profit_factor=gain/loss if loss else None,win_rate=mean([x>0 for x in closed]) if closed else None,average_trade=mean(closed) if closed else None,turnover=turnover/capital,costs=cost,fills=fills,exits=len(closed),exposure_end=qty*prices[-1]/curve[-1],returns=r)
def regime(x):
 r=pct(x[-21:])
 move=x[-1]/x[-min(len(x),21)]-1
 return 'shock' if sd(r)>.012 else 'rising' if move>.02 else 'falling' if move<-.02 else 'sideways'
def signal(x,kind='trend',window=20):
 if len(x)<window:return 0.
 p=x[-1];m=mean(x[-window:])
 if kind=='trend':return float(p>m)
 if kind=='cross':return float(mean(x[-5:])>m)
 if kind=='breakout':return float(p>max(x[-window:-1]))
 if kind=='momentum':return float(p>x[-window])
 if kind=='reversion':return float(p<m-sd(x[-window:]))
 if kind=='regime':return signal(x,'reversion' if regime(x)=='sideways' else 'trend',window)
 if kind=='vol':return float(p>m and sd(pct(x[-window:]))<.01)
 if kind=='slices':return sum(p>mean(x[-n:]) for n in (50,150,200))/3 if len(x)>=200 else 0.
 if kind=='ensemble':return mean([signal(x,k,window) for k in ('trend','cross','momentum','reversion')])
 if kind=='hold':return 1.
 if kind=='cash':return 0.
 raise ValueError(kind)
def series(p,kind='trend',window=20):
 return [signal(p[max(0,i-219):i+1],kind,window) for i in range(len(p))]
def walk(p,folds=4):
 if len(p)<60:raise ValueError('too few observations')
 # Expanding training window. Choose using past data alone, restart flat at each boundary.
 choices={n:series(p,'trend',n) for n in [10,20,40]}
 results=[]
 for k in range(folds):
  split=len(p)*(folds+k)//(2*folds);end=len(p)*(folds+k+1)//(2*folds)
  scores={n:simulate(p[:split],s[:split])['sharpe'] for n,s in choices.items()}
  best=max(scores,key=scores.get);result=simulate(p[split:end],choices[best][split:end])
  results.append(dict(train_end=split-1,test_start=split,test_end=end-1,window=best,net=result['net'],drawdown=result['drawdown']))
 return results
def local_model(p):
 """Fit on 60%, validate on 20%, report on last 20%. Features use t and earlier."""
 import numpy as np
 if len(p)<220:raise ValueError('need 220+ reference points')
 z=np.log(np.asarray(p,dtype=float))
 x=np.array([[z[i]-z[i-k] for k in (1,5,20,60)]+[np.std(np.diff(z[i-20:i+1]))] for i in range(60,len(z)-1)])
 y=(np.diff(z)[60:]>0).astype(float)
 a=int(.6*len(x));b=int(.8*len(x))
 mu=x[:a].mean(0);sigma=np.maximum(x[:a].std(0),1e-9)
 x=(x-mu)/sigma
 x=np.column_stack([np.ones(len(x)),x]);w=np.zeros(x.shape[1])
 def predict(x):return 1/(1+np.exp(-np.clip(x@w,-30,30)))
 for _ in range(160):w-=.1*((x[:a].T@(predict(x[:a])-y[:a]))/a+.02*w)
 def evaluation(start,end):
  return calibration(predict(x[start:end]).tolist(),y[start:end].tolist())
 imp={}
 for j,name in enumerate(('1d','5d','20d','60d','vol20'),1):
  alt=x[a:b].copy();alt[:,j]=np.random.default_rng(j).permutation(alt[:,j])
  imp[name]=float(np.mean((predict(alt)-y[a:b])**2)-np.mean((predict(x[a:b])-y[a:b])**2))
 return dict(model='ridge logistic v1',train=a,validation=evaluation(a,b),evaluation=evaluation(b,None),naive=calibration([float(y[:a].mean())]*len(y[b:]),y[b:].tolist()),mean=mu.tolist(),std=sigma.tolist(),weights=w.tolist(),permutation_brier_delta=imp)

