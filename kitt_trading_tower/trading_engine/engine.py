"""Offline demonstration. One simulated bar per step, no web, GPU, AI or broker imports."""
from dataclasses import asdict,replace
import argparse,math,os,signal,time,random,statistics as st
from backend.store import connect,init,get,put,log,tx,day,uid
from risk_engine.limits import Limits,Quote,Account,check,apply
SYMBOL='KITT-SIM'
STRATEGY='Dual mean · 6/24 v1'
def control(c,command):
 with tx(c):
  mode=get(c,'mode','running')
  if command=='stop':new='stopped'
  elif command=='reset-stop' and mode=='stopped':new='paused'
  elif command=='start' and mode!='stopped':new='running'
  elif mode!='stopped' and command in ('pause','resume'):new='paused' if command=='pause' else 'running'
  else:raise ValueError('explicit reset required')
  put(c,'mode',new)
  log(c,uid(),'Risk','control',old=mode,mode=new)
 return new
def settle(c,key,a,q,side,qty,now,limits=Limits()):
 """Call inside the same transaction as the account and market clock update."""
 if not c.in_transaction:raise RuntimeError('transaction required')
 if c.execute('SELECT 1 FROM orders WHERE client=?',(key,)).fetchone():raise ValueError('duplicate order')
 recent=c.execute("SELECT COUNT(*) FROM orders WHERE ts>? AND status='filled'",(now-60,)).fetchone()[0]
 decision=check(a,q,side,qty,now,get(c,'mode','running'),recent,limits)
 log(c,key,'Risk','approved' if decision.allowed else 'rejected',reason=decision.reason,spread=q.ask-q.bid,expected_cost=decision.fee+qty*decision.price*limits.slip)
 pnl=0.
 if decision.allowed:
  log(c,key,'Gateway','submitted',symbol=SYMBOL,side=side,quantity=qty)
  a,pnl=apply(a,side,qty,decision,q.bid)
  log(c,key,'Portfolio','filled',price=decision.price,fee=decision.fee,pnl=pnl)
 status='filled' if decision.allowed else 'rejected'
 c.execute('INSERT INTO orders VALUES(?,?,?,?,?,?,?,?,?,?)',(key,now,SYMBOL,side,qty,decision.price,decision.fee,status,decision.reason,pnl))
 put(c,'account',asdict(a))
 return a
def candle(n):
 def price(i):return 100+1.6*math.sin(i/12)+.7*math.sin(i/5)+2.4*math.sin(i/137)+random.Random(i+55788).uniform(-.21,.21)
 o=price(n-1);p=price(n);r=random.Random(n)
 return (o,max(o,p)+r.random()*.32,min(o,p)-r.random()*.32,p,r.randrange(160,4500))
class Engine:
 def __init__(self,c,initial=15.,limits=Limits()):
  if not math.isfinite(initial) or initial<=0:raise ValueError('invalid initial balance')
  self.c=c;self.limits=limits
  init(c)
  with tx(c):
   if get(c,'account') is None:
    put(c,'account',asdict(Account(initial,peak=initial,opening=initial)))
    put(c,'initial',initial);put(c,'mode','running');put(c,'seq',0)
    log(c,uid(),'Engine','simulation started',initial=initial)
   elif initial==15 and get(c,'initial')==10 and not get(c,'capital_allocation_v2'):
    # Explicit later operator request: raise the demo account from $10 to $15.
    # Preserve every existing fill and P/L by adding a capital contribution, never resetting.
    grant=15.-10.
    a=Account(**get(c,'account'))
    a=replace(a,cash=a.cash+grant,peak=a.peak+grant,opening=a.opening+grant)
    put(c,'account',asdict(a));put(c,'initial',15.);put(c,'capital_allocation_v2',True)
    log(c,uid(),'Portfolio','capital allocation',amount=grant,initial=15.,by='CEO',note='demo account raised from $10 to $15')
 def tick(self,now=None):
  now=time.time() if now is None else now
  c=self.c
  with tx(c):
   seq=get(c,'seq')+1
   last=get(c,'heartbeat',0.)
   if now<=last:raise ValueError('non-monotonic clock')
   o,h,l,p,volume=candle(seq)
   a=Account(**get(c,'account'))
   q=Quote(o*.9998,o*1.0002,now)
   if day(last)!=day(now):a=replace(a,opening=a.equity(q.bid))
   pending=get(c,'pending')
   if pending:
    if now-pending['ts']>self.limits.max_age:
     log(c,pending['id'],'Risk','expired',reason='interrupted bar sequence')
    else:
     a=settle(c,pending['id'],a,q,pending['side'],pending['qty'],now,self.limits)
    put(c,'pending',None)
   c.execute('INSERT INTO bars VALUES(?,?,?,?,?,?,?,?)',(seq,now,SYMBOL,o,h,l,p,volume))
   eq=a.equity(p)
   a=replace(a,peak=max(a.peak,eq))
   c.execute('INSERT INTO history VALUES(?,?,?,?)',(seq,now,eq,a.cash))
   if seq%500==0:
    c.execute('DELETE FROM bars WHERE seq<=?',(seq-4000,))
    c.execute('DELETE FROM history WHERE seq<=? AND seq%60!=0',(seq-4000,))
   if seq>=24:
    closes=[r[0] for r in c.execute('SELECT c FROM bars ORDER BY seq DESC LIMIT 24')]
    edge=st.fmean(closes[:6])/st.fmean(closes)-1
    side='buy' if edge>.001 and not a.qty else 'sell' if edge<-.001 and a.qty else None
    put(c,'edge',edge)
    if side and get(c,'mode')=='running' and seq-get(c,'last_signal',-100)>=12:
     key=uid()
     qty=round(.24*eq/p,7) if side=='buy' else a.qty
     log(c,key,'Market','observed',symbol=SYMBOL,close=p,volume=volume,bar=seq)
     log(c,key,'Strategy','signal',strategy=STRATEGY,strength=edge)
     log(c,key,'Atlas','routed',news='unavailable in simulation',forecast='not used')
     proposal=dict(id=key,ts=now,side=side,qty=qty,price=p)
     log(c,key,'Gateway','proposed',**proposal)
     put(c,'pending',proposal);put(c,'last_signal',seq)
   put(c,'account',asdict(a));put(c,'seq',seq);put(c,'heartbeat',now)
   return eq
def run():
 p=argparse.ArgumentParser()
 p.add_argument('--steps',type=int,default=0);p.add_argument('--period',type=float,default=1.)
 opts=p.parse_args()
 c=connect();e=Engine(c,float(os.environ.get('KITT_INITIAL_USD','15')))
 # First run backfills only the explicitly synthetic timeline.
 now=time.time()
 if not get(c,'seq'):
  for i in range(120,0,-1):e.tick(now-i)
 live=True
 def stop(*args):
  nonlocal live
  live=False
 signal.signal(signal.SIGTERM,stop)
 n=0
 while live:
  started=time.monotonic()
  if time.time()>get(c,'heartbeat',0):e.tick()
  n+=1
  if opts.steps and n>=opts.steps:break
  time.sleep(max(.01,opts.period-(time.monotonic()-started)))
 c.close()
if __name__=='__main__':run()

