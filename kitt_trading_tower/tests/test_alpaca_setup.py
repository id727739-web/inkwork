import os
import pytest
from tools import alpaca_setup as setup
from backend import launch

def test_setup_env_and_validation(tmp_path):
 path=tmp_path/'.env'
 path.write_text('KITT_INITIAL_USD=15\n# keep this line\nKITT_ALLOW_PAPER=NO\nKITT_ALLOW_PAPER=NO\n',encoding='utf-8')
 values=dict(setup.FIXED)
 values.update({'KITT_APCA_PAPER_KEY':'PKTESTKEY123','KITT_APCA_PAPER_SECRET':'paper-secret-123','KITT_PAPER_SYMBOL':'SPY'})
 setup.write_env(path,values)
 text=path.read_text(encoding='utf-8')
 assert 'KITT_INITIAL_USD=15' in text and '# keep this line' in text
 assert text.count('KITT_ALLOW_PAPER=')==1 and 'KITT_ALLOW_PAPER=YES' in text
 assert 'APCA_API_BASE_URL=https://paper-api.alpaca.markets' in text
 assert 'https://api.alpaca.markets' not in text
 stored=setup.read_env(path)
 assert stored['KITT_APCA_PAPER_KEY']=='PKTESTKEY123' and stored['KITT_PAPER_SYMBOL']=='SPY'
 assert setup.validate_symbol('spy')=='SPY' and setup.validate_symbol('btc/usd')=='BTC/USD'
 with pytest.raises(ValueError):setup.validate_key('AKLIVEKEY123')
 with pytest.raises(ValueError):setup.validate_secret('bad secret')
 with pytest.raises(ValueError):setup.validate_symbol('not a symbol')

def test_setup_main_hides_keys(tmp_path,monkeypatch,capsys):
 path=tmp_path/'.env'
 monkeypatch.setattr(setup,'ROOT',tmp_path)
 answers=iter(['PKTESTKEY123456','paper-secret-123456'])
 monkeypatch.setattr(setup.getpass,'getpass',lambda prompt='': next(answers))
 monkeypatch.setattr('builtins.input',lambda prompt='': '')
 assert setup.main(['--env',str(path)])==0
 out=capsys.readouterr().out
 assert 'PKTESTKEY123456' not in out and 'paper-secret-123456' not in out
 stored=setup.read_env(path)
 assert stored['KITT_ALLOW_PAPER']=='YES' and stored['KITT_MARKET_DATA']=='alpaca'
 assert stored['KITT_APCA_PAPER_KEY']=='PKTESTKEY123456' and stored['APCA_API_BASE_URL']==setup.PAPER
 bad=tmp_path/'live.env'
 live_answers=iter(['AKLIVEKEY123456','paper-secret-123456'])
 monkeypatch.setattr(setup.getpass,'getpass',lambda prompt='': next(live_answers))
 assert setup.main(['--env',str(bad)])==1
 assert not bad.exists()

def test_paper_plan(monkeypatch):
 for k in ('KITT_ALLOW_PAPER','KITT_APCA_PAPER_KEY','KITT_APCA_PAPER_SECRET'):
  monkeypatch.delenv(k,raising=False)
 assert launch.paper_plan()==(False,False)
 with pytest.raises(PermissionError):launch.paper_plan(feed_flag=True)
 monkeypatch.setenv('KITT_ALLOW_PAPER','YES')
 with pytest.raises(PermissionError):launch.paper_plan()
 monkeypatch.setenv('KITT_APCA_PAPER_KEY','PKTESTKEY123');monkeypatch.setenv('KITT_APCA_PAPER_SECRET','paper-secret-123')
 assert launch.paper_plan()==(True,True)
 assert launch.paper_plan(explicit=True)==(True,True)
 monkeypatch.setenv('KITT_ALLOW_PAPER','NO')
 with pytest.raises(PermissionError):launch.paper_plan(explicit=True)
 assert launch.paper_plan(feed_flag=True)==(False,True)

def test_load_local_env(tmp_path,monkeypatch):
 (tmp_path/'.env').write_text('KITT_TEST_LOCAL_ENV="hello"\nEXPORTED=yes\nINVALID-NAME=x\n',encoding='utf-8')
 monkeypatch.setattr(launch,'ROOT',tmp_path)
 monkeypatch.delenv('KITT_TEST_LOCAL_ENV',raising=False)
 monkeypatch.delenv('EXPORTED',raising=False)
 monkeypatch.delenv('INVALID-NAME',raising=False)
 launch.load_local_env()
 assert os.environ['KITT_TEST_LOCAL_ENV']=='hello'
 assert os.environ['EXPORTED']=='yes'
 assert 'INVALID-NAME' not in os.environ
 monkeypatch.setenv('KITT_TEST_LOCAL_ENV','process-wins')
 launch.load_local_env()
 assert os.environ['KITT_TEST_LOCAL_ENV']=='process-wins'
