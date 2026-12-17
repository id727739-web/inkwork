"""Walk forward over closed bars in order. Predictions are scored before training. No execution channel."""
from math import exp,log as logarithm,sqrt
from collections import deque
from backend.store import *
def start():
 return dict(version='online-logit-v1',seq=0,w=[0.]*5,previous=None,last=None,n=0,hits=0,loss=0.,naive_loss=0.,missed=0,breaks=0,up=0,changes=[],window=[],buckets=[[0,0.,0] for _ in range(10)])
def advance(s,seq,close):
 if seq<=s['seq']:raise ValueError('repeated or reversed observation')
 if seq!=s['seq']+1:
  s['missed']+=seq-s['seq']-1;s['breaks']+=1;s.update(last=None,changes=[],previous=None)
 s['seq']=seq
 if not 0<close<1e12:raise ValueError('invalid close')
 previous=s['previous']
 if previous:
  label=int(close>s['last']);p=previous['p'];err=label-p;loss=err**2;naive=(previous['base']-label)**2
  s['n']+=1;s['up']+=label;s['hits']+=int((p>=.5)==bool(label));s['loss']+=loss;s['naive_loss']+=naive
  bucket=s['buckets'][min(int(p*10),9)];bucket[0]+=1;bucket[1]+=p;bucket[2]+=label
  s['window']=(s['window']+[[loss,naive]])[-256:]
  rate=.075/sqrt(1+s['n']/800)
  s['w']=[max(-4,min(4,a*(1-.0001*rate)+rate*err*b)) for a,b in zip(s['w'],previous['x'])]
 if s['last']:
  r=max(-3,min(3,logarithm(close/s['last'])*250))
  arr=s['changes']=(s['changes']+[r])[-24:]
  if len(arr)==24:
   x=[1,r,sum(arr[-6:])/6,sum(arr)/24,sum(abs(v) for v in arr)/24]
   p=1/(1+exp(-sum(a*b for a,b in zip(x,s['w']))))
   s['previous']=dict(p=p,x=x,base=(s['up']+1)/(s['n']+2),target=seq+1)
 s['last']=close
def summary(s):
 n=s['n'];win=s['window']
 return dict(source='KITT-SIM synthetic bars',version=s['version'],through=s['seq'],next=s['previous'],scored=n,accuracy=s['hits']/n if n else None,brier=s['loss']/n if n else None,baseline=s['naive_loss']/n if n else None,missed=s['missed'],gaps=s['breaks'],recent_excess_loss=sum(a-b for a,b in win)/len(win) if win else None,calibration=[dict(n=n,score=p/n,observed=y/n) for n,p,y in s['buckets'] if n],status='shadow only')
def learn(c,desk):
 s=get(c,'online',start())
 data=rows(desk,'SELECT seq,c FROM bars WHERE seq>? ORDER BY seq LIMIT 512',(s['seq'],))
 if not data:return
 before=s['seq']
 for r in data:advance(s,r['seq'],r['c'])
 info=summary(s)
 with tx(c):
  if get(c,'online',{'seq':0})['seq']!=before:return
  put(c,'online',s);put(c,'shadow',info)
  if s['seq']//250>before//250:
   log(c,uid(),'Research','local classifier scored',through=s['seq'],n=s['n'],brier=info['brier'],baseline=info['baseline'])
   c.execute('INSERT INTO runs VALUES(?,?,?,?)',(uid(),time.time(),'synthetic shadow',encode(info)))
 return info
