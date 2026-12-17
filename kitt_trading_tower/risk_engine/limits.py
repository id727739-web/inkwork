"""Long-only risk rules, inputs USD, fractional quantities and Unix UTC seconds."""
from dataclasses import dataclass
from math import isfinite
@dataclass(frozen=True)
class Limits:
 max_weight:float=.30
 max_drawdown:float=.08
 daily_loss:float=.04
 max_spread:float=.003
 max_age:float=5
 min_order:float=1.
 orders_per_minute:int=6
 fee:float=.0002
 slip:float=.0003
 def __post_init__(self):
  if not all(isfinite(x) and x>0 for x in vars(self).values()) or max(self.max_weight,self.max_drawdown,self.daily_loss,self.max_spread,self.fee,self.slip)>1:raise ValueError('invalid limits')
@dataclass(frozen=True)
class Quote:
 bid:float
 ask:float
 ts:float
@dataclass(frozen=True)
class Account:
 cash:float=15.
 qty:float=0.
 basis:float=0.
 peak:float=15.
 opening:float=15.
 realized:float=0.
 def equity(self,mark):return self.cash+self.qty*mark
@dataclass(frozen=True)
class Decision:
 allowed:bool
 reason:str
 price:float=0
 fee:float=0
def check(a:Account,q:Quote,side:str,qty:float,now:float,mode:str,recent:int,limits:Limits=Limits()):
 def deny(why):return Decision(False,why)
 if mode!='running':return deny('stop latched' if mode=='stopped' else 'paused')
 if side not in ('buy','sell'):return deny('unsupported direction')
 if not all(isfinite(v) for v in [*vars(a).values(),*vars(q).values(),qty,now,recent]):return deny('non-finite input')
 if min(a.peak,a.opening,q.bid,qty)<=0 or min(a.qty,a.cash,recent,a.basis)<0 or q.ask<q.bid:return deny('invalid input')
 if not 0<=now-q.ts<=limits.max_age:return deny('stale or future quote')
 if q.ask/q.bid-1>limits.max_spread:return deny('spread too wide')
 if recent>=limits.orders_per_minute:return deny('frequency limit')
 if side=='sell' and qty>a.qty:return deny('short prohibited')
 price=q.ask*(1+limits.slip) if side=='buy' else q.bid*(1-limits.slip)
 total=qty*price
 if not isfinite(total) or total<limits.min_order:return deny('order size outside limits')
 fee=total*limits.fee
 if side=='buy':
  if total+fee>a.cash:return deny('cash only')
  equity=a.equity(q.bid)-fee-qty*(price-q.bid)
  if equity<=a.peak*(1-limits.max_drawdown):return deny('drawdown limit')
  if equity<=a.opening*(1-limits.daily_loss):return deny('daily loss limit')
  if (a.qty+qty)*price>limits.max_weight*equity:return deny('position limit')
 return Decision(True,'within limits',price,fee)
def apply(a,side,qty,d,mark):
 if not d.allowed:raise ValueError('denied')
 if side=='buy':
  cash=a.cash-qty*d.price-d.fee
  amount=a.qty+qty
  basis=(a.qty*a.basis+qty*d.price+d.fee)/amount
  pnl=0.
 elif side=='sell' and 0<qty<=a.qty:
  cash=a.cash+qty*d.price-d.fee;amount=a.qty-qty
  basis=a.basis if amount else 0
  pnl=qty*(d.price-a.basis)-d.fee
 else:raise ValueError('invalid fill')
 if cash<0 or amount<0:raise ValueError('invalid ledger')
 return Account(cash,amount,basis,max(a.peak,cash+amount*mark),a.opening,a.realized+pnl),pnl

