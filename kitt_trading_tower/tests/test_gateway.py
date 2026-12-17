from types import SimpleNamespace as NS
from trading_engine.alpaca_paper import *
import json,pytest
class Broker:
 n=0
 def get_clock(self):return NS(is_open=True,next_open=None,next_close=None)
 def get_asset(self,s):return NS(tradable=True,fractionable=True,min_order_size=0,min_trade_increment=None,price_increment=.01,asset_class='us_equity')
 def get_account(self):return NS(trading_blocked=False,account_blocked=False,cash=10000,equity=10000,last_equity=10000,buying_power=20000,portfolio_value=10000,long_market_value=0,short_market_value=0,multiplier=2,status='ACTIVE',currency='USD',pattern_day_trader=False,shorting_enabled=False,account_number='PA12345678',id='internal-id')
 def get_orders(self,filter=None):return []
 def get_all_positions(self):return []
 def submit_order(self,order_data):self.n+=1;self.order=order_data;raise TimeoutError()
 def get_order_by_client_id(self,k):return NS(client_order_id=k,symbol='SPY',side='buy',status='filled',filled_qty=.02,filled_avg_price=100)
def test_paper_snapshot(tmp_path,monkeypatch):
 monkeypatch.setenv('KITT_STATE',str(tmp_path))
 c=connect('paper');init(c)
 class Api(Broker):
  def get_all_positions(self):return [NS(symbol='SPY',side=NS(value='long'),qty='0.02',avg_entry_price='99',current_price='101.5',market_value='2.03',cost_basis='1.98',unrealized_pl='0.05',unrealized_plpc='0.025')]
  def get_orders(self,filter=None):
   assert filter.limit==25
   return [NS(client_order_id='kitt-test',symbol='SPY',side=NS(value='buy'),type=NS(value='limit'),status=NS(value='filled'),qty='0.02',filled_qty='0.02',filled_avg_price='100',limit_price='100',submitted_at=time.time(),filled_at=None,created_at=None)]
 api=Api()
 refresh_snapshot(c,api,force=True)
 snap=get(c,'broker')
 assert snap['account']['equity']==10000 and snap['account']['account_last4']=='5678'
 assert snap['positions'][0]['symbol']=='SPY' and snap['positions'][0]['unrealized_pl']==0.05
 assert snap['orders'][0]['status']=='filled' and snap['orders'][0]['side']=='buy'
 assert snap['clock']['is_open'] is True
 encoded=json.dumps(snap)
 assert 'PA12345678' not in encoded and 'internal-id' not in encoded
def test_paper(tmp_path,monkeypatch):
 monkeypatch.setenv('KITT_STATE',str(tmp_path))
 c=connect('paper');d=connect()
 for db in (c,d):init(db)
 put(d,'mode','running')
 api=Broker()
 def send():return submit(c,d,api,'SPY',Quote(99.98,100,time.time()),'buy',.02,'bar-7')
 assert send()=='unknown'
 with pytest.raises(ValueError):send()
 assert api.n==1 and outstanding(c)
 assert reconcile(c,api)=='filled'
 assert reconcile(c,api) is None
 assert get(c,'account')['cash']==13
 put(d,'mode','stopped')
 with pytest.raises(PermissionError):send()
def test_url(monkeypatch):
 monkeypatch.setenv('KITT_ALLOW_PAPER','YES')
 monkeypatch.setenv('KITT_BROKER_URL','https://api.alpaca.markets')
 with pytest.raises(PermissionError):checked_client()

