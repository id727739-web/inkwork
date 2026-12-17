"""Bounded challenger experiment. Historical observations remain used, never a new blind test."""
from backend.store import *
from backtesting.lab import *
import csv,hashlib,itertools
def rule(prices,short,long,threshold):
 out=[];held=False
 for t in range(1,len(prices)+1):
  if t>=long:
   edge=mean(prices[t-short:t])/mean(prices[t-long:t])-1
   if edge>threshold:held=True
   elif edge<-threshold:held=False
  out.append(.24 if held else 0)
 return out
def compare():
 source=ROOT/'research/ecb.csv'
 with source.open() as f:p=[float(d['EURUSD']) for d in csv.DictReader(f)]
 a=len(p)*3//5;b=len(p)*4//5
 options=list(itertools.product([4,6,9],[18,24,36],[.0005,.001,.002]))
 results=[]
 for short,long,h in options:
  signals=rule(p,short,long,h)
  def score(lo,hi,fr=Friction()):
   x=simulate(p[lo:hi],signals[lo:hi],fr);r=x.pop('returns')
   return dict(net=x['net'],risk=x['drawdown'],turnover=x['turnover'],exits=x['exits'],edge=x['total_return']-2*x['drawdown'],sharpe=x['sharpe'])
  record=dict(parameters=[short,long,h],train=score(0,a),validation=score(a,b))
  results.append(record)
 # Freeze decision using only chronological training and validation scores.
 order=sorted(results,key=lambda x:min(x['train']['edge'],x['validation']['edge']),reverse=True)
 leader=next(r for r in results if r['parameters']==[6,24,.001])
 rival=next(r for r in order if r is not leader)
 for case in (leader,rival):
  signals=rule(p,*case['parameters'])
  case['reused_period']=score(b,len(p))
  case['adverse']=score(b,len(p),Friction(6,4,10,2,1,.6))
  case['blocks']=stress(simulate(p[b:],signals[b:])['returns'])
 data=dict(version=1,created=time.time(),digest=hashlib.sha256(source.read_bytes()).hexdigest(),source='ECB daily EURUSD reference observations',constraints='Long-only 24% target, $10 starting cash. Common costs, one-observation lag. A proxy for the 6/24 rule, no broker behavior.',objective='maximize lesser train and validation total return minus twice drawdown',champion_proxy=leader,challenger=rival,candidates=results,decision='Research only. Reused evaluation window. Require independent new observations, risk regression and signed review. No execution change.')
 atomic(ROOT/'reports/evolution.json',data)
 atomic(ROOT/'knowledge/strategy_mutations'/('bounded-'+uid()+'.json'),data)
 print('Candidate',rival['parameters'],'champion unchanged',leader['parameters'])
 return data
if __name__=='__main__':compare()
