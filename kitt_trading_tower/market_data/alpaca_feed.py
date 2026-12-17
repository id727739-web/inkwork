"""Separate, credential-gated quote feed. Data cannot enter the synthetic tape."""
import asyncio,datetime as dt,os,time,re
from backend.store import *
def keys():
 k=os.environ.get('KITT_APCA_PAPER_KEY');s=os.environ.get('KITT_APCA_PAPER_SECRET')
 if not k or not s:raise PermissionError('paper credentials absent')
 return k,s
def symbol():
 value=os.getenv('KITT_PAPER_SYMBOL','SPY')
 if not re.fullmatch(r'[A-Z]{1,6}(/USD)?',value):raise ValueError('unsupported symbol')
 return value
def data_clients(crypto):
 if crypto:
  from alpaca.data.historical.crypto import CryptoHistoricalDataClient
  from alpaca.data.live.crypto import CryptoDataStream
  return CryptoHistoricalDataClient(*keys()),CryptoDataStream(*keys())
 from alpaca.data.historical.stock import StockHistoricalDataClient
 from alpaca.data.live.stock import StockDataStream
 from alpaca.data.enums import DataFeed
 return StockHistoricalDataClient(*keys()),StockDataStream(*keys(),feed=DataFeed.IEX)
def historical(asset,start,end):
 from alpaca.data.requests import StockBarsRequest,CryptoBarsRequest
 from alpaca.data.timeframe import TimeFrame
 from alpaca.data.enums import DataFeed
 if (end-start).days>366 or start>=end:raise ValueError('bounded window required')
 crypto='/' in asset
 client,_=data_clients(crypto)
 query=dict(symbol_or_symbols=[asset],start=start,end=end,timeframe=TimeFrame.Day,limit=400)
 result=client.get_crypto_bars(CryptoBarsRequest(**query)) if crypto else client.get_stock_bars(StockBarsRequest(**query,feed=DataFeed.IEX))
 return [dict(ts=b.timestamp.timestamp(),o=b.open,h=b.high,l=b.low,c=b.close,volume=b.volume) for b in result[asset]]
def run():
 asset=symbol();crypto='/' in asset
 client,stream=data_clients(crypto)
 c=connect('feed');init(c);last=[0]
 async def quote(q):
  t=q.timestamp.timestamp()
  if t<=last[0] or q.bid_price<=0 or q.ask_price<q.bid_price:return
  last[0]=t
  put(c,'quote',dict(asset=q.symbol,ts=t,bid=q.bid_price,ask=q.ask_price,received=time.time(),source='Alpaca crypto' if crypto else 'Alpaca IEX'))
  put(c,'heartbeat',time.time());put(c,'problem',None)
 async def bar(b):
  t=b.timestamp.timestamp()
  with tx(c):
   c.execute('INSERT OR IGNORE INTO bars VALUES(?,?,?,?,?,?,?,?)',(int(t),t,b.symbol,b.open,b.high,b.low,b.close,b.volume))
   c.execute('DELETE FROM bars WHERE ts<?',(t-86400*5,))
   put(c,'heartbeat',time.time());put(c,'problem',None)
 stream.subscribe_quotes(quote,asset);stream.subscribe_bars(bar,asset)
 try:stream.run()
 except Exception as e:
  put(c,'problem',type(e).__name__);raise
if __name__=='__main__':run()

