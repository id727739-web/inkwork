"""Opt-in single asset Alpaca PAPER gateway, isolated from the demonstration ledger."""
import os,re,time,math,hashlib
from decimal import Decimal
from backend.store import *
from risk_engine.limits import Quote,Account,check,apply,Limits,Decision
from market_data.alpaca_feed import keys,symbol
from dataclasses import asdict,replace
PAPER='https://paper-api.alpaca.markets'
FINAL=('filled','rejected','canceled','expired')
def checked_client():
 from alpaca.trading.client import TradingClient
 if os.getenv('KITT_ALLOW_PAPER')!='YES':raise PermissionError('paper disabled')
 if any(os.getenv(k,PAPER)!=PAPER for k in ('APCA_API_BASE_URL','KITT_BROKER_URL')):raise PermissionError('paper endpoint required')
 api=TradingClient(*keys(),paper=True,url_override=PAPER)
 # No SDK resend or redirect after an ambiguous write. Bound all HTTP operations.
 api._retry=0;send=api._session.request
 def bounded(method,url,**kwargs):
  if not url.startswith(PAPER+'/v2/'):raise ValueError('paper host only')
  kwargs.update(timeout=(3,6),allow_redirects=False)
  response=send(method,url,**kwargs)
  if response.is_redirect:raise ValueError('redirect rejected')
  return response
 api._session.request=bounded
 return api
def outstanding(c):
 return c.execute("SELECT * FROM orders WHERE status NOT IN ('filled','rejected','canceled','expired') ORDER BY ts LIMIT 1").fetchone()
def _num(value):
 try:
  x=float(value);return x if math.isfinite(x) else None
 except (TypeError,ValueError):return None
def _val(value):return getattr(value,'value',value)
def _time(value):
 if value is None:return None
 try:return float(value) if isinstance(value,(int,float)) else float(value.timestamp())
 except (AttributeError,TypeError,ValueError,OverflowError):return None
def _text(value,limit=64):return None if value is None else str(value)[:limit]
def broker_snapshot(api):
 """Read-only, sanitized snapshot of the dedicated Alpaca PAPER account for presentation."""
 from alpaca.trading.requests import GetOrdersRequest,Sort
 from alpaca.trading.enums import QueryOrderStatus
 acct=api.get_account()
 positions=list(api.get_all_positions() or [])
 orders=list(api.get_orders(GetOrdersRequest(status=QueryOrderStatus.ALL,limit=25,direction=Sort.DESC)) or [])
 clock=api.get_clock()
 acct_id=_text(getattr(acct,'account_number',None) or getattr(acct,'id',None) or '')
 account=dict(
  status=_val(getattr(acct,'status',None)),currency=_text(getattr(acct,'currency',None),8),
  equity=_num(getattr(acct,'equity',None)),last_equity=_num(getattr(acct,'last_equity',None)),
  cash=_num(getattr(acct,'cash',None)),buying_power=_num(getattr(acct,'buying_power',None)),
  portfolio_value=_num(getattr(acct,'portfolio_value',None)),long_market_value=_num(getattr(acct,'long_market_value',None)),
  short_market_value=_num(getattr(acct,'short_market_value',None)),multiplier=_num(getattr(acct,'multiplier',None)),
  trading_blocked=bool(getattr(acct,'trading_blocked',False)),account_blocked=bool(getattr(acct,'account_blocked',False)),
  pattern_day_trader=bool(getattr(acct,'pattern_day_trader',False)),shorting_enabled=bool(getattr(acct,'shorting_enabled',False)),
  account_last4=acct_id[-4:] if acct_id else None)
 held=[]
 for p in positions[:50]:
  held.append(dict(symbol=_text(getattr(p,'symbol',None),16),side=_val(getattr(p,'side',None)),qty=_num(getattr(p,'qty',None)),
   avg_entry_price=_num(getattr(p,'avg_entry_price',None)),current_price=_num(getattr(p,'current_price',None)),
   market_value=_num(getattr(p,'market_value',None)),cost_basis=_num(getattr(p,'cost_basis',None)),
   unrealized_pl=_num(getattr(p,'unrealized_pl',None)),unrealized_plpc=_num(getattr(p,'unrealized_plpc',None))))
 recent=[]
 for o in orders[:25]:
  recent.append(dict(client_order_id=_text(getattr(o,'client_order_id',None)),symbol=_text(getattr(o,'symbol',None),16),
   side=_val(getattr(o,'side',None)),type=_val(getattr(o,'type',None) or getattr(o,'order_type',None)),status=_val(getattr(o,'status',None)),
   qty=_num(getattr(o,'qty',None)),filled_qty=_num(getattr(o,'filled_qty',None)),filled_avg_price=_num(getattr(o,'filled_avg_price',None)),
   limit_price=_num(getattr(o,'limit_price',None)),submitted_at=_time(getattr(o,'submitted_at',None) or getattr(o,'created_at',None)),
   filled_at=_time(getattr(o,'filled_at',None))))
 return dict(account=account,positions=held,orders=recent,clock=dict(is_open=bool(getattr(clock,'is_open',False)),next_open=_time(getattr(clock,'next_open',None)),next_close=_time(getattr(clock,'next_close',None))),fetched=time.time())
def refresh_snapshot(c,api,force=False):
 current=get(c,'broker') or {}
 if not force and time.time()-float(current.get('fetched') or 0)<5:return
 snap=broker_snapshot(api)
 with tx(c):put(c,'broker',snap)
def reconcile(c,api):
 row=outstanding(c)
 if not row:return None
 try:o=api.get_order_by_client_id(row['client'])
 except Exception as e:
  put(c,'problem','reconciliation pending · '+type(e).__name__);return 'unknown'
 status=str(getattr(o.status,'value',o.status))
 if o.client_order_id!=row['client'] or o.symbol.replace('/','')!=row['symbol'].replace('/','') or getattr(o.side,'value',o.side)!=row['side']:raise ValueError('mismatched broker response')
 with tx(c):
  fresh=outstanding(c)
  if not fresh or fresh['client']!=row['client']:return 'already reconciled'
  qty=float(o.filled_qty or 0);price=float(o.filled_avg_price or 0)
  if not math.isfinite(qty+price) or qty<0 or qty>row['quantity']+1e-10 or (qty>0 and price<=0):raise ValueError('broker fill inconsistent')
  if status=='filled' and qty<=0:raise ValueError('missing fill')
  if status in FINAL:
   pnl=0.
   if qty:
    a=Account(**get(c,'account'))
    # Aggregate once at final state, including partial fills of canceled orders.
    a,pnl=apply(a,row['side'],qty,Decision(True,'broker',price,0.),price)
    put(c,'account',asdict(a))
   c.execute('UPDATE orders SET status=?,quantity=?,price=?,pnl=? WHERE client=?',(status,qty,price,pnl,row['client']))
  else:
   c.execute('UPDATE orders SET status=? WHERE client=?',(status,row['client']))
  if status!=row['status']:log(c,row['client'],'Paper',status,filled=qty,average=price)
  put(c,'partial',None if status in FINAL else dict(filled=qty,price=price))
  put(c,'problem',None)
 return status
def submit(c,desk,api,asset,q,side,quantity,identity,limits=Limits()):
 """Persist intent first. Only the single gateway service calls this method."""
 from alpaca.trading.requests import LimitOrderRequest
 from alpaca.trading.enums import OrderSide,TimeInForce
 if not re.fullmatch('[A-Z]{1,6}(/USD)?',asset):raise ValueError('asset')
 if get(desk,'mode')!='running':raise PermissionError('desk paused')
 crypto='/' in asset
 if not crypto and not api.get_clock().is_open:raise PermissionError('market closed')
 meta=api.get_asset(asset)
 if getattr(meta.asset_class,'value',meta.asset_class)!=('crypto' if crypto else 'us_equity') or not meta.tradable or not meta.fractionable:raise PermissionError('not eligible')
 if quantity<float(meta.min_order_size or 0):raise ValueError('below minimum')
 if meta.min_trade_increment and Decimal(str(quantity))%Decimal(str(meta.min_trade_increment)):raise ValueError('quantity increment')
 account=api.get_account()
 if account.trading_blocked or account.account_blocked or float(account.cash)<0:raise PermissionError('account blocked')
 if api.get_orders():raise PermissionError('other pending order')
 holdings=api.get_all_positions()
 if any(p.symbol.replace('/','')!=asset.replace('/','') for p in holdings) or len(holdings)>1:raise PermissionError('requires dedicated paper account')
 held=float(holdings[0].qty) if holdings else 0.
 key='kitt-'+hashlib.sha256((asset+'|'+identity).encode()).hexdigest()[:32]
 with tx(c):
  now=time.time()
  if outstanding(c) or c.execute('SELECT 1 FROM orders WHERE client=?',(key,)).fetchone():raise ValueError('duplicate or unresolved')
  a=Account(**get(c,'account',asdict(Account())))
  if get(c,'asset',asset)!=asset:raise PermissionError('asset changed')
  if abs(a.qty-held)>1e-8:raise PermissionError('position mismatch')
  if get(c,'date')!=day(now):a=replace(a,opening=a.equity(q.bid))
  a=replace(a,peak=max(a.peak,a.equity(q.bid)))
  put(c,'date',day(now));put(c,'asset',asset);put(c,'account',asdict(a))
  recent=c.execute('SELECT COUNT(*) FROM orders WHERE ts>?',(now-60,)).fetchone()[0]
  d=check(a,q,side,quantity,now,get(desk,'mode'),recent,limits)
  log(c,key,'Risk','approved' if d.allowed else 'rejected',reason=d.reason,side=side,quantity=quantity)
  if not d.allowed:return 'rejected'
  if side=='buy' and quantity*d.price+d.fee>float(account.cash):raise PermissionError('insufficient broker cash')
  # Round toward safety, never above the checked buy price.
  tick=float(meta.price_increment or (.01 if d.price>=1 else .0001))
  price=round((math.floor if side=='buy' else math.ceil)(d.price/tick)*tick,9)
  if price<=0:raise ValueError('price increment')
  request=LimitOrderRequest(symbol=asset,qty=quantity,side=OrderSide(side),limit_price=price,time_in_force=TimeInForce.IOC if crypto else TimeInForce.DAY,client_order_id=key)
  c.execute("INSERT INTO orders VALUES(?,?,?,?,?,?,0,'reserved','validated limit',0)",(key,now,asset,side,quantity,price))
 if get(desk,'mode')!='running' or time.time()-q.ts>limits.max_age:
  c.execute("UPDATE orders SET status='canceled',reason='local interlock' WHERE client=?",(key,));return 'canceled'
 try:api.submit_order(order_data=request)
 except Exception as e:
  log(c,key,'Paper','uncertain',category=type(e).__name__);return 'unknown'
 return reconcile(c,api)
def cycle(c,desk,feed,api):
 refresh_snapshot(c,api)
 pending=outstanding(c)
 if pending:
  if get(desk,'mode')=='stopped':
   order=api.get_order_by_client_id(pending['client'])
   if getattr(order.status,'value',order.status) not in FINAL:api.cancel_order_by_id(order.id)
  return reconcile(c,api)
 q=get(feed,'quote');asset=symbol()
 if not q or q['asset']!=asset or time.time()-q['ts']>5 or get(desk,'mode')!='running':return
 bars=rows(feed,'SELECT ts,c FROM bars WHERE symbol=? ORDER BY ts DESC LIMIT 25',(asset,))
 if len(bars)!=25 or not 60<=time.time()-bars[0]['ts']<=130 or any(a['ts']-b['ts']!=60 for a,b in zip(bars,bars[1:])):return
 if get(c,'evaluated')==bars[0]['ts']:return
 put(c,'evaluated',bars[0]['ts'])
 a=Account(**get(c,'account',asdict(Account())))
 price=q['bid'];a=replace(a,peak=max(a.peak,a.equity(price)));put(c,'account',asdict(a))
 s=[r['c'] for r in bars]
 cross=lambda i:sum(s[i:i+6])*4>sum(s[i:i+24])
 if cross(0)==cross(1):return
 if cross(0) and not a.qty:side='buy';qty=math.floor(.2*a.equity(price)/q['ask']*10**8)/10**8
 elif not cross(0) and a.qty:side='sell';qty=a.qty
 else:return
 return submit(c,desk,api,asset,Quote(q['bid'],q['ask'],q['ts']),side,qty,'cross-v1-'+str(bars[0]['ts']))
def run():
 c=connect('paper');init(c)
 try:api=checked_client()
 except Exception as e:
  put(c,'problem',type(e).__name__);put(c,'heartbeat',time.time());raise
 desk=connect(readonly=True);feed=None
 while True:
  try:
   if feed is None:feed=connect('feed',True)
   cycle(c,desk,feed,api);put(c,'problem',None)
  except Exception as e:
   if feed is not None:feed.close();feed=None
   put(c,'problem',type(e).__name__)
  put(c,'heartbeat',time.time())
  time.sleep(2)
if __name__=='__main__':run()

