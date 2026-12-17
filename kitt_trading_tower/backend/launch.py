"""Local supervisor. One-time URL via fragment. Use systemd for Linux hosting."""
from backend.store import *
import subprocess,sys,secrets,hashlib,webbrowser,urllib.request,signal,hmac,http.client,re
def load_local_env():
 """Load the git-ignored local .env without overriding existing process variables."""
 path=ROOT/'.env'
 if not path.is_file():return
 try:lines=path.read_text(encoding='utf-8-sig').splitlines()
 except OSError:return
 for raw in lines:
  line=raw.strip()
  if not line or line.startswith('#') or '=' not in line:continue
  if line.startswith('export '):line=line[7:].strip()
  key,value=line.split('=',1);key=key.strip();value=value.strip()
  if not re.fullmatch(r'[A-Z_][A-Z0-9_]*',key):continue
  if len(value)>=2 and value[0]==value[-1] and value[0] in ('"',"'"):value=value[1:-1]
  if key not in os.environ:os.environ[key]=value
def paper_plan(explicit=False,feed_flag=False):
 paper_allowed=os.getenv('KITT_ALLOW_PAPER')=='YES'
 paper_keys=all(os.getenv(x) for x in ('KITT_APCA_PAPER_KEY','KITT_APCA_PAPER_SECRET'))
 requested=explicit or (paper_allowed and paper_keys)
 if paper_allowed and not paper_keys:raise PermissionError('paper enabled but credentials absent')
 if requested and (not paper_allowed or not paper_keys):raise PermissionError('paper disabled or keys absent')
 feed=requested or feed_flag
 if feed and not paper_keys:raise PermissionError('Alpaca market-data keys absent')
 return requested,feed
def issue():
 token=secrets.token_urlsafe(32)
 path=home()/'login.sha256'
 pending=home()/uid();pending.write_text(hashlib.sha256(token.encode()).hexdigest());pending.replace(path)
 return os.getenv('KITT_ORIGIN','http://127.0.0.1:8765')+'/#access='+token
def ready():
 try:
  secret=(home()/'instance').read_bytes()
  challenge=secrets.token_hex(16)
  proof=hmac.digest(secret,challenge.encode(),'sha256').hex()
  with contextlib.closing(http.client.HTTPConnection('127.0.0.1',8765,timeout=.7)) as channel:
   channel.request('GET','/api/health?challenge='+challenge)
   f=channel.getresponse()
   return f.status==200 and hmac.compare_digest(json.loads(f.read(256))['proof'],proof)
 except (OSError,ValueError,TypeError,KeyError,http.client.HTTPException):return False
def launch():
 load_local_env()
 if '--link' in sys.argv:
  if os.name=='nt' and not ready():raise RuntimeError('No verified local KITT listener')
  url=issue()
  if '--open' in sys.argv:webbrowser.open(url)
  else:print(url)
  return
 if '--stop' in sys.argv:
  (home()/'shutdown').touch();return
 if ready():
  if '--paper' in sys.argv:raise RuntimeError('Stop the local supervisor before changing the service set.')
  if '--open' in sys.argv:webbrowser.open(issue())
  else:print('Already listening. Use --link to renew access.')
  return
 if not (ROOT/'frontend/dist/index.html').is_file():raise RuntimeError('Run npm run build first')
 import socket
 with socket.socket() as test:test.bind(('127.0.0.1',8765))
 from trading_engine.engine import Engine
 c=connect();Engine(c,float(os.getenv('KITT_INITIAL_USD','15')));c.close()
 c=connect('research');init(c);c.close()
 stop=home()/'shutdown';stop.unlink(missing_ok=True)
 jobs={'desk':['trading_engine.engine'],'research':['research.worker'],'api':['uvicorn','backend.api:app','--host','127.0.0.1','--port','8765','--no-access-log']}
 paper_requested,feed_requested=paper_plan('--paper' in sys.argv,os.getenv('KITT_MARKET_DATA','').strip().lower() in ('alpaca','iex','alpaca-iex','yes','1'))
 if feed_requested:jobs.update(feed=['market_data.alpaca_feed'])
 if paper_requested:jobs.update(paper=['trading_engine.alpaca_paper'])
 instance=secrets.token_hex(32);(home()/'instance').write_text(instance)
 workers={};attempts={}
 def start(name):
  env=os.environ.copy()
  if name=='api':
   env['KITT_INSTANCE']=instance
   env['KITT_PAPER_CONFIGURED']='YES' if paper_requested else 'NO'
   env['KITT_MARKET_FEED']='YES' if 'feed' in jobs else 'NO'
  for k in list(env):
   if ('GEMINI' in k or k=='KITT_ALLOW_PAID') and name!='research':env.pop(k,None)
   if ('APCA' in k or k=='KITT_ALLOW_PAPER') and name not in ('paper','feed'):env.pop(k,None)
  file=home()/(name+'.log')
  if file.exists() and file.stat().st_size>2_000_000:file.replace(file.with_suffix('.log.1'))
  with file.open('ab') as out:
   workers[name]=subprocess.Popen([sys.executable,'-m',*jobs[name]],cwd=ROOT,env=env,stdout=out,stderr=out,stdin=subprocess.DEVNULL,creationflags=getattr(subprocess,'CREATE_NO_WINDOW',0))
  attempts[name]=time.monotonic()
 try:
  for name in jobs:start(name)
  for _ in range(80):
   if ready():break
   time.sleep(.25)
  else:raise RuntimeError('API failed to start. Inspect runtime/api.log')
  if '--open' in sys.argv:webbrowser.open(issue())
  print('KITT listening on http://127.0.0.1:8765',flush=True)
  while not stop.exists():
   for name,proc in workers.copy().items():
    if proc.poll() is not None and time.monotonic()-attempts[name]>5:start(name)
   time.sleep(.75)
 except KeyboardInterrupt:pass
 finally:
  for proc in workers.values():
   if proc.poll() is None:proc.terminate()
  for proc in workers.values():proc.wait(timeout=10)
if __name__=='__main__':launch()

