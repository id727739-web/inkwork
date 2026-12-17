from backend.api import *
from backend.launch import issue
from fastapi.testclient import TestClient
from trading_engine.engine import Engine
def test_auth(tmp_path,monkeypatch):
 monkeypatch.setenv('KITT_STATE',str(tmp_path))
 c=connect();e=Engine(c);e.tick();c.close()
 with TestClient(app,base_url=ORIGIN) as client:
  assert client.get('/api/state').status_code==401
  x={'key':issue().split('=')[-1]}
  assert client.post('/api/session',json=x).status_code==403
  h={'origin':ORIGIN}
  assert client.post('/api/session',headers=h,json=x).status_code==200
  assert client.post('/api/session',headers=h,json=x).status_code==403
  assert client.post('/api/control/stop',headers={'origin':'https://example.com'}).status_code==403
  with client.websocket_connect(ORIGIN.replace('http','ws')+'/api/live',headers=h) as ws:
   assert ws.receive_json()['seq']==1
  st=client.get('/api/state',headers=h).json()
  assert st['operator']['role']=='CEO'
  assert st['accounts']['fake']['initial']==15
  assert st['accounts']['real']['enabled'] is False and st['accounts']['real']['status']=='locked'
  assert client.post('/api/control/pause',headers=h).json()['mode']=='paused'
  assert client.post('/api/control/start',headers=h).json()['mode']=='running'
  assert client.post('/api/control/stop',headers=h).json()['mode']=='stopped'
  assert client.post('/api/control/resume',headers=h).status_code==409
  assert client.post('/api/logout',headers=h).status_code==200
  assert client.get('/api/state').status_code==401
def test_accounts_paper_snapshot(tmp_path,monkeypatch):
 monkeypatch.setenv('KITT_STATE',str(tmp_path))
 monkeypatch.setenv('KITT_PAPER_CONFIGURED','YES')
 c=connect();init(c);e=Engine(c);e.tick();c.close()
 p=connect('paper');init(p)
 now=time.time()
 put(p,'heartbeat',now)
 put(p,'broker',dict(account=dict(equity=100000,cash=50000,buying_power=100000,portfolio_value=100010,currency='USD',status='ACTIVE',account_last4='5678'),positions=[dict(symbol='SPY',side='long',qty=0.02,avg_entry_price=99,current_price=101,market_value=2.02,unrealized_pl=0.04)],orders=[dict(client_order_id='kitt-x',symbol='SPY',side='buy',status='filled',qty=0.02,filled_avg_price=100)],clock=dict(is_open=True),fetched=now))
 p.close()
 with TestClient(app,base_url=ORIGIN) as client:
  x={'key':issue().split('=')[-1]}
  h={'origin':ORIGIN}
  assert client.post('/api/session',headers=h,json=x).status_code==200
  st=client.get('/api/state',headers=h).json()
  paper=st['accounts']['paper']
  assert paper['configured'] is True and paper['connected'] is True and paper['brokerLive'] is True
  assert paper['account']['equity']==100000 and paper['account']['account_last4']=='5678'
  assert paper['positions'][0]['symbol']=='SPY' and paper['orders'][0]['status']=='filled'
  assert paper['clock']['is_open'] is True
  assert st['accounts']['fake']['paperConfigured'] is True
  assert st['accounts']['real']['enabled'] is False and st['accounts']['real']['status']=='locked'


